---
title: "Scaling Memcached: How Facebook Made Look-Aside Caching Work at Web Scale"
slug: "meta-scaling-memcached-leases-and-lookaside-caching"
description: "How Facebook turned a simple key-value cache into a cluster of thousands of memcached servers without drowning in stale reads and thundering herds."
publishedAt: "2025-06-01"
updatedAt: "2026-09-16"
category: "Meta"
tags:
  - Engineering at Scale
  - Meta
  - Caching
  - Distributed Systems
sources:
  - title: "Scaling Memcache at Facebook"
    author: "Rajesh Nishtala et al."
    publisher: "NSDI 2013"
    url: "https://research.facebook.com"
---

By the early 2010s, Facebook ran one of the **largest memcached deployments** in the world:

- **thousands** of servers,
- **trillions** of items,
- **billions** of requests per second.

Memcached itself is simple: a single-machine, in-memory key-value store.

The interesting engineering wasn't the cache. It was everything Facebook built **around** it, to make a fleet of independent caches behave like **one coherent, low-latency system** in front of a much slower MySQL tier.

Much of this is documented in Facebook's 2013 NSDI paper, *Scaling Memcache at Facebook*.

## The look-aside pattern, and how it fails

Facebook used memcached as a **look-aside** cache:

1. Application code **checks the cache** first.
2. On a **miss**, it reads from the **database**.
3. It then **populates the cache** itself.

That keeps memcached simple and general-purpose. But it pushes **every failure mode** onto the application layer. Two problems stood out at scale.

**1. Thundering herds.** When a popular key expired, or was invalidated:

- many web servers could **miss the cache at the same moment**,
- all hit the database with **identical queries**,
- and all repopulate the **same value**.

**2. Stale sets.**

- A **slow** database read, triggered by an **old** value,
- could finish **after** a newer write had already updated the cache,
- **silently overwriting fresh data with stale data**.

## Leases fix both problems

Facebook's answer was a **lease** mechanism, built into memcached.

- When a client **misses** the cache, memcached hands back a **lease token** along with the miss, instead of an empty response.
- **Only the client holding the current lease token** may set the value back into the cache.
- Other clients that miss at about the same time are told to **wait briefly**, instead of all hammering the database.

**That fixes thundering herds.** A herd of concurrent database reads collapses to roughly **one**.

**It also fixes stale sets.** If a write invalidates the key while a stale read is still in flight, that read's lease token is **invalidated** too. Its eventual `set` is **silently rejected**, instead of clobbering newer data.

## Scaling out: pools, regions and invalidation

A single memcached tier wasn't enough.

**Pools.** Facebook grouped machines into **pools by access pattern**. Some data was small and hot, other data large and rarely read.

That way, a flood of low-value traffic in one pool couldn't **evict valuable items** in another.

**Regions.** As Facebook expanded to several data-centre regions, it had to decide how **cache invalidation** should travel between them.

The solution routed invalidations through the **same replication stream** used to propagate database writes:

1. A write lands in the **master region's** database.
2. An **invalidation** for the affected key is **piggybacked** on the replication feed.
3. **Follower regions** apply it as soon as it arrives, well ahead of the slower database replication catching up.

That kept caches in remote regions from serving stale data longer than necessary, **without** synchronous cross-region cache updates.

## How look-aside caches go wrong

Facebook's memcached work is famous for **leases against thundering herds**, and for treating the cache as **look-aside, not as truth**.

**Skipping leases.** Mid-size teams copy memcached, **skip leases**, and then the expiry of one popular key turns into a **database incident**.

The fix is cheap:

- On a miss, **only one caller** may refill. Others wait, or serve stale data.
- **Never compute** a value in the cache that you can't recompute from the database, unless you have a write-through story with failure handling.

**Invalidation races.**

1. Update MySQL.
2. Delete the cache key.
3. A parallel reader **refills** from a **replica that's behind**.

The stale value then lives until its TTL. Leases and **version numbers** help. So does **reading the primary** when refilling strongly consistent keys.

**Bad key design.** One huge serialized object as a single key means a tiny field change busts a **megabyte write**, and encourages dog-piling. **Split the hot fields** out.

**Multi-get amplification.** Pages that fetch 200 keys at once produce timeouts, and partial pages.

**Rehashing on node replacement.** Client-side hashing across a fleet must handle **node replacement** without moving every key at once. **Consistent hashing with virtual nodes** is the minimum.

**Proxy outages.** Mcrouter-style sidecars add a hop, and a **new outage mode** if misconfigured.

**Misleading hit rates.** Measure the **hit rate by key prefix**, not the global average. Otherwise you'll celebrate a cache that only hits on session tokens, while the expensive product queries all miss.

## What to take away

- A look-aside cache pushes correctness problems (thundering herds, stale writes) onto application code. If you see those problems, the fix usually belongs in the caching layer's protocol, not in more application-level retries.
- A lease-like token ("you own the next write for this key") is a cheap way to collapse concurrent cache fills into one, without a distributed lock.
- Segmenting a cache fleet by access pattern (hot versus cold, small versus large) stops one workload evicting another's data. A single undifferentiated pool assumes every key deserves equal cache residency, which is rarely true.
- If you replicate data across regions, consider piggybacking cache invalidation on the same stream. It's usually already there, and arrives faster than full data replication.
