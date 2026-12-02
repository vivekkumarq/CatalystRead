---
title: "Slack's Real-Time Backbone: Flannel and the Websocket Fleet"
slug: "slack-real-time-messaging-flannel-edge-cache"
description: "How Slack built the Flannel edge cache and a websocket gateway tier to hydrate huge workspaces instantly without hammering primary databases."
publishedAt: "2025-12-13"
updatedAt: "2026-09-16"
category: "Slack"
tags:
  - Engineering at Scale
  - Slack
  - WebSockets
  - Real-Time Systems
---

Opening Slack looks **instant**. Underneath, it means assembling **a lot of state, fast**:

- **channel lists**,
- **membership**,
- **user profiles**,
- **presence**,
- **unread counts**.

Potentially for a workspace with **hundreds of thousands of users**, spread across **thousands of channels**.

Some of Slack's largest enterprise customers run workspaces at a size where **naively querying** all that from primary datastores on **every connect or reconnect** would be:

- **too slow** for users,
- **dangerously heavy** load on core databases, **especially during connection storms**.

## Flannel: a cache shaped around the connect problem

Slack's answer, described on its engineering blog, was **Flannel**: an **edge caching layer** purpose-built for **exactly this problem**, not a generic cache.

- Flannel runs as a **fleet of cache servers**.
- They hold an **in-memory, pre-hydrated** view of the data a client needs **immediately on connect**: channel membership, user information, related workspace state.
- That data is organized around the natural unit of a **team or workspace shard**.

Instead of a **cold-start query** against primary storage on every connection, clients get a **fast initial state** from a tier designed to answer **that one question** quickly.

That matters most for **exactly** the largest, highest-value workspaces, where a real cold query would be **slowest**.

## The WebSocket gateway tier

Once connected, Slack's **live updates** (new messages, typing indicators, presence changes) flow over **persistent WebSocket connections**, between every client and a tier of **gateway servers**.

Slack has written about the operational challenges of running this connection layer at scale:

- handling **connection storms**, when many clients reconnect at once (say, after a network blip, or a deploy),
- routing updates efficiently to potentially **enormous numbers** of simultaneously connected clients **within one large workspace**.

That second problem is structurally similar to the **celebrity-account fan-out** challenge other feed and messaging systems face.

**Reconnect storms make recovery worse.** Slack has also published postmortems describing incidents where infrastructure hiccups triggered **mass client reconnects**.

Those compounded into a **secondary, self-inflicted load spike**: a **thundering herd** of reconnect attempts, hitting the gateway tier **just as it was recovering**.

That pushed Slack to add **jitter and backoff** to client reconnect logic.

So a **shared trigger** (a deploy, or a brief network issue) doesn't make **every client retry at exactly the same moment**, re-creating the very problem the retries were meant to recover from.

## Scaling the pipeline underneath

Behind the gateway and cache tiers, Slack built **job scheduling and queueing** infrastructure to **absorb bursts**.

A large workspace sending a message that must notify and update a **large number** of connected clients generates a **burst of downstream work**.

That work has to be **smoothed out**, not processed synchronously in the request path. Especially as Slack scaled from **thousands** to **tens of millions** of daily active users.

## How Flannel-style edge caches go wrong

Flannel exists so a client **doesn't pull** the entire channel history and presence map from the core **on every reconnect**.

**Visibly wrong caches.** An edge cache that's **wrong in a way users notice immediately**:

- a message that exists in the channel, but **not at the edge**,
- a **deleted** message that **persists** in a regional cache.

A mid-size version:

- **versioned snapshots**, plus an **increment log**,
- a client protocol that can **resync from a cursor**, without downloading the world.

**Thundering reconnects.** **Thundering reconnects** after a blip:

1. Every desktop client asks the edge for a **full snapshot**.
2. The edge asks the **core**.
3. A two-minute network hiccup becomes a **half-hour outage**.

**Coalesce** requests, **serve stale** data with a flag, and **shed load by workspace**.

**Presence churns caches.** **Presence**. "Active" status is **high-churn**, and tempting to put in the **same cache as messages**. It will **dominate invalidations**. **Split it out.**

**Power users and hotspots.** **Multi-workspace clients** multiply subscriptions. An edge that shards **by user**, instead of **by workspace**, can **hotspot a power user**.

**Authorization at the edge.** **Authorization must be evaluated at the edge.** Otherwise you'll **leak a private channel** to a user who was **removed** while their cache was **warm**.

Treat **membership revocation** as a **hard invalidation, with a deadline**, not a lazy TTL.

**If you can't afford Flannel**, start with **per-channel cursors**, and a **CDN only for static assets**.

**Don't cache chat bodies** at a shared edge **without an authorization story**.

## What to take away

- For any product with expensive-to-assemble initial state, a dedicated read-optimized cache tier between clients and the source of truth is often a better investment than optimizing the primary database query.
- Add jitter and exponential backoff to all client reconnect logic. Without it, a shared trigger becomes a synchronized retry storm that can re-create the outage it's recovering from.
- Treat your largest tenant or workspace as its own load-testing scenario, not just a bigger version of the average. Its failure modes are often qualitatively different, not just larger.
- Move bursty downstream work (notifications, fan-out updates) onto queues, instead of handling it synchronously in the request path that triggered it.
