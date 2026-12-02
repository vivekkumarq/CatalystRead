---
title: "Designing Immutable Classes Properly"
slug: "designing-immutable-classes-properly"
description: "Marking fields final is not the same as making a class immutable. Here's what full immutability actually requires and where it usually leaks."
publishedAt: "2025-05-03"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - Immutability
  - Design
  - Records
---

`final` fields feel like they should guarantee immutability. That belief is exactly how mutable state sneaks into classes their authors thought were safe to share across threads without locks.

Real immutability is a property of **everything reachable** from an object, not a keyword on its fields. It's worth being precise about what that takes.

## The four conditions

A class is truly immutable only when all of these hold:

1. All fields are `final`.
2. The class itself is `final`, or otherwise can't be subclassed in a way that breaks its rules.
3. No method changes state after construction: no setters, no in-place `add` or `remove`.
4. Any mutable object held in a field is either never exposed, or only exposed as a **defensive copy**.

Condition 4 is where most "immutable" classes actually fail:

```java
public final class Itinerary {
    private final List<String> stops;

    public Itinerary(List<String> stops) {
        this.stops = stops; // bug: stores the caller's live reference
    }

    public List<String> stops() {
        return stops; // bug: hands out the internal mutable list directly
    }
}
```

```java
List<String> mutable = new ArrayList<>(List.of("NYC", "LON"));
Itinerary trip = new Itinerary(mutable);

mutable.add("TOK");           // mutates the itinerary from outside, unnoticed
trip.stops().add("PARIS");    // mutates it again, through the "immutable" object itself
```

Both bugs have the same root cause: no copy was ever made. It's like locking your front door but handing out spare keys. The fix is to copy at both boundaries, on the way in and on the way out.

```java
public final class Itinerary {
    private final List<String> stops;

    public Itinerary(List<String> stops) {
        this.stops = List.copyOf(stops); // unmodifiable, independent copy
    }

    public List<String> stops() {
        return stops; // already unmodifiable — safe to return directly
    }
}
```

`List.copyOf` makes an independent copy **and** makes it unmodifiable. Any later attempt to change it, from either side, throws `UnsupportedOperationException` straight away, instead of quietly corrupting state.

## Records don't solve this automatically

A record's accessors return the field directly, with no copying. So a record holding a `List` has exactly the same leak, unless you add the copy yourself in the **compact constructor**:

```java
public record Itinerary(List<String> stops) {
    public Itinerary {
        stops = List.copyOf(stops); // now genuinely immutable
    }
}
```

Without that compact constructor, `new Itinerary(mutableList).stops()` returns the very list the caller passed in. The record's immutability is only cosmetic: the field can't be reassigned, but the list inside it can still be changed freely.

## Why it's worth the effort

| Benefit | Mechanism |
| --- | --- |
| Thread-safe without synchronization | No mutable state means no data race is possible |
| Safe to use as a Map/Set key | Hash code can't change after insertion |
| Safe to cache and share freely | No caller can corrupt a shared instance |
| Simpler reasoning | Object's state is fully known at construction, forever |

In a service handling concurrent requests, thread safety alone is usually the strongest argument. A truly immutable object can be shared across threads, cached and passed around without a single `synchronized` block, because there's no mutable state for two threads to fight over.

## A sensible default

For value objects, like configuration, DTOs and domain values, make them immutable by default, and require a specific reason to allow mutation, not the other way round.

Use `List.copyOf`, `Map.copyOf` and `Set.copyOf` at construction as a habit, not something you reach for after a bug report. The cost is a few copy calls. The payoff is a whole category of concurrency and aliasing bugs that simply can't happen.

## A worked example

- A `final` class, with `final` fields and no setters.
- A defensive copy of any mutable `Date`, or better, use `Instant` instead.
- `List.copyOf` for collections.
- `equals` and `hashCode` based on the values.
- Records for the simple cases, and a builder once there are around eight fields.

A test changes the list you passed in after construction, and checks that the object doesn't change.

## Common mistakes

- Exposing a live `ArrayList`.
- Subclassing to add mutation.
- Lazy initialisation without thinking about how the value is published to other threads.
- `java.util.Date` fields.
- Returning arrays directly.
- `Collections.unmodifiableList` wrapped around a list you still modify elsewhere.
- Calling a class immutable because it has no setters, while `getMap()` returns the raw map.

## When it's the wrong tool

You can't copy a 1 GB buffer. JPA entities rely on identity and dirty checking, so they're mutable by design. A builder for two fields is overkill. If performance demands mutation in a hot loop, mutate locally, then publish an immutable result. Don't bother freezing DTOs that only ever live on one thread. And Kotlin's `data class` with `val` belongs to a different language; in Java, records cover many of the same cases.
