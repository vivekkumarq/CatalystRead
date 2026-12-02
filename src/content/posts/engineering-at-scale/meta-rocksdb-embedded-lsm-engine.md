---
title: "RocksDB: The Embedded Storage Engine That Ended Up Everywhere"
slug: "meta-rocksdb-embedded-lsm-engine"
description: "How Facebook forked Google's LevelDB into RocksDB to target fast flash storage, and how an embedded engine built for one problem became infrastructure for many."
publishedAt: "2026-01-20"
updatedAt: "2026-09-16"
category: "Meta"
tags:
  - Engineering at Scale
  - Meta
  - Databases
  - Storage
sources:
  - title: "Under the Hood: Building and open-sourcing RocksDB"
    author: "Dhruba Borthakur"
    publisher: "Facebook Engineering"
    url: "https://engineering.fb.com"
---

In 2012, Facebook needed a fast, **embeddable** key-value storage engine, to sit underneath several internal systems that needed **local, single-machine** storage as a building block.

Not a full standalone database, with its own network protocol and query language. A **library** that application code could link against directly.

Google's **LevelDB** was the closest existing fit: a simple, well-regarded embedded key-value store, using a **log-structured merge-tree (LSM-tree)** design.

But LevelDB had been designed for a **different hardware reality**. One where **spinning disks**, with their expensive random-access seeks, were the default assumption baked into much storage engine design at the time.

## Starting from LevelDB, and tuning it for flash

Facebook **forked LevelDB**, and rebuilt significant parts of it to target:

- machines with fast, low-latency **SSD and flash** storage,
- **many-core, multi-threaded** server hardware, which LevelDB's original design hadn't been built around.

**Flash changes the maths.**

- **On a spinning disk**, random reads are expensive, and sequential reads and writes are comparatively cheap.
- **On flash**, random reads are far less punishing. And there's real throughput to gain from **parallelizing** compaction and reads across many CPU cores, instead of treating storage access as effectively single-threaded.

**RocksDB** added:

- configurable, **multi-threaded compaction**,
- more tunable **caching**,
- a broad set of **knobs** for trading write amplification against read and space amplification.

So each application embedding RocksDB can choose a point on that trade-off curve suited to **its own** workload, instead of accepting one fixed default.

## An embedded library, not a service

The most important thing about RocksDB is that it's a **library, not a standalone server**.

- It runs **inside the process** of whatever application embeds it.
- There's **no separate network hop**, or protocol, to talk to it.

That makes it a **building block** for other systems, not a database end users query directly.

That's exactly the role it played inside Facebook:

- **MyRocks** used RocksDB as MySQL's storage engine, replacing InnoDB.
- Other internal systems adopted it as their **local storage layer**, wherever they needed durable, ordered key-value storage on a single machine.

## Becoming ambient infrastructure, far beyond Facebook

Facebook **open-sourced** RocksDB in 2013.

It went on to become the embedded storage layer inside a striking number of other widely used systems: at various points, storage layers for stream-processing systems, other distributed databases, and blockchain clients.

Why? Because "an efficient, tunable, embeddable LSM-tree store" turned out to be a need shared by a **huge range of systems** that had nothing else in common.

RocksDB's success wasn't in being the flashiest new database. It was in being **general and well-engineered enough** at the storage-engine layer that many very different systems found it **cheaper to embed than to build** their own.

## How embedding RocksDB goes wrong

RocksDB shows up inside Kafka Streams, MyRocks, CockroachDB, and a thousand custom caches, because it's **fast on flash, if you tune it**.

**Treating it like a folder you can copy.** LSM internals bite teams who "just put a map on disk":

- **write stalls**,
- **write amplification**,
- **file-descriptor counts**,
- the fact that a **checkpoint isn't a consistent backup** unless you use the backup or checkpoint API.

Use the engine **through a supported product**, or budget for someone who can read compaction graphs.

**A typical incident.**

1. A burst of writes causes a storm of **memtable flushes**.
2. **Level-0 to level-1 compaction blocks writes**, and 99th-percentile latency jumps.
3. The process is still "up", so on-call **restarts** it.
4. That makes it **worse**.

**No shared rate limit.** Multiple RocksDB instances per host, with **no shared rate limit**, starving each other of I/O.

**Column families as free schemas.** Column families look like free schemas, and become compaction surprises.

Borrow **bounded prefix extractors**, and an explicit **compaction priority**, when you have a known key shape.

**Flaky tests from leftover locks.** Destroying and recreating databases in tests, without cleaning up WAL lock files, produces flaky tests that look like product bugs.

**Know whether the data is derived.**

- **If the data is derived**, design so you can delete the directory and **rebuild from the log**.
- **If it isn't**, you're now running a **database**, and you need WAL shipping, checksums, and a restore drill.

**Embedded doesn't mean operationally small.**

## What to take away

- When an open-source component is close to what you need, but tuned for different hardware assumptions (disk versus flash, single-core versus many-core), forking and retuning it can be far cheaper than a from-scratch rebuild.
- An embedded library with no network hop is a fundamentally different building block from a standalone service. Consider whether you really need a service's operational overhead before defaulting to one.
- Exposing tunable trade-offs (write versus read versus space amplification), instead of hard-coding one default, lets very different workloads share the same engine.
- The most widely reused infrastructure is often not the most visible system, but the well-engineered, general-purpose layer that several other systems quietly build on.
