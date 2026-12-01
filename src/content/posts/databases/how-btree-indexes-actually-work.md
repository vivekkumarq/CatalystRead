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

Most of us have typed `CREATE INDEX` a hundred times without ever looking at what gets built. That's fine until a query that should take milliseconds takes seconds. Then the only way to understand why is to know the structure the database is walking through.

Unless you deliberately asked for something else, almost every index you've created is a **B-tree** (strictly, a B+tree in most databases). Its shape explains both what it's great at and where it falls down.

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

A B-tree isn't a binary tree with extra steps. Each node holds **many** keys, often hundreds depending on key and page size, and points to many children, not just two. That wide branching is the whole point: it keeps the tree shallow.

A table with 10 million rows might need a tree only four or five levels deep. So a lookup reads four or five pages, whatever the table size, instead of the dozens of comparisons a binary tree would need.

Postgres, MySQL's InnoDB and SQL Server all use the B+tree version for normal indexes. Two details matter:

- Only the **leaf** nodes (the bottom level) point to actual rows. The nodes above them just guide the search, like signposts.
- The leaves are linked to each other, left to right.

That second detail is why range queries are fast. Once you find where the range starts, you walk along the linked leaves instead of climbing back up to the root for every row.

```sql
-- This benefits enormously from a B-tree index on created_at
-- because it becomes a leaf-to-leaf scan, not repeated root traversals
SELECT id, total
FROM orders
WHERE created_at BETWEEN '2025-01-01' AND '2025-01-31'
ORDER BY created_at;
```

## Why column order matters in a multi-column index

An index on `(customer_id, created_at)` is one tree, sorted first by `customer_id`, then by `created_at` within each customer. It's like a phone book sorted by surname, then first name.

So it's useful for `WHERE customer_id = ?`, for `WHERE customer_id = ? AND created_at > ?`, and for sorting one customer's orders by date. But it's nearly useless for `WHERE created_at > ?` on its own, because matching rows are scattered across every customer's section of the tree, just as a phone book doesn't help you find everyone named "Rahul".

This "leftmost prefix" rule isn't a database quirk; it follows directly from how the keys are sorted.

```sql
CREATE INDEX idx_orders_customer_date
ON orders (customer_id, created_at);

-- Uses the index efficiently: leading column is present
SELECT * FROM orders WHERE customer_id = 42 AND created_at > '2025-06-01';

-- Cannot use this index for the predicate at all
SELECT * FROM orders WHERE created_at > '2025-06-01';
```

## Where B-trees are the wrong tool

B-trees are excellent for "equals" and "between" queries on ordinary sortable values. They're the wrong structure for other kinds of question:

- **Full-text search** needs an inverted index (GIN in Postgres).
- **Nearest-neighbour search on vectors** needs something like HNSW or IVF.
- **"Does this array contain X?"** also wants GIN, because a B-tree can't index a value that isn't a single item in a fixed position.

Forcing a B-tree onto these gives you what amounts to a full scan dressed up as an index scan. That's worse than no index, because it hides the real cost.

## What this means day to day

Two practical things follow from the structure.

**Indexes cost something on every write.** Each insert or update that touches an indexed column may have to split a page. That's why big bulk loads are often faster if you drop the indexes, load, and rebuild them afterwards.

**Bloat lives in the leaves.** Deleted or updated rows leave gaps that autovacuum, or your database's equivalent, has to clean up. A busy table with five indexes pays that cost on all five, not just the primary key.

Think of an index as a tree you're constantly maintaining, not a magic lookup table, and both of these turn from mysterious slowdowns into costs you can plan for.

## A real way this goes wrong

A query filters on `WHERE lower(email) = $1`, but the index is on `email`, so the database scans the whole table. Someone adds 12 indexes "to be safe", every write now updates all twelve, and autovacuum can't keep up. And `LIKE '%foo'`, with the wildcard at the start, still can't use a B-tree.

The fixes: index the exact expression you query (here, `lower(email)`), include extra columns when an index-only scan is worth it, and drop indexes that `pg_stat_user_indexes` shows are never used.

## When not to reach for a B-tree

Don't use one for full-text search, for messy JSON you always scan anyway, or for columns you never filter on. Don't index a true/false flag that's 95% false without making it a partial index. Hash indexes are a niche tool. B-trees are the answer when your queries are "equals" and "range" lookups; for anything else, pick a different kind of index.
