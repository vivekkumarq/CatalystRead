---
title: "Samza: Making Stream Processing a First-Class Citizen Next to Kafka"
slug: "linkedin-samza-stream-processing-first-class-citizen"
description: "How LinkedIn built Apache Samza to pair with Kafka, using partitioned logs and local state to make stateful stream processing durable and rebalanceable."
publishedAt: "2025-06-18"
updatedAt: "2026-09-16"
category: "LinkedIn"
tags:
  - Engineering at Scale
  - LinkedIn
  - Kafka
  - Stream Processing
sources:
  - title: "Apache Samza"
    publisher: "Apache Software Foundation"
    url: "https://samza.apache.org"
  - title: "LinkedIn Engineering Blog"
    publisher: "LinkedIn"
    url: "https://engineering.linkedin.com"
---

Once Kafka existed as LinkedIn's central log, a new problem appeared almost immediately.

Dozens of teams wanted to **compute something continuously** from those streams:

- enriching an event with profile data,
- computing rolling counts for relevance models,
- joining two topics together.

And they were all solving the same infrastructure problems from scratch, usually badly:

- **checkpointing** their progress,
- **recovering** from failure without reprocessing everything, or dropping events,
- managing **local state** that could grow larger than memory.

LinkedIn built **Samza** to make stream processing **first-class infrastructure**, with the same seriousness Kafka gave the log itself. Not an afterthought bolted onto whatever compute framework was handy.

## Borrowing Kafka's own abstractions for state

**Samza leans on Kafka's partitioning**, instead of inventing its own.

- A Samza **job** is a set of **tasks**.
- Each task is assigned one or more **Kafka partitions**.
- Each task processes its partitions **independently, and in order**.

Kafka already guarantees **ordering within a partition**, and **durability** across the cluster. So Samza didn't need its own replicated log for input. It just consumed one that already existed.

**Local state, backed by a changelog.** The more distinctive piece is how Samza handles **local state**.

Instead of keeping all state in memory, or calling a remote store for every lookup:

- Each task gets its own **embedded key-value store** (backed by **RocksDB**), on the same machine as the task.
- That store is continuously backed up to a dedicated Kafka **"changelog" topic**.

If a task dies and is rescheduled elsewhere, Samza **rebuilds its local state by replaying the changelog**. It doesn't have to recompute from the beginning of time, or lose the state.

So jobs can hold state far bigger than fits comfortably in memory (counters, windows, join tables), and still recover cleanly from failure.

```
input partition --> task (local RocksDB state) --> changelog topic (Kafka)
                                    |
                                    v
                              output topic
```

## Fault tolerance, without a special coordinator

Samza deliberately **reused existing infrastructure**, instead of building new coordination machinery.

- **Early versions ran on YARN** for resource allocation and process management. A stream job was treated much like a long-running YARN application, instead of needing a bespoke cluster manager.
- **The log is the source of truth.** A task's position is just an **offset** into its input partitions, **checkpointed** periodically. Recovery means resuming from the last checkpoint, and replaying forward.

That gives Samza **at-least-once** processing by default.

That was enough for most internal uses (counting, joining, enriching), where **idempotent** downstream writes made occasional reprocessing harmless.

## Powering relevance and monitoring pipelines

Samza became the engine behind a wide range of LinkedIn's real-time pipelines:

- computing **derived metrics and relevance signals** for the news feed and notifications,
- **call-graph and operational monitoring**, by processing service log streams in real time,
- the continuous **joins and aggregations** that would otherwise need brittle in-house code, or a slow batch round trip through Hadoop.

LinkedIn open-sourced Samza, and it became an **Apache** project, used alongside Kafka at other companies with the same log-centred architecture.

## How stateful stream jobs go wrong

Samza's bet (local state next to a partitioned log, restored from a changelog) fails in production when:

- **state size** outgrows the disk,
- a rebalance restores **checkpoints that are minutes behind** a bursty topic,
- a job isn't actually **idempotent**, and a restore **replays side effects**.

Mid-size teams copy "stateful streaming" for sessionization or feature generation, and then treat RocksDB on the task as free. It isn't. **Compaction, changelog traffic and host replacement** become the job.

**Over-compacted changelogs.** A join between a high-rate stream and a slowly changing table, where the table's changelog was **compacted too aggressively**. After a restart, the job can't rebuild the lookup, and starts **dropping enrichments**.

**Processing time versus event time.** Logic based on processing time looks correct, until a partition stalls and **event-time watermarks freeze**.

Only copy Kafka-plus-local-store if you can explain your **restore time after losing a host**. Otherwise, push state into a serving store (Venice-style), and keep the processor **thin**.

A sensible progression for a mid-size team:

1. Start with **stateless** filters and aggregations that can replay from the log.
2. Add **keyed state** only for windows you can bound.
3. Never write to an external database from a task, unless that write is **idempotent and observable**.

**Rebalances aren't free.** Rebalances that look like "just shuffling tasks around" become **user-visible latency cliffs** if restore is slow.

## What to take away

- If you already have a durable, partitioned log, build your stream processor's fault tolerance on top of it, instead of inventing a parallel durability mechanism.
- Keeping local state next to the task that owns it, backed by a changelog for recovery, scales further than sending every state lookup over the network.
- At-least-once delivery plus idempotent writes is usually good enough. Exactly-once is expensive to guarantee, and often unnecessary for the real use case.
- Reuse your existing resource manager and log infrastructure for coordination, instead of building bespoke cluster management for a new subsystem.
