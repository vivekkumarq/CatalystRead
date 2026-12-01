---
title: "Reading Query Execution Plans Without Guessing"
slug: "reading-query-execution-plans"
description: "A field guide to reading EXPLAIN output, spotting sequential scans that shouldn't be there, and turning a query plan into an actual fix."
publishedAt: "2024-09-24"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - SQL
  - Performance
  - PostgreSQL
  - Query Optimization
---

For many developers, using `EXPLAIN` goes like this: paste the query, paste the output into a chat, and ask someone else what it means. Fair enough, since the output can look dense. But a query plan answers one learnable question: what did the database decide to do, and was it a good decision? You don't need to memorise every node type to get useful answers quickly.

## Start with the estimates, not the tree

The single most useful habit is running `EXPLAIN (ANALYZE, BUFFERS)` instead of plain `EXPLAIN`.

- Plain `EXPLAIN` shows what the **planner** (the part that decides how to run your query) **expects** to happen.
- `ANALYZE` actually runs the query and shows what **did** happen, next to each estimate.

Check the gap between estimated and actual row counts first. A big gap means the planner's statistics are out of date, or it's wrong about how columns relate to each other. Every later decision (join order, join method, whether to use an index at all) is built on that wrong number.

```sql
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT o.id, c.name
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.status = 'pending'
  AND o.created_at > now() - interval '7 days';
```

Look for lines like `rows=12 (actual rows=48213)`. A gap like that usually means it's time to run `ANALYZE` on the table to refresh its statistics, or that your filter uses columns whose values move together in a way the planner can't guess. **Extended statistics** (`CREATE STATISTICS`) exist for exactly that case.

## A sequential scan isn't automatically bad

A `Seq Scan`, reading the whole table from start to finish, is often the **right** plan on a small table, or when the query needs most of the rows anyway. Reading straight through can beat jumping around an index when you need a large share of the data.

The warning sign isn't the words "Seq Scan". It's a sequential scan on a large table, for a query that should match only a few rows, plus a `Filter` line showing thousands of rows thrown away after scanning. That means an index is missing, doesn't start with the column you filter on, or the planner decided (rightly or wrongly; check the estimates) that it wasn't worth using.

## Reading joins and costs

There are three ways to join, and each has its sweet spot:

- **Nested Loop** is often fastest when one side is small: one quick index lookup on the other side per row. It's a disaster when the planner underestimates that side and it turns out to be a million rows, because then it's a million lookups.
- **Hash Join** is what you want for two large sets joined on equality. It builds an in-memory hash table from the smaller side once, then scans the other.
- **Merge Join** needs both sides already sorted, so it appears when an index already provides that order.

The `cost=` numbers are made-up units, not milliseconds. Use them to compare the plans the planner considered, not to judge real speed. For real speed, look at `actual time=`. It includes all child nodes, so a node's own time is its time minus its children's time.

## Turning a plan into a fix

A plan tells you what happened, not what to change. Turn it into one of a few concrete actions:

- Add a multi-column index, or reorder one, so it starts with the column you filter on.
- Run `ANALYZE` if the estimates are off.
- Rewrite the `WHERE` clause so it can use an index (it's **sargable**), for example by not wrapping the column in a function.
- Accept that the plan is already close to the best possible, and the real fix is fetching less data.

Treat the plan as a diagnostic tool, not an oracle. That's the difference between fixing the real bottleneck and adding an index that doesn't change the number at all.

## A real way this goes wrong

Someone uses `EXPLAIN` without `ANALYZE` to "prove" an index is used. Production has different statistics, and there the plan does a sequential scan. Another team sees a nested loop and rewrites the query as a CTE, but the planner folds the CTE back in and produces the same loop. Neither ever compared estimated rows with actual rows.

The fix: use `EXPLAIN (ANALYZE, BUFFERS)`, compare estimates with actuals, and only then add hints or rewrite.

## When plans aren't the first step

If you haven't captured which query is slow, start there; plans come after. A plan won't help if the query is waiting on a lock. Never run `EXPLAIN ANALYZE` on a destructive statement in production unless it's inside a transaction you can roll back, because `ANALYZE` really runs it. Use plans when you have a specific statement and a real speed problem, not to decorate a pull request.
