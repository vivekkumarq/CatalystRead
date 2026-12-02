---
title: "SOLID Principles Without the Strawmen"
slug: "solid-principles-practical-guide"
description: "What each SOLID principle actually asks of your code, shown with realistic examples instead of Animal-extends-Dog toys."
publishedAt: "2026-07-02"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Design Patterns
  - Software Architecture
  - Java
  - Clean Code
---

SOLID has a reputation problem. It's usually taught with toy class hierarchies and absolute rules, then dismissed as enterprise ceremony.

Underneath the acronym, though, are five specific observations about **why code becomes hard to change**. Here they are in practical terms.

## S: Single Responsibility

The useful version isn't "a class should do one thing". It's **"a module should have one reason to change."** Responsibility is about *who asks for changes*, not how many lines there are.

```java
public class InvoiceService {
    public Invoice create(Order order) { /* pricing rules  — product team */ }
    public String renderPdf(Invoice invoice) { /* layout — design team */ }
    public void submitToTaxAuthority(Invoice invoice) { /* compliance — legal */ }
}
```

Here, three different groups (product, design and legal) can each force a change to this one class. Splitting it isn't about looks. It separates each stream of changes, limits how much one change can break, and makes tests more focused.

## O: Open/Closed

**Open for extension, closed for modification** means: adding a *new case* shouldn't require editing every place that handles the existing cases. Its enemy is the ever-growing switch statement:

```java
public BigDecimal shippingCost(Order order) {
    return switch (order.carrier()) {
        case DHL -> dhlRates.calculate(order);
        case FEDEX -> fedexRates.calculate(order);
        // every new carrier edits this method, and the five like it
    };
}
```

- **When the cases keep multiplying**, flip it around: a `Carrier` interface, one implementation per carrier, found through a registry or dependency injection.
- **When the cases are few and stable**, the switch is *fine*. Sealed types plus exhaustive switches are a perfectly good modern answer.

The principle tells you what the trade-off is. It doesn't ban `if` statements.

## L: Liskov Substitution

A subtype must keep the *promises* of its parent type, not just match its method signatures.

Any override that throws `UnsupportedOperationException`, silently ignores its input, or demands stricter inputs breaks callers that were written against the parent's contract.

The classic real-world example is inheriting just for convenience: extending a collection to "borrow" its methods, then throwing errors on the changes you didn't want to support. **Composition** (wrapping the object instead of extending it) avoids the broken promise entirely.

## I: Interface Segregation

Fat interfaces cause two problems:

- implementers must deal with methods their callers never use, and
- callers depend on changes to methods they never call.

```java
// Before: every consumer sees everything
public interface UserStore {
    User findById(String id);
    void save(User user);
    void recalculateRecommendations(String id);
    byte[] exportGdprArchive(String id);
}
```

Look at the callers, and the natural splits appear. The signup flow needs `save`, the profile page needs `findById`, and the batch job needs the export. Three small interfaces (which one class can still implement together) mean each caller depends on exactly what it uses.

## D: Dependency Inversion

High-level business rules shouldn't import low-level details. Both should meet at an abstraction **owned by the business side**.

That ownership is the part people skip. Here's what the right direction looks like:

- `OrderService` depends on a `PaymentGateway` interface,
- that interface is defined *in the orders package*,
- a Stripe adapter in an infrastructure package implements it.

The domain defines the contract, and the detail conforms to it. This is also what makes hexagonal ("ports and adapters") architecture work: it's dependency inversion applied at the package level.

## Using SOLID like an adult

- **These are diagnostics, not commandments.** Reach for them when a change *hurts*, to name why.
- **Premature abstraction costs as much as premature optimization.** Duplicate first, and abstract when the second reason to change shows up.
- **The principles reinforce each other.** Most "single responsibility violations" are also interface segregation violations, waiting for a caller to expose them.

The acronym is easy to remember. The underlying question is better: *when the requirements change next month, how many files will fight back?*

## Quick examples

- **SRP:** a class that both parses CSV and emails finance gets split in two.
- **OCP:** new tax rules become strategy objects, not a 40-branch `if`.
- **LSP:** don't make `Square` extend `Rectangle` if setting the width breaks the square.
- **ISP:** clients don't depend on a 30-method "god" interface.
- **DIP:** the domain depends on a `Payments` interface, and Stripe is an adapter.

Apply one principle to a real PR. Don't run a five-point checklist on a simple data object.

## Common mistakes

- 15 interfaces for one implementation.
- Using SOLID as a reason to avoid a switch on a sealed type.
- An interface in the same file that will never have a second implementation.
- Using single responsibility to split up one cohesive transaction.
- Cargo-cult visitor patterns.
- Treating "SOLID" as a claim about performance.

## When SOLID is the wrong lens

- Scripts.
- Simple data transfer objects.
- Frameworks you don't own.
- If your language has functions, a plain function may beat a strategy class hierarchy.
- Don't prepare for a change (open/closed) that's never going to come.
- Interviews that recite SOLID without discussing a real system.
- When a table-driven design is clearer than classes, use the table.
