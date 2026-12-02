---
title: "Atlas: Why Netflix Built Its Own Metrics System Instead of Buying One"
slug: "netflix-atlas-dimensional-time-series-telemetry"
description: "How Netflix's Atlas telemetry platform handles dimensional time-series data at a scale where most off-the-shelf monitoring systems fall over."
publishedAt: "2025-08-08"
updatedAt: "2026-09-16"
category: "Netflix"
tags:
  - Engineering at Scale
  - Netflix
  - Observability
  - Time Series
sources:
  - title: "Netflix Technology Blog"
    publisher: "Netflix"
    url: "https://netflixtechblog.com"
  - title: "Atlas"
    publisher: "Netflix Open Source"
    url: "https://netflix.github.io"
---

Thousands of microservices, across hundreds of AWS autoscaling groups, generate a **volume of metrics** most monitoring tools of the early 2010s simply weren't built for.

Netflix needed to track **more than "is the service up?"**. It needed **dimensional** breakdowns:

- latency by **region**,
- by **instance type**,
- by **API endpoint**,
- by **client version**.

And engineers had to be able to **query and visualize** that data **within seconds**, during an active incident. Not minutes later, after a batch job caught up.

That combination of **scale** and **query latency** is what led Netflix to build **Atlas**.

## In memory, by design

Atlas's core architectural bet: hold **recent** time-series data **in memory**, across a cluster of nodes, instead of making a disk-backed database the hot path for queries.

- Dashboards and ad hoc queries during an incident need to return in **seconds**.
- An on-call engineer trying to understand a live outage **can't wait** on a slow query against disk.

**Older data ages out** of the in-memory tier, into cheaper, **disk-backed long-term storage**. That's queried less often, and can tolerate higher latency.

So Atlas has a **two-tier storage model**, matching each tier's cost to how often it's actually used.

**That's a conscious priority.** Atlas trades some flexibility and cost efficiency for **query speed on recent data**.

Recent data is disproportionately what engineers need in the moments that matter most: **active incidents** and **recent deploys**.

## Dimensional data at high cardinality

Atlas metrics aren't simple named counters. They're **dimensional**.

A single metric name, like request latency, can be **tagged** with many dimensions (region, instance, endpoint, status code), and queried by slicing across **any combination** of them.

That's enormously more useful for debugging than flat metric names.

**But it creates a risk.** The number of distinct time series (**cardinality**) can **explode** if dimensions aren't managed carefully.

A metric tagged with both **instance ID** and a **high-cardinality request parameter** can generate more unique series than any system can practically store.

A meaningful part of running Atlas at Netflix's scale is **managing that cardinality risk**:

- **guardrails**,
- **aggregation**,
- **guidance**,

so teams get the dimensional flexibility they need, **without** accidentally generating unbounded growth.

**A query language for investigations.** Netflix built its own **query language** for Atlas, based on **stack-based expressions**.

They compose well for the exploratory, multi-dimensional queries engineers run during investigations:

- **summing** across one dimension,
- **grouping** by another,
- **comparing** against a baseline from the same time last week.

Those are awkward to express in simpler query languages built around single, flat metric names.

## Built for Netflix's scale, then open-sourced

Netflix evaluated the available metrics systems, and concluded **none** handled the combination it needed:

- cardinality,
- ingestion rate,
- query latency.

So it built Atlas as internal infrastructure, and later **open-sourced** it.

That's a recurring call at Netflix's scale. **Build versus buy** isn't a philosophical preference. It's a case-by-case check of whether existing tools **survive contact with real production volume**.

For telemetry at Netflix's scale, in that era, the answer was no.

## How dimensional metrics go wrong

Atlas-style dimensional telemetry makes it easy to slice a metric by device, region and title.

**That cardinality is the product, and the outage.**

**Exploding tags.** A mid-size team enables tags for **user ID**, or **raw URL**. Then:

- the time-series database **falls over**,
- scrape intervals **slip**,
- you **fly blind** during the very incident those tags were meant to debug.

**Borrow:**

- a **tag allowlist**,
- **aggregation at the edge**,
- **recording rules** for the dashboards on-call actually uses.

**One deploy adds a high-cardinality label.** A deploy adds a **high-cardinality label to a hot counter**.

- Ingestion lag grows.
- Alert queries time out.
- People assume "metrics are slow", instead of "we exploded the index".

**One system for every timescale.** Mixing **high-resolution operational** data with **long-retention capacity** data in one system. You either pay **forever**, or downsample and **lose the incident window**.

Borrow **two tiers**.

**Alerts that can't run.** **Alerting** on dimensions, without knowing the same query's cost, creates alerts that **can't evaluate** at 3 a.m.

**Buffer floods.** Client-side metrics libraries that **buffer forever** during an outage, then **flush a storm** afterwards, can create a **second** outage. **Bound buffers**, and **drop with a counter**.

Atlas's lesson is **first-class dimensions, with operational discipline**. Not infinite tags.

If nobody owns **metric volume** as a budget, developers will treat the time-series database as a **log sink**. And it will behave like one: expensive, slow, and incomplete exactly when you need it.

## What to take away

- Separate hot-path storage from cold-path storage, and match each tier's cost and access pattern to how often it's really queried.
- Design dimensional metrics deliberately, with cardinality limits and guardrails, instead of letting tag explosion become a scaling crisis later.
- Optimize query latency for the moments that matter most (active incidents), even if that means higher infrastructure cost for recent data.
- Before building custom infrastructure, honestly check whether existing tools survive your actual scale, not the scale they were designed for.
- If you do build something custom and it proves broadly useful, consider open-sourcing it. Feedback from external users tends to make the tool better.
