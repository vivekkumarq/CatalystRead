---
title: "Switch Pattern Matching in Modern Java"
slug: "switch-pattern-matching-in-modern-java"
description: "Switch expressions with pattern matching turn instanceof chains and type-casting boilerplate into concise, exhaustive, compiler-checked logic."
publishedAt: "2025-05-27"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - Pattern Matching
  - Switch
  - Language Features
---

For two decades, Java's `switch` only worked on primitives, enums and strings. Fall-through was the default, and you had to remember a `break` on every branch.

Pattern matching for `switch`, finalised in JDK 21, is almost a different feature wearing the same keyword. It can:

- match on **type**;
- **unpack** records;
- add **guard** conditions;

all while the compiler checks you've covered every case.

## From instanceof chains to type patterns

Before pattern matching, branching on type looked like this:

```java
static double perimeter(Object shape) {
    if (shape instanceof Circle) {
        Circle c = (Circle) shape;
        return 2 * Math.PI * c.radius();
    } else if (shape instanceof Rectangle) {
        Rectangle r = (Rectangle) shape;
        return 2 * (r.width() + r.height());
    } else {
        throw new IllegalArgumentException("Unknown shape");
    }
}
```

Every branch repeats the same three steps: check the type, cast, and pull out the fields. Pattern matching for `switch` collapses all of that:

```java
static double perimeter(Object shape) {
    return switch (shape) {
        case Circle c    -> 2 * Math.PI * c.radius();
        case Rectangle r -> 2 * (r.width() + r.height());
        default -> throw new IllegalArgumentException("Unknown shape");
    };
}
```

No cast is needed: `c` and `r` already have the right type inside their branches, and the compiler enforces it. If `shape` comes from a sealed hierarchy, you can drop the `default` entirely, and the compiler checks at compile time that every case is covered.

## Record patterns: unpacking, not just matching

**Record patterns**, also from JDK 21, let a `case` reach straight into a record's components, instead of matching the whole record and then calling accessors.

```java
sealed interface Shipment permits Domestic, International {}
record Domestic(String city, String zip) implements Shipment {}
record International(String country, String customsCode) implements Shipment {}

static String label(Shipment shipment) {
    return switch (shipment) {
        case Domestic(String city, String zip) -> city + ", " + zip;
        case International(String country, String code) when code.isBlank() ->
            "International: " + country + " (customs pending)";
        case International(String country, String code) ->
            country + " [" + code + "]";
    };
}
```

Patterns can nest as deep as you like. A record that contains another record can be unpacked in a single `case` line, which is especially handy for parsed data or event payloads with several levels of structure. It's like opening a parcel and its inner box in one move.

## Guards with when

A `when` clause adds any boolean condition to a case. It's only checked after the pattern itself has matched.

This replaces what used to need a nested `if` inside the branch, and it takes part in exhaustiveness checking. The compiler knows a guarded case might not match, so it won't let a guarded case alone count as full coverage of that type.

```java
static String classify(Object value) {
    return switch (value) {
        case Integer i when i < 0 -> "negative int";
        case Integer i when i == 0 -> "zero";
        case Integer i -> "positive int";
        case String s when s.isEmpty() -> "empty string";
        case String s -> "string: " + s;
        default -> "other";
    };
}
```

## null handling is explicit now

A traditional `switch` throws `NullPointerException` if the value is `null`. A pattern-matching `switch` lets you handle `null` as an explicit case, instead of checking for it beforehand:

```java
static String describe(Object value) {
    return switch (value) {
        case null -> "nothing here";
        case Integer i -> "int: " + i;
        default -> "something else";
    };
}
```

| Old style | New style |
| --- | --- |
| `instanceof` + manual cast | Type pattern, no cast needed |
| Nested `if` inside branch | `when` guard on the case |
| Manual accessor calls after cast | Record pattern destructuring |
| Null-check before switch | `case null ->` |

The overall effect: a `switch` over a sealed type now reads as a complete, compiler-checked description of every shape your data can take. That's much closer to languages built around pattern matching from the start, without leaving Java's syntax behind.

## A real way this goes wrong

A switch over a sealed type was compiled against an older JAR, so it doesn't know about a newer subtype, and throws at runtime when it meets one. Another switch uses `when` guards with side effects, which don't run when people expect. A `null` falls into `default` and gets misclassified.

The mistake is an incomplete deployment, and guards with side effects. Compile against the exact types you ship, keep guard conditions pure, and handle `null` explicitly.

## When it's the wrong tool

A pattern `switch` is overkill for a boolean. Don't replace a visitor on a huge hierarchy overnight without tests. Use it when the set of types is sealed, so the compiler can prove you've covered every case.
