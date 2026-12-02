---
title: "Why XGBoost and LightGBM Still Win on Tabular Data"
slug: "gradient-boosting-tabular-data"
description: "Deep learning dominates images and text, but gradient boosted trees remain the default choice for tabular data, here's the technical reason why."
publishedAt: "2026-03-19"
updatedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - XGBoost
  - Data Science
  - Python
---

Every year, someone publishes a paper claiming a neural network has finally beaten gradient boosting on tabular benchmarks.

And every year, the practical answer stays the same for a typical business dataset, with 50,000 rows and a mix of categorical and numeric columns: **reach for XGBoost or LightGBM first.**

It's worth understanding why, because the reasons are structural, not just habit.

## Trees don't need scaling or smooth data

Neural networks are good at learning **smooth** functions. That's what makes them strong on images and text: neighbouring pixels, or nearby word embeddings, really do carry similar meaning, and a smooth function generalizes across that similarity.

Tabular data usually doesn't work like that. A feature like "customer ID mod 7", or a categorical column with no natural order, can have wildly different outcomes between neighbouring values.

Decision trees split directly on thresholds and categories. They don't need a smooth relationship to exist, and they don't need you to scale or normalize anything first.

## Boosting fixes mistakes one tree at a time

A single decision tree is a weak learner that changes a lot with small changes in the data. **Gradient boosting** builds an ensemble where each new tree is trained to predict the **remaining error** of all the trees before it:

```python
import lightgbm as lgb

params = {
    "objective": "binary",
    "metric": "auc",
    "num_leaves": 31,
    "learning_rate": 0.05,
    "feature_fraction": 0.8,
    "bagging_fraction": 0.8,
    "bagging_freq": 5,
}

model = lgb.train(
    params,
    train_set=lgb.Dataset(X_train, y_train),
    valid_sets=[lgb.Dataset(X_val, y_val)],
    num_boost_round=2000,
    callbacks=[lgb.early_stopping(50)],
)
```

Each tree only needs to be slightly better than random at predicting the current errors. The ensemble adds up all those small corrections.

The **learning rate** controls how much each tree is trusted. Lower rates need more rounds, but generalize better. That's why **early stopping** against a validation set matters more than the exact number of rounds you set up front.

## LightGBM versus XGBoost: the real difference

Both are gradient-boosted trees. The difference is how they grow each tree:

- **XGBoost** historically grew trees **level by level**: every node at one depth before going deeper. That's more conservative and slightly easier to control.
- **LightGBM** grows **leaf by leaf**: it always splits whichever leaf reduces the loss most, whatever its depth. That converges faster and often reaches better accuracy on large datasets, but overfits more easily on small ones. So `num_leaves` becomes the setting to watch, rather than `max_depth`.

| Aspect | XGBoost | LightGBM |
|---|---|---|
| Tree growth | Level-wise (configurable) | Leaf-wise |
| Speed on large data | Good | Generally faster |
| Categorical handling | Needs encoding | Native support |
| Small-data overfitting risk | Lower default risk | Higher, needs tuning |

## Where boosting really loses

Trees aren't better everywhere.

- **Very sparse, high-cardinality data**, like raw text, images, or millions of rows with hundreds of one-hot category levels. Embeddings and neural networks start winning, because they can share what they learn across similar categories in a way tree splits can't.
- **Tiny datasets** of a few hundred rows. Regularized linear models often beat both, because boosting has too much freedom for the amount of signal available.

## The practical default

For a new tabular problem:

1. Start with LightGBM (or XGBoost if native categorical handling matters less than raw speed).
2. Tune `num_leaves` or `max_depth`, `learning_rate` and `min_child_samples` before anything else.
3. Only try a neural tabular model after boosting has plateaued, and you have a specific reason to think embeddings would help. That's usually high-cardinality categories, or a need to combine tabular features with text or images in one model.

## An example

- A churn table with 50 columns.
- Train LightGBM with early stopping, on a split **by time**.
- Look at SHAP values on a sample as a sanity check (not as a legal explanation on its own).
- Compare against a regularized logistic regression baseline.
- Log AUC and a calibration plot.
- Use the library's native categorical handling, not random one-hot encoding of 100,000 IDs.

A leakage check: using `customer_id` as a feature shouldn't make AUC shoot up. If it does, that's probably a bug.

## Common mistakes

- Splitting time-series data at random.
- Target leakage from columns recorded after the event.
- Default depths that overfit.
- Encoding high-cardinality IDs badly.
- Tuning 40 hyperparameters on the test set.
- Ignoring proper metrics for imbalanced classes.
- Assuming boosting will beat a well-specified linear model on 500 rows.

## When boosting is the wrong tool

- Images, audio and free text need deep models.
- Unstructured sequences.
- If you need a strictly linear scorecard that auditors can read, boosting may be the wrong choice even if it wins on AUC.
- Online learning with very little memory needs other algorithms.
- Don't use a model for something that's really a rule, like `if unpaid > 90 days`.
- Neural networks with embeddings *can* win on huge tabular datasets. Measure it, don't just tweet about it.
