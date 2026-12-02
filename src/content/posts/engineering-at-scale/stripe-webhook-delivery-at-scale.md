---
title: "Webhook Delivery at Scale: Retries, Ordering, and At-Least-Once"
slug: "stripe-webhook-delivery-at-scale"
description: "How Stripe delivers billions of webhook events to external endpoints reliably, with retries and an at-least-once contract instead of a guarantee of order."
publishedAt: "2025-07-22"
updatedAt: "2026-09-16"
category: "Stripe"
tags:
  - Engineering at Scale
  - Stripe
  - Webhooks
  - Distributed Systems
sources:
  - title: "Stripe Engineering Blog"
    publisher: "Stripe"
    url: "https://stripe.com/blog"
---

**Webhooks look simple from the outside.** Something happens on Stripe's side, and Stripe sends an **HTTP request** to a URL the merchant registered, telling their server about it.

Underneath, it's a **distributed delivery system** that has to handle endpoints that are:

- **slow**,
- **down**,
- **successful**, but the response **never makes it back**,
- receiving **the same event twice**.

Stripe's business depends on merchants finding out **reliably** when:

- a **payment succeeded**,
- a **subscription renewed**,
- a **dispute was opened**.

So webhook delivery is engineered with the **same seriousness as the API**, even though traffic flows **the other way**, and the receiving server is **entirely outside Stripe's control**.

## Why delivery can't be fire-and-forget

A naive webhook system fires an HTTP request when an event happens, and **considers the job done**.

**That breaks immediately in practice.** Merchant servers:

- get **deployed**,
- **restart**,
- hit **unrelated bugs**,
- or simply have **bad days**.

An event fired into a **five-second window of downtime** would be **lost forever**, with **no signal** to anyone.

**Stripe requires acknowledgement.** A webhook endpoint has to respond with a **successful HTTP status code**. Until it does, the event **isn't considered delivered**.

## Retries with backoff, not a single attempt

When a delivery attempt fails (a **timeout**, a **connection error**, a **non-success status code**), Stripe **retries**.

- Attempts are spaced out with **increasing delays**, instead of **hammering** a struggling endpoint straight away.
- Retries continue over an **extended window**.

That gives a merchant's infrastructure **time to recover** from a deploy, an outage, or a burst of load, instead of treating a few seconds of downtime as **permanent failure**.

**What the merchant has to get right.** Because retries are automatic, a merchant's integration only has to get **two things** right:

1. **Respond quickly** with a success status, once the event is **safely queued** for processing.
2. **Tolerate receiving the same event more than once.**

## At-least-once, not exactly-once or ordered

This is the contract merchants actually get. It's a **deliberate choice**, not a limitation nobody noticed:

- Webhooks are delivered **at least once**. **Duplicates are possible and expected.**
- **Order** across different events is **not guaranteed**.

**Why not promise exactly-once?** Guaranteeing **exactly-once, perfectly ordered** delivery across the open internet, to endpoints Stripe doesn't control, is **vastly harder**. In practice it's also **less valuable** than being **explicit about the weaker guarantee**, and pushing the small remaining work onto the integrator.

**Event IDs make deduplication easy.** Each event carries a **unique event ID**. A merchant's handler can **deduplicate** by checking whether it has **already processed** that ID.

It's the same **idempotency** principle that runs through Stripe's API design, applied to the **receiving side**.

## Signing, so endpoints can trust what arrives

A webhook endpoint is a **public URL**. Anyone could, in principle, send it a **forged request** pretending to be Stripe.

So:

- every delivery is **signed** with a **secret unique to the merchant's endpoint**,
- Stripe's official libraries provide a **signature verification** step merchants should run **before trusting the payload**.

That turns "**an HTTP request arrived** at my webhook URL" into "**an HTTP request I've cryptographically verified came from Stripe** arrived at my webhook URL".

## How webhook delivery goes wrong

Stripe-style webhooks fail **in the customer's stack** more often than in yours. But **you still own the retry policy**.

**Retries that look like new events.** **Retries that look like new events**, so a partner's handler **ships the merchandise twice**.

A mid-size version:

- **signed** payloads,
- **useful, stable event IDs**,
- **at-least-once** delivery, with **documented idempotency**,
- a **dashboard showing the last response code**.

**One slow endpoint blocks everyone.** A **slow endpoint** holds your workers, until the **whole queue** for other customers **lags**.

**Isolate per destination**, with:

- **timeouts** of a few seconds,
- **concurrency caps**.

**Out-of-order events.** A `customer.updated` arriving **before** `customer.created`, on a delayed retry, **breaks naive handlers**.

Include **enough snapshot** in the payload that **order is a hint, not a requirement**, or deliver a **cursor**.

**URL changes that drop events.** **Endpoint URL changes** without a **dual-send window** **drop events on the floor**.

**Vague error policies.** Make **recoverable versus permanent** policies **explicit** (for example, a **410** versus a **500**).

**Secret rotation.** **Secrets rotate**, signatures fail, and **support volume spikes**. Borrow a **test clock**, and a **workbench that replays a single event**.

**Too much, too soon.** **Don't build a global webhook mesh** that sends **40 event types on day one**.

Ship the **two events** your integration actually needs, with **retries that eventually stop**, and an **export** for the rest.

**The receiver's job.** If you're the **receiver**, **verify signatures**, and **store the event ID before any side effects**. That's the **whole game**, on **both sides** of the HTTP call.

## What to take away

- Treat webhook delivery as at-least-once from day one, on both the sending and receiving sides. Don't design either half around exactly-once.
- Retry failed deliveries with increasing backoff over an extended window, instead of giving up after one or two attempts.
- Give every event a stable, unique ID, so receivers can deduplicate cheaply instead of building their own idempotency scheme.
- Sign outbound webhook payloads, and ship a verification helper. Don't leave signature checking as an exercise for every integrator.
- Don't promise delivery ordering you can't actually guarantee. Make the weaker, honest contract explicit in your docs instead.
