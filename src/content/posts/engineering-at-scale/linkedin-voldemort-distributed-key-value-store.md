---
title: "Voldemort: LinkedIn's Dynamo-Inspired Key-Value Store"
slug: "linkedin-voldemort-distributed-key-value-store"
description: "How LinkedIn adapted Amazon's Dynamo paper into Voldemort, a highly available key-value store built for read-heavy, low-latency online serving."
publishedAt: "2025-05-15"
updatedAt: "2026-09-16"
category: "LinkedIn"
tags:
  - Engineering at Scale
  - LinkedIn
  - Distributed Systems
  - Key-Value Stores
sources:
  - title: "Dynamo: Amazon's Highly Available Key-value Store"
    author: "Giuseppe DeCandia et al."
    publisher: "SOSP 2007"
    url: "https://www.allthingsdistributed.com"
  - title: "Project Voldemort"
    publisher: "LinkedIn"
    url: "https://www.project-voldemort.com"
---

By the mid-2000s, LinkedIn had plenty of data that didn't need a full relational database to serve:

- cached recommendations,
- session data,
- precomputed lookups that just needed a key and a fast answer.

Running that against a relational system meant:

- paying for **transactional guarantees** and **query flexibility** nobody used,
- while still **not** getting the horizontal scalability or failover behaviour the site needed.

In 2007, Amazon published its **Dynamo** paper: a highly available key-value store built on **consistent hashing** and **tunable consistency**. It gave LinkedIn's infrastructure team a blueprint worth adapting, instead of inventing from scratch.

The result was **Voldemort**: an open-source, Dynamo-inspired, **distributed key-value store**, built for exactly this kind of read-heavy, low-latency online serving.

## Consistent hashing and pluggable storage

**Consistent hashing.** Voldemort spread its keyspace across a cluster using **consistent hashing**, the technique Dynamo popularized.

Adding or removing nodes only reshuffles a **fraction** of the data, not everything.

**Tunable quorums per store.**

- Each key is replicated to a configurable number of nodes.
- Clients can tune the **read and write quorum** for each store: how many replicas must acknowledge a write, and how many must agree on a read.

So different use cases, on the same cluster, can make different trade-offs between consistency, latency and availability.

**Pluggable storage.** A choice that set Voldemort apart from many contemporaries was treating **storage as pluggable**, not baked in.

The persistence layer could be backed by different engines, depending on the workload:

- embedded engines like **BDB (Berkeley DB)**, for read-write workloads,
- a **read-optimized format**, for data pushed in bulk from Hadoop.

The distribution, replication and routing logic stayed **the same**, whichever engine sat underneath a given store.

## Read-only stores fed by Hadoop

One of Voldemort's most distinctive uses at LinkedIn was as a **read-only serving layer** for data computed offline.

1. A **Hadoop** job computes a dataset (recommendations, a derived index, a batch-computed feature).
2. It builds an **immutable, indexed data file** for each partition.
3. The files are **pushed** out to Voldemort nodes.
4. They're **swapped in atomically**.

These stores **never accepted online writes**. So they sidestepped a lot of hard problems a fully read-write Dynamo-style store has to solve: conflict resolution, vector clocks, read repair.

They still gave Hadoop-computed data a **low-latency path** into production traffic.

```
Hadoop job --> build partitioned, indexed data files --> push to Voldemort nodes --> atomic swap
```

**For read-write use cases**, Voldemort did implement Dynamo-style mechanisms like **vector clocks**. They track causal history across replicas, and detect conflicting concurrent writes, so the **application** can decide how to reconcile them, instead of the store silently picking a winner.

## How Dynamo-style stores go wrong

Voldemort followed Dynamo's **availability-first** playbook:

- sloppy quorums,
- hinted handoff,
- eventual consistency.

That's the right call for **read-heavy serving of derived keys**. It's a painful call for shopping carts or billing flags, without a reconciliation story.

Mid-size teams still make the mistake of taking an **AP** key-value store and putting a **compare-and-swap** workflow on top, which the store **can't actually honour** under a network partition.

**Lagging repair.** When hinted handoff and anti-entropy lag, clients see **flip-flopping values**, as they hit different replicas.

LinkedIn-style serving often softened this by:

- making values **immutable versions**,
- or treating the store as a **cache** of something rebuilt from Hadoop.

Borrow that. **If you can't rebuild it, you can't afford silent divergence.**

**Expansion with stale routing tables.** Cluster expansion rehashes keys while clients **cache routing tables**. A rolling update then splits traffic between old and new owners, and **doubles** write ambiguity.

Client routing must be **versioned** together with the cluster metadata.

**Hot keys.** A viral member ID maps to **one partition**, however many nodes you add. Unless you add **salting**, which then breaks simple gets with extra round trips.

**Start with a managed store** that has already solved membership. Only build something like Voldemort if your access pattern is truly get/put, with values you can briefly lose and regenerate.

## What to take away

- Consistent hashing keeps cluster resizing cheap. Plan for it from day one, instead of retrofitting it once a store is already large.
- Pluggable storage engines behind a common distribution layer let one system serve very different workloads (write-heavy online, bulk-loaded read-only), without forking the codebase.
- A dedicated read-only path for offline-computed data is much simpler to build and run than making a general read-write store cope gracefully with bulk loads.
- Tunable read and write quorums per store let you make the consistency-versus-latency trade-off per use case, instead of picking one setting for the whole cluster.
