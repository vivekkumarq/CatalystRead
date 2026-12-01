---
title: "MVCC: How Postgres Handles Concurrency Without Locking Everything"
slug: "mvcc-how-postgres-handles-concurrency"
description: "How Postgres lets readers and writers proceed without blocking each other, what a snapshot actually is, and where MVCC's costs show up later."
publishedAt: "2024-10-29"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - PostgreSQL
  - Concurrency
  - MVCC
  - Transactions
---

Why doesn't a `SELECT` in Postgres ever wait behind an `UPDATE`? Because it isn't reading the same copy of the row that the update is writing. The mechanism is called **MVCC**, multi-version concurrency control. It's worth understanding properly, because its side effects, mainly bloat and the need for vacuuming, are things you'll end up debugging in production.

```flow
{
 "title": "Readers see a snapshot while writers write",
 "nodes": {
  "r": "👩 Report (reading)@0,12",
  "w": "🧑 Transfer (writing)@0,88",
  "old": "📒 row v1: ₹1,000@60,12",
  "new": "📒 row v2: ₹700@60,88"
 },
 "steps": [
  {
   "t": "Report takes a snapshot",
   "s": "A long report starts and sees the data as of that moment.",
   "go": [
    [
     "r>old: read"
    ]
   ]
  },
  {
   "t": "Update makes a new version",
   "s": "A transfer updates the row. Postgres writes a **new version**; the old one stays for anyone who still needs it.",
   "go": [
    [
     "w>new: UPDATE"
    ]
   ]
  },
  {
   "t": "Nobody blocks",
   "tag": "idea",
   "s": "The report keeps reading v1, the transfer commits v2. Neither waited on the other.",
   "go": [
    [
     "old>r: ₹1,000",
     "new>w: committed"
    ]
   ]
  },
  {
   "t": "Cleaning up",
   "tag": "result",
   "s": "When the report ends, v1 is dead. VACUUM later reclaims it. Long-running transactions keep old versions alive and cause bloat.",
   "note": {
    "old": "!dead tuple"
   },
   "k": "Each transaction sees one consistent snapshot; old versions are cleaned up later."
  }
 ]
}
```

## Rows aren't changed in place

When you `UPDATE` a row, Postgres doesn't overwrite it. It writes a **new version** of the row with the new values, marks the old version as expired, and leaves the old one sitting on disk. A `DELETE` just marks the row as expired; it doesn't free the space straight away.

Every row has two hidden columns that make this work:

- `xmin`: the id of the transaction that created this version.
- `xmax`: the id of the transaction that expired it, if any.

```sql
-- These are real, queryable columns on every table
SELECT xmin, xmax, id, status FROM orders WHERE id = 501;
```

When a transaction runs a query, it doesn't see "the current data". It sees a **snapshot**: the set of transactions that had already committed when the snapshot was taken. For each row version, it asks two questions. Was the version created by a transaction I can see? Was it not yet expired from my point of view?

That's the whole trick. Several versions of the same row can exist on disk at once, and each transaction simply sees the one that matches its snapshot.

## Why readers and writers don't block each other

A reader never has to wait for a writer, and a writer never has to wait for a reader still looking at the old version. So `SELECT` and `UPDATE` can work on the same row at the same moment.

That's the big win over lock-based designs, where a reader's shared lock would block a writer's exclusive lock. Writers still block other writers: two `UPDATE`s on the same row take turns. But the much more common mix of reads and writes runs side by side.

```sql
-- Session A: long-running read, sees a consistent snapshot
BEGIN;
SELECT * FROM orders WHERE status = 'pending';

-- Session B: can update the same rows without waiting on Session A
UPDATE orders SET status = 'shipped' WHERE id = 501;
```

## The bill arrives later

Old row versions don't disappear by themselves. Once no running snapshot could possibly need them, something has to remove them, and that's the job of `VACUUM`.

If autovacuum falls behind on a busy table, dead versions (**bloat**) pile up. Tables and indexes grow much bigger than their live data, and full scans slow down because they wade through dead rows to find live ones.

The same mechanism is behind Postgres's famous **transaction ID wraparound** problem. Transaction ids come from a finite 32-bit counter. If vacuum can't "freeze" old rows fast enough, the database eventually protects itself by refusing normal writes until maintenance is done.

## What it means in practice

Thanks to MVCC, you usually don't need explicit read locks to get a consistent report from a live database; a normal snapshot already gives you that.

But long-running transactions are more dangerous than they look. An old open transaction stops vacuum from cleaning up anything newer than its snapshot. A forgotten `BEGIN` left open in someone's psql window can quietly cause bloat across the **whole** database, not just the tables it touched.

## A real way this goes wrong

A forgotten admin session leaves a transaction open. VACUUM can't remove dead rows, so bloat explodes, and a reporting query working from an hours-old snapshot double-counts. Meanwhile another part of the app uses `SELECT ... FOR UPDATE` on one hot row to fill a cache, and the whole site queues up behind that lock.

The fixes: keep transactions short, watch `n_dead_tup` and sessions that are "idle in transaction", and never hold a row lock while calling another service over the network.

## When MVCC isn't the thing to think about

If you need a job queue, use `FOR UPDATE SKIP LOCKED` or a real queue rather than reasoning about versions. MVCC won't prevent a **lost update** if you read a value, change it in your app and write it back without checking a version number. Don't jump to the SERIALIZABLE isolation level as the first fix for an application bug. Understand MVCC to run Postgres well, and use version checks in your app to protect business rules.
