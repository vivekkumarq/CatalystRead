---
title: "String Internals: Pooling, Compact Strings, and Concatenation"
slug: "string-internals-pooling-compact-strings-concatenation"
description: "Strings look like the simplest type in Java, but the string pool, compact string encoding, and concatenation strategy all affect memory and speed directly."
publishedAt: "2025-07-30"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - Strings
  - JVM
  - Performance
---

`String` is the type every Java developer uses without thinking twice. That's exactly why its internals are worth knowing: small, unexamined assumptions about how strings are stored and compared turn into real memory and CPU costs once an app handles millions of them.

## The string pool and intern()

String **literals** are automatically **interned**. The JVM keeps a pool of unique string instances, and any two identical literals point to the very same object.

```java
String a = "order-status";
String b = "order-status";
System.out.println(a == b); // true — same pooled instance

String c = new String("order-status");
System.out.println(a == c); // false — new String() always allocates fresh
```

That's why using `==` on strings is a classic bug. It works by accident for literals, and breaks for anything built at runtime: user input, deserialised data, or the result of `substring`.

`equals()` is the only correct comparison. Keep `==` for the rare case where you deliberately want to know if two references are the **same object**, not whether they hold the same text.

`String.intern()` lets you add a runtime-built string to the pool yourself. That can genuinely save memory when you hold millions of strings with lots of duplication, like parsing a big file where one field only ever has a few different values:

```java
String category = parseCategory(line).intern();
```

Used carelessly, though, `intern()` just moves memory pressure from the heap into the pool. Under heavy call volume it can become a bottleneck itself, because the pool needs coordination between threads. It's a targeted tool for proven high-duplication cases, not a habit.

## Compact strings

Since JDK 9, `String` doesn't always store its text as a `char[]`, at 2 bytes per character. It uses a `byte[]` plus a flag:

- **Latin-1**, at 1 byte per character, whenever every character fits;
- **UTF-16**, at 2 bytes per character, only when it has to.

```java
String ascii = "order-42";     // stored as Latin-1: 1 byte/char internally
String mixed = "café-42";      // contains a non-Latin-1 char: stored as UTF-16
```

For the very common case of English identifiers, JSON keys and log messages, this roughly halves the memory every string takes compared with before JDK 9. You don't change any code; it's invisible at the API level.

## Concatenation: + versus StringBuilder

A single `+` between string literals is folded by the compiler into one constant. Inside a loop, though, each `+` used to compile into a brand-new `StringBuilder`, some `append` calls and a `toString()`, on every iteration.

```java
// Historically: a new StringBuilder allocated on every iteration
String csv = "";
for (String id : ids) {
    csv += id + ",";   // O(n²) behavior across the whole loop
}
```

Since JDK 9, `+` is compiled using `invokedynamic` and `StringConcatFactory`, which can pick a smarter strategy than one `StringBuilder` per operation. But it still doesn't fix the core problem: concatenating repeatedly in a loop copies the growing string again and again, which adds up to quadratic work.

It's like rewriting a whole letter from scratch every time you add a word. The fix hasn't changed: use an explicit `StringBuilder` for anything you build up piece by piece.

```java
StringBuilder csv = new StringBuilder();
for (String id : ids) {
    csv.append(id).append(',');
}
```

| Scenario | Recommended approach |
| --- | --- |
| Concatenating a small, fixed number of values | `+` is fine, compiler handles it well |
| Building a string incrementally in a loop | `StringBuilder` explicitly |
| Joining a collection with a delimiter | `String.join(...)` or `Collectors.joining(...)` |
| High-duplication runtime strings at scale | Consider `intern()`, after measuring |

None of this means micro-managing every string in ordinary code; the compiler and runtime handle the common cases well. It matters in hot paths: parsing requests, formatting logs at high throughput, and any loop that builds strings in proportion to the size of its input.

## A real way this goes wrong

Someone calls `intern()` on every request header "to save RAM". The intern table grows without limit, and causes pauses. Elsewhere, a loop concatenates with `+` and creates a pile of throwaway intermediate strings.

The mistake is using `intern()` as a cache, and trusting folklore about `+`. If you must intern, use a bounded cache; use `StringBuilder` in loops; and measure with JFR.

## When it's the wrong tool

`intern()` isn't a cache. Don't micro-optimise concatenation in log lines you're about to delete anyway. Compact strings are no reason to store binary data in a `String`. Write clear code, and only intern small, shared, bounded vocabularies.
