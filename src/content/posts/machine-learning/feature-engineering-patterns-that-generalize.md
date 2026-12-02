---
title: "Feature Engineering Patterns That Actually Generalize"
slug: "feature-engineering-patterns-that-generalize"
description: "A field guide to feature engineering techniques that hold up outside the notebook, from ratios and windowed aggregates to target encoding done safely."
publishedAt: "2026-03-25"
updatedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Feature Engineering
  - Data Science
  - Python
---

In a real ML project, most of the improvement comes from **features**, not from swapping algorithms.

The trouble is that a lot of feature engineering advice online leans towards tricks that look clever in a Kaggle notebook and fall apart in production, because they leak information or don't survive live data. Here are the patterns that hold up.

## Ratios and differences beat raw values

Raw values usually tell you less than the relationship between values:

- "Account balance" tells you less than "balance compared with the 90-day average balance".
- "Transaction amount" tells you less than "amount compared with this customer's usual transaction".

Ratio features smooth out differences of scale across your customers into something the model can use consistently. A customer who usually spends $50 and one who usually spends $500 both get a similar "5× normal" signal. The raw amount alone would blur the two together.

```python
df["balance_ratio_90d"] = df["balance"] / df["balance_avg_90d"].clip(lower=1)
df["amount_zscore"] = (
    (df["amount"] - df["customer_amount_mean"]) / df["customer_amount_std"].clip(lower=1)
)
```

The `.clip(lower=1)` isn't decoration. Dividing by a number close to zero is one of the most common silent sources of `inf` values, which quietly corrupt training.

## Rolling windows need a hard cut-off, done correctly

Rolling averages, counts and rates over the last N days are some of the most valuable features in most business problems. They're also the easiest to leak.

The window for a row must only include data from **strictly before** that row's timestamp. It must never use a window that includes the same moment, and so accidentally includes the event you're trying to predict.

```python
def rolling_count(df, group_col, time_col, window_days):
    df = df.sort_values(time_col)
    df = df.set_index(time_col)
    return (
        df.groupby(group_col)
        .rolling(f"{window_days}D", closed="left")["event_id"]
        .count()
    )
```

`closed="left"` is the detail that matters. It leaves the current row's own timestamp out of the window, which is exactly what a feature needs to be honest about what was known *before* the event.

## Target encoding without leaking the target

**Target encoding** replaces a category that has many possible values (a zip code, a merchant ID) with the average target value for that category. It's powerful.

But if you compute it naively, using the whole dataset's average *including the row being encoded*, you leak that row's label straight into its feature.

The fix is **out-of-fold** encoding: compute each row's value using only the other folds, like a small cross-validation.

```python
from sklearn.model_selection import KFold

def target_encode_oof(df, col, target, n_splits=5):
    encoded = pd.Series(index=df.index, dtype=float)
    kf = KFold(n_splits=n_splits, shuffle=True, random_state=42)
    for train_idx, val_idx in kf.split(df):
        means = df.iloc[train_idx].groupby(col)[target].mean()
        encoded.iloc[val_idx] = df.iloc[val_idx][col].map(means)
    return encoded.fillna(df[target].mean())
```

## Interaction features only help when the model can't find them itself

Tree-based models can approximate interactions between features through a series of splits. So manually multiplying two features together rarely helps a boosted tree.

It helps much more for **linear models**, and when the interaction is a real domain concept the model would need many splits to approximate. For example, "days since last purchase, divided by the average days between purchases" tells a linear model something it simply can't work out from the two parts separately.

## The test that matters more than any technique

Before trusting any engineered feature, ask:

> Could I compute this exact value, from exactly this data, at the moment of prediction in production, without knowing anything that happens after that moment?

Features that pass offline cross-validation but fail this test are the single most common reason a model looks great in evaluation and collapses in production.

## A real way this goes wrong

- Target encoding uses each row's own label.
- Cities are one-hot encoded with `handle_unknown='error'`, and production meets a new city.
- A feature can't be computed at serving time, because it needed a join with future data.

The root mistake is features that don't survive new values or the passage of time. Use out-of-fold encodings, a bucket for unknown values, and a check that every feature is available at serving time.

**Watch the serving budget too.** A feature that needs a join you can't run within the 20 ms scoring budget will be replaced by a zero in production, and silently drag the model down. List serving-time dependencies just as carefully as you list model files. If a feature can't be computed from the request plus a point-in-time feature store, it doesn't belong in the training table.

## When clever features are the wrong tool

- If a feature only works because of leakage, it isn't clever.
- Don't one-hot encode IDs with no upper limit on how many there are.

Engineer the features you can actually compute when the model has to make a prediction.
