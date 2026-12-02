---
title: "Shipping Hundreds of Times a Day: Shopify's Merge Queue and Deploy Pipeline"
slug: "shopify-deploy-pipeline-merge-queue-continuous-deployment"
description: "How Shopify keeps a single large Rails monolith deployable dozens of times daily using merge queues, canaries, and fast automated rollback."
publishedAt: "2025-10-05"
updatedAt: "2026-09-16"
category: "Shopify"
tags:
  - Engineering at Scale
  - Shopify
  - CI/CD
  - Ruby
---

A **single monolithic Rails codebase**, with **thousands of contributors**, sounds like a recipe for a slow, contentious deploy process.

- **Every merge** risks breaking someone else's work.
- The **"main is red"** problem multiplies with every extra engineer pushing code.

Shopify instead built a pipeline that ships changes to production **many times a day**, out of **one core repository**.

It did that by treating **the merge and deploy process itself as infrastructure**, worth engineering carefully, rather than a manual ceremony.

## The problem with plain "merge when green"

**The naive approach:**

1. Run CI on a branch.
2. Merge if it passes.
3. Deploy.

It breaks down at high commit volume because of a **race condition**.

- **Two branches** can **each pass CI** individually, against the current main branch.
- But the **combination** of both changes **together** might not work.

As more engineers merge into one repository, that kind of **interaction failure** becomes common enough to **regularly break main**.

And a broken main **blocks everyone else's** deploys, behind a manual investigation and revert.

**Shopify's solution: a merge queue.**

Instead of merging directly off a green CI run against a **stale** main:

1. Candidate changes are **queued**.
2. Each is tested against **the actual state main will be in**, once the earlier queued changes land.
3. **Interaction bugs** are caught **before** they hit the trunk, not after.

That shifts the failure from **"broken main blocks everyone"** to **"one queued change gets bounced back to its author"**.

The trunk stays **deployable** essentially all the time.

## Canaries, and fast automatic rollback

Getting code merged is only **half** the pipeline.

Shopify deploys **progressively**, not all at once:

1. A **canary** stage routes a **small slice** of production traffic to the new version first.
2. **Automated health checks** watch **error rates** and **latency**.
3. Only then does the rollout continue to the **full fleet**.

**If a canary shows a regression**, the pipeline **backs out automatically**, without waiting for a person to notice a dashboard and intervene.

That's what makes deploying **dozens or hundreds of times a day** survivable, instead of terrifying.

```yaml
# conceptual shape of a progressive rollout stage
stages:
  - canary: 1%
    healthcheck: error_rate < baseline + threshold
  - canary: 25%
    healthcheck: error_rate < baseline + threshold
  - full_rollout: 100%
```

**Containing damage matters in a monolith.**

A monolith serves **many unrelated concerns at once**. A regression in one feature area **mustn't** take down checkout for every merchant.

So the canary and rollback machinery is designed to **catch and contain** damage automatically, at a **small blast radius**, before it reaches full production traffic.

## Continuous deployment as a cultural default

The technical pipeline only works because Shopify paired it with an engineering culture that expects:

- **small, frequent**, independently deployable changes,
- not large, **batched** releases.

**Feature flags** let **incomplete** work merge to trunk safely, and be **toggled on later**.

That **decouples "merged" from "released"**, so engineers aren't tempted to hold changes back, waiting for a perfect moment.

**The combination is what works:**

- a **merge queue** that protects trunk stability,
- **progressive canary** rollouts, with **automatic rollback**,
- a **culture** built around **small, flagged** changes.

Together, they let a monolith with a huge number of contributors stay both **fast-moving and stable**.

## How merge queues go wrong

A merge queue **serializes** main, so each commit is tested together with the commits ahead of it. That reduces the **"green on the branch, red on main"** tax.

**A queue too slow to use.** A queue **so slow** that engineers **batch huge diffs**, or **bypass** it.

A mid-size version: use a queue when **CI is expensive** and **main is sacred**, plus a **fast path for reverts**.

**Flaky tests.** **Flaky tests bounce the whole queue.** One flake burns an hour of **everyone else's** work.

Invest in **quarantine, with owners**, or the queue becomes a **flake amplifier**.

**Under-provisioned previews.** Combining the merge queue with **mandatory preview apps** that **can't keep up**, so the queue waits on under-provisioned Kubernetes.

**Capacity-plan the queue like a production service.**

**Rebuilding the world for every change.** Shopify-scale monorepos need **path-based CI**, so a **docs change** doesn't **rebuild the world**. Without that, the queue becomes **political**.

**Skipped tests become landmines.** **Hotfixes that skip tests** will land, then the next queued item rebases onto a **landmine**.

Borrow a rule: **skips still produce an artifact**, and a **follow-up test**.

**Right-size the solution.** If your team is **eight people**, and CI takes **twelve minutes**, a simple **"rebase and retest" bot** may be enough.

The lesson is **protecting main as a deployable artifact**, not installing a particular GitHub feature.

**Measure time-to-green after a broken main.** That's the metric the queue exists to shrink.

## What to take away

- A merge queue that tests against the queue's actual eventual state, not just the current main, catches interaction bugs a simple "green CI, then merge" process misses.
- Roll deploys out progressively, with automated health checks, and make rollback automatic, not dependent on someone noticing a dashboard.
- Decouple "merged" from "released" with feature flags, so small changes can land continuously without waiting for a whole feature to be ready.
- Trunk stability is worth investing in directly. Every minute main is broken blocks every other engineer's deploy.
