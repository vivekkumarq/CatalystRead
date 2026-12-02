---
title: "A/B Testing Machine Learning Models in Production"
slug: "ab-testing-ml-models-in-production"
description: "Offline metrics tell you a new model is better in theory. A/B testing tells you whether it actually moves the numbers that matter: here's how to do it right."
publishedAt: "2026-05-17"
updatedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - MLOps
  - Experimentation
  - Data Science
---

A model that improves offline AUC by two points can still make a product worse.

Offline metrics measure how well the model predicts *past* labels. They don't measure what happens when its predictions change how users behave, interact with other systems, or have to be served within real latency limits. That gap is exactly what **A/B testing** is for.

Treat the A/B test as a formality after the offline win, and you'll ship regressions you never see coming, until revenue drops.

## Randomization is the whole point

The core requirement: whether a user gets the **control** (the existing model) or the **treatment** (the new model) must be random, and unrelated to anything that could affect the outcome.

A common mistake is splitting by something convenient but not random, like region or time of day. If the treatment only runs on weekday traffic and the control includes weekends, any difference you measure is mixed up with that, and you can't credit it to the model.

```python
import hashlib

def assign_variant(user_id: str, experiment_name: str) -> str:
    h = hashlib.sha256(f"{experiment_name}:{user_id}".encode()).hexdigest()
    bucket = int(h, 16) % 100
    return "treatment" if bucket < 50 else "control"
```

Hashing the user ID together with the experiment name gives you assignment that's both random-looking and repeatable:

- The same user always lands in the same group for a given experiment, so their experience stays consistent.
- Different experiments get independent groupings, because the hash input differs.

## Choose the metric before you look at results

Decide your main success metric **before** the experiment starts, and write it down. It should be whatever the model is actually meant to influence: conversion rate, revenue per user or click-through rate.

If you look at a dozen metrics afterwards and report whichever one moved, you're celebrating noise. With enough metrics, something will cross a significance threshold by pure chance.

## Sample size and duration aren't optional

Running a test that's too small, then calling the result "directionally positive", is a common way to ship a model that isn't actually better.

Work out the sample size you need *before* starting. You need three things:

- your baseline conversion rate,
- the smallest effect worth detecting,
- the statistical **power** you want, typically 80% (the chance of detecting a real effect of that size).

```python
from statsmodels.stats.power import NormalIndPower
from statsmodels.stats.proportion import proportion_effectsize

effect_size = proportion_effectsize(0.052, 0.05)  # 5.2% vs 5% baseline
analysis = NormalIndPower()
n_per_group = analysis.solve_power(effect_size, power=0.8, alpha=0.05)
```

Small effects need large samples. If your traffic can't reach that sample size in a reasonable time, either the effect is too small to be worth this experiment, or you need to run longer. Don't stop early on a promising-looking result that doesn't have enough data behind it.

## Watch for novelty effects and weekly patterns

Early results can be skewed because users react to something simply being *different*, not better. In many consumer products this **novelty effect** fades over one to two weeks.

Run the test for at least one full week, and ideally longer. That controls for both novelty and day-of-week patterns, which a three-day test would miss entirely.

## Run in shadow mode first

Before letting a new model make decisions for real users, run it in **shadow mode**: serve predictions from both models and log both, but only act on the control model's output.

This catches infrastructure problems (latency regressions, serialization bugs, odd inputs) with no risk to users. It also shows you early how different the new model's predictions really are, before you spend experiment budget finding out.

| Stage | Purpose | User impact |
|---|---|---|
| Offline evaluation | Sanity-check model quality against historical data | None |
| Shadow deployment | Catch infra and serving bugs | None |
| A/B test | Measure real causal effect on business metric | Partial, randomized |
| Full rollout | Ship | Full |

Jumping straight from offline evaluation to full rollout is the step most postmortems trace back to. The A/B test isn't bureaucracy. It's the only stage that answers "does this model make the product better?", rather than "does it predict old labels more accurately?"

## A real way this goes wrong

- A new ranking model is A/B tested, but the next model trains on *all* traffic, so the treatment's effects leak into the next control.
- Assignment is per request instead of per user, so users see both versions.
- The success metric is clicks, while revenue quietly falls.

The root mistakes are contamination and measuring a stand-in for what matters. Assign per user, keep training data separate, and choose a metric tied to money or retention.

## When an A/B test is the wrong tool

- With only 80 users, it can't tell you anything.
- For launches you can't reverse.
- Don't A/B test a crash fix. Just ship it.
- Offline evaluation is where you catch disasters.

Use online tests when assignment is stable and the metric is measured per user.
