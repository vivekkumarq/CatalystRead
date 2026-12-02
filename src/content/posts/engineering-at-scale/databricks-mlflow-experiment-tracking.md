---
title: "MLflow: An Experiment Log That Outlived the Notebook"
slug: "databricks-mlflow-experiment-tracking"
description: "Databricks open-sourced MLflow so teams could record parameters, metrics, and artifacts from training runs without each group inventing a spreadsheet protocol."
publishedAt: "2026-10-09"
updatedAt: "2026-10-09"
category: "Databricks"
tags:
  - Engineering at Scale
  - Databricks
  - Machine Learning
  - Developer Tools
sources:
  - title: "Introducing MLflow"
    publisher: "Databricks Blog"
    url: "https://www.databricks.com/blog/2018/06/05/introducing-mlflow-an-open-source-machine-learning-platform.html"
  - title: "MLflow documentation"
    publisher: "MLflow"
    url: "https://mlflow.org/docs/latest/index.html"
---

Training jobs are cheap to start, and expensive to remember.

Six months later, nobody knows which learning rate produced the model in production, which data snapshot it saw, or which random seed it used.

Databricks released **MLflow** in 2018 as an open-source stack with four pieces, which companies used unevenly:

- **Tracking**: experiments, runs, parameters, metrics and artifacts.
- **Projects**: reproducible packaging.
- **Models**: a "flavour" format for deployment.
- **Model Registry**: staging and production aliases.

**Tracking** is the piece that changed daily practice.

A `mlflow.log_param` call in a notebook isn't glamorous. But a **searchable history of every run** is how a platform team stops arguing from screenshots.

## Runs are the unit of scientific memory

An MLflow **run** records:

- the experiment it belongs to, and the user,
- the git commit, if you set it,
- any key-value **parameters**,
- **metrics**, which can be a time series (like loss per epoch),
- **artifacts**: blobs such as plots, model files and conda YAML.

The **Tracking Server** is a simple HTTP app, in front of a database plus object storage.

That simplicity is why it spread. It's also why people outgrow the default SQLite file, and then discover they needed S3-backed artifacts and a real database from week two.

**Reproducibility is a contract, not a button.** If you log the metric but not the data version, you've logged a vanity number.

MLflow doesn't magically version your data lake. It stores whatever you give it.

- Teams that put **Delta table versions**, **feature-store commit IDs** and **container digests** into tags get something they can rerun.
- Teams that only log `accuracy=0.91` get a leaderboard.

## Registry, flavours, and the last mile that still hurts

The **Model Registry** added aliases (`production`, `staging`) and stage transitions that work with webhooks. Deployment could become an approval, instead of a Slack message with a file path.

Model **flavours** (sklearn, PyTorch, custom Python) try to make `mlflow.pyfunc.predict` a lowest common denominator.

The last mile is still **serving**: latency, GPUs, looking up features at request time. MLflow doesn't replace a feature store or a model server. Databricks' later products bundled those in. Open-source users still glue them together.

**The failures are organizational.**

- One tracking server for the whole company becomes a junk drawer of experiments named `test` and `test2`.
- Access control on experiments arrives late, and notebooks leak data into artifact stores.
- Metric names drift (`val_auc` versus `auc_valid`), so runs can't be compared.

The platform fix is **opinionated templates**:

- required tags (ticket, data version, owner),
- naming conventions,
- retention jobs that delete old artifacts before the bucket becomes a second data lake.

The 2018 blog post framed MLflow as **vendor-neutral**, and that mattered. Teams adopted tracking even if they didn't buy Databricks, which made the later lakehouse integration easier, not harder.

The habit worth borrowing: **if it isn't logged, it didn't happen**.

A few more practical points:

- **Comparing runs only works when metrics share units and names.** A weekly office hour that rejects a model card without a data-version tag does more good than another theme for the tracking UI.
- **Artifact stores need lifecycle rules.** Model binaries and confusion-matrix PNGs outlive their usefulness, and quietly become the team's second data lake.
- **Pair retention with the registry**, so a `production` alias never points at a deleted file.

## What to take away

- Log parameters, metrics, code version and data version on every training run. Accuracy alone isn't a record.
- Put the tracking database and artifact store on real infrastructure, before a SQLite file on a laptop becomes tribal knowledge.
- Require a small set of tags (owner, ticket, dataset ID), so the experiment UI stays searchable.
- Use a registry alias for production, not a raw path in a deploy script.
- Keep tracking separate from serving. A pyfunc wrapper isn't a service-level target.
