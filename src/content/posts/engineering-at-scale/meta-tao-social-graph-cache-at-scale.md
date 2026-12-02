---
title: "TAO: Facebook's Graph-Aware Cache for Billions of Reads"
slug: "meta-tao-social-graph-cache-at-scale"
description: "Why generic memcache stopped fitting Facebook's social graph, and how TAO's objects-and-associations model became the read path for billions of requests."
publishedAt: "2025-08-12"
updatedAt: "2026-09-16"
category: "Meta"
tags:
  - Engineering at Scale
  - Meta
  - Caching
  - Databases
sources:
  - title: "TAO: Facebook's Distributed Data Store for the Social Graph"
    author: "Nathan Bronson et al."
    publisher: "USENIX ATC 2013"
    url: "https://research.facebook.com"
---

Facebook's **social graph** (people, posts, comments, likes, friendships) has always been **read far more often than it's written**.

- A single post might be **read thousands of times** for every time it's created.
- A friendship is **checked constantly**, but **changes rarely**.

Facebook's early architecture handled this the standard way:

- **MySQL** as the source of truth,
- **memcache** in front, to absorb read traffic.

That worked for years. But as the graph grew, the mismatch between memcache's **generic key-value model** and the actual **shape of graph data** started to show.

## Where generic caching broke down

Memcache knows nothing about **objects** or **relationships**. It just stores keys and values.

Modelling a graph (nodes, plus typed, directional **edges**, like "user A likes post B" or "user A is friends with user C") on top of a generic cache pushed a lot of complexity into **application code**:

- **cache invalidation logic**, scattered across services,
- **races** between a write and a stale read slipping through,
- **thundering herds**, when a popular object's cache entry expired and many requests hit the database at once to refill it.

None of this was a memcache bug. It was a **data-model mismatch**, and it got more painful as the graph and read volume grew.

## A cache that understands the graph

Facebook's response, described in the 2013 USENIX ATC paper *TAO: Facebook's Distributed Data Store for the Social Graph*, was a caching layer with the graph's shape **built in**:

- **Objects**: nodes, like a user or a post.
- **Associations**: typed, directional, **time-ordered** edges between them, like "authored" or "likes".

Instead of raw get/set commands, TAO exposes an **API shaped around these concepts**:

- fetch an object,
- query associations of a given type,
- get a time-ordered range of associations.

So application code **stops reinventing graph semantics** on top of a plain cache.

## A tiered, region-aware architecture

TAO's caching layer is **tiered**:

- A **leader** tier sits closest to the persistent MySQL storage. It handles **writes** and **cache misses**.
- **Follower** tiers sit closer to application servers, and serve **the bulk of reads**, refreshed from the leader tier.

That gives **read-after-write consistency within a region**: if you post a comment, you see it immediately.

Replication **across regions** is **asynchronous**. So a like count or a comment might be **briefly stale** for a user on the other side of the world.

That's a **deliberate** trade-off. For most social-graph reads, **availability and low latency** matter more than perfect global consistency at every instant.

## How a graph-aware cache goes wrong

TAO's objects-and-associations model **removes** a class of application bugs, and **introduces** a class of platform bugs.

**Association lists aren't infinite.** Typed, time-ordered association lists look like infinite feeds. In practice they're **bounded**, **sharded**, and eventually **repaired from MySQL**.

A mid-size team that copies "graph cache" into **Redis lists**, without a **repair worker**, will lose edges on eviction, and never know.

**Phantom associations.**

1. A write updates the **leader cache**.
2. It **fails to persist** to MySQL.
3. It **still replicates** a phantom association to the followers.

Users see a like that **vanishes on refresh**. Or worse, an association that **never existed** in MySQL keeps being served from a warm replica.

**Hot objects remain**, even with a domain API. A celebrity post's like list is a **supernode**. Range queries and count fields become the bottleneck, not generic get/set.

Borrow:

- the split between **"users must see their own writes"** and **"the rest of the world can lag"**,
- **leases or locking around refills**, so one viral cache miss doesn't stampede MySQL.

**Don't** borrow a **global, fully consistent graph**. Cross-region TAO is allowed to be briefly wrong about counts. If your product can't tolerate that, you aren't building TAO. You're building a distributed database, with a friendlier API.

**A mid-size version:**

- **one service** owns edge reads and writes,
- invalidation **isn't scattered**,
- every association type has a documented **cap**, **index** and **privacy check** before it ships.

## What to take away

- When a generic cache's data model doesn't match your domain, a thin domain-aware caching layer can remove a large class of invalidation bugs that would otherwise be scattered across application code.
- Separate the tier that talks to your source of truth (writes, misses) from the tiers that serve most reads, and let reads fan out from there.
- Decide explicitly which parts of the system need strict consistency (a user seeing their own write), and which can tolerate brief staleness (a like count others see). Treating everything as strict is expensive, and usually unnecessary.
- Model your cache's API around your domain's real operations, not generic get/set, once you understand your access patterns well enough to justify it.
