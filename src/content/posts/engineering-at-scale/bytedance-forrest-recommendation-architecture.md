---
title: "Forrest: ByteDance's Recommendation Architecture for a Feed That Cannot Be Stale"
slug: "bytedance-forrest-recommendation-architecture"
description: "How ByteDance's Forrest-style recommendation stack splits retrieval, ranking, and real-time features so a For You feed can update as user behavior arrives."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "ByteDance"
tags:
  - Engineering at Scale
  - ByteDance
  - Machine Learning
  - Recommendations
sources:
  - title: "ByteDance Tech Blog"
    publisher: "ByteDance"
    url: "https://tech.bytedance.com"
  - title: "ByteDance research"
    publisher: "ByteDance"
    url: "https://arxiv.org/search/?query=bytedance&searchtype=all"
---

A ByteDance feed is a **multi-stage recommender wrapped in a strict latency target**.

The user will swipe. Each swipe is a new request for candidates that must feel personal, without scanning a billion videos to find them.

Public talks and papers from ByteDance describe recommendation stacks, with names that have included **Forrest**: a service architecture that stitches together:

- retrieval,
- pre-ranking,
- ranking,
- re-ranking,

along with a feature system that can consume **real-time events**.

The internal platform's name matters less than the split. You can't run a deep model with 200 features on every item in the corpus, on every request.

## Multi-stage is a budget

1. **Retrieval** (approximate nearest-neighbour search, tag indexes, the social graph, location) produces hundreds or thousands of IDs.
2. **Pre-ranking** cheaply drops the hopeless ones.
3. **Ranking** scores the rest with a heavier model.
4. **Re-ranking** applies diversity, integrity and business rules: not too many ads in a row, not too many videos with the same sound.

Each stage has a **latency budget**, and its own failure mode:

- If retrieval comes back empty, the ranker can't save you.
- If re-ranking is naive, the feed looks like it's all one creator.

Forrest-style platforms standardize how teams publish models and features onto this pipeline, so each product (short video, search, ads) isn't a snowflake.

**Feature freshness is the competitive edge.** A like from three seconds ago should influence the very next swipe. That needs a streaming path into an online store, not a nightly Hive table.

## The user tower and the item tower

**Two-tower retrieval** computes a user embedding and item embeddings, then uses nearest-neighbour search to find items close to the user.

The towers **drift** if training only happens in batches. ByteDance's later public work on **Monolith** (real-time training) tells the same story at a different layer: embeddings have to move as the content and the users move.

An architecture without a training loop is just a pretty diagram of stale vectors.

**Negative sampling, exploration, and cold start for new items** are product and model problems together.

- A pure "exploit" ranker will never show a new creator.
- A pure "explore" ranker will feel broken.

The service has to allow a mix.

## How feed recommenders go wrong

**Real-time features arrive minutes late**, while the model assumes seconds. The feed can't "listen", and users hammer the skip button.

The fix: set end-to-end **freshness targets**, not just model accuracy targets.

**Mismatched versions.** A nearest-neighbour index is rebuilt with embeddings from a different version than the user tower. The inner products become noise. Version indexes and models **as a pair**.

**Cascading fallback.** The ranker times out, the system falls back to a global popularity list, one celebrity video hits everyone, and the CDN and comments melt. Fallbacks need diversity too.

**Integrity.** A recommender that maximizes watch time will recommend bait. Put policy models into re-ranking, with real teeth.

Some more habits that help:

- If you only have a batch pipeline, don't promise a "living" feed.
- Log exposures and downstream watches with the **same request ID**, or you can't train.
- Ranking 10× more candidates "to be safe" will blow the latency target, and then skip the good model. Measure which stage loses quality when you cut candidates. That's how you decide where to spend CPU.
- Integrity queues and copyright filters belong in the same request path as ranking, **with timeouts**. Otherwise a slow policy service produces a blank feed, which users won't forgive as "model quality".

## What to take away

- Separate retrieval, ranking and re-ranking, with explicit latency budgets and candidate counts for each.
- Version user towers and item indexes together.
- Put freshness targets on the features the model was trained to expect.
- Design fallbacks that aren't one global popular list.
