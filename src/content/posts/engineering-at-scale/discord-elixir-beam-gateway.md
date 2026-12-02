---
title: "Why Discord's Gateway Runs on Elixir and the BEAM"
slug: "discord-elixir-beam-gateway"
description: "How the Erlang VM's lightweight process model and fault isolation made Elixir the right fit for Discord's connection-heavy real-time gateway."
publishedAt: "2025-06-10"
updatedAt: "2026-09-16"
category: "Discord"
tags:
  - Engineering at Scale
  - Discord
  - Elixir
  - Real-Time Systems
---

Discord's core problem is holding **millions of WebSocket connections open at once**, one per connected client, and pushing events (messages, presence updates, typing indicators) to exactly the right connections the moment something happens.

That workload is defined by **massive concurrency**, not heavy computation. Most of the work is bookkeeping and routing messages for each connection.

When Discord's founders chose a language for the **gateway** (the service that actually holds those connections), they picked **Elixir**.

Elixir runs on the Erlang virtual machine, the **BEAM**, which was designed in the telecom world for exactly this kind of workload: huge numbers of long-lived, concurrent connections.

## Lightweight processes instead of OS threads

The BEAM's defining feature is its **process model**.

An Elixir (or Erlang) process isn't an OS thread. It's a lightweight, independently scheduled, separately garbage-collected unit.

- The VM can create **millions** of them.
- Each takes only **a few kilobytes**, versus the megabyte-scale stacks OS threads usually need.

So Discord could model each connected client, or each guild (server), as **its own isolated process**. They didn't have to squeeze millions of logical connections through a small pool of OS threads, with shared state and all the locking that implies.

**BEAM processes share no memory.** They communicate only by passing messages. So a huge class of concurrency bugs, race conditions on shared mutable state, simply doesn't arise the way it does with shared-memory threads.

Each process manages its own state, and handles its messages one at a time. That made it much simpler to reason about each connection's behaviour, even as the total number of connections grew into the millions.

```
client connection --> dedicated BEAM process (isolated state, mailbox)
     ...                          ...
client connection --> dedicated BEAM process (isolated state, mailbox)
```

## "Let it crash" as a reliability strategy

Erlang's philosophy, inherited by Elixir, accepts that **individual processes will fail**, and handles that with **supervision**, rather than defensive code everywhere.

In Discord's **supervision trees**, if the process handling one client hits an unexpected error, it simply crashes, and its supervisor restarts it cleanly.

That doesn't take down any other client's process, or any shared server state.

So a bug in one connection's edge case becomes **one reconnect for one user**, instead of a risk of a wider outage. That's a very different failure mode from a shared-memory service, where one bad connection's corrupted state can bring down everything sharing that memory.

## Hitting limits, and mixing in Rust

The BEAM gave Discord enormous concurrency headroom. But it isn't the answer to every performance problem.

Elixir's garbage collector and general-purpose runtime aren't optimized for raw, CPU-bound throughput. Some hot paths eventually needed that, as traffic grew into billions of messages.

Instead of abandoning Elixir for the gateway, Discord's engineers:

1. **found the specific bottlenecks** by measurement,
2. **dropped down to Rust** for those particular hot-path components,
3. **kept Elixir and the BEAM** as the backbone for connection management and the supervision architecture that made the system resilient.

## What broke as they scaled

**Millions of WebSockets means millions of mailboxes.** The BEAM can hold them. But the *product* still has to spread guilds across nodes, so one celebrity server doesn't pin a single VM.

Discord's gateway isn't one Elixir node. It's a fleet, with:

- session affinity,
- resume tokens,
- a way to reconnect without losing the event stream.

Heartbeats, rate limits on identifying, and "invalid session" exist because clients and mobile networks misbehave at scale.

**One process per connection is isolation, not a free lunch.** Too much work inside the connection's process (encoding a huge member list to JSON, bursts of presence updates) delays its heartbeats, and looks like a disconnect. That's why later hot-path work moved encoding into Rust, at the boundary.

**Distributed Erlang clustering has limits too.** Many companies, Discord included in spirit, treat BEAM clustering as a superpower *within* a node, and use explicit messaging *between* gateway nodes, rather than one giant fully connected mesh.

**Deploying the gateway generates reconnect storms.** Rolling restarts must drain connections, allow resumption, and be staggered, so recalculating presence doesn't coincide with the whole fleet bouncing.

## The same idea for a smaller team

- **Phoenix Channels**, or a small Elixir/OTP app, can hold far more idle sockets than a thread-per-connection Java server.
- Model each socket as a process, supervise it, and keep the process dumb: parse, route, acknowledge.
- Shard by room ID when one node starts to sweat.
- When you need raw throughput, **profile before rewriting the gateway**. A binary serializer may be enough.

If your concurrency is in the hundreds, not the millions, Node or Go with an event loop is simpler to hire for.

## What to take away

- For workloads defined by massive concurrency, not raw compute (many long-lived connections, each doing modest work), a lightweight-process runtime can beat thread-per-connection or event-loop models built for different assumptions.
- Isolating state per unit of work (per connection, per session), so failures can't cascade, is worth the discipline in any language.
- "Let it crash", plus supervision, is a legitimate reliability strategy. The goal isn't zero failures. It's making each failure cheap and automatically recoverable.
- Choosing a language for its concurrency model doesn't mean it must win every hot path. Profile, and mix in another tool where it genuinely pays off.
