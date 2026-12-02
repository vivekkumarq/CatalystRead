---
title: "Understanding @Transactional: Propagation, Rollback Rules, and the Proxy Behind It"
slug: "spring-transactional-propagation-rollback-proxies"
description: "A practical look at how Spring's @Transactional works through dynamic proxies, why self-invocation silently breaks it, and how propagation settings actually behave."
publishedAt: "2025-02-04"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Java
  - Transactions
  - Backend Engineering
---

`@Transactional` looks like a switch you flip on a method. In reality it's a promise enforced by a **proxy** that Spring builds around your bean at start-up.

Most of the surprising "the annotation isn't working" bugs come from not understanding where that proxy's boundaries are.

## The proxy you don't see

When a bean has a `@Transactional` method, Spring wraps it in one of two kinds of proxy:

- a **JDK dynamic proxy**, if the bean implements an interface;
- a **CGLIB subclass proxy**, if it doesn't.

Every call coming from **outside** the bean goes through the proxy. The proxy opens a transaction, calls your real method, then commits or rolls back depending on what happened.

Every call from **inside** the bean, one method calling another on `this`, skips the proxy entirely and calls the real object directly. No proxy, no transaction.

```java
@Service
public class OrderService {

    public void placeOrder(Order order) {
        // Self-invocation: bypasses the proxy, no transaction starts here
        saveOrder(order);
    }

    @Transactional
    public void saveOrder(Order order) {
        orderRepository.save(order);
    }
}
```

The usual fixes are to move `saveOrder` into a separate bean and inject it, or to inject `OrderService` into itself with `@Lazy` and call through the proxy. Neither is elegant. The rule underneath is worth remembering, though: **transactions only apply when a call crosses a bean boundary**.

## Propagation settings are worth reading

The default, `Propagation.REQUIRED`, joins a transaction if one is already running, or starts a new one if not. That covers most CRUD code. Three other settings solve real problems:

- **`REQUIRES_NEW`** pauses the caller's transaction and starts a completely separate one. Use it for audit logs or notification records that must be saved even if the main business transaction rolls back later.
- **`NESTED`** creates a **savepoint** inside the current transaction. A failure rolls back to the savepoint, not the whole transaction. It's handy for "try this, and if it fails, carry on without it", but it depends on JDBC savepoint support, which not every driver has.
- **`MANDATORY`** throws if no transaction is already running. It's a good guardrail for repository methods that should never be called outside a service-layer transaction.

```java
@Transactional(propagation = Propagation.REQUIRES_NEW)
public void recordAuditEntry(AuditEvent event) {
    auditRepository.save(event);
}
```

## Rollback rules aren't what you'd guess

Spring's default rollback policy trips people up constantly:

- it rolls back automatically on **unchecked** exceptions (`RuntimeException` and its subclasses);
- it **commits** on **checked** exceptions, unless you say otherwise.

So if your code uses checked exceptions for business errors, say `InsufficientFundsException extends Exception`, the transaction will happily commit right through the failure.

```java
@Transactional(rollbackFor = InsufficientFundsException.class)
public void transfer(Account from, Account to, BigDecimal amount) throws InsufficientFundsException {
    if (from.getBalance().compareTo(amount) < 0) {
        throw new InsufficientFundsException(from.getId());
    }
    from.debit(amount);
    to.credit(amount);
}
```

The safer long-term habit is to use unchecked exceptions for anything that should trigger a rollback, and keep `rollbackFor` for the exceptions your team hasn't migrated yet.

And remember: if you catch an exception inside the transactional method and swallow it, there's no rollback at all. The proxy only sees exceptions that actually leave the method.

Finally, think about read-heavy code. `@Transactional(readOnly = true)` doesn't stop you changing data, but it lets Hibernate skip dirty checking, and some drivers optimise the connection. On busy query paths, that adds up.

Get these three things right (proxy boundaries, propagation and rollback rules) and you'll prevent the vast majority of "why didn't my transaction roll back?" tickets before anyone files them.

## A worked example

`OrderService.place` is annotated with `@Transactional`, and it rolls back on runtime exceptions by default. An audit row uses a nested `REQUIRES_NEW`, so it commits even if the outer transaction rolls back; use this rarely. Compare tests that use `@Transactional` with `@Rollback` against Testcontainers tests that really commit.

And remember that calling `this.place()` from inside the class skips the proxy, so there's no transaction.

## Common mistakes

- Checked exceptions that don't roll back, because `rollbackFor` is missing.
- `NOT_SUPPORTED` accidentally pausing a transaction.
- Long transactions holding row locks.
- Assuming every driver honours the read-only flag.
- Catching exceptions inside the method, so Spring never sees them.
- Mixing JPA and JDBC without understanding whether they share the same transaction.
- `@Transactional` on a private method, which does nothing.
- `REQUIRES_NEW` holding an extra connection for every inner call, and eventually deadlocking the pool.

## When it's the wrong tool

A read-only GET that runs one query may not need the annotation, if you're careful with open-session-in-view. Don't sprinkle `REQUIRES_NEW` around to "fix" errors. `@Transactional` can't span HTTP calls to other services; that needs a different pattern entirely. For unusual propagation, an explicit `TransactionTemplate` can be clearer. Reactive code uses a different transaction API.

Never wrap HTTP calls in a transaction, and don't annotate every method by habit. Use transactions around one unit of work, and keep it short.
