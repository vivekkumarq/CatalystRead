---
title: "Sealed Classes and Exhaustive Pattern Matching"
slug: "sealed-classes-exhaustive-pattern-matching"
description: "Sealed classes let the compiler enforce that you've handled every case, turning a class of runtime bugs into compile-time errors."
publishedAt: "2025-02-05"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - Sealed Classes
  - Pattern Matching
  - Language Features
---

Before sealed classes, an interface in Java was open to the world. Anyone could implement `Shape`, so any `switch` over its implementations needed a `default` branch to keep the compiler happy, whether or not one made sense.

That `default` was a quiet liability. Add a new implementation six months later, forget to update one of the twelve switches that handle it, and the new case silently falls into whatever the `default` does. Sealed classes, finalised in JDK 17, close that gap.

## Declaring a closed hierarchy

A `sealed` type lists exactly which classes or interfaces may extend or implement it, using `permits`.

```java
public sealed interface Shape permits Circle, Rectangle, Triangle {}

public record Circle(double radius) implements Shape {}
public record Rectangle(double width, double height) implements Shape {}
public record Triangle(double base, double height) implements Shape {}
```

Every permitted subtype must itself be declared `final`, `sealed` or `non-sealed`, so you can't accidentally leave a gap open.

If `Circle`, `Rectangle` and `Triangle` are all `final` (records always are), the compiler knows for certain that these three are the **only** shapes that can ever exist. It's like a guest list at the door: if your name isn't on it, you're not getting in.

## Why this matters for switch

Combine a sealed hierarchy with a pattern-matching `switch`, and the compiler can check that you've covered every case, with no `default` needed:

```java
static double area(Shape shape) {
    return switch (shape) {
        case Circle c    -> Math.PI * c.radius() * c.radius();
        case Rectangle r -> r.width() * r.height();
        case Triangle t  -> 0.5 * t.base() * t.height();
    };
}
```

Add a fourth shape, say `Trapezoid`, to the `permits` list, and every `switch` like this across the codebase fails to compile until you add a case for it.

That's the whole value in one sentence: a change to your model becomes a compile error at every place that needs to know about it, instead of a runtime surprise in whichever one you forgot.

## Sealed classes versus enums

It's tempting to use an enum whenever you need a fixed set of options. But enums only work when every option has the same shape. Sealed hierarchies handle options that carry genuinely different data:

| Need | Enum | Sealed hierarchy |
| --- | --- | --- |
| Fixed set of variants | Yes | Yes |
| Each variant has different fields | No | Yes |
| Each variant needs its own logic | Workaround with abstract methods | Natural fit via pattern matching |
| Singleton instances | Yes | Only if variants are objects, not records |

A `PaymentEvent` with `Authorized(txId, amount)`, `Captured(txId, amount)` and `Refunded(txId, amount, reason)` can't be an enum, because the fields differ between variants. It's exactly what sealed interfaces plus records were built for.

## non-sealed as an escape hatch

Sometimes one branch of the hierarchy really must stay open to implementations you don't know about yet, as in a plugin system. `non-sealed` lets one specific subtype opt back out of the closed-world guarantee:

```java
public sealed interface Notification permits EmailNotification, PushNotification, PluginNotification {}
public non-sealed interface PluginNotification extends Notification {}
```

Now a `switch` over `Notification` needs a `default` again, or a `case PluginNotification n` catch-all, because the compiler correctly can no longer prove you've covered everything.

Use this sparingly. Every `non-sealed` branch is a place where you've deliberately given up the compiler's help. That should be a conscious design decision, not something you reach for because sealing felt restrictive.

## A worked example

- `sealed interface Payment permits Card, Cash, Wire`, with records as the permitted types.
- An exhaustive `switch` over `Payment` that stops compiling when a new type is permitted.
- The permitted types live in one module, so exhaustiveness actually works.

A test adds a `Crypto` type, and the switch fails to compile. That's the point.

## Common mistakes

- A `default` branch that hides the exhaustiveness check.
- A `permits` list in another package that people always forget to update.
- Accidentally mixing in `non-sealed` extension points.
- Sealing a plugin SPI that third parties must implement. They can't.
- Pattern matching on `null` without handling it.
- Switching on a `String` of the type name, instead of on the type itself.
- A sealed interface in one module, with a new subtype shipped in a child JAR that nobody added to `permits`. The compile-time check becomes a lie, and the runtime throws `MatchException`.
- Sealing DTOs that a JSON mapper then can't instantiate.

Keep the hierarchy together, add tests that fail when a new subtype appears, and choose a serialisation strategy up front.

## When it's the wrong tool

Don't seal open plugin systems, or JPA polymorphic entities with unknown subclasses. If there's only one implementation, skip it. For a closed set of constants with no data, an enum may be enough. Don't seal a type just to look modern, or one you'll need to mock in awkward ways. The visitor pattern on an open hierarchy solves the opposite problem. Use sealed types when you own every variant and want the compiler to nag you.
