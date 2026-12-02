---
title: "Keystone: The Pipeline That Moves Trillions of Events a Day at Netflix"
slug: "netflix-keystone-real-time-stream-processing"
description: "How Netflix built Keystone, its Kafka- and Flink-based real-time data platform, and why it later migrated the processing layer from Samza to Flink."
publishedAt: "2025-12-09"
updatedAt: "2026-09-16"
category: "Netflix"
tags:
  - Engineering at Scale
  - Netflix
  - Data Engineering
  - Stream Processing
sources:
  - title: "Netflix Technology Blog"
    publisher: "Netflix"
    url: "https://netflixtechblog.com"
---

Every **play, pause, rebuffer, rating and scroll** on Netflix generates an event.

Those events feed everything from **personalization models**, to **operational dashboards**, to **A/B test analysis**.

Handling that volume in something close to **real time** (not next-day batch) is the job of **Keystone**, Netflix's stream-processing data platform.

It's less a single tool, and more a **managed pipeline** connecting **hundreds of producers** to **hundreds of consumers**, each with different latency and durability needs.

## Kafka as the backbone, self-service as the goal

At Keystone's core sits **Apache Kafka**: a durable, high-throughput **message bus** that **decouples** event producers (client apps, backend services) from the many teams that want to consume those events.

Instead of every team standing up its own Kafka clusters, and working out routing, retention and schema management on its own, Keystone **centralized** all that as a **platform**:

1. Producers **publish events once**.
2. Keystone **routes** them to whichever downstream **sinks and stream processors** need them:
   - a real-time anomaly detector,
   - a data-warehouse loader,
   - a personalization feature pipeline.

**The real product was self-service.** The platform team's real product wasn't **Kafka itself**. Kafka is well-documented open source.

It was the **self-service layer** on top:

- **consistent event schemas**,
- **routing configuration** teams could manage themselves,
- **monitoring** for pipeline health,
- enough **operational abstraction** that product teams didn't need deep streaming expertise just to get their events flowing reliably.

## From Samza to Flink

Keystone's stream processing originally ran on **Apache Samza**.

Netflix later moved most of its stream processing to **Apache Flink**, a shift that played out over roughly **2017 to 2018**.

The move reflected Flink's stronger support for what Netflix's use cases increasingly needed:

- more expressive **stateful** stream processing,
- better **checkpointing** and **exactly-once** semantics,
- a more active **ecosystem**.

**Swapping engines under live traffic was real work.** Migrating a production data platform's processing engine **out from under hundreds of active pipelines**, without breaking the teams depending on it, is a substantial engineering exercise.

It isn't a config change. It's coordinating a **company-wide dependency shift**, while keeping the pipeline **continuously running**.

**Stream Processing as a Service.** Netflix built **"Stream Processing as a Service" (SPaaS)** on top of Flink.

Teams get **templated, managed** ways to define stream-processing jobs, instead of hand-rolling job topologies and cluster management for each new use case. It extends the same **self-service** philosophy that made Keystone useful in the first place.

## When the platform *is* the product

At Netflix's traffic volume, Keystone routes an enormous number of events daily, across a fleet of Kafka clusters.

The operational challenges are less about any single component's throughput, and more about:

- **routing correctness**,
- **schema evolution** without breaking consumers,
- **isolating** problems, so a misbehaving producer, or a runaway consumer, doesn't degrade the shared pipeline for everyone else.

That's the recurring theme of platform engineering at this scale. The interesting failures are **rarely in the core technology**. They're in the **shared-infrastructure dynamics** of many independent teams using the same pipes.

## How analytics firehoses go wrong

Keystone-style pipelines take clicks, playback beacons and device events, and land them in streams, stores and batch lakes.

**A producer SDK that's too easy.** Every service emits:

- **slightly different** event names,
- timestamps in **mixed time zones**,
- **nested JSON** no schema registry ever saw.

Downstream jobs then **spend their lives cleaning**.

A mid-size version:

- a **small** event taxonomy,
- **required** fields,
- **rejection at ingestion**, instead of repair in five warehouses.

**Backpressure.** When a consumer is down, you either:

- **drop** events (and lie to data science), or
- **buffer** them (and blow up the disks).

Netflix can afford sophisticated routing. You need an **explicit drop policy**, and an **alert on lost bytes**.

**Cardinality spikes.** A **sudden cardinality spike** (a bug that puts a unique ID into a dimension) melts the stream processor, or the OLAP table. **Guard high-cardinality fields.**

**Replay duplicates.** **Replay is a blessing only if events are idempotent.** Duplicate beacons inflate watch time, and royalty-like metrics that **finance will notice**.

Put **event IDs** on playback heartbeats.

**Privacy.** **A firehose is a copy of user behaviour.** Retention, access and **deletion jobs** are part of the pipeline, not a legal afterthought.

Borrow Keystone's idea of a **managed highway**. Not a culture where every team runs a private Hadoop job on raw logs.

## What to take away

- Centralize your event bus as a platform, with self-service tooling, instead of letting every team stand up its own ad hoc pipeline.
- Decouple producers from consumers explicitly. A durable message bus lets you add, remove or replace consumers without touching producers.
- Budget real engineering time for migrating core infrastructure. Swapping a processing engine under live traffic is a project, not a config flag.
- Treat schema management and routing configuration as first-class platform concerns, not an afterthought once volume grows.
