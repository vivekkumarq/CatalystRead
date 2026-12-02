---
title: "Game Days: How Stripe Rehearses Failure Before Black Friday"
slug: "stripe-game-days-load-testing-black-friday"
description: "Why Stripe deliberately triggers failures and runs large-scale load tests against production-like systems before its highest-traffic days of the year."
publishedAt: "2026-01-20"
updatedAt: "2026-09-16"
category: "Stripe"
tags:
  - Engineering at Scale
  - Stripe
  - Reliability
  - Load Testing
sources:
  - title: "Stripe Engineering Blog"
    publisher: "Stripe"
    url: "https://stripe.com/blog"
---

The worst time to discover that a **failover doesn't work**, or that a service **falls over at twice its normal load**, is during the **highest-traffic event of the year**, with real money and real customers on the line.

**Stripe's traffic isn't flat.** It spikes hard around **Black Friday** and **Cyber Monday**, when merchants across the platform see checkout volume **several times** a normal day, all in the same short window.

Instead of **hoping** the system holds up, Stripe has written about **rehearsing failure beforehand**, through:

- **game days**,
- **large-scale load tests**,

run **well in advance**.

## Load testing to a number, not a feeling

Knowing a system "**seems fine**" at normal traffic says very little about **three or five times** that volume.

Stripe runs load tests that push **synthetic traffic** through its systems at **multiples of expected peak**.

The aim is to find a service's **actual breaking point** before it's discovered live:

- where **latency starts climbing**,
- where a **queue starts backing up**,
- where a **downstream dependency** becomes the bottleneck.

That turns capacity planning from a **guess** into a **measurement**.

Instead of **assuming** a service can handle the projected Black Friday peak, the peak is **simulated ahead of time**. The service either **holds**, or shows **exactly where it doesn't**.

## Game days: breaking things on purpose

- **Load testing** answers: "**how much traffic** can this take?"
- **Game days** answer: "**what happens when a specific thing breaks**?"

In a game day, a team **deliberately fails a real component**, in a controlled way:

- taking down a **datastore**,
- killing a **service**,
- injecting **latency** into a dependency.

Then they watch whether the **systems** and the **on-call engineers** respond the way everyone **assumed** they would.

This is **uncomfortable by design**. A failover that has **never actually been triggered** is a **hypothesis**, not a tested fact.

The only way to know it works is to **make it fail**, and watch.

## Rehearsing the humans, not just the systems

A big part of what a game day tests **isn't code at all**. It's whether an on-call engineer:

- **notices the right alert**,
- **follows the right runbook**,
- **escalates correctly**, under simulated pressure.

**Automated failover** can **mask a gap in human response**, which only shows up when a person actually has to step in.

So game days with **real engineers responding in real time** surface gaps a purely automated chaos test would miss:

- a runbook that's **out of date**,
- a dashboard that **doesn't show the metric that matters** for this specific failure,
- an escalation path with a **broken link**.

## Finding problems on a Tuesday, not a Friday in November

The whole point of doing this **well before** the event: failures found in a game day or load test are **cheap**. They can be **fixed, retested and verified**, with time to spare.

The **same failure discovered live** at peak Black Friday traffic is **expensive in every sense**:

- **lost transactions** for merchants,
- **incident response under real pressure**,
- a fix that has to happen **while the system is still under unusual load**, not in a calm rehearsal window.

## How payments game days go wrong

Stripe's game days and peak tests have to include **card issuers**, **webhooks** and the **dashboard**, as well as the charge API. Merchants experience **all of it together**.

A mid-size version: a peak test that:

- runs a **realistic payment method** in a sandbox,
- fires **webhooks** at **customer-like endpoints**,
- **still hits your rate limits**, on purpose.

**Mocking the slow part.** Load testing against a **mocked processor** that always returns **200 in 5 ms**. Then real issuer latency of **800 ms** in production **fills the thread pools**.

**Testing only the happy path.** Testing **create-charge** **without** refunds, disputes, or idempotent retries.

**Polluting production.** **Test data** that pollutes **fraud models** or **search indexes** if it leaks into production. **Isolate it.**

**Testing only home-country cards.** **Black Friday for payments is a long tail** of unusual card ranges and currencies. Include **more than your home country**.

**Surprising partners.** **Coordinate with partners on rate limits.** Otherwise you **DDoS them**, and they **block you** for the real peak.

**No room for security patches.** **Freeze windows** need a **named exception** for **security patches**.

**No number at the end.** After the game day, the output should be a **capacity number** you won't exceed without a plan:

> "We can take N× yesterday's 99th-percentile request rate, with 99th-percentile latency under Y."

If you **can't say that sentence**, you had a **ceremony**, not a test.

**Testing once.** **Repeat it** as the product mix changes. A new marketplace feature means a **new peak shape**.

## What to take away

- Load test to a specific multiple of your expected peak, not just "more than usual". Pick a number, and prove the system holds at it.
- Schedule chaos or failure-injection exercises before your highest-stakes traffic events, not as a one-off after an incident.
- Test the humans as much as the systems. A runbook or alert nobody has used under pressure is unverified.
- Treat a failure found and fixed during a rehearsal as a win, not a problem. That's the exercise working as intended.
- Repeat these exercises regularly. A system and team that passed a game day a year ago have probably changed enough that the result no longer applies.
