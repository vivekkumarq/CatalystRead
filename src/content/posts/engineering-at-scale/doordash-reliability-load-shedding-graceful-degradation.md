---
title: "Reliability Engineering for a Three-Sided Marketplace"
slug: "doordash-reliability-load-shedding-graceful-degradation"
description: "How DoorDash designs for graceful degradation and load shedding so a spike or partial outage on one side of its marketplace doesn't take down the rest."
publishedAt: "2026-01-15"
updatedAt: "2026-09-16"
category: "DoorDash"
tags:
  - Engineering at Scale
  - DoorDash
  - Reliability
  - Distributed Systems
---

DoorDash's platform has to keep **three groups** happy at once:

- **consumers**, browsing and ordering,
- **Dashers**, accepting and completing deliveries,
- **merchants**, receiving and preparing orders.

Each group uses different services, under different load patterns, at different times. Any of these can overload part of the system on its own:

- a dinner-rush spike in orders,
- severe weather straining Dasher supply,
- a popular merchant suddenly going viral.

Reliability engineering at DoorDash is largely about making sure stress on one side of the marketplace **degrades gracefully**, instead of cascading into an outage that hurts everyone.

## Not every request deserves equal protection under stress

The core idea of **load shedding**: under real overload, trying to serve every request at full quality guarantees serving **none** of them well.

Queues back up, latency spikes for everyone, and eventually the system falls over.

So DoorDash's services are designed to notice when they're approaching capacity, and deliberately **drop lower-priority work first**, rather than treating every request as equally urgent.

- **Protected:** anything core to completing an order in progress, like confirming a Dasher's pickup, or capturing a payment.
- **Shed first:** nice-to-haves like a personalized recommendation module, or a non-critical analytics call. These can be skipped or simplified without anyone's dinner being affected.

```text
Under normal load:  serve everything, full feature set
Under heavy load:   shed non-critical calls first
                     (recommendations, secondary analytics)
Under severe load:  protect only core order-completion path
                     (accept, pickup, payment, delivery confirmation)
```

## Circuit breakers stop cascading failures

DoorDash's services depend heavily on one another:

- dispatch depends on Dasher location services,
- checkout depends on payment processing,
- search depends on catalogue and inventory services.

A single slow or failing dependency can quietly spread delay through the whole call graph, if callers keep waiting on it forever.

**Circuit breakers** fix this:

1. They detect when a downstream dependency is failing, or responding too slowly.
2. They **stop calling it** for a cooldown period.
3. The calling service **fails fast**, and falls back to a degraded response.

That's far better than piling up threads or connections waiting on a dependency that isn't going to answer in time.

## Graceful degradation is a product decision, not just an engineering one

Deciding what "degraded but working" looks like for DoorDash's core flows needs **product judgment** as much as systems design.

- Should search fall back to simpler, less personalized ranking if the full ranking service is struggling?
- Or should some features be hidden entirely under load?

These trade-offs are decided **ahead of time**, and built into fallback behaviour, rather than improvised during an incident.

So when load shedding kicks in, the degraded experience is a **deliberate, tested state**, not whatever happens to break first.

## Test degradation before you need it

Like scheduled load testing elsewhere, DoorDash's reliability practice includes deliberately causing failure and overload in **controlled settings**. That confirms load shedding, circuit breakers and fallbacks actually trigger, and behave as designed.

**Untested resilience code** is one of the most common ways a system fails exactly when it's needed most.

## What broke as they scaled

**A three-sided marketplace fails asymmetrically.**

- If Dasher tracking dies, consumers still order and restaurants still cook, and then the food just sits.
- If the order-placement API dies, nobody cooks at all.

**Random shedding protects the wrong things.** Load shedding that drops a random 10% of *all* traffic can drop checkout while keeping a recommendation carousel healthy. That's exactly the wrong survival function.

DoorDash's reliability writing emphasizes:

- shedding the cheapest, least revenue-critical work first (extra personalization, non-essential banners),
- protecting the checkout, dispatch and payment paths.

**Cascades are the other way it breaks.** A slow downstream service (maps, notifications, fraud checks) with no deadline turns every thread into a wait.

Circuit breakers and **bulkheads** are how you stop "the ratings service is sad" from becoming "nobody can place an order".

**Graceful degradation is a product spec.** Show the last-known ETA, hide the live map, queue the SMS. That spec has to be tested with game days. It won't show up in unit tests.

**Meal peaks are a predictable DDoS from your own customers.** An autoscaler that lags by 10 minutes is an outage. Shed and degrade while capacity catches up.

## The same idea for a smaller team

- List your endpoints in priority order.
- Put a timeout on every remote call, shorter than the user-facing service level.
- When concurrency hits a limit, fail the lowest-priority handler with a canned response.
- Practise switching off one non-critical feature.

You don't need a service mesh for this. A semaphore and a feature flag will get you started.

## What to take away

- Rank your requests and features by how critical they are, ahead of time, so load shedding under real pressure has a clear order to follow, instead of being improvised.
- Add circuit breakers around dependencies that can fail *slowly*, not just ones that fail outright. A hanging dependency often does more damage than one that errors immediately.
- Decide in advance what "degraded but working" looks like for your core flows, as a deliberate design decision, not something improvised during an incident.
- Regularly test your failure-handling code under simulated load. Untested fallback paths tend to fail exactly when you need them.
