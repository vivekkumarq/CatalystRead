---
title: "Michelangelo: How Uber Turned Machine Learning Into a Self-Service Platform"
slug: "uber-michelangelo-machine-learning-platform"
description: "How Uber built Michelangelo to give data scientists a shared path from feature data to a deployed, monitored production ML model."
publishedAt: "2026-01-20"
updatedAt: "2026-09-16"
category: "Uber"
tags:
  - Engineering at Scale
  - Uber
  - Machine Learning
  - MLOps
sources:
  - title: "Meet Michelangelo: Uber's Machine Learning Platform"
    author: "Jeremy Hermann and Mike Del Balso"
    publisher: "Uber Engineering Blog"
    url: "https://www.uber.com/blog/engineering/"
---

Before **Michelangelo**, machine learning at Uber worked the way it does at most companies before they build dedicated ML infrastructure.

Every team that wanted a model solved **data pipelines**, **training infrastructure** and **production serving** mostly **from scratch**, on its own. That covered models for:

- **ETA prediction**,
- **fraud detection**,
- **demand forecasting**,
- **restaurant recommendations** for Uber Eats.

The result was:

- **duplicated** infrastructure work across teams,
- **inconsistent** practices for things like **feature computation**,
- models that were **hard to reproduce** or **hand off**.

Uber built **Michelangelo**, its internal ML platform, to turn "**train and deploy a model**" into a **supported, repeatable workflow**, instead of a bespoke project every time.

## Covering the whole lifecycle, not just training

Michelangelo deliberately covers the **full ML lifecycle**:

1. **Managing and sharing features**, so teams don't each recompute similar signals.
2. **Training** models at scale, across common frameworks.
3. **Evaluating** and **comparing** model performance.
4. **Deploying** trained models into production serving.
5. **Monitoring** live models, tracking **prediction accuracy** and **data drift** over time.

**Deployment isn't the finish line.** That end-to-end scope was **deliberate**. Platforms that only handle **training** tend to just **move** the deployment and monitoring pain onto individual teams, without solving it.

**The feature store.** A central piece is the **feature store**: a **shared repository** of computed features that many models and teams can **reuse**, with:

- **consistent definitions**,
- **consistent computation** between **training time** and **serving time**.

**Training-serving skew.** That consistency matters more than it sounds.

A common source of production ML bugs is **subtle differences** between how a feature was computed for **offline training** and how it's computed for a **live prediction**.

The model then behaves **differently in production** than its offline evaluation suggested. This is called **training-serving skew**, and Michelangelo's feature store was built specifically to **close that gap**.

## Serving predictions at Uber's latency requirements

Many of Uber's ML use cases sit **on the critical path** of a live product decision:

- **ETA estimation**,
- **dynamic pricing** inputs,
- **dispatch and matching** signals.

So the platform had to support **low-latency online prediction**, not just **offline batch scoring**.

That shaped the serving architecture towards **real-time feature lookups** and **fast inference**, separate from the **batch** training and evaluation pipeline used to build the models.

## The organizational payoff

**The real win wasn't one technical component. It was consolidation.**

Teams across Uber **stopped reinventing** feature pipelines, training infrastructure and deployment tooling. They built on a **shared platform** that already handled the **undifferentiated heavy lifting**.

So data scientists and ML engineers could spend more time on what's **specific to their use case**:

- **feature selection**,
- **model architecture**,
- **evaluation criteria**,

instead of plumbing that had **already been solved once** for everyone.

Michelangelo became a **widely cited example** of the "**ML platform**" pattern that many large tech companies later built their own versions of.

It's often referenced in **MLOps** discussions as an **early, comprehensive** example of the category, from before "MLOps" was a common term.

## How an ML platform goes wrong

Michelangelo aimed to make **training, feature pipelines and serving** a **paved path**, so no team invented its own snowflake.

**Unreproducible jobs.** A copycat platform with a **UI that submits jobs nobody can reproduce**, using **undeclared data sources**.

A mid-size version:

- a **training job spec** that **pins** the **data snapshot**, **code digest** and **metrics**,
- an **online/offline feature contract**.

**Deployed, but fed stale features.** A model that's "**deployed**" while its **feature job is failing**, so production **scores defaults**.

**Couple their health.** If the features are **stale**, the model is **unhealthy**.

**GPU queue hogs.** **GPU queues** that look **fair**, but are actually **blocked by one hyperparameter sweep**. **Set quotas.**

**Over-building.** Uber had **many models** on one platform. You may have **three**.

A lightweight **MLflow-plus-rules** setup beats a **two-year platform rewrite**.

**Unshadowed marketplace models.** **Run shadow traffic** before a marketplace model is allowed to **change prices or ETAs**.

**Feedback loops.** **Marketplace ML has feedback loops.** The model **changes supply**, which **changes the next training set**. **Keep holdout groups.**

**Uncontrolled personal data.** **Access control** on features containing **personal data** is part of the platform, not an afterthought.

If data scientists can **train on production dumps on their laptops**, you don't have Michelangelo. **You have a leak.**

The lesson worth borrowing: **reproducibility**, and a **serving path with a service level**. Not a brand-name internal PaaS.

## What to take away

- A shared feature store isn't a nice-to-have. Training-serving skew is a real, hard-to-debug failure, and consistent feature computation is the fix.
- Scope ML infrastructure to cover deployment and monitoring, not just training. A platform that stops at "here's your trained model" hasn't solved the real production problem.
- Consolidating common ML infrastructure across teams pays off mainly as an organizational efficiency gain, not just a technical one.
- Match your serving architecture to your real latency needs. Batch scoring and real-time inference are different engineering problems, with different constraints.
