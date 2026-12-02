---
title: "RAMEN: Replacing Polling With a Real-Time Push Platform"
slug: "uber-ramen-real-time-push-platform"
description: "How Uber built RAMEN, a persistent-connection push platform, to replace polling and cut latency and backend load across its rider and driver apps."
publishedAt: "2025-09-02"
updatedAt: "2026-09-16"
category: "Uber"
tags:
  - Engineering at Scale
  - Uber
  - Real-Time Systems
  - Mobile Infrastructure
sources:
  - title: "Uber Engineering Blog"
    publisher: "Uber"
    url: "https://www.uber.com/blog/engineering/"
---

A ride-hailing app **lives and dies on freshness**:

- a driver's **position** must update on the rider's map within **a second or two**,
- a **trip status change** must reach both people **almost immediately**,
- **pricing and ETA** updates need to feel **live**, not stale.

**Uber started with polling.** Like many mobile apps of its era, Uber first kept app state fresh by **polling**: clients asking the backend "**anything new?**" on a **fixed interval**.

**Polling forces a bad trade-off.** Polling is **simple** to build and reason about, but it forces an unpleasant trade-off:

- **poll often**, and you burn **backend capacity** and **battery** on mostly **empty responses**,
- **poll rarely**, and updates feel **laggy**.

At Uber's request volume, that trade-off became **expensive in both directions at once**.

**RAMEN** was Uber's answer: a platform for **pushing** updates to clients over **persistent connections**, instead of clients **repeatedly asking**.

## Push, instead of ask

RAMEN **inverts who starts an update**.

- **Before:** the rider's app asks for the driver's latest position **every few seconds**, whether or not it changed.
- **After:** the backend holds a **persistent connection** to the client, and **pushes a message the moment** there's something new.

**Why push wins here.** When updates are **irregular and event-driven** (which trip and driver-location updates fundamentally are), push is a **strictly better** use of network and server resources than polling at a fixed rate.

It also **directly improves latency** for anything real-time. An update reaches the client **as soon as it happens**, instead of waiting for the next poll.

## The plumbing behind "just push it"

At Uber's scale, push meant solving problems that polling **avoids by construction**:

- keeping **huge numbers** of **concurrent persistent connections** efficient,
- **routing** each backend event to the **right connection(s)** for the right rider or driver,
- handling **drops and reconnects** on **unreliable mobile networks**, **without losing or duplicating** updates,
- doing all that **without** the push layer becoming a **new bottleneck** or **single point of failure** in front of every real-time interaction.

RAMEN was built as **shared infrastructure**, so product teams **didn't each have to solve** connection management and delivery guarantees for every real-time feature.

## A platform, not a one-off feature

Uber's real-time needs went **well beyond one screen**:

- **driver location**,
- **trip status**,
- **pricing changes**,
- later, a growing set of **live in-app notifications**.

They all needed the **same delivery mechanism**.

So RAMEN was built as a **general-purpose push platform** that other teams' services could **publish events into**, not a special-cased pipe for one use case.

Once RAMEN existed, new features got real-time delivery **essentially for free**. No team had to re-solve connection management, fan-out, and mobile network reliability **from scratch**.

## How real-time push platforms go wrong

RAMEN-style push delivers trip updates to phones **without the app hammering HTTP**.

**Every service pushing directly.** WebSocket or FCM fan-out that still **originates from every microservice directly**, recreating **N-squared connections**.

A mid-size version:

- **one push gateway**,
- **server-side subscriptions** by **user ID** or **trip ID**,
- **payload budgets**, so one chatty service **can't drain mobile radios**.

**Replaying stale offers.** **Offline buffering** that **replays stale offers** (a ride **already accepted**), because the client applied events **without version checks**. Use **sequence numbers per topic**.

**Presence sharing a connection.** **Presence and push on one connection.** A **presence blip** **storms the gateway**. **Split them.**

**Switching networks mid-trip.** **Multi-region.** A user hands off from a **cell tower to Wi-Fi**, and lands on **another point of presence** with a **different cached view** of the trip.

The **trip service** must be the **source of truth**. The gateway is just a **projection**.

**Expiring tokens.** **Auth tokens on long-lived connections expire.** Silent **401s** look like "**Uber is stuck**". **Refresh tokens in-band.**

**Do you need RAMEN?** If you **can't build RAMEN**, **FCM/APNs** plus a **small payload** and a **fetch-on-wake** is enough for many products.

**Borrow:** the idea that **the phone isn't a poller**.

**Avoid:** a **custom protocol**, until a vendor channel is the **measured limit**.

**The right load test.** Use **fan-out for a city-scale event** (an **airport outage**) as your load test, not a single trip.

## What to take away

- Polling intervals force a trade-off between latency and load that push delivery avoids for event-driven data. Reach for push whenever updates are irregular rather than genuinely periodic.
- Build persistent-connection infrastructure as a shared platform, not a per-feature integration. Connection management and delivery guarantees are hard enough that you want to solve them exactly once.
- Design explicitly for unreliable mobile networks. Reconnect handling, and what happens to duplicates and losses, matter as much as happy-path latency.
- Route backend events to the right connection through a defined publish path, so any team's service can push updates without knowing the transport details.
