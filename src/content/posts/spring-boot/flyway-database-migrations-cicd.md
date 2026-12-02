---
title: "Database Migrations with Flyway in a CI/CD Pipeline"
slug: "flyway-database-migrations-cicd"
description: "Practical rules for writing Flyway migrations that survive a real CI/CD pipeline, including rollback strategy and how to handle schema drift across environments."
publishedAt: "2025-08-22"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Flyway
  - DevOps
  - Databases
---

Flyway's core idea is simple. Every change to the database schema is a numbered SQL file that never changes once written. Flyway applies the files in order, and records them in a table, so it always knows exactly what state a database is in.

The idea is simple. The discipline needed to make it work reliably across a team and a CI/CD pipeline is where the real engineering happens.

## The one rule that matters most

Once a migration has run on any **shared** environment, it must never change.

Editing `V12__add_customer_index.sql` after it has run anywhere except your own laptop is the most common way to break a team's migrations. Flyway stores a **checksum** of every applied file. If the file changes, the checksums don't match on the next deploy, and the application refuses to start, usually at the worst possible moment.

```sql
-- V12__add_customer_index.sql
CREATE INDEX CONCURRENTLY idx_customer_email ON customers (email);
```

```sql
-- V13__add_customer_status_column.sql
ALTER TABLE customers ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE';
```

If a migration needs changing after review, but before it's merged to a shared branch, edit it freely. Once it's merged, the only safe move is a **new** migration that corrects the old one. It's like a ledger written in pen: you don't rub out a line, you add a correcting entry.

## Wiring it into CI/CD without surprises

Your pipeline should test migrations against a real database before they reach any shared environment, instead of relying on `ddl-auto` or luck. A common pattern:

1. Start a throwaway Postgres container in CI.
2. Run `flyway migrate` against it.
3. Run the app's integration tests against that freshly migrated schema.

```yaml
# application.yml
spring:
  flyway:
    enabled: true
    baseline-on-migrate: true
    locations: classpath:db/migration
  jpa:
    hibernate:
      ddl-auto: validate
```

`ddl-auto: validate` makes Hibernate check your entity mappings against the real schema at start-up, and fail loudly if they've drifted apart. Never use `update` or `create` outside local development; they quietly generate DDL nobody reviewed. Flyway owns schema changes, and Hibernate only checks against them.

`baseline-on-migrate: true` matters for any long-lived database, such as staging or production, that already has tables Flyway didn't create. It lets Flyway record a starting version instead of failing on objects it doesn't recognise.

## Changes that don't break running code

During a rolling deploy, new instances start while old ones are still serving traffic. A migration that changes the schema **and** needs the new code at the same time will break the old instances mid-rollout.

The standard technique, often called **expand and contract**, splits one breaking change into several safe ones across several deploys:

1. **Add** the new column as nullable, and deploy code that writes to both the old and new columns.
2. **Backfill** existing rows in a separate migration, in batches for big tables.
3. **Deploy** code that reads only from the new column.
4. **Drop** the old column in a later migration, once you're sure nothing depends on it.

```sql
-- V20__add_shipping_address_json.sql
ALTER TABLE orders ADD COLUMN shipping_address_json JSONB;
```

```sql
-- V21__backfill_shipping_address_json.sql
UPDATE orders
SET shipping_address_json = jsonb_build_object('line1', shipping_line1, 'city', shipping_city)
WHERE shipping_address_json IS NULL;
```

It's slower than one migration. But it's the difference between a deploy nobody notices and an incident where half your servers throw errors, because they're running old code against a schema that has already moved on.

## Flyway can't undo: plan for that

Open-source Flyway has no built-in "undo" for an applied migration; only the paid Teams edition has undo migrations. So in practice, rollback is **forward-only**. If `V14` causes a problem, you ship `V15` to fix it, rather than trying to reverse `V14` in place.

Keeping migrations small, single-purpose, and reviewed as carefully as application code is what makes forward-only rollback bearable instead of terrifying.

## A real way this goes wrong

Migrations run from whichever replica starts first during a deploy. Two pods apply them at once, and the checksums diverge. Someone runs `flyway repair` in production just to silence the error. A destructive `DROP` ships on a Friday. And CI never migrates a throwaway database, so none of this is caught early.

The fix:

- run migrations from **one** dedicated job;
- check checksums in CI;
- use expand and contract;
- never `repair` away a real drift without understanding it.

## When it's the wrong setup

Running Flyway from every pod is the wrong topology. Auto-migrating production from a developer's laptop is worse. Don't backfill millions of rows in a single migration transaction. Run Flyway (or Liquibase) as a gated process with a single writer.
