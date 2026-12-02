---
title: "Ringpop: Sharding Uber's Stateful Services Without a Central Coordinator"
slug: "uber-ringpop-gossip-based-sharding"
description: "How Uber's Ringpop library used consistent hashing and a gossip protocol to shard stateful services without depending on a single coordinator."
publishedAt: "2025-07-15"
updatedAt: "2026-09-16"
category: "Uber"
tags:
  - Engineering at Scale
  - Uber
  - Distributed Systems
  - Sharding
sources:
  - title: "Ringpop: Application-Layer Sharding for Node.js Applications"
    publisher: "Uber Engineering Blog"
    url: "https://www.uber.com/blog/engineering/"
---

**Stateless services** scale easily: add more instances behind a load balancer.

**Stateful services don't get that luxury.** These hold **in-memory state** that a specific request must reach **consistently**, like Uber's early **dispatch and matching** systems.

Route a request to the **wrong node**, and it either:

- **can't find** the state it needs, or
- has to **fetch it over the network**, which defeats the point of holding it **in memory**.

Uber built **Ringpop** to solve this: a **library** that lets an application-level cluster **shard work across its own nodes**, **without** depending on an **external coordination service**.

## Consistent hashing, minus a single point of failure

**How consistent hashing works.** Ringpop's sharding is based on **consistent hashing**:

- Each **node**, and each **piece of work** (identified by a key), is mapped to a position on a **hash ring**.
- A piece of work is **owned** by whichever node comes **"next"** on the ring after its position.

**Why it suits a changing cluster.** **Adding or removing a node** only reshuffles a **small fraction** of keys **near it** on the ring, instead of remapping everything.

That's critical for a cluster that **scales up and down regularly**, and can't afford a **full state migration** every time membership changes.

**The harder problem.** Consistent hashing alone doesn't solve: **how does every node agree on who's currently in the cluster?**

And how do you do that **without** a centralized coordinator (like **ZooKeeper** or **etcd**) becoming a **bottleneck** or a **single point of failure**?

Ringpop's answer: build membership on a **gossip protocol**, not a central store.

## SWIM: membership by rumour, not roll call

Ringpop implements a version of **SWIM** (**S**calable **W**eakly-consistent **I**nfection-style process group **M**embership).

**How it works:**

- Nodes **periodically ping a random peer** to check it's alive.
- **Membership changes** (a node **joining**, **leaving**, or **suspected dead**) spread through the cluster **like a rumour** through a social network, **node to node**.
- There's **no central registry** every node has to consult.

**Why it scales.** The **load per node stays roughly constant** as the cluster grows. Nobody fields membership queries from **every other node** at once.

**The trade-off.** Gossip-based membership is **eventually consistent**, not immediately consistent.

A node crash **isn't detected by everyone at the same instant**. There's a **propagation delay** while the rumour spreads.

For Uber's use case (routing requests to the right **in-memory shard owner**), a **brief window of stale membership** was an acceptable price, compared with making **every node depend** on a central coordination service's **uptime**.

## Built alongside TChannel

Ringpop was designed to work with **TChannel**, Uber's RPC framework at the time, which handled **connection multiplexing** and **request forwarding**.

A request could arrive at **any node** in the Ringpop cluster, and be **forwarded transparently** to whichever node **owns** the relevant shard. The caller **didn't need to know** the ring's current membership.

**Two focused layers:**

- an **RPC layer** that can **forward** requests,
- a **membership and hashing layer** that decides **where** they should go.

Together, they gave application teams **sharding and ownership semantics**, without **hand-rolling cluster coordination** for every new stateful service.

## How gossip-based sharding goes wrong

Ringpop used **gossip** and **consistent hashing**, so stateful actors (like a trip's **live session**) could live on a node, without a separate ZooKeeper-style control plane.

**Split brain.** A **network partition splits the ring**. **Two nodes own the same key**, and you **dispatch a driver twice**.

A mid-size version: **sticky ownership only with a lease** held in a **true coordinator** (etcd, a database row). Or keep the session **stateless**.

**Failure detection tuning.** Gossip that's:

- **too slow** to declare a node dead, so traffic still hashes to **a corpse**, or
- **too fast**, so a **garbage-collection pause** reshuffles **the world**.

**Tune it with production-like pauses.**

**Hot keys.** A **city-centre** location, or a **celebrity route**, still lands on **one member**. **Ringpop doesn't abolish hotspots.**

**Deploys that move too many keys.** **Rolling deploys** that take **many nodes out at once** move a **large fraction of keys**. **Drain nodes** first.

**Local tests miss split brain.** **Testing gossip locally with two processes** won't find split brain. **Use a chaos partition.**

**Simpler alternatives.** Uber open-sourced the idea, but many teams are **better served** by **Kafka partition assignment**, or a **dispatcher with Redis locks**.

**What to borrow:**

- the **actor-per-key** idea, for **in-memory speed**,
- a **fencing token**, so a **returning zombie node can't write**.

**Fencing first.** Membership protocols are fun **until a partition at an airport on New Year's Eve**.

If you **can't explain your fencing**, **don't gossip your shard map**.

## What to take away

- Consistent hashing minimizes reshuffling when membership changes. Reach for it whenever you shard across a cluster that scales dynamically.
- A central coordinator isn't the only way to manage cluster membership. Gossip protocols trade a little consistency delay for much less central load.
- Decide explicitly how much staleness in membership or routing your application can tolerate. That trade-off should be a design decision, not an accident.
- Separate "how requests get routed" from "who owns what". Composing two focused libraries is often more robust than one that does both.
