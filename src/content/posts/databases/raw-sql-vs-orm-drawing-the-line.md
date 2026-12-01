---
title: "Raw SQL vs ORM: Where to Draw the Line"
slug: "raw-sql-vs-orm-drawing-the-line"
description: "A practical framework for deciding when an ORM query is fine and when it's time to drop down to raw SQL, with real examples of each."
publishedAt: "2025-03-31"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - SQL
  - ORM
  - Backend
  - Software Engineering
---

The "ORM or raw SQL?" debate is usually argued as a philosophy. It's really a decision you make per query, based on what that query needs to do. Most everyday create-read-update-delete work suits an ORM well. Some queries fight the ORM so hard that raw SQL is not only quicker to write but also gives the database a plan it can optimise properly. Knowing which is which up front saves you a rewrite later.

## Where the ORM is clearly right

Simple CRUD is exactly what an ORM is good at: fetch a record by id, insert a row, update a few fields, delete with a simple condition. Writing that as raw SQL buys you nothing but more code to maintain, and more risk of SQL injection if you build queries by hand instead of letting the ORM handle parameters.

```python
# This is the right level of abstraction — no reason to hand-write SQL
order = Order.objects.create(customer_id=42, total=99.50, status='pending')
order.status = 'shipped'
order.save()
```

ORMs also shine when your code works with objects and their relationships: build up a domain object, validate it, and save it as one unit. That's a different job from "run this query", and hand-writing SQL for it just re-implements what the ORM already does correctly.

## Where the ORM starts fighting you

The sign a query belongs in raw SQL is when you're chaining ORM methods to coax out a shape the query builder wasn't designed for: deeply nested aggregations, window functions, `CASE` expressions inside a `SELECT`, recursive CTEs, or multi-table joins with conditional sums.

At that point you're often writing more code, in a less familiar language (the ORM's query builder), to produce SQL you could have written directly and checked straight away with `EXPLAIN`.

```sql
-- Window function + conditional aggregation:
-- painful or impossible to express cleanly through a typical query builder
SELECT
    customer_id,
    date_trunc('month', created_at) AS month,
    sum(total) AS monthly_total,
    sum(sum(total)) OVER (
        PARTITION BY customer_id ORDER BY date_trunc('month', created_at)
    ) AS running_total
FROM orders
WHERE status = 'completed'
GROUP BY customer_id, date_trunc('month', created_at);
```

Reports and analytics are where raw SQL most often lives in an otherwise ORM-heavy codebase, because they need exactly these SQL features, which don't map well onto a tool built for loading and saving rows.

## The middle ground many teams miss

Most ORMs let you write raw SQL for one query while staying inside the framework:

- Django: `.raw()` or `connection.cursor()`
- ActiveRecord: `find_by_sql`
- Prisma: `$queryRaw`
- SQLAlchemy: `text()`

That's usually better than an all-or-nothing choice. Most of the codebase stays on the ORM's normal, well-tested path, and only the few queries that really need it drop into SQL, used sparingly and locally.

```python
# Prisma: staying in the framework's transaction and typing while using raw SQL
result = await prisma.query_raw(
    '''SELECT customer_id, sum(total) as lifetime_value
       FROM orders WHERE status = $1
       GROUP BY customer_id
       HAVING sum(total) > $2''',
    'completed', 1000
)
```

## A rule that scales

Default to the ORM for anything shaped like "fetch one thing, change it, save it", or a simple filtered list. Readability and safety win there, and performance is rarely the bottleneck.

Switch to raw SQL as soon as a query needs a feature the ORM's builder doesn't handle well, or the moment you catch yourself checking `EXPLAIN` on the ORM's generated SQL for the same query more than once. At that point, writing it directly is both less code and more honest about what you're asking the database to do.

## A real way this goes wrong

A reporting endpoint is built with loops over ORM objects because "we don't write SQL here". It times out. Then someone pastes a 200-line SQL query into the codebase with no name, no `EXPLAIN`, and filters glued in by string concatenation, and SQL injection is back.

The sensible line is: the ORM for CRUD with clear relationships; SQL for set-based reads you can `EXPLAIN`, inside a named repository function, with bound parameters and a test. Ideology in either direction is the mistake.

## When each is the wrong choice

Raw SQL is the wrong default for inserting a user row. An ORM is the wrong tool for a recursive graph walk you've already written well in SQL. Never build dynamic SQL from user-chosen column names without an allow-list. Draw the line by the shape of each query, not by your team's identity.
