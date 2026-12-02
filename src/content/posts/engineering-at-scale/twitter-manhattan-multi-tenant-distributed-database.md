---
title: "Manhattan: Twitter's Multi-Tenant Distributed Database"
slug: "twitter-manhattan-multi-tenant-distributed-database"
description: "How Twitter replaced a patchwork of Cassandra clusters with Manhattan, a purpose-built, multi-tenant distributed database with pluggable storage engines."
publishedAt: "2025-07-10"
updatedAt: "2026-09-16"
category: "Twitter"
tags:
  - Engineering at Scale
  - Twitter
  - Databases
  - Distributed Systems
---

By the early 2010s, Twitter was running **many independent Cassandra clusters**: one or a few **per team**, each **hand-tuned and hand-operated** by whichever team owned it.

That caused real pain at scale:

- **Onboarding** a new use case meant standing up and tuning a **new cluster from scratch**.
- Operational knowledge **didn't transfer** cleanly between teams running "the same" database in **slightly different configurations**.
- There was **no consistent story** for **multi-datacentre replication**, or for operational tooling, across all of them.

So Twitter built **Manhattan**: a distributed database designed from the start to be **multi-tenant**. One **well-operated system** many teams could **share safely**, instead of many independently operated single-tenant clusters.

## Pluggable storage engines for different workloads

Manhattan didn't bet on **one** storage engine for every access pattern. It had a **pluggable storage layer**, so different datasets could use **different engines** underneath a **common interface**:

- an engine tuned for **read-heavy** workloads,
- another tuned for **write-heavy** or **time-series-like** workloads,
- room to **add more** as new access patterns appeared.

So Manhattan could serve very different Twitter use cases (**user data lookups**, **timeline-adjacent metadata**, **feature stores**) from **one operational system**.

That avoided both:

- forcing every workload through **one engine's compromises**,
- **fragmenting back** into many bespoke clusters.

**Tunable consistency.** **Consistency was tunable per request**, similar in spirit to Cassandra.

Callers could choose **stronger or weaker** consistency based on what each read or write **actually needed**, trading **latency and availability** against **strict correctness** per operation, not as one fixed global choice.

## Multi-tenancy as an operational discipline

Making one database **genuinely safe** for many teams took real engineering **beyond** the storage layer.

**Isolation.** **Strong isolation**, so one tenant's misbehaving traffic (a **runaway query pattern**, a **sudden spike**) **can't degrade** everyone else on the cluster.

**Built-in controls.** **Per-tenant quotas**, **monitoring** and **capacity planning**, **built into** the system, not bolted on.

This is the **unglamorous but essential** work that makes multi-tenancy deliver. Without it, "**shared infrastructure**" just becomes "**shared blast radius**".

```
many teams --> Manhattan (shared cluster, per-tenant quotas & isolation)
                    |
          pluggable storage engines per dataset
```

## Concentrating operational expertise

The payoff: **deep operational expertise in one place**, instead of thin Cassandra knowledge spread across **dozens** of team-owned clusters.

**A dedicated team** could specialize in running Manhattan well:

- **capacity planning**,
- **failure recovery**,
- **multi-datacentre replication**,
- **upgrade rollouts**.

**Every team** building a feature on top **inherited** that maturity automatically, without needing **its own database experts**.

Manhattan became one of the **core storage systems** behind Twitter's user-facing data.

It illustrates a broader pattern in Twitter's infrastructure: moving from **many bespoke, team-owned systems** towards **fewer, more general, centrally operated** ones, once scale made the **coordination cost** of the fragmented approach unsustainable.

## How a multi-tenant store goes wrong

Manhattan-style stores put **many workloads** on one distributed key-value / wide-column platform, with **isolation knobs**.

**The noisy tenant.** A **noisy tenant** (a **backfill**, a **new feature writing fat values**) **exhausts a shard** others share.

A mid-size version: **per-workload quotas**, and **separate clusters for batch versus online**, **before** you build a Manhattan.

**Megabyte values.** A "**flexible**" schema that lets one team store **megabyte values**, and **wreck the page cache** for everyone. **Cap value size.**

**Untested restores.** **Multi-tenant backups** that restore **too much or too little**. Tenants need **independent restore tests**.

**Wrong consistency defaults.** **Consistency knobs that differ by table** get **mis-set** on a new feature that needed stronger reads.

**Default to the safer setting** for **user-visible reads**.

**What you should use instead.** Twitter could staff a storage team. You should use **DynamoDB** or **Cassandra** with **tables per domain**, or **Postgres until it hurts**.

**A tenant catalogue.** If you **do** share a cluster, the **catalogue of tenants** is a **production document**:

- **owners**,
- **request rates**,
- **service levels**,
- **who to page**.

Without it, the store is a **junk drawer**.

**Hot keys.** **Watch key distribution.** A **celebrity ID** is a **tenant of one**.

The lesson worth borrowing is **isolation** and a **hard value-size limit**, not a custom database name.

**Cross-datacentre lag.** **Replication lag** between local and remote replicas is another incident class.

A timeline write **visible in one data centre** and **missing in another** looks like **lost tweets**.

- **Publish the consistency class per API.**
- Don't let a new tenant **default onto async cross-datacentre replication** if the product promises "**posted**".

**Engine upgrades.** **Upgrading a storage engine** under a live tenant needs a **dual-read window**. Engine bugs show up as **silent checksum mismatches**, not a clean 500.

## What to take away

- Once you cross a certain number of teams, many independently operated copies of "the same" database usually cost more in total operational effort than one well-built multi-tenant system.
- A pluggable storage-engine layer lets you serve genuinely different access patterns from one system, without forcing every workload through the same compromises.
- Multi-tenancy isn't free. Isolation, quotas and per-tenant monitoring are the real engineering work, not an afterthought for when tenants start complaining.
- Consolidating infrastructure lets operational expertise concentrate in a small team, instead of being spread thinly and unevenly across every team that touches storage.
