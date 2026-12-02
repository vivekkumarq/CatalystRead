---
title: "DeepETA: When a Learned Model Beats Routing Math"
slug: "uber-deepeta-learned-arrival-times"
description: "How Uber's DeepETA replaced purely graph-based routing calculations with a deep learning model to correct systematic ETA errors at low latency."
publishedAt: "2026-02-17"
updatedAt: "2026-09-16"
category: "Uber"
tags:
  - Engineering at Scale
  - Uber
  - Machine Learning
  - ETA Prediction
sources:
  - title: "DeepETA: How Uber Predicts Arrival Times Using Deep Learning"
    publisher: "Uber Engineering Blog"
    url: "https://www.uber.com/blog/engineering/"
---

The **estimated time of arrival (ETA)** sits on nearly every screen in Uber's apps.

Users notice it **constantly**, and trust it **conditionally**. A consistently wrong ETA **erodes confidence** in the whole app, fast.

**The traditional approach** used a **routing engine**:

1. Compute a **route** through the road-network graph.
2. Estimate travel time from **historical and current speed data** for **each segment** along that route.
3. **Add up** the segment estimates.

It's **principled** and **explainable**. But it has a structural weakness:

- summing **segment-level** estimates **compounds** any bias in them,
- it **misses systemic patterns** that don't show up cleanly as "**this particular road segment is slow**".

**DeepETA** was Uber's move to close that gap: a **machine-learning model** trained to predict **actual arrival time**, rather than relying only on summed routing estimates.

## Learning the correction, not replacing routing

DeepETA **didn't throw out** the routing engine and replace it with a black box.

**The routing estimate stays.** The **routing engine's estimate** remains a **core input**. DeepETA is trained to predict a **correction on top of that baseline**.

**What the correction learns.** It learns the **systematic patterns** routing tends to miss:

- **recurring intersection delays** not fully captured in segment speeds,
- **time-of-day** and **day-of-week** patterns,
- **route-specific quirks** that come from the **interaction** of multiple segments and turns, which a simple segment sum **can't represent**.

**Why that framing helps.** Framing the problem as **learning a correction**, not an end-to-end replacement:

- makes the model's job **narrower**,
- keeps its errors **easier to bound**, relative to a **known baseline**.

## A transformer, at a latency budget most transformers never face

The technically distinctive part: fitting a **transformer-style** deep-learning architecture into a prediction path with an **extremely tight latency budget**.

Every request that shows an ETA has to return in **a few milliseconds**, at Uber's request volume. ETAs are computed **constantly** across the app, not once per trip.

That's very different from most transformer applications, where **hundreds of milliseconds** or more is commonly fine.

Uber's team put real engineering effort into **model efficiency** and **serving optimizations**, specifically to make deep learning **viable** at that latency and volume.

They didn't settle for a simpler model just because deep learning was **assumed** too slow to serve inline.

## Features beyond the road graph

Because DeepETA predicts a **correction**, not the whole route calculation, it can use a **broader feature set** than a routing engine naturally would:

- **historical trip data** for similar routes and conditions,
- **time-of-day** and **seasonality** patterns,
- other **contextual signals** that correlate with arrival time, but don't map onto "which road segment is slow right now".

It's the same pattern as other **Michelangelo**-hosted models at Uber. A learned model can absorb **messy, correlated signals** that a hand-engineered calculation would need **explicit rules** for.

## Why accuracy here compounds elsewhere

ETA **isn't just a number shown to a rider**. It feeds:

- **pricing** calculations,
- **driver dispatch and matching** decisions,
- **marketplace forecasting**.

So a **systematic ETA bias** doesn't stay in the display. It **propagates** into every decision that depends on trip duration being right.

That's part of why Uber invested in a **dedicated correction model**, instead of accepting small, persistent bias as the cost of the routing approach.

## How learned ETAs go wrong

DeepETA replaced **brittle formulas** with a **model** of arrival times.

**A good average hiding a bad tail.** A **beautiful average error**, with a **terrible tail**. A rider sees "**3 minutes**" **forever**, while the driver is stuck.

A mid-size version:

- **optimize and monitor the 90th-percentile error**, not just the average,
- a **rules-based fallback** when GPS is **stale**, or the model **times out**.

**Training only on completed trips.** **Training only on completed trips** drops **cancellations**, and with them the **messy cases**.

**Leaky traffic features.** **Leaking current traffic features** that **aren't available** at prediction time in the same form.

**Online/offline skew** shows up as **sudden bias** after a **map-data refresh**.

**Ignoring local conditions.** **City-specific conditions** (rain, stadium events) need **slices**. Otherwise a global model looks "**fine**", and is **unusable in one city**.

**Zeroing the ETA on timeout.** **A timeout shouldn't zero the ETA.** **The last good value**, with a **growing uncertainty**, is kinder.

**Two different ETAs.** **Driver and rider ETAs** that disagree on the same trip create **support tickets**. **Compute both from one service.**

**The model as a single point of failure.** **Don't put the model on the only path to dispatch.** If inference dies, a **conservative heuristic** should still match riders and drivers.

**No feature logs.** **Log the features for every ETA you serve**, or you **can't debug** a viral complaint.

**Marketplace trust is the real service level.** A model that's **20 ms faster** but occasionally promises **impossible times** is a **product incident**, not a win.

## What to take away

- When a calculated estimate has systematic, recurring bias, consider training a model to predict the correction instead of replacing the whole calculation. It narrows the model's job, and keeps errors bounded relative to a known baseline.
- Tight latency budgets don't automatically rule out advanced model architectures. The engineering to make them fast enough is often worth it if the accuracy gain is real.
- An estimate that feeds other automated decisions (pricing, dispatch, forecasting) deserves more accuracy investment than its on-screen display alone would justify.
- Let a learned model absorb messy, correlated context that a rules-based calculation would need explicit hand-written logic to handle.
