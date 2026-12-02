---
title: "MLOps Pipelines: From Notebook to Production"
slug: "mlops-pipelines-notebook-to-production"
description: "How to turn a working Jupyter notebook into a reproducible, monitored production pipeline without rewriting everything from scratch."
publishedAt: "2026-03-08"
updatedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - MLOps
  - Data Science
  - Python
trending: true
---

The gap between "the model works in my notebook" and "the model is reliably serving traffic" is where most ML projects die.

Usually it isn't because the modelling was wrong. It's because nobody planned the plumbing: reproducibility, versioning, monitoring, and the fact that production data won't look like your training data forever.

## Notebooks are for exploring, not for running production

A notebook runs in whatever order you happened to run its cells, with whatever variables are still in memory from three experiments ago. That's fine for exploring, and terrible for production, where every run must be repeatable.

The first real step towards production is moving the notebook's logic into plain Python modules with clear inputs and outputs. Keep the notebook only as a thin wrapper that calls those modules while you explore.

A useful rule: if a function can't be unit-tested without starting a notebook kernel, it doesn't belong in the notebook.

## Make the pipeline stages explicit

A production ML pipeline usually has five stages, each with its own versioning and its own ways to fail:

1. **Data ingestion**: pulling in raw data, validating the schema, and checking for nulls or changed types.
2. **Feature computation**: turning raw data into model inputs, ideally with the same code for training and serving.
3. **Training**: logging the exact code, data snapshot and hyperparameters.
4. **Evaluation**: against a held-out set and, critically, against the current production model.
5. **Deployment**: promoting a model artifact behind a versioned endpoint.

Tools like Airflow, Dagster or Kubeflow Pipelines run this as a DAG (a graph of steps) instead of a series of scripts run by hand.

The orchestrator isn't the interesting part. The interesting part is that every stage becomes something you can retry, test and observe on its own.

```python
from dataclasses import dataclass

@dataclass
class TrainingRun:
    data_snapshot_id: str
    feature_set_version: str
    model_config: dict
    git_commit: str

def train(run: TrainingRun):
    df = load_snapshot(run.data_snapshot_id)
    X, y = build_features(df, version=run.feature_set_version)
    model = fit_model(X, y, run.model_config)
    log_run(run, model)
    return model
```

Notice that every input to `train` is explicit and can be saved. That's what lets you reproduce a run six months later, when someone asks why the model behaves differently than it did at launch.

## Training-serving skew: the bug that hides for months

The most common production failure in ML isn't a bad model. It's a feature computed **one way during training and a slightly different way during serving**.

Maybe the training batch job accidentally had access to future data. Or serving computes a rolling average over a different window than training did.

The fix is architectural: define each feature transformation **once**, in code that both paths share, ideally backed by a feature store, so training and serving use the same logic.

## Log things before you need them

By the time a model misbehaves in production, it's too late to add logging. At a minimum, log:

- the model version,
- the feature values that produced each prediction,
- the prediction itself,
- the real outcome, once it's known.

That's what lets you debug a bad prediction afterwards, and it feeds the drift monitoring you'll eventually need.

## CI/CD for models isn't CI/CD for code

Normal CI/CD checks that the code builds and the tests pass. ML CI/CD needs one more gate:

> Does the newly trained model actually perform better (or at least no worse) than the current production model, on a fixed evaluation set?

Skipping that gate is how teams silently lose accuracy for weeks before someone notices on a dashboard, if they notice at all.

The big lesson: MLOps isn't a separate discipline bolted onto data science. It's recognizing that a model in a notebook is a research artifact, while a model in production is infrastructure, with all the reliability requirements that come with it.

## A real way this goes wrong

A notebook is "productionized" by simply scheduling it.

- The paths are local, and secrets sit in cells.
- There's no model registry, and the job overwrites the only copy of the model.
- A quiet package upgrade changes the preprocessing.
- Rolling back means digging through `git blame`.

The root mistake is a pipeline with no versions. Pin the data snapshot, the code and the model ID. Promote tested artifacts. Never let a job retrain straight into production unattended, without evaluation gates.

## When a full platform is the wrong tool

- A one-off analysis doesn't need an MLOps platform.
- Don't delay a useful batch job while you assemble a catalogue of 40 tools.
- Use lightweight jobs until more than one person needs to retrain safely.

Move to a proper pipeline when a silent overwrite would hurt customers, and keep a way back, like an older model that still works.
