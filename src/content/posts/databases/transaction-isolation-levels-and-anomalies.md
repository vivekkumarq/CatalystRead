---
title: "Transaction Isolation Levels and the Anomalies They Allow"
slug: "transaction-isolation-levels-and-anomalies"
description: "A tour of READ UNCOMMITTED through SERIALIZABLE, the dirty reads and phantom rows each level permits, and how to pick one without guessing."
publishedAt: "2024-10-10"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - SQL
  - Transactions
  - Concurrency
  - PostgreSQL
---

The SQL standard defines four **isolation levels**: how much one running transaction is shielded from others. Most engineers can name all four without being able to say what actually goes wrong at each.

That gap matters, because your database's default is a trade-off someone made for you. Postgres and SQL Server default to READ COMMITTED; MySQL's InnoDB defaults to REPEATABLE READ. Leaving the default in place without understanding it means accepting problems you may not know exist.

## The three classic problems

**Dirty read.** You read data another transaction has written but not yet committed. If that transaction then rolls back, you made a decision based on data that never really existed. Only READ UNCOMMITTED allows this, and almost nobody uses it. Postgres doesn't even implement it separately; it quietly treats it as READ COMMITTED.

**Non-repeatable read.** You read the same row twice in one transaction and get different values, because someone else committed a change in between. READ COMMITTED allows this. REPEATABLE READ prevents it by giving your transaction one consistent snapshot for its whole life.

**Phantom read.** You run the same range query twice and get different **rows**: not changed values, but new rows that now match your filter. By the standard, REPEATABLE READ still allows phantoms. Postgres's REPEATABLE READ is stricter than the standard requires and blocks them too. It's a good reminder to check your own database's documentation, not just the standard.

```sql
-- Session A
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT count(*) FROM tickets WHERE status = 'open';  -- returns 5

-- Session B, committed before Session A's next read
INSERT INTO tickets (status) VALUES ('open');

-- Session A, same transaction
SELECT count(*) FROM tickets WHERE status = 'open';  -- still returns 5 in Postgres
```

## SERIALIZABLE, and what it really costs

SERIALIZABLE guarantees that running transactions side by side gives the same result as running them one after another in some order. It's the only level that prevents **write skew**.

Write skew is when two transactions each read something, each make a decision based on it, and each write. The combined result is one neither would have produced if it had known about the other.

The classic example: a hospital rule says at least one doctor must be on call. Two doctors both check, both see the other is still on call, and both go off duty at the same moment. Each check was valid on its own; together they broke the rule.

Postgres implements SERIALIZABLE with **SSI** (Serializable Snapshot Isolation). Instead of locking everything, it watches for conflicts and cancels one of the transactions with a serialization error. That has a direct consequence for your code: at SERIALIZABLE, you **must** catch that error and retry the whole transaction. Without retry logic, SERIALIZABLE just turns the anomalies you were avoiding into errors users see under load.

```sql
BEGIN ISOLATION LEVEL SERIALIZABLE;
-- ... application logic ...
COMMIT;
-- On error: SQLSTATE 40001, serialization_failure — retry the whole transaction
```

## Choosing a level on purpose

For most CRUD work, READ COMMITTED really is fine. Statements are short, and the problems it allows rarely matter at that scale.

The cases that need more are usually narrow: balance checks, stock decrements, anything that reads a value, decides, and writes it back, where two copies of the same code could both pass the check and both act. For those, you have two good options:

- Use SERIALIZABLE **with retry logic**.
- Skip isolation levels and lock exactly the rows you're about to change with `SELECT ... FOR UPDATE`. This is often simpler to reason about.

## A real way this goes wrong

Two buyers check out the last item at READ COMMITTED. Both read a stock of 1, both write 0, and both orders go through, so you've sold one item twice. The team then switches everything to SERIALIZABLE without adding retries, and users start seeing random errors.

The real problem was a rule enforced only in application memory. Better options: a single `UPDATE ... WHERE quantity >= 1` that checks and changes in one step, a version column, or SERIALIZABLE with retries. Name the problem you're worried about (lost update, write skew), then pick the cheapest control that prevents it.

## When raising isolation isn't the answer

SERIALIZABLE everywhere is the wrong move for a read-heavy product catalogue. Isolation levels can't stand in for a missing unique constraint. And don't raise isolation to hide a race condition you could write as one atomic statement. Use stronger isolation when a business rule really does span several reads and writes that you can't make atomic any other way.
