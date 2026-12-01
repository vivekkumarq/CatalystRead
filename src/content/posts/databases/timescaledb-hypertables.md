---
title: "TimescaleDB Hypertables: Partitioning Time Without Leaving Postgres"
slug: "timescaledb-hypertables"
description: "Chunks, chunk exclusion, compression, and retention policies: when a hypertable beats rolling your own monthly partitions."
publishedAt: "2026-08-17"
category: "Databases"
tags:
  - Databases
  - PostgreSQL
  - TimescaleDB
  - Time Series
sources:
  - title: "Hypertables and chunks"
    publisher: "Timescale documentation"
    url: "https://docs.timescale.com/use-timescale/latest/hypertables/"
  - title: "Compression"
    publisher: "Timescale documentation"
    url: "https://docs.timescale.com/use-timescale/latest/compression/"
---

TimescaleDB is Postgres with some extra machinery for time-series data. Its central idea is the **hypertable**: a parent table that sends each insert into a **chunk**, a child table covering one slice of time. You can optionally split by a second dimension too, like `device_id`.

When you query the hypertable with a time filter such as `WHERE ts >= now() - interval '1 day'`, chunks outside that range are left out of the plan entirely (**chunk exclusion**). It's the same idea as Postgres's built-in partitioning, plus conventions, policies and compression designed for telemetry.

## Chunk size is the setting you'll get wrong

- **Chunks too small:** thousands of tables, slow query planning, and autovacuum storms.
- **Chunks too big:** exclusion can't skip enough, and vacuum and index upkeep hit huge child tables.

Timescale's docs suggest choosing a chunk interval so the recent chunks fit in memory for your workload, often anywhere from hours to a week depending on how fast data arrives.

```sql
SELECT create_hypertable('metrics', by_range('ts'));
SELECT add_retention_policy('metrics', INTERVAL '90 days');
```

Splitting by a second dimension helps when a single time chunk would be enormous and you can separate it by tenant or device. But it multiplies the number of chunks, so use it when you have evidence, not by default.

## Compression turns old chunks columnar

Timescale's compression rewrites older chunks into a more column-oriented layout, controlled by its "segment by" and "order by" settings. Queries over compressed chunks can be fast for aggregates but painful for updating single rows.

The intended pattern is **recent data uncompressed (hot), older history compressed (cold)**. Unique constraints and some kinds of updates don't play well with compression, so read the compatibility list before compressing a chunk you're still correcting.

**Retention policies** drop whole old chunks. That's far cheaper than `DELETE FROM metrics WHERE ts < …`, which would bloat one huge table. If you've built your own partitions before, you already knew this. Timescale's scheduler is the difference between "we meant to drop January" and "January is still in the backup".

## What's still just Postgres

Indexes, `EXPLAIN`, the WAL and replication slots all work as normal. Some ORMs dislike partition parents, so make sure yours inserts through the hypertable's name rather than trying to target chunks. Joins to small dimension tables work fine; joining two huge hypertables on something other than time can still explode.

If your "time series" is 2,000 rows a day, a normal table is enough. If it's 50,000 device readings a second kept for 90 days, hypertables plus compression plus retention are exactly the point. And if you need PromQL and scrape-based metrics, Prometheus or Mimir may fit better than SQL, with a different query language and different ways to blow up on label cardinality.

Read Timescale's docs on hypertables and compression, then run `EXPLAIN` on a dashboard query with and without a time filter. If chunks aren't being excluded, your time condition is probably wrapped in a function the planner can't see through, and you're scanning history you already paid to partition away.
