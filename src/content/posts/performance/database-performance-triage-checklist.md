---
title: "Database Performance Triage Checklist"
slug: "database-performance-triage-checklist"
description: "When a database is suddenly slow, the order you check things in matters. A triage sequence that finds the real cause before you start guessing."
publishedAt: "2025-05-24"
updatedAt: "2026-09-16"
category: "Performance"
tags:
  - Performance
  - Database
  - SQL
  - Troubleshooting
---

Database performance incidents have a particular shape. Once you find the cause, the fix is usually small: an index, a rewritten query, a connection pool setting. But finding it can eat hours if you guess instead of following a process.

A triage order that checks the most likely, cheapest causes first saves those hours. It's like a doctor checking temperature and blood pressure before ordering an MRI.

## Step 1: make sure it's actually the database

Before touching the database, confirm the slowness really is there and not further up.

**Connection pool exhaustion** in the application looks exactly like a slow database: requests queue and time out. But the database itself sits nearly idle, because every query that does get through runs fine. The waiting is all for a free connection.

```sql
-- Postgres: are queries actually running slow, or just queued?
SELECT pid, now() - query_start AS duration, state, query
FROM pg_stat_activity
WHERE state != 'idle'
ORDER BY duration DESC;
```

If `pg_stat_activity`, or your database's equivalent, shows mostly idle connections and short query times while the app reports timeouts, the problem is almost certainly pool size or a leaked connection, not the database.

## Step 2: find what's actually slow

Once you know real queries are taking real time, find out which ones. Most databases tell you directly, so you don't have to guess from application logs.

```sql
-- Postgres, with pg_stat_statements enabled
SELECT query, calls, mean_exec_time, total_exec_time
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 20;
```

Sort by **total** time first, not average time. A query that takes 5 ms but runs ten thousand times a minute often adds more load than one that takes 500 ms but runs once an hour. The frequent, fast query is also often the easier fix, since it's usually an N+1 pattern rather than a genuinely hard query.

## Step 3: check the usual structural causes

Take the slow query and run it through `EXPLAIN ANALYZE`. Look for the patterns behind most real slow queries:

- a full scan of a large table where an index should do the filtering;
- a poor join order, chosen because the planner's statistics are out of date;
- an index that exists but is on the wrong combination of columns for how the query filters and sorts.

**Stale statistics** are worth checking specifically, because they're invisible in the query itself. The query and its indexes can be identical to yesterday, when it ran fine, and today it's slow purely because the planner's row estimates drifted after a big data change. Running `ANALYZE`, or your database's equivalent, is a cheap first thing to try before rewriting anything.

## Step 4: look below the query

If individual queries look fine but the database is still under strain, check two more things.

**Lock contention:** a long-running transaction holding a lock that everything else queues behind.

**Resource saturation:** CPU, disk I/O and the **cache hit ratio**. A low buffer cache hit ratio means the database keeps reading from disk data it should be serving from memory. That shows up as everything being a bit slower, rather than one obviously bad query. It usually means too little memory was allocated, or the working data set has outgrown what you provisioned.

## Keep the order, not just the list

The value is in the **order**. Each step is cheaper than the next and rules out a common cause.

Jumping straight to "let's add an index" skips the possibility that the database was never the bottleneck, or that a lock held by some unrelated transaction is the real problem, which no index would fix. Follow the steps in order, and most incidents are solved at step two or three without a deep dive into query planning.

## A real way this goes wrong

CPU is high, so someone adds a read replica. Only later does anyone check `pg_stat_activity` and find a missing index and a transaction that's been sitting idle for an hour. Elsewhere, a cache gets added in front of a 4-row table. The checklist was skipped: locks, full scans, bloat, a chatty ORM, and only then hardware.

The mistake is scaling out a bad query. Explain the biggest consumers, fix the statement, and only then talk about bigger machines.

## When a checklist isn't the tool

If the site is down because the disk is full, skip the checklist and free some space. Don't tune Postgres to hide an N+1 you can already see in the logs. A checklist is for systematic triage. It doesn't replace running `EXPLAIN` on the actual query.
