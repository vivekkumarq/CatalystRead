---
title: "Virtual Actors: How Orleans Made Distributed Objects Cheap to Think About"
slug: "microsoft-orleans-virtual-actor-model"
description: "Microsoft's Orleans runtime treats grains as always-addressable actors so game and cloud services can skip manual placement, lifecycle, and locking."
publishedAt: "2026-09-22"
updatedAt: "2026-09-22"
category: "Microsoft"
tags:
  - Engineering at Scale
  - Microsoft
  - Distributed Systems
  - .NET
sources:
  - title: "Orleans: Distributed Virtual Actors for Programmability and Scalability"
    author: "Bernstein, Bykov, Geller, Kliot, and Thelin"
    publisher: "Microsoft Research MSR-TR-2014-41"
    url: "https://www.microsoft.com/en-us/research/publication/orleans-distributed-virtual-actors-for-programmability-and-scalability/"
  - title: "Orleans documentation"
    publisher: "Microsoft Learn"
    url: "https://learn.microsoft.com/en-us/dotnet/orleans/"
---

**Actor systems** have a long academic history.

- **Actors** are isolated, sequential entities.
- They communicate **only by messages**.
- If you stay inside the model, **locks** and **shared-memory races** go away.

But production actor runtimes often still make programmers **create, place and supervise** those entities by hand.

- **Miss a supervisor strategy**, and a game session leaks.
- **Put two writers on the same player record**, and you've reinvented mutexes.

**Orleans** was built at **Microsoft Research**, and used in production for titles such as ***Halo***'s services, as well as cloud backends. It **inverted the lifecycle**.

Orleans' actors are called **grains**, and they're **virtual**:

- You address a grain **by identity**, as if it **already exists**.
- The runtime **activates** it on some server (a **silo**), **passivates** it when idle, and **routes** messages to it.
- Developers write **single-threaded** grain methods.
- **The platform owns existence.**

## Always addressable, sometimes in memory

The "virtual actor" trick is an **indirection table**, plus an **activation cache**. It isn't magic.

A call to `GetGrain<IPlayer>(playerId)` **doesn't** mean a process is running for that player. It means the runtime will:

1. **locate** an activation, or **create** one,
2. **deliver** the request,
3. maybe later **throw the in-memory copy away**, while any **durable state** (if configured) stays in storage.

That's closer to a well-indexed row that can be **hydrated** on demand than to Erlang's "spawn it, or it doesn't exist".

**Single-threaded execution per activation** is the other half of the bet.

If only **one turn** of a grain runs at a time, you can update inventories and match state **without distributed locks**.

**Throughput** comes from having **millions of grains**, not from multi-threaded methods on one grain.

**The obvious failure, once you hear it:** a grain calls another grain and **waits**, while that callee **calls back**. That **deadlocks** the turn-based scheduler.

Orleans documents **reentrancy** options. Teams that ignore them write "distributed objects" that hang on the first cyclic pattern.

## What the runtime still won't save you from

**"Virtual" doesn't mean immortal**, or consistent across a network partition.

**Lost silos lose RAM.** **Silo failures** drop in-memory activations. Anyone who stored state only in RAM has lost the match.

**Persistence brings the usual questions back.** **Persistent grains** snapshot state to Azure Storage, SQL, or another provider. That reintroduces the usual questions:

- write-through or write-back?
- how big can a grain's state blob grow?
- can two activations of the **same identity** ever exist during a network split?

Orleans works hard to avoid **duplicate activations**. Operators still need **correct cluster membership**. A partitioned silo that believes it's alone will activate grains that another partition also holds.

**Placement is a product decision**, hiding under the abstraction.

- **Sticky activation** is great for cache locality.
- It's terrible if one **celebrity grain** (a world boss, a viral live-event counter) lands on one silo, and melts it.

**Stateless worker grains** and explicit **placement directors** exist for exactly this.

**Timers and reminders are different.**

- **A reminder is durable**, and fires after a restart.
- **A timer isn't.**

Mixing them up is how "run this clean-up every hour" **silently stops** after a deploy.

**What the research really showed.** The research's contribution wasn't a new consensus algorithm. It was **evidence** that a **restrictive programming model** (address by ID, single-threaded, runtime-managed activation) could carry **real games and cloud services**, without every team building its own sharding layer for "the current instance of this entity".

That's a **platform bet**: give up some control, and gain **one uniform way** to think about identity.

## What to take away

- Address domain entities by a stable identity, and hydrate them on demand. Don't make callers create and pin processes.
- Keep one logical writer per entity (turn-based, or equivalent), instead of scattering locks across services.
- Persist grain or entity state on a schedule you can explain. RAM-only virtual objects vanish with the host.
- Ban, or carefully gate, cyclic request-response between entities. Reentrancy is a trap if it's the default in your head.
- Plan for hot identities. Virtual actors don't automatically shard a celebrity key. Split the grain, or use a stateless fan-in pattern, before launch day.
