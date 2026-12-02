---
title: "Apache Pinot: Real-Time OLAP for Member-Facing Analytics"
slug: "linkedin-pinot-realtime-olap-analytics"
description: "Why LinkedIn built Pinot to answer analytical, slice-and-dice queries directly in member-facing products with sub-second latency at huge scale."
publishedAt: "2025-11-12"
updatedAt: "2026-09-16"
category: "LinkedIn"
tags:
  - Engineering at Scale
  - LinkedIn
  - OLAP
  - Real-Time Analytics
sources:
  - title: "Apache Pinot"
    publisher: "Apache Software Foundation"
    url: "https://pinot.apache.org"
  - title: "LinkedIn Engineering Blog"
    publisher: "LinkedIn"
    url: "https://engineering.linkedin.com"
---

Features like **"Who Viewed My Profile"**, and the dashboards showing members how their posts and profiles were performing, had a requirement that didn't fit either of LinkedIn's existing camps of infrastructure.

**It wasn't a simple key-value lookup.** Members wanted to **filter, group and slice** the data: "views this week, by industry, excluding people at my own company". That's fundamentally an **analytical** query.

**It also wasn't a traditional data-warehouse workload.** These queries came straight from **live product traffic**, and needed:

- **sub-second** responses,
- at very **high query volume**.

Not the seconds-to-minutes latency that's fine for an internal analyst running a report.

Existing OLAP systems were built for internal, low-volume analysis, not for sitting directly behind member-facing product screens.

LinkedIn built **Pinot** to close that gap: a **real-time, distributed OLAP datastore**, designed to serve analytical queries at **product latency and product scale**.

## Columnar storage with heavy indexing

Pinot stores data in a **columnar** format, and leans hard on **indexing**, to make slice-and-dice queries fast without scanning entire datasets.

**Segments** are Pinot's unit of storage. They carry:

- **dictionary encoding**,
- **inverted indexes**,
- other structures that let the query engine **prune** irrelevant data early.

That matters enormously when a query might touch billions of rows, but only needs to aggregate a small filtered slice.

**How queries run:**

1. Data is **partitioned**, and each partition is split into **segments**.
2. A query **fans out** across the cluster, and runs in parallel.
3. A **broker** layer merges the partial results from each server into one final answer.

## Hybrid real-time and offline ingestion

Like the rest of LinkedIn's data infrastructure, Pinot ingests **real-time** data straight from **Kafka**. Streaming events become queryable, indexed segments, showing up in queries **within seconds**.

For **historical** data, Pinot also supports **offline ingestion** from Hadoop, building segments in batch for data older than the real-time retention window.

A single Pinot table can be a **hybrid** of both:

- **real-time** segments covering recent data,
- **offline** segments covering everything older.

They're queried transparently as **one logical table**, so the application doesn't need to know, or care, which path served a result.

```
Kafka stream --> real-time segments (seconds-old data)
Hadoop batch --> offline segments (historical data)
                        \
                    hybrid table --> broker --> query fan-out --> merged result
```

## Analytics at product scale, not just dashboards

What set Pinot apart from general-purpose OLAP engines was assuming, from day one, that queries would come from **live product traffic**, at high volume and tight latency budgets. Not a handful of analysts running ad hoc reports.

That assumption shaped everything:

- the indexing strategy,
- the split between brokers and servers,
- the emphasis on **predictable tail latency** over raw query flexibility.

LinkedIn open-sourced Pinot, and it became an **Apache** project. It's since been adopted well beyond LinkedIn, for exactly this pattern: **real-time, user-facing analytics**, rather than purely internal business intelligence.

## How member-facing OLAP goes wrong

Pinot-style serving puts **analytical storage on the user's request path**. That's a very different operations game from a warehouse that can be an hour late:

- Segments must land **on time**.
- Schemas must **match** between stream ingestion and historical backfill.
- A single bad **upsert key** can duplicate a creator's dashboard numbers, until someone rebuilds the table.

Mid-size teams often copy the "real-time analytics" slogan, then put ClickHouse or Druid behind a page that runs a `GROUP BY` on every refresh.

**Borrow the product constraint first:**

- **Pre-aggregate** the slices members actually use (last 7 days, by campaign, by geography).
- Keep ad hoc drill-down **off the critical path**.

**Segment boundaries that disagree.** A schema change adds a dimension **without a default**. New stream events and old historical segments disagree. Dashboards swing wildly at the segment boundary, and trust evaporates.

**Upserts rewriting history.** Upsert tables used as mutable fact stores. Late events rewrite yesterday, and executives compare two screenshots taken minutes apart.

Define **watermark rules**, and show a visible **"data as of"** timestamp.

**Planning for the median.** Plan capacity for a **viral member**, not the median.

OLAP engines with beautiful median latency still melt when one tenant's filter matches most of the table, and can't use a star-tree or inverted index.

Put **tenant isolation** and **query timeouts** in place before the first customer-facing chart.

## What to take away

- Distinguish "analytics for internal analysts" from "analytics embedded in a live product" early. The second needs a fundamentally different latency and query-volume budget, not just a faster version of the same tool.
- Heavy indexing and columnar storage pay for themselves when the same dataset is queried with many different filter and group-by combinations, rather than a few known query shapes.
- Hybrid real-time-plus-offline tables give you seconds-fresh data, without reprocessing your entire history through the streaming path.
- If you already have a Kafka-centred pipeline, an OLAP layer that ingests directly from it avoids building a separate batch-loading pipeline just to keep analytics current.
