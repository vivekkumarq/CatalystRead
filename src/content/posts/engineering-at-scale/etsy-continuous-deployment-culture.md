---
title: "Etsy's Continuous Deployment Culture: Shipping Small Because Reverting Had to Be Cheap"
slug: "etsy-continuous-deployment-culture"
description: "How Etsy made deploy-to-production a daily habit with small batches, shared responsibility, and tooling that made rollback less scary than waiting a week."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Etsy"
tags:
  - Engineering at Scale
  - Etsy
  - Continuous Delivery
  - Culture
sources:
  - title: "Code as Craft"
    publisher: "Etsy"
    url: "https://www.codeascraft.com"
  - title: "Continuous Deployment at Etsy"
    publisher: "Etsy"
    url: "https://www.codeascraft.com/blog"
---

Etsy became a textbook example of **continuous deployment**. Not because its stack was exotic, but because the organization decided that deploying was a **normal engineering activity**, not a ceremonial weekend event.

The marketplace still had to take payments, and host millions of listings.

The cultural move was to make production changes:

- **small**,
- **observable**,
- **owned by the people who wrote them**.

And to invest in deploy tooling until pressing the button was **less frightening** than piling up a week's worth of diffs.

## "If it hurts, do it more often"

The slogan is famous because it's operationally precise.

- **Rare deploys pile up risk**: more commits, more conflicts, more "what was even in this release?"
- **Frequent deploys shrink the batch.**

Etsy's public writing described **dozens of deploys a day** at various points, with a pipeline that included:

- tests,
- a one-button deploy,
- a ritual visible in chat, so the whole company could see who was shipping.

IRC (and later other chat tools) wasn't a cute detail. It was the **coordination bus**. A deploy was a social event, with a log.

**Feature flags** and config ramps came along too, so a deploy didn't have to mean a user-visible launch.

That **separation of deploy from launch** is what makes high frequency possible on a monolithic PHP application (which Etsy long was), without pretending every change can be independently reversed at the product level.

## Who's allowed to touch production?

A gatekeeping ops team that deploys other people's code becomes a **queue**, and a **blame magnet**.

Etsy's version of DevOps, widely discussed in the 2010s:

- **Developers deploy their own work.**
- **Ops builds the platform** that makes that sane: metrics, alerting, and a culture of "you shipped it, you watch it".

The deploy dashboard, graphs on the wall, and the expectation that you hang around after a push are all load-bearing.

Game days, and "try to break the site" exercises, came from the same era.

**Continuous deployment without continuous observation is just continuous incident creation.**

Etsy's popularization of **statsd and Graphite** is part of this story. If you can't see a metric move within seconds of a push, you can't deploy that often without superstition.

## How "just deploy more" goes wrong

**Copying the button, not the discipline.** Copying the deploy button without the small-batch discipline. Teams ship a week's work twice a day and call it CD. When something breaks, they can't bisect.

The fix: keep changes small, keep the pipeline fast, and pair every push with a metric its author can name.

**A slow test suite.** A monolith with a twenty-minute test suite will never be Etsy-in-2012, however many blog posts you print. Split the suite, parallelize it, or you *will* start skipping tests. That's the other Etsy lesson people forget.

**Unauthenticated chat-ops.** Chat-ops deploys without authentication are a gift to attackers. So are deploy keys on every laptop.

**Flags that never come down.** Flags that never come down turn production behaviour into an undocumented lattice.

**Schema changes still need care.** Schema changes still need **expand and contract**. CD doesn't repeal physics.

**No staging for designers and PMs.** If designers and product managers can't see a staging URL, they'll pile risk into the production toggle. Give them a path that isn't "ask an engineer to deploy".

**Blame.** Blame after a bad push kills the culture faster than any bug. **Blameless review, plus a faster revert**, is the actual control system.

## What to take away

- Shrink deploy batches until a revert points at a handful of commits, not a release train.
- Let authors push to production on a platform with fast metrics. Don't hide deploys in an ops ticket queue.
- Separate deploy from launch with flags, so deploy frequency isn't held hostage by product readiness.
- Invest in test runtime and observability until "deploy more" doesn't mean "skip the test suite".
