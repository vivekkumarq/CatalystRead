---
title: "Serializable SQL on a KV Layer: How CockroachDB Makes Transactions Look Like Postgres"
slug: "cockroachdb-serializable-sql-on-kv"
description: "How CockroachDB implements SQL, including serializable transactions, on a distributed key-value map, and why contention shows up as retries instead of silent anomalies."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "CockroachDB"
tags:
  - Engineering at Scale
  - CockroachDB
  - Databases
  - Distributed Systems
sources:
  - title: "SQL Layer"
    publisher: "Cockroach Labs"
    url: "https://www.cockroachlabs.com/docs/stable/architecture/sql-layer.html"
  - title: "Transaction layer"
    publisher: "Cockroach Labs"
    url: "https://www.cockroachlabs.com/docs/stable/architecture/transaction-layer.html"
---

CockroachDB speaks the **PostgreSQL wire protocol**, so applications can use familiar SQL.

Underneath, though, everything is a **sorted, replicated key-value map**:

- rows are keys and values,
- indexes are more keys.

A SQL transaction that touches two rows in different ranges is a **distributed transaction**: write intents, a transaction record, and a commit protocol.

That protocol preserves **serializable isolation**, rather than the "read committed and hope" many distributed stores offered. That's the ambitious part.

The operational part: serializable means **some transactions abort, and your app must retry**.

## From the optimizer to MVCC keys

1. The SQL layer plans a query.
2. The execution engine reads and writes key-value pairs, each with an **MVCC** timestamp (multi-version concurrency control).

A secondary-index lookup isn't a pointer chase inside a heap file. It's **more key-value reads**, which may hop to other ranges.

That's why chatty ORM patterns that were "fine" on a single Postgres become a latency tax here. **Batching** and **covering indexes** matter more.

**Writes leave write intents.** Conflicts with other intents cause waits, or restarts.

The default isolation is **serializable**. You shouldn't see the "write skew" anomalies that snapshot isolation allows. The cost is more retries under contention.

That's the right way to fail, when the alternative is an incorrect balance.

## Parallel commits, and the wish for one round trip

Cockroach has invested heavily in cutting commit round trips, with **parallel commits** and **pipelining**. A transaction that waits for Raft on every write, one after another, is death in a multi-region deployment.

The key-value layer's job:

- make the **common case** (a small, well-keyed transaction) cheap,
- make the **uncommon case** (a huge, multi-range update) correct.

If you update a million rows in one SQL transaction, you've built a distributed locking saga, whether you meant to or not.

**Schema metadata is key-value data too.** Leased descriptors, and the optimizer's view of tables, have to stay coherent during online schema changes. That's a transaction system for the catalogue, not just for user rows.

## How SQL-on-KV goes wrong

**Long, thinking transactions.** A transaction reads a row, thinks for a while, then writes, spanning seconds, while others update the same keys. You get retry loops that look like a hang.

The fix: keep transactions short, touch a set of keys that live close together, and make retries idempotent.

**Copied Postgres patterns.** `SELECT FOR UPDATE` patterns copied from Postgres contend worse, because the rows are spread across the world.

**Unique indexes on globally incrementing values.**

**UPSERT storms** on the same key turn into a queue. If you need queue semantics, use a different design.

**Logs that only say "restart".** Debug with EXPLAIN ANALYZE and the contention dashboards. Logs that only say "restart" aren't enough.

**Turning off clock protections.** Clock uncertainty in distributed MVCC can add latency. Don't turn off the protections to "make it fast".

**Swallowing errors.** Applications that swallow serialization errors and skip the write fall out of sync with the database they thought was the source of truth. Treat `40001`-class errors as "retry".

**Not knowing your isolation level.** If you wanted read-committed anomalies for performance, later Cockroach versions added more isolation options. Know which level you're on.

The mental model worth borrowing: **every SQL feature means extra keys**. Always ask which keys a query touches.

## What to take away

- Map SQL to key-value explicitly in design reviews: which keys, which ranges, which indexes.
- Default to serializable, and retry. Don't hide aborts.
- Keep transactions short, and keyed for locality.
- Profile contention. "Slow SQL" is often a hot key, not a missing index in the classic sense.
