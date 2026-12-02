---
title: "ByteHouse: Analytics Warehousing at ByteDance, in the Shadow of ClickHouse"
slug: "bytedance-bytehouse-analytics"
description: "How ByteDance's ByteHouse built an analytics warehouse experience on ClickHouse-shaped execution for internal and cloud customers who needed interactive SQL on huge event streams."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "ByteDance"
tags:
  - Engineering at Scale
  - ByteDance
  - Analytics
  - Databases
sources:
  - title: "ByteHouse"
    publisher: "ByteDance"
    url: "https://www.bytehouse.cn"
  - title: "ClickHouse"
    publisher: "ClickHouse"
    url: "https://clickhouse.com/docs"
---

ByteDance generates event volumes that would leave a conventional data warehouse queuing overnight.

But interactive analytics (funnels, retention, experiment dashboards) needs answers in **seconds**, not hours.

**ByteHouse** is ByteDance's analytics product. It began internally and was later sold commercially. It's built on the **ClickHouse** execution model:

- **columnar storage**,
- **sparse indexes**,
- **distributed queries** across shards.

The company-sized twist is:

- **multi-tenancy**,
- **ingestion** from ByteDance's event buses,
- **SQL tooling** analysts will actually use, without every team standing up its own wild ClickHouse cluster.

## Why build on ClickHouse at all?

ClickHouse wins at aggregations that scan a lot of data. It compresses well, and its **MergeTree** storage likes appends. ByteDance's event tables are exactly that workload.

ByteHouse adds what raw ClickHouse leaves to you:

- **resource isolation**,
- a **query gateway**,
- **management** tooling.

Without isolation, one analyst's `SELECT *` with a missing filter becomes everyone else's outage. That's the warehouse problem ClickHouse users discover in week two.

**Ingestion matters as much as queries.** Loading from Kafka (or internal equivalents) into MergeTree tables needs:

- batching,
- exactly-once, or at-least-once with idempotent inserts,
- a plan for **mutations** (updates and deletes), which are ClickHouse's weak spot.

ByteHouse's value is turning those knobs into a platform, instead of folklore on a wiki.

## Materialized views, and the temptation to precompute everything

Dashboards want the same funnel every five minutes.

**Materialized views** and summing tables make that cheap. They also make changing the schema painful.

A ByteHouse-like platform has to offer **guided aggregations**, without locking the company into a thousand hidden pipelines.

**Cold storage tiers** matter too. Not every event from 400 days ago needs to sit on an SSD.

**SQL compatibility** and user-defined functions keep data scientists on board. If the product needs a custom dialect that's *almost* ClickHouse but not quite, you split the hiring market. ByteHouse's public materials stress ClickHouse compatibility for a reason.

## How a company-wide ClickHouse goes wrong

**A distributed JOIN explodes memory.** Someone writes an application-style join against a huge right-hand table. The fix: query gates, default limits, and an EXPLAIN that analysts can see before they page on-call.

**"Too many parts".** A high-ingest table that never merges builds up so many data parts that ClickHouse stops accepting inserts, and the coordination layer (ZooKeeper or ClickHouse Keeper) gets overloaded. Platform-level merge throttling and alerts on part counts belong in ByteHouse, not in each tenant's hopes.

**Deletes during peak.** Mutations that delete rows for GDPR can rewrite weeks of data during peak hours. Schedule deletions.

**Noisy neighbours.** One tenant steals CPU on a shared replica. Use cgroups, and separate warehouses for the hottest products.

**Backups.** If you offer a "warehouse" to 100 teams, backup and restore are your problem. A ClickHouse replica isn't a backup. Test restoring a table.

**Schema abuse.** Nested columns and arrays are powerful, and overusing them turns every query into a CPU melt. Write down table-design standards. Borrow those standards even if you run plain ClickHouse.

**No kill switch.** A warehouse product needs a way to cancel a query that's already running. Without one, on-call's only tool is restarting a replica, which punishes every other tenant. Show the `query_id` in the UI, and make cancel work.

**No chargeback.** Charge CPU back to teams. Otherwise the shared pool fills with accidental Cartesian products the week after a new hire arrives.

## What to take away

- Put a gateway with limits in front of ClickHouse-style engines. One query can kill a raw cluster.
- Alert on part counts and ingestion lag, not just query latency.
- Treat materialized views as products with owners, not anonymous speed hacks.
- Isolate tenants. Interactive analytics generates noisy neighbours.
