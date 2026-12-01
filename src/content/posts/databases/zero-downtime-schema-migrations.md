---
title: "Zero-Downtime Schema Migrations in Production"
slug: "zero-downtime-schema-migrations"
description: "Techniques for adding columns, changing types, and backfilling data on a live table without locking it or breaking the app mid-deploy."
publishedAt: "2025-02-25"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - SQL
  - Migrations
  - PostgreSQL
  - DevOps
---

The migration that takes production down is rarely the one that looks scary. It's the routine `ALTER TABLE` someone has run a hundred times on staging, against a table that happens to be a hundred times bigger in production. It takes a lock that blocks every read and write until it finishes.

Doing migrations without downtime is mostly about knowing which operations take which locks, and arranging your changes to avoid the expensive ones.

## Not every ALTER TABLE costs the same

Some changes are quick. Adding a column with no default, or with a constant default, only updates the table's description (the **catalog**) and holds a lock for a moment. Since version 11, Postgres no longer rewrites the table for a constant default.

Others are slow. Adding `NOT NULL`, changing a column's type, or adding a default that has to be computed for each row can force Postgres to check or rewrite every row while holding an **exclusive lock**. On a big table, that's minutes when nobody can use it.

```sql
-- Fast in modern Postgres: catalog-only change, no table rewrite
ALTER TABLE orders ADD COLUMN priority int DEFAULT 0;

-- Slow: requires validating every existing row under an exclusive lock
ALTER TABLE orders ALTER COLUMN customer_id SET NOT NULL;
```

## The safe way to add NOT NULL: add first, check later

Postgres lets you add a constraint and check existing rows as two separate steps, and that split is what keeps the table usable:

- `NOT VALID` adds the constraint straight away with only a brief lock. It applies to all new writes from then on.
- `VALIDATE CONSTRAINT` then checks the existing rows, using a lock that still allows normal reads and writes.

```sql
ALTER TABLE orders
    ADD CONSTRAINT orders_customer_id_not_null
    CHECK (customer_id IS NOT NULL) NOT VALID;

-- Runs without blocking concurrent reads/writes, just slower
ALTER TABLE orders VALIDATE CONSTRAINT orders_customer_id_not_null;
```

The same two-step approach works for foreign keys, the other common source of surprise multi-minute locks.

## Changing a column's type without a rewrite

Changing `int` to `bigint` sounds small, but Postgres has to rewrite every row. The workaround:

1. Add a new column of the new type.
2. Copy data into it in small batches, so each batch locks only briefly and other work can carry on in between.
3. Keep both columns in sync with a trigger while this runs.
4. When the copy is done and checked, swap the names in one quick, metadata-only step.

```sql
ALTER TABLE orders ADD COLUMN id_new bigint;

-- Backfill in batches, not one giant UPDATE
UPDATE orders SET id_new = id
WHERE id BETWEEN 1 AND 10000 AND id_new IS NULL;
-- repeat in batches...

-- Once fully backfilled and verified, swap names in a fast transaction
BEGIN;
ALTER TABLE orders RENAME COLUMN id TO id_old;
ALTER TABLE orders RENAME COLUMN id_new TO id;
COMMIT;
```

### Indexes: always CONCURRENTLY

A plain `CREATE INDEX` blocks writes to the table for as long as the build runs, which can be a long time on a big table. `CREATE INDEX CONCURRENTLY` builds it without blocking writes. It takes about twice as long, and if it fails partway it leaves an invalid index behind that you have to drop and retry.

```sql
CREATE INDEX CONCURRENTLY idx_orders_priority ON orders (priority);
```

## The other half: deploy order

The other half of zero-downtime migrations isn't SQL at all. During a rolling deploy, old code and new code run side by side, and both must work with whichever schema is live at that moment.

So changes go in stages, often called **expand and contract**:

1. **Expand.** Add the new thing, like a nullable column, and fill it in.
2. **Middle deploy.** The app writes to both the old and the new.
3. **Switch reads** to the new column.
4. **Contract.** Drop the old column in a final deploy, once nothing uses it.

Doing the rename or drop in the same deploy as the code change turns an otherwise safe migration into a rolling-deploy outage anyway.

## A real way this goes wrong

A migration runs `ALTER TABLE ... ADD COLUMN ... DEFAULT <some expression>` on a 200-million-row table. It rewrites the table under an exclusive lock, and checkouts stop. Another migration drops a column that the still-running old version of the app reads, so those requests fail with 500 errors. The expand-and-contract steps were skipped.

The fix is to stop treating migrations like local development: add nullable columns, fill in batches, write to both, switch reads, and drop only after the last old version is gone. Rehearse on a copy of the database that's as big as production.

## When this is more than you need

For an internal tool that has a maintenance window, all this care is overkill. Don't leave double-writes in place forever. And if your Postgres version can add a default without rewriting, use that instead of the workaround. Use expand and contract when you have a real uptime promise and rolling deploys.
