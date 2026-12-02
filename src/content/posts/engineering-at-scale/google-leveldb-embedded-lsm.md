---
title: "LevelDB: How a Library Inherited Bigtable's LSM Lessons"
slug: "google-leveldb-embedded-lsm"
description: "Jeff Dean and Sanjay Ghemawat's embedded key-value store: tables, compaction, and why so many databases still speak its file format."
publishedAt: "2026-08-01"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - Storage
  - LSM
sources:
  - title: "LevelDB"
    author: "Sanjay Ghemawat and Jeff Dean"
    publisher: "Google / GitHub"
    url: "https://github.com/google/leveldb"
  - title: "Bigtable: A Distributed Storage System for Structured Data"
    author: "Fay Chang et al."
    publisher: "OSDI 2006"
    url: "https://research.google/pubs/pub27898/"
---

**Bigtable** showed that a distributed tablet server could run on GFS, with an LSM-shaped log and SSTables.

**LevelDB** took the **local** part of that idea and made it a **library**: a key-value store embedded inside your process, with:

- a **memtable** (in memory),
- a **log**,
- **immutable table files**,
- **background compaction**.

It sits under a long lineage of software:

- Chrome's IndexedDB backend,
- early parts of Riak,
- Bitcoin's chainstate,
- **RocksDB**, Facebook's fork.

You don't need a cluster to inherit Bigtable's write path.

## The local LSM

1. **Writes** go to a **log**, and to a **skiplist memtable** in memory.
2. When the memtable fills, it's **flushed** to a table file at **level 0**.
3. **Compaction** merges overlapping files down into lower levels, so reads don't have to check a growing pile of level-0 files forever.

The defaults (Snappy compression, small block sizes) were aimed at **latency** on spinning disks and early SSDs, not at the best possible compression ratio.

**The API is tiny, on purpose**: `Put`, `Get`, `Delete`, snapshots and iterators.

There's no SQL, and no replication. Those belong in the application, or in something like RocksDB, which added more later.

## Why RocksDB forked it

LevelDB assumed:

- a relatively gentle compaction thread,
- a single-writer mindset.

That didn't match Facebook's multi-threaded, write-heavy workloads, where it was replacing parts of MySQL.

RocksDB added:

- more compaction styles,
- column families,
- lots of knobs for tuning write stalls.

The file format stayed recognizable. That's the mark of a successful library: people fork the runtime, without throwing away the on-disk idea.

## Compaction is the operator

**Writes are fast, until compaction can't keep up.** Writes stay fast until level-0 files pile up faster than compaction can merge them. Then:

- reads have to open too many files,
- writers **stall**.

LevelDB's single compaction thread made that stall obvious. RocksDB's multiple threads, and its leveled versus universal styles, **move** the stall. They don't delete it.

**Disk headroom is part of the API.** If the volume is 95% full, compaction has nowhere to write its output table.

**The directory is one database.** The `MANIFEST` and `CURRENT` files record which tables are live.

- Killing the process is fine.
- Killing the process and deleting "those extra SST files" is how you lose a version.

Treat the directory as **one database**, not a folder of independent files.

## What broke as people scaled it

**Write rates outgrew it.** LevelDB's single-writer, gentle-compaction model (from Ghemawat and Dean's library, inheriting SSTable and LSM ideas from the Bigtable paper) **stalls** when many threads write at Facebook-scale rates. Hence RocksDB.

**The LSM tax.** Every LSM pays **write amplification** and **space amplification**:

- Too-aggressive compaction kills throughput.
- Too-little compaction kills reads, with a pile of level-0 files.

Embedded in Chrome or a Bitcoin node, that trade-off is local. Embedded on a **network filesystem**, you discover LevelDB never promised distributed locking.

**Crash safety depends on the log.** A bug in the fsync policy is **data loss**, not a cache miss.

**Deletes that don't compact.** Range tombstones and deletions that never compact away create the "I deleted everything, and the disk is still full" incident.

**Real workloads need more knobs.** Forks added column families and stall tuning, because production workloads aren't the LevelDB test suite.

## How embedded LSMs go wrong

**A shared filesystem.** NFS, or a networked block device with weak fencing, was never the design. Two processes opening one directory means **corruption**. One process, local disk.

**Huge values.** LSMs love small keys and modest values. Multi-megabyte values bloat tables and compaction. Put blobs in object storage, and store pointers.

**Iterators and snapshots held too long.** They pin old versions, so compaction can't drop files. A long analytical scan, inside the same process that serves writes, looks like a space leak.

**Checksums turned off.** LevelDB verifies block checksums by default for a reason. Turning them off for speed is a data-loss setting.

## When an embedded LSM is the right choice, and when it isn't

**It fits when:**

- you need **ordered iteration** and **range scans**, not just a hash map,
- write bursts shouldn't stall on B-tree page splits,
- you can run compaction (disk headroom, thread pools) inside the same process that serves users.

**It doesn't fit when:**

- you need SQL, secondary indexes, and a well-understood backup story: use **SQLite**, or a hosted Postgres,
- you need **multiple writers across hosts**: that's not LevelDB,
- you only need a **cache with a TTL**: use an in-memory map, or memcached.

Chrome's use of LevelDB is "embedded, single writer, local disk". That's the original product.

If you're choosing RocksDB because "Google used an LSM", look first at the compaction stats you'll be paged on. The library is small. The operational surface is the background merge.

If you're about to tune RocksDB, read some of LevelDB's `doc/` implementation notes first. The vocabulary (levels, tables, version set) is the same conversation Google's storage engineers were already having after Bigtable, just without the cluster.

## Review checklist

- One process, local disk, and backups of the whole directory.
- Compaction and stall metrics on the same dashboard as query rate.
- Values sized so tables stay reasonable. Blobs live elsewhere.
- Snapshots and iterators have bounded lifetimes.
