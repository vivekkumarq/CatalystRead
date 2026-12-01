---
title: "Window Functions Every Developer Should Know"
slug: "window-functions-every-developer-should-know"
description: "An introduction to window functions (running totals, rankings, and moving averages) for anyone still reaching for self-joins and subqueries."
publishedAt: "2025-04-16"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - SQL
  - PostgreSQL
  - Analytics
  - Query Optimization
---

Many SQL codebases have a familiar moment: a correlated subquery, or a table joined to itself with a `>` condition, to work out something like "this row's rank within its group" or "the running total so far". It usually works, it's usually slow, and it can usually be replaced with a **window function**: far less code, and often ten times less work for the database.

Why the speed-up? A window function computes its result in one pass over data the database has already grouped and sorted. The old approach re-scans the table once for every row.

## The core idea: summarise without collapsing rows

A normal aggregate with `GROUP BY` squashes many rows into one. A window function computes a summary value **for each row**, using a defined "window" of related rows, and leaves the number of rows unchanged. That's the whole idea.

```sql
SELECT
    order_id,
    customer_id,
    total,
    sum(total) OVER (PARTITION BY customer_id) AS customer_lifetime_total
FROM orders;
```

Every order row stays as it was, but now also carries the customer's lifetime total, calculated over all of that customer's orders (its **partition**). No self-join, no subquery, and no `GROUP BY` throwing away the order details you still need.

## Ranking without the self-join

Ranking rows within a group used to mean joining the table to itself and counting how many rows in the same group had a bigger value. That's slow in the worst case and painful to read. `ROW_NUMBER`, `RANK` and `DENSE_RANK` replace it:

```sql
SELECT
    customer_id,
    order_id,
    total,
    RANK() OVER (PARTITION BY customer_id ORDER BY total DESC) AS spend_rank
FROM orders;
```

The three differ only in how they handle ties:

- `RANK` leaves gaps after a tie: 1, 1, 3.
- `DENSE_RANK` doesn't: 1, 1, 2.
- `ROW_NUMBER` breaks ties arbitrarily but always gives unique numbers.

That uniqueness makes `ROW_NUMBER` great for removing duplicates, one of the most common real-world uses: keep only the newest row for each key.

```sql
-- Deduplicate: keep only the most recent row per email
DELETE FROM signups
WHERE id IN (
    SELECT id FROM (
        SELECT id, ROW_NUMBER() OVER (
            PARTITION BY email ORDER BY created_at DESC
        ) AS rn
        FROM signups
    ) ranked
    WHERE rn > 1
);
```

## Running totals and moving averages: the frame

`OVER (PARTITION BY ... ORDER BY ...)` on its own gives a running total up to the current row by default. The **frame clause** lets you choose exactly which rows count, which is what you need for moving averages.

```sql
SELECT
    day,
    revenue,
    avg(revenue) OVER (
        ORDER BY day
        ROWS BETWEEN 6 PRECEDING AND CURRENT ROW
    ) AS trailing_7day_avg
FROM daily_revenue;
```

`ROWS BETWEEN 6 PRECEDING AND CURRENT ROW` means "this row and the six before it": a rolling 7-day average with no subquery, no join and no loop in your app. Use `RANGE` instead of `ROWS` when you want the frame defined by values rather than row counts. That matters when rows aren't evenly spaced, like daily data with missing days.

### LAG and LEAD: comparing a row with its neighbour

Comparing a row with the one before or after it (day-over-day change, or time between one user's events) used to need a self-join on a computed row number. Now it's one function:

```sql
SELECT
    day,
    revenue,
    revenue - LAG(revenue) OVER (ORDER BY day) AS day_over_day_change
FROM daily_revenue;
```

## Why it matters beyond saving typing

Window functions really do run better. The database sorts and partitions the data once and computes everything in that single pass, while a self-join or correlated subquery usually means repeated scans that grow with the number of rows.

Here's a handy sign: if you're writing a `GROUP BY` only to join the result back onto the ungrouped rows, that's almost certainly a window function nobody recognised yet.

## A real way this goes wrong

Someone uses `ROW_NUMBER() OVER (PARTITION BY user ORDER BY ts DESC)` to pick each user's latest row, then forgets the outer `WHERE rn = 1`. The screen still shows every row, just more slowly. Another query leaves out `PARTITION BY`, so it ranks across all users and only one user gets rank 1. `EXPLAIN` shows the whole table being sorted on every request.

The fixes: filter after ranking, partition by the thing you're grouping on, and if this is a hot path, keep a pre-computed "latest" table.

## When to use something else

Window functions aren't for walking graphs. In Postgres, `DISTINCT ON`, or a grouped `max` plus a join, is sometimes simpler. Don't run a window over a billion-row table on every page view. Use them for analytic questions (running totals, latest N, gaps between events) over data whose size you can control.
