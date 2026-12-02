---
title: "Dremel: How Google Made Trillion-Row Queries Feel Interactive"
slug: "google-dremel-query-engine-bigquery-origins"
description: "The columnar storage and execution-tree design behind Google's Dremel engine, and how it became the foundation for BigQuery."
publishedAt: "2026-05-26"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - Data Engineering
  - Query Engines
sources:
  - title: "Dremel: Interactive Analysis of Web-Scale Datasets"
    author: "Sergey Melnik et al."
    publisher: "VLDB 2010"
    url: "https://research.google"
---

By the late 2000s, Google engineers had a recurring complaint.

**MapReduce** was excellent for large batch transformations. But running an **exploratory query** over a huge dataset, and waiting minutes or hours for a MapReduce job, made interactive analysis painful.

You couldn't ask a follow-up question in a reasonable time. So analysts and engineers stopped asking follow-up questions at all.

The 2010 VLDB paper *Dremel: Interactive Analysis of Web-Scale Datasets* described the system Google built to close that gap: **SQL-like queries over trillions of rows, returning in seconds**, with no separate batch job.

## Columnar storage for nested data

Dremel's foundational trick is **columnar storage**. It reads only the columns a query actually uses, instead of scanning whole rows. That cuts I/O dramatically for queries that touch a handful of fields in a wide schema.

That alone wasn't new. Column stores existed before Dremel.

But Google's data was often **nested and repeated**: think protocol buffers, with optional and repeated fields nested several levels deep. Traditional columnar techniques were built for **flat**, relational schemas.

Dremel's real contribution was a way to store arbitrarily nested, repeated data in columns **losslessly**.

It uses **repetition levels** and **definition levels**, which record just enough structural information to rebuild the original nested records from the flat columns, without storing the schema redundantly in every row.

## A multi-level execution tree, not a single coordinator

**MapReduce** runs jobs as a two-phase pipeline: map, then reduce.

**Dremel** runs queries across a multi-level **serving tree**:

1. A **root server** receives the query, and pushes it down.
2. **Intermediate servers** push it further down.
3. **Leaf servers** read the columnar data, and compute partial aggregates.
4. Each level **combines** results and forwards them back up.

That tree lets one query fan out across thousands of machines, and aggregate the results in only a handful of network hops, instead of a full MapReduce shuffle. That's the structural reason Dremel queries return in **seconds instead of minutes**.

The tree is designed for **aggregation-style queries**, not general distributed transformation. So Dremel deliberately **isn't a MapReduce replacement**.

It's a complementary tool for interactive, ad hoc analysis. Long-running heavy transformations stayed with MapReduce and its successors.

## From internal tool to public product

Google offered Dremel's capability externally as **BigQuery**, launched as a public service not long after the paper was published.

Outside customers got SQL-like access to the same interactive queries over massive datasets, without running any of the infrastructure themselves.

Dremel's ideas also directly influenced open source:

- **Apache Parquet**, the columnar format used widely across Spark, Hive and other big-data tools, credits the Dremel paper as a direct inspiration for how it handles nested schemas.
- **Apache Drill** was built explicitly as an open-source system inspired by Dremel's architecture.

## What broke as they scaled

**MapReduce is a poor interactive SQL engine.** You wait for a job, not a query.

Dremel (Melnik et al., VLDB 2010):

- stored nested data **column by column** (the "column-striped" representation of protocol-buffer-like records),
- ran aggregations as a **serving tree** of intermediate servers, not a single coordinator.

That's why BigQuery can scan trillions of rows behind a SQL box.

**What breaks columnar analytics:**

- wide `SELECT *` queries,
- nested fields exploding into huge result sets,
- a serving tree that becomes a **hot root**, if you don't fan out.

**The usual costs still apply.** In-memory versus on-disk, and the cost of shuffling joins, still apply.

**Bytes scanned become a bill.** Dremel-style systems often **bill by bytes scanned**. A product that trains users to be sloppy with `SELECT *` becomes a finance incident. (DoorDash's cost-efficiency story is a cousin of this.)

**Interactive latency needs protection.** It also needs caching of hot aggregations, and **admission control**, so one whale query can't starve the tree.

Google's nested columnar format is a specific invention. Parquet and ORC are its industry descendants.

## The same idea for a smaller team

- Put analytics in a **columnar warehouse**: BigQuery, Snowflake, or DuckDB on Parquet.
- Don't run interactive SQL on your OLTP Postgres for trillion-row scans.
- Project only the columns you need.

If DuckDB on a laptop answers the question, you don't need Dremel.

## What to take away

- Columnar storage isn't only for flat relational data. With the right encoding, it works for nested and repeated structures too, and the I/O savings can be dramatic.
- Match the execution architecture to the shape of the query. A tree built for fast aggregation is a different, and sometimes better, tool than a general batch pipeline.
- Interactive and batch workloads have genuinely different performance needs. Don't force both through the same engine if you don't have to.
- A well-designed internal tool, packaged as a managed external product, can become a whole product line, instead of staying purely internal.
