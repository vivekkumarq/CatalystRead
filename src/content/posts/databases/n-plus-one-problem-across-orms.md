---
title: "The N+1 Problem Across ORMs, and How to Actually Fix It"
slug: "n-plus-one-problem-across-orms"
description: "Why the N+1 query problem keeps reappearing across every ORM, how to spot it before production does, and the fixes that actually hold up."
publishedAt: "2025-03-13"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - ORM
  - Performance
  - SQL
  - Backend
---

Every ORM, whether ActiveRecord, Django's ORM, Hibernate or Prisma, produces the same bug in the same shape. It isn't a bug in any one library. It's what naturally happens when touching a field on an object can quietly run a database query.

You loop over a list, touch a related object on each item, and each touch makes its own trip to the database. One query becomes N+1 queries. It slips through code review because the code looks like ordinary object access, not a loop full of database calls.

## What it looks like

```python
# Django, but structurally identical in every ORM
orders = Order.objects.filter(status='pending')  # 1 query
for order in orders:
    print(order.customer.name)  # 1 query per order — N additional queries
```

The code is correct and readable, and that's exactly the problem. Nothing about `order.customer.name` says "this hits the database". With 10 orders you'll never notice it locally. With 10,000 orders in production it's 10,001 round trips where one join would have done, and it shows up as a page that mysteriously gets slower as one particular list grows, not as an error.

Here's what the database actually sees:

```sql
-- One query for the list
SELECT id, customer_id, status FROM orders WHERE status = 'pending';

-- Then one of these per row in the result set above
SELECT id, name FROM customers WHERE id = 1;
SELECT id, name FROM customers WHERE id = 2;
-- ...repeated once per order, N times
```

### Why it keeps getting past reviewers

It isn't carelessness. The cause lives in a different place from the code that triggers it. The loop looks fine; you only see the problem if you already know `.customer` is **lazy-loaded** (fetched on first touch). That means reading the ORM's query log, or having been burned before.

So turn on query logging during development. Use `django-debug-toolbar`, Rails' `bullet` gem, Hibernate's `show_sql`, or simply your ORM's SQL logging. It's the single most useful habit here, because it makes the invisible obvious: a request log with 200 nearly identical queries is impossible to miss in a way the source code never is.

## The fix: load related data up front

Every mainstream ORM can fetch related data in a fixed number of extra queries instead of one per row. That's **eager loading**: usually either one extra `WHERE id IN (...)` query, or a single join.

```python
# Django: one extra query total, not one per order
orders = Order.objects.filter(status='pending').select_related('customer')
```

```ruby
# Rails: same idea, .includes issues a batched second query
Order.where(status: 'pending').includes(:customer).each do |order|
  puts order.customer.name
end
```

`select_related`, and Rails' `.includes` in its join form, produces a single SQL join. Some ORMs offer a batched mode instead: a separate `WHERE id IN (...)` query. That's better for one-to-many relations, where a join would repeat the parent row for every child. Know which one your ORM's call actually produces, because they behave very differently on large relations.

## When eager loading isn't enough

Eager-loading everything by default has its own cost: you fetch related data you never display. The approach that scales is loading relations deliberately per page. List pages load only what the list shows, detail pages load what the detail page needs, and nothing is fetched just because a relation exists on the model.

It also means N+1 bugs tend to come back whenever someone adds "just one more related field" to a template or serializer. So checking the query log belongs in the review of any change that loops over a collection, not just a one-off audit.

## Catch it before production

The lasting fix is automation, not vigilance. Tools like Rails' `bullet`, or Django linters that spot missing `select_related`, raise an alarm in development or CI the moment a lazy load happens inside a loop. That catches the problem when it's introduced, not after it has slowed a production page for months.

## A real way this goes wrong

A list page loads 50 orders, and each one lazily loads its customer and 20 line items: about 1,000 queries and a 2-second p99. The ORM dashboard looks "fine" because each query takes only 2 ms.

Someone then adds one big `join fetch`, which multiplies line items by customers and builds a 200 MB object graph in memory. That's a different disaster.

The fixes: log the number of queries per request, use batched `IN` queries or a dataloader, or write one dedicated query that does the aggregation. Fix that page. Don't switch the whole app to "always eager", which breaks other endpoints.

## When the ORM isn't the right place to fix it

If the page shouldn't be loading 50 full object graphs at all, tuning the ORM won't help; change what the page asks for. An ORM is also the wrong tool for a reporting cube. Don't "solve" N+1 by pre-loading the whole database. Use explicit queries for list endpoints, and keep the ORM for simple create-read-update-delete.
