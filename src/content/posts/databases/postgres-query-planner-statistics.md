---
title: "Postgres Query Planner Statistics: What ANALYZE Is Actually For"
slug: "postgres-query-planner-statistics"
description: "How pg_statistic, n_distinct, most-common values, and correlation drive join order, and the incidents that start with a stale ANALYZE."
publishedAt: "2026-08-03"
category: "Databases"
tags:
  - Databases
  - PostgreSQL
  - Query Planning
  - Performance
sources:
  - title: "PostgreSQL documentation: Planner Statistics"
    publisher: "PostgreSQL Global Development Group"
    url: "https://www.postgresql.org/docs/current/planner-stats.html"
  - title: "Row Estimation Examples"
    publisher: "PostgreSQL documentation"
    url: "https://www.postgresql.org/docs/current/row-estimation-examples.html"
---

Postgres doesn't use an index just because one exists. Its **planner**, the part that decides how to run your query, estimates **how many rows** each condition will match, how expensive each way of reading the data is, and which join order will blow up least.

Those estimates come from **statistics** gathered by `ANALYZE`, which autovacuum also runs. When the statistics are wrong, you get things like a nested loop over two million rows that `EXPLAIN` predicted would be 40.

## What the planner actually knows

For each column, Postgres stores in `pg_statistic`:

- a **histogram** of value ranges;
- a list of **most common values** (MCVs) and how often each appears;
- **n_distinct**, roughly how many different values there are;
- the fraction of NULLs;
- **correlation**, meaning how closely the physical order of rows on disk matches the column's sorted order.

Correlation matters a lot. If rows are stored roughly in index order, an index scan plus fetching rows is cheap. If they were inserted randomly, the same plan means jumping all over the disk, and the planner accounts for that.

How it estimates depends on the condition:

- For `status = 'open'`, if `'open'` is in the most-common list, Postgres uses its recorded frequency. If not, it estimates from the histogram.
- `LIKE 'foo%'` gets a different kind of guess.
- For `jsonb` containment, the default statistics are often weak unless you add **extended statistics** (`CREATE STATISTICS`) on columns that are related.

```sql
ANALYZE orders;
SELECT attname, n_distinct, correlation
FROM pg_stats WHERE tablename = 'orders';
```

An `n_distinct` of `-1` means "every value is unique". A wrong `n_distinct` after a bulk load is a classic cause of joins blowing up: Postgres thinks `user_id` has 200 different values when it really has two million.

## Autovacuum's analyze isn't a guarantee

Autovacuum runs analyze once enough of a table has changed. But a table that grows all at once, say by copying a partition or a one-off import, can sit with empty statistics (`reltuples` near zero) until someone runs `ANALYZE` by hand. The planner then falls back to defaults that assume the table is tiny.

`EXPLAIN (ANALYZE, BUFFERS)` catches this immediately: estimated rows 1, actual rows 8,000,000.

For joins like `a.id = b.a_id`, the estimate uses the distinct counts on both sides. The planner also assumes columns are independent, which fails when they're related: `country` and `postal_code`, for example. Extended statistics with `ndistinct` and `dependencies` exist for exactly that case. Adding a multi-column index without extended statistics still leaves the filter estimates wrong.

## Settings to use sparingly

- **`default_statistics_target`** (default 100) controls how detailed histograms and common-value lists are. Raising it for one skewed column (`ALTER TABLE ... ALTER COLUMN ... SET STATISTICS`) helps. It makes `ANALYZE` slower and statistics bigger, so don't set it to 10,000 globally on a huge cluster without measuring.
- **`random_page_cost`** versus **`seq_page_cost`** tells the planner how fast your storage is. On NVMe SSDs, leaving `random_page_cost` at the old default of 4 makes index reads look more expensive than they are. On a spinning-disk reporting replica, 4 may still be right.

When a plan suddenly gets worse after a version upgrade or a change in your data, look at `pg_stats` before rewriting any SQL. Many "optimiser bugs" are really stale or missing statistics. `CREATE STATISTICS` plus a targeted `ANALYZE` is much cheaper than building a habit of query hints, which Postgres barely supports anyway.

Read the documentation on row estimation once. Then make "run `ANALYZE` after bulk loads" a step in your migrations, not something you hope happens. The planner is only as accurate as its last sample.
