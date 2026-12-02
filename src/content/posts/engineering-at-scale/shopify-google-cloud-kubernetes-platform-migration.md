---
title: "Leaving the Data Center: Shopify's Move to Google Cloud and Kubernetes"
slug: "shopify-google-cloud-kubernetes-platform-migration"
description: "Why Shopify migrated its core commerce platform out of self-managed data centers onto Google Cloud and Kubernetes, and how it did so without downtime."
publishedAt: "2026-07-08"
updatedAt: "2026-09-16"
category: "Shopify"
tags:
  - Engineering at Scale
  - Shopify
  - Kubernetes
  - Cloud Infrastructure
sources:
  - title: "Shopify Engineering Blog"
    publisher: "Shopify"
    url: "https://shopify.engineering"
  - title: "Google Cloud Blog"
    publisher: "Google Cloud"
    url: "https://cloud.google.com"
---

For most of its history, Shopify ran on infrastructure it **owned and operated directly**:

- **racks** in leased data centres,
- **capacity** planned and purchased **months** in advance.

That gave Shopify **tight control** over performance. But capacity was fundamentally **static**.

If a Black Friday traffic forecast turned out too conservative, there was **no elastic button** to press. Only whatever hardware had already been racked.

As merchant growth, and BFCM peaks, kept climbing year after year, that mismatch between **fixed capacity** and **wildly variable demand** became the central argument for **leaving bare metal**.

## Why bare metal stopped being enough

**Lead times don't match spikes.**

- Provisioning physical servers takes **months**.
- Shopify's traffic around major sales can **multiply within hours**.

That forced **defensive over-provisioning**: buying and racking far more hardware than needed most of the year, just to survive **a handful of peak days**.

That's **capital-inefficient**, and **still risky**, if any single forecast is wrong.

**The cloud was the obvious fix, and a huge job.** A public cloud's **elastic capacity** was the obvious fix, in theory.

But moving a **revenue-critical, multi-tenant** commerce platform off infrastructure it fully controlled was a **multi-year** engineering commitment, not a weekend project.

## Kubernetes as the abstraction layer

Shopify chose:

- **Google Cloud Platform** as its cloud provider,
- **Kubernetes** as the orchestration layer, between its Rails application and the underlying infrastructure.

**First, make the app portable.** Containerizing a large, long-lived monolith meant first making the **application itself cloud-portable**.

That meant removing assumptions baked in over years of running on **fixed, known hardware**:

- **hard-coded hostnames**,
- **filesystem layouts** specific to the old data centres.

**A consistent scaling model.** Kubernetes gave Shopify a **consistent** deployment and scaling model across environments.

The platform team could **scale pods of infrastructure up and down** with real demand, instead of provisioning for a fixed worst case, months ahead.

## Migrating a live platform without downtime

Shopify's **pod architecture** already split the platform into **independent units**, each serving a defined subset of shops.

So the cloud migration could happen **incrementally, pod by pod**, not as one cutover for the entire platform.

For each pod:

1. **Validate** its traffic on the new cloud infrastructure.
2. **Compare** it against its behaviour on the old data-centre hardware.
3. Only then **cut over**.
4. Keep the ability to **roll the pod back** if something looked wrong.

That incremental strategy, **made possible by the isolation pods already provided**, is what made a multi-year migration survivable for a platform that **couldn't afford** an extended maintenance window.

## How cloud-and-Kubernetes migrations go wrong

Shopify's move to Google Cloud and Kubernetes was a bet on:

- **elasticity** for flash sales,
- a platform that could **shed data-centre toil**.

**Underestimating the middle.** Mid-size teams copy the **destination**, and underestimate the **middle**:

- **dual-running**,
- **identity**,
- **networking**,
- **the database that doesn't lift and shift**.

**Splitting state from compute.** A cutover moves the **stateless pods**, while sessions, Redis and MySQL **stay behind** a high-latency VPN.

**Tail latency explodes**, and nobody blames the map.

Borrow a **strangler order**:

1. Move an **isolated, stateless edge** first.
2. Then **caches**.
3. Then **datastores**.

Set **kill criteria** on 99th-percentile latency.

**IAM and secrets.** **IAM and secret distribution.**

A cluster that can **pull images**, but **can't reach Cloud SQL**, because a service account was bound **in the old world**, fails in ways that **look like application bugs**.

**Quota walls.** **Autoscaling into a quota wall**, at the **exact moment** of a sale. **Game-day your quotas.**

**Config drift.** **Kubernetes YAML drift** between environments recreates the **snowflake servers** you left behind.

**Right-size the platform.** Shopify's size justified a **custom platform layer**. Yours may justify **Autopilot plus a golden chart**.

**Don't migrate "because Kubernetes".** Migrate because a **measured constraint** is real:

- capacity,
- hiring,
- hardware lead time.

And keep a **rollback** to the previous region or provider, **until the first peak** on the new stack has passed.

## What to take away

- Match your infrastructure's elasticity to your real demand curve, not your average load. Fixed capacity forces expensive over-provisioning for rare peaks.
- Make large infrastructure migrations incremental, by exploiting whatever partitioning already exists in your system, instead of planning one big-bang cutover.
- Removing hard-coded environment assumptions from application code is usually the slow, unglamorous prerequisite before any cloud migration can start.
- Kubernetes (or any orchestration layer) is valuable less for any one feature, and more as a consistent abstraction that decouples your deployment model from any single provider.
