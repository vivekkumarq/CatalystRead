---
title: "Consul: Cataloguing Services With Gossip at the Edge and Raft at the Core"
slug: "hashicorp-consul-service-discovery-and-raft"
description: "How HashiCorp Consul combined Serf gossip for membership with a Raft-backed catalog so services could find healthy peers without a shared hosts file."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "HashiCorp"
tags:
  - Engineering at Scale
  - HashiCorp
  - Service Discovery
  - Distributed Systems
sources:
  - title: "Consul Architecture"
    publisher: "HashiCorp"
    url: "https://developer.hashicorp.com/consul/docs/architecture"
  - title: "Raft Consensus in Consul"
    publisher: "HashiCorp"
    url: "https://developer.hashicorp.com/consul/docs/architecture/consensus"
---

Before Consul, a surprising number of production fleets still answered "where is checkout?" with:

- a **config file**,
- a **load-balancer VIP**,
- or **DNS** that someone remembered to update after a deploy.

That works, until:

- instances appear and disappear **faster than the file can be edited**,
- **health checks** live in a different system from the address book,
- a **stale IP** quietly absorbs traffic after a host dies.

HashiCorp's answer wasn't a smarter spreadsheet. It was a **cluster** that treats service identity, health and location as first-class, **replicated** state.

## Two protocols for two jobs

Consul splits what looks like one problem into two.

**1. Membership and failure detection use gossip.** Agents talk to each other over a **gossip layer** (derived from Serf). Nodes learn about other nodes **quickly**, without every heartbeat passing through a central bottleneck.

**2. The service catalogue uses Raft.** The catalogue records which services exist, which instances are passing their checks, and their tags and metadata. That's a different contract. Clients need a **consistent** answer, not a rumour.

So Consul **servers** form a **Raft** group in each data centre, and commit catalogue updates through a **leader**.

That split is the design, not an accident:

- **Gossip** is good at noticing that a host has vanished.
- **Raft** is good at *deciding* that an instance is registered, deregistered or critical, and making that decision survive a server restart.

Mix them the wrong way and things break:

- An **all-gossip catalogue** would make "who is healthy?" depend on who you asked.
- An **all-Raft membership mesh** would make join-and-leave chatter expensive.

## Health is part of discovery

A catalogue that lists addresses **without health** is how you route traffic to corpses.

- Consul agents run **checks locally** (process, HTTP, TCP, TTL), and report status into the catalogue.
- Queries can ask for **passing instances only**.
- **DNS** and **HTTP** interfaces sit on top of the same data. So an app that only knows how to resolve a name still gets a **filtered** set.

Intentions, and later the service-mesh features, built on this same identity. But the original insight is smaller: **discovery that ignores liveness is a distributed hosts file with extra steps**.

**WAN gossip** and **prepared queries** exist because data centres aren't one flat LAN.

Consul treats **each data centre as one Raft domain**, with coarser federation between them. It doesn't use one global consensus group that has to wait on every ocean.

## How "Consul as magic DNS" goes wrong

Teams install Consul, point every microservice at `service.consul`, and **skip the operator's half** of the design.

**A fragile Raft cluster.**

- three servers sharing **one rack**, or
- five servers that **also run the application workload**, so a noisy neighbour stalls the leader.

Catalogue writes stop. DNS keeps answering from a **stale cache**. On-call concludes "DNS is fine", while registrations are frozen.

**Forgotten TTL heartbeats.** TTL checks that the application forgets to heartbeat when its thread pool saturates. The instance is alive enough to fail a deploy, and dead according to the catalogue. Critical services then **flap**, and watchers thrash the load balancers.

Some habits that help:

- **Dedicated servers.**
- **Snapshot and restore** the Raft data directory on purpose.
- Treat **anti-entropy** as a feature you can break, with clock skew and split brains you created in "dev".
- **Tune gossip intervals.**
  - Too aggressive on lossy networks: false deaths.
  - Too slow: traffic stays on a dead box.
  - Measure both.
- **Keep the KV store out of the hot path.** Don't put it in the request path of every checkout just because it was convenient. The catalogue is for **location and health**, not your shopping cart.

## What to take away

- Separate failure detection (cheap, eventually consistent membership) from the source of truth clients query for "who may receive traffic".
- Put health in the same system as discovery, so stale addresses can't stay first-class citizens.
- Run consensus servers as a small, boring, dedicated set. Don't put Raft next to the hottest app process.
- Expose the catalogue through interfaces teams already use (DNS, HTTP), instead of requiring a new client library on day one.
