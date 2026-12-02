---
title: "One IP Address, Hundreds of Cities: How Anycast Runs Cloudflare's Network"
slug: "cloudflare-anycast-one-ip-hundreds-of-cities"
description: "How Cloudflare uses anycast routing so a single IP address is announced from hundreds of data centers, with BGP steering each visitor to the nearest one."
publishedAt: "2025-08-09"
updatedAt: "2026-09-16"
category: "Cloudflare"
tags:
  - Engineering at Scale
  - Cloudflare
  - Networking
  - BGP
  - Anycast
sources:
  - title: "A Brief Primer on Anycast"
    publisher: "Cloudflare Blog"
    url: "https://blog.cloudflare.com"
  - title: "How We Scaled Nginx and Saved the World 54 Years Every Day"
    publisher: "Cloudflare Blog"
    url: "https://blog.cloudflare.com"
---

Most services on the internet use **unicast** addressing. One IP address maps to one physical machine, or at most one data centre, and traffic gets there by whatever path routing decides is best.

That model breaks down for a network like Cloudflare's. It needs to:

- terminate connections in **hundreds of cities at once**, close to whoever is requesting a page,
- give customers a **simple, stable set of IP addresses** to point their DNS at.

The company's answer, used since its earliest days, is **anycast**: the **same IP address** is announced simultaneously from **every one** of Cloudflare's data centres around the world.

## How the same address ends up everywhere

Anycast relies on **BGP**, the routing protocol that glues together the internet's independently run networks.

1. Cloudflare announces an IP prefix from routers in every data centre it runs.
2. Each announcement spreads outward through other operators' networks.
3. A router in, say, Mumbai ends up with several paths to that IP: one via a Mumbai data centre, another via Singapore, another via Frankfurt.
4. Ordinary BGP path selection, which prefers shorter and cheaper paths, tends to steer traffic to whichever announcement is **topologically closest**.

No DNS geolocation trickery is needed. The same IP address genuinely exists in many places, and the network itself works out which copy each packet should go to.

In practice, a visitor in São Paulo and a visitor in Warsaw can connect to exactly the same IP address, and land on two completely different servers, each the nearest to them, without either side's software knowing it happened.

## What anycast buys beyond latency

The **latency** win (users land on a nearby data centre) is the most visible benefit.

For Cloudflare, though, anycast's more important property is **DDoS resilience**.

Because the same address is served from hundreds of locations, an attack flood aimed at it doesn't converge on one machine or one data centre. BGP naturally **spreads the attack** across every location announcing the prefix, roughly in proportion to how much of the internet each location is closest to.

A volumetric attack that would overwhelm any single data centre gets diluted across Cloudflare's entire global capacity. That's a **structural** defence, in place before any purpose-built DDoS system even has to act.

Anycast also makes **failover** simple. If a data centre goes offline for maintenance or an outage, its BGP announcements are withdrawn. Traffic that would have gone there simply reroutes to the next-nearest location, through the same mechanism, with no change needed on the customer's or client's side.

## The engineering cost of anycast

None of this is free.

Running anycast well means **every data centre must be able to handle any connection, for any customer**. A router's path choice, not Cloudflare's application layer, decides where a packet lands. And that choice isn't "sticky" the way a load balancer's session affinity is.

That's part of why config propagation (the problem Quicksilver solves) and globally consistent edge software matter so much. Anycast only works cleanly if every location is genuinely a peer of every other, running the same configuration and code.

## What broke as they scaled

**Anycast isn't session-sticky.** A TCP handshake that lands in Frankfurt can, after a BGP shift, see its next packets head to another city. Unless you terminate state at the first hop, or use protocols that tolerate the move. HTTP/3 and connection migration make this more interesting, not less.

So Cloudflare has to make every point of presence a **full peer**: the same software, the same config (Quicksilver), and enough capacity that "the nearest city" is never a tiny leftover site that melts when a trans-Atlantic path flaps.

**BGP itself is the control plane.** A route leak, a more-specific prefix announced by a third party, or a data centre that keeps announcing while it's sick, will suck traffic into a black hole. Withdrawal has to be fast, and tied to health checks.

**You absorb every attack.** Anycast spreads DDoS traffic, which also means Cloudflare absorbs a share of *every* volumetric attack aimed at any customer's IP. Capacity planning is global, not per address.

**Geography isn't topology.** Uneven internet topology produces "wrong" cities. A user in one country gets routed to another because of peering agreements, not distance. Latency targets need measurement from real client vantage points, not map distance.

## The same idea for a smaller team

You probably shouldn't run global anycast. Use a CDN, or geographic steering in DNS.

If you have two regions, announce them independently, and fail over with health-checked DNS or a load balancer.

The idea worth borrowing:

- identical serving stacks everywhere,
- failover at the routing layer that doesn't require clients to change IP addresses,
- every backend behind an address kept equivalent,
- withdrawal actually tested.

## What to take away

- Anycast's core idea (let routing itself send traffic to the nearest healthy copy) is a network-layer alternative to geographic routing in the application, and it fails over for free when a location goes dark.
- Spreading the same identity across many locations turns a concentrated attack surface into a diffuse one. That applies to more than IP addresses.
- The technique that solves latency and the one that solves resilience are sometimes the same. Don't judge infrastructure choices on a single axis.
- Global uniformity (every location running identical configuration) is a prerequisite for techniques like anycast to work safely, not an optional nicety.
