---
title: "Features on Time: Lyft's Store for ETA and Marketplace Models"
slug: "lyft-ml-feature-store-for-eta"
description: "Why Lyft invested in a feature store so training-time signals for ETAs and dispatch match what the production models see in the request path."
publishedAt: "2026-10-04"
updatedAt: "2026-10-04"
category: "Lyft"
tags:
  - Engineering at Scale
  - Lyft
  - Machine Learning
  - Data Infrastructure
sources:
  - title: "LyftLearn: ML platform"
    publisher: "Lyft Engineering"
    url: "https://eng.lyft.com/tagged/lyftlearn"
  - title: "Building a feature store"
    publisher: "Lyft Engineering"
    url: "https://eng.lyft.com/"
---

ETA models fail in a boring, expensive way: **the feature you trained on isn't the feature you serve**.

- **Training jobs** join historical GPS traces, traffic tiles and driver states from a warehouse.
- **The production path** has milliseconds, a partial view of the world, and a **different code path** that recomputes "time of day" or "distance to pickup" with another library.

The model looks great offline, and **biased** online.

Lyft's machine-learning platform (**LyftLearn**, and related infrastructure posts) put a **feature store** in the middle.

Marketplace models (ETAs, ETAs to destination, fraud, dispatch helpers) read **named features**, with the **same definition** in batch and online.

## Point-in-time correctness is the whole product

A feature store that can't answer **"what did we know at time t?"** will **leak the future**.

Training an ETA model with traffic data that was only published **after** the trip started is a classic **leak**.

Lyft-scale event logs make this easy to get wrong:

- late-arriving GPS,
- backfills,
- timezone bugs.

So the store must:

- support **point-in-time joins** against an **entity key** (driver, rider, geographic cell, origin-destination pair),
- **version** its feature pipelines, so yesterday's model can be reproduced.

**Online serving** then becomes:

- a **key-value lookup**,
- plus a small set of **request-time** features (the origin and destination just typed).

**The hard part is freshness.**

- A traffic feature that updates every **hour** is useless for a crash on the freeway.
- A feature that updates every **second** is a distributed-systems project.

Lyft's marketplace needs **both** cadences. The store's job is to make each cadence **explicit in metadata**, not tribal knowledge in a notebook.

## Dual pipelines, and the drift you can measure

Even with a store, **batch** feature computation (Spark or similar) and **streaming** computation (Flink, custom) can **diverge**, if they don't share code.

The winning patterns:

- **one transformation definition**, compiled into both paths, or
- a strict **contract test** that samples production lookups and compares them with a batch rebuild.

Lyft's public writing on ML platforms stresses that productionizing models is a **platform** problem, not a data scientist's laptop problem.

**Feature monitoring** (distribution shift, null rates, join miss rates) is how you catch a broken map-tile pipeline **before** Prime Time misprices a city.

**Entity modelling is a design choice with long consequences.**

- If every feature hangs off `driver_id`, you can't share "speed on this road segment" across drivers without duplication.
- If everything is keyed by giant geographic cells, you lose per-driver history.

ETA systems usually **mix** grains:

- **segment-level** traffic,
- **driver-level** recent speed,
- **trip-level** request features.

The store should make those grains **first-class**, including documentation of expected cardinality. Otherwise you'll blow up Redis (or whatever online key-value store you use) with an unbounded key space.

## The same idea for a smaller team

The modest version:

- a **catalogue** of named features,
- **point-in-time** training joins,
- an online key-value store with a **TTL**,
- a dashboard for **nulls and drift**.

**Don't start** with a multi-year "feature platform rewrite" when you have three models.

**Do start** on the day a second team copies a SQL snippet that computes "distance" differently.

## What to take away

- Define each feature once, and compile or test it in both batch training joins and online lookups.
- Enforce point-in-time joins. Future traffic data in training is a silent accuracy lie.
- Publish a freshness target per feature. Not every signal needs sub-second updates.
- Monitor null rates, key-miss rates and distribution shift on the serving path.
- Model entity grains explicitly (trip, driver, road segment), so the online key space stays bounded.
