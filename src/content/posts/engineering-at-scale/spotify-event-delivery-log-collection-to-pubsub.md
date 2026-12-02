---
title: "From Log Files to Cloud Pub/Sub: Spotify's Event Delivery Evolution"
slug: "spotify-event-delivery-log-collection-to-pubsub"
description: "How Spotify's event pipeline evolved from batch log collection off servers to a real-time, cloud-native Pub/Sub system serving hundreds of consuming teams."
publishedAt: "2026-04-19"
updatedAt: "2026-09-16"
category: "Spotify"
tags:
  - Engineering at Scale
  - Spotify
  - Data Engineering
  - Event Streaming
---

Every action a Spotify user takes (a track **played**, **skipped**, **added to a playlist**) is an **event** that dozens of downstream systems care about:

- **recommendation** models,
- **royalty** accounting,
- **product analytics**,
- **A/B test** evaluation,
- and many more.

Getting those events from the clients and services that **produce** them to the systems that **consume** them is a deceptively hard infrastructure problem.

Spotify's approach changed substantially as it scaled, through **several architectural generations** documented on its engineering blog.

## Starting with batch log collection

Spotify's earliest event pipeline was much closer to **traditional log collection** than to real-time streaming:

1. Services wrote events to **local log files**.
2. A **collection process** periodically gathered those files.
3. It moved them into **central storage**, for **batch** processing.

That was **simple to build**, and matched the batch-oriented analytics of the time. But:

- events could be **hours old** before they were available for analysis,
- the **collection process itself** became an operational burden, as the number of producing services grew.

## Moving towards real-time streaming

As more of the product depended on **fresher** data (recommendations that react to what a user **just** did, not what they did yesterday), batch collection **stopped being good enough**.

Spotify built event delivery designed around **streaming**, so events reached consumers within **seconds**, not hours.

That wasn't just a latency improvement. It **changed what features were even possible**. Anything relying on near-real-time signals had been **ruled out** by the old pipeline's lag.

## Standardizing on Cloud Pub/Sub after the GCP move

Spotify's migration to **Google Cloud** gave the event pipeline a natural next step: adopting **Google Cloud Pub/Sub** as the backbone for event delivery.

It replaced more **bespoke, self-managed** parts of the earlier pipeline with a **managed service**.

That cut the operational burden of running event transport, and let Spotify's data-platform team focus on the **genuinely Spotify-specific** parts:

- **schema management**,
- **routing conventions**,
- making event streams **easy and safe** for **hundreds of internal teams** to produce and consume.

Not on keeping a message transport layer alive.

## How client event delivery goes wrong

Moving from ad hoc log collection to a pub/sub bus is how client beacons become a **platform**.

**Unbounded offline buffers.** A client SDK that **buffers forever** while offline, then dumps **a week of play events** in one connection. That ruins "now playing" analytics, and bursts ingestion.

Borrow:

- **bounded** buffers,
- **dropping by age**,
- **server timestamps**, with client timestamps kept as **fields**, not as truth.

**Schema drift.** A mobile release that **typoes a field name** creates a **shadow event forever**. **Block unknown production events**, or at least **count** them.

**Personal data in debug fields.** **Personal data** in "debug" properties product added for a funnel. **Scan for it.**

**Different lag, different truths.** **Fan-out to many subscribers**, each with **different lag**, means teams read "latest" from different delays, and **argue in meetings**. **Publish a watermark.**

**Duplicate events.** **At-least-once delivery duplicates listens.** **Idempotency keys** on play sessions matter for royalty-like accounting, even at small scale.

**Shared failure domains.** Don't run the bus in the **same failure domain** as the app database without a plan for ingestion when the database is down. Music events should **land even if the account service is sad**. Use a **dedicated ingestion path**.

**Grepping logs instead.** If you still **grep application logs** for product analytics, you don't have event delivery. You have **hope, and a retention bill**.

## What to take away

- Batch log collection is a reasonable, simple start for event delivery, but revisit it deliberately once features need lower latency than a collection cycle can give. Don't let it stay the default by inertia.
- Managed cloud infrastructure is most valuable for undifferentiated pieces of your stack. Message transport rarely differentiates your product, so buying it can free real engineering time.
- As the number of teams producing and consuming events grows, invest deliberately in schema and routing conventions. That governance layer matters more at scale than the transport underneath.
- Match your pipeline's latency to what your features actually need. Hours-old data is fine for some analytics, and disqualifying for others.
