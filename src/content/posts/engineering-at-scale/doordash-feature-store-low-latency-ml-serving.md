---
title: "The Feature Store Behind DoorDash's Real-Time ML Predictions"
slug: "doordash-feature-store-low-latency-ml-serving"
description: "How DoorDash built a feature store to serve consistent, low-latency machine learning features across dispatch, search, and fraud detection."
publishedAt: "2025-11-10"
updatedAt: "2026-09-16"
category: "DoorDash"
tags:
  - Engineering at Scale
  - DoorDash
  - Machine Learning
  - Data Infrastructure
---

Every machine-learning model DoorDash runs in production depends on **features**: estimating delivery time, ranking search results, detecting fraud, optimizing dispatch.

Features are numeric or categorical signals, like:

- a Dasher's recent acceptance rate,
- a merchant's average prep time,
- a customer's order history.

The hard part isn't training a model with good features. It's **serving exactly the same features, computed exactly the same way**, at low latency, in production, at the moment a prediction is needed.

DoorDash built a **feature store** to close that gap. Without one, teams tend to reimplement feature logic separately for training and for serving, and the two versions quietly drift apart.

## Training-serving skew: the problem nobody notices until it hurts

A classic failure in applied machine learning is **training-serving skew**:

- During **training**, a feature is computed one way from historical data, perhaps by a nightly batch job joining several tables.
- At **inference** time, it's computed a subtly different way, perhaps by another service reading live data with different edge-case handling.

The model performs well in offline evaluation, then degrades in production. Finding out why becomes a scavenger hunt through two independent code paths that were *supposed* to compute the same thing.

A feature store fixes this directly. Both training and serving use **one definition** of each feature, computed once and read consistently by both paths.

## Two speeds, one source of truth

DoorDash's feature infrastructure has to serve two very different patterns well:

- **Slow-changing features** can be precomputed in batch, like a merchant's average rating over the last month.
- **Near-real-time features** must reflect current state, like a Dasher's location, or how many orders are active in a market right now.

The usual architecture:

- an **offline store**, used for training,
- an **online store**, backed by a low-latency key-value system, serving fresh values at prediction time,
- a **shared pipeline** that keeps both in sync, from the same underlying events and data.

```text
Raw events / tables
        |
   feature pipeline (single definition per feature)
        |         \
  offline store    online store
  (training)        (low-latency serving)
```

## Latency budgets shape the whole design

Predictions like dispatch assignment or fraud scoring happen **inline**, in a user-facing or time-sensitive flow. So fetching features at serving time has to fit into a tight latency budget, alongside everything else the request does.

That pushed DoorDash's feature store towards:

- aggressive **caching**,
- **precomputing** wherever a feature doesn't strictly need to be real-time,
- careful **indexing** of the online store, so fetching dozens of features for one prediction doesn't become the bottleneck in an otherwise fast system.

## Making features reusable across teams

A feature store also pays off **organizationally**.

Once a feature like "Dasher's rolling acceptance rate" exists in the store, any team building a new model can reuse it, instead of rebuilding the same computation.

That saves engineering effort, and cuts down the number of subtly different versions of the same signal floating around the company's models.

## What broke as they scaled

**Training-serving skew is the quiet killer.** The model learned `merchant_avg_prep_30d` from the warehouse. Production computes a slightly different window, or misses a timezone. Dispatch quality falls, while dashboards still say "model AUC is fine".

DoorDash's feature-store writing stresses **one definition, materialized at two speeds**:

- batch, into offline training tables,
- streaming or request-time lookups, into an online key-value store,

so the names, and the meaning, match.

**Online serving has a millisecond budget** inside search and dispatch. If the store is "just Cassandra with a cache", a pattern of cache misses during dinner becomes a service-level breach.

Features that need joins at request time don't belong in the hot path. They belong **precomputed**.

**Point-in-time correctness** is another trap. Training must not leak information from the future. Naively dumping *current* feature values next to *historical* labels invents performance that isn't real.

**Reuse only works with ownership.** A `user_cancel_rate` with no defined grain, and no owner, will get forked.

## The same idea for a smaller team

- A YAML list of features.
- A Spark or SQL job that writes Parquet for training.
- Redis for the ten features the live model actually needs.
- Log the feature vectors alongside each prediction.
- Join training labels using timestamps that would really have been available at serving time.

Don't build Feast on Kubernetes until that logging exists.

## What to take away

- Treat training-serving skew as a design problem to eliminate, not a bug to chase afterwards. One definition per feature, used by both paths.
- Split features into batch-friendly and real-time tiers, and only pay for true low-latency computation where it's actually needed.
- Budget feature-retrieval latency explicitly when predictions happen inline in a user-facing flow. Feature lookups can quietly dominate response time.
- Make features a shared, reusable asset across teams, instead of letting each model reimplement its own version of common signals.
