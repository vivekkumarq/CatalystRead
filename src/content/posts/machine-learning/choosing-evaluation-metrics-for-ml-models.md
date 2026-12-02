---
title: "Choosing Evaluation Metrics: Precision, Recall, ROC, and Calibration"
slug: "choosing-evaluation-metrics-for-ml-models"
description: "A practitioner's guide to picking the right evaluation metric for a classification problem, and why a well-ranked model can still be badly calibrated."
publishedAt: "2026-04-23"
updatedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Model Evaluation
  - Data Science
  - Statistics
---

Choosing a metric is a business decision dressed up as a technical one.

Two models with the same AUC can behave completely differently in production, depending on where you set the threshold, and how much you care about false positives versus false negatives. The metric you optimize during development should reflect that, not just default to whatever scikit-learn prints first.

## Precision and recall are a trade-off

- **Precision** answers: "Of everything I flagged as positive, how much really was positive?"
- **Recall** answers: "Of everything that really was positive, how much did I catch?"

Raising the classification threshold increases precision and lowers recall, and the reverse. You can't maximize both at once without changing the model itself.

```python
from sklearn.metrics import precision_score, recall_score, f1_score

for threshold in [0.3, 0.5, 0.7]:
    preds = (y_scores >= threshold).astype(int)
    print(
        threshold,
        precision_score(y_true, preds),
        recall_score(y_true, preds),
        f1_score(y_true, preds),
    )
```

**F1** is the harmonic mean of the two. It's useful as one number when you have no strong reason to prefer either.

But that's a weaker default than it sounds, because most real problems have *unequal* costs. A missed cancer diagnosis and an unnecessary follow-up test aren't equally bad. Optimizing plain F1 pretends they are.

## ROC-AUC measures ranking, not correctness at a threshold

**ROC-AUC** asks: if you pick one random positive and one random negative, what's the chance the model scores the positive higher?

That's genuinely useful. It doesn't depend on any threshold, so it tells you whether the model has learned to separate the classes at all, before you commit to an operating point.

But it doesn't tell you whether the model is well calibrated. And on heavily imbalanced data, it can look deceptively strong (see the companion article on class imbalance), because the false positive rate is divided by an enormous number of negatives.

## Calibration: does 0.8 really mean 80%?

A model can rank correctly (higher scores really do mean "more likely positive") while its actual probabilities are consistently off.

If, of all the times the model said 0.8, only 55% turned out positive, the model is **poorly calibrated**, even if its ranking (AUC) is excellent.

This matters enormously whenever later logic treats the score as a real probability: expected-value calculations, risk pricing, or allocating resources by predicted probability.

```python
from sklearn.calibration import calibration_curve

prob_true, prob_pred = calibration_curve(y_true, y_scores, n_bins=10)
```

Plot `prob_pred` against `prob_true`. A perfectly calibrated model sits on the diagonal.

Boosted trees and neural networks are often **overconfident** out of the box. They benefit from calibrating afterwards, using either:

- **Platt scaling**: fitting a logistic regression on top of the raw scores, or
- **isotonic regression**: a flexible fit that only ever goes up.

Do this on a separate held-out calibration set, never on the training data the model already learned from.

## Match the metric to the business cost

| Scenario | Cost asymmetry | Metric to prioritize |
|---|---|---|
| Fraud detection | Missed fraud >> false alarm | Recall at acceptable precision |
| Spam filtering | False positive (blocking real mail) is costly | Precision at acceptable recall |
| Medical screening | Missed disease is severe | Recall, often with human review layer |
| Loan pricing | Needs accurate probability, not just ranking | Calibration + AUC |

## A practical workflow

1. Report **AUC or PR-AUC** to describe the model's overall quality to the team.
2. Make the actual go/no-go decision using **precision and recall at the threshold you'll deploy**.
3. Check **calibration** separately, if any downstream system treats the output as a real probability rather than just a ranking.

These are three different questions: can it rank, how does it do at my threshold, and are its probabilities honest? Mixing them up is the most common way a technically strong model still ships the wrong behaviour.

## A real way this goes wrong

- A fraud model, where fraud is 0.3% of cases, is judged on accuracy. A model that always says "no fraud" wins.
- A ranking model is tuned on the RMSE of a score that's only ever used for ordering.
- Thresholds are chosen on the test set.

The root mistake is a metric that isn't the actual decision. Use precision-recall or ROC curves, real costs, and a threshold policy fixed on the validation set.

## When more metrics don't help

- A zoo of metrics is useless if none of them maps to an action.
- Don't optimize BLEU for a summary where safety is critical.

Use one primary metric plus a few guard metrics. And before rolling a change out widely, write down the symptom users would see if it goes wrong, and how you'd undo it.
