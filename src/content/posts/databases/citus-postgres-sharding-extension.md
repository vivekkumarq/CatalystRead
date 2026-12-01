---
title: "Citus: Sharding Postgres Without Pretending It Is Still One Node"
slug: "citus-postgres-sharding-extension"
description: "Distributed tables, reference tables, and the query router: what Citus can push down, and which joins become network products."
publishedAt: "2026-08-07"
category: "Databases"
tags:
  - Databases
  - PostgreSQL
  - Citus
  - Sharding
sources:
  - title: "Citus: Distributed PostgreSQL as an Extension"
    publisher: "Citus Data / Microsoft"
    url: "https://docs.citusdata.com/en/stable/"
  - title: "Why Citus uses PostgreSQL as a building block"
    publisher: "Citus Data"
    url: "https://www.citusdata.com/blog/"
---

**Citus** is a Postgres extension that splits your data across several machines. One server becomes the **coordinator**, which receives queries, and the others become **workers**, which hold the data.

You pick a **distribution column**. Citus hashes it, and each worker stores some of the shards as ordinary Postgres tables.

The pitch is real: you keep SQL, indexes and `COPY`, and you can grow past what one primary server can hold. The trap is believing "it's still just one Postgres". Joins and transactions that cross shards come with rules.

## Table types are the real design

- **Distributed tables** are split by a key; `tenant_id` is the usual choice for SaaS apps.
- **Reference tables** are copied to every worker, so joins to small lookup tables stay local.
- **Local tables** live only on the coordinator.

The key choice matters for joins. If you distribute `orders` by `customer_id` but `order_items` by `order_id`, joining them means shipping data between workers. If both use `customer_id`, matching rows sit on the same worker (**colocated**) and the join runs there.

```sql
SELECT create_distributed_table('orders', 'tenant_id');
SELECT create_reference_table('countries');
```

A query that filters on the distribution column goes to just one worker. A query that doesn't has to ask every worker and combine the answers (**scatter-gather**). Aggregates can be partly computed on each worker. But `ORDER BY` with `LIMIT` and no shard key still touches every shard.

Always check `EXPLAIN` on the coordinator. An app that assumes coordinator CPU is free will find the coordinator becomes the bottleneck.

## Transactions and foreign keys

- **Single-shard transactions**, where every row belongs to the same tenant, behave just like normal Postgres.
- **Multi-shard writes** use two-phase commit.
- **Foreign keys** from a distributed table to a reference table work. Foreign keys between arbitrary distributed tables often don't, or only when colocated.
- **Unique constraints must include the distribution column.**

That last rule is how "email must be unique across everyone" stops being a simple `UNIQUE(email)` copied from your old schema and becomes a product discussion.

`COPY` and autovacuum still happen on each worker. In effect, you now run N Postgres servers: autovacuum settings, bloat and `ANALYZE` are per shard table. And Citus doesn't fix one enormous tenant on one shard; that's a hotspot, as with any hash sharding.

## When Citus is the right Postgres

It suits:

- multi-tenant apps with a strict tenant key;
- real-time analytics you can pre-aggregate per shard;
- teams that already know Postgres well.

It doesn't suit a social graph with unpredictable joins, or a workload that needs SERIALIZABLE transactions across every tenant on every request.

Azure's managed offering, Cosmos DB for PostgreSQL (formerly Hyperscale (Citus)), and self-hosted Citus share the same model. Design your distribution key as if you'll never change it, because resharding is a project. Start with `tenant_id`, make the other small tables reference tables, and don't allow cross-tenant joins in the application.

Read the Citus SQL reference for what's actually supported, not a conference demo. Then take your 20 most important queries and mark each one "single shard" or "scatter". If most are scatter, you've bought a coordinator for a warehouse-shaped job, and a columnar warehouse might be cheaper than sharded row-based Postgres.
