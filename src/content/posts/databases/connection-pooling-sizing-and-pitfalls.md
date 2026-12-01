---
title: "Connection Pooling: Sizing It Right and Avoiding the Pitfalls"
slug: "connection-pooling-sizing-and-pitfalls"
description: "Why connection pool sizing is a math problem, not a guess, and the deadlocks, leaks, and saturation bugs that show up when it's sized wrong."
publishedAt: "2024-11-14"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - PostgreSQL
  - Performance
  - Connection Pooling
  - Backend
---

When a database seems slow under load, the natural reaction is to raise `max_connections` and the pool size until the errors stop. That usually makes things worse.

Each database connection is expensive. In Postgres it's literally a separate operating system process with its own memory. More connections fighting over the same CPU cores and disk means more time spent switching between them, and less real work done.

A **connection pool** keeps a small set of connections open and lends them out, so your app doesn't pay to open a new one for every request.

```flow
{
 "title": "Why a smaller pool can be faster",
 "metrics": [
  "DB CPU",
  "Avg query"
 ],
 "nodes": {
  "app": "🖥️ App servers@0,50",
  "pool": "🔁 Pool@40,50",
  "db": "🐘 Postgres (8 cores)@90,50"
 },
 "steps": [
  {
   "t": "Opening connections is slow",
   "s": "Each new connection costs a TCP + TLS handshake and a server process. A pool keeps some open and reuses them.",
   "add": "app pool db app-pool pool-db"
  },
  {
   "t": "Too many connections",
   "tag": "problem",
   "s": "Someone sets the pool to 200 per server. The database now juggles hundreds of active queries on 8 cores, switching between them constantly.",
   "go": [
    [
     "pool>db!: 600 active"
    ]
   ],
   "m": {
    "DB CPU": "!100%",
    "Avg query": "!480 ms"
   }
  },
  {
   "t": "Shrink it",
   "tag": "fix",
   "s": "Cap active connections near what the database can run at once, roughly cores × 2 plus disks. Extra requests wait briefly in the pool.",
   "go": [
    [
     "app>pool: wait a few ms"
    ],
    [
     "pool>db: 20 active"
    ]
   ],
   "m": {
    "DB CPU": "70%",
    "Avg query": "+12 ms"
   }
  },
  {
   "t": "Set a wait timeout",
   "tag": "result",
   "s": "If the pool is exhausted, fail fast with a clear error instead of hanging forever.",
   "k": "More connections doesn't mean more throughput once the database is saturated."
  }
 ]
}
```

## Pool size isn't about how many users you have

A common mistake is sizing the pool to the number of users or requests you expect at once. The pool should match how many connections can be **actively working** at the same time, which is limited by CPU cores and disk, not by how popular your app is. Postgres's documentation and the PgBouncer and HikariCP communities all point to roughly:

```
connections = ((core_count * 2) + effective_spindle_count)
```

On a modern server with fast SSDs, that's often surprisingly small: 10 to 20 connections handling thousands of requests a second. That works because each query only holds a connection for a few milliseconds.

A pool of 200 connections against an 8-core database doesn't give you more throughput. It gives you 200 processes fighting over 8 cores, queueing behind context switches and lock waits that a smaller pool would never hit. It's like a restaurant kitchen with 8 cooks: letting 200 waiters into the kitchen doesn't cook food faster.

```sql
-- Check what's actually happening before resizing anything:
-- how many connections are open, and how many are truly active
SELECT state, count(*)
FROM pg_stat_activity
WHERE datname = current_database()
GROUP BY state;
```

If the pool looks "full" but most connections show as `idle` rather than `active`, you don't have a capacity problem. Connections are being held and not used, which points to how your app uses the pool, not to `max_connections`.

## The mistake that really causes outages: pool deadlock

The classic incident isn't a pool that's too small. It's code that takes a connection from the pool and then, before giving it back, asks the **same pool** for a second one.

Under load, every thread can end up holding one connection and waiting for a second, with none left to give. Every request hangs until something times out. That's a deadlock in your app, not in the database. It shows up most often with ORMs that quietly open a connection per nested query or per thread inside one request.

```python
# This pattern exhausts the pool under concurrency:
# thread A holds conn 1, waits for conn 2
# thread B holds conn 1 (its own), waits for conn 2
# if pool_size < 2x concurrent requests using this pattern, everyone hangs
with pool.connection() as conn1:
    result = conn1.execute(query_a)
    with pool.connection() as conn2:   # nested acquisition, same pool
        conn2.execute(query_b, result)
```

The fix is nearly always structural. Pass the connection you already have down to the code that needs it, or use exactly one connection per unit of work (one request, one job, one transaction) and never take a second one from the same pool.

## PgBouncer and its catch

When there are lots of short-lived clients, like serverless functions or a big fleet of app instances each with their own pool, a proxy such as **PgBouncer** in transaction mode can help. It shares a few real database connections among many clients, lending one out only for the length of a single transaction.

The catch: anything tied to a specific session can break silently, because your next statement may run on a different connection. That includes prepared statements, session-level `SET` variables, and advisory locks.

## Sizing in practice

Treat the formula as a ceiling, not a target, and load test to find where throughput actually stops improving. It's usually well below what intuition suggests.

Then set the pool's wait timeout short: a few seconds, not the common default of 30. If the pool runs out, you want a fast, visible failure, not a slow-motion outage where every request quietly queues until the service falls over.

## A real way this goes wrong

Forty pods each have a pool of 50, but Postgres allows only 200 connections in total. A deploy brings up new pods while the old ones are still draining, and queries pile up waiting for connection slots.

A second bug makes it worse: the pool was sized for average load, but each request holds its connection while making an outbound HTTP call. Fifty users in flight tie up fifty connections that are doing nothing.

The fixes: set one overall connection budget across all pods, use PgBouncer in transaction mode if you need to share connections, and never hold a database connection while waiting on other I/O.

## When pooling isn't the answer

A huge pool won't hide slow queries. If a script opens a brand-new connection for every query, yes, use a pool, but a tiny one. If your ORM has a pool and a sidecar has another, count them as one budget. Thousands of short serverless functions may need a proxy rather than a big in-process pool. Size pools only once you can name three numbers: `max_connections`, how many app replicas you run, and how long each request holds a connection.
