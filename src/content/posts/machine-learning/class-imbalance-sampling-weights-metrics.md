---
title: "Class Imbalance: Sampling, Weights, and the Right Metrics"
slug: "class-imbalance-sampling-weights-metrics"
description: "Practical techniques for imbalanced classification, and why accuracy is the wrong number to optimize when the positive class is 2% of your data."
publishedAt: "2026-04-17"
updatedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Data Science
  - Model Evaluation
  - Python
---

On a dataset where fraud is 2% of rows, a model that predicts "not fraud" for every single transaction scores 98% accuracy. That number is technically correct and completely useless.

That's why the first thing to fix in an imbalanced problem is usually the **evaluation metric**, before touching the training data at all.

## Fix the metric before you fix the data

Accuracy rewards the model for getting the majority class right, which it can do trivially by ignoring the minority class entirely.

Precision, recall, F1 and **PR-AUC** (the area under the precision-recall curve) are far more informative, because they focus on how the model handles the class you actually care about:

```python
from sklearn.metrics import precision_recall_curve, average_precision_score

precision, recall, thresholds = precision_recall_curve(y_true, y_scores)
ap = average_precision_score(y_true, y_scores)
```

PR-AUC is more honest than ROC-AUC on heavily imbalanced data. Here's why:

- ROC-AUC's false positive rate is divided by *all the negatives*. When there are vast numbers of negatives, even a lot of false positives barely moves the curve.
- PR-AUC's precision is divided by the number of *predicted* positives, so it stays sensitive to false positives even when negatives vastly outnumber positives.

## Class weights: the first lever, not the last resort

Before resampling anything, try **weighting the loss**, so that misclassifying the minority class costs more. Most scikit-learn estimators and boosting libraries support this directly:

```python
from sklearn.utils.class_weight import compute_class_weight

weights = compute_class_weight("balanced", classes=np.unique(y_train), y=y_train)
class_weight_dict = dict(zip(np.unique(y_train), weights))

model = LogisticRegression(class_weight=class_weight_dict)
```

This has an advantage over resampling: it doesn't change the data at all. You aren't inventing synthetic patterns or throwing away real examples. It's usually the right first thing to try, and often the only thing you need.

## When resampling still helps

- **Random oversampling** duplicates minority-class examples. It can make the model overfit to those specific duplicated rows.
- **Random undersampling** drops majority-class examples. It throws away potentially useful information, which matters more the smaller your dataset already is.

**SMOTE** (Synthetic Minority Oversampling Technique) creates new synthetic minority examples, by interpolating between existing minority examples and their nearest neighbours, instead of copying rows:

```python
from imblearn.over_sampling import SMOTE

smote = SMOTE(random_state=42)
X_resampled, y_resampled = smote.fit_resample(X_train, y_train)
```

One rule is easy to break by accident: **resample only the training fold, *after* splitting**. Never before.

If you resample before splitting, synthetic or duplicated points made from training rows leak into validation. That inflates your evaluation metrics in a way that won't hold up in production.

## Choosing a strategy by how imbalanced you are

| Imbalance ratio | Typical approach |
|---|---|
| Mild (e.g. 70/30) | Class weighting alone, usually sufficient |
| Moderate (e.g. 95/5) | Class weighting, optionally combined with light oversampling |
| Severe (e.g. 99.5/0.5) | Weighting + SMOTE or undersampling, plus threshold tuning, plus anomaly-detection framing if labels are too sparse to trust |

## Don't forget the decision threshold

Even a well-trained model on imbalanced data will underperform if you leave the threshold at the default 0.5. That default assumes the two classes are equally likely and equally costly to get wrong, which is rarely true here.

Tune the threshold to match the real business cost of a false positive versus a false negative. For fraud, that's usually much lower than 0.5, because missing fraud typically costs more than a false alarm that a person reviews.

## A real way this goes wrong

- SMOTE runs *before* the split, so synthetic minority examples leak into the test set.
- Class weights are so extreme that precision collapses, and human reviewers drown in alerts.
- Accuracy is still reported as the headline number.

The root mistake is treating resampling as magic. Split first, resample or weight only the training data, and measure the operating point you'll actually staff.

If the minority class is noisy, resampling amplifies the noise, and reviewers drown in false positives. Prefer collecting better labels. Then choose a threshold based on how many cases your reviewers can actually handle, not a default of 0.5. Report precision at that capacity every week, so a weight tweak can't silently flood the queue.

## When resampling is the wrong tool

- If you can collect real minority examples, do that instead.
- Resampling won't fix rare cases that are mislabelled.
- Cost-sensitive thresholds often beat synthetic rows.

Use imbalance techniques when your metric matches the decision you're actually making.
