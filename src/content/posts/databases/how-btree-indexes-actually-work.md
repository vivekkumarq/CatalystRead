---
title: "How B-Tree Indexes Actually Work"
slug: "how-btree-indexes-actually-work"
description: "A practical walkthrough of B-tree index internals, why they dominate relational databases, and how their structure shapes real query performance."
publishedAt: "2024-09-05"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - SQL
  - PostgreSQL
  - Performance
  - Indexing
---

Every relational database engineer has typed `CREATE INDEX` a hundred times without ever looking at what actually gets built underneath. That's fine most of the time: until a query that should take milliseconds takes seconds, and the only way to reason about why is to understand the structure the planner is walking through. Almost every general-purpose index you've created, unless you explicitly reached for something else, is a B-tree (technically a B+tree in most implementations), and its shape explains both its strengths and its blind spots.

```flow
{
 "title": "Finding one row in a B-tree",
 "metrics": [
  "Pages read"
 ],
 "nodes": {
  "root": "📖 Root: < 500 | ≥ 500@50,0",
  "l": "📖 < 250 | ≥ 250@16,50",
  "r": "📖 < 750 | ≥ 750@84,50",
  "leaf": "📒 Leaf: id 612 → row@84,100"
 },
 "steps": [
  {
   "t": "Start at the root",
   "s": "Looking for id 612. The root page says: under 500 go left, 500 and up go right.",
   "add": "root",
   "m": {
    "Pages read": "1"
   }
  },
  {
   "t": "Go down one level",
   "s": "612 is 500 or more, so follow the right pointer. This page splits the range again.",
   "go": [
    [
     "root>r: ≥ 500"
    ]
   ],
   "m": {
    "Pages read": "2"
   }
  },
  {
   "t": "Reach the leaf",
   "s": "612 is under 750, so go to that leaf. It holds the key and where the row lives.",
   "go": [
    [
     "r>leaf: < 750"
    ]
   ],
   "m": {
    "Pages read": "+3"
   }
  },
  {
   "t": "Why it stays shallow",
   "tag": "result",
   "s": "Each page holds hundreds of keys, so even a billion rows is only 4 or 5 levels deep. Leaves are linked, which makes range scans cheap too.",
   "add": "l root-l",
   "k": "A B-tree lookup reads a handful of pages, no matter how big the table gets."
  }
 ]
}
```

## The shape of the tree

A B-tree is not a binary tree with extra steps. Each node holds many keys (often hundreds, depending on key size and page size) and many children, not just two. That branching factor is the whole point: it keeps the tree shallow. A table with 10 million rows might only need a tree four or five levels deep, so a lookup means four or five page reads regardless of table size, not the `log2(n)` comparisons you'd expect from a binary tree.

In a B+tree specifically, which is what Postgres, MySQL's InnoDB, and SQL Server all use for standard indexes, only the leaf nodes store the actual row pointers: internal nodes exist purely to route the search. Leaf nodes are also linked together, left to right, which is why range scans are efficient: once you find the start of the range, you walk the linked leaves instead of re-traversing the tree from the root each time.

```sql
-- This benefits enormously from a B-tree index on created_at
-- because it becomes a leaf-to-leaf scan, not repeated root traversals
SELECT id, total
FROM orders
WHERE created_at BETWEEN '2025-01-01' AND '2025-01-31'
ORDER BY created_at;
```

## Why column order in composite indexes matters

A composite index on `(customer_id, created_at)` is a single tree keyed on the concatenation of those columns, sorted first by `customer_id`, then by `created_at` within each `customer_id`. That means the index is genuinely useful for `WHERE customer_id = ?`, for `WHERE customer_id = ? AND created_at > ?`, and for ordering within a customer, but it's nearly useless for `WHERE created_at > ?` alone, because rows for that date range are scattered across every branch of the tree. The prefix rule isn't a database quirk; it's a direct consequence of how the keys are sorted and stored.

```sql
CREATE INDEX idx_orders_customer_date
ON orders (customer_id, created_at);

-- Uses the index efficiently: leading column is present
SELECT * FROM orders WHERE customer_id = 42 AND created_at > '2025-06-01';

-- Cannot use this index for the predicate at all
SELECT * FROM orders WHERE created_at > '2025-06-01';
```

## Where B-trees stop being the right tool

B-trees excel at equality and range queries on ordered scalar data, but they're the wrong structure for other access patterns. Full-text search needs an inverted index (GIN in Postgres). Nearest-neighbor lookups on vectors need something like HNSW or IVF. Array containment queries ("does this array contain X") also want GIN, because a B-tree can't efficiently index a value that isn't a single scalar sitting in a fixed position. Reaching for a B-tree on these workloads gets you a sequential scan disguised as an index scan, which is worse than no index at all because it hides the real cost.

## Practical implications

Two things follow directly from the structure. First, maintenance cost is real: every insert or update that touches an indexed column can trigger a page split, which is why bulk-loading data is often faster with indexes dropped and rebuilt afterward rather than maintained incrementally. Second, bloat is a leaf-node problem: deleted or updated rows leave gaps that autovacuum (or an equivalent process) has to reclaim, and a heavily updated table with five indexes pays that cost on every one of them, not just the primary key. Treating the index as a tree you're actively maintaining, rather than a magic lookup table, turns both of those behaviors from mysterious slowdowns into predictable, plannable costs.

## A worked failure mode

A query filters `WHERE lower(email) = $1` while the index is on `email`. Seq scan. Someone adds 12 indexes "to be safe," every write updates all of them, and autovacuum never catches up. A leading-wildcard `LIKE '%foo'` still cannot use the btree. The failure is indexing the expression you do not write, and treating indexes as free. Index the predicate you run, include columns for index-only scans when it pays, and drop unused indexes from `pg_stat_user_indexes`.

## When this is the wrong tool

A btree is the wrong tool for full-text search, for high-cardinality JSON soup you always scan, and for columns you never filter. Do not index boolean flags that are 95% false without a partial index. Hash indexes are a niche. Understand btrees when you have range and equality lookups; pick other access methods when the query is not that.

A worked anti-pattern: the team ships the architecture, then staffs it like a toy. "How B-Tree Indexes Actually Work" needs boring operations: backups, timeouts, ownership, and a budget for the tax the idea always charges (compaction, replay, dual writes, extra latency, extra types). Unstaffed taxes come due at 2am. Put the tax in the design doc's cost section. If leadership wants the benefit without the tax, the honest answer is a smaller idea, not a heroic on-call rotation.
