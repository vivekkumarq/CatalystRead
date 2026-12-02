---
title: "Hunting Down N+1 Queries in JPA Before They Hunt You"
slug: "jpa-n-plus-one-queries-detection-and-fixes"
description: "Practical techniques for spotting N+1 query problems in Hibernate and JPA before they show up as a production latency incident."
publishedAt: "2025-02-25"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - JPA
  - Hibernate
  - Performance
---

The N+1 problem never shows up in code review. It hides behind a perfectly reasonable `for` loop and a lazily loaded relation, and it only becomes visible when someone loads a page with 200 rows instead of the 20 you tested with.

Catching it early is mostly about knowing where to look, and turning on the right logging.

## What's actually happening

You fetch a list of orders in one query, then loop over them calling `order.getCustomer().getName()`.

Because `customer` is loaded lazily, Hibernate runs a separate `SELECT` for each order the first time its customer is touched. Twenty orders means 21 queries instead of one or two. The ratio gets worse as your data grows, which is exactly why it survives local testing and appears in production.

It's like a shop assistant walking to the stockroom once per item on your list, instead of taking the whole list in one trip.

```java
List<Order> orders = orderRepository.findAll();
for (Order order : orders) {
    System.out.println(order.getCustomer().getName()); // triggers one SELECT per order
}
```

## Making the problem visible

The most valuable thing you can do is turn on SQL logging outside production, and actually read it while you develop, not only once something is slow:

```yaml
logging:
  level:
    org.hibernate.SQL: DEBUG
    org.hibernate.orm.jdbc.bind: TRACE
```

Better still, set a hard limit so the problem fails loudly instead of quietly slowing things down. Hibernate's `hibernate.query.fail_on_pagination_over_collection_fetch` and a statement counter in tests both help. The most reliable option is a library like `datasource-proxy`, or a simple `HibernateQueryInterceptor` in integration tests, that asserts a maximum number of queries for an endpoint.

Catching a jump from 3 queries to 23 in CI is far cheaper than catching it in a post-mortem.

## Fixing it: pick the right tool

There's no single correct fetch strategy; it depends on how the data is used.

**JOIN FETCH**, for a relation you always need and whose size is bounded:

```java
@Query("SELECT o FROM Order o JOIN FETCH o.customer WHERE o.status = :status")
List<Order> findByStatusWithCustomer(@Param("status") OrderStatus status);
```

This is ideal for single relations. On a collection it multiplies rows, and can duplicate the parent entities. Avoid `JOIN FETCH` on more than one `List` relation in the same query.

**`@EntityGraph`**, when you'd rather declare what to load next to the repository method than bury it in JPQL:

```java
@EntityGraph(attributePaths = {"customer", "lineItems"})
List<Order> findByStatus(OrderStatus status);
```

**Batch fetching**, when loading everything eagerly isn't practical but you still want N queries to shrink to a few:

```yaml
spring:
  jpa:
    properties:
      hibernate:
        default_batch_fetch_size: 25
```

With batch fetching on, Hibernate replaces N separate `SELECT ... WHERE id = ?` calls with a handful of `SELECT ... WHERE id IN (?, ?, ..., ?)` calls. It's a low-effort, low-risk win you can switch on for the whole app.

## Which fix fits

- **`JOIN FETCH`** is best when the relation is always needed and there's no big collection involved.
- **Batch fetching** is the best default safety net for the whole application, because you don't rewrite any queries.
- **`@EntityGraph`** sits in between, giving per-query control without hand-writing JPQL.

In practice, most services do well with a sensible global batch size, plus `JOIN FETCH` or `@EntityGraph` on the few hot queries where the access pattern is well understood. Treat N+1 detection like null-pointer prevention: a habit enforced by tools, not something you try to remember.

## A worked example

`Order` has a `OneToMany` list of `lines`. Calling `findAll()` and then `order.getLines().size()` in a loop runs 1 + N queries.

Fix it with a dedicated `join fetch` query, an `@EntityGraph`, or a DTO projection that selects only what the API needs. Then set `spring.jpa.open-in-view=false`, and add a test that fails when extra statements run, counted with `datasource-proxy` or p6spy.

The usual production surprise is the JSON serialiser triggering the lazy loads.

## Common mistakes

- Switching collections to `EAGER` as a "fix", which creates huge cartesian products.
- Several `join fetch`es on list relations at once, which throws Hibernate's `MultipleBagFetchException` or explodes the row count.
- Entity graphs that load the entire object graph for a simple list view.
- Pagination combined with a fetch join, which duplicates rows.
- A batch size that hides the N+1 instead of fixing it, or a global batch size that surprises a tiny relation.
- Open-session-in-view hiding lazy loads until the thread pool runs dry.

## When this is the wrong tool

For reporting queries, plain SQL or jOOQ beats fetch graphs. Caching entities to hide N+1 still costs memory. Don't switch off lazy loading globally, and don't make everything `EAGER`. For a one-off admin page, an N+1 over 20 rows is fine. GraphQL resolvers can bring N+1 back; use DataLoader, not JPA tricks. If an endpoint really just needs a few columns, write a SQL projection for that use case.
