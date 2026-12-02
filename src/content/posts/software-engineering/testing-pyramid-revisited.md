---
title: "The Testing Pyramid, Revisited"
slug: "testing-pyramid-revisited"
description: "The testing pyramid was always a proxy for a cost trade-off, here's the trade-off itself, and when the pyramid's shape doesn't apply."
publishedAt: "2025-12-13"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Software Engineering
  - Testing
  - Engineering Practices
  - DevOps
---

The **testing pyramid** says: many unit tests, fewer integration tests, and only a few end-to-end tests. It's old enough that it's taught as received wisdom rather than argued for, and that's how it ends up misapplied.

The shape was never the point. It was a stand-in for a cost trade-off, and it's worth stating that trade-off directly.

## The trade-off behind the shape

Each layer trades speed and isolation for realism:

| Layer | Speed | What it actually verifies | Failure signal |
| ----- | ----- | -------------------------- | --------------- |
| Unit | Milliseconds | One function/class in isolation | Precise: points at the exact broken logic |
| Integration | Seconds | Components wired together (real DB, no network) | Points at a boundary, not a line |
| End-to-end | Minutes | The full system as a user experiences it | Points at "something's wrong," rarely where |

"More unit tests than integration tests, and more integration than end-to-end" isn't a rule. It's what naturally happens when you want fast feedback and precise failure messages by default, and keep the slow, vague but very realistic layer for what only it can catch: real network behaviour, real browser rendering, and contracts between services on real infrastructure.

## Where the pyramid gets misapplied

The real failure isn't having "too few" of one layer against some ratio. It's applying the pyramid's shape to code where the trade-off doesn't hold.

Take a thin controller that does nothing except call three well-tested services and glue their results together. Ten unit tests that mock each service give you very little. The real risk in that class is the **wiring**, and mocking away every collaborator specifically hides wiring bugs.

That code needs an integration test, even though the pyramid's shape would push you towards "more unit tests".

```java
// Heavily mocked unit test: passes even if the wiring is wrong
@Test
void checkout_callsServicesInOrder() {
    when(paymentService.charge(any())).thenReturn(success());
    when(inventoryService.reserve(any())).thenReturn(success());
    checkoutController.process(order);
    verify(paymentService).charge(order);
    verify(inventoryService).reserve(order);
    // never actually exercises a real integration failure mode
}
```

## The testing trophy, and why it doesn't replace the pyramid either

A newer idea, the **testing trophy**, argues that integration tests should be the *largest* layer for typical web apps. Modern component and API-level testing tools make integration-style tests nearly as fast as unit tests, and they catch real wiring bugs that unit tests miss.

That's a sensible adjustment for apps that are mostly orchestration and thin logic, which describes a lot of CRUD-style web backends.

It's a poor fit for code with genuinely complex, branch-heavy business logic, like a pricing engine or a scheduling algorithm. There, the fast, precise failure signal of a unit test is worth more than the trophy suggests. That logic has a huge number of cases, and only unit-test speed makes covering them practical.

## The actual rule

Neither shape is the rule. The rule sits underneath both:

**Put the fastest, most precise test at the layer that actually carries the risk for *this* piece of code.** Don't let a diagram replace that judgment.

A codebase can, and often should, have some areas that lean pyramid and others that lean trophy at the same time. It depends on where the logic lives: packed into a function, or packed into the wiring between simple functions.

## An example

- Lots of unit tests for the tax maths.
- Fewer contract tests, run against recorded HTTP responses.
- A handful of Playwright journeys for checkout.
- You delete a 3-minute end-to-end test that only duplicated a unit test.

Contract tests catch a renamed field. End-to-end tests catch a missing button.

## Common mistakes

- **The "ice cream cone"**: almost all end-to-end tests, and few unit tests.
- **Skipping unit tests** because "we mock everything" in end-to-end.
- **Flaky end-to-end tests as the only gate.** People learn to ignore CI.
- **90% coverage that's all getters.**
- **Testing the mock**: unit tests that mock the database so thoroughly they only test the mocks.
- **Using the pyramid as an excuse** to skip integration tests for SQL.
- **The same assertion at three layers.**

The root mistake is following a diagram instead of finding the bottleneck. Use fast tests for logic, a few contract tests against real dependencies, and sparse UI tests for key user journeys.

## When the pyramid is the wrong argument

- It's never a reason not to test a migration.
- For hardware and firmware, the costs may be reversed.
- Highly visual products need more UI tests.
- If your units are trivial and the product is mostly wiring, being integration-heavy is honest.
- Don't use the pyramid to argue QA away.
- "Pyramids" made only of snapshots are a different failure.
- If a contract test would catch the bug, don't argue about pyramid shape.
- Don't delete checkout UI tests just to look modern.

Shape your tests to your risks. And check the real constraints before borrowing someone else's answer: if they're guesses, run a small spike first.
