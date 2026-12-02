---
title: "Inside LinkedIn's A/B Testing Platform and Experimentation Culture"
slug: "linkedin-ab-testing-experimentation-platform"
description: "How LinkedIn built T-REX, its internal experimentation platform, to make running and trusting thousands of concurrent A/B tests routine rather than risky."
publishedAt: "2025-08-05"
updatedAt: "2026-09-16"
category: "LinkedIn"
tags:
  - Engineering at Scale
  - LinkedIn
  - Experimentation
  - Data Infrastructure
sources:
  - title: "LinkedIn Engineering Blog"
    publisher: "LinkedIn"
    url: "https://engineering.linkedin.com"
---

At LinkedIn's scale, nearly every product change had to be validated against real member behaviour before it could be trusted:

- a new ranking model for the feed,
- a redesigned notification,
- a tweak to the "people you may know" algorithm.

Running that many experiments **safely and honestly** is much harder than it sounds. You need:

- **consistent, collision-free bucketing** of members into treatment and control groups, across dozens of concurrent tests,
- a **metrics pipeline** that computes statistically valid results at scale, without engineers hand-rolling analysis each time,
- enough **scar tissue** built into the platform to stop people shipping changes based on noise.

LinkedIn built an internal experimentation platform, called **T-REX** internally, to make trustworthy experimentation something teams could **self-serve**, without needing a statistician every time.

## Consistent hashing for clean bucketing

The foundation is a **consistent hashing** scheme.

Each member is assigned to a bucket based on a **hash of their member ID combined with the experiment's ID**.

- A member always lands in the **same bucket** for the life of an experiment, whichever server handles their request.
- No **central lookup table** of member-to-bucket assignments is needed.

Because the hash includes the **experiment ID**, the same member is bucketed **independently and unpredictably** across many unrelated experiments.

That's what let LinkedIn run **thousands of experiments at once**, without them systematically interfering with each other's assignments.

On top of bucketing sit:

- **Segmentation and targeting**: teams can scope an experiment to a subset of members, by geography, platform, or membership in another experiment's segment.
- **Layers or domains** that partition overall traffic, so mutually exclusive experiments (say, two tests of the same ranking component) can't accidentally run on the same members at once.

## Metrics as a shared, trusted contract

Instead of each team defining and computing its own success metrics ad hoc, the platform centred on a **shared metrics repository**.

It's a **catalogue of well-defined, vetted metrics** that any experiment can pull in automatically:

- engagement rates,
- session metrics,
- revenue proxies,
- **guardrail** metrics, like page-load latency.

So an experiment owner didn't need to:

- write their own aggregation logic,
- convince a statistics reviewer that a custom metric was computed correctly.

They attached existing, trusted metrics to their experiment, and got results in a standard format. **Significance testing was built into the pipeline**, not left to spreadsheets.

```
member_id + experiment_id --> hash --> bucket assignment
                                            |
                                     exposure logged
                                            |
                          metrics pipeline joins exposures to events
                                            |
                              significance testing --> scorecard
```

## Guardrails against false positives at scale

Running thousands of concurrent experiments creates a subtle statistical hazard. **Run enough tests, and some will show "significant" results purely by chance.**

LinkedIn's platform:

- automatically checked **guardrail metrics** on **every** experiment, whatever the experimenter was targeting. That caught regressions in core health metrics, like latency or error rates, even when a team's own success metric looked fine.
- enforced **minimum sample sizes** and **minimum durations** before results could be treated as conclusive.

That pushes back on the natural instinct to call a winner the moment a metric first crosses a significance threshold.

## Gotchas when thousands of tests overlap

T-REX-style platforms make experiments **cheap**. That's how you get thousands of concurrent tests interacting in ways nobody intended.

**Allocation collisions.** The concrete failure usually isn't a flipped coin. It's an **allocation collision**:

- two teams both claim the homepage hero,
- or a holdout that was meant to be globally clean quietly receives a downstream experiment through a shared library.

**The boring parts are worth copying:**

- **deterministic bucketing** from a stable identifier,
- an **exposure event** logged at the moment of decision,
- a **kill switch** that ramps to zero without a deploy.

**Don't copy unconstrained self-serve** on your most valuable surfaces. LinkedIn's culture only works with guardrails:

- mutually exclusive layers,
- sample-size calculators that **refuse** underpowered tests,
- a **review** for experiments touching money, messaging or trust.

More operational gotchas:

- **Stopping early.** Metric ramps that check p-values daily and stop early lock in noise.
- **Mismatched assignment.** Assignment computed in the client, and again in the server, with **different salts** after a refactor. The user sees variant A, while the warehouse scores variant B. **Store the assignment with the exposure.**
- **Experiments that rot.** In long-running experiments, the code path stays and the hypothesis is forgotten. A later migration treats the losing branch as load-bearing. Give every test an **owner** and an **expiry**.

Experimentation infrastructure without hygiene becomes a second, unlicensed feature-flag system.

## What to take away

- Deterministic, hash-based bucketing lets you scale to many concurrent experiments, without a central assignment service becoming a bottleneck or a single point of failure.
- A shared, vetted metrics library saves far more analyst time than it costs to build, and keeps different teams' results comparable.
- Build guardrail metrics into every experiment automatically. Don't rely on experimenters remembering to check for regressions outside their own success metric.
- Enforce a minimum runtime and sample size before showing "significant" results. Cheap statistical hygiene prevents a lot of bad ship decisions.
