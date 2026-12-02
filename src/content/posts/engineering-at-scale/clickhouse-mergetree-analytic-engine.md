---
title: "ClickHouse MergeTree: Why Analytics Inserts Are a Background Merge, Not a B-Tree Update"
slug: "clickhouse-mergetree-analytic-engine"
description: "How ClickHouse's MergeTree family stores data in immutable parts and merges them in the background, which is why inserts are fast and mutations are not."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "ClickHouse"
tags:
  - Engineering at Scale
  - ClickHouse
  - Databases
  - Analytics
sources:
  - title: "MergeTree Engine Family"
    publisher: "ClickHouse"
    url: "https://clickhouse.com/docs/en/engines/table-engines/mergetree-family/mergetree"
  - title: "Parts and merges"
    publisher: "ClickHouse"
    url: "https://clickhouse.com/docs/en/optimize/sparse-primary-indexes"
---

ClickHouse is fast at **scanning** because it's columnar, compressed and sparsely indexed.

It's fast at **ingesting** because it doesn't maintain a B-tree of rows for every insert. Instead, **MergeTree**:

1. writes each insert as a sorted, immutable **part** (a directory of column files),
2. later **merges** parts into bigger ones in the background.

It's like an LSM tree, with extras shaped for analytics.

The **primary key** is an ordered prefix used to **skip** chunks of data (granules). It isn't a uniqueness constraint, unless you make it one.

Once you understand parts, a lot of ClickHouse behaviour stops looking like bugs.

## Inserts want batches

A tiny insert creates a tiny part. With too many parts:

- the server hits `too many parts`,
- merges fall behind,
- queries suffer.

The fix is **batching** (thousands of rows per insert), async inserts, or a buffer table.

The primary key (the `ORDER BY`) decides the physical sort order. Choose it for the filters you actually run. `(event_date, user_id)` helps skipping. A UUID that's never filtered on doesn't.

**Granules** (8,192 rows by default) are the unit of skipping. The sparse index isn't a B-tree lookup of one row.

Fetching a single UUID from a huge table is the wrong sport for ClickHouse. Use a key-value store.

## Mutations, deletes, and ReplacingMergeTree

**`ALTER DELETE` is a mutation** that rewrites parts. It isn't an OLTP delete. GDPR deletes need planning.

**`ReplacingMergeTree` and `CollapsingMergeTree`** represent updates as extra rows, which collapse together at merge time.

- Until the merge happens, queries may see duplicates.
- Or you use `FINAL`, which is expensive.

That's the contract. If you need unique rows immediately, you've picked a difficult path in ClickHouse.

**Materialized views** on MergeTree are insert triggers that write into other MergeTrees. They're fantastic, and they multiply the pressure from parts.

## How MergeTree goes wrong

**One insert per event.** A microservice inserts every event individually. 20,000 parts later, the cluster is stuck.

The fix: a Kafka engine table or a batcher, plus alerts on `parts_to_delay_insert`.

**`OPTIMIZE TABLE FINAL` during business hours** on a huge table, because a dashboard wanted `FINAL` semantics.

**Partitions that are too fine.** A partition per hour per customer means millions of partitions. Partition by month or day, not by a high-cardinality ID.

**TTL on the wrong expression.** TTL can drop old partitions cheaply, *if* you partitioned by time. TTL on a non-partition expression may rewrite data instead.

**Ignoring compression codecs.** Per-column codecs (`ZSTD`, `Delta`) are free performance, if you set them on the right types.

**Skipping `ORDER BY` design.** Then every query is a full scan with extra steps.

Some more lessons:

- **The background merge is the write path.** Budget CPU for merges.
- **Check your query logs.** Compare granules selected against total granules. If they're equal, your `ORDER BY` is wrong.
- **Don't run ClickHouse like Postgres** with ORM updates. Append facts.
- **Give each table its own buffer or Kafka consumer group**, so retries don't create duplicate parts with different checksums that never collapse.
- **Keep replays honest** with idempotency keys in each batch, or a version column in a ReplacingMergeTree.
- **Set a limit on merge time.** Operators should know how long the longest merge may run before it counts as stuck. A merge that sits for hours is a silent capacity leak.

## What to take away

- Batch inserts, so the engine merges parts, not a folder of one-row files.
- Design `ORDER BY` for skipping, not for uniqueness theatre.
- Treat mutations as batch jobs. Represent updates as extra rows if you can.
- Partition by time for cheap drops, and alert on part counts.
