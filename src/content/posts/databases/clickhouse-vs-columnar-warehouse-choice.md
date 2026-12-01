---
title: "ClickHouse vs a Cloud Columnar Warehouse: Pick the Failure Mode"
slug: "clickhouse-vs-columnar-warehouse-choice"
description: "MergeTree local execution versus elastic warehouses: when you want ClickHouse's latency, and when you want Snowflake/BigQuery's isolation."
publishedAt: "2026-08-12"
category: "Databases"
tags:
  - Databases
  - ClickHouse
  - Analytics
  - Columnar
sources:
  - title: "ClickHouse Architecture"
    publisher: "ClickHouse documentation"
    url: "https://clickhouse.com/docs/en/development/architecture"
  - title: "Dremel: Interactive Analysis of Web-Scale Datasets"
    author: "Sergey Melnik et al."
    publisher: "VLDB 2010"
    url: "https://research.google/pubs/pub36632/"
---

ClickHouse and cloud warehouses like Snowflake, BigQuery and Redshift RA3 all store data **by column** rather than by row, and both can chew through huge event logs. But they go wrong in different ways.

**ClickHouse** is a cluster you run yourself, or buy as a service that still feels like one. Each server keeps its own data (shared-nothing) in its **MergeTree** engine. Inserts create **parts**, background merges combine them, and queries read local disks or object storage with a cache.

**Cloud warehouses** separate **storage**, in object stores like S3, from **compute** that can scale up and down. They give stronger isolation between teams, but weaker promises that a query will come back in 50 ms.

## ClickHouse: keep the hot data close to the CPU

MergeTree sorts data by its primary key, which is really a sparse index, so a filter on that key can skip whole blocks of rows (granules).

`ORDER BY (tenant, ts)` makes one tenant's dashboard fast, but makes "all tenants, last 90 days" a big scan.

Inserts should be **batched**. Lots of tiny inserts create too many parts and a backlog of merging, much like compaction debt in an LSM tree. Engines like `ReplacingMergeTree` remove duplicates only when parts merge. If you need queries never to see duplicates, you pay for it with `FINAL`, or need a different design.

```sql
CREATE TABLE hits (...) ENGINE = MergeTree
ORDER BY (site_id, event_time);
```

Replication (ReplicatedMergeTree with ClickHouse Keeper) is a cluster you can get wrong: split brain, too many parts, a backlog of pending mutations. The reward is sub-second analytics on a system whose internals you can actually inspect in `system.parts`.

## Warehouses: pay for isolation and the SQL ecosystem

BigQuery (descended from Google's Dremel) and Snowflake shine when many teams share data without sharing failures, when you want features like time travel and clones, and when you don't want to think about parts at all. Instead of merge debt, you deal with cold starts and competition for slots or credits.

Hitting tens-of-milliseconds latency for user-facing product analytics is harder, though; these systems were built for analysts and data pipelines.

ClickHouse's SQL is evolving quickly but it isn't Postgres: window functions, joins and dictionaries have sharp edges. Warehouses usually win on compatibility with BI tools and on governance catalogues. ClickHouse often wins on **online** analytics inside your product (feature stores, product dashboards, logs), if you can handle running it.

## How to choose

- **A product page waits on the query?** Prototype ClickHouse, or a managed ClickHouse, and measure your insert and merge patterns.
- **Your users are notebooks and dbt, and the data already sits in S3 or GCS?** A warehouse saves you from running a second, very different kind of system.
- **Need both?** It's common to land data in object storage, use a warehouse for heavy SQL, and ClickHouse for the fast serving slice, accepting the usual cost of dual writes or CDC.

Don't pick ClickHouse to save money on a 2 TB dataset that a warehouse would price as a rounding error, then spend a senior engineer's time managing parts. And don't pick BigQuery for a tenant dashboard that must answer in 10 ms.

Read ClickHouse's architecture notes on parts and the Dremel paper on separating storage from serving. Then look at your latency target: an interactive product, or flexible analysis for analysts? Columnar storage is the family they share; how each one fails is what tells them apart.
