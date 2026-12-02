---
title: "Netflix's Data Platform Bets on Apache Iceberg and a Data Mesh"
slug: "netflix-apache-iceberg-data-mesh-platform"
description: "Why Netflix helped create Apache Iceberg to fix Hive table limitations, then rethought its data platform around a data-mesh ownership model."
publishedAt: "2026-03-19"
updatedAt: "2026-09-16"
category: "Netflix"
tags:
  - Engineering at Scale
  - Netflix
  - Data Engineering
  - Data Platform
sources:
  - title: "Netflix Technology Blog"
    publisher: "Netflix"
    url: "https://netflixtechblog.com"
  - title: "Apache Iceberg"
    publisher: "Apache Software Foundation"
    url: "https://iceberg.apache.org"
---

For years, Netflix's data warehouse grew on **Hive tables**, backed by **files in S3**.

That worked, until the scale of the catalogue started exposing real limits in the **Hive table format** itself:

- **tens of thousands** of tables,
- **petabytes** of data,
- constant concurrent reads and writes from **thousands of jobs**.

The limits were:

- **partition handling based on directory listings**, which got slow at scale,
- **no safe way to change** a table's partitioning without a disruptive rewrite,
- **weak guarantees** about what readers see while writers are actively committing.

These weren't Netflix-specific bugs. They were **structural limits** of a table format designed for an earlier era of data scale.

## Iceberg: rethinking what a table format tracks

Netflix's data engineering team, working with the wider open-source community, created **Apache Iceberg**.

Iceberg **tracks a table's state explicitly**, through a metadata layer of **manifest files** and **snapshots**. That metadata records **which files make up which version** of a table, instead of inferring the table's contents by **listing directories** on every read.

That metadata-driven design unlocked features Hive tables couldn't offer cleanly:

- **Atomic snapshot isolation**: readers never see a half-committed write.
- **Safe schema and partition evolution**, without rewriting existing data.
- **Time travel**: query a table as it existed at an earlier snapshot.

```sql
SELECT * FROM plays FOR VERSION AS OF 482913;
SELECT * FROM plays FOR TIMESTAMP AS OF TIMESTAMP '2026-02-01 00:00:00';
```

**Partition evolution mattered more than it sounds.**

A table's natural partitioning scheme often **needs to change**, as query patterns and data volume evolve.

- **Under Hive**, that usually meant **rewriting the entire table**: expensive and risky, at Netflix's table sizes.
- **Iceberg** lets partitioning change **going forward**, without touching historical data.

That turned a rare, high-risk migration project into **routine schema management**.

**Engine-agnostic by design.** Iceberg is **engine-agnostic**. Spark, Trino, Flink and other engines can all use the **same underlying tables**.

That mattered for a company running **several processing engines** against the same data, instead of standardizing on one.

## Rethinking ownership, with a data-mesh model

Fixing the table format solved a **technical** problem, not an **organizational** one.

As Netflix's data volume grew, along with the number of teams producing and consuming data, a **centralized** data-platform team became a bottleneck. It owned pipeline health, data quality and access for the **entire company's** data. (The same thing happened with Falcor's centralized API ownership.)

Netflix's response drew on **data-mesh** thinking:

- **Treat data as a product**, owned by the **domain team** that produces it.
- The **platform team** provides the **shared infrastructure** (storage, table formats, quality tooling, discovery), instead of owning every dataset's content and quality.

**In practice:**

- A domain team producing **viewing-event** data, or **content metadata**, is responsible for that data's **quality and schema evolution**, as a product it owns and is accountable for.
- The central platform focuses on making the **shared substrate** (Iceberg tables, orchestration, governance tooling) good enough that domain teams can run their data products **without deep platform expertise**.

## What a mid-size team can borrow

Iceberg made **table metadata** (snapshots, partitions, schema evolution) a first-class, **file-based contract**, so engines can read a **consistent version** of a lake table.

**Stop treating a directory of Parquet files as a table.** Use Iceberg, Delta or Hudi, so a job can **time-travel**, **retry**, and **add columns** without rewriting the world.

That matters at **a few dozen datasets**, not only at Netflix's mesh scale.

## How it goes wrong

**A data mesh with no owners.** A data-mesh slide deck with **no table owner**.

Every domain publishes a "product" nobody documents, and consumers **join on keys that have drifted**. Iceberg will faithfully snapshot **a mess**.

Borrow **ownership**, **freshness targets**, and a **registry**.

**Small-file explosions.** Small-file explosions from **streaming writes**. **Compaction** must be a scheduled job **with teeth**, or query planners die.

**Unsafe concurrent writers.** **Concurrent writers** without the right commit protocol break the expectation of **serializable** table updates.

**Mixed engine support.** Mixing engines with **partial** Iceberg support, so Spark writes what Trino **can't prune**. **Pin versions.**

**Unplanned deletes.** **Deletes**, and GDPR-style row removal, need a plan. **Copy-on-write** and **merge-on-read** behave differently under query load.

A mid-size team should:

- **compact**,
- **expire old snapshots** on a budget,
- keep a documented **recover-to-snapshot** drill.

**The format is the easy part.** The operations around snapshots are the product.

## What to take away

- When a storage format's limits start blocking routine operations (like changing partitioning), treat it as a real platform problem worth solving structurally, not a one-off migration to work around.
- Prefer metadata-driven table formats with snapshot isolation over directory-listing approaches, once table scale makes listing slow or write consistency risky.
- Reconsider centralized ownership as your organization grows. A model that worked with ten teams can become a bottleneck with a hundred.
- Separate "who owns the data" (domain teams, accountable for quality) from "who owns the platform" (the infrastructure enabling that ownership) explicitly, instead of leaving it implicit.
