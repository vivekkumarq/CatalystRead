---
title: "Decouple First: The Snowflake Elastic Data Warehouse Paper"
slug: "snowflake-storage-compute-separation-paper"
description: "Dageville et al. at SIGMOD 2016 described a warehouse that stores data in object storage and spins independent virtual warehouses for compute."
publishedAt: "2026-10-10"
updatedAt: "2026-10-10"
category: "Snowflake"
tags:
  - Engineering at Scale
  - Snowflake
  - Data Warehouses
  - Cloud Architecture
sources:
  - title: "The Snowflake Elastic Data Warehouse"
    author: "Dageville et al."
    publisher: "SIGMOD 2016"
    url: "https://dl.acm.org/doi/10.1145/2882903.2903741"
  - title: "Snowflake documentation: key concepts"
    publisher: "Snowflake"
    url: "https://docs.snowflake.com/en/user-guide/intro-key-concepts"
---

Traditional data warehouses **tied storage and compute together**, in a **shared-nothing** cluster:

- add **disks** by adding **nodes**,
- **resize** by an **overnight migration**,
- let a **heavy ETL job fight a dashboard** for the **same CPU**.

**Benoit Dageville, Thierry Cruanes, Marcin Zukowski** and colleagues designed **Snowflake** as a **cloud-native** system, with **three layers**:

1. **Cloud object storage**, for durable table data.
2. A **multi-tenant service layer**, for metadata and transactions.
3. **Virtual warehouses**: **independent clusters of compute** you can start, stop and resize, **without copying the data**.

Their **SIGMOD 2016** paper made that architecture the industry's **default diagram**.

## Why shared-nothing stopped fitting the cloud

**Shared-nothing makes elasticity expensive.** In **Teradata-style** designs, **each node owns a slice** of the data. So **elasticity** means **reshuffling slices**.

**Cloud object storage** already provides:

- **durability**,
- **cheap capacity**,
- simple **HTTP GET** access.

**Snowflake's bet:**

- the **extra I/O** of pulling columns from S3 (or equivalent) could be **hidden** with aggressive **local caching** on warehouse nodes,
- while the **operational win** (two teams running **two warehouses**, on **one copy** of the data) would **dominate**.

**Isolation is the product.** A rogue query saturates **a warehouse**, not the company's **only** cluster.

**The service layer is the brain.** The **service layer** holds the rest of what a database is:

- **catalogues**,
- **transactions**,
- **encryption keys**,
- **query optimization**.

That layer must be **highly available**, and **multi-tenant**, without leaking one customer's metadata to another.

The paper discusses a **Cloud Services** tier, scaled **independently** of both storage and customers' warehouses.

- **Failures of that tier are existential.**
- **Failures of a warehouse are local.**

## Caching, pruning, and the economics of GET requests

**Pure "compute against S3"** would be **slow and expensive**.

- **Warehouse nodes cache file blocks** on **local SSD**.
- **Repeated** queries over the same hot tables look like a **classic warehouse**.
- **Cold** queries pay **object-store latency**.

**Micro-partitions** (Snowflake's **immutable file chunks**, with rich **min/max metadata**) exist so the optimizer can **skip most GETs**.

So the SIGMOD system **isn't** "no local state". It's "**local state is a cache, not the system of record**".

**Billing follows the architecture.**

- **Storage** is billed by the **compressed byte-month**.
- **Compute** is billed by the **warehouse-second**.

That alignment is why **finance teams** liked Snowflake, and why **engineers** learned to **suspend warehouses**.

**Billing failure modes:**

- a **forgotten** large warehouse running **overnight**,
- **a warehouse per developer** that **never auto-suspends**,
- treating the **services layer** as **infinitely cheap**. Too many tiny queries **still hammer metadata**.

**The paper was right about cloud economics.** Competitors copied **storage/compute separation**, because the paper was **right about cloud economics**.

The remaining differentiation is:

- **concurrency**,
- **pruning**,
- **how much** of the services tier you can take down **without an incident**.

Mid-size teams running their own warehouses on object storage are **implementing this paper**, whether or not they cite it.

**Noisy metadata neighbours.** **Multi-tenancy in the services layer** also means **noisy metadata neighbours**.

A flood of `INFORMATION_SCHEMA` queries, or a pathological `SHOW` loop, can hurt **query planning for everyone**, even when warehouses are isolated.

So Snowflake-style systems **rate-limit control-plane APIs**, and **cache table metadata** aggressively.

If you clone the architecture in-house, put **service levels on the catalogue**, not just on query seconds. Otherwise you'll **scale compute** while **the brain of the warehouse is down**.

## What to take away

- Keep one durable copy of table files in object storage, and attach independent compute pools for each workload.
- Treat local disks as caches with explicit eviction, not as shards you must rebalance when you scale.
- Isolate noisy jobs on their own compute, so dashboards don't share a queue with ETL.
- Align cost with warehouse-seconds, and auto-suspend. Separation without shutdown is just a bigger cloud bill.
- Invest in metadata that can prune files before any GET. Random object-store scans won't feel like a warehouse.
