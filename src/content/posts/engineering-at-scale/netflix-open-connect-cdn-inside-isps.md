---
title: "Open Connect: How Netflix Built a CDN That Lives Inside Your ISP"
slug: "netflix-open-connect-cdn-inside-isps"
description: "Why Netflix stopped renting third-party CDN capacity and started shipping its own caching appliances directly into internet service providers."
publishedAt: "2025-06-03"
updatedAt: "2026-09-16"
category: "Netflix"
tags:
  - Engineering at Scale
  - Netflix
  - CDN
  - Networking
sources:
  - title: "Netflix Technology Blog"
    publisher: "Netflix"
    url: "https://netflixtechblog.com"
  - title: "Netflix Open Connect"
    publisher: "Netflix"
    url: "https://openconnect.netflix.com"
---

Streaming video is mostly a **bandwidth problem**, wearing a UX costume.

By the early 2010s, Netflix was already a **meaningful share of North American internet traffic** during peak hours.

Relying entirely on **third-party CDNs** meant that:

- every bad **peering link**,
- every congested **transit point**,
- every provider's own **outages**,

became **Netflix's problem** too.

The response was **Open Connect**: a purpose-built content delivery network, with **hardware Netflix designs itself**, which Netflix **gives away to internet service providers (ISPs) for free**.

## Appliances, not just software

An **Open Connect Appliance (OCA)** is a server Netflix builds, loaded with:

- a stripped-down **FreeBSD** stack,
- **nginx**,
- enough SSD or spinning disk to hold a meaningful slice of the **catalogue**.

ISPs host these boxes **in their own facilities**, or at **internet exchange points**, at **no cost** to the ISP.

**The trade benefits both sides.** In exchange, the ISP handles Netflix traffic **locally**, instead of hauling it across its **expensive upstream transit links**.

- **The ISP's** network looks less congested, and its customers get better streaming quality.
- **Netflix** gets a delivery path it **controls end to end**, instead of depending entirely on someone else's CDN economics.

**A deliberate contrast.** It's a deliberate contrast with how most large content companies operate.

Instead of negotiating capacity with a handful of commercial CDN vendors, Netflix:

- **designs its own** edge hardware,
- **controls** the software stack on it,
- makes deployment decisions (how much storage, how much network capacity, where geographically) from **its own traffic data**, not a vendor's business model.

## Filling caches before anyone presses play

The clever part isn't the box. It's the **scheduling**.

Netflix **can't cache the entire catalogue** on every appliance everywhere. So it:

1. **predicts** what each region will want to watch,
2. **pre-positions** ("fills") that content onto nearby appliances **overnight**, when the ISP's network is otherwise idle.

By the time viewers start pressing play the next evening, the popular titles for that region are **already on a box a few network hops away**. And the fill traffic **never competes** with peak-hour streaming, because it's scheduled around it.

**Prediction is its own discipline.** That prediction problem is its own engineering discipline. Popularity varies by:

- **region**,
- **day of week**,
- **new-release timing**.

Getting it wrong means either **wasted** appliance storage, or **cache misses** that fall back to a more distant, slower source.

Netflix **continuously tunes** these placement algorithms, instead of treating cache fill as a one-time capacity-planning exercise.

## Peering as an engineering surface, not just a business relationship

Open Connect also pushed Netflix deep into **internet peering**: connecting **directly** with ISPs and exchange points, instead of routing everything through **paid transit** providers.

Netflix engineers work with network operators on:

- **where** to place appliances,
- **how much** local capacity to provision,
- **how traffic should route** during partial outages.

That turned what's traditionally a **contracts-and-business-development** problem into something Netflix engineers **instrument, measure and iterate on**, like any other system.

Netflix even published **public dashboards** showing ISP-level streaming quality, putting real performance data in front of both Netflix and the provider.

**The payoff:**

- **fewer rebuffers**,
- **faster start times**,
- a delivery architecture that **degrades more gracefully** than one dependent on a few third-party CDN relationships.

It also gave Netflix leverage and resilience commercial CDN contracts couldn't. Appliances embedded in **thousands of networks** worldwide meant **no single vendor outage** could take Open Connect down.

## What a mid-size team can borrow, without building a CDN

Open Connect exists because **video bits are enormous**, and **last-mile transit is expensive**.

You won't embed appliances in ISPs. But you can borrow the **traffic-engineering mindset**:

- push popular, cacheable bytes **as close to the viewer** as economics allow,
- treat the **origin as a scarce resource**.

For a mid-size streaming or download product, that means:

- a **commercial CDN**,
- **long cache TTLs** on **immutable** encodes,
- **origin shields**, so a storm of misses can't melt your encoders.

## How delivery goes wrong

**Cache-busting on every deploy.** Versioned assets with **cache-busting query strings** on every deploy. Your CDN becomes a very expensive **reverse proxy**.

**Uncacheable manifests.** Personalized **manifests** that can't be cached, while the **segments** could be. Put identity in the **playlist logic**, not in every byte.

**Launch-day fill traffic.** **Fill traffic** when a new episode drops worldwide. **Pre-positioning** popular titles, or at least **pre-warming** regional caches, is the Open Connect idea at human scale.

**Aggressive token expiry.** **Tokenized URLs** that expire too aggressively (and TLS issues) cause playback errors that **look like app bugs**.

**Watching only the vendor's graphs.** Log **cache-hit ratio** and **origin bandwidth** as **product** metrics, not just CDN vendor graphs.

**A single-region origin.** If your origin is in **one region**, a distant ISP's outage is **your** outage.

**Multi-CDN failover** is worth more than a custom point of presence, until you have Open Connect's volume and peering team.

## What to take away

- If a dependency sits on your critical path, and its economics don't match your traffic pattern, consider owning that layer instead of renting it.
- Move heavy, predictable transfers to off-peak windows, instead of competing with live traffic for the same capacity.
- Treat placement and prediction as measurable engineering problems, not one-time capacity decisions. Revisit them as usage shifts.
- Publish, or at least track, quality metrics per delivery path. Visibility into where content is slow is what makes optimization possible.
- Diversify delivery paths, so no single external vendor's outage becomes your outage.
