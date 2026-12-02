---
title: "Spring Data JDBC: When JPA's Persistence Context Is the Bug"
slug: "spring-data-jdbc-when-jpa-is-too-much"
description: "Aggregate-oriented persistence without lazy-loading surprises, how to map one-to-many without Hibernate, and when you should stay on JPA anyway."
publishedAt: "2026-09-13"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - JDBC
  - JPA
  - Databases
---

JPA shines when you have a web of related entities, lazy loading, and a **persistence context** that tracks which fields changed. It also gives you N+1 queries, `LazyInitializationException` after the transaction ends, and cascade settings nobody remembers.

Spring Data JDBC takes a different approach. You load an **aggregate**, you save the aggregate, and there's no hidden session. If that sounds like Domain-Driven Design's idea of persistence, that's deliberate.

## Aggregates, not entity graphs

A `PurchaseOrder` together with its `OrderLine` rows is one aggregate: a cluster of objects that are always loaded and saved together.

You fetch it with one query, or a few explicit ones, change it in memory, and `save` writes the whole thing using a defined strategy (delete and re-insert the lines, or update rows that have ids). There's no proxy secretly querying the database when a JSON serialiser touches `getLines()`.

```java
record OrderLine(String sku, int qty) {}

@Table("orders")
class Order {
  @Id Long id;
  String customerId;
  Set<OrderLine> lines;
}

interface OrderRepository extends CrudRepository<Order, Long> {}
```

For anything tricky you'll write more SQL-shaped mappings yourself. That's the price of Hibernate no longer inventing SQL for you.

## What you give up

You lose the second-level cache, automatic dirty checking across 200 fields, the Criteria API, and "just add `@ManyToMany`". Complex reporting queries belong in `@Query` methods or jOOQ anyway, and honestly they did on JPA too.

Optimistic locking still exists (`@Version`), and so do transactions. You haven't left the database, just the ORM session.

## When to choose JDBC, JPA or MyBatis

- **Spring Data JDBC:** CRUD on clear aggregates with few relations, and a team tired of lazy loading.
- **Stay on JPA:** a large existing Hibernate model that relies on walking object graphs. Fix the fetch plans instead.
- **MyBatis or jOOQ:** when hand-tuned SQL **is** the product, as in analytics-style work.

Mixing JPA and JDBC on the **same tables** in one transaction causes races between JPA's cached view and the real database. Pick one way to write each table.

If a service only uses JPA for `findById`, plus a 400-line entity with six lazy collections, Data JDBC (or even plain `JdbcTemplate`) will cut down the runtime surprises. That's a maintainability argument, not a religion.

## What a save actually writes

Spring Data JDBC treats the aggregate root as the unit you save. On `save`, depending on the mapping:

- children without ids are inserted;
- children with ids may be updated;
- children that are **missing** are deleted.

That last point is the operational trap. Load only part of an aggregate, call `save`, and what looks like "update the header" can actually wipe the lines you never fetched.

So: load the whole aggregate, change it in memory, save it. If the aggregate is too big for that, like an order with ten thousand events, it isn't really one aggregate. Split the model, or use a separate append-only table with `JdbcTemplate`.

```java
@Transactional
public void addLine(Long orderId, String sku, int qty) {
  Order order = orders.findById(orderId).orElseThrow();
  order.lines().add(new OrderLine(sku, qty));
  orders.save(order);
}
```

There's no per-field dirty checking. Changing just `customerId` still writes the aggregate using the library's strategy. For frequently updated columns on very large rows, that cost is why people stay on JPA, or drop down to plain SQL.

## Common mistakes

- **Lazy-loading habits.** There's no lazy `OneToMany`. Model `Customer` with a `Set<Order>`, and you'll load every order just to change an email address. Link aggregates by id (`customerId`) instead.
- **Two ORMs on the same tables.** A JPA persistence context and a JDBC `save` in one request will disagree about what's in the database.
- **Missing `@Version`.** Lost updates come back. JDBC won't add optimistic locking just because Hibernate used to.
- **Generated ids and equality.** If an `OrderLine` is only identified by its database id, unsaved lines in a `Set` collapse into one. Use value equality on business keys for new lines, or use a `List` and document that duplicates are allowed.
- **Treating JDBC as "JPA-lite".** Model a web of aggregates the way JPA would, and N queries appear with no persistence context to hide them. Make one root too big, and every save rewrites all its children. Keep aggregates small, and write the joins yourself.

## When not to switch

If you already have a large Hibernate graph, custom `EntityGraph`s and Envers auditing, rewriting all that for "no session" is a year's work, not a refactor. Stay on JPA, turn on statistics, and fix the N+1s. Data JDBC is for new services, or a part of the system you can redraw as aggregates.

Reporting queries that join five tables never belonged in either kind of repository. They belong in SQL.

## Checklist

- Aggregate boundaries are documented, and links between aggregates are ids.
- No `save` after loading only some of an aggregate's children.
- `@Version` on roots that several users edit at once.
- One write stack per table.
