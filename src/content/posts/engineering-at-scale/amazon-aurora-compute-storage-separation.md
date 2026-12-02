---
title: "Aurora: What Happens When You Rebuild the Database Around the Log"
slug: "amazon-aurora-compute-storage-separation"
description: "How Amazon Aurora separates database compute from a purpose-built, log-structured distributed storage layer to cut replication network traffic."
publishedAt: "2026-04-14"
updatedAt: "2026-09-16"
category: "Amazon"
tags:
  - Engineering at Scale
  - Amazon
  - Databases
  - Cloud Architecture
---

Traditional relational databases, including standard MySQL and PostgreSQL, replicate by shipping whole data pages, or physical changes, across the network to replicas.

Every write usually has to be safely stored at several layers before it counts as durable:

- the **redo log**,
- the **data file**,
- often a separate **replication stream**.

In the cloud, with network-attached storage, that adds up to a lot of network I/O for every single write. That was exactly the bottleneck **Amazon Aurora**'s designers set out to remove, as described in their 2017 SIGMOD paper, "Amazon Aurora: Design Considerations for High Throughput Cloud-Native Relational Databases".

## Ship only the log, not the pages

Aurora's core move is to **separate the database engine (compute) from storage**. The storage is a purpose-built, distributed, log-structured layer.

The database engine sends **only the redo log records** over the network. Not full data pages, and not a separately maintained replication stream.

The storage layer itself applies those log records to rebuild data pages when needed, asynchronously, in the background.

That flips where the expensive work happens:

- **Traditionally**, the compute layer manages pages, then pays a network cost to replicate the result.
- **In Aurora**, the network cost is paid once, for a much smaller log record, and rebuilding pages becomes the storage layer's job, done locally where the data already lives.

Redo log records are far smaller than the pages they eventually produce. So this cuts the network traffic per write substantially, compared with conventional replication.

## Quorum writes across three availability zones

Aurora's storage keeps **six copies** of the data across **three availability zones**, two per zone.

It uses a **quorum** model for reads and writes, instead of requiring every copy to acknowledge a write:

- A write is durable once a quorum of the six storage nodes has acknowledged it.
- Reads also need only a quorum.

That lets Aurora survive losing an **entire availability zone, plus one more node**, without losing durability or availability.

That guarantee would cost much more if every write had to be confirmed synchronously by every replica before moving on.

## Fewer moving parts to keep in sync

A subtler benefit is having fewer separate durability mechanisms to keep consistent with each other.

A traditional replicated database often maintains a redo log, a binary replication log and physical data files. Keeping all three consistent through failures is itself a source of complexity and bugs.

Aurora's storage layer collapses most of that into **one thing: the distributed log**. That simplifies the failure and recovery story.

It also **speeds up crash recovery**. A traditional database replays its redo log against the data files at startup. Aurora's storage layer applies redo continuously in the background, so a crashed engine can come back and be usable almost immediately.

Aurora puts this storage layer under engines that are **wire-compatible with MySQL and PostgreSQL**. Applications built for those engines don't need rewriting. The whole redesign is invisible above the storage boundary.

## What broke as they scaled

Classic MySQL replication shipped pages and binlogs until network traffic and fsync calls multiplied the cost of every commit. Aurora's 2017 SIGMOD paper, and a 2018 follow-up on applying redo without coordination, describe how moving redo to a multi-zone storage fleet changes the failure modes.

**The storage quorum *is* the database now.** Compute can die and reattach elsewhere, because the log is the source of truth. But a correlated storage fault, or a bug in how the log is applied, is existential in a way a local disk never was.

**Tail latency at the quorum becomes the commit path.** With six copies across three zones and a write quorum, you wait for the slower of the successful votes, not for the slowest disk anywhere. Unless many nodes are slow at the same time. Aurora's work on segmenting storage, and avoiding chatty recovery, is about keeping that tail under control as volumes grow to many terabytes.

**Engine compatibility is a real constraint.** MySQL and Postgres features that assume local files, superuser access to the filesystem, or certain replication plugins don't map cleanly. Customers who needed those stayed on RDS with instance storage.

**Fast recovery changes how you think about rebooting.** "Reboot the box" becomes a cheap fix, so you have to make sure it isn't hiding pain in the storage layer.

## The same idea for a smaller team

- Separate the database process from durable storage you already trust (EBS, or a network disk).
- Treat the **WAL** (write-ahead log) as sacred: replicate the log, not ad hoc copies of data directories.
- If you want the quorum design without building it, use a managed Aurora-like service.
- If you run Postgres yourself, a synchronous replica in another zone plus WAL archiving is the small-team cousin. It's slower than Aurora's custom storage, and much simpler than inventing a log-structured, multi-zone engine.

## What to take away

- Find the smallest piece of information that really needs to cross an expensive boundary. Aurora ships log records, not pages, because the log is all that's needed to rebuild the state.
- Quorum-based durability, instead of waiting for every copy to acknowledge, can cut write latency a lot, while still surviving real failures.
- Fewer separate durability mechanisms that must agree with each other means fewer subtle bugs, and faster recovery.
- A major internal redesign can still ship as a drop-in replacement, if you keep the interface your callers depend on.
