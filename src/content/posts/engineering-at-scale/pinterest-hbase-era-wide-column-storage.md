---
title: "The HBase Era: When Pinterest Served Boards and Pins from Wide-Column Storage"
slug: "pinterest-hbase-era-wide-column-storage"
description: "A look back at the years Pinterest ran core data on HBase, why the wide-column model fit some of its access patterns, and where the friction showed up."
publishedAt: "2025-10-12"
updatedAt: "2026-09-16"
category: "Pinterest"
tags:
  - Engineering at Scale
  - Pinterest
  - HBase
  - Databases
---

Before Pinterest settled on the **sharded MySQL** architecture that served it for the long run, it went through a period of running significant parts of its data on **HBase**: the wide-column store built on Hadoop's distributed filesystem.

The appeal at the time was straightforward:

- Pinterest's data was **growing fast**.
- HBase promised **horizontal scalability**, without the **manual sharding** work relational databases demanded.
- Its data model (**sparse, wide rows**, keyed for fast lookup) seemed to fit some of Pinterest's core access patterns, like fetching **all the pins on a board**, or **all the boards for a user**.

## Why the wide-column model looked like a fit

HBase organizes data as:

- **rows**, identified by a **key**,
- **columns**, grouped into **families**,
- with **no requirement** that every row has the same columns.

That suits data that's naturally **sparse**, or whose schema **varies** from row to row.

For a user's activity feed, or a board's collection of pins, it looked like a reasonable match:

- a **row keyed by user or board ID**,
- **columns** representing individual pins or events,
- retrievable efficiently by **scanning a contiguous key range**.

**Automatic region splitting** as tables grew added a path to scale storage and throughput **horizontally**, without engineers manually deciding how to shard data across servers.

That was attractive for a fast-growing team **without** deep in-house sharding infrastructure yet.

```text
Row key: board_id
Column family: pins
  pin:1001 -> {timestamp, metadata}
  pin:1002 -> {timestamp, metadata}
  ...
```

## Where the friction built up

Running on HBase also meant running on the **wider Hadoop ecosystem's operational model**, which had real costs.

**Reality didn't match the paper design.** HBase's **consistency and latency** under Pinterest's actual production reads and writes didn't always match what the access-pattern design suggested on paper.

**It needed specialized expertise.** Keeping an HBase cluster healthy demanded **specialized operational expertise**, built up and maintained:

- **region server** behaviour,
- **compactions**,
- **garbage-collection pauses** on the underlying JVM.

Point lookups and range scans that looked **clean in the data model** sometimes came with **latency and operational tail risk**. A well-tuned relational setup, run by a team that already knew it deeply, didn't carry the same risk.

Pinterest's engineers found themselves investing **more and more operational effort** to keep HBase healthy, relative to the value it delivered for the access patterns that mattered most.

That eventually pushed the company to ask whether a wide-column store was really solving the problem **better than a well-sharded relational system** could.

## A real phase, not a detour

It's worth treating this as a **genuine phase** of Pinterest's history, not a mistake to wave away.

- HBase served **core traffic** for a real stretch of the company's growth.
- The operational lessons from running it **directly informed** what Pinterest looked for, and avoided, when it later invested in scaling sharded MySQL.

Understanding **why** the wide-column model was chosen, and specifically **where its promised benefits didn't materialize** against Pinterest's real workload, is what made the later decision an **informed** one, not a guess.

## How it goes wrong

Pinterest's HBase era was a bet that **wide rows and cheap writes** would outrun MySQL for graph-shaped and activity-shaped data.

**The operational tax:**

- **ZooKeeper**,
- **region servers**,
- **compaction storms** that look like "HBase is slow", when the real story is **too many tiny files**, or a **hotspot region** for a celebrity pin.

Mid-size teams still wander here when a vendor pitch says "Hadoop ecosystem".

Borrow **wide-column thinking** (denormalize the query into a row), **without** inheriting a 2013 ops stack, if a managed Bigtable, or even **Postgres JSON plus indexes**, will do.

**Rows that grow without bound.** A user's timeline stored as a **single row**. Then a **power user** blows the block cache, and timeouts cascade.

**Cap**, **paginate**, or **salt** the key.

**Schema-on-read with no schema.** Every writer invents its own **column families**, and later a migration **can't find the data**.

**Badly timed splits and compactions.**

- **Region splits** during peak traffic move **hot keys** at the **worst** time.
- **Major compaction I/O** steals from serving, if you didn't throttle it.

**Simplicity can beat theoretical scale.** HBase also taught Pinterest what **not** to keep. Some datasets later moved **back** towards sharded MySQL, because **operational simplicity beat theoretical scale**.

Measure **on-call hours per terabyte**, not just query rate.

If your team can't explain **WAL replication** and **region assignment**, you're borrowing a database you can't land.

## What to take away

- A data model that looks like a clean fit on paper (wide, sparse rows for boards and pins) still needs validating against your actual production read and write patterns, not just the schema's shape.
- Count real operational cost (the specialist expertise needed to keep a system healthy) in an infrastructure decision, alongside its theoretical scalability.
- Treat an architecture that didn't work out as a source of concrete lessons for the next decision, not a phase to erase from the story.
- Horizontal scalability that removes manual sharding is valuable, but only if it doesn't reintroduce the same complexity somewhere else in the stack.
