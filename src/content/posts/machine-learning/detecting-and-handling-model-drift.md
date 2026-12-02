---
title: "Detecting and Handling Model Drift in Production"
slug: "detecting-and-handling-model-drift"
description: "Why models degrade quietly after deployment, how to detect drift with statistical tests before it shows up in business metrics, and what to do about it."
publishedAt: "2026-03-13"
updatedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - MLOps
  - Data Science
trending: true
---

A model that scored 0.91 AUC at launch doesn't stay at 0.91 forever. The world it was trained on keeps moving, and the model doesn't know.

**Drift** is the name for that gap growing. The uncomfortable part is that it's usually invisible until someone downstream notices revenue or conversion dipping, long after the model itself started getting worse.

## Two different problems that get lumped together

**Data drift** (also called **covariate shift**): the distribution of the input features changes, but the relationship between the features and the answer stays the same.

> Example: a fraud model trained on normal spending sees a flood of gift-card purchases in December. The inputs look different, but fraud still looks like fraud.

**Concept drift**: the relationship itself changes. The same input now leads to a different answer.

> Example: in a churn model, "cancels within 30 days of a price increase" used to mean price sensitivity. After a competitor launches a product, it means something else entirely.

Concept drift is more dangerous, because retraining on the old labels won't fix it. You need new labels that reflect the new relationship.

## Catching it before the dashboard does

The most direct approach is comparing the distribution of each live feature with its distribution in the training data, using a statistical test.

The **Population Stability Index (PSI)** is the industry standard for this:

```python
import numpy as np

def psi(expected, actual, buckets=10):
    breakpoints = np.percentile(expected, np.linspace(0, 100, buckets + 1))
    breakpoints[0], breakpoints[-1] = -np.inf, np.inf
    e_pct = np.histogram(expected, breakpoints)[0] / len(expected)
    a_pct = np.histogram(actual, breakpoints)[0] / len(actual)
    e_pct = np.clip(e_pct, 1e-6, None)
    a_pct = np.clip(a_pct, 1e-6, None)
    return np.sum((a_pct - e_pct) * np.log(a_pct / e_pct))
```

A rough industry rule of thumb:

- **PSI below 0.1:** no significant shift.
- **0.1 to 0.25:** a moderate shift worth watching.
- **Above 0.25:** the distribution has meaningfully changed. Treat the model's outputs with suspicion.

Run it **per feature**, not just on the overall prediction distribution. One important feature drifting can be hidden by aggregate metrics that stay flat.

**PSI won't catch concept drift**, because the inputs may not have moved at all. For that you need either:

- **delayed ground truth**: comparing predictions with actual outcomes once they arrive, or
- **a proxy**: a shift in how confident the model is, or growing disagreement between the production model and a regularly retrained shadow model.

## Building the monitoring loop

| Signal | Detects | Latency |
|---|---|---|
| Feature distribution (PSI/KS test) | Data drift | Immediate |
| Prediction distribution shift | Either type | Immediate |
| Label-based accuracy/AUC | Both, definitively | Delayed by feedback loop |
| Shadow model disagreement | Concept drift | Immediate, but noisy |

The immediate signals are your early warning system. The label-based signal is the ground truth, but on its own it arrives too late to prevent damage. Most mature setups alert on the immediate signals, and use the delayed one to confirm.

## What to do when drift fires

**Don't automatically retrain** the moment PSI crosses a threshold. That's how you end up retraining on a one-day blip, like a marketing campaign or a holiday, and baking noise into production.

Instead:

1. Alert a person.
2. Hold the affected feature or segment for review.
3. Retrain only once you've confirmed the shift is structural, not temporary.

For concept drift, retraining with the same labelling logic, which is now out of date, won't help. You often need to revisit how labels are defined before touching the model at all.

Drift monitoring isn't a nice extra to add after an incident. It's what turns "the model is getting worse somewhere" into "feature X drifted on segment Y, starting three days ago". That's the difference between a two-hour fix and a two-week investigation.

## A real way this goes wrong

- PSI on the inputs pages someone every Monday, because of a weekly batch shift that everyone already expects.
- Nobody watches the score distribution or the delayed labels.
- A retrain on drifted labels, produced by a rough heuristic, locks in the new, worse world.

The root mistake is a noisy monitor with no action attached. Monitor features and predictions, confirm with labels, then either retrain or fall back to a known-good model.

## When drift monitoring is the wrong tool

- If you can't retrain or roll back, a drift dashboard just shows you a problem you can't fix.
- Don't retrain daily on 200 rows.

Detect drift when you have a response ready. Otherwise all you have is a graph. And keep a way back, like a feature flag or an older model that still works.
