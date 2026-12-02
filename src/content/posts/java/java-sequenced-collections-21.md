---
title: "Sequenced Collections in Java 21: Order as a Type, Not a Comment"
slug: "java-sequenced-collections-21"
description: "JEP 431: SequencedCollection, SequencedMap, reversed views, and how new addFirst/getLast methods change APIs without a new List subtype zoo."
publishedAt: "2026-09-05"
category: "Java"
tags:
  - Java
  - Collections
  - Java 21
  - APIs
sources:
  - title: "JEP 431: Sequenced Collections"
    publisher: "OpenJDK"
    url: "https://openjdk.org/jeps/431"
  - title: "SequencedCollection javadoc"
    publisher: "Oracle"
    url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/SequencedCollection.html"
---

For decades, "this collection has a defined order" was something only the javadoc told you:

- `List` had an order and indexes.
- `Deque` had two ends.
- `LinkedHashSet` had an order, but it was a `Set`, so getting its last element meant `iterator()` rituals.

**JEP 431**, in Java 21, adds `SequencedCollection`, `SequencedSet` and `SequencedMap`. These types promise a **first and a last** element, plus `addFirst`, `addLast` and `reversed()`.

## What you get on types you already use

- `List` is now a `SequencedCollection`.
- `LinkedHashSet` is a `SequencedSet`.
- `LinkedHashMap` and `SortedMap` are `SequencedMap`s.

So `new LinkedHashSet<>().getFirst()` is finally a real method.

`reversed()` returns a **view**, not a copy. Where changes are allowed, they write through to the original. So don't keep the reversed view around, change the original, and expect a snapshot. It's like looking at the same queue from the other end, not photographing it.

```java
SequencedSet<String> s = new LinkedHashSet<>();
s.addLast("a");
s.addLast("b");
String last = s.getLast();          // "b"
SequencedSet<String> r = s.reversed();
```

Reversed views of an `ArrayList` have surprising performance: some operations become linear. Read the implementation notes before calling `addFirst` in a hot loop on an `ArrayList`; you probably wanted an `ArrayDeque`.

## Why not just use Deque?

`Deque` is a double-ended queue; it doesn't cover ordered sets and maps. Sequenced collections give "has an order" a single meaning across the whole hierarchy, without forcing `LinkedHashSet` to pretend it's a `List`. APIs can now ask for a `SequencedCollection<T>` when they need a stable order but no indexes.

Some details to watch:

- **Covariant return types:** `reversed()` on a `List` returns a `List`.
- **Empty collections:** `getFirst()` on an empty sequenced collection throws `NoSuchElementException`, just like `Deque`. Checking for empty is still your job.

## Migration notes

New methods have appeared on existing types:

- Code that reflects over `List`'s methods may see extra ones.
- Third-party collections that implement `List` without extending JDK 21's abstract classes may need work to support the new defaults.
- For a `SortedSet`, the order **is** the sort order. `addFirst` may throw if it would break the comparator, so "sequenced" doesn't mean "insert anything at the front" for tree sets.

`HashMap` still has no defined order; this doesn't change that. And don't treat `SequencedCollection` as a performance feature. It's about making the API honest.

Read JEP 431's motivation section. Then replace the `toArray()[length-1]` hacks on `LinkedHashSet` in your codebase. The type system can finally say what the comment used to.
