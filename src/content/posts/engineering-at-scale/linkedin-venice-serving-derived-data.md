---
title: "Venice: Serving Derived Data from LinkedIn's Batch and Stream Pipelines"
slug: "linkedin-venice-serving-derived-data"
description: "Why LinkedIn built Venice to bridge offline-computed and streaming-computed data into a low-latency read-only serving store for machine learning features."
publishedAt: "2025-08-22"
updatedAt: "2026-09-16"
category: "LinkedIn"
tags:
  - Engineering at Scale
  - LinkedIn
  - Machine Learning Infrastructure
  - Data Systems
sources:
  - title: "LinkedIn Engineering Blog"
    publisher: "LinkedIn"
    url: "https://engineering.linkedin.com"
---

A huge share of what LinkedIn serves to members isn't raw data at all. It's **derived data**:

- features computed **offline** in Hadoop, for a machine-learning model,
- aggregates computed by a **Samza** streaming job,
- **embeddings** produced by an overnight batch pipeline.

All that computation is worthless if there's no fast way to get the results in front of a **live request**, with **single-digit-millisecond** latency.

For years, teams solved this independently: pushing batch output into whatever key-value store they already used, and writing custom ingestion pipelines to keep it fresh.

LinkedIn built **Venice** to be the **standard serving layer** for this pattern. A system whose entire job is taking data computed elsewhere, and making it servable online. Not "also serve batch output", bolted onto a general-purpose database.

## Read-only serving, write-heavy ingestion

Venice's core insight is that this workload looks very different from a typical online database.

- **Writes** arrive in **large, bursty batches**: a Hadoop job finishes and pushes an entire dataset, or a streaming job continuously produces incremental updates.
- **Reads** are simple, high-volume, low-latency **point lookups by key**, and almost never update anything from the serving path.

Venice **embraces that asymmetry**, instead of fighting it:

- It's built around **bulk-loading immutable data versions** efficiently.
- Reads are served from **local storage** on each node, without coordinating writes and reads through the same code path a general-purpose database would use.

**Versioned pushes.** To keep serving fast during a full dataset refresh, Venice uses **versioned pushes**:

1. A **new version** of the dataset is built and validated completely **offline**.
2. Once ready, it's **swapped in atomically**.

So readers **never** see a half-updated dataset, and a failed push **never** corrupts what's currently being served.

## Kafka as the ingestion backbone, again

Like the rest of LinkedIn's data infrastructure, Venice uses **Kafka** as the transport between data producers and the storage nodes that serve reads.

**Both** a Hadoop batch push **and** a Samza streaming job write into Venice through the **same Kafka-mediated path**.

That gave teams one consistent story ("produce features here, serve them there"), whether their pipeline was:

- fundamentally **batch**,
- fundamentally **streaming**,
- or a **hybrid** ("lambda-style") of both feeding the same dataset.

```
Hadoop batch job  --\
                      --> Kafka topic --> Venice storage nodes --> low-latency reads
Samza stream job  --/
```

## Powering machine-learning feature serving

Venice became a core piece of LinkedIn's **machine-learning infrastructure**. It's the low-latency store behind features and embeddings used by ranking models across the **feed**, **recommendations** and **search**.

Instead of every ML team building and running its own serving store, teams produce data into Venice with standard batch or streaming jobs, and rely on a **shared, well-run system** to serve it to production models with predictable latency.

LinkedIn later open-sourced Venice, positioning it explicitly as infrastructure for the **"derived data serving"** problem that other companies with big batch and streaming pipelines tend to hit too.

## What a mid-size team can borrow

Venice exists because derived data (embeddings, features, recommendations, precomputed views) has **different needs from OLTP**:

- It's **bulk-loaded**.
- It's often **regenerated**.
- It's **read** with tight latency.

Mid-size teams mash that workload into the **primary database**, then wonder why ETL jobs lock member rows.

The lesson is a **read-only serving store**, fed by batch and stream, with a clear contract:

- **Writers are pipelines.**
- **Readers are online services.**
- **Nobody** issues ad hoc updates to "fix" a feature in production.

You don't need Venice itself until push-job volume and cross-data-centre replication are the bottleneck. You **do** need that read/write role split **immediately**.

## How derived-data serving goes wrong

**Clock-based races.** A hybrid write path, where a stream update **races** a daily snapshot, and last-write-wins uses **wall clocks**. A late batch rebuild **overwrites** a fresher stream event.

The fix:

- **version** the snapshots,
- use **logical timestamps** from the pipeline,
- keep a **generation number** readers can pin during a rollback.

**Schema drift.** Schema drift between the offline job that trains a model, and the online store that serves features. **Missing features silently become zeros**, and model quality falls with no page-level error.

Borrow **feature logging**: record exactly what was served.

**Fat values.** Derived stores die from fan-out of **fat values**. If every member document carries a 200-dimension vector plus a giant map of counters, the cache hit rate collapses.

**Split hot, small keys from cold blobs.**

## What to take away

- Serving infrastructure for derived, precomputed data has fundamentally different access patterns from a general-purpose online database. Don't force it through the same system if you don't have to.
- Atomic dataset version swaps let you refresh an entire serving dataset without readers ever seeing partial or inconsistent state.
- If batch and streaming pipelines both feed the same serving layer, give them one shared ingestion path, instead of two separate integrations.
- A dedicated "pipeline output goes here, and gets served fast" system is worth building once several teams are independently reinventing it.
