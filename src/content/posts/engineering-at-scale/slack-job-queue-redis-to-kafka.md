---
title: "Slack's Job Queue Overhaul: From Redis to Kafka"
slug: "slack-job-queue-redis-to-kafka"
description: "Why Slack outgrew a Redis-backed job queue as its job volume and job diversity exploded, and what moving the queue to Kafka bought in return."
publishedAt: "2025-06-15"
updatedAt: "2026-09-16"
category: "Slack"
tags:
  - Engineering at Scale
  - Slack
  - Kafka
  - Job Queues
---

For years, Slack's **asynchronous job processing** ran on a **Redis-backed queue**:

- sending **notifications**,
- **indexing messages** for search,
- running **integrations**,
- dozens of other background tasks triggered by user activity.

That made sense early on. Redis is **fast**, **simple to operate**, and a natural fit for a straightforward queue, when job volume and variety are modest.

As Slack's workspaces and message volume grew, and the number of **distinct job types** multiplied across a large engineering organization, the Redis queue started to **crack**.

The cracks weren't really about Redis being **slow**. They were about the queue's **design** no longer matching **the shape of the problem** it had grown into.

## Problems that weren't really about speed

**Job types competed for one resource.** A single shared Redis queue (or a handful of them) meant job types with **very different priority and latency needs** were **competing** for the same resource.

- A burst of **low-priority, high-volume** jobs could **crowd out** latency-sensitive ones.
- There was **no clean way** to isolate, or independently scale, capacity **per job type**, without multiplying the number of Redis instances and queues to manage.

**Queue depth was bounded by memory.** Redis is **in-memory**, so **queue depth** was fundamentally **bounded by available memory**.

That got increasingly uncomfortable as both **job volume** and **payload size** grew.

**Visibility needed custom tooling.** **Visibility** into the queue (backlogs, failure rates, retry behaviour **per job type**) needed **custom tooling** the team had to build and maintain. Redis was never designed to be **introspected as a queue**.

## Why Kafka's model fitted better

Slack's move to a **Kafka-backed** job queue wasn't just a storage swap. It changed the queue's **underlying model**.

**Isolation by topic.** Kafka's **partitioned log** gave Slack a natural way to **isolate job types** (or groups of related job types) into **their own topics**. Each could be **scaled, monitored and rate-limited independently**, instead of sharing one undifferentiated queue.

**Disk-backed durability.** Kafka's **disk-backed, replicated** log removed the **memory ceiling**.

And **durable retention** meant a consumer falling behind **temporarily** (during a deploy, or a downstream outage) **didn't risk losing** queued work, the way a memory-constrained queue under pressure might.

```
job producer --> Kafka topic (per job type / job group) --> consumer group processes jobs
                                    |
                         retained on disk, replicated, independently scalable per topic
```

**Simpler scaling.** Kafka's **consumer groups** also gave a cleaner scaling story.

Adding capacity for one job type meant **adding consumers** to that topic's consumer group. Kafka handles the **partition-based** work distribution itself, instead of hand-rolled worker coordination against a shared Redis structure.

## Migrating a load-bearing system without breaking production

A job queue is about as **load-bearing** as internal infrastructure gets.

Virtually **every user-visible action** at Slack triggers some asynchronous follow-up work through it, from notification delivery to search indexing.

So the migration was a significant effort in its own right:

- migrate **job types incrementally**,
- **validate** correctness and performance for each, before moving the next,
- **run both** queueing systems **in parallel** during the transition,
- **monitor carefully** for any regression in job latency or delivery guarantees.

That was essential for a system this central to how the product actually works.

## How leaving Redis queues for Kafka goes wrong

Slack outgrew Redis as a job queue when **durability, fan-out and replay** mattered more than a fast `LIST`.

**Dual-writing with different payloads.** **Dual-writing** jobs to Redis **and** Kafka, with **slightly different payloads**. A worker still listening to Redis does the thing **twice**.

Borrow:

- **one** producer library,
- a **cutover flag per job type**,
- **not** a big-bang switch.

**Stale work after a pause.** **Consumer groups that pause during a deploy**, then process a compressed spike of "user just typed" jobs that are now **meaningless**.

You need **lag targets**, and **the right to drop expired work**. Redis queues **hid** this, because they were **short**.

**Kafka as a database of pending work.** Using Kafka as a **database of pending work**, **without** a separate **status store**. Then a **rebalance** re-triggers a **side effect**.

**Idempotency is still mandatory.**

**Poison messages.** **Poison messages** that fail deserialization **block a partition**, if you didn't set up a **dead-letter topic**.

**Mixing tiny and fat jobs.** Slack-shaped workloads mix **tiny presence ticks** and **fat file-processing** jobs. Put them on **different topics**.

**Partition keys and ordering.** **Ordering is per partition.**

- Partition **by user**, and a **hot user** stalls their **own** jobs. That may be **correct**.
- Partition **randomly**, and a user's jobs **interleave unsafely**.

**Document the key.**

**Moving for fashion.** **Don't move to Kafka because it's fashionable.**

Move because you can **name the Redis failure** you hit (a flush, a failover, memory, no replay), **and** Kafka actually **fixes that one**.

## What to take away

- Outgrowing infrastructure often isn't about raw speed. It's about the model no longer matching the variety of your use cases (mixed priorities, volumes and latency needs, all sharing one resource).
- A memory-bound queue has a hard ceiling that a disk-backed, replicated log doesn't. Consider moving before job volume forces it on you under pressure.
- One topic per job type (or job group) gives you independent scaling and rate limiting for free, compared with hand-managing isolation inside one shared queue.
- Migrate load-bearing infrastructure incrementally (job type by job type, or service by service), with both systems running in parallel. Never cut over a system everything depends on all at once.
