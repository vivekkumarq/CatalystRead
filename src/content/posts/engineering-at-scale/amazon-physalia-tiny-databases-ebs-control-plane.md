---
title: "Physalia: Why EBS Runs Millions of Tiny Databases Instead of One Big One"
slug: "amazon-physalia-tiny-databases-ebs-control-plane"
description: "How AWS's EBS team solved a control-plane consistency problem by giving every volume its own small, independently placed replicated database."
publishedAt: "2025-11-14"
updatedAt: "2026-09-16"
category: "Amazon"
tags:
  - Engineering at Scale
  - Amazon
  - Distributed Systems
  - Storage
sources:
  - title: "Millions of Tiny Databases"
    author: "Marc Brooker, Tao Chen and Fan Ping"
    publisher: "NSDI 2020"
---

**Amazon Elastic Block Store (EBS)** has to track, for every single volume, which server it's attached to and how its data is configured. That information must stay correct while servers fail, volumes move, and the fleet keeps growing.

The obvious approach is one shared database or coordination service holding the configuration for every volume.

The problem: a single shared system, however well built, becomes both:

- **a scaling bottleneck**, as EBS grows,
- **a shared failure domain**. A bug, overload or outage in that one system can affect lookups for volumes that have nothing to do with each other.

EBS needed **strong consistency for each volume**. It explicitly did *not* need, or want, one system tying every volume's fate to every other volume's.

## One database per volume, not one for all

**Physalia**, described in a 2020 NSDI paper by the EBS team, flips the usual instinct.

Instead of scaling up one big consistent data store, Physalia creates an enormous number of **tiny, independent replicated databases**: **one per EBS volume**. Each runs its own Paxos-based consensus protocol among a small set of nodes.

Each tiny database only ever has to agree on the configuration of one volume. So:

- the consensus group is small,
- the state is small,
- a problem in one volume's database has almost no way to affect any other volume's.

They don't share infrastructure, state or coordination, beyond the placement service that creates them.

This deliberately rejects the "build one bigger, more heavily engineered system" instinct. A giant, exquisitely tuned distributed database is still one system, and one system is still one blast radius.

Physalia gets its resilience not from making each database more robust, but from making the failure of any one of them **matter as little as possible** to everyone else.

## Placement that understands the network

Running many small Paxos groups is a natural enough idea. The genuinely new part of Physalia is **how it decides where to put each volume's replicas**.

Placement deliberately takes into account the AWS network topology, and **correlated failure domains**:

- The replicas behind any one volume are spread across infrastructure that's unlikely to fail together.
- No single piece of shared infrastructure ends up hosting a disproportionate number of **leader** replicas, whose simultaneous loss would have an outsized impact.

That placement logic turns "millions of tiny databases" from a chaotic sprawl into a system whose overall failure behaviour is **predictable and bounded**.

## Consensus sized to the problem

The broader lesson: consensus and strong consistency don't have to cover a whole system just because the system is large.

EBS's real consistency requirement exists at the level of **a single volume**. Two different volumes never need to agree on anything with each other.

So Physalia matches its unit of consensus exactly to that requirement, rather than defaulting to one control plane sized for the whole fleet, just because that's the more conventional design.

## What broke as they scaled

**The old instinct breaks under correlated load.** A shared control-plane database looks cheaper, until an outage, or a hot partition on "volumes in this availability zone", serializes the whole fleet.

Attaching and detaching EBS volumes is consistency-sensitive. Two instances must never believe they own the same volume. That invariant is **per volume**, which is why Physalia's "Millions of Tiny Databases" design matches consensus to the object.

The classic failure of the old approach is a storm of attaches after a zone recovers, all slamming one coordinator.

**Tiny databases create a different problem.** You now run a placement and lifecycle service for millions of Paxos groups.

- Leaders must be spread out, so losing one rack doesn't stall a huge share of volumes whose control records happened to live together. That's why the paper stresses topology-aware placement.
- You need a way to create, migrate and destroy these mini-databases without a thundering herd on the placement service. Otherwise you've just reintroduced a single choke point one layer up.

**Debugging gets stranger.** There's no single admin console for "the" metadata. Observability has to be indexed by volume ID, with sampling, because you can't scrape millions of consensus groups at Prometheus cardinality.

That operational shape is the price of shrinking the blast radius.

## The same idea for a smaller team

- Don't run Paxos per row on day one.
- *Do* shard control data so unrelated tenants or objects don't share a lock, a queue or a failover domain.
- Hashing `resource_id` onto a handful of metadata databases, plus a rule that attach leases live with the resource, captures Physalia's intent.
- Keep a really simple router.
- Invest in placement only once you've actually seen correlated failures.

If your whole control plane fits in one Postgres primary, and its blast radius is acceptable, stay there. And write down the day you'll split it.

## What to take away

- Match your unit of consistency to the real scope of the problem. If two pieces of data never need to agree, don't force them through the same coordination system.
- Many small, independent, isolated components can be more resilient overall than one bigger, more heavily engineered shared system.
- When placing replicas for isolation, reason explicitly about correlated failures and network topology, not just how many copies you have.
- Be willing to resist scaling up a single system. Sometimes the right move is scaling out the *number* of independent systems.
