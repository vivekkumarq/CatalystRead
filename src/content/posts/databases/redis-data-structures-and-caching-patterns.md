---
title: "Redis Data Structures and the Caching Patterns Built on Them"
slug: "redis-data-structures-and-caching-patterns"
description: "A tour of Redis's core data structures and the caching, rate-limiting, and leaderboard patterns each one is actually built for."
publishedAt: "2025-06-24"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - Redis
  - Caching
  - Performance
  - Backend
---

If you treat Redis as "a place to cache JSON strings by key", you're missing most of what it's good at. Redis shows up as a cache, a rate limiter, a leaderboard, a session store and a job queue because each of its data structures fits a particular access pattern.

Picking the structure that matches your pattern is usually the difference between a neat one-liner and a fragile pile of application code re-implementing something Redis already does atomically.

## Strings: the obvious case, with a hidden feature

Simple key-value caching uses strings. The detail worth knowing is that `SET` with `EX` and `NX` does more than it seems:

```
SET session:abc123 '{"user_id": 42}' EX 3600 NX
```

`EX 3600` sets it to expire in an hour. `NX` means "only set this if the key doesn't already exist". Together, they make this single command a correct, atomic **distributed lock**: only one caller can win. Most Redis locking libraries are built on exactly this. Reaching for a separate library when this one line already does it is a common case of not knowing the primitive exists.

## Hashes: stop scattering keys around

Storing each field of an object as its own key (`user:42:name`, `user:42:email`) works but scales badly. You can't atomically fetch "everything about this user", and expiring the object means remembering to delete every key. A **hash** groups the fields under one key:

```
HSET user:42 name "Ava" email "ava@example.com" plan "pro"
HGET user:42 plan
EXPIRE user:42 3600
```

One key, one expiry, and `HGETALL` fetches the whole object in one round trip. It's almost always a better shape than a JSON string for "cache this database row", because you can change one field (`HSET user:42 plan "enterprise"`) without reading, decoding, changing and rewriting the whole blob.

## Sorted sets: leaderboards and time-ordered queues for free

A **sorted set** keeps its members automatically ordered by a score. Adding a member and reading a range are both fast (logarithmic). That makes it the natural tool for leaderboards, priority queues and rate-limiting windows, not something to rebuild with a list and manual sorting.

```
ZADD leaderboard 1500 "player_42"
ZADD leaderboard 2200 "player_7"
ZREVRANGE leaderboard 0 9 WITHSCORES     -- top 10
ZRANK leaderboard "player_42"             -- this player's rank
```

For a **sliding-window rate limiter**, use a timestamp as the score instead of a game score:

1. Add the current request's timestamp.
2. Remove everything older than the window with `ZREMRANGEBYSCORE`.
3. `ZCARD` gives you the number of requests in the window.

That's a handful of atomic commands and no separate counting logic. Compare it with running this against your SQL database on every leaderboard view:

```sql
-- What you'd otherwise run against Postgres on every leaderboard read,
-- with none of Redis's in-memory speed and a real risk of it becoming
-- the slowest query on the page under load
SELECT player_id, score,
       RANK() OVER (ORDER BY score DESC) AS rank
FROM scores
ORDER BY score DESC
LIMIT 10;
```

### Sets and lists: membership and ordered work

**Sets** give you instant membership checks with `SADD` and `SISMEMBER`, useful for de-duplicating events or tracking which users have seen a feature. They also do set maths: `SINTER` on two users' "liked" sets finds their shared interests in one line, where SQL would need a join and a `DISTINCT`.

**Lists** can back a simple job queue with `LPUSH` and `BRPOP`. The blocking pop lets a worker wait for work efficiently instead of constantly polling.

## The caching pattern that needs care

The part of "just cache it in Redis" that bites teams isn't writing to the cache. It's invalidation, and the **thundering herd**: a popular key expires, and a burst of requests all miss together and hammer the database at once.

The usual fix combines two things: a short expiry with a little random jitter, so keys don't all expire together, and the `SET ... NX` lock above, so only one request refills the cache while the others wait briefly or serve slightly old data. Build that once as a shared helper rather than reinventing it for every feature.

## A real way this goes wrong

A cache does `GET` then `SET` with no lock. When a key expires, 200 pods hit the database for the same thing at once.

Another feature stores a changeable object as a plain string and rewrites the whole thing to change one field. Two writes at the same time, and one person's change is lost.

A third uses a list as a job queue with no way to notice a crashed worker. Jobs get lost, or run twice.

The common mistake is picking a structure without thinking about concurrency. Use locks or request coalescing against thundering herds, hashes for partial updates, and a real queue with acknowledgements for work that must not be lost.

## When Redis is the wrong tool

Redis isn't the place to keep the true record of money. Don't use it as a cache if you can't explain how entries get invalidated. Never run `KEYS` in production; it blocks the server while it scans every key. For tiny, static config, an in-process cache can beat Redis. Use Redis when one of its structures fits your problem and losing cached data is acceptable, or when you run it as a proper datastore with persistence settings you understand.
