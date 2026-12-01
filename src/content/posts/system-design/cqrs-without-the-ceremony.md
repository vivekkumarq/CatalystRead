---
title: "CQRS Without the Ceremony"
slug: "cqrs-without-the-ceremony"
description: "CQRS doesn't require event sourcing or a second database. A minimal, practical version of the pattern and when to reach for more."
publishedAt: "2025-04-28"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Software Architecture
  - Scalability
  - Databases
---

**CQRS** stands for Command Query Responsibility Segregation. It's usually introduced in its heaviest form, with separate databases, event sourcing, message buses and data that's briefly out of date, and teams decide it isn't for them. The core idea is much smaller: use one model for **changing** data and a different one for **reading** it, and let each be good at its own job.

## The small version

You don't need two databases to get most of the benefit. The smallest useful split is two code paths over the same tables. **Commands** (changes) go through a service layer that checks the business rules and writes small, validated updates. **Queries** (reads) go through a separate path, even plain SQL that joins whatever the screen needs, and never touch the write side's classes.

```java
// Command side: enforces invariants, one write per call
public class PlaceOrderCommandHandler {
    public OrderId handle(PlaceOrderCommand cmd) {
        var order = Order.create(cmd.customerId(), cmd.items());
        orderRepository.save(order);
        return order.id();
    }
}

// Query side: shaped for the screen, bypasses the domain model
public class OrderSummaryQuery {
    public List<OrderSummaryRow> forCustomer(CustomerId id) {
        return jdbcTemplate.query(
            "SELECT o.id, o.status, o.total, c.name FROM orders o " +
            "JOIN customers c ON c.id = o.customer_id WHERE o.customer_id = ?",
            id
        );
    }
}
```

The write side stays strict and full of rules. The read side stops fighting those rules just to fill a dashboard, because it never uses them.

## Why reads want a different shape

Your write-side objects are built around keeping data correct. An `Order` makes sure its total matches its line items and that it can't ship before payment clears.

Screens almost never want that. They want a flat, joined view across several things at once: this customer's orders, plus shipping status, plus loyalty points. If one model has to do both jobs, either it fills up with display helpers that have nothing to do with correctness, or the read side ends up running dozens of small queries (the N+1 problem) walking object graphs built for something else.

## When to add a second store

The full version, a separate read database updated in the background from events or change data capture, is only worth its cost when reads and writes really get in each other's way. Either reads vastly outnumber writes, or the read side needs a completely different kind of storage: a search index, a graph database, or a wide pre-joined table.

| Signal | Response |
| ------ | -------- |
| Reads and writes just want different shapes | Split code paths, same database |
| Read load is starving write throughput | Read replica or dedicated read store |
| Read model needs a different engine (search, graph, OLAP) | Async projection via events/CDC |

## The real cost

The moment you add a second store that's updated in the background, reads can lag behind writes, by milliseconds or by seconds. Every screen using that store has to cope, or you need a way to send "show me what I just saved" requests back to the main database.

That lag is the real price of CQRS, not the plumbing. Split things when reads and writes are visibly fighting, not because a conference talk made event buses sound inevitable.

## A worked example

Writes go to the `orders` table. A read table, `order_list_item`, is updated in the same transaction, or through a reliable outbox. The order list API reads only that table, which already has exactly the columns the screen needs, with no joins across six write tables. You haven't bought an event store or a message bus. Writing to two places without a transaction is not allowed.

The test: create an order, commit it, and check the list endpoint shows it.

## Common mistakes

- Two databases kept in sync without an outbox, so they drift apart.
- Showing data that lags behind as if it were exact, for example during checkout.
- Copying the whole write model into a "read model" that adds nothing.
- Syncing a read model with a nightly batch job for a screen people use interactively.
- Separate teams for commands and queries on what is really a simple admin app.
- Splitting into microservices just because CQRS was on a slide.
- Splitting on day one of a simple app, then users can't see their own changes, and there's no way to rebuild the read side.

## When it's the wrong tool

For most apps, one Postgres database with a SQL view is enough. A three-table app or a to-do list doesn't need CQRS. If you need reporting, a data warehouse beats a second transactional model. Don't use CQRS to avoid learning about indexes. When reads and writes have the same shape and the same speed needs, one model wins.

Event sourcing is a separate, heavier choice; you don't have to take both together. Use a read model when the shape of your queries is fighting the shape of your writes, and when you do, decide how much lag is acceptable and how you'll rebuild it.
