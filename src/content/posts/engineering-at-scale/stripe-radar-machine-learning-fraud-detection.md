---
title: "Radar: How Stripe Fights Payment Fraud in Real Time with Machine Learning"
slug: "stripe-radar-machine-learning-fraud-detection"
description: "How Stripe's Radar system scores payments for fraud risk in real time using machine learning trained across its network, without adding checkout friction."
publishedAt: "2025-12-15"
updatedAt: "2026-09-16"
category: "Stripe"
tags:
  - Engineering at Scale
  - Stripe
  - Machine Learning
  - Fraud Detection
sources:
  - title: "Stripe Engineering Blog"
    publisher: "Stripe"
    url: "https://stripe.com/blog"
---

Every payment Stripe processes has to be **scored for fraud risk** in the **same moment** it's authorized.

There's **no batch window** to run a model overnight and flag suspicious charges the next morning.

A card gets charged **or it doesn't**, in **real time**. A decision made **too slowly** is as useless as one made **wrong**.

Stripe's answer is **Radar**, a **machine-learning** fraud detection system built into the **same request path** as payment processing.

- It scores transactions in **milliseconds**.
- Its models are trained on patterns learned **across Stripe's whole network** of businesses, not any single merchant's history.

## Fraud detection needs network-scale signal

**One merchant sees only a slice.** An individual merchant, even a large one, sees only **a limited slice** of fraud patterns.

A stolen card, or a fraud ring, might only ever be used against **a handful of businesses** before moving on.

**Stripe sees across merchants.** Stripe sits in a **different position**. Because it processes payments for a **huge number of merchants** at once, it can see:

- a **card**,
- a **device fingerprint**,
- a **behaviour pattern**,

turning up as **fraudulent at one merchant**, and use that signal to **protect every other merchant**, often **before** the same bad actor tries again elsewhere.

That **network effect** is Radar's central advantage over anything one business could build alone. And it **compounds** as more volume flows through the platform.

## Scoring on the critical path, not after the fact

Radar's scoring happens **synchronously**, as part of **authorizing** a charge. That imposes a **hard latency budget**.

The score must come back fast enough **not to noticeably slow checkout**. Added friction at checkout is **itself a cost**, not a free safety measure.

That puts real engineering constraints on the ML side:

- **feature computation** has to be **fast**,
- **feature data** has to be **ready in advance**, not fetched from slow sources during the request,
- the **models** have to score within a **tight time budget**, not be the most exhaustive model that could theoretically be trained.

## Balancing false positives against false negatives

A fraud system that **blocks everything questionable** will also block **a meaningful number of legitimate customers**.

For a payments platform, **wrongly declining a real customer** is a serious cost of its own:

- **lost revenue** for the merchant,
- a **bad experience** for someone who did nothing wrong.

**A tunable threshold.** So Radar's scoring is **tunable**, not a fixed yes/no gate. Merchants decide how aggressively to act on a risk score:

- **block outright** at **high confidence**,
- send **marginal** cases to **manual review**, or **lighter friction** like extra verification.

Every business **isn't forced into the same risk tolerance**.

## Models that keep learning

Fraud patterns **shift constantly**, as bad actors adapt to whatever is currently stopping them. A model trained **once** and left alone **degrades**.

Radar's models are **retrained continuously** on fresh data from across the network, including **outcomes**:

- **confirmed fraud**,
- **disputed charges**,
- **false positives** discovered after the fact.

So the system **adapts to new patterns**, instead of staying frozen against techniques that stopped being used months ago.

## How fraud models on the charge path go wrong

Radar-like systems sit **on the authorization path**. They must return in **tens of milliseconds**, and **fail in a defined direction**.

**No policy for timeouts.** A **model timeout** with **no written policy**. It either:

- **fails open**: you **eat the fraud**, or
- **fails closed**: you **kill conversion**,

for the whole hour the **feature store is down**.

A mid-size version:

- a **rule layer** that **always runs**,
- a **model** that **can be skipped**,
- a **latency budget**, with a **default decision**.

**Delayed labels.** **Training on yesterday's labels** while attackers shift **today**. A sudden **drop in precision** looks like a "**good week**" of low declines, **until the chargebacks arrive**. **Watch delayed labels.**

**Leaky features.** Features that **leak future information**, or include **the decline itself**. Use **point-in-time joins**.

**Hidden segment harm.** **False positives** concentrate on a **country**, a **card range**, or a **legitimate travel pattern**. Without **per-segment dashboards**, you'll think the model is healthy.

**No allowlists.** **Allowlists** for known-good customers must be **first-class**, or support will invent a **side door**.

**Card data in logs.** **Never log raw card data** in feature logs.

**Untested new models.** Run new models in **shadow mode** on live traffic **before** they're allowed to **decline** anything.

**No ML staff.** If you **can't staff ML**, use **velocity rules** and **device fingerprints**, with the **same fail-open/fail-closed decision**.

**The model is optional.** The **decision deadline**, and an **audit log of why a charge was blocked**, are **not**.

## What to take away

- Pool signal across as many customers or tenants as you can when building fraud or abuse detection. A single account's history is a weak dataset compared with a shared one.
- Put risk scoring on the critical path only if you can hit your latency budget. A slow, thorough check that blocks checkout is often worse than a faster, slightly less precise one.
- Give consumers of a risk score a tunable threshold, not a hardcoded block/allow decision. Different teams have different risk tolerances.
- Treat false positives as a real cost to measure and minimize, not just an acceptable side effect of catching fraud.
- Retrain detection models regularly on fresh outcome data. A static model facing an adaptive adversary goes stale quickly.
