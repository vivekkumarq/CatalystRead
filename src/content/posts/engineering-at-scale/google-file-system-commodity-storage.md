---
title: "The Google File System: Storage Designed to Expect Failure"
slug: "google-file-system-commodity-storage"
description: "How Google's 2003 GFS paper rejected the assumptions of traditional file systems and built storage around cheap hardware that fails constantly."
publishedAt: "2025-05-08"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - Distributed Systems
  - Storage
sources:
  - title: "The Google File System"
    author: "Sanjay Ghemawat, Howard Gobioff and Shun-Tak Leung"
    publisher: "SOSP 2003"
    url: "https://research.google"
---

By the early 2000s, Google was crawling and indexing a meaningful fraction of the web. The storage layer underneath was buckling under assumptions that made sense for **one reliable server**, not **thousands of cheap ones**.

Commercial file systems assumed:

- disks rarely failed,
- files were small,
- most access was **random** reads and writes.

None of that matched Google's reality:

- racks of inexpensive commodity machines, where **component failure was a daily event**, not an exception,
- workloads dominated by **huge files** (crawl data, logs),
- files mostly **appended to** and **read sequentially**, rather than edited in place.

The 2003 SOSP paper *The Google File System*, by Sanjay Ghemawat, Howard Gobioff and Shun-Tak Leung, described a system built **around** those realities, instead of fighting them.

## Design for failure, not around it

GFS's starting premise was blunt. On a cluster of thousands of commodity machines, disk failures, machine crashes and network hiccups aren't rare edge cases. They're **constant background conditions** the system has to tolerate.

So instead of trying to prevent failure, GFS **assumed** it, and built monitoring, replication and automatic recovery into the core design.

- Every chunk of data was **replicated** across several machines, commonly **three**.
- Losing a disk, or a whole server, didn't lose data. It just triggered **re-replication**, to restore the target number of copies.

The second break from convention was optimizing for the workload Google **actually had**.

- Files were often **huge**. Gigabytes was common.
- Most writes were **appends** from many concurrent clients (think many crawler processes writing results into the same log-like file), not overwrites at random offsets.

GFS made **append a first-class, atomic operation**. Many writers could safely append to the same file at once without corrupting each other's data. That matched Google's batch-processing pipelines directly.

## One master, many chunkservers

GFS split responsibility in two:

- **A single master** held the filesystem metadata: the namespace, the mapping from files to chunks, and where each chunk lived.
- **Many chunkservers** stored the actual data, in **64 MB chunks**.

Centralizing metadata in one master simplified the design a lot. The master always had a **global view**, and could make placement and rebalancing decisions without complex distributed consensus for every operation.

Google reduced the obvious single-point-of-failure risk with:

- operation logs,
- checkpoints,
- a **shadow master** that could take over if the primary failed,
- keeping metadata **small and in memory**, so the master stayed fast even at scale.

**The master stayed out of the data path.** Clients talked to the master **only to find chunk locations**. Then they read and wrote chunk data **directly** with the chunkservers.

That kept the master out of the data path entirely, so it never became a bandwidth bottleneck.

This split (centralized metadata, distributed data) went on to shape **Hadoop's HDFS**, which mirrored GFS closely enough that early Hadoop documentation cited the GFS paper as its direct inspiration.

## What broke as they scaled

**GFS's bets.** GFS (Ghemawat, Gobioff, Leung, SOSP 2003) assumed component failure was normal:

- replicate 64 MB chunks,
- relax POSIX semantics,
- optimize for large sequential scans.

**The single master hit its limits.** The single master was the simplicity that later forced Colossus.

**The workload drifted.** Append-heavy, mostly write-once workloads fitted well. Over time, **small-file random I/O** and **huge namespaces** didn't.

**Applications had to adapt.** Applications had to tolerate **stale replicas**, and record-append semantics that aren't like local UNIX.

**Restarts got expensive.** A master restart that rebuilds its state from the chunkservers becomes a scaling event at cluster size.

**Cached metadata could be wrong.** Clients caching metadata can be sent to the wrong locations after chunks move.

The paper is honest about these trade-offs. Cargo-culting GFS for a POSIX home directory is the failure mode.

**HDFS copied the design, and inherited the NameNode wall.** History repeated, until high availability and federation arrived.

**Concurrent record-append was a GFS-specific bet.**

- The master **leased** chunks.
- Chunkservers **serialized** the appends.
- Clients lived with **at-least-once** delivery, meaning occasional **duplicate records**.

That's a systems API, not POSIX `write()`.

**Small files exposed the limits.** When the workload shifted towards many small files, 64 MB chunks wasted space and inflated the metadata. The pressure that led to Colossus was already visible in the original paper's assumptions.

## The same idea for a smaller team

- Use **object storage with replication**, not a custom GFS.
- If you run HDFS, plan for **NameNode high availability**.
- Design apps around **immutable blobs**, and cheap sequential throughput.
- Treat disks as dying.
- Don't require POSIX locks on petabytes.

## What to take away

- Design your storage layer around your workload's real access pattern (append-heavy or random-write, large files or small), instead of defaulting to a general-purpose file system's assumptions.
- Treat hardware failure as a constant, expected condition at scale. Build replication and automatic recovery in from day one, not bolted on later.
- A single, simple coordinator (like GFS's master) can beat a fully distributed design for metadata, as long as you keep it out of the high-bandwidth data path.
- Atomic append operations remove a whole class of coordination problems for concurrent writers sharing one log-like output.
- Replicate at the chunk or shard level, not just whole nodes, so recovering from a single failure is fast and local.
