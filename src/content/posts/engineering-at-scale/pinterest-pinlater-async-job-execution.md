---
title: "PinLater: Asynchronous Job Execution at Pinterest Scale"
slug: "pinterest-pinlater-async-job-execution"
description: "How Pinterest replaced a fragile in-memory queue with PinLater, a durable, pluggable asynchronous job execution system built to survive real production load."
publishedAt: "2025-05-20"
updatedAt: "2026-09-16"
category: "Pinterest"
tags:
  - Engineering at Scale
  - Pinterest
  - Distributed Systems
  - Job Queues
sources:
  - title: "Pinterest Engineering Blog"
    publisher: "Pinterest"
    url: "https://medium.com/pinterest-engineering"
---

A huge share of what happens after someone saves a pin **never touches the request that saved it**:

- **notifications** need to go out,
- **images** need resizing into a dozen variants,
- **search and recommendation indexes** need updating,
- **spam signals** need scoring.

All that work has to happen **reliably**, but has **no business blocking** the user-facing action that triggered it.

Pinterest, like most services at scale, pushed this work onto **asynchronous job queues** early on.

**The problem:** its first queueing layer was built on an off-the-shelf, **largely in-memory** message queue. It was never designed for the **durability** and operational demands Pinterest was placing on it, and it started cracking well before the company's growth did.

## Where the original queue fell short

**An in-memory queue is fast, but it can lose jobs.** That speed comes with a trade-off. If a queue server **restarts or crashes**, jobs sitting in memory can simply **disappear**.

- For **transient** work, that's tolerable.
- For jobs like **sending a password-reset email**, or **finalizing a payment-related action**, it isn't.

**It gave little visibility or control.** Pinterest's engineers also found the existing system gave them **little visibility** into:

- **queue depth**,
- **failure rates** per job type,
- the ability to **prioritize urgent** jobs over bulk background work.

And scaling it horizontally meant **fighting** the system's own assumptions, not working with them.

## Designing PinLater around durability first

**PinLater** was built to treat **durability as the default**, not a bolted-on feature.

- **Jobs are written to persistent storage** before a producer considers them enqueued.
- So a **worker or broker crash** doesn't silently drop work.

Pinterest deliberately made the **storage layer pluggable**, supporting backends like **HBase** and **sharded MySQL**.

The team could choose the right storage engine for each cluster's throughput and durability needs, and **swap implementations** without rewriting the job-queue abstraction.

```text
Producer -> write job to durable backend (HBase / MySQL)
Worker pool -> claim job -> execute -> ack (remove) or retry
Failed job -> backoff + retry, up to a bounded attempt count
```

## Priorities, retries, and stopping noisy jobs starving urgent ones

**Not every asynchronous job is equally urgent.**

A queue that treats a **bulk reindexing** job the same as a **time-sensitive notification** will eventually let the bulk work **crowd out** what users actually notice.

PinLater supports:

- **distinct priority levels**,
- **per-job-type queues**,

so infrastructure teams could **isolate** a noisy, high-volume job type from a smaller number of **latency-sensitive** ones, instead of having them fight over the same worker pool.

**Retries with backoff** were built in from the start.

**Transient failures** (a downstream service blip, a spike in lock contention) are the **normal case** at Pinterest's volume, not the exception.

A system that **gives up on the first failure**, or hammers a struggling downstream service with **immediate retries**, just **compounds** the problem instead of absorbing it gracefully.

## Operability as a first-class requirement

So much of Pinterest's product behaviour depends on jobs running **outside the request path** that PinLater was built with **monitoring and introspection** as **core** functionality:

- **queue depth** per job type,
- **processing latency**,
- **failure rates**.

These had to be visible enough that an on-call engineer could tell, **at a glance**, whether a backlog was a **transient blip**, or a sign that a **downstream dependency was down**.

That visibility mattered as much to PinLater's success as its throughput numbers.

**A queueing system nobody can debug under pressure isn't production-ready**, however fast it processes jobs on a good day.

## What a mid-size team can borrow

PinLater-style job systems exist because a **pin save should return fast**, while the fan-out (notifications, the search index, image processing) happens **later**.

A mid-size version:

- a **durable** queue,
- **idempotent** workers,
- **visibility into lag**, by job type.

You don't need a custom Pinterest scheduler if **SQS plus a worker pool, with a poison queue**, will do.

**PinLater's real lesson**: treat async work as a **product with service levels** (say, "time to index a pin"), not a best-effort dump.

## How job systems go wrong

**Non-idempotent retries.** A **retry that isn't idempotent**:

- a job resizes an image **twice**, into two CDN keys,
- or sends **two emails**.

**One queue for everything.** **A single queue** for "tiny metadata updates" **and** "transcode this 4K video", so videos **stall saves**.

Use **separate queues**, and separate **concurrency**.

**Everything due at once.** **Delayed jobs** pile up overnight, then **all become due at 8:00**, melting MySQL. **Jitter** the clocks.

**Short dedupe windows.** **Deduplication windows** shorter than the **maximum retry span** will **double-run** jobs.

**Unread dead-letter queues.** **Dead letters need owners.** A queue named "failed" that nobody reads is where **GDPR deletions go to die**.

**Unreviewed jobs.** If a job changes **money or trust**, it needs the **same review** as an HTTP handler.

**No tracing.** Borrow **tracing from enqueue to completion**. Otherwise on-call debugs "the app is slow", when the app is fine and the **workers aren't**.

## What to take away

- Make durability the default for any asynchronous work with real consequences if it's lost, not an optional upgrade added after an incident.
- Keep the job storage backend pluggable if you can. The right durability and throughput trade-off often differs by workload, and changes as you scale.
- Isolate high-volume, low-urgency job types from latency-sensitive ones, with separate priorities or queues, so noisy work can't starve what users notice.
- Build retries with backoff in from day one. Transient downstream failures are routine at scale, and naive immediate retries make outages worse.
- Invest early in per-job-type observability. A queue's throughput numbers mean little if nobody can tell why a backlog is growing during an incident.
