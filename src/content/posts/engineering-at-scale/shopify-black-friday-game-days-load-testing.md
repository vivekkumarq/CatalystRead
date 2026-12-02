---
title: "Game Days: How Shopify Rehearses for Its Biggest Traffic Day of the Year"
slug: "shopify-black-friday-game-days-load-testing"
description: "Shopify runs months of scripted load tests and failure drills against production infrastructure to prepare for Black Friday Cyber Monday."
publishedAt: "2025-07-18"
updatedAt: "2026-09-16"
category: "Shopify"
tags:
  - Engineering at Scale
  - Shopify
  - Reliability
  - Load Testing
---

**Black Friday Cyber Monday (BFCM)** isn't a surprise for Shopify.

It's a **known, dated, unmovable** deadline, arriving every year, with a traffic curve steeper than almost anything else in commerce.

- Merchants across the platform see **checkout volume multiply** within one weekend.
- Any capacity mistake is **visible immediately**, in **public**, on the platform's **biggest revenue moment**.

Shopify's answer is a recurring discipline of **"game days"**: scheduled, **deliberately stressful** exercises, where engineers throw synthetic and **replayed** traffic at production-like infrastructure, **long before** the real weekend arrives.

## Rehearsing failure on purpose

A Shopify game day typically means:

1. Pick a **critical path**: checkout, cart, storefront rendering, payment capture.
2. Drive it **far past normal load**, using tools that **replay realistic request patterns**, not simple flat-rate hammering.

**The goal isn't just to survive.** The goal isn't just to see whether the system survives. It's to find **exactly where it breaks**:

- on a **schedule the team controls**,
- with engineers **watching dashboards**,
- ready to **intervene**,

instead of discovering the breaking point **live**, during the actual sale.

Shopify has talked publicly about running these exercises well ahead of BFCM, **sometimes months out**, so there's runway to fix what's found, and **retest**.

**Failure injection is part of it.** The exercises deliberately include **failure injection**:

- **killing database replicas** mid-test,
- **saturating** a queue,
- **throttling** a downstream dependency,

to confirm that **circuit breakers**, **retries** and **backpressure** actually behave **as designed**, not just as assumed.

**A load test that only proves the happy path holds** misses the more dangerous failure: **one degraded dependency cascading** into a platform-wide outage, during the highest-stakes hours of the year.

## Capacity planning as a year-round habit

**Game days feed directly into capacity planning.**

Infrastructure teams use the results to **size pods and clusters**.

That pairs naturally with Shopify's **pod-based architecture**: isolated shards of merchant traffic can be **scaled and tested independently**, without risking the whole fleet during a bad test.

**Findings become concrete tickets**, like:

- **raise** a connection-pool limit,
- **add** a cache layer in front of a hot query,
- **adjust** autoscaling thresholds,
- **renegotiate** rate limits with a third-party payment processor, before the surge.

**Build in slack.** BFCM traffic is highly predictable in **timing**, but not in **exact shape**. Flash sales from large merchants can **spike unpredictably** within the weekend.

So Shopify **builds slack** into the plan, instead of provisioning for one point estimate.

Game days are run at **multiples of the previous year's peak**, deliberately stressing infrastructure **beyond** what's expected.

So the real event feels like a **rehearsed scenario**, not uncharted territory.

## Closing the loop after the real thing

After BFCM itself, the cycle **repeats**:

- **real production telemetry** from the weekend becomes the **new baseline**,
- and the **next game day's target multiplier**.

That creates a **continuous loop**: load testing, fixing weak points, and retesting throughout the following year.

A single scary calendar date becomes an **ordinary, well-worn engineering process**, not an annual fire drill.

## What a mid-size team can borrow

Shopify treats Black Friday as a **season**, not a day: load tests, game days and **freeze windows**.

A mid-size version:

- pick **your** real peak (a product drop, a TV slot, a tax deadline),
- **rehearse it**, with **production-shaped data**,
- **include** checkout, payments and admin, not just the homepage.

**A load test that only hits cached GETs will lie.**

You don't need Shopify's fleet. You need **one realistic peak test** on the calendar, which **leadership can't reschedule** for a product launch.

## How game days go wrong

**A game day that finds nothing.** The test orchestrator **couldn't get OAuth tokens**, or **skipped third parties**.

**Stubbing every payment provider** trains you to **miss** the provider's **rate limit**.

**Scaling the wrong tier.** **Scaling the app tier**, while leaving the **database**, **Redis**, or a **webhook worker** at Tuesday sizes.

Borrow a **dependency map**, and **scale the bottleneck you found last year** first.

**Freezes without a hotfix path.** **Feature freezes without a hotfix path** guarantee a black market of emergency deploys. **Write down** the exception process.

**Chaos during the peak itself.** **Chaos during the peak itself** should be **tightly scoped**. The rehearsal is **weeks before**.

**Silent 503s.** **Communicate with merchants.** Status pages and known limits beat **silent 503s**.

**Untuned alerts.** After the event, the most valuable artifact is the list of:

- alerts that fired **uselessly**,
- **the one that didn't fire**.

**Tune those** before the next peak.

## What to take away

- Identify your own predictable peak (a seasonal sale, a product launch, a spike around earnings), and schedule deliberate load tests against it well in advance.
- Test failure modes, not just throughput. Kill a dependency mid-test, to see whether your safeguards actually trigger.
- Target a multiple of your expected peak, not the peak itself, to leave margin for surprises.
- Feed real event data back into the next round of tests, so load testing compounds year over year, instead of resetting.
