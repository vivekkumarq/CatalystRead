---
title: "Pixie: Real-Time Recommendations from an In-Memory Graph Walk"
slug: "pinterest-pixie-random-walk-graph-recommendations"
description: "Pinterest's Pixie system serves billions of recommendations in real time by running random walks over an enormous pin-and-board graph held in memory."
publishedAt: "2025-06-28"
updatedAt: "2026-09-16"
category: "Pinterest"
tags:
  - Engineering at Scale
  - Pinterest
  - Recommendation Systems
  - Graph Algorithms
---

Pinterest's core data is naturally a **graph**:

- **pins** get saved to **boards**,
- **boards** belong to **users**,
- **pins relate to each other** through how often they're saved together.

So recommending **"more pins like this one"** is, underneath the product framing, a **graph traversal** problem, at the scale of **billions** of pins and boards.

Pinterest's engineers, together with researchers, published work on **Pixie**. It answers this kind of query using **random walks over the pin-board graph**, computed **in real time**, instead of relying purely on **precomputed similarity tables** that go stale between batch runs.

## Why a random walk, instead of precomputed similarity?

**The common alternative** precomputes **item-to-item similarity** offline:

1. For every pin, calculate and store its **nearest neighbours**, ahead of time.
2. At serving time, simply **look up** that table.

That's **fast to serve**, but it has a real weakness:

- It **can't easily incorporate personalization**, or **freshly created** content, without a full recomputation.
- It treats similarity as a **static, global** property of a pin, not something that can depend on **who's asking**, and what they've engaged with recently.

**Pixie computes recommendations live, per request.**

It runs a **random walk**, starting from a **user's recently interacted pins**, across the graph. The walk itself surfaces relevant related pins, based on the graph's **actual structure at query time**.

## How the walk works, at a high level

1. A walk starts at a given **pin**.
2. It hops to a **connected board**.
3. Then to **another pin** on that board.
4. And so on.

The walk is **biased**, so pins **visited more often** across many steps accumulate a **higher score**.

**The intuition:** pins connected to the starting point through **many paths** are more relevant than pins reached through **one thin, coincidental** connection.

Pixie runs **many walks in parallel**, from **several seed pins**, and **aggregates visit counts** across all of them.

That produces a ranked list of candidates reflecting the graph's **real connectivity**, not one precomputed heuristic.

```text
seed pins -> walk: pin -> board -> pin -> board -> ...
             (biased random hops, many walks in parallel)
          -> aggregate visit counts across all walks
          -> rank pins by visit frequency
```

## Making a graph-scale algorithm run in real time

The genuinely hard engineering problem **wasn't** the random-walk algorithm. Random walks over graphs are a well-known technique.

It was making that computation **fast enough**, over a graph with **billions** of nodes and edges, to serve **live** requests within a tight latency budget.

Pinterest's approach:

- keep a **large, efficiently encoded** representation of the graph **in memory**, across a cluster of machines. Disk-backed traversal at this scale would be **far too slow**.
- engineer the walk itself to run **many thousands of steps per request**, without blowing the latency budget.

## Personalization falls out of the same mechanism

The walk starts from **one specific user's recent activity**, not a single global starting point.

So personalization **isn't a separate system** bolted on afterwards. It's a **natural consequence** of **which pins seed the walk**.

Two users with different pinning histories seed **different walks** over the **same graph**, and naturally get **different recommendations**. No separate personalization layer needed.

## How random-walk recommendations go wrong

Pixie-style random walks on a pin-board-user graph can surface related pins **without a giant deep model**.

**Supernodes absorb the walk.** A walk that **hugs supernodes**. Popular boards and celebrity accounts **absorb** the walk, and recommendations **collapse** onto the same viral cluster.

A mid-size version, before you tune embeddings:

- **degree capping**,
- a **teleport probability** back to the seed,
- a **blocklist** for spam boards.

**Stale snapshots amplify spam.** A graph **snapshot rebuilt daily**, while **spam rings form hourly**. The walks **amplify** the ring until someone notices.

**Stale caches show deleted pins.** **Online walks** can be **too expensive** for the request path. So teams **cache** related-pin sets, which go **stale** after a board is deleted, and show **gone** pins.

Borrow a **tombstone check** at serving time.

**Privacy leaks through edges.** **Privacy**: walks can **leak a private board**, if an edge shouldn't have been in the snapshot. **Authorization belongs in graph construction.**

**Unreproducible randomness.** **Randomness without a seed policy** makes testing and debugging miserable. **Log the seed**, and the **version of the graph**.

**No exploration.** **Evaluation must include "not just more of the same".** If related pins never leave the seed's dominant category, the walk **isn't exploring**.

**A simpler stepping stone.** Mid-size teams can implement a **two-hop co-occurrence table** as a stepping stone. It has **similar hotspot** issues, and is **easier to reason about** than a distributed walker.

## What to take away

- When your data is naturally graph-shaped, consider whether traversal-based algorithms can replace, or complement, precomputed similarity tables, especially where personalization or freshness matters.
- Real-time computation over a large in-memory graph can beat stale precomputed tables, but only if the traversal itself is engineered for tight latency budgets.
- Let personalization emerge from the input to a general algorithm (which nodes you start from), instead of building a separate bespoke personalization layer.
- Aggregating many cheap, randomized samples (like parallel random walks) can approximate a much more expensive exact computation, well enough for production.
