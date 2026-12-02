---
title: "Micro-Partitions: Snowflake's Unit of Pruning and Clustering"
slug: "snowflake-micro-partitions-and-pruning"
description: "Snowflake stores tables as compressed micro-partitions with per-column min/max metadata so most queries never open most files."
publishedAt: "2026-10-11"
updatedAt: "2026-10-11"
category: "Snowflake"
tags:
  - Engineering at Scale
  - Snowflake
  - Data Warehouses
  - Query Engines
sources:
  - title: "Micro-partitions and data clustering"
    publisher: "Snowflake Documentation"
    url: "https://docs.snowflake.com/en/user-guide/tables-clustering-micropartitions"
  - title: "The Snowflake Elastic Data Warehouse"
    author: "Dageville et al."
    publisher: "SIGMOD 2016"
    url: "https://dl.acm.org/doi/10.1145/2882903.2903741"
---

Once a table's bytes live in **object storage**, query speed is mostly about **"how many files did you open?"**

Snowflake writes tables as **micro-partitions**:

- **contiguous, compressed chunks**, typically tens to hundreds of megabytes uncompressed,
- each carrying **column-level statistics**: min, max, approximate distinct counts, null counts.

The optimizer uses those stats to **prune** (skip) partitions that **can't** contain rows matching the query's predicates.

- A query with `WHERE event_date = '2026-10-11'`, on a table **clustered by date**, should touch **a sliver** of the table.
- A query that filters on an **uncorrelated** column may still **scan everything**.

**Clustering** is how you make the **common predicates** line up with **how data is laid out on disk**.

## Automatic clustering, versus hope

**Load order** is often roughly **time-ordered**, so time filters **work on day one**.

Then a **MERGE**, a **backfill**, or a wide **dimension update** scatters keys across partitions, and **pruning collapses**.

Snowflake's **automatic clustering** service **rewrites micro-partitions** in the background, to **restore locality** on declared **cluster keys**. It's billed as **extra compute**.

That's a deliberate product. **Clustering isn't a one-time `ALTER`** you forget. It's a **maintenance process**, with **a lag**.

**Choosing cluster keys is capacity planning.**

- **High-cardinality unique IDs** make **terrible** sole cluster keys. Every partition's min/max covers almost the whole range.
- **Low-cardinality** keys (like country) prune only **coarsely**.
- **Compound** keys (date, then a selective ID) are the usual **compromise**.

Engineers who copy an **OLTP primary key** into a warehouse cluster key recreate **OLTP's access path**, which **isn't the warehouse's**.

## Metadata, overlap, and the scan you didn't expect

**Pruning quality depends on *overlap*.**

If many partitions have **overlapping** min/max ranges for the filter column, the optimizer **can't skip** them. That happens after **random inserts**.

**Depth maps** and **clustering ratios** in Snowflake's documentation exist so you can **see overlap**, before blaming the warehouse size.

**Hive-style** partitioning (explicit directory partitions) is a **coarser** tool, which Snowflake still supports. But **micro-partitions** are the **fine-grained default**.

**Writes create new micro-partitions**, instead of updating in place. That fits nicely with **immutable** object storage, and **time travel**.

**The cost is churn.** **Frequent small writes** produce **many small partitions**, which hurts both:

- **metadata overhead** for pruning,
- **scan efficiency**.

**COPY**, and **larger batched loads**, produce healthier layouts than **row-by-row inserts**.

The **search optimization service** (a secondary structure for **point lookups**) is Snowflake admitting that **not every query is a range scan** on the cluster key.

**It applies beyond Snowflake.** The same lessons apply even on another engine. It's the same as **good Parquet hygiene**:

- file sizes in a **sweet spot**,
- **min/max in the footer**,
- layout **matching your predicates**,
- a **paid or scheduled rewrite** when DML wrecks locality.

Snowflake **productized** that loop.

**Watch pruning next to credits.** **Query profiles** showing **partitions scanned versus partitions total** belong on the **same dashboard** as warehouse credits.

A **doubling** of scanned partitions after a MERGE is a **clustering incident**, not a "we need a 2XL" incident.

Teams that only watch **queue time** will **scale compute** over a layout problem that a **rewrite** would have fixed, for **less money**, and with **more stable latency**.

## What to take away

- Store per-file column min/max (and similar sketches), and prune before doing I/O.
- Align physical layout with the predicates you actually run, then measure overlap after DML.
- Batch writes so files stay in a healthy size band. Tiny files destroy pruning and planning time.
- Budget for background reclustering. Load order isn't a permanent clustering guarantee.
- Don't cluster on high-cardinality unique IDs, unless point lookups are the workload and you have a structure for them.
