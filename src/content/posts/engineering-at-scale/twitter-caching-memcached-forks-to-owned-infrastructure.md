---
title: "Caching at Twitter Scale: From Memcached Forks to Owned Infrastructure"
slug: "twitter-caching-memcached-forks-to-owned-infrastructure"
description: "How Twitter outgrew stock Memcached, built Twemcache and the Pelikan framework, and turned caching into deliberately owned infrastructure rather than a commodity."
publishedAt: "2025-07-28"
updatedAt: "2026-09-16"
category: "Twitter"
tags:
  - Engineering at Scale
  - Twitter
  - Caching
  - Performance
---

Caching sits **directly in the critical path** of almost everything Twitter serves:

- **timelines**,
- **social graph** lookups,
- **tweet objects**.

So even **small inefficiencies** in the cache added up to **real cost and latency** at Twitter's request volume.

Like most large web companies, Twitter started with **stock Memcached**, the industry-standard caching daemon.

But Memcached was built for **general-purpose** use, not for Twitter's specific operational demands:

- **predictable memory behaviour** under **high churn**,
- **low per-connection overhead**, with **enormous** numbers of connections,
- **visibility** into exactly what the cache is doing at any moment.

Instead of working around those limits in application code, Twitter **invested in owning and reshaping** its caching infrastructure.

## Twemcache and memory fragmentation

Twitter's first major step was **Twemcache**: a **fork of Memcached**, tuned for Twitter's workload and operational needs.

**The fragmentation problem.** A recurring pain with stock Memcached at high scale was **memory fragmentation** from its **slab allocator**.

With Twitter's particular mix of **item sizes** and **churn rates**, an instance could have **plenty of free memory overall**, but still **fail to satisfy new allocations efficiently**.

**Visibility as a feature.** Twemcache added **instrumentation**, **stats** and operational improvements for running **thousands** of cache instances reliably.

It treated the visibility an SRE needs as a **first-class feature**, not something to infer indirectly:

- **per-instance stats**,
- **connection behaviour**,
- **eviction patterns**.

## Pelikan: rebuilding the cache as a framework

Twitter's caching work matured further with **Pelikan**: a **framework for building cache servers**, not a single fixed implementation.

**"Cache" isn't one workload.**

- A cache for a **hot, small, read-heavy** dataset behaves very differently from
- one for a **large, write-heavy** dataset with **short-lived** items.

A single implementation optimized for one pattern **inevitably compromises** on the others.

**Building blocks.** Pelikan provides **modular building blocks** you assemble into a server **tuned for a specific workload**:

- **storage backends**,
- **protocols**,
- **eviction policies**.

That included a **segment-based storage engine**, designed to reduce the **fragmentation** and **metadata overhead** that had plagued slab-based allocators.

```
workload profile --> Pelikan building blocks --> tuned cache server
   (hot/small, write-heavy, TTL-short, etc.)      (storage engine + protocol + eviction policy)
```

## Treating cache infrastructure as a product

The thread running through all of this: caching is **owned, first-class infrastructure**, with its own dedicated engineering investment. **Not** a commodity dependency you install and forget.

That meant:

- deep **operational tooling** (dashboards, alerting, **capacity models** specific to cache behaviour),
- being willing to **fork or rebuild** lower layers when off-the-shelf software's assumptions **stopped matching** Twitter's traffic.

At Twitter's volume, **hit rate** and **eviction behaviour** directly moved **user-facing latency** and **database load**. So this investment **paid for itself**, in a way it wouldn't at smaller scale.

## How forking a cache goes wrong

Twitter moved from Memcached to owned cache infrastructure because it needed **features and operations upstream didn't provide**.

**Forking too early.** For a mid-size team, the failure is **forking too early**. You now own **a C codebase and a cluster**, and you **still have hot keys**.

Borrow the **operational lessons** instead, from **Twemproxy** or a **managed Redis**:

- **consistent hashing**,
- **connection pooling**,
- **leases**.

Fork **only** when you have a **specific, measured gap**.

**Missing security patches.** A custom cache that **stops getting security patches**, because the fork **drifted**.

**No real rollback.** **Client libraries** that only speak **the fork's protocol**, so a **rollback to Memcached** is fiction.

**Cache as the source of truth.** Treating the **cache as the source of truth** for tweets that belonged in the **timeline store**. A **flush** becomes a **public incident**. Keep a **TTL**, and a **rebuild** path.

**Leaking private data across data centres.** **Replicating cached tweets across data centres** is a **product leak** if **private-status bits** ride along. **Separate the keys.**

**Running a unique daemon.** Twitter's scale justified Pelikan. **Your scale justifies not running a unique daemon.**

**Measure:**

- **hit rate**,
- **tail latency**,
- **error amplification** when a node dies.

**Losing a node.** If **losing one cache node** sends the site to the database, you needed **replicas or load shedding**, not a fork.

The lesson worth borrowing: treat the cache as **a product with an on-call rotation**, not a leftover `apt` package.

## What to take away

- Don't assume general-purpose infrastructure is tuned for your workload. Profile it under your actual traffic before assuming the defaults are fine.
- Memory fragmentation and allocator behaviour are easy to overlook until they show up as real wasted capacity at scale. Understand them before that point, not after.
- "Cache" isn't one workload. A system for hot, small data and one for high-churn, write-heavy data have genuinely different ideal designs.
- Deep operational visibility (per-instance stats, eviction patterns, connection behaviour) is what really lets you run infrastructure well at scale, not just the core serving logic.
