---
title: "Transactions on S3: Delta Lake's Log of Atomic Table Versions"
slug: "databricks-delta-lake-acid-on-cloud-object-storage"
description: "Delta Lake put an ordered transaction log in front of Parquet files so Spark jobs could get ACID tables on cheap object stores that do not speak databases."
publishedAt: "2026-10-06"
updatedAt: "2026-10-06"
category: "Databricks"
tags:
  - Engineering at Scale
  - Databricks
  - Data Lakes
  - Databases
sources:
  - title: "Delta Lake: High-Performance ACID Table Storage over Cloud Object Stores"
    author: "Armbrust et al."
    publisher: "VLDB 2020"
    url: "https://www.vldb.org/pvldb/vol13/p3411-armbrust.pdf"
  - title: "Diving into Delta Lake: Unpacking the Transaction Log"
    publisher: "Databricks Blog"
    url: "https://www.databricks.com/blog/2019/08/21/diving-into-delta-lake-unpacking-the-transaction-log.html"
---

Cloud object stores are durable and cheap. They are **not databases**:

- They don't offer a portable, atomic rename across many objects.
- Listing is slow.
- If a writer dies mid-job, readers can see a mix of old and new files.

So data lakes built as "directories of Parquet files" suffered from:

- partial writes,
- lost updates,
- the infamous need to repair tables after a Spark job crashed.

Databricks' **Delta Lake** (open-sourced, and described in a VLDB 2020 paper) added a **transaction log**.

- The log is a numbered sequence of JSON files (and later, Parquet checkpoint files).
- Each one records **which data files make up table version *n***.
- A **commit** is the atomic addition of the next log file.
- **Readers** pick a version, and see a consistent snapshot.
- **Writers** conflict if they both try to create the same next version.

## The log is the table. Parquet is just the payload.

A Delta table's `_delta_log` directory is small compared with the data. Each commit lists:

- **add** and **remove** actions for data files,
- **metadata**: the schema, partition columns and protocol version.

Writes use **optimistic concurrency**:

1. Read the latest version.
2. Write new Parquet files.
3. Try to commit version `n+1`.
4. If someone else committed first, retry, possibly after checking that the files you read are no longer the whole truth.

It's the same idea as Git's refs, applied to analytics files. The object store's "put only if it doesn't already exist" (or an equivalent) becomes the **compare-and-swap**.

**Time travel** comes almost for free: old versions stay until **vacuum** removes files nothing references any more. That's a retention and compliance feature, and a cost trap if you keep rewriting the same partitions without vacuuming.

**Schema evolution** and generated columns live in the log's metadata. Readers don't have to infer the schema by opening a thousand files, which was the old Hive-style tax.

## Streaming, compaction, and the small-file problem

ACID on a lake doesn't change the physics of objects.

Streaming ingestion that commits every second creates **swarms of tiny files**. Query planners die, and S3 rate limits follow.

Delta's later features (auto-optimize, OPTIMIZE with Z-ordering, compaction) exist because the transaction log made it **safe** to rewrite files without readers seeing a half-written table. Without ACID, compaction meant a weekend of holding back jobs.

**Concurrent writers still need discipline.**

- Blind, append-only streams scale well.
- Two MERGE jobs targeting the same partitions will collide and retry. That can livelock, if both keep rewriting the same keys.

The isolation is **snapshot isolation**, not serializable for arbitrary predicates in every protocol version. Engineers who treat Delta like Postgres row-level locking will be surprised.

Deletion vectors and liquid clustering, in later protocol versions, are performance improvements on the same log-centred design.

Databricks' product bet was that the **lakehouse** could absorb warehouse workloads, if the table format were transactional. Iceberg and Hudi tell a similar story, with different logs and catalogues.

The core idea is portable:

- an **ordered commit file** as the atomic unit,
- **immutable data files** as the payload,
- **vacuum** as garbage collection.

The object store stays dumb, on purpose.

## What to take away

- Put an atomic, monotonically numbered log in front of immutable data files. Don't treat a directory listing as the truth.
- Use optimistic commits with retries. Detect real conflicts instead of blindly overwriting partitions.
- Compact small files on a schedule, now that rewrites are safe for readers.
- Set vacuum and retention explicitly. Time travel costs storage until you delete unreferenced objects.
- Don't assume MERGE is cheap, or serializable like a row store. Design keys and partition layout for your write pattern.
