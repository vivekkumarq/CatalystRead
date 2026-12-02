---
title: "Scuba: Real-Time Analytics for Debugging Production at Facebook"
slug: "meta-scuba-real-time-in-memory-analytics"
description: "How Facebook built Scuba, an in-memory analytics engine that trades storage cost and precision for sub-second answers engineers need while debugging live incidents."
publishedAt: "2026-02-14"
updatedAt: "2026-09-16"
category: "Meta"
tags:
  - Engineering at Scale
  - Meta
  - Data Infrastructure
  - Observability
sources:
  - title: "Scuba: Diving into Data at Facebook"
    author: "Lior Abraham et al."
    publisher: "VLDB 2013"
    url: "https://research.facebook.com"
---

When something breaks in production, the value of an analytics query is almost entirely about **how fast you get an answer**.

An engineer debugging a live incident doesn't want a beautifully optimized query that returns in **twenty minutes**, against a warehouse tuned for overnight reports.

By the time that query finishes, the incident may already be over. Or worse, still going, and still unexplained.

Facebook's existing data infrastructure (built around systems like its Hive-based warehouse) was optimized for exactly the **opposite** trade-off:

- **high throughput**, and **efficient storage**, over very large historical datasets,
- at the cost of query latency measured in **minutes**, not seconds.

## Optimizing for time-to-answer, not storage efficiency

Facebook's response was **Scuba**: an analytics system built around a deliberately unusual trade-off for this scale.

- **Keep data in memory**, spread across many machines.
- **Accept** that this is a far more expensive way to store data than writing it to disk.
- In exchange, get **sub-second** query responses over **recent** data.

**Scuba's tables are flat, wide rows**: closer to one denormalized event log than a normalized relational schema.

That **avoids joins** at query time, and lets Scuba scan and aggregate data quickly across a cluster of machines, each holding shards of the in-memory data.

## Trading precision for speed, when it doesn't matter

Scuba's main use is **interactive debugging**, not financial-grade reporting. So it leans into **approximate** answers where exactness isn't worth the latency.

When a query touches a very large volume of data, aggregations can **sample** rows instead of scanning every one. That trades a small amount of statistical accuracy for a query that returns in **one second instead of tens of seconds**.

For an engineer asking "did error rates spike in one data centre, starting at this exact minute?", a sampled answer accurate within a reasonable margin is **far more useful** than an exact answer that arrives too late to matter.

## Built for exploration, not fixed dashboards

Scuba's query interface was designed for **ad hoc, exploratory** analysis, not a fixed set of predefined dashboards.

An engineer could:

- **pivot** a query along a different dimension,
- **add a filter**,
- **drill into** a specific subset of events,

and get a new answer back in about the same sub-second time.

That encourages rapid, iterative "what if I slice it this way instead?" investigation, which fixed dashboards don't support well.

**Interactivity mattered as much as raw speed.** A fast query tool that only answers pre-built questions doesn't help much, when you don't yet know **which question** you need to ask.

## What a mid-size team can borrow

Scuba traded **durability** and **perfect accuracy** for "slice this production event stream, right now".

That's the right tool **during an incident**, and the wrong tool **as a warehouse**.

A mid-size version:

- a high-cardinality table of **recent** logs, in memory or on local SSD,
- a delay of **seconds**,
- **aggressive downsampling**,
- a culture that **forbids** using it for quarterly metrics.

**ClickHouse with a short TTL**, or even a fat Elasticsearch hot tier, can play this role, if you accept lossy retention.

## How it goes wrong

**Success.** Engineers love the speed, and start building **product dashboards** on the debugging store. Then a restart, or a lost host, destroys the **only copy** of a number leadership believed in.

**Cardinality explosion.** A group-by on **user ID** in a busy binary fills the RAM, and the cluster falls over **during the very incident** you were debugging.

Borrow **allowlists** for group-by keys, and a **row budget** per query.

**Sampling that hides regional outages.** Sampling that isn't **region-aware** lies about outages that are **local**.

**Clock skew.** Clock skew across collectors makes "the last five minutes" mean different things in different tables. Put a **watermark** on ingestion.

You don't need Facebook's custom engine to get the operational idea:

- **Debug** on a lossy, fast store.
- **Decide** on a durable one.

Connecting the two **with the same event names** is the unglamorous work that makes both trustworthy.

## What to take away

- When a query's value depends heavily on how fast it returns (debugging, incident response), it's worth deliberately trading storage cost or precision for latency, instead of optimizing for the storage-efficient default.
- Denormalized, flat data layouts avoid expensive joins at query time, at the cost of storing more redundant data. A trade worth making for your fastest, most latency-sensitive query paths.
- Approximate, sampled results are often good enough for exploration and debugging. Save exact computation for the reporting paths that truly need it.
- Tools that support open-ended, iterative exploration (re-pivoting, re-filtering, drilling down) are more valuable during an incident than fixed dashboards, because you often don't know the right question until you've started asking others.
