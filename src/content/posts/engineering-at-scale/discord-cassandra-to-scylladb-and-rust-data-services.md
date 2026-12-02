---
title: "How Discord Moved Trillions of Messages From Cassandra to ScyllaDB"
slug: "discord-cassandra-to-scylladb-and-rust-data-services"
description: "Discord's careful, dual-write migration off Cassandra to ScyllaDB, and the parallel move to Rust, both driven by the same enemy: GC pause tails."
publishedAt: "2025-11-25"
updatedAt: "2026-09-16"
category: "Discord"
tags:
  - Engineering at Scale
  - Discord
  - Databases
  - Rust
trending: true
---

Discord stores something close to the **full history of every message** ever sent on every server on the platform. That dataset grew from billions to trillions of rows over the years.

- The data first lived in **MongoDB**.
- Discord's engineering blog documented an earlier move from MongoDB to **Cassandra**, as message volume outgrew that first setup.

Cassandra served them well for years. But at Discord's later scale, it showed a specific, recurring kind of pain:

- **latency spikes** from JVM garbage-collection pauses,
- **heavy compaction** overhead,
- the general burden of running and tuning a very large Cassandra fleet.

## Evaluating ScyllaDB

Discord's engineers evaluated **ScyllaDB**: a database that speaks Cassandra's API, but is built from scratch in **C++**, with a **shard-per-core** architecture.

- It doesn't run on the JVM, so it has **no garbage-collection pauses** at all.
- Its shard-per-core design gets much more predictable performance out of modern multi-core hardware.

For Discord, the appeal wasn't just raw throughput. It was **predictable tail latency**, and getting more useful work out of fewer, better-used nodes.

## A deliberately slow, careful cutover

Message data is about as critical as data gets for a messaging product. So Discord didn't attempt a big-bang switch.

Their blog described a gradual, **dual-write** migration:

1. Writes went to **both** Cassandra and ScyllaDB.
2. Results were **compared** for consistency between the two.
3. The full backlog of **trillions** of historical messages was migrated in the background.
4. Reads were cut over **incrementally**, table by table and cluster by cluster, instead of flipping everything at once.

The reported payoff was substantial: meaningfully **fewer database nodes** for the same workload, and much smoother, more predictable 99th-percentile latency afterwards.

## Rust, for the same underlying reason

Separately, Discord has written a lot about rewriting particular high-throughput services from **Go** into **Rust**.

The most cited example is the **Read States** service. It tracks each user's read and unread status for every channel they're in, so it has an extremely high write volume compared with most of Discord's backend.

The Go version suffered periodic latency spikes, traced to Go's garbage collector running under sustained load.

Rust has **no garbage collector**. Memory management is enforced at compile time. Rewriting the service in Rust removed that whole class of latency spike. Discord reported consistent, significant improvements in both latency and memory use.

**The common thread** is worth noticing. Discord kept hitting the same underlying problem: **pause tails from garbage collectors**, whether the JVM's inside Cassandra or Go's runtime inside application services.

Eventually they treated it as a pattern to solve **structurally**, with technology that has no GC, instead of patching each incident as it came up.

## What broke as they scaled

**It wasn't "bad Cassandra".** At Discord's later message volume, the problems were JVM GC pauses, compaction storms, and a node count that made every rolling restart a week-long ceremony.

Wide partitions (hot channels), plus repair and compaction fighting live writes, show up as 99th-percentile spikes. Users feel them as "Discord is slow", even when averages look fine.

ScyllaDB's shard-per-core design, and its lack of stop-the-world collection, targeted exactly that tail.

**Wire compatibility helped.** Discord could keep CQL, and the channel-partitioned data model from the Mongo era. The expensive part was **moving the data**, not learning a new query language.

**Dual-write is easy to describe, and hard to operate.**

- Every disagreement between Cassandra and Scylla during validation is either a bug, or a legitimate concurrency window.
- Trillions of rows mean a backfill that must checkpoint, throttle, and never starve live traffic.

Discord's notes stress incremental read cutover, because a wrong read path shows up as missing chat history.

**Rust on Read States was the same tail-latency story**, just in application code: Go's GC struggling under cache churn.

The rewrite didn't mean abandoning Elixir at the gateway. It meant admitting that one runtime's pause behaviour doesn't fit every service.

## The same idea for a smaller team

- If a JVM database's 99th-percentile latency is your recurring incident, **tune GC and compaction first**.
- Then consider a compatible engine (like Scylla), before a whole new data model.
- Dual-write **one table**, not the whole company.
- For application services, **profile before rewriting in Rust**. Many Go services are fine until the heap is huge and allocation-heavy.

Remove GC from the hottest cache, not from the CRUD API.

## What to take away

- When the same class of problem (like GC-driven latency spikes) keeps recurring across different tools, treat it as a structural pattern worth solving deliberately, not a series of unrelated incidents.
- Migrate critical stateful systems with dual writes and a gradual, reversible cutover (table by table if needed), not one high-risk switch.
- Choose technology by your real tail-latency needs (99th and 99.9th percentile), not just average throughput, especially on a hot, high-volume write path.
- Rewriting in another language is a legitimate fix when the root cause is the runtime itself (like its garbage collector), not just the code on top.
