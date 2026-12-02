---
title: "WiredTiger: The Storage Engine That Made MongoDB's Document Model Fast Enough"
slug: "mongodb-wiredtiger-storage-engine"
description: "How MongoDB's WiredTiger engine brought document-level concurrency, compression, and checkpointing, replacing MMAPv1's collection-level locks."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "MongoDB"
tags:
  - Engineering at Scale
  - MongoDB
  - Databases
  - Storage
sources:
  - title: "WiredTiger Storage Engine"
    publisher: "MongoDB"
    url: "https://www.mongodb.com/docs/manual/core/wiredtiger/"
  - title: "WiredTiger"
    publisher: "MongoDB"
    url: "https://source.wiredtiger.com"
---

MongoDB's early **MMAPv1** engine memory-mapped files, and took **collection-level** (and, earlier, **global**) write locks, which became famous for the wrong reasons.

**WiredTiger** was acquired, then made the **default**. It's an **MVCC** storage engine with:

- **document-level concurrency**,
- **prefix compression**,
- **checkpoints**.

**The document model didn't change.**

What changed is that **two updates to different documents in the same collection** can proceed **without a collection lock**.

That's the difference between a JSON store as a **prototype**, and a JSON store as a **fleet**.

## MVCC, snapshots, and the cache

WiredTiger keeps a **cache of pages** in process memory. (That's separate from the OS page cache, though the two interact.)

- **Readers see a snapshot.**
- **Writers don't block all readers.**

**History** (in newer versions, a **history store**) supports longer reads, and snapshot-isolation behaviour.

**Cache pressure is the operational centre.**

If the **working set** doesn't fit, you:

- **evict**,
- **checkpoint**,
- **stall**.

The famous **"WiredTiger dirty eviction"** graphs are how MongoDB on-call lives.

**Compression** (Snappy, zstd) trades **CPU for disk**.

- For many document workloads, it's a **win**.
- For tiny, already-random documents, it can be a **wash**.

**Indexes** have their own compression.

The engine also supports **encryption at rest**, as a layer. That's another **CPU tax** you should measure.

## Checkpoints and the journal

WiredTiger **journals** for durability **between checkpoints**.

A crash recovers from **the last checkpoint, plus the journal**.

Tuning **checkpoint frequency** is a choice between **latency** and **recovery time**.

**The old MMAPv1 journaling folklore doesn't apply.** Operators who copy `syncPeriod` myths from 2013 will mis-tune.

**Document-level locking doesn't save you from a hot document.**

- A counter in a **single document** is a **single document**.
- The engine **can't invent extra concurrency** inside one `_id`.

## How WiredTiger goes wrong in production

**A badly sized cache.** A cache that's:

- **too large** relative to RAM, leaving nothing for the OS, or
- **too small** for the working set,

so **eviction storms freeze writes**.

The fix: follow MongoDB's **current** cache-sizing defaults, **watch eviction metrics**, and don't put a huge WiredTiger cache on a tiny VM because "MongoDB uses memory".

**Ever-growing arrays.** An unbounded **array** inside a document that grows forever. (MMAPv1 hated this pattern too.) WiredTiger still has to **rewrite** it.

**Too many collections and indexes.** Creating **too many** collections or indexes, each with WiredTiger handles and metadata overhead.

**Checkpoints during big index builds.** **Checkpoints during a huge index build** will look like a hang.

**Lying storage.** Network filesystems that **lie about fsync** are how you get corruption. **Local NVMe** is the intended world.

**Untested migrations.** **Migrating from MMAPv1?** Test it. Padding and document-growth behaviour changed.

**Long-lived snapshots.** **Sessions that hold a snapshot** while a user pages through a 200-page result set **pin history**, and blow the cache for everyone else. Cap **cursors** and **idle session lifetimes**.

A snapshot held too long is a storage-engine incident that **looks like** "Mongo is slow".

Some more habits:

- Borrow **MVCC** as an idea: **readers shouldn't take write locks**.
- **Don't** treat a 90% full cache as "efficient". **Leave headroom.**
- Compaction, and closing idle connections, **aren't** a substitute for **right-sizing documents**.
- Measure **pages evicted** and application **99th-percentile latency** together. They're often **the same graph**.

## What to take away

- Prefer row- or document-level concurrency over collection-wide locks when the workload is many small objects.
- Size the engine cache as a first-class capacity plan, with alerts on eviction.
- Don't model hot counters as a single, growing document.
- Trust fsync on real local disks. Storage that lies will outsmart your journal.
