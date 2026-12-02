---
title: "EVCache and Dynomite: The Caching Tier Behind Every Netflix Play Button"
slug: "netflix-evcache-dynomite-distributed-caching-tier"
description: "How Netflix wrapped Memcached in EVCache for wide-area replication and built Dynomite to give Redis a Dynamo-style distributed backbone."
publishedAt: "2025-07-14"
updatedAt: "2026-09-16"
category: "Netflix"
tags:
  - Engineering at Scale
  - Netflix
  - Caching
  - Distributed Systems
sources:
  - title: "Netflix Technology Blog"
    publisher: "Netflix"
    url: "https://netflixtechblog.com"
  - title: "Netflix Open Source"
    publisher: "Netflix"
    url: "https://netflix.github.io"
---

Every homepage render, every playback start, and every membership check at Netflix depends on data that's:

- **too expensive** to fetch fresh from a database on every request,
- **too important** to serve stale for long.

The standard answer is a **cache**, and the standard tool is **Memcached**.

Netflix's problem wasn't finding a caching layer. It was making one **durable and fast across multiple AWS availability zones and regions**, for a company that **can't tolerate** a single zone outage taking its cache tier down with it.

## EVCache: Memcached, with distribution solved

**EVCache** is Netflix's caching solution, built on **unmodified Memcached**.

Its **client library** adds what Memcached doesn't provide out of the box:

- **replication across zones**, and later across **regions**,
- **consistent hashing**,
- **auto-discovery** of cache nodes,
- the ability to **keep serving reads** even when a whole zone's cache nodes disappear.

The name stands for **"Ephemeral Volatile Cache"**. The design goal was explicit: **treat cache loss as a normal, expected event**, not an incident, because caches are rebuilt from source-of-truth data anyway.

**Writes go to several zones.** Instead of running one cache cluster and hoping it survives, EVCache **writes to several zone-local clusters at once**, so a read can always be served from the **nearest healthy replica**.

**Replication is asynchronous, and best-effort, by design.**

EVCache trades **strict consistency** for **availability and low latency**. That's the right trade for the data it typically holds:

- precomputed **personalization** results,
- **membership and account** lookups,
- fragments of **viewing history**.

For that data, a few seconds of staleness is far cheaper than a slow or failed request.

**One of the most heavily used shared tools.** At Netflix's scale, EVCache handles an enormous volume of reads and writes across **thousands of nodes**.

It became one of the most heavily used pieces of shared infrastructure in the company. Nearly every service benefits from the same pattern: **expensive to compute, cheap to cache, tolerant of eventual consistency**.

## Dynomite: giving Redis what Dynamo gave key-value stores

Memcached-based EVCache handles **simple key-value caching** well.

But some Netflix use cases needed **data structures** Memcached doesn't have: **lists, sets, sorted sets**. That's **Redis**'s territory.

**The problem:** out of the box, Redis is a **single-node** data-structure server, without built-in multi-region replication, or the operational model Netflix needed.

So Netflix built **Dynomite**: a generic, **Dynamo-style replication layer** that sits **in front of** Redis (and, in principle, other single-node stores).

It adds the sharding, cross-zone and cross-region replication, and high availability described in Amazon's original **Dynamo** paper, **without changing Redis itself**.

Dynomite mirrors the classic Dynamo pattern:

- **consistent hashing** to spread keys across a ring of nodes,
- configurable **replication factors**,
- **tunable consistency**, so callers can choose the latency-versus-durability trade-off for their use case.

Because it **wraps** the data store instead of reimplementing it, Dynomite gave Redis Dynamo-style distribution, while still benefiting from Redis's own performance and data-structure work upstream.

## Two tools, one philosophy

EVCache and Dynomite solve **adjacent but different** problems:

- **EVCache**: simple, high-throughput caching.
- **Dynomite**: richer data structures, with tunable consistency.

Netflix runs **both**, instead of forcing every use case through one.

**The shared philosophy is what matters**:

1. Take a **well-understood, widely trusted, single-node** technology.
2. Add the **distribution, replication and failure tolerance** as a **wrapper**.
3. Don't **fork** it, or **rewrite** it.

That kept Netflix on **stock Memcached and stock Redis** internals, benefiting from upstream improvements and community familiarity, while solving the distributed-systems problem as a **separate, reusable layer**.

## How a replicated cache tier goes wrong

EVCache and Dynomite-style layers wrap memcached and Redis with **replication** and **zone awareness**, so a cache miss isn't a cross-country trip, and a node death isn't a herd.

**Treating the cache as the truth.** Treating the cache as **the source of truth**.

- Once clients write **only** to the cache, **replication lag** becomes a product bug.
- A **flush** becomes **data loss**.

A mid-size version:

- replicate the cache for **availability**,
- keep the **source of truth elsewhere**,
- let replicas **serve stale** data, rather than none.

**Hot keys still exist.** Hot keys still exist under consistent hashing.

- **Replication multiplies** write traffic for those keys, and can **saturate network cards**.
- **Stampedes** on a popular title's metadata still happen. Combine with **leases**.

**Global invalidation as a single blast.** A **global invalidation**, implemented as "delete everywhere, at the same instant", recreates a **herd** towards the origin.

**Invalidate in waves**, or use **stale-while-revalidate**.

**Memory fragmentation.** Dynomite/Redis clusters with **large values** fragment memory, and evict more than you expect. Measure **evictions per slab or policy**, not just `used_memory`.

**Retry amplification.** **Client libraries** that retry **all replicas** on a timeout can **amplify an outage**. Borrow **hedged requests** carefully, **with a budget**.

**Over-replicating personal data.** **Cross-region replication of personalized data** is also a **privacy and data-residency** problem. Not every key should fan out to every geography.

## What to take away

- Wrap proven single-node technology with a distribution layer, instead of forking it or building a replacement. You keep upstream compatibility and community knowledge.
- Treat cache loss as expected and tolerable, not an incident. Design callers to rebuild from source-of-truth data.
- Choose eventual consistency deliberately for data where staleness is cheap and latency is expensive. Don't default to strong consistency everywhere.
- Let different access patterns use different underlying stores (key-value versus richer data structures), instead of forcing one technology to do everything.
- Invest in auto-discovery and topology awareness in your cache client. Manual node configuration doesn't survive real operational scale.
