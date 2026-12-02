---
title: "Outgrowing the Workspace: Slack's Move to Fine-Grained Sharding"
slug: "slack-workspace-sharding-to-fine-grained-sharding"
description: "How Slack's original one-workspace-per-shard data model buckled under Enterprise Grid and giant workspaces, and why finer-grained sharding replaced it."
publishedAt: "2025-07-22"
updatedAt: "2026-09-16"
category: "Slack"
tags:
  - Engineering at Scale
  - Slack
  - Sharding
  - Databases
---

Slack's original data architecture made a natural early assumption: **a workspace is the right unit of sharding**.

All of a workspace's data (channels, messages, users, integrations) **lived together**.

That made the vast majority of queries, which are naturally **scoped to one workspace**, fast and simple, with **no fan-out** across shards.

For a product built around independent teams, each running their own workspace, that was a genuinely sensible start. And it worked well **for a long time**.

## When "one workspace, one shard" stops being true

The assumption broke down from **two directions at once**.

**1. Some workspaces grew enormous.**

Large companies with **tens of thousands of employees** active in **one** workspace generated data volume and query load that **a single shard**, however well provisioned, couldn't comfortably absorb.

That created **hot shards**, dwarfing the typical workspace's footprint.

**2. Workspaces stopped being self-contained.**

**Enterprise Grid** let large organizations run **many connected workspaces** as **one** coordinated entity, with **shared channels**, and **cross-workspace** search and features.

So "workspace" **stopped being a clean, self-contained** sharding boundary. One logical organization's data might legitimately **span many workspaces**, with relationships between them.

**So the model was wrong both ways:**

- **too coarse** for giant single workspaces,
- **not the right boundary at all** for organizations spanning many connected workspaces.

```
old model:  1 workspace  <-->  1 shard          (breaks: huge workspaces overload one shard)
new model:  workspace data split across finer-grained shard keys, sized to actual load/entity
```

## Moving to a finer-grained sharding key

Slack moved towards **finer-grained sharding**: splitting data **within** a workspace, along boundaries like **channels**, instead of treating the whole workspace as one atomic unit on one shard.

That let Slack **size shards by actual data volume and load**, rather than by **organizational boundaries** that had nothing to do with technical scaling.

- A **busy channel** inside an otherwise modest workspace no longer had to **share a shard's capacity** with everything else in that workspace.
- A **giant workspace's** load could be **spread across many shards**, instead of concentrated on one.

**A genuinely hard migration.** This is genuinely hard to execute, because the old sharding key was **baked into** a huge amount of:

- **application code**,
- **query patterns**,
- **operational tooling**,

built up over years.

Unwinding "workspace equals shard" meant:

1. **finding every place** that assumption was **implicit**, not just explicit,
2. **migrating live production data** to the new scheme,
3. **without breaking** guarantees users depend on, like **message ordering within a channel**.

## Align shard boundaries with real growth, not org charts

The deeper lesson: a sharding key chosen because it **maps cleanly onto a product concept** (a workspace, an account, a tenant) **isn't automatically** the right key for **scaling**.

The two can **diverge substantially**, as usage patterns evolve in ways the original design didn't anticipate.

Product concepts like "workspace" are **stable and meaningful** to users. The **load** behind them **isn't**:

- some workspaces are **enormous**, some **tiny**,
- their **growth trajectories** vary wildly.

The original boundary had **no way** to account for any of that.

## How changing shard keys goes wrong

Slack's move from workspace-shaped shards to finer grains was a response to **mega-workspaces**: **one customer becomes the shard**.

Mid-size teams hit this as "**our biggest tenant is 40% of CPU**".

**Dual-read bugs.** A **dual-read bug** during a re-shard: **some channels moved**, some rows **didn't**, and **search** or **unread counts** end up **split**.

Borrow an **explicit migration state per entity**, with a **token** that forces reads to the **new home** after cutover.

**Ghost routing.** **Jobs and WebSockets** that still target the **old shard**, via a **workspace ID in a cache**. You'll be **debugging ghosts**.

**Local transactions go cross-shard.** **Transactions that used to be local** to a workspace shard become **cross-shard**, for a thread and its files. **Redesign those flows** before the move.

**Connection counts explode.** **Fine-grained sharding explodes connection counts** to MySQL or Vitess. **Pools need redesigning.**

**Hot channels still exist.** **Hot channels still exist inside a workspace**: think of a company-wide **#general**. So **channel ID as the key** can **still hotspot**. You may need a **further split**.

**Premature fine-grained sharding.** Only do this with a tenant that's **actually burning you**. **Premature** fine-grained sharding is distributed complexity, **without** the pain that would pay for it.

**Measure per-tenant and per-channel request rates** first.

The lesson worth borrowing: be **willing to change the shard key** when the product's centre of gravity moves, **plus** the **dull tooling** to move rows **without** a weekend of read-only Slack.

## What to take away

- A sharding key that maps naturally onto a product concept isn't automatically the right key for balancing load. Validate that assumption against your actual, current usage distribution, not just conceptual tidiness.
- Watch for new product features (like linking several tenants together) that can quietly invalidate a sharding boundary that used to fit cleanly.
- Design for hot shards from outlier-sized entities (one giant customer, one giant workspace) before they happen. They rarely announce themselves gradually.
- Migrating a deeply baked-in sharding assumption is a major project. Budget for finding every implicit dependency on the old key, not just the obvious explicit ones.
