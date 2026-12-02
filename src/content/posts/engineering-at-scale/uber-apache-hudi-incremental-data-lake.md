---
title: "Apache Hudi: Making the Data Lake Behave Like a Database"
slug: "uber-apache-hudi-incremental-data-lake"
description: "How Uber built Hudi to bring record-level updates, deletes, and incremental processing to a Hadoop data lake designed for immutable batch files."
publishedAt: "2025-08-19"
updatedAt: "2026-09-16"
category: "Uber"
tags:
  - Engineering at Scale
  - Uber
  - Data Engineering
  - Big Data
sources:
  - title: "Hudi: Uber Engineering's Incremental Processing Framework on Hadoop"
    publisher: "Uber Engineering Blog"
    url: "https://www.uber.com/blog/engineering/"
  - title: "Apache Hudi"
    publisher: "Apache Software Foundation"
    url: "https://hudi.apache.org"
---

Uber's data lake, like most built on **Hadoop-era** technology, was designed around **large, immutable batch files**.

- That's **great** for **append-only** ingestion, and batch jobs over the **full dataset**.
- It's **terrible** for what Uber needed to do **constantly**: **update or delete individual records**.

Records changed all the time:

- **trips** changed state,
- **riders** requested data deletion,
- **upstream databases** mutated rows that had already landed in the lake.

**The standard answer** at the time was to **rewrite entire partitions** to reflect small changes. So every update, however small, triggered **enormous, slow, expensive** batch rewrites.

Uber built **Hudi** (**H**adoop **U**pserts **D**eletes and **I**ncrementals) to bring **record-level changes** and **incremental processing** to a storage layer that **wasn't designed for either**.

## Upserts without rewriting the world

Hudi's central contribution: a data lake table can support **upserts** (**insert-or-update** on individual records, identified by a **record key**) **without** rewriting files full of **unrelated** records.

It does this by tracking **record-level metadata**, and offering **two storage strategies**:

**1. Copy-on-write.**

- At **write** time, it rewrites **only the affected file group**.
- **Reads** stay **fast**.

**2. Merge-on-read.**

- It **appends changes to a log**, and **merges** them with base files **at read time**.
- Writes are **much cheaper** and **lower-latency**, at the cost of **some read overhead**.

**So teams pick the trade-off that fits:**

- **copy-on-write** for **read-heavy** analytical tables,
- **merge-on-read** for tables that **change frequently**.

## Incremental pulls instead of full scans

Hudi also offers an **incremental query** mode.

Instead of a downstream job **re-scanning the whole table** to find what changed since its last run, it can **pull just the records that changed** since a given point in time, like a database **change-data-capture (CDC)** stream.

That turned pipelines that used to do **full-table diffs** or **full recomputation** into pipelines that **process only the delta**.

That mattered enormously once Uber's volumes made full-table batch jobs **too slow** to run as often as the business wanted.

## From Uber project to Apache project

- Hudi started **inside Uber**, to solve this specific ingestion and freshness problem.
- Uber **open-sourced** it, then donated it to the **Apache Software Foundation**, where it became a **top-level project**.

It's since been adopted well beyond Uber.

It's often discussed alongside other **"table format"** projects that bring **database-like semantics** (ACID transactions, schema evolution, time travel) to data lake storage:

- **Delta Lake**,
- **Apache Iceberg**,

each with different origins and design trade-offs.

## Why it mattered beyond storage mechanics

The practical payoff for Uber was **data freshness**.

Pipelines and analytics built on the lake **no longer had to tolerate the staleness** of expensive, infrequent full-partition rewrites.

**Trip data**, **driver data**, and other frequently changing records showed up in lake-backed analytics with **much lower lag**.

That mattered for **internal reporting**, and for downstream systems like **ML feature pipelines** that needed reasonably fresh data, not **yesterday's batch snapshot**.

## How incremental data lakes go wrong

Hudi (and its cousins **Iceberg** and **Delta**) let Uber ingest **incremental upserts** into a lake, instead of **rewriting partitions daily**.

A mid-size version:

- **upsert-friendly tables** for **CDC** from trips and payments,
- **compaction** as a **scheduled job**,

so streaming and batch readers see a **consistent snapshot**.

**Tiny files nobody compacts.** A stream of **tiny files** from Flink or Spark that **nobody compacts**. Query engines scan **millions of files**, and **miss their deadlines**. **Compaction is on-call work, not optional.**

**The wrong storage mode.** **Copy-on-write versus merge-on-read** chosen once from a blog post, and **wrong for your read/write ratio**. **Measure.**

**Late money events.** **Late money events** that upsert a trip **after a finance snapshot** will **change history**. You need a **business rule**, not just a table type.

**Legal deletes.** **GDPR deletes** are another kind of upsert, with **legal deadlines**.

**Half-committed reads.** **Two engines reading half-committed instants** is how **two dashboards disagree**. **Pin a table snapshot** in jobs that must match.

**Start small.** You **don't** need Uber's whole lake.

**One** Hudi or Iceberg table for the **core business events**, with a **documented commit rate**, beats **twenty raw JSON dumps**.

**Borrow:** incremental, transactional lake tables.

**Avoid:** **five competing table formats** in one bucket, because each squad followed a different conference talk.

## What to take away

- If your data lake workload is dominated by rewriting whole partitions for small changes, that's a strong sign you need record-level upserts, not a bigger cluster.
- Offer both write-optimized and read-optimized storage strategies where possible. Real workloads split between change-heavy and query-heavy, and one strategy rarely serves both well.
- Incremental, CDC-style consumption is usually cheaper and faster than re-diffing full datasets on every pipeline run.
- A table-format layer that adds database semantics to lake storage is often more valuable than migrating to a different storage system entirely.
