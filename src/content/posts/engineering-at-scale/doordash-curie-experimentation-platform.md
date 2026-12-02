---
title: "Curie: How DoorDash Runs Thousands of Experiments Without Losing the Signal"
slug: "doordash-curie-experimentation-platform"
description: "DoorDash built an internal experimentation platform, Curie, so any team can run statistically sound A/B tests without a data scientist gatekeeping every test."
publishedAt: "2026-02-24"
updatedAt: "2026-09-16"
category: "DoorDash"
tags:
  - Engineering at Scale
  - DoorDash
  - Experimentation
  - Data Infrastructure
  - A/B Testing
sources:
  - title: "DoorDash Engineering Blog"
    publisher: "DoorDash"
    url: "https://careers.doordash.com/blog"
---

At a company of DoorDash's size, every product change is really a **hypothesis**: a new ranking tweak, a redesigned checkout button, a different Dasher pay model. In principle, each should be tested, not assumed to be an improvement.

Doing that rigorously, at the volume a large and fast-moving product organization works at, is a different problem from running the occasional A/B test by hand.

DoorDash built an internal experimentation platform called **Curie**. It lets any team run statistically sound tests routinely, without a data scientist hand-checking each experiment's method, or manually assembling the analysis.

## Self-service, not gatekept

Curie's core goal was making experimentation something product and engineering teams could do **themselves**, end to end:

1. define an experiment,
2. assign traffic to control and treatment groups,
3. read a trustworthy result.

The alternative is funnelling every test through a small central data science team, which inevitably becomes the bottleneck once experiment volume reaches the thousands.

But self-service only works if **the platform enforces good statistical practice automatically**. A team without deep statistics expertise shouldn't need it to avoid common mistakes.

## Building correctness into the platform, not the analyst

A recurring mistake in ad hoc experimentation is **peeking**: checking results early, and stopping the test the moment it looks good. That inflates the false-positive rate, in ways that aren't obvious unless you know to look.

Platforms at this scale usually build **variance-reduction** and **sequential-testing** techniques into the standard analysis. So when a team calls a result "significant", the number already accounts for these pitfalls. It isn't a naive test run at an arbitrary stopping point.

The **platform**, not each analyst, enforces the rigour.

```text
Team defines experiment (metric, audience, variants)
        |
Curie assigns traffic, tracks exposure
        |
standardized analysis pipeline
(variance reduction, guardrail checks, significance)
        |
self-service results dashboard
```

## Guardrails catch what the main metric misses

An experiment's chosen success metric can look great while quietly damaging something nobody was watching. For example, a checkout change that improves conversion, but increases refund rates.

A mature platform runs a standard set of **guardrail metrics** against **every** experiment automatically, whatever the team chose as its main goal. A regression in a core business or reliability metric gets flagged, even if nobody thought to check it.

## Thousands of experiments at once, without stepping on each other

With enough experiments running at the same time, tests inevitably overlap on the same users and the same screens. One experiment's treatment can then skew another's results. These are **interaction effects**.

Managing this needs careful **traffic allocation** and **namespacing**: deciding which experiments can safely overlap, and which must be mutually exclusive. Otherwise the platform's own scale undermines the validity of its results.

## What broke as they scaled

**When every team can launch a test, the platform becomes a collision engine:**

- overlapping experiments on the same checkout funnel,
- underpowered tests called early,
- "success" on a vanity metric that tanks delivery time.

Curie's job, as DoorDash has described it, is self-service **with statistics built in**:

- assignment,
- exposure logging,
- CUPED-style variance reduction,
- sample-ratio-mismatch checks,
- guardrail metrics.

So a product manager can't silently ship a p-hacked result.

**Interaction effects grow with the number of concurrent tests**, and a marketplace makes them worse. Even with naive independent assignment, tests still couple through the marketplace. A Dasher-side experiment changes delivery estimates that a consumer-side ranking experiment is measuring.

That's harder than a single-player SaaS product. The platform has to understand its **units** (consumer, Dasher, store, time window) and **spillover** between them.

**Peak meal times break experiments too.** An effect that only exists at lunch disappears into a week-long average. Segments and holdouts need to respect weekly seasonality, not just treat users as independent.

## The same idea for a smaller team

- One assignment service, with sticky hashing on user ID.
- Logged exposures.
- A primary metric chosen *before* the test starts.
- Two guardrails, such as latency and cancellations, or cost.
- No peeking every hour, unless you use a sequential-testing rule.
- If two tests share a funnel, run them one after another, or on separate populations.

Spreadsheets are fine until two teams ship overlapping flags.

## What to take away

- Push statistical rigour into the platform, instead of relying on each analyst to apply it correctly by hand every time.
- Self-service experimentation only scales safely if the platform enforces good practice automatically. Otherwise, self-service just scales the mistakes.
- Run a standard set of guardrail metrics on every experiment by default, not just the metric the team chose to optimize.
- Plan for interaction effects between concurrent experiments once you're running more than a handful at a time.
