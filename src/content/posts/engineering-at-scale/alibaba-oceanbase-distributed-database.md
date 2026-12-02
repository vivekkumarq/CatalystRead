---
title: "OceanBase: Alibaba's Distributed Database Built for a Night That Looks Like a DDoS"
slug: "alibaba-oceanbase-distributed-database"
description: "How Alibaba and Ant Group built OceanBase as a Paxos-replicated, shared-nothing SQL system that had to survive Singles' Day traffic without a single primary as the bottleneck."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Alibaba"
tags:
  - Engineering at Scale
  - Alibaba
  - Databases
  - Distributed Systems
sources:
  - title: "OceanBase"
    publisher: "OceanBase"
    url: "https://www.oceanbase.com"
  - title: "Alibaba Cloud OceanBase"
    publisher: "Alibaba Cloud"
    url: "https://www.alibabacloud.com/product/oceanbase"
---

**Singles' Day** (Double 11) is a *planned* traffic spike that would be an incident anywhere else.

Alibaba's payment and commerce systems couldn't keep scaling by buying an ever-bigger Oracle machine.

**OceanBase** started inside Alibaba and Ant as a **distributed relational database**:

- **shared-nothing** nodes,
- data split into partitions (tablets),
- **consensus** (from the Paxos family) to elect a leader for each partition, so a node dying doesn't mean a human manually failing over a single primary.

The goal was SQL that operations teams already knew, with a scale-out story they didn't have.

## Partitions, leaders, and SQL

According to OceanBase's technical materials, each partition has **several replicas**, and consensus makes a commit durable once a **quorum** (a majority) has it.

- **Leaders** serve writes.
- **Followers** can serve some reads, depending on settings.

That's the same shape as CockroachDB or Spanner, implemented in a stack that had to migrate from commercial databases full of stored procedures, strict constraints and Oracle-style operating habits.

**Compatibility wasn't a side quest.** It was how you move a bank-like workload.

OceanBase's storage engine is **LSM-style**, with compaction, because write-heavy shopping nights would punish a design based only on B-trees.

Compaction during the peak is an operational choice: pay the cost of extra writes now, or of slower queries later.

## Multiple regions, and the shopping night

Spreading data across regions for disaster recovery is a different problem from packing one region for 11/11.

OceanBase deployments use primary and secondary clusters, with synchronization you can tune. The product decision is the **RPO** (recovery point objective): how much money-related data you can afford to lose if a whole region burns down.

Payments want a tiny RPO. That costs round trips.

**Online schema changes** and **rebalancing partitions** matter too. The day after Singles' Day, you still need to alter a table. A distributed SQL database that needs a maintenance window for every schema change won't ship commerce features.

## How NewSQL goes wrong on shopping peaks

**The hot partition.** A flash-sale product, or a popular shop, whose key hashes to one tablet. 10% of the fleet sits idle while one leader is on fire.

The fix: design keys with a random suffix, or a known hotspot splitter, and keep metrics **per partition**, not just per cluster.

**Stale reads during checkout.** Followers serving reads from a stale replica. A user sees stock, but the leader disagrees. Use strong reads for anything that changes inventory.

**Compaction debt after the peak.** The cluster "survived", then fell over on Sunday morning. Schedule and throttle compaction.

**Dual writes with no cutover test.** Migrating from Oracle with a dual-write period, but never testing the switch, means running two sources of truth. Practise the cutover.

**Noisy neighbours.** Paxos groups sharing a disk with another tenant's logging will have jittery elections. Isolate them.

If you're not Alibaba, you can still borrow **partition-level consensus** and **per-partition alerting**. Don't borrow a Singles' Day capacity plan as a weekend project.

Load-test with **skewed** keys. Uniformly random keys are a lie.

Cross-region leases during a payment also need a timeout the cashier can understand. A hung Paxos group that never shows up as "pending" produces duplicate clicks and duplicate charges.

## What to take away

- Shard with consensus per partition, so failover never depends on a single primary.
- Watch for hot tablets as a first-class service metric. Global query rates will hide them.
- Use strong reads for stock and money. Eventually consistent followers are for less critical pages.
- Plan compaction and schema changes around peaks. Surviving the spike isn't the end of the incident.
