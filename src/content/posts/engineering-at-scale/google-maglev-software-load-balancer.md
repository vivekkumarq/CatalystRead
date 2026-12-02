---
title: "Maglev: Google's Load Balancer That Replaced Hardware With Software"
slug: "google-maglev-software-load-balancer"
description: "How Google's Maglev system moved network load balancing off specialized hardware and onto commodity servers without sacrificing speed or reliability."
publishedAt: "2026-01-06"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - Networking
  - Distributed Systems
sources:
  - title: "Maglev: A Fast and Reliable Software Network Load Balancer"
    author: "Daniel E. Eisenbud et al."
    publisher: "NSDI 2016"
    url: "https://research.google"
---

Before **Maglev**, load balancing traffic into Google's services relied on **specialized hardware load balancers**.

Those appliances were purpose-built for the job, but:

- **expensive**,
- **limited** in maximum throughput,
- **awkward to scale** the elastic way Google scaled everything else.

Adding capacity meant buying more physical boxes. That doesn't fit a company running on commodity servers and software-defined everything else.

Google needed a load balancer that could:

- run on the **same commodity hardware** as the rest of the fleet,
- **scale horizontally** by adding machines,
- handle Google-scale traffic **without becoming the bottleneck** in front of every service.

The result, described in the 2016 NSDI paper *Maglev: A Fast and Reliable Software Network Load Balancer*, was a **software** load balancer that could match or beat purpose-built hardware.

## Consistent hashing that survives changes

Maglev's central contribution is a specific **consistent-hashing** scheme, built for a problem ordinary consistent hashing handles poorly.

When the set of backend servers changes (one is added, one is removed, one fails), you want:

- connections **redistributed minimally**,
- and, critically, **every Maglev instance** in the fleet to independently compute the **same mapping** from packet to backend, without coordinating with the others on every change.

Maglev builds a **lookup table** for each backend pool:

- Each backend gets a roughly **equal share** of the table's slots.
- The assignment is computed to be both **balanced** and **stable**.
- Small changes to the backend set move only the **minimum** necessary connections, instead of reshuffling everything.

This matters enormously for **connection-oriented** traffic.

If a load balancer randomly reassigns a client to a different backend every time the backend set changes slightly, you get needless connection resets, and broken persistent connections. Maglev's table keeps that disruption close to the theoretical minimum.

## Direct Server Return and packet throughput

To handle Google's traffic without the load balancer becoming a throughput bottleneck, Maglev uses **Direct Server Return (DSR)**:

- **Inbound** packets go through Maglev, which routes them to the chosen backend.
- The backend sends its **response directly back to the client**, not back through Maglev.

Responses are often **much larger** than requests (a big page, or a video, in response to a small HTTP request). So DSR removes the biggest share of traffic from ever passing back through Maglev.

That lets a fleet of commodity Maglev machines handle traffic that would otherwise need far more hardware load-balancing capacity.

**Maglev runs active-active.** Instances run **active-active**, across many machines:

- Each instance can handle the full range of traffic independently.
- The system scales by **adding more commodity machines**, not buying bigger appliances.
- An individual instance failing needs no special failover mechanism, because **any healthy instance can serve any connection**.

## What broke as they scaled

**Hardware didn't grow with the fleet.** Hardware load balancers don't grow with a fleet of commodity servers, and they create a vendor-shaped bottleneck.

Maglev (NSDI 2016, Eisenbud et al.) is a software **layer 4** load balancer on Linux servers. It uses consistent hashing, so backend pool changes don't reshuffle every flow, and DSR keeps return traffic off the Maglev machine.

**What breaks software load balancers:**

- **connection-tracking** state,
- **polarization** in the hash,
- **draining** backends badly.

If the hash isn't stable, TCP connections **reset** whenever a balancer or backend dies.

Maglev's paper is explicit about the hash, and about fast packet processing. At data-centre scale, you also need **ECMP** (equal-cost multi-path routing) into a cluster of Maglevs, so the balancers themselves aren't single boxes.

**Keep it to layer 4.** The mechanics are VIP ownership, health checking, and "which flow does this packet's 5-tuple belong to?" Fancy layer-7 features belong elsewhere, often on the backends, or in a proxy tier.

## The same idea for a smaller team

- Use a **cloud load balancer**, or HAProxy or Envoy.
- Turn on **consistent hashing** if you have sticky caches.
- Don't buy a hardware load-balancing appliance for a startup.

If you run your own, Maglev's lessons are:

1. Hash flows **stably**.
2. Keep the balancer **out of the return path** if you can.
3. **Health-check** backends.
4. **Drain** before you kill.

## What to take away

- Software load balancers on commodity hardware can match specialized appliances, if you're deliberate about the hashing and packet-handling design. You don't automatically need purpose-built hardware for line-rate performance.
- When your backend set changes, measure and minimize connection churn, not just correctness. A hashing scheme that reshuffles everything on small changes causes needless reliability problems.
- Direct Server Return (or a similar asymmetric routing pattern) can take your load balancer out of the data path for the direction that dominates bandwidth.
- Active-active designs, where every instance can serve any request, avoid the failover complexity and latency spikes of active-passive setups.
- Consistent hashing is worth knowing well beyond load balancing. Anywhere you map keys onto a changing set of servers, minimal-disruption hashing pays off.
