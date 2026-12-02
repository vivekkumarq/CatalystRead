---
title: "The Caching Tier That Keeps Pinterest Fast"
slug: "pinterest-memcache-caching-tier-invalidation"
description: "Behind Pinterest's sharded MySQL fleet sits a heavy memcache layer, and the real engineering challenge was never caching reads. It was invalidating them correctly."
publishedAt: "2025-11-03"
updatedAt: "2026-09-16"
category: "Pinterest"
tags:
  - Engineering at Scale
  - Pinterest
  - Caching
  - MySQL
sources:
  - title: "Pinterest Engineering Blog"
    publisher: "Pinterest"
    url: "https://medium.com/pinterest-engineering"
---

Pinterest's product is **overwhelmingly read-heavy**.

For every pin saved, there are countless requests to render feeds, boards and related-pins modules that **read** that pin's data back out.

Serving that read volume straight from Pinterest's sharded **MySQL** fleet would need far more database capacity than the company could reasonably run.

So a large **memcache** layer sits in front of the databases:

- it absorbs the **vast majority of reads**,
- MySQL handles **writes**, and the **cache misses** that fall through.

**The caching itself is the easy part.**

The genuinely hard part, the one that causes real production incidents when it's wrong, is **keeping the cache correctly in sync** with data that's constantly changing underneath it.

## Look-aside caching as the default pattern

Pinterest's caching tier mostly follows a **look-aside** pattern:

1. A service checks the **cache** first for a key.
2. On a **miss**, it reads from **MySQL**.
3. It **populates** the cache with that result.
4. It **returns** the value to the caller.

That's simple to reason about, and keeps the cache full of data that's **actually requested**, rather than everything that could theoretically be cached.

**But it pushes the whole correctness burden onto invalidation.**

The cache only stays useful if entries are **cleared or updated promptly** whenever the underlying row changes.

And a **stale** cache entry doesn't fail loudly. It just **quietly serves wrong data**, until something notices.

```text
Read: check cache -> hit: return cached value
                   -> miss: read MySQL -> populate cache -> return
Write: update MySQL -> invalidate (or update) the corresponding cache key
```

## Why invalidation is the hard problem

Every write path that touches cached data must **also** invalidate or update **every** cache entry derived from what it just changed.

At Pinterest's scale, **one write can have several downstream cached representations**:

- the pin's own cached record,
- cached **lists** that include it,
- cached **counts**, like a board's pin count,
- a feed module that **embedded** that pin's data.

**Miss just one** of those invalidation paths, and you get a cache entry that **silently drifts** from the source of truth.

Because reads keep **succeeding** (just with stale data), these bugs surface as **confusing user reports**, not clean failures. That makes them much harder to track down than an outright cache outage.

## Guarding against cache stampedes

A cache layer that's mostly effective can still cause serious trouble at the moment it **isn't**.

If a **popular key** expires, or is invalidated, and a large number of concurrent requests **all miss at once**, they can all fall through to MySQL **simultaneously**.

That hammers a database that was sized **assuming the cache would absorb** most of that traffic. A classic **cache stampede**.

Pinterest's caching infrastructure handles this directly:

- **request coalescing** on a miss, so concurrent requests for the same key don't all independently hit the database,
- careful attention to **which keys are popular enough** that their invalidation needs special handling, instead of treating every key as equally low-risk.

## Partitioning and routing at memcache scale

At Pinterest's scale, the cache itself is **sharded** across many servers.

A **routing layer** decides which server holds a given key. It has to handle **server failures** and **pool changes** without causing a **wholesale cache-miss stampede** of its own.

A well-designed caching tier treats the **cache cluster's own availability** as something to engineer around carefully, not something assumed to always just work.

## How pin-shaped caches go wrong

Pinterest's memcache tier sits in front of a **read-heavy discovery** product: boards, pins, homefeed fragments.

**Invalidation is the hard part.** A pin edit must bust:

- the **pin object**,
- **board previews**,
- **search snippets**,
- maybe a **recommendation feature**.

Otherwise users see the **old image forever**.

A mid-size version: a **list of derived keys per mutation**, generated in **one library**. Not ad hoc deletes scattered across five endpoints.

**TTL-only caching for user-edited content.** **Five minutes** of the wrong price, or the wrong alt text, is a **support queue**.

**Over-invalidation.** Deleting a **huge prefix** on every save is a **self-inflicted thundering herd**.

**Put a version in the key** when the writer can afford it.

**Multi-layer caches.** **Multiple cache layers** (CDN, edge, memcache, local), each with **different TTLs**.

A fix appears to work in the app, and **fails in the image CDN**. **Document the order** of busts.

**Viral pins.** **Hot keys** for viral pins need **replica fan-out**, or **request coalescing**.

**Leaking private boards.** **Never cache authorization decisions** next to public pin JSON, **without including the viewer in the key**. Pinterest-like products **leak private boards** that way.

**Measure stale views.** Measure **stale-view complaints** as a **reliability metric**.

If you can't explain, for a given write, **exactly which keys die**, you don't have a cache. You have a rumour, with RAM.

## What to take away

- Look-aside caching is simple, but budget real engineering for invalidation correctness, not just populating the cache. That's where the real bugs live.
- List every cached representation one write can affect (the object itself, counts, lists it appears in) before assuming your invalidation logic is complete.
- Protect popular keys against stampedes, with request coalescing or similar. Don't assume your database can absorb a sudden flood of concurrent misses.
- Treat stale-cache bugs as a separate failure category from cache-miss failures. They fail silently, and need different detection.
- Design the cache cluster's own routing and failover so one server's failure doesn't become a stampede against your primary datastore.
