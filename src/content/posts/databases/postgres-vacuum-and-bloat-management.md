---
title: "Postgres VACUUM and the Bloat It's Fighting"
slug: "postgres-vacuum-and-bloat-management"
description: "What Postgres's VACUUM process is actually cleaning up, why tables bloat despite it, and how to keep autovacuum from falling behind."
publishedAt: "2025-06-06"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - PostgreSQL
  - Performance
  - Maintenance
  - MVCC
---

`VACUUM` comes up in Postgres troubleshooting all the time. Usually the complaint is a table that's mysteriously bigger than its row count suggests, or a query that's slower than the same query on a table with more real data. Both trace back to one thing. Postgres never deletes old row versions immediately (that's how MVCC works), and VACUUM is the process that cleans them up later.

## Why dead rows pile up

An `UPDATE` in Postgres doesn't change a row in place. It writes a new version and marks the old one as expired. A `DELETE` just marks the row expired. Neither frees the space straight away, because another transaction's snapshot might still need to see the old version.

VACUUM's job is to come back once it's safe, when no running transaction could still need those old versions, and mark that space as free to reuse. The old versions are called **dead tuples**.

```sql
-- See how much of a table is actually dead tuples right now
SELECT relname, n_live_tup, n_dead_tup,
       round(n_dead_tup::numeric / GREATEST(n_live_tup, 1) * 100, 1) AS dead_pct
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC
LIMIT 10;
```

## VACUUM frees space, but the file doesn't shrink

This surprises people. A normal `VACUUM` marks dead space as reusable **for future inserts and updates on the same table**, but it doesn't shrink the file on disk or give space back to the operating system. So a table that had one huge delete can stay physically large forever. Postgres will reuse the space; the file just won't get smaller.

Only `VACUUM FULL` rewrites the table into a new, compact file, and it holds an exclusive lock the whole time, blocking every read and write. Don't run it on a live production table without real downtime. Use **pg_repack** instead, which gets the same result by building a copy and swapping it in, without the long lock.

## Why autovacuum falls behind

**Autovacuum** runs automatically on each table once enough of it has changed. That's controlled by `autovacuum_vacuum_scale_factor`, which defaults to 0.2, meaning 20% of the table. On a huge table, 20% is an enormous number of rows before anything happens.

And when it does run, it's deliberately slowed down (`autovacuum_vacuum_cost_limit`) so it doesn't starve your app's queries of disk. A high threshold plus a throttled cleaner is exactly why big, busy tables fall behind while small ones stay clean on their own.

```sql
-- Tune autovacuum more aggressively for one specific hot table,
-- rather than changing the global default for every table
ALTER TABLE orders SET (
    autovacuum_vacuum_scale_factor = 0.02,
    autovacuum_vacuum_cost_limit = 2000
);
```

### The wraparound danger

VACUUM has a second job that's easy to forget: **freezing** old transaction ids. Postgres's transaction counter is 32 bits, so it eventually wraps around. Without freezing, old data could suddenly look like it's "in the future".

If autovacuum can't keep up, often because a long-open transaction is blocking it, Postgres eventually protects your data by forcing itself into a single-user, vacuum-only mode. That's a full outage. Running `SELECT datname, age(datfrozenxid) FROM pg_database;` regularly is a cheap early warning that most teams only add after their first incident.

## Staying ahead of it

- Track dead tuples (`n_dead_tup`) and bloat percentage all the time, not just when something's already slow.
- Lower `autovacuum_vacuum_scale_factor` for your biggest, busiest tables, rather than changing it globally.
- Treat any transaction left open for more than a few minutes as an incident. A forgotten `BEGIN` in someone's psql window, or a connection pool that doesn't close transactions promptly, quietly blocks vacuum across the **whole** database, not just the tables it touched.

## A real way this goes wrong

Someone tunes autovacuum to be gentler because it "used too much CPU". A busy queue table then never gets vacuumed properly: it grows to 40 GB holding 2 GB of live data, and index-only scans stop working. Later, a wraparound emergency freezes the whole cluster at peak traffic.

The fix is to stop treating vacuum as optional. Watch transaction age, bloat estimates and how busy the autovacuum workers are. Use aggressive settings on high-churn tables, and lower `FILLFACTOR` where it helps, which leaves free space in each page so updates can stay on the same page.

## What vacuum can't fix

Running `VACUUM FULL` during business hours isn't a routine fix for bloat; it locks the table. No amount of vacuum tuning fixes a design that updates one row 10,000 times a second when it should be appending new rows. Never turn autovacuum off. And for append-only time-series data, partition by time and drop old partitions instead. Vacuum keeps MVCC tidy; it doesn't replace good schema design.
