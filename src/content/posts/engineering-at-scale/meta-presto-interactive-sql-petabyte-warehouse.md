---
title: "Presto: Interactive SQL Over a Petabyte-Scale Warehouse"
slug: "meta-presto-interactive-sql-petabyte-warehouse"
description: "How Facebook built Presto to give analysts interactive, seconds-scale SQL queries over a Hive warehouse that Hive's own engine took minutes to hours to query."
publishedAt: "2025-11-18"
updatedAt: "2026-09-16"
category: "Meta"
tags:
  - Engineering at Scale
  - Meta
  - Data Infrastructure
  - Databases
sources:
  - title: "Presto: Interacting with petabytes of data at Facebook"
    author: "Martin Traverso et al."
    publisher: "Facebook Engineering"
    url: "https://engineering.fb.com"
---

By the early 2010s, Facebook's data warehouse held **petabytes** of data.

- It was built on **Hive**, stored in a Hadoop-based filesystem.
- It was the standard way engineers and analysts ran SQL-like queries.

Hive worked. But it **compiled every query into a series of MapReduce jobs**.

MapReduce's execution model was built for **large batch jobs** that could run for tens of minutes or hours:

- it **wrote intermediate results to disk** between stages,
- it **scheduled a separate job** for each stage of a query plan.

That was fine for **overnight reporting pipelines**.

It was miserable for an **analyst exploring data interactively**. A multi-minute wait for every query breaks exploratory work completely.

## The batch engine was the wrong tool for interactive queries

The core mismatch: Hive's execution engine treated **every** query as a batch job.

Every query paid MapReduce's per-job overhead (scheduling jobs, writing intermediate data to disk between stages), **whether or not** the query was actually large or complex.

A query that only needed to scan a modest slice of data and aggregate it paid the **same structural tax** as a genuinely huge job, because the execution model couldn't tell them apart.

Facebook needed a query engine that could:

- read **the same** underlying Hive-managed data,
- but **execute** in a way suited to interactive, ad hoc queries, not just long-running batch pipelines.

## An engine built for in-memory, pipelined execution

Facebook's answer was **Presto**: a distributed SQL query engine, built from scratch for **low-latency, interactive** queries over large datasets.

**It pipelines data in memory.** Instead of writing intermediate results to disk between stages, Presto **pipelines** data through operators **in memory**, across a cluster of workers.

Data moves straight from one processing stage to the next, **without the disk round trip** that was costing Hive so much wall-clock time.

**It isn't tied to one storage system.** Presto was also built as a **general** query engine, querying data through **pluggable connectors**.

So the same engine could run SQL over the Hive warehouse **and** over other data sources, without a separate query tool for each.

```sql
SELECT country, COUNT(*) AS users
FROM events
WHERE event_date >= DATE '2026-01-01'
GROUP BY country
ORDER BY users DESC
LIMIT 10;
```

## From internal tool to open-source standard

Facebook **open-sourced** Presto in 2013.

It was adopted widely outside Facebook, and forked into what's now **Trino**, becoming close to a **default choice** for interactive SQL over large data lakes across the industry.

The lesson behind Presto's success wasn't one clever trick. It was recognizing that:

- **"large data"** and **"interactive latency"** are different requirements,
- one batch-oriented engine **can't satisfy both well at once**,
- serving both well required a **purpose-built** execution engine, not more tuning of the batch engine's knobs.

## How interactive SQL over a lake goes wrong

Presto made Hive data feel like a warehouse you could poke at during a meeting. That success creates the failure.

**Everything lands on one cluster.** Every dashboard, ETL job and curious JOIN lands on the **same cluster**. A single cartesian product **starves** the incident query you needed answered in seconds.

Mid-size teams adopt Trino or Presto and skip **isolation**. Before advertising "interactive", put in:

- **admission control**,
- **per-user memory limits**,
- a **separate cluster or queue** for on-call.

**Connectors that hide bad tables.** Queries that are fast on a well-partitioned Hive table become **scans of raw JSON on S3**, with no statistics. Users blame Presto, but the table is a dump.

Borrow a **curated layer**: partitioned, typed tables, with statistics. And a rule that production dashboards **can't** query raw event slime.

**Stale cached metadata.** Schema evolution in the lake (adding columns, changing the partition spec) breaks readers that cached metadata.

**Coordinator memory blow-ups.** The coordinator **running out of memory** while planning a query over thousands of partitions is a classic outage that looks like "SQL is down".

**Optimizing without statistics.** A **cost-based optimizer without statistics** will choose broadcast joins that blow up the workers.

**What a mid-size team can do:**

- **One well-owned data mart** for the questions leadership actually asks.
- **Presto/Trino for exploration**, with timeouts.

You don't need petabytes for the politics of shared interactive SQL to appear. A few terabytes and twenty analysts is enough.

## What to take away

- A query engine optimized for big batch jobs and one optimized for interactive exploration are different tools, solving different latency requirements. Forcing one engine to do both usually means one workload suffers.
- In-memory, pipelined execution that avoids writing intermediate results to disk between stages is one of the highest-leverage ways to cut query latency, when that's where your current engine's overhead comes from.
- A pluggable connector architecture lets one query engine serve many data sources, so you don't maintain a separate query tool for each storage system.
- Before building a new engine, confirm the bottleneck really is architectural (as MapReduce's per-job overhead was for Hive), not something tunable. A new engine is a big investment, only worth it once tuning has been ruled out.
