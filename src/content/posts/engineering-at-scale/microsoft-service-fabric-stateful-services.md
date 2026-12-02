---
title: "Stateful Services on Service Fabric: Keeping Data Next to the Compute"
slug: "microsoft-service-fabric-stateful-services"
description: "How Microsoft Service Fabric's reliable collections and replica lifecycle let services own partitioned state instead of pushing every byte to an external database."
publishedAt: "2026-09-23"
updatedAt: "2026-09-23"
category: "Microsoft"
tags:
  - Engineering at Scale
  - Microsoft
  - Distributed Systems
  - Microservices
sources:
  - title: "Azure Service Fabric documentation"
    publisher: "Microsoft Learn"
    url: "https://learn.microsoft.com/en-us/azure/service-fabric/"
  - title: "Service Fabric: A Distributed Platform for Building Microservices in the Cloud"
    publisher: "Microsoft Azure Blog"
    url: "https://azure.microsoft.com/en-us/blog/service-fabric-and-the-microservices-approach/"
---

Most microservice diagrams put **stateless compute** in front of a **database**, and call the database the source of truth.

That split is easy to reason about, until:

- the database becomes the **bottleneck**,
- the **network hop** sits on every request,
- **failover** is something the data tier does, while the app tier just retries.

**Microsoft Service Fabric** is the cluster operating system that has hosted Azure SQL Database, Cosmos DB components, Event Hubs, and many other first-party services.

For a class of workloads, it took the **opposite default**:

- Let a **stateful service** own **partitioned, replicated** collections, in memory and backed by disk.
- Let the runtime **move the primary replica** when a node dies.

The unit of scale is a **partition of the service**, not a connection pool to a remote store.

## Reliable collections aren't "Redis on the box"

Service Fabric stateful services expose **reliable dictionaries and queues** that look like local data structures.

**Writes go through replication:**

1. A **primary** applies the operation.
2. **Secondaries** confirm it.
3. Then the write is **acknowledged**.

**Reads** can be limited to the primary, for strong consistency, or served from secondaries, when the service allows it.

The programming model is closer to **a partitioned, replicated log plus a state machine** than to an embedded cache.

- **If you treat the dictionary as a cache that can be dropped**, it will be.
- **If you treat it as the system of record**, you must size partitions, back up, and test failovers **the way you would for a database**. Because that's what you've built.

**Partitioning is by key.**

A poor key (one tenant, one date, one hot player) puts **all the traffic on one primary**.

Fabric won't magically **split a partition under load**, the way some cloud databases split ranges.

In many classic deployments, you choose the **partition count when you create the service**. That makes early capacity planning a **product decision**, not a later optimization.

**Secondary replicas** exist for availability. They also exist so a failover can be a quick **promotion**, not a cold rebuild from storage outside the cluster.

## Lifecycle, upgrades, and how it bites

Fabric's cluster manager places replicas with **constraints**:

- **fault domains**,
- **upgrade domains**,

so a rack failure, or a rolling upgrade, doesn't kill every copy of a partition at once.

**Rolling upgrades of stateful services are the sharp edge.** During an upgrade:

- **primaries move**,
- **replication pauses** or slows,
- **in-flight transactions** must drain.

Teams that deploy as if the service were **stateless** (instant replacement, no awareness of replica quorums) cause availability blips that look like "the cluster is flaky" on dashboards.

**Unbounded growth of reliable collections.**

In-memory state that **never expires** becomes a **swap storm**, then a **failover storm**, because a replica can no longer rebuild in time.

**Compaction**, **truncating queues**, and explicit **archiving to blob storage** are part of the design, not extras.

**Backup and restore are non-optional too.** Replica sets protect against **node loss**. They don't protect against a bad deploy that writes garbage into **every** primary.

**Why Azure used this model: locality.** If the state machine for a shard of Event Hubs, or a slice of a control plane, lives **on the same nodes that serve it**, you avoid a second clustered database on the hot path.

The cost is **operational complexity** that a managed SQL or Cosmos account would have hidden.

Mid-size teams should borrow the **idea** (partition by key, replicate a log, fail over the primary) **only** when an external database genuinely can't meet the latency. And then be honest that they now **own a database**.

## What to take away

- Put a replicated state machine next to the service that changes it, when cross-network database hops dominate your 99th-percentile latency.
- Choose partition keys that spread load, and treat the partition count as a capacity contract you'll live with.
- Run upgrades and node drains as first-class tests. Primaries must move without dropping quorum.
- Cap the size of in-cluster state, and archive. Replica rebuild time is your real recovery time.
- Don't confuse replica redundancy with backup. A quorum will happily replicate a corrupt write.
