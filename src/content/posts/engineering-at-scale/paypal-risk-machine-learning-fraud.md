---
title: "PayPal Risk: Machine Learning in the Path of a Payment Without Becoming the Outage"
slug: "paypal-risk-machine-learning-fraud"
description: "How PayPal's risk systems score payments with models and rules so fraud can be stopped in milliseconds without freezing legitimate commerce."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "PayPal"
tags:
  - Engineering at Scale
  - PayPal
  - Machine Learning
  - Payments
sources:
  - title: "PayPal Tech"
    publisher: "PayPal"
    url: "https://medium.com/paypal-tech"
  - title: "PayPal Risk and fraud"
    publisher: "PayPal"
    url: "https://www.paypal.com/us/security/how-paypal-keeps-you-secure"
---

There are two ways to fail at payments risk:

- **A payments company that doesn't score risk** in the authorization path is a pass-through for **stolen cards**.
- **A risk system that always says no** is a payments company that **doesn't exist**.

PayPal's advantage, and burden, is:

- a long history of **accounts, devices and dispute outcomes**: a **graph** of who paid whom,
- a **latency budget** measured in the same milliseconds as the **checkout spinner**.

The engineering problem isn't "train a classifier". It's:

- serving **features** fresh enough to catch a **new** attack,
- **models** that can be rolled back,
- a **decision** that still makes sense when the model host is on fire.

## Features are the product

These are **features** that must be computed or retrieved **while the user waits**:

- device fingerprints,
- IP reputation,
- **velocity** of payments from an account,
- the **age** of the relationship,
- the amount relative to **history**,
- **shipping versus billing** mismatches.

**Some are batch.** A user's 90-day graph.

**Some are streaming.** Three checkouts in one minute.

PayPal-scale risk looks like a **feature store**, plus an **online graph**, even if older generations used different names:

- **caches** of aggregates,
- **real-time** event pipelines,
- **rules** that still exist, because a model won't ship a patch at 2 a.m. when a new exploit appears.

**Rules and ML aren't rivals.**

- **Rules** encode **policy**, and **emergency brakes**.
- **Models** encode **patterns** in historical labels, which are themselves **delayed**.

**A chargeback arrives weeks later.** Training on late labels means you're always slightly **fighting the last war**.

And **adversaries adapt** to whatever you reveal in your decline messages.

## Serving, shadowing, and human review

**Online inference must have a timeout.**

If the model is late, you need a **default**:

- a **rules-only** path,
- a **cached** score,
- or **step-up authentication** (CAPTCHA, 2FA, a hold).

**Step-up is how you buy time** without a hard decline.

**Shadow mode** (the new model scores, but doesn't act) is how you avoid a Tuesday when a freshly retrained model **declines half of Germany**.

**False positives cost money.** **False positives** cost **customer support**, and **brand**.

PayPal's **two-sided** network means a fraud ring can look like a **burst of legitimate person-to-person** payments.

**Review queues** and **seller-protection** policies feed back into the **labels**.

Without that loop, the model optimizes a **proxy** that operations no longer believes in.

## How fraud models in the hot path go wrong

**Stale features.** A **feature pipeline delay**, so every score is computed on **yesterday's velocity**, while an attack is happening **now**.

**Silent schema changes.** A model deploy that **changes the input schema**, and silently fills **zeros**.

The fix: **schema checks**, **canaries**, and a **kill switch** that reverts to rules.

**Decline codes that teach attackers.** Decline **reason codes** that teach attackers **which feature fired**. Be **vague externally**, and **precise internally**.

**Inconsistent test traffic.** Training on production traffic that **includes your own testers and employees**, or excludes them **inconsistently**.

**Skipping risk to save latency.** If risk adds 400 ms, marketing will demand you **skip it on "fast checkout"**: exactly the path attackers prefer.

**Budget risk inside the authorization latency target**, or you'll lose the political fight.

**Data leakage.** Using a label that contains **future dispute information** at training time, in a feature that **isn't available online**. That inflates offline AUC, and fails in production.

Keep **train/serve parity tests**.

**Failing open when the model dies.** When the model host dies, **don't fail open** on high-value payments from a **new device**. Fail to **step-up**, or to a **conservative rule**.

**Unexplainable decisions.** Record the **score**, the **model version**, and the **top features** on each payment. Then a later chargeback is explainable to a person, not a mystery.

## What to take away

- Combine streaming velocity features with batch aggregates. Yesterday's graph will miss today's burst.
- Always have a timeout path and a kill switch. The model is a dependency, not a religion.
- Shadow new models, and treat the false-positive rate as a first-class service level.
- Keep training and serving features in parity, or your AUC is a lab toy.
