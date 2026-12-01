---
title: "Table Partitioning Strategies That Actually Pay Off"
slug: "table-partitioning-strategies"
description: "A comparison of range, list, and hash partitioning strategies, when each one earns its operational complexity, and when it's premature."
publishedAt: "2024-12-02"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - SQL
  - PostgreSQL
  - Scalability
  - Data Modeling
---

**Partitioning** splits one big table into smaller physical pieces that still look like a single table to your queries. It's often sold as a speed feature, but the first honest question is whether you need it at all.

A well-indexed table with a few hundred million rows on decent hardware is often still perfectly fast. Partitioning earns its complexity when it solves a specific operational problem:

- deleting old data in bulk;
- index bloat on a huge table;
- queries that only ever touch a narrow slice of the data.

"The table got big" isn't enough on its own.

## Range partitioning: the common case

**Range partitioning** splits a table by ranges of a value, almost always a date. It solves something indexes alone can't: cheap deletion of old data.

Dropping last year's partition is a quick metadata change: `DROP TABLE` on that one partition, effectively instant. Compare that with a `DELETE` that has to find and remove millions of rows, write a log record for each, and leave dead rows behind for autovacuum.

```sql
CREATE TABLE events (
    id bigint,
    event_type text,
    created_at timestamptz NOT NULL,
    payload jsonb
) PARTITION BY RANGE (created_at);

CREATE TABLE events_2025_01 PARTITION OF events
    FOR VALUES FROM ('2025-01-01') TO ('2025-02-01');

CREATE TABLE events_2025_02 PARTITION OF events
    FOR VALUES FROM ('2025-02-01') TO ('2025-03-01');

-- Instant, not a scan-and-delete
DROP TABLE events_2025_01;
```

The other benefit is **partition pruning**. If a query filters on `created_at`, the planner skips the partitions that can't match. Query speed stays flat as the table grows, as long as your queries actually filter on the partition key.

## List and hash partitioning: narrower uses

**List partitioning** splits by specific values, like a `region` or `tenant_id` column. It helps when different groups really behave differently or have different life cycles, for example archiving one region's data on a different schedule.

**Hash partitioning** spreads rows across a fixed number of partitions using a hash of a key. It's only for spreading write load and index size evenly when there's no natural range or list to split on. It gives up pruning for range queries completely, because hash values don't keep any order.

```sql
CREATE TABLE user_sessions (
    user_id bigint,
    session_id uuid,
    started_at timestamptz
) PARTITION BY HASH (user_id);

CREATE TABLE user_sessions_p0 PARTITION OF user_sessions
    FOR VALUES WITH (MODULUS 4, REMAINDER 0);
-- ... p1, p2, p3
```

## What partitioning doesn't fix

- **It doesn't replace indexes.** Each partition needs its own indexes. You can define them on the parent and Postgres copies them down.
- **Queries without the partition key scan everything.** That can be slower than one big table, because the planner has to open dozens of partitions.
- **It doesn't shrink your data.** Same rows, same storage, just reorganised into smaller pieces.
- **Constraints get harder.** Foreign keys pointing at a partitioned table, and unique constraints that don't include the partition key, have real restrictions in Postgres. These are easy to discover only after the migration is already in production.

## When it's worth it

The trigger is rarely a row count on its own. It's a specific pain: `VACUUM` taking hours on one enormous table, bulk deletes timing out or bloating the table, or a clear, stable pattern where 95% of queries touch only the last 30 days. If none of those are true yet, partitioning early mostly adds migration risk and odd query-planning cases, with nothing to show for it.

## A real way this goes wrong

A table is hash-partitioned by `id` "for scale". But every query is `WHERE created_at > now() - 7 days`, with no id, so every partition gets scanned, and maintenance is harder than with one table. Elsewhere, monthly range partitions are never dropped, and 400 partitions make query planning slow.

The fixes: partition on the column your queries filter by, keep the number of partitions sensible, and automate dropping or detaching old ones.

## When it's the wrong tool

Below a few tens of millions of rows that already index well, don't bother. Partitioning won't make up for a missing index. Don't hash-partition time-series data that you always query by time. Use partitioning when you need cheap retention and pruning you can actually see working in `EXPLAIN`.
