---
title: "Vitess at YouTube: Horizontal Sharding Without Leaving MySQL"
slug: "youtube-vitess-horizontal-mysql-sharding"
description: "YouTube built Vitess to shard MySQL with a proxy, a lock server, and resharding workflows so a massive video site could keep SQL instead of betting the company on a new store."
publishedAt: "2026-10-20"
updatedAt: "2026-10-20"
category: "YouTube"
tags:
  - Engineering at Scale
  - YouTube
  - Databases
  - Sharding
sources:
  - title: "Vitess: Scaling MySQL at YouTube"
    publisher: "Vitess / CNCF"
    url: "https://vitess.io/docs/overview/history/"
  - title: "YouTube scalability"
    publisher: "Google / USENIX talks"
    url: "https://www.usenix.org/conference/lisa13/technical-sessions/presentation/sugu"
---

YouTube's **user and video metadata** grew faster than a **single MySQL primary** could handle.

But the organization already had **MySQL operational muscle**:

- **backups**,
- **replication**,
- **on-call** muscle memory.

A **greenfield NoSQL rewrite** would have **thrown that away**.

**Vitess**, created at YouTube and later open-sourced (now a **CNCF** project), sits **in front of many MySQL instances**:

- A **VTGate** proxy **parses SQL**, and **routes** it to the right shard.
- Each shard is a **VTTablet** plus **mysqld**.
- A **topology service** (originally **ZooKeeper**, later **etcd**) stores the **serving graph**.

**Resharding is a first-class workflow**, not a wiki page of dump-and-restore steps.

**Sugu Sougoumarane**'s talks are the historical record. The software is what **Slack**, **Square** and others later ran, for the same reason YouTube did: **SQL plus horizontal scale**.

## Proxy, shards, and the query planner you actually get

**One database, from the app's view.** Application code talks to **VTGate** as if it were **one database**.

In reality, a `user_id` **keyspace** is **hashed or range-split** across shards.

**Targeted versus scatter queries.**

- Queries that **include the sharding key** route to **one shard**, and stay **fast**.
- Queries that **don't** **scatter and gather** across **all shards**. They stay **possible**, and become **the load pattern that melts you**.

**Vitess pushes good habits.** So Vitess pushes teams to:

- **denormalize**,
- keep the **vindex** (the sharding-key mapping) **honest**.

**Cross-shard transactions** exist, **with caveats**. They're **not InnoDB on one box**.

**VTTablet's job.** **VTTablet** supervises MySQL, runs **health checks**, and coordinates **failover**, so the cluster manager can **promote replicas**.

**Replication lag is a product issue.** At YouTube's scale, **replication lag** is a **product issue**: a comment you **can't see yet**.

Vitess's serving graph can send reads to **replicas** with a **specified lag tolerance**. It's the same **consistency menu** as other large MySQL estates, **made mechanical**.

## Resharding without a weekend outage

What makes Vitess more than a proxy is **online resharding**:

1. **Copy** data to a **new set of shards**.
2. **Catch up** via replication.
3. **Atomically switch serving** in the topology.

Applications **keep connecting** throughout.

**Getting it wrong is data loss.** Missed rows, **dual serving**, or the **wrong vindex** means **data loss**.

So the workflow is **deliberately conservative**, and **operator-driven**.

Teams that treat Vitess as "**Kubernetes MySQL**", without **practising resharding in staging**, discover the hard path **in production**, when **one shard's disk fills up**.

**Connection pooling: the original pain.** **Connection pooling** is the **original YouTube pain** Vitess still solves.

- **Browser-driven, PHP-era apps** opened **too many** MySQL connections. A proxy **multiplexes** them.
- Modern **gRPC** frontends **still benefit**, because **mysqld connection setup isn't free**.

**Query rewriting** (limits, reserved keywords, schema tracking) is how **old SQL keeps working** against a sharded world.

## How sharding with Vitess goes wrong

**The lesson is cultural as much as technical.** If **SQL is your interface** and the pain is **size**, shard with a **routing layer** and a **rehearsed split**, instead of rewriting every query for a **new database**.

**Scatter-only access patterns.** If your access pattern is **scatter-only**, **sharding won't save you**.

**Schema changes across shards.** **Schema changes on a sharded estate are a fleet operation.**

- An `ALTER` must **roll through every shard**, without mixing **incompatible row formats**.
- VTGate's **schema tracker** must **see the new columns** **before** the app deploys.

**Pair migrations with VSchema updates** in the **same change window**.

**Half-migrated columns.** A column that exists on **half the shards** is a **Heisenbug** that **only some users** can reproduce.

## What to take away

- Require the sharding key on the hot path. Treat scatter queries as incidents waiting for a dashboard.
- Put a pooling proxy in front of MySQL before you outgrow `max_connections`.
- Practise online resharding in staging, with row-count and checksum verification.
- Serve lag-tolerant reads from replicas, and pin the primary for read-your-writes sessions.
- Keep transactions inside a shard, unless you have a documented cross-shard protocol with tests.
