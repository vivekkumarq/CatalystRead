---
title: "Outgrowing a Single MySQL Cluster: GitHub's Move to Vitess"
slug: "github-scaling-mysql-vitess"
description: "Why GitHub adopted Vitess to shard MySQL horizontally instead of continuing to scale a single primary vertically."
publishedAt: "2025-07-14"
updatedAt: "2026-09-16"
category: "GitHub"
tags:
  - Engineering at Scale
  - GitHub
  - MySQL
  - Vitess
  - Databases
sources:
  - title: "GitHub Engineering Blog"
    publisher: "GitHub"
    url: "https://github.blog/engineering"
  - title: "Vitess Documentation"
    publisher: "Vitess Project"
    url: "https://vitess.io"
---

GitHub's core metadata (repositories, issues, pull requests, users, permissions) has lived in **MySQL** since the beginning.

For a long time, the standard scaling playbook worked fine:

- a beefier primary,
- a pile of read replicas,
- careful query tuning,
- splitting the schema across a handful of clusters by function.

But that playbook has a **ceiling**. A single MySQL primary can only take so many writes per second, however much hardware you throw at it.

GitHub's write volume, driven by an ever-growing number of repositories, Actions runs and API traffic, was heading towards that ceiling on some of its busiest tables.

The traditional next step, **application-level sharding**, means:

- teaching every service how to route to the right shard,
- resharding by hand,
- living with that complexity forever.

Instead, GitHub adopted **Vitess**: the database clustering system originally built at YouTube for exactly this problem, and later donated to the Cloud Native Computing Foundation.

## What Vitess actually changes

Vitess sits **between the application and a fleet of MySQL instances**, and presents them as if they were **one logical database**.

It speaks the MySQL protocol, so existing application code mostly keeps working unchanged. Underneath, it handles:

- **Sharding**: splitting a large table's rows across many smaller MySQL instances by a **shard key**, so no single primary has to absorb all the writes.
- **Connection pooling and query routing**: a proxy layer (`vtgate`) sends each query to the right shard or shards, and combines results when a query spans more than one.
- **Online resharding, with little downtime**: splitting or merging shards while the system stays live. That matters enormously for a company that can't take a maintenance window on a globally used product.
- **Topology management**: a consistent view (`vttablet`, `vtctld`) of which MySQL instances are primaries and replicas, and their health, with automated failover.

For GitHub, the appeal wasn't just capacity. Vitess is deliberately designed to make **resharding a routine, low-risk operation**, instead of a once-a-decade fire drill.

## Migrating without stopping the world

Moving a live, business-critical database under Vitess is itself a scaling problem.

GitHub followed a pattern common to large MySQL-to-Vitess migrations:

1. Stand up Vitess **alongside** the existing clusters.
2. Use its replication machinery to keep shards **in sync** with the legacy primary.
3. Cut **read** traffic over, table by table or cluster by cluster.
4. **Validate** consistency.
5. Only then cut over **writes**.

And keep a **fast rollback path** available at every step.

The incremental approach matters as much as the destination. At GitHub's scale, a database cutover without a rollback plan is unacceptable, however well tested the new system is.

## Why not just shard by hand?

Application-level sharding is tempting because it needs no new infrastructure. You just add a routing function to your data-access layer.

But then:

- **Every team that owns a query has to be shard-aware.**
- **Resharding** means rewriting that routing logic, and running a slow, risky data migration.
- **Cross-shard joins or transactions** become bespoke application code.

Vitess pushes that complexity down into **infrastructure**, owned and improved centrally by a dedicated database team. Product engineers keep writing what looks like ordinary SQL, against what looks like an ordinary MySQL server.

## What broke as they scaled

**Even a huge primary runs out.** A single MySQL primary, even a very large one, eventually runs into limits:

- write throughput,
- replica lag,
- operational fear of schema changes.

GitHub's Vitess adoption (described in public talks and blog posts) was about sharding `github/github`'s MySQL while keeping the application speaking SQL. Vitess acts as a proxy: routing, connection pooling, and awareness of shard keys.

**Sharding has costs either way.** Whether by hand or with Vitess:

- Every query that can't include the shard key becomes a **scatter-gather** across shards.
- **Cross-shard transactions** appear for features that used to be one InnoDB transaction: organization-level operations, moving things between repositories.

**Vitess doesn't make bad schemas good.** A hotspot repository, or a table with no workable sharding key, still melts one shard.

**Live migration is real work.** Online DDL, VReplication and throttled backfills are the migration mechanics, not `mysqldump` on a Saturday.

At GitHub's size, they had to migrate live. Replica lag shows up to users as a bug: "this issue hasn't appeared yet".

They kept Rails. They changed the **data plane**.

## The same idea for a smaller team

- Read replicas and careful indexes first.
- Partition huge tables by ID range.
- Use Vitess, or PlanetScale-style pooling, when connection counts and write volume demand it.
- Choose a shard key that matches 95% of your queries.
- Ban unbounded `SELECT` without a key.

If you still fit comfortably on one primary, don't shard for prestige.

## What to take away

- Track "can one primary handle peak write volume, with headroom?" as a metric, proactively, not something you discover during an incident.
- Prefer sharding in infrastructure (a proxy and routing layer) over sharding in the application, if you expect to reshard more than once. The cost of resharding by hand compounds.
- Migrate a critical datastore incrementally, with a working rollback at every stage. Cut over reads before writes, and validate consistency continuously, not once.
- Don't build what you can adopt. A mature open-source system built for the same problem (Vitess, here) can save years compared with a bespoke sharding layer.
- Centralize sharding logic in infrastructure your data team owns, instead of scattering shard-awareness across every service that touches the database.
