---
title: "The Feature Infrastructure Behind Pinterest's Home Feed Ranking"
slug: "pinterest-ml-feature-infrastructure-home-feed-ranking"
description: "How Pinterest built shared machine learning feature infrastructure to rank home feed content consistently across training and real-time serving."
publishedAt: "2026-02-02"
updatedAt: "2026-09-16"
category: "Pinterest"
tags:
  - Engineering at Scale
  - Pinterest
  - Machine Learning
  - Recommendation Systems
---

Ranking what shows up in a **Pinterest home feed** is a machine-learning problem.

Given a **huge pool of candidate pins**, predict which ones a specific person is **most likely to engage with right now**, and order them accordingly.

That prediction depends on **features** from very different sources:

- signals about the **pin itself**,
- signals about the **user's long-term interests**,
- signals about **very recent activity**, sometimes actions taken **seconds earlier** in the same session.

Building infrastructure that computes and serves **all three** kinds of features **consistently**, at the latency a live feed request demands, was as much an engineering problem for Pinterest as the ranking models themselves.

## Three timescales, one ranking request

It helps to think about home-feed features by **how quickly they change**:

- **Pin-level** features (content category, historical engagement, visual and text **embeddings**) change **slowly**, and can be computed well ahead of time, **in batch**.
- **User-level** features (long-term **interest profiles**, built from months of pinning history) also update **slowly**, and can largely be **precomputed**.
- **Session-level** features (what a user **just clicked, searched or saved**, in the last few minutes) must be **fresh enough** to influence the **very next** set of recommendations. Otherwise the feed feels stale, and unresponsive to what the person is clearly doing right now.

```text
Pin features:      precomputed batch, slow-changing
User features:      precomputed batch, slow-changing
Session features:   real-time, computed from recent events
                     -> must be fresh at request time
```

**Serving a ranking request** means pulling features from **all three tiers**, and combining them inside the ranking model's inference call.

So the infrastructure has to make very different **freshness and latency** trade-offs meet at **one point**, without any tier becoming the bottleneck for the whole request.

## Keeping training and serving features consistent

Like any large recommendation system, Pinterest's feature infrastructure had to solve **training-serving consistency**.

A feature computed **one way** during offline training, and a **subtly different way** during live serving, produces a model that performs **worse in production** than its offline evaluation suggested. Often in ways that are hard to diagnose afterwards.

**The fix is architectural, not procedural:**

- **Define each feature once**, in a **shared pipeline**.
- Have both the **offline training data** and the **online serving path** draw from that **same definition**.

Don't trust two separately maintained implementations to stay in sync by convention.

## Reusing features across many ranking surfaces

The home feed is only **one** place where ranking matters at Pinterest. **Search results** and **related-pins** recommendations depend on **overlapping** features, like a pin's engagement history, or a user's interest profile.

**Shared feature infrastructure** meant these surfaces could **reuse** the same feature definitions and computation pipelines, instead of each team rebuilding similar signals.

That reduced both:

- **engineering duplication**,
- the risk of **subtly inconsistent** versions of "the same" signal across different parts of the product.

## How home-feed features go wrong

Home-feed ranking needs features that are **fresh enough** to reflect a just-saved pin, and **stable enough** to train on yesterday's logs. **The gap between those two clocks is where quality dies.**

**Training and serving from different columns.** Mid-size teams **train on warehouse tables**, and **serve from Redis keys** that were never the same columns.

Borrow a **feature log**:

- **persist** the feature vector you actually served,
- **join** it in training,
- **alert** on missing-feature rates.

**Silent zeros after a pipeline delay.** A **pipeline delay** after a producer outage. The model **silently scores zeros**, and the feed becomes **generic popularity**.

Users think the product "got worse", with **no deploy** to blame.

**Leaked labels.** **Leaked labels**: using a feature that's only known **after the click**, or the viewer's own **subsequent** action, which won't exist online.

**Point-in-time correctness** is an **ops** problem, not just a science one.

**Type skew.** **Online/offline type skew** (a float in one place, a stringified float in the other) produces tiny numeric bugs that A/B tests **misread as wins**.

**Embeddings on the request path.** Computing **huge user embeddings** on the request path, **without a cache**, will miss the latency target and **skip personalization**.

That can look like a **successful fallback**, until engagement tanks.

Budget for a **stale-but-present** embedding, over a **missing** one.

**Own a pager for feature freshness**, the same way you own API latency.

## What to take away

- Classify your features by how fast they change, and only pay for real-time computation in the tier that genuinely needs freshness.
- Define each feature once, in a shared pipeline used by both training and serving, instead of trusting two independent implementations to match.
- When several product surfaces need similar signals, build shared feature infrastructure, instead of letting each team reinvent overlapping computations.
- Freshness matters most for session-level signals. Don't over-invest in real-time infrastructure for features that genuinely change slowly.
