---
title: "MongoDB Replica Sets: Elections, the Oplog, and What 'Primary' Actually Means"
slug: "mongodb-replication-elections-and-oplog"
description: "How MongoDB replica sets elect a primary, copy operations through the oplog, and expose write concern as a durability choice rather than a default you ignore."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "MongoDB"
tags:
  - Engineering at Scale
  - MongoDB
  - Databases
  - Distributed Systems
sources:
  - title: "Replica Set Elections"
    publisher: "MongoDB"
    url: "https://www.mongodb.com/docs/manual/core/replica-set-elections/"
  - title: "Oplog"
    publisher: "MongoDB"
    url: "https://www.mongodb.com/docs/manual/core/replica-set-oplog/"
---

A MongoDB **replica set** is a group of nodes that agree on **one primary** for writes.

- **Secondaries** tail an **oplog** (a capped collection of operations), and apply them.
- If the primary dies, the remaining nodes **vote**, using **Raft-inspired elections** (in modern versions), to choose a new primary.

That's the happy path. The real engineering is in:

- **write concern**,
- **read preference**,
- the **oplog window**,
- the fact that a **rollback** can throw away writes that were acknowledged **too weakly**.

## The oplog is the replication API

1. Operations land on the **primary's oplog**.
2. Then they reach the **secondaries**.

**The oplog has a fixed size.**

If a secondary falls behind **past the window**, it can't catch up incrementally. It needs an **initial sync**, which is expensive, slow and disk-heavy.

An initial sync during a traffic peak is an **incident**.

**Hidden and delayed secondaries** exist for reporting, and for "oops" recovery. A **delayed** secondary can't save you from a mistaken drop that's **older than the delay**.

**Elections consider:**

- **priority**,
- **freshness**: who has the newest oplog,
- **connectivity**: a node on the wrong side of a network partition shouldn't win.

**Majority write concern** makes sure a write is on a **majority of voting members** before the client continues.

That's how you avoid **acknowledging a write that a rollback will later eat**.

`w:1` is fast. If you care about the document, it's a cache with extra steps.

## Reads, sessions, and causality

**Read preference `secondary` returns stale data.**

- For many apps, that's fine.
- For **"read your own write"** after a form submission, it's a **bug**.

**Causal consistency sessions** in MongoDB exist to make a **sequence** of reads and writes hang together, without always hitting the primary for everything.

Ignore this, spray reads at secondaries globally, and users bounce between **seeing a document and not**.

**Change streams read the oplog too.** (More precisely, the deployment's change feed, built on it.)

**A gap in the oplog is a gap in your change stream.**

## How replica sets go wrong

**Acknowledged, then lost.**

1. Acknowledge a write with `w:1`.
2. **Fail over**.
3. **Roll back** the write.
4. You've **already sent** the user a confirmation email.

The fix: **majority** writes for money and for email side effects, plus **idempotent** consumers.

**Sets that can't form a majority.** A **2-node** replica set (or 3 nodes, with one always down) **can't form a majority**. Elections fail, and the set becomes **read-only**.

Use **three voting members** across failure domains, or a **tiebreaker**.

**An undersized oplog** on a bursty write workload. Watch **replication lag**, and the oplog window **in hours**.

**Lag-inducing operations.** **Index builds** and large **multi-updates** will make secondaries lag. Schedule them.

**Sharding multiplies elections.** If you shard, **each shard is a replica set**, so you've multiplied the number of elections.

**Single-host connection strings.** **Connection strings must list multiple hosts.** A single hostname pointing at the old primary is a latent outage.

**Untested stepDown.** **Test `stepDown`.**

**Retries aren't durability.** **Retryable writes** in the application help, but they're **not a substitute** for write concern.

The idea worth borrowing: **an ordered log of operations is how you clone a data store**. Size it for your **worst catch-up**, not the average afternoon.

## What to take away

- Set write concern to majority for any write with an external side effect.
- Size the replication log for the worst lag you'll actually have to survive, and alert on the window.
- Use three voting members across zones. Two-node sets are a split brain, or a stall, waiting to happen.
- Treat secondary reads as stale, unless you have a causal session.
