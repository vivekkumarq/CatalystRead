---
title: "Understanding and Avoiding Database Deadlocks"
slug: "understanding-and-avoiding-deadlocks"
description: "Why deadlocks happen even in well-designed schemas, how to read a deadlock log, and the lock-ordering habits that prevent them."
publishedAt: "2025-05-20"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - Transactions
  - Concurrency
  - SQL
  - Reliability
---

A **deadlock** doesn't mean your schema is broken or your app is badly designed. It means two transactions are each holding a lock the other one needs. It can happen in a perfectly sensible schema as soon as two pieces of code update the same rows in a different order while enough traffic is flowing.

The database spots it, cancels one of the transactions to break the tie, and the fix is almost always about the **order** you take locks in, not the schema.

Picture two people on a narrow staircase, each refusing to step aside until the other moves first.

```flow
{
 "title": "Two transactions waiting on each other",
 "nodes": {
  "t1": "🧑 Transfer A→B@0,12",
  "t2": "👩 Transfer B→A@0,88",
  "a": "📒 Account A@70,12",
  "b": "📒 Account B@70,88"
 },
 "steps": [
  {
   "t": "Each locks one row",
   "s": "Transaction 1 locks account A. Transaction 2 locks account B.",
   "go": [
    [
     "t1>a: lock",
     "t2>b: lock"
    ]
   ]
  },
  {
   "t": "Each wants the other",
   "tag": "problem",
   "s": "T1 now needs B and waits. T2 needs A and waits. Neither can move.",
   "go": [
    [
     "t1>b!: wait",
     "t2>a!: wait"
    ]
   ]
  },
  {
   "t": "Database breaks the tie",
   "s": "The database detects the cycle and aborts one of them with a deadlock error.",
   "down": "t2",
   "go": [
    [
     "t1>b: lock granted"
    ]
   ]
  },
  {
   "t": "Prevent it",
   "tag": "fix",
   "s": "Always lock rows in the same order, say by account id. Then both transfers try A first and one simply waits its turn.",
   "up": "t2",
   "k": "Consistent lock order removes most deadlocks; retry the ones that still happen."
  }
 ]
}
```

## The smallest possible deadlock

All it takes is two transactions and two rows:

```sql
-- Transaction A
BEGIN;
UPDATE accounts SET balance = balance - 100 WHERE id = 1;
-- ... pauses here ...
UPDATE accounts SET balance = balance + 100 WHERE id = 2;
COMMIT;

-- Transaction B, running concurrently
BEGIN;
UPDATE accounts SET balance = balance - 50 WHERE id = 2;
-- ... pauses here ...
UPDATE accounts SET balance = balance + 50 WHERE id = 1;
COMMIT;
```

A locks row 1 and then waits for row 2. Meanwhile B has already locked row 2 and is waiting for row 1. Neither can move.

Postgres checks for this periodically. When it finds the loop, it cancels one transaction with a `deadlock_detected` error so the other can finish. That's the database working correctly. The alternative would be both waiting forever.

## Read the deadlock report

When Postgres cancels a transaction for a deadlock, it logs a full report. Read past the headline, because it names the exact statements involved:

```
ERROR:  deadlock detected
DETAIL:  Process 1234 waits for ShareLock on transaction 5678;
         blocked by process 5678.
         Process 5678 waits for ShareLock on transaction 1234;
         blocked by process 1234.
Process 1234: UPDATE accounts SET balance = balance + 100 WHERE id = 2;
Process 5678: UPDATE accounts SET balance = balance + 50 WHERE id = 1;
```

This is the fastest route to a fix. It tells you exactly which two pieces of code are updating rows in clashing orders, information you'd otherwise have to piece together from app logs and guesswork.

## The fix: always lock in the same order

The general cure is to lock multiple rows in one fixed order, whichever "direction" the business logic is going. For a money transfer, that means always touching the smaller `id` first:

```sql
-- Always touch rows in ascending id order, regardless of transfer direction
UPDATE accounts SET balance = balance - 100 WHERE id = LEAST(1, 2);
UPDATE accounts SET balance = balance + 100 WHERE id = GREATEST(1, 2);
```

Do this everywhere you update more than one row of this table, and two transactions can no longer form a loop. One simply waits briefly for the other instead of deadlocking.

## Defences in your application

Keep transactions short. Don't do slow non-database work, like calling an external API or running a heavy calculation, in the middle of a transaction. The longer a transaction holds its locks, the bigger the window for a collision.

Even with careful ordering, deadlocks can still happen under heavy load. So code that writes several rows in one transaction should catch the specific deadlock error and retry the whole transaction automatically, with a small random delay. A deadlock that's retried quietly is invisible to users; one that isn't handled becomes an intermittent bug report nobody can reproduce.

## A real way this goes wrong

Service A updates the account and then the ledger; service B updates the ledger and then the account. Under load they deadlock. Both retry immediately with no delay, and deadlock even harder. Another deadlock appears from unique-constraint and foreign-key checks happening in opposite orders.

The fixes: choose one lock order on purpose, keep transactions small, and retry only the cancelled transaction, with random jitter. The two queries Postgres reports are, in effect, the description of your bug.

## When not to go further

Don't build your own deadlock detector in the app if you can simply lock in a consistent order. Killing connections shouldn't be your first response. Never hold locks while making an HTTP call. If reporting queries are deadlocking, they probably shouldn't share a transaction with writers in the first place.
