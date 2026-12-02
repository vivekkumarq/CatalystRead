---
title: "Distributed ClickHouse: How a Query Becomes a Scatter-Gather Across Shards"
slug: "clickhouse-distributed-query-processing"
description: "How ClickHouse Distributed tables send query pieces to shards, merge results on a coordinator, and fail in ways a single-node MergeTree never will."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "ClickHouse"
tags:
  - Engineering at Scale
  - ClickHouse
  - Distributed Systems
  - Analytics
sources:
  - title: "Distributed Table Engine"
    publisher: "ClickHouse"
    url: "https://clickhouse.com/docs/en/engines/table-engines/special/distributed"
  - title: "Cluster discovery"
    publisher: "ClickHouse"
    url: "https://clickhouse.com/docs/en/architecture/cluster-deployment"
---

A single ClickHouse node is already a fast column scanner. A **cluster** adds two things:

- a set of **shards** (each often a pair of replicas),
- the **Distributed** table engine, which knows how to insert into a shard, and how to run a `SELECT` as a graph of remote reads.

The **coordinator** node parses the SQL, rewrites it, sends sub-queries to the shards, and merges the results.

That's why `GROUP BY` at planetary scale works. It's also why a JOIN of two huge tables, with no plan, can pile a petabyte onto one node, and kill it.

## Sharding key versus random

Inserts into a Distributed table can be spread in two ways:

- **Randomly**: load spreads evenly, but local JOINs become painful.
- **By a sharding key**: rows with the same ID land on the same shard.

Analytics that always filter by tenant want shards aligned to tenants. Analytics that scan everything want an even spread of bytes. You can't have both perfectly.

**Replicas inside a shard** give high availability and extra read capacity. They aren't extra shards.

Setting `internal_replication`, and choosing whether you insert into the local table or the Distributed one, is how you avoid duplicate rows. If you insert into both replicas yourself, you'll count everything twice.

## Query stages, and the memory cliff

**The good path:** ClickHouse pushes aggregation down to the shards. Each shard aggregates locally, then the coordinator merges the results.

**The dangerous path:** `GLOBAL JOIN`, and some `IN` sub-queries, send a whole set to every node. That's fine for a small dimension table, and lethal for a fact table.

The coordinator itself can also become the bottleneck, if every shard sends it a huge, unsorted stream.

At cluster scale, memory settings (`max_memory_usage`, `max_bytes_before_external_group_by`) aren't optional. The default of "unlimited" is a cluster-killer. If many users share the cluster, put circuit breakers in a proxy.

## How distributed SQL goes wrong

**The slow tail.** One node is slow (a bad disk, or compaction), so the whole query waits on it. The user retries, and doubles the load.

The fix: use hedged requests where it makes sense, isolate bad replicas, and hedge less for anything that changes data.

**Schema drift.** A column gets added on 5 of 6 shards, and queries fail in strange ways. Manage schema changes with `ON CLUSTER`, and check they landed everywhere.

**Using Distributed for tiny lookups in a hot API.** You'll pay coordinator latency forever. Use a local table, or a key-value store.

**Stale replicas.** ZooKeeper or ClickHouse Keeper is in the replication path. If it's unhealthy, replication lags, and Distributed reads may hit stale replicas, depending on settings. `load_balancing` and `max_replica_delay` exist for this.

**Network cost.** In a cluster spread across availability zones, a chatty query can cost more in data transfer than in compute. Place shards with data locality in mind.

**Async inserts that vanish.** If you need exactly-once ingestion, the Distributed async insert path plus Keeper needs a design review, not defaults. Prefer `insert_distributed_sync` when a pipeline can't tolerate data "queued on the Distributed table, then gone". Async inserts look fast, until a node dies holding the queue.

Document which tables are synchronous and which are best-effort, just as you'd document a message bus's acknowledgement mode.

Some habits worth borrowing:

- Use the **scatter-gather** mental model. Always ask what's being shipped where.
- Run EXPLAIN for a query **on the cluster**, not just on localhost.
- Kill one shard in the middle of a query as a test. The error should be loud. Silent partial results are worse than a failure.

## What to take away

- Choose a sharding key for the JOINs you need, or accept random shards and give up local joins.
- Push aggregation down to the shards. Never `GLOBAL JOIN` two fact tables.
- Cap memory per query at the gateway. One coordinator running out of memory is a full outage.
- Keep schemas in lockstep with `ON CLUSTER`, and set limits on replica delay.
