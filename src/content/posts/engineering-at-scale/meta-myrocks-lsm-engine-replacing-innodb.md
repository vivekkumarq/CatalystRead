---
title: "MyRocks: How Facebook Cut MySQL Storage Nearly in Half"
slug: "meta-myrocks-lsm-engine-replacing-innodb"
description: "Why Facebook replaced InnoDB with MyRocks, an LSM-tree storage engine built on RocksDB, to shrink storage footprint across its huge MySQL fleet."
publishedAt: "2026-06-04"
updatedAt: "2026-09-16"
category: "Meta"
tags:
  - Engineering at Scale
  - Meta
  - Databases
  - Storage
sources:
  - title: "MyRocks: A space- and write-optimized MySQL database"
    publisher: "Facebook Engineering"
    url: "https://engineering.fb.com"
---

Facebook has long run one of the **largest MySQL deployments** in the world. At that scale, storage efficiency isn't a nice-to-have.

Every percentage point of storage overhead **multiplies across an enormous fleet**, into real hardware cost and real operational burden.

**InnoDB**, MySQL's default storage engine, uses a **B-tree**. That's well suited to general read-write workloads. But it carries overheads that become expensive precisely at Facebook's scale:

- **page fragmentation**,
- **space used by indexes**,
- **write amplification** from updating data in place.

And Facebook's workloads in question (like storing social-graph data, through TAO's persistence layer) were **heavily write-oriented**, and enormous in total size.

## Why B-trees weren't the best fit

InnoDB's B-tree **updates data in place**. That's intuitive, and works well for general OLTP workloads. But it has a structural cost:

- **Pages don't stay perfectly full** as data changes, so fragmentation wastes disk space.
- **Every write can trigger** cascading page splits and rewrites.

For read-heavy workloads with few writes, that trade-off is usually fine.

Facebook's real workload sat in a **different part** of the trade-off space. Storing and updating social-graph edges is write-heavy, so a B-tree's fragmentation and write-amplification costs were adding up across a very large deployment.

## LSM-trees trade in-place updates for compaction

Facebook's answer was **MyRocks**: a MySQL storage engine built on **RocksDB**.

RocksDB is an embedded key-value store Facebook had already built, using a **log-structured merge-tree (LSM-tree)**. Instead of updating data in place, an LSM-tree:

1. writes changes **sequentially** into an in-memory structure,
2. periodically **flushes** it to disk as an **immutable, sorted file**,
3. runs a background **compaction** process that merges and reorganizes those files, keeping reads reasonable, and reclaiming space from overwritten or deleted data.

That gives up some of the B-tree's in-place-update simplicity, in exchange for:

- **sequential writes**, which are generally cheaper (especially on spinning disks historically, and still favourable on flash for sustained write throughput),
- **much better compression**, because sorted, immutable files compress far better than a live, constantly changing B-tree.

## The payoff: roughly half the storage

Facebook's engineering write-ups on MyRocks reported **storage savings on the order of half**, compared with InnoDB, for their workloads.

That came mainly from:

- **better compression ratios** on the LSM-tree's immutable sorted files,
- **less fragmentation**.

At fleet scale, that translates directly into **fewer machines** to store the same data. That's a meaningful capital and operational saving, not just a storage-efficiency curiosity.

**The trade-offs Facebook accepted:**

- more complexity in **tuning compaction**, which consumes background I/O and CPU,
- some workload-dependent changes in **read and write latency**, compared with InnoDB.

## How swapping storage engines goes wrong

MyRocks saved space because, **on Facebook's workload**, LSM compaction writes more sequentially, and compresses better, than InnoDB's B-tree page layout.

**Copying the engine without the workload.** For a mid-size team, the failure is copying the engine swap **without copying the workload**.

If your workload is heavy on in-place updates, with large rows, and needs **stable range-scan latency**, write amplification and compaction stalls can **erase the disk savings** in tail latency.

**Borrow the measurement plan**, on a replica, shadowing production traffic, before any cutover of a primary:

- space used,
- write amplification,
- compaction I/O,
- 99th-percentile latency of the queries you **actually** run.

**Mixed engines in replication.** Replication between InnoDB and RocksDB engines, or mixed versions during a rolling migration. Checksums, row formats and **gap-locking** behaviour differ. A statement that relied on InnoDB's next-key locking can see **phantom reads** on another engine.

**Treating compaction like vacuum.** A backlog of level-0 files looks like "disk is fine", until reads have to hit too many levels.

**Not having the staff.** Facebook could staff MySQL internals experts. You probably can't.

- Prefer **managed MySQL**, or a storage engine your cloud already supports.
- Take the lesson at a higher level: **choose the on-disk layout for the read/write mix you actually have**.

If space is the crisis, **compression** and **archiving cold tables** often beat an engine rewrite.

If you do migrate, keep a **rollback replica** on the old engine, until your longest backup-and-restore drill succeeds.

## What to take away

- Match your storage engine to your real read/write ratio and update pattern. A general-purpose default (like a B-tree engine) can carry real, measurable overhead if your workload is far from what it was optimized for.
- LSM-tree engines tend to win on write-heavy workloads, and on storage efficiency through compression, at the cost of compaction overhead and more tuning. Worth it at scale, but real complexity smaller systems may not want.
- Storage savings that look modest per instance compound dramatically across a large fleet. Re-evaluate engine choices that were made when the fleet, and the cost of overhead, was much smaller.
- Building the change on an already-proven internal component (RocksDB), instead of from scratch, reduces the risk of a storage-engine migration, about the highest-stakes change a database can undergo.
