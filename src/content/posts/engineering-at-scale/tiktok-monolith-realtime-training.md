---
title: "TikTok Monolith: Training Recommendation Models While the Parameters Are Still Moving"
slug: "tiktok-monolith-realtime-training"
description: "How ByteDance's Monolith system trained sparse recommendation models online, with collisionless embeddings and a sync path from trainer to serving."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "ByteDance"
tags:
  - Engineering at Scale
  - ByteDance
  - Machine Learning
  - Recommendations
sources:
  - title: "Monolith: Real Time Recommendation System With Collisionless Embedding Table"
    publisher: "ByteDance / RecSys"
    url: "https://arxiv.org/abs/2209.07663"
  - title: "ByteDance Tech"
    publisher: "ByteDance"
    url: "https://tech.bytedance.com"
---

Training a recommender **overnight in a batch** is simple, and **late**. By morning, the memes have moved on.

ByteDance's **Monolith** paper describes a production training system for **large sparse models**: the kind with **enormous embedding tables** for users, items and IDs. It can **update in near real time**.

The headline techniques are:

- **A collisionless embedding table.** Hashing IDs into a fixed number of buckets **doesn't smash unrelated entities together**.
- **A streaming architecture.** It streams training examples, **updates parameters**, and **pushes them towards serving**, without a **daily checkpoint** being the only path.

## Sparse parameters are the data

In these models, the **dense layers are small**. **The embeddings are the model.**

**Collisions are a quality bug.** Traditional **parameter servers** hash IDs into a vector table. Collisions get called "regularization", **until two popular creators end up sharing a vector**.

**Monolith allocates per ID.** Monolith's collisionless design can **allocate an embedding per ID**, with **eviction** for IDs that disappear. So the table's memory tracks the **live set of IDs**.

That's a **systems problem**:

- **memory growth**,
- **fragmentation**,
- **lookup latency** on the training path.

**Labels arrive late.** **Online training needs labels that arrive after the impression.** A watch that happens **thirty seconds later** must be **joined** to the impression it came from.

The real data engineering is in:

- **late** labels,
- **partial** labels,
- **negative implicit feedback** (a **skip**).

**If the join is wrong, you train on noise at 10,000 requests per second.**

## From trainer to serving, without a weekly freeze

A parameter server that **updates every second** is useless if **serving still loads yesterday's snapshot**.

Monolith-style systems **sync embeddings incrementally** to online stores or serving shards.

**What consistency means here.** Consistency **isn't** "all parameters update atomically". It's:

- **no torn vectors** (half-updated embeddings),
- **versions the ranker understands**.

**Dense layers** may still update **more slowly** than sparse ones. The paper's production discussion makes that split **explicit**.

**Faults.** A trainer that **diverges** (exploding gradients on a bad batch) can **poison serving** if you push blindly.

**Canaries**, **gradient clipping**, and the ability to **freeze a table** are **production requirements**, not research extras.

## How real-time recommender training goes wrong

**Training on context serving won't have.** A feature or join delay means training on "**user watched**" using **post-watch context** that serving **won't have**. Online AUC **looks great**, and production ranking **dies**.

A mid-size version:

- **schema snapshots** shared by training and serving,
- a **join** that only uses features **available at request time**.

**Unbounded embedding growth.** **Unbounded embedding growth**, until the parameter server **runs out of memory** during a **viral explosion of IDs** (bots, new item IDs).

**Eviction policy is a product decision.**

- **Drop rare IDs**, and you hurt **cold start**.
- **Keep them**, and you **melt RAM**.

**Overclaiming freshness.** **"Real time" driven by a clock**, that still has a **30-minute label delay**. **Don't advertise seconds.**

**Untested recovery.** **Snapshotting a live-updating table for disaster recovery** is harder than saving a file. **Practise it.**

**Do you need Monolith?** If you're not ByteDance, you can still **stream updates to a small embedding set** (session features), without a collisionless giant.

Don't copy Monolith's table as a weekend port of TensorFlow.

**Measure your collisions.** Borrow the **collision analysis**: measure **how often hash collisions mix IDs** in your current system.

If it's high, you have a **ranking bug** you've been calling an architecture.

## What to take away

- Treat embedding collisions as quality bugs, and measure them.
- Join labels using only request-time features, or your online training will cheat.
- Canary parameter pushes. A diverged trainer shouldn't become a live ranker.
- Bound memory with an explicit eviction policy for sparse IDs.
