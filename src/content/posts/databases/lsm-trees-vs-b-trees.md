---
title: "LSM Trees versus B-Trees: Why Your Database Writes the Way It Does"
slug: "lsm-trees-vs-b-trees"
description: "How B-trees update pages in place and LSM trees turn writes into sorted flushes, with the read/write/space trade-offs that show up in MySQL, Postgres, RocksDB, and Cassandra."
publishedAt: "2026-08-28"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - Storage Engines
  - LSM
  - Performance
sources:
  - title: "The Log-Structured Merge-Tree (LSM-Tree)"
    author: "Patrick O'Neil, Edward Cheng, Dieter Gawlick, Elizabeth O'Neil"
    publisher: "Acta Informatica, 1996"
    url: "https://www.cs.umb.edu/~poneil/lsmtree.pdf"
  - title: "bLSM: A General Purpose Log Structured Merge Tree"
    author: "Russell Sears, Raghu Ramakrishnan"
    publisher: "SIGMOD 2012"
    url: "https://scholar.harvard.edu/files/sears/files/p217-sears.pdf"
---

Databases store data on disk in one of two main ways, and that choice explains a lot about how they behave.

InnoDB (MySQL) and Postgres use **B-trees**: they update a page of data in place, then deal with the write-ahead log, checkpoints and fragmentation.

LevelDB, RocksDB, Cassandra and several cloud warehouses use **LSM trees** (log-structured merge trees, O'Neil and others, 1996). They never overwrite a sorted file. New writes go into an in-memory table, get flushed to disk as a new sorted file that never changes, and are merged with older files in the background.

That's why some databases feel very "write friendly", until the bill for all that merging comes due.

## Update in place versus add and merge

Writing one row to a B-tree often means reading a page, changing it and writing it back. Lots of random writes hurt spinning disks, and at high rates even SSDs: extra writes behind the scenes (write amplification) and locks on the page.

Writing to an LSM tree is just appending to a log plus inserting into an in-memory sorted structure (the **memtable**). The log provides durability; the memtable holds recent keys. When the memtable fills up, it's written to disk as an **SST** (sorted string table).

Reads are where an LSM pays. A read may check the memtable, then several layers of files on disk, usually using Bloom filters to skip files that can't contain the key. That's why a poorly merged LSM gets slower to read as the database "ages": too many files, too many scattered reads.

```text
Write path (LSM):  WAL → memtable → flush L0 → compact to L1…Ln
Read path (LSM):   memtable + cache + Bloom + maybe several SSTs
Write path (B-tree): WAL → dirty page → checkpoint / flush
Read path (B-tree):  buffer pool + few page reads if the tree is cached
```

## Compaction is the tax

**Compaction** is the background merging of files. There are different styles:

- **Size-tiered** compaction, Cassandra's old default, can cause huge storms of merging.
- **Levelled** compaction, used by LevelDB and RocksDB, keeps the layers tidier but does more background writing.

There's no free lunch: you get fast sequential writes now and pay with extra disk work later. Operators who turn compaction off to "save CPU" are borrowing from read speed and disk space.

Deletes are written as markers called **tombstones**, and they take up space until compaction removes them. A workload that deletes as much as it inserts, without giving compaction room to work, grows forever. That's not a mysterious leak; it's how the data structure works.

## Choosing on purpose

- **Lots of random writes,** keys not read straight away, and disk capacity to spare for compaction? An **LSM**.
- **Mostly reads of individual rows,** a working set that fits in memory, in-place updates, and rich page-level features like covering indexes and Postgres-style MVCC? The **B-tree** family.
- **Hybrids** exist too: MyRocks, WiredTiger's LSM option, Umbra-style designs.

"We use RocksDB" isn't a personality. It's a bet on how your writes look, and on your team's skill at tuning around write stalls.

When your p99 latency spikes every 30 minutes, look at the flush and compaction threads before adding another cache. The storage engine is often a scheduler you didn't know you had.

## A worked example

A write-heavy metrics table suits an LSM (Cassandra or RocksDB): writes are batched into the log and memtable, flushed to SSTables, then compacted. A typical transactional app that reads and updates rows suits a B-tree (Postgres), which updates pages in place.

The trade-off to measure: an LSM may read many layers for one key (read amplification), while a B-tree may rewrite the same page many times (write amplification). Tuning compaction when disk usage balloons is the price you pay with an LSM.

## Common mistakes

- Point reads on a deep LSM without Bloom filters.
- Compaction storms nobody planned for.
- B-tree index bloat from lots of random updates.
- Using an LSM like a queue without expiry, so tombstones pile up.
- Comparing engines without matching their disk-sync settings.
- Assuming an LSM is always faster.
- Moving a session store to RocksDB because "writes are sequential". Sessions are tiny, random reads with expiry, so compaction stalls freeze the app, operators switch compaction off, and the disk fills with tombstones. A B-tree, or an in-memory store with eviction, fitted far better.

Before switching engines, measure write amplification, read amplification and stall traces on a copy of your real production keys.

## When it's the wrong choice

For a typical CRUD app, Postgres B-trees are the sensible default. An LSM is also a poor fit for big range scans that benefit from rows stored together. Don't pick Cassandra because of an LSM blog post when you need joins. Data that lives entirely in memory uses neither. Choose an LSM when your write rate and compaction budget are real, not because a storage-engine post was convincing.
