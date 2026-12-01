---
title: "Time-Series Databases: When to Reach for One"
slug: "time-series-databases-when-to-reach-for-one"
description: "When a time-series database earns its place over a general-purpose one, and what you give up in exchange for the speed it buys you."
publishedAt: "2025-07-28"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - Time-Series
  - Data Modeling
  - Scalability
  - Analytics
---

A table with a timestamp column isn't automatically a time-series problem. Time-series data has two specific habits:

- **How it's written:** rows are only ever added, almost always stamped "now", and old rows are essentially never changed.
- **How it's read:** you scan ranges of time and usually summarise them (averages, percentiles, per-minute buckets) rather than fetching single rows by id.

Think of a smart electricity meter sending a reading every second, and a dashboard showing "average use per hour this week". When both habits hold at real volume, a general-purpose database starts working against itself, and that's the signal to consider something built for the job.

## Why a plain table struggles

Picture a normal table with a B-tree index on `timestamp`, taking a reading every second from a few thousand devices. It grows fast. Every row carries overhead that a system built for narrow, append-only rows doesn't pay: version information for MVCC in Postgres, plus an entry in every index.

Summary queries like "average CPU per minute over the last day" have to scan and calculate over millions of raw rows each time, unless you build and maintain the summary yourself.

```sql
-- Works, but re-scans raw rows every single time it runs
SELECT date_trunc('minute', recorded_at) AS minute,
       avg(cpu_pct) AS avg_cpu
FROM metrics
WHERE recorded_at > now() - interval '1 day'
GROUP BY 1
ORDER BY 1;
```

## What time-series databases do differently

TimescaleDB (a Postgres extension), InfluxDB and ClickHouse all use the same core tricks, implemented differently:

- **Automatic partitioning by time.** Old data is stored in chunks that can be dropped or compressed whole, instead of deleted row by row.
- **Column-based storage for the values.** Readings from the same sensor sit next to each other and are numerically similar, so they compress extremely well.
- **Continuous aggregates.** Summaries are updated bit by bit as new data arrives, instead of being recalculated from raw rows on every query.

```sql
-- TimescaleDB: a materialized, incrementally-refreshed rollup —
-- the minute-level average is precomputed, not recalculated per query
CREATE MATERIALIZED VIEW metrics_per_minute
WITH (timescaledb.continuous) AS
SELECT time_bucket('1 minute', recorded_at) AS minute,
       device_id,
       avg(cpu_pct) AS avg_cpu
FROM metrics
GROUP BY minute, device_id;
```

That last feature is usually the biggest practical win. A dashboard showing "last 24 hours by minute" reads a small, pre-computed table instead of re-summarising raw data on every page load, however much raw data has piled up.

### Throwing old data away is built in

Time-series data almost always has a natural expiry. Nobody needs per-second readings from three years ago, though they might want that period's daily average. Time-series databases make dropping old raw data cheap, while keeping the summaries, because it reuses the same time-based chunks:

```sql
-- Drop raw data older than 30 days; the continuous aggregate above
-- already holds the minute-level rollup, so nothing is actually lost
SELECT add_retention_policy('metrics', INTERVAL '30 days');
```

In a plain table, the equivalent is either a scheduled `DELETE` grinding through millions of rows, or partitioning tricks you build yourself. That's exactly the plumbing a time-series database gives you for free.

## What you give up

Specialised time-series databases are usually weak at, or unsuited to, arbitrary joins, everyday transactional updates and general application data. Use one as your main application database for non-time-series data and it struggles in the same way a general database struggles with time-series data.

That's why **TimescaleDB** is often the first thing to try. It's still Postgres, so normal joins, foreign keys and transactions keep working, with time-series features added on top, rather than a whole new system with its own query language to learn.

## When to actually switch

The trigger isn't "we have timestamps". It's a specific pain: summary queries over history getting slower as data grows, clean-up jobs becoming a chore, or storage costs outgrowing what compression in a normal database can fix. Below that point, a well-indexed table plus a scheduled summary job is often simpler than adding a whole new kind of database.

## A real way this goes wrong

Metrics land in Postgres as `(ts, device, value)` with a B-tree on `ts`. The number of devices explodes, vacuum never finishes, and dashboards time out. A time-series database would have compressed, summarised and expired the data.

The opposite mistake happens too: a team uses a time-series database for customer orders because it was fast at inserts, and then updates and joins become painful.

The real question is the data's life cycle. If you mostly add, expire and summarise by time, use a time-series database or a partitioned table. If you change rows that relate to other rows, use a general database.

## When it's the wrong tool

A dedicated time-series database is overkill for 10,000 points a day, and it's the wrong home for billing ledgers. And don't attach unlimited labels or tags, like trace ids, to each data point. Every unique combination becomes its own series and the count explodes. Reach for one when your volume and retention would punish a normal table, and you can live with its way of querying.
