---
title: "CockroachDB: Multi-Active Ranges Instead of a Single Primary in Another ZIP Code"
slug: "cockroachdb-multi-active-availability-ranges"
description: "How CockroachDB splits tables into ranges, replicates them with Raft, and serves from multiple regions without one global write master."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "CockroachDB"
tags:
  - Engineering at Scale
  - CockroachDB
  - Distributed Systems
  - Databases
sources:
  - title: "Architecture Overview"
    publisher: "Cockroach Labs"
    url: "https://www.cockroachlabs.com/docs/stable/architecture/overview.html"
  - title: "Multi-region"
    publisher: "Cockroach Labs"
    url: "https://www.cockroachlabs.com/docs/stable/multiregion-overview.html"
---

CockroachDB's pitch against a classic primary-and-replica relational database is **geographic and operational**.

Keep SQL, but make the unit of replication a **range of keys**, each with its own **Raft** group. Then losing a node isn't a failover of the whole database.

**"Multi-active availability"**, in Cockroach Labs' language, means more than one region can serve traffic for the data that lives there. Not every write has to fly to a single active primary in Virginia.

The details are ranges, leaseholders, and **survival goals** you have to actually choose.

## Ranges are little databases

A table is split into **ranges**, around 512 MiB each by default. They split and merge as they grow.

- Each range has **replicas**, typically three or five.
- Each has a **Raft leader**.
- The **leaseholder** (often the leader) serves reads that must be up to date.

This is how you scale: add nodes, move replicas, split hot ranges.

It's also how you get a **hot range**. A monotonically increasing key (like a timestamp as the primary key) always appends to the last range, so one Raft group takes every write.

**Multi-region tables** add locality:

- **Regional by row**: a user's data can be kept near them.
- **Regional by table**.
- **Global tables**: for small reference data. They use a different replication pattern that gets expensive if you pretend a huge table is global.

**Survival goals** (`ZONE` versus `REGION`) change how many failures you can survive, and how many round trips a commit needs. They aren't knobs to max out "for safety" without reading the latency bill.

## Leases, clocks, and moving data

Cockroach uses **hybrid-logical clocks** and, in newer versions, tighter coordination, to keep snapshot isolation correct.

**Lease transfers and range snapshots** happen in the background. They can surprise you under load, if a rebalancing storm lines up with a traffic peak. The cluster is always a little bit in motion. Treat rebalancing as production traffic.

**Follow-the-workload** and **locality-aware lease preferences** try to put leaseholders near the clients. But if your app runs in three regions and the table isn't configured for it, you still pay for a long commit.

## How range-based SQL goes wrong

**Hotspots from indexes.** An index on a high-cardinality column creates a hotspot, or a secondary index has to be updated in a range far from the row's home. Check the hot-ranges dashboard before blaming "Raft".

**`SELECT COUNT(*)` at app startup** on a huge table, which fans out to every range.

**Fake multi-zone.** Running with replication factor 3, all in one availability zone, and calling it multi-zone. Verify replica placement policies. Don't assume them.

**Schema changes aren't free.** They're online, but a bad index build will compete with production.

**Region changes are migrations.** Adding or removing regions is a migration, not a checkbox.

**Not retrying enough.** With SERIALIZABLE isolation (the default), if your app retries less than it should, transaction-contention errors surface to users. Client retry loops are part of the architecture.

You can borrow the range idea on other databases too:

- shard by a key that isn't an incrementing ID,
- watch the range count and rebalancing queues as closely as CPU.

## What to take away

- Replicate in small key ranges, so failover happens per shard, not per cluster.
- Design keys and indexes to avoid one hot range.
- Choose multi-region survival goals with a latency budget in hand, not as a slogan.
- Put retry logic in clients. Contention under serializable isolation is expected.
