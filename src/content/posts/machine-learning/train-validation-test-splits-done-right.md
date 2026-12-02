---
title: "Train/Validation/Test Splits Done Right (Including Time Series)"
slug: "train-validation-test-splits-done-right"
description: "Random splits are wrong more often than practitioners assume. A walkthrough of when to use them and when time-based or grouped splits are required."
publishedAt: "2026-04-11"
updatedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Data Science
  - Time Series
  - Model Evaluation
---

Most tutorials use `train_test_split` with `shuffle=True` by default. For a surprising number of real problems, that's the wrong choice.

Your split strategy should **mirror how the model will be used in production**. For most business problems (forecasting, fraud detection, churn prediction), that means respecting time, not ignoring it.

## Why a random split lies on time-ordered data

If you shuffle rows before splitting, the model can train on next month's data and be validated on last month's. In production, you'll never have next month's data when predicting this month's outcome. So a random split consistently overstates how well the model will perform.

The fix is a **chronological split**: everything before a cut-off date is training, everything after is validation, and nothing crosses that line.

```python
df = df.sort_values("event_date")
cutoff_train = "2026-01-01"
cutoff_val = "2026-02-15"

train = df[df["event_date"] < cutoff_train]
val = df[(df["event_date"] >= cutoff_train) & (df["event_date"] < cutoff_val)]
test = df[df["event_date"] >= cutoff_val]
```

## Cross-validation on time series needs its own shape

Standard k-fold cross-validation shuffles data into folds. That's the same future-leakage problem as a naive split, just repeated k times.

Scikit-learn's **`TimeSeriesSplit`** instead grows the training window forward, and always validates on the period right after it:

```python
from sklearn.model_selection import TimeSeriesSplit

tscv = TimeSeriesSplit(n_splits=5, gap=7)
for train_idx, val_idx in tscv.split(df):
    X_train, X_val = X.iloc[train_idx], X.iloc[val_idx]
    y_train, y_val = y.iloc[train_idx], y.iloc[val_idx]
```

The **`gap`** parameter deserves a mention. It leaves a buffer between the training and validation windows. That matters whenever features look back in time. For example, a 7-day rolling feature computed right up to the boundary would otherwise still leak information about the validation window through the overlap.

## When grouping matters more than time

Time isn't the only way to leak. If your data has natural entities (customers, patients, devices), with several rows per entity, a row-level split can still put the same entity in both train and test. The model then memorizes that entity's quirks instead of learning general patterns.

**`GroupKFold`** splits by entity instead of by row:

```python
from sklearn.model_selection import GroupKFold

gkf = GroupKFold(n_splits=5)
for train_idx, val_idx in gkf.split(X, y, groups=df["patient_id"]):
    ...
```

For time series *with* entities, which is the common real-world case, you often need both rules at once:

- an entity's data mustn't cross the time boundary, and
- no entity should be split across train and validation at a given point in time.

That usually means writing your own splitter, rather than relying on one scikit-learn utility.

## Split sizes, and what the test set is really for

| Split | Typical size | Purpose |
|---|---|---|
| Train | 60-80% | Fit model parameters |
| Validation | 10-20% | Tune hyperparameters, select model, early stopping |
| Test | 10-20% | Final, untouched estimate of production performance |

The discipline that's easy to lose: **the test set gets touched exactly once, at the very end.**

If you evaluate on it again and again while iterating, it becomes a second validation set, and your final number no longer means what you think. You've overfit to the test set through your own iteration process, even though no single line of code did anything wrong.

## The one question that decides everything

Before choosing a split, ask: **what information will really be available at prediction time, in production?** The split's job is to simulate that as closely as possible during evaluation.

Everything else, like the exact percentages or the number of folds, matters far less than getting this right.

## A real way this goes wrong

- Rows are shuffled, even though each user has many sessions, so the same user ends up in both train and test.
- Hyperparameters are tuned on the test set, because the validation set was "used up".
- A product that's inherently time-based is split at random.

The root mistake is a split that doesn't match the unit you'll predict on in production. Split by user or by time, do all model selection inside the validation data, and touch the test set once.

## When a three-way split is the wrong tool

- With only 80 rows, a three-way split is awkward. You need more data, or nested cross-validation, not a fake test set.
- Don't hold out a test set you peek at every week.

Use disciplined splits when you'll make a real decision about shipping.
