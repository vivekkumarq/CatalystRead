---
title: "M3: Building a Metrics Platform That Doesn't Fall Over at a Billion Time Series"
slug: "uber-m3-metrics-platform-at-scale"
description: "How Uber built M3, its open-sourced metrics platform, when off-the-shelf time-series tooling couldn't handle its monitoring scale."
publishedAt: "2025-10-28"
updatedAt: "2026-09-16"
category: "Uber"
tags:
  - Engineering at Scale
  - Uber
  - Observability
  - Time Series
sources:
  - title: "M3: Uber's Open Source, Large-scale Metrics Platform for Prometheus"
    publisher: "Uber Engineering Blog"
    url: "https://www.uber.com/blog/engineering/"
---

Every service Uber runs **emits metrics**:

- **request latency**,
- **error rates**,
- **queue depths**,
- **business metrics**, like trip counts by city.

As services and hosts grew into the **thousands**, the number of **distinct time series** being written and queried grew right along with them.

Uber's engineers found that existing open-source **time-series databases** weren't built for this **combination**, all at once:

- **high write volume**,
- **high cardinality** (many unique label combinations),
- **long-term retention**.

Instead of patching around those limits, they built **M3**: a metrics platform designed from the start for **very large scale**.

## M3DB, M3 Aggregator and M3 Query

M3 **isn't a single binary**. It's a set of **purpose-built components**, each handling **one part** of the metrics pipeline.

**M3DB** is the **distributed time-series database** itself.

- It stores metrics with **efficient compression**.
- It serves both **recent** and **long-retention historical** data, without a separate system for each.

**The aggregation layer** sits in front of it.

- It **downsamples and rolls up** raw metrics before they reach long-term storage.
- Keeping **every raw data point at full resolution forever** is neither necessary nor affordable at Uber's volume.
- **Most queries** care about **trends and percentiles over a window**, not every individual sample.

**M3 Query** is what applications and dashboards **actually talk to**. It translates queries into the right reads across the underlying storage.

**Why split it up?** Splitting the pipeline this way (**ingestion and aggregation**, **long-term storage**, and **querying**, all separate) lets each component **scale and be optimized independently**.

The alternative is **one monolithic** time-series database trying to be excellent at **high-throughput writes**, **long-term compression** and **fast interactive queries**, all at once.

## Compatible with what people already use

Uber **didn't** make every team adopt a new query language or a new way of instrumenting code.

M3 is **compatible with Prometheus**:

- it supports Prometheus's **remote read** and **remote write** APIs,
- teams already using **Prometheus-style instrumentation** and **PromQL-style queries** can point at M3 as a **scalable backend**,
- they **don't** have to run and scale **Prometheus's own storage** themselves.

**That compatibility mattered enormously for adoption.** M3 could slot **underneath** existing monitoring practices, instead of forcing a **rip-and-replace** of every team's dashboards and alerting rules.

## Open-sourcing it

Uber **open-sourced M3 in 2018**, explicitly as infrastructure for a scale problem the open-source ecosystem **didn't yet handle well**:

- **very high-cardinality** metrics (many unique label combinations, common when you tag metrics by **host**, **service** and **endpoint**),
- **long retention** windows,
- **multi-tenant** use, across an organization with **hundreds of independent teams** all writing to the same shared platform.

That combination (**massive scale**, **multi-tenancy**, and **compatibility with existing tooling**) is a fairly specific niche.

M3 became one of the **reference options** for organizations that outgrew simpler **single-node** time-series setups.

## How high-cardinality metrics stacks go wrong

M3 existed because Uber's **dimensional metrics volume** would wreck a naive **Graphite**.

**Tagging metrics with trip_id.** At smaller companies, the failure is installing M3, Prometheus or Victoria, then **tagging metrics with trip_id**. **Cardinality is the outage.**

A mid-size version:

- **recording rules**,
- **tag allowlists**,
- a **budget per team**, counted in **series**.

**One new label.** A deploy **adds a label**. Ingestion **falls behind**. Alerts **evaluate on stale data**. People **disable the alerts**.

**One retention setting for everything.** **Mixed retention needs.** You need **15-second** resolution for **24 hours**, and **1-minute** for **90 days**.

**One setting for both** either **bankrupts** you, or **blinds** you.

**Aggregators as single points of failure.** **Aggregators can themselves be a single point of failure.** **Watch the watchers**, with a **second, simple heartbeat**.

**Right-size it.** Uber could dedicate a whole metrics organization. You can run **Grafana Cloud**, or a **single Prometheus with Thanos**, plus the **same social rules**.

**Metrics don't replace logs.** **Exemplars and traces** still need a **correlation ID**. **M3 doesn't replace logs.**

**Dashboards that time out.** If on-call dashboards are **60 unscoped queries**, they'll **time out during the incident**. **Precompute the board.**

The lesson worth borrowing: treat metric **series as a finite resource**, with the same seriousness as **disk space on your primary database**.

**Unmonitored lag.** A metrics platform that **can't page someone for its own lag** is **incomplete**.

## What to take away

- Split an observability pipeline into ingestion, aggregation, storage and query layers, so each can scale independently instead of one system trying to do everything well.
- Downsample and aggregate deliberately. Very few queries really need full-resolution data kept forever.
- Build compatibility with existing tools and query languages into new infrastructure. Forcing a wholesale instrumentation rewrite kills adoption.
- Cardinality, not raw data volume, is often the real scaling limit for metrics systems. Design for it explicitly, instead of discovering it in production.
