---
title: "FoundationDB: An Ordered Key-Value Store That Expects You to Build the Database"
slug: "foundationdb-layers-on-ordered-kv"
description: "The layer model: a strictly serializable ordered map, transactions via the sequencer, and why Record Layer and Document Layer exist."
publishedAt: "2026-08-06"
category: "Databases"
tags:
  - Databases
  - FoundationDB
  - Transactions
  - Key-Value
sources:
  - title: "FoundationDB: A Distributed Unbundled Transactional Key Value Store"
    author: "Jingyu Zhou et al."
    publisher: "SIGMOD 2021"
    url: "https://www.foundationdb.org/files/fdb-paper.pdf"
  - title: "FoundationDB Record Layer"
    publisher: "Apple / FoundationDB"
    url: "https://github.com/FoundationDB/fdb-record-layer"
---

FoundationDB isn't trying to be Postgres. At its core it's an **ordered key-value store** with full ACID transactions that can touch many keys at once, and those transactions are strictly serialisable: they behave as if they ran one at a time.

Everything else (SQL, documents, queues) is a **layer**: a library or application that encodes a richer data model into keys and values. Apple's Record Layer, which supports CloudKit in production, proves that this split works without putting SQL inside the storage engine.

## The parts are separated

The SIGMOD 2021 paper describes separate roles for the transaction log, the storage servers, and a **sequencer** that orders transactions. Reads go to storage replicas, which keep multiple versions of each key. Writes are held in the client until commit; then the system checks whether any other transaction touched the same key ranges in the meantime.

Because keys are ordered, a layer can store an index as extra keys, like `idx/email/foo → pk`, and write them **in the same transaction** as the row. So secondary indexes can never quietly drift out of step with the data.

```text
/app/user/42          → protobuf
/app/idx/email/a@x    → 42
commit: both keys or neither
```

How you lay out keys is the whole product. FoundationDB splits data across servers by key range, so a bad prefix layout creates hot shards, while a good one keeps the keys a transaction touches close together. Layers that ignore this end up paying for transactions that span many ranges.

## What a layer has to provide

A layer has to handle the schema, how it changes over time, and how data is queried, because there's **no query planner**. If you need "all orders for customer C in January", you'd better have laid out keys like `/orders/C/2026-01-…`, or you'll scan far too much.

The Record Layer adds record types, indexes and query planning on top of FoundationDB. Skipping a battle-tested layer to "just put JSON in the values" works right up until you need two indexes and a migration.

Transactions also have **size and time limits**. Don't hold one open while you call a third-party HTTP API. Do the outside work first, then commit a small transaction that's safe to retry. Lots of writers fighting over one key, like a counter or a uniqueness lock, have to take turns, so layers often split counters across several keys.

## Running it

FoundationDB recovers by copying data from the logs back to storage. Its culture of simulation testing is famous for a reason. You still have to think about where replicas live, how backups work (and whether they're consistent), and multi-region setups. Running across regions is a different design problem from a single cluster.

Choose FoundationDB when you want **serialisable updates across multiple keys** without SQL, and you're willing to own the data model. Choose a SQL database when ad-hoc queries and a planner are what you need. The layer idea falls apart when different teams each invent their own incompatible key formats in one cluster.

Read the paper's diagram of how the pieces are separated. Then sketch your keys on paper, including every index. If that sketch has a hotspot prefix, or a transaction that spans "the entire tenant", you're not done. The key-value store is simple; the layer is your real database.
