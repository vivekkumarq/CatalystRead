---
title: "Enforcing Module Boundaries in Spring Boot with Spring Modulith"
slug: "spring-modulith-enforcing-module-boundaries"
description: "How Spring Modulith turns package structure into an enforced architectural boundary, catching the coupling that code review alone tends to miss."
publishedAt: "2025-11-24"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Software Architecture
  - Java
  - Backend Engineering
---

Every monolith starts with clean package boundaries. Eighteen months later, some `OrderRepository` imports `CustomerService` internals directly, because that was faster than going through the intended interface.

Nothing enforced the boundary, so it wore away one convenient shortcut at a time. Spring Modulith exists to take that job away from code review and give it to a build step that fails.

## Modules are just packages, until you verify them

Spring Modulith treats each top-level package under your main application package as a **module**. The classes at that top level are the module's public API. Everything in nested packages is treated as internal.

```
com.example.shop
├── order
│   ├── Order.java
│   ├── OrderService.java
│   └── internal
│       └── OrderRepository.java
├── customer
│   ├── Customer.java
│   ├── CustomerService.java
│   └── internal
│       └── CustomerRepository.java
```

Anything in `order.internal` is off-limits to `customer`, and vice versa. But only by convention, until you add a test that actually checks it.

```java
class ModularityTest {

    ApplicationModules modules = ApplicationModules.of(ShopApplication.class);

    @Test
    void verifiesModuleStructure() {
        modules.verify();
    }

    @Test
    void documentsModules() {
        new Documenter(modules)
                .writeDocumentation()
                .writeIndividualModulesAsPlantUml();
    }
}
```

`modules.verify()` fails the build the moment `order` reaches straight into `customer.internal.CustomerRepository` instead of going through `CustomerService`.

That one test turns "we try to keep modules separate" into a guarantee enforced in CI. It's what a linter does for code style, applied to architecture.

## Talking across modules without tight coupling

Modulith doesn't stop modules from working together. It stops them from reaching into each other's internals.

The intended way to cause effects in another module is Spring application events. One module publishes an event; other modules react to it, without depending on each other's internal types at compile time.

```java
public record OrderPlacedEvent(Long orderId, Long customerId) {}

@Service
public class OrderService {
    private final ApplicationEventPublisher publisher;

    public void placeOrder(OrderRequest request) {
        Order order = save(request);
        publisher.publishEvent(new OrderPlacedEvent(order.getId(), request.customerId()));
    }
}
```

```java
@Component
class CustomerLoyaltyListener {

    @ApplicationModuleListener
    void on(OrderPlacedEvent event) {
        loyaltyService.addPoints(event.customerId(), event.orderId());
    }
}
```

`@ApplicationModuleListener` is Modulith's own annotation. It combines `@TransactionalEventListener` and `@Async`, and plugs into Modulith's **event publication registry**: an optional log of published events, stored in a database table. It guarantees each event is delivered at least once, even if the app restarts between publishing and handling. For cross-module side effects that truly can't be lost, that guarantee is worth the extra table.

## When it's worth adopting

Spring Modulith belongs in a **modular monolith**: a single deployable where the team wants microservice-style boundaries without the operational cost of microservices.

It's most valuable for a team of real size, roughly five or more engineers in the same codebase, where informal rules like "don't reach into that package" have already started breaking down. For a small team or a simple service, it solves a coupling problem you don't have yet, and test failures will feel like friction rather than protection.

The honest signal that it's time: someone recently found a cross-module import in review that shouldn't have existed, and everyone agreed "we should catch that automatically". Modulith is that automatic check.

## A worked example

- The app has packages `order`, `inventory` and `billing`.
- Modulith verifies that `order` never touches `billing`'s internals.
- Each module's public API lives in a package like `order.api`.
- Cross-module effects use application events, handled after commit.
- CI runs `ApplicationModules.of(App.class).verify()`.

You document which cycles between modules are allowed: none.

## Common mistakes

- Dumping everything into one `service` package.
- Reflection and Spring bean wiring that slip around the package rules.
- Disabling the Modulith tests because of one violation, so a cycle quietly returns.
- A shared `util` package that becomes a dumping ground.
- Events that carry JPA entities, dragging a whole object graph across module boundaries. Pass ids, not entities.
- A multi-module Maven build that still imports implementation JARs.

## When it's the wrong tool

It's overkill for a six-class app. Modulith isn't a service mesh, and if you already have real microservices, package rules inside one repo are a different problem. It doesn't replace code review of API design. Hexagonal "ports" may overlap with modules, so pick one vocabulary. And if the team ignores the failing test, the tool is just theatre. Treat cycles as build breaks, and keep the tests on.
