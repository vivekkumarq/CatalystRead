---
title: "Quicksilver: Pushing Config to Every Edge Location in Seconds"
slug: "cloudflare-quicksilver-global-config-propagation"
description: "Inside Quicksilver, the distributed key-value store Cloudflare built to propagate configuration changes worldwide in seconds instead of minutes."
publishedAt: "2025-05-14"
updatedAt: "2026-09-16"
category: "Cloudflare"
tags:
  - Engineering at Scale
  - Cloudflare
  - Distributed Systems
  - Key-Value Store
sources:
  - title: "Quicksilver: Configuration Distribution at Internet Scale"
    publisher: "Cloudflare Blog"
    url: "https://blog.cloudflare.com"
---

Every time a Cloudflare customer changes a DNS record, updates a firewall rule, or switches a feature on for their site, that change has to reach **every one** of Cloudflare's edge data centres around the world. And it has to get there fast.

A slow propagation window is a window where different visitors to the same site see different, inconsistent behaviour.

Cloudflare's original configuration store, built on **Kyoto Tycoon**, could take **minutes** to fully propagate a change worldwide.

As customers, sites and settings grew, that delay became both a product limitation and an operational risk. Minutes of propagation means minutes of exposure, when the change is an emergency firewall rule blocking an active attack.

## Designed for read-heavy, worldwide access

Cloudflare's workload is heavily skewed:

- **Writes are rare**: a customer changes a setting.
- **Reads are constant and enormous**: every HTTP request touching Cloudflare's network needs to look up the configuration for that site.

That ruled out many conventional distributed-database designs built around strongly consistent writes. It pointed instead to a system optimized for **extremely fast, highly available local reads**, with writes propagated asynchronously in the background.

**Quicksilver** is the key-value store Cloudflare built for this.

- **Every edge server keeps a complete local replica** of the configuration it needs. A read never leaves the machine, let alone crosses a network to a central database.
- **Writes start centrally**, and are fanned out to every location, reaching the whole fleet in **seconds rather than minutes**.

That's roughly a hundredfold improvement over the system it replaced.

## Trading strict consistency for availability and speed

Quicksilver is **eventually consistent**. An edge location may briefly serve a slightly stale value while a change is still propagating. It doesn't block reads to guarantee every location is perfectly in sync at every instant.

For Cloudflare, that's the right trade-off. A firewall rule reaching Sydney a couple of seconds after London is a far smaller problem than any edge location becoming unavailable for reads while it waits on write consensus.

The local-replica design also means reads **survive network partitions**. A data centre cut off from the rest of Cloudflare's network keeps serving requests with the last configuration it received, instead of failing open or failing closed for lack of connectivity.

## Why this shaped the rest of the platform

Quicksilver became shared infrastructure, well beyond its original DNS and firewall use. The same propagation mechanism sits underneath:

- Cloudflare Workers' configuration,
- rate-limiting rules,
- other features that need to reach every edge location quickly and reliably.

Building one well-understood system for "get this data everywhere, fast" let teams building new edge features reuse it, instead of each inventing their own propagation. That's as much an organizational win as a technical one.

## What broke as they scaled

**Slow propagation was a product bug.** In the Kyoto Tycoon era, propagation measured in minutes meant a WAF rule could be "on" in one city and "off" in another: a lottery for attackers.

**The dataset on every machine kept growing.** As the number of sites and per-site settings grew, so did the data that had to live on *every* server.

Full replicas are the whole point of Quicksilver's read path. They're also a memory and SSD budget.

Cloudflare's writing on Quicksilver describes a system optimized for fanning out small, frequent configuration changes, not for turning the edge into a general-purpose database. Stuff large blobs into the same channel, and you stall the firehose that firewall and DNS changes depend on.

**Rollback is hard with eventual consistency.** A bad config that's already in 30% of cities can't be "un-published" any faster than the same replication path, unless you have a **kill switch** that is itself replicated as a first-class, tiny key.

**Ordering matters.** Versions and monotonically increasing epoch numbers matter, so an edge that was partitioned doesn't apply an older write after a newer one.

**Debugging changes shape.** "Why does this customer still see the old page rule?" becomes a distributed-tracing problem, indexed by key and location, not a single primary's binlog.

## The same idea for a smaller team

If every request needs a setting, **copy the settings onto the machine that serves the request**.

- A cron job that rsyncs a JSON file, or a sidecar watching a small Consul key-value store, is Quicksilver's cousin.
- Optimize for local reads, and keep the last known-good copy.
- When the setting is a security control, measure propagation delay as a service-level target.
- Don't build a global, strongly consistent store just to answer "is this feature flag on?" Use a central write API, and fan out asynchronously.
- Keep huge objects out of the config channel.

## What to take away

- Design your storage around your real read/write ratio, not a generic one. A 1000:1 read-heavy workload deserves a fundamentally different architecture than a balanced one.
- Eventual consistency is a legitimate, deliberate choice when brief staleness is cheap and unavailability is expensive. Don't default to strong consistency out of habit.
- Full local replicas remove network calls from the read path entirely. That's more resilient than a cache that falls back to a remote source.
- A good internal system built for a narrow problem (config propagation) is worth turning into shared infrastructure, once other teams have the same need.
