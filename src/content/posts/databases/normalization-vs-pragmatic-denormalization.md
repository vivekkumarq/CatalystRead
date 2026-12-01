---
title: "Normalization vs Pragmatic Denormalization"
slug: "normalization-vs-pragmatic-denormalization"
description: "When strict normalization protects you, when it just adds joins, and how to denormalize deliberately instead of by accident."
publishedAt: "2025-01-06"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - SQL
  - Data Modeling
  - Performance
  - Schema Design
---

**Normalisation** means storing each fact in exactly one place and joining tables to bring facts together. It's taught as a correctness rule and then, once learned, often treated as a religion: every fact in one place, joins everywhere, no exceptions.

That's the right **default**, but it's a default, not a law. If you know exactly which rule you're breaking and why, you can break it on purpose instead of by accident.

## What normalisation actually gives you

Third normal form boils down to one practical promise: updating a fact means touching **one** row.

Copy a customer's name into every order row, and a name change becomes an update across every past order instead of one row in `customers`. That isn't a speed issue; it's a correctness issue. Those copies will drift apart the moment any code path forgets to update all of them, and then your data is quietly wrong.

```sql
-- Normalized: one source of truth for the customer's current name
SELECT o.id, o.total, c.name
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.id = 501;
```

## When joins really start to hurt

The genuine case for **denormalising** (deliberately copying data) is a read path that joins several tables very often, needs to be fast, and reads data that rarely changes compared with how often it's read. Think of a category name shown on every product listing, or an author's name shown on every post in a feed.

Joins aren't slow by nature. A well-indexed join on small tables is often faster than people assume. The real triggers are:

- the number of joins multiplying, like five tables joined to draw one row;
- one side of the join being huge and impossible to index for this query;
- a query running at such volume that a few extra milliseconds per join add up to a real latency problem.

## Denormalising on purpose

The disciplined way keeps the normalised tables as the source of truth. The copy is treated as a derived, rebuildable cache, not a second source of facts that's updated separately.

```sql
ALTER TABLE orders ADD COLUMN customer_name_snapshot text;

-- Populate and keep in sync via trigger, not scattered application code
CREATE OR REPLACE FUNCTION sync_customer_name_snapshot()
RETURNS trigger AS $$
BEGIN
  UPDATE orders SET customer_name_snapshot = NEW.name
  WHERE customer_id = NEW.id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

There's a twist here, though. For a past order, you might actually **want** the copy to stay as it was. The name on an old invoice should show the name at the time of purchase, not keep changing forever. So there are two different things that look identical in the schema:

- a **snapshot**, frozen at a point in time;
- a **live cache**, kept in sync.

Make the difference obvious in the column name and the code. Mixing the two up is where most "denormalisation bugs" really come from.

## A practical rule of thumb

Normalise by default. Only denormalise a particular column or table once you can point to three things:

1. the actual query that's slow;
2. the actual join that's expensive at your real data volume;
3. how the copy will stay correct: a trigger, a write-through in the application, or an agreed delay handled by a background job.

Denormalising across the board up front, before you know any of that, usually gives you sync bugs and no measured benefit.

## A real way this goes wrong

An orders table stores `customer_email` copied from the users table. Users change their email, and receipts go to old addresses. A trigger "was going to be added later".

The opposite mistake happens too: a five-table join on every view of a busy page, when the shipping address should simply have been copied onto the order at purchase time. It must never change anyway.

Both mistakes come from the same confusion: copying facts that change without a plan to update them, or joining live data for facts that should be frozen. Snapshot what must freeze, join what must stay current, and write down which is which.

## When each is the wrong choice

Strict normalisation is the wrong tool for a high-volume read model you can rebuild from scratch. Denormalisation is the wrong tool for the source of truth for balances. Don't cache joins in the write path without a way to rebuild them. Normalise by default; when you denormalise, give the copy an owner and a refresh plan.
