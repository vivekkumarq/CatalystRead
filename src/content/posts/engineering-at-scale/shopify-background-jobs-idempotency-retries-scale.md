---
title: "Background Jobs at Shopify Scale: Idempotency, Retries, and Interruptibility"
slug: "shopify-background-jobs-idempotency-retries-scale"
description: "How Shopify runs enormous volumes of background jobs safely, treating idempotency and graceful interruption as first-class design constraints."
publishedAt: "2025-09-15"
updatedAt: "2026-09-16"
category: "Shopify"
tags:
  - Engineering at Scale
  - Shopify
  - Ruby
  - Distributed Systems
---

On Shopify, every **order**, **inventory update**, **email**, **webhook** and **app notification** eventually becomes a **background job** somewhere.

At the platform's scale, that's an enormous, continuous stream of **asynchronous** work, running on **Sidekiq**-based infrastructure.

And the ordinary failures of distributed systems happen **constantly**, not rarely:

- a worker **crashes mid-task**,
- a **deploy interrupts** a running job,
- a network blip causes a **duplicate enqueue**.

Shopify's approach treats these failures as **the expected case**, not the exception. That shapes how jobs are written across the **whole codebase**.

## Idempotency is a rule for writing jobs, not an afterthought

The core discipline is **idempotency**: a job must be **safe to run more than once** with the same input, and still produce the **same end state**.

Why? Because **at-least-once delivery** is the practical guarantee most queueing systems offer, and Shopify's is no exception.

**Check before acting.** A job that **charges a customer**, or **decrements inventory**, must **check its own prior effects** before acting:

- Has this **charge** already been recorded?
- Has this **inventory adjustment** already been applied?

It mustn't assume it's running for the **first and only** time.

```ruby
class CaptureShippingLabelJob
  def perform(order_id)
    order = Order.find(order_id)
    return if order.label_already_captured?

    label = ShippingProvider.generate_label(order)
    order.record_label(label)
  end
end
```

That sounds simple in isolation. It becomes genuinely hard across **thousands of job classes**, written by **many teams**.

So Shopify invested in **shared libraries** and **internal conventions**, including the open-sourced **`job-iteration`** gem, to make **the safe pattern the easy pattern**, instead of something each team reinvents.

## Interruptible jobs, for a platform that deploys constantly

Shopify **deploys extremely frequently**. So **long-running** background jobs are a particular hazard.

A job iterating over **millions of records** can easily **outlive** the deploy window of the worker running it.

**`job-iteration` tackles this directly.** It gives long-running jobs a structured way to:

1. **checkpoint** their progress,
2. **yield control** back to the scheduler, between iterations.

So a deploy, or a rebalance, can **safely interrupt** a job partway through, and **resume** it later from a **saved cursor**.

The alternative is choosing between **blocking deploys**, or **killing jobs mid-flight** and losing their progress.

This turns what would otherwise cause **dropped work**, or **corrupted partial state**, into an **ordinary, expected event**.

Jobs are simply written to assume they **may be paused and resumed**, just as idempotent jobs assume they **may run twice**.

## Retries, backoff, and dead letters

On top of idempotency and interruptibility, Shopify's job infrastructure adds standard resilience patterns:

- **automatic retries**, with **exponential backoff**, for transient failures,
- **dead-letter queues** for jobs that **exhaust** their retry budget.

So a persistently failing job **surfaces for investigation**, instead of retrying forever, or silently vanishing.

**Together, three properties:**

- **safe to repeat**,
- **safe to interrupt**,
- **safe to fail loudly**,

let Shopify run background work at **enormous volume**, without every job author reasoning about distributed-systems failure modes from scratch.

## How jobs at flash-sale scale go wrong

Shopify's background jobs exist because a **checkout can't wait** for email, webhooks, search indexing and fraud checks. **At flash-sale scale, the queue is the product.**

**Duplicated side effects.** A retry policy that **duplicates** a fulfilment request, or a **gift-card debit**, because the worker **timed out after** the partner API had already succeeded.

A mid-size version:

- an **idempotency key per job type**, stored with the shop,
- a **poison queue** that pages the **owning team**.

**Retry storms.** **Retry storms** after a payment provider blip, which then **DDoS the provider**, and extend the outage.

**Exponential backoff with jitter**, and a **global concurrency cap per partner**, aren't optional.

**One queue for everything.** Mixing **latency-sensitive** jobs (order confirmation) with **bulk** work (reindexing 100k products) on **one Redis queue**. **Separate them.**

**Fat payloads.** **Memory bloat** from **fat job payloads** (whole product JSON stuffed into Redis) will **evict**, or run out of memory, at the worst time.

**Pass IDs**, and load the data in the worker.

**One tenant starving another.** **Isolate shops.** One merchant's **bulk import** mustn't **starve** another merchant's checkouts.

**Tenant-aware queues**, or **weighted fair scheduling**, is the lesson. If you run a marketplace or multi-tenant SaaS, copy that **isolation** before copying any particular Ruby job library.

**Dead letters keep PII forever.** **Dead letters containing personal data** need the **same retention policy** as the database, not infinite Redis.

## What to take away

- Write every background job as if it might run twice. Check for prior effects before side effects like charges or notifications.
- If your jobs can run long, give them a way to checkpoint progress, so a deploy or restart doesn't force a full restart from zero.
- Standardize retry and backoff behaviour in shared libraries, instead of leaving every team to hand-roll it.
- Route jobs that exhaust their retries to a visible dead-letter queue, instead of letting them fail silently.
