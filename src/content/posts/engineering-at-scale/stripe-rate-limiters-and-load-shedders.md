---
title: "Rate Limiters and Load Shedders: How Stripe's API Protects Itself"
slug: "stripe-rate-limiters-and-load-shedders"
description: "How Stripe layers per-request rate limiting with system-wide load shedding to keep its payments API available when traffic spikes or dependencies slow down."
publishedAt: "2025-11-09"
updatedAt: "2026-09-16"
category: "Stripe"
tags:
  - Engineering at Scale
  - Stripe
  - Reliability
  - API Design
---

A payments API **can't simply go down** when traffic spikes.

A checkout failure during a **flash sale**, or a major retailer's **promotion**, is a **business-critical outage** for Stripe's customers, not an inconvenience.

Stripe has written publicly about the **layered defences** it built to keep the API responsive, under both **expected surges** and **unexpected failures**:

- **Rate limiting** protects individual API users **from each other**.
- **Load shedding** protects **the whole system** from being overwhelmed, **wherever** the load comes from.

## Rate limiting protects fairness, not just capacity

Stripe's rate limiters work **per API key**, using **token-bucket**-style algorithms.

- They **allow short bursts**.
- They enforce a **steady-state cap** over time.

**The goal isn't just capping throughput.** It's stopping **one integration's bug or spike** (a runaway retry loop, a misconfigured batch job) from **degrading the API for everyone else** on the same infrastructure.

**Different operations get different limits.** Different endpoints have **very different costs**:

- **reading** an object is **cheap**,
- **creating a charge** touches **many more** downstream systems.

So Stripe applies **different limits to different classes of operation**, not one blanket number. A cheap, read-heavy integration **isn't penalized** by limits sized for the most expensive writes.

## Load shedding: the last line of defence

- **Rate limiting** handles the case where you know **which caller** is misbehaving.
- **Load shedding** handles the case where **the whole system is under stress**, and the cause **could be anything**:
  - a **downstream dependency** slowing down,
  - a spike spread **evenly** across many legitimate callers,
  - a **bad deploy**.

Stripe's load shedders watch **system-level health signals** (like **queue depth** and **request latency**). They start **rejecting or degrading** requests **before** the system hits full saturation, where **every** request starts failing or timing out.

**Reject fast.** A key design choice: shed load with **cheap, fast rejections**, instead of letting requests **queue** and eventually **time out**.

A **fast, explicit rejection** costs far less, for both the caller and the system, than a **slow failure**. It **frees resources immediately**, instead of holding them for the length of a **doomed request**.

## Prioritizing what matters most

**Not all requests are equal**, even under pressure.

Stripe's public writing describes favouring **writes that move money** (creating a charge, capturing a payment) over **less urgent reads**, when the system needs to shed load.

The reasoning: a merchant **failing to charge a customer** is worse than a **delayed dashboard query**.

**Decide priorities in advance.** This only works if it's:

1. **decided in advance**,
2. **encoded** into the shedding logic,
3. **tested**.

Deciding priority **in the middle of an incident** is **too late**.

## How rate limits and load shedding go wrong

- **Rate limits** protect shared APIs from a **buggy integration**.
- **Load shedders** protect the site from **overload**, by dropping the **least valuable** work.

**Use both, and don't confuse them.** A **429 to a noisy client** isn't the same as **dropping search to save checkout**.

Put the **money path** in a class that **sheds last**.

**One global cap.** A **global requests-per-second cap** that lets **one tenant consume all of it**, so everyone else gets 429s. **Key limits by API key and by IP**, with a **burst** allowance.

**Clients that never learn to back off.** **Load tests that never send 429s**, so clients have **no backoff**, and a real limit becomes an **outage**. **Publish `Retry-After`**, and **test it**.

**Dishonest status codes.** **Shedding that returns 200 with empty bodies**, which clients **cache as truth**. Use **honest status codes**.

**Start simple.** Stripe-scale fairness is complicated. You can start with **token buckets in Redis**, and a **middleware**.

**Flapping shedders.** **Coordinated shedding across pods** needs a **shared signal**, or it will **flap**. Prefer **local limits**, plus an **edge limit**.

**Undocumented numbers.** **Document the numbers** in your public API docs. Otherwise partners **guess**, then **blog that you're down**.

**A shedder that's never fired.** If your shedder has **never fired in production**, you **don't know if it works**. Trip it in a **game day**, on a **non-critical endpoint** first.

## What to take away

- Separate "protect the system from one bad actor" (rate limiting) from "protect the system from overload, whatever the cause" (load shedding). They solve different problems, and trigger on different signals.
- Size limits by the cost of each operation, not uniformly. One number for both cheap reads and expensive writes either starves the cheap path or under-protects the expensive one.
- When you must shed load, reject fast. A quick, explicit error is cheaper for everyone than a request that queues and times out anyway.
- Decide which request types matter most under stress before an incident, and encode that priority into your shedding logic. An outage is a bad time to start improvising.
