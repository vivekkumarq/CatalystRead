---
title: "Decoupling with Spring Application Events and @EventListener"
slug: "spring-application-events-eventlistener-architecture"
description: "Using Spring's application event system to decouple side effects from core business logic, and the transactional pitfalls that come with it."
publishedAt: "2025-07-21"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Java
  - Software Architecture
  - Backend Engineering
---

A service method that places an order shouldn't also know how to send a confirmation email, update a recommendation engine, and alert a fraud-detection service.

Those are **side effects** of placing the order, not part of placing it. Spring's application events are the built-in tool for keeping that separation in the code, not just in your head.

## Publishing without knowing who's listening

The publisher only needs an `ApplicationEventPublisher` and a plain event object. It doesn't depend on any of the listeners.

```java
public record OrderPlacedEvent(Long orderId, String customerEmail, BigDecimal total) {}

@Service
public class OrderService {

    private final ApplicationEventPublisher publisher;

    @Transactional
    public Order placeOrder(OrderRequest request) {
        Order order = orderRepository.save(Order.from(request));
        publisher.publishEvent(new OrderPlacedEvent(order.getId(), request.email(), order.getTotal()));
        return order;
    }
}
```

Any number of listeners can react without `OrderService` changing at all. That's the whole point. Adding a new side effect becomes "write a new listener", instead of "edit the order service and hope nothing else in that method depends on the order things run in".

It works like a shop's announcement system: the till announces "order placed", and whoever cares (packing, email, fraud) acts on it.

```java
@Component
public class OrderNotifications {

    @EventListener
    public void sendConfirmation(OrderPlacedEvent event) {
        emailClient.sendOrderConfirmation(event.customerEmail(), event.orderId());
    }
}
```

## The transaction timing trap

By default, `@EventListener` methods run **synchronously**: on the same thread, as part of the same call as the publish. So if a transaction is active, they run inside it too.

That causes two problems for `OrderPlacedEvent`:

1. The listener runs **before** the transaction commits. The order isn't saved yet from any other connection's point of view, so a listener that reads it back may get stale or missing data.
2. If the listener throws, it can roll back the **whole** order, just because something non-critical like a notification failed.

`@TransactionalEventListener` fixes both, by waiting until the transaction reaches a chosen phase:

```java
@Component
public class OrderNotifications {

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void sendConfirmation(OrderPlacedEvent event) {
        emailClient.sendOrderConfirmation(event.customerEmail(), event.orderId());
    }
}
```

`AFTER_COMMIT` is the right phase for nearly all side effects: the listener only runs once the data is safely saved.

One catch: if there's **no** active transaction when the event is published, `@TransactionalEventListener` doesn't fire at all. Test for that explicitly if a publisher is sometimes called outside a transaction.

## Async, when the listener shouldn't block the caller

A synchronous listener still runs on the caller's thread, so a slow email provider makes placing an order slow. Adding `@Async` to `@TransactionalEventListener` moves the work off the request thread entirely.

```java
@Async
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
public void sendConfirmation(OrderPlacedEvent event) {
    emailClient.sendOrderConfirmation(event.customerEmail(), event.orderId());
}
```

This needs `@EnableAsync` and a properly configured executor. The default `SimpleAsyncTaskExecutor` creates an unlimited number of threads. That's fine for a demo, and a resource leak under real load.

## Where events stop being the right tool

Events are for side effects. They're not for running a multi-step business process where each step's success decides whether the next should happen.

If listener B failing should affect whether listener A's work counts as done, that's a workflow with a defined outcome, not a fire-and-forget notification. Model it as an explicit sequence of calls. Using events to dodge an awkward dependency between two pieces that really are tightly coupled just hides the coupling; it doesn't remove it.

## A worked example

- After commit, `OrderPlacedEvent` is published through `ApplicationEventPublisher`.
- A `@TransactionalEventListener(phase = AFTER_COMMIT)` sends the email.
- A listener that updates a read model uses `BEFORE_COMMIT`, but only if it genuinely must be part of the same transaction.
- Tests use `ApplicationEvents`, or a fake publisher.

Keep the event payload to an id plus the essentials, never a live entity.

## Common mistakes

- Listeners that throw and roll back the transaction unexpectedly, because the phase is wrong. A mail failure should never fail a payment.
- A synchronous listener making HTTP calls.
- An after-commit listener calling a remote API with no retry table, so the event is lost if the app crashes.
- Events used as a public API between JARs, with no agreed schema.
- An `@Async` listener with no error handler.
- Publishing from a thread Spring doesn't manage.
- Events that trigger each other in a circle.
- Using an event in place of a simple method call within the same class, adding mystery for nothing.

## When it's the wrong tool

For one consumer in the same module, a method call is clearer. For integration between services, use a message broker with a transactional **outbox**, not in-process events; the same applies if the listener's job is "publish to Kafka". Spring events vanish if the app crashes, so they're not an audit log. And for very high event volumes, a queue is a better fit. Use application events for decoupling inside one process, with the transaction phase chosen on purpose.
