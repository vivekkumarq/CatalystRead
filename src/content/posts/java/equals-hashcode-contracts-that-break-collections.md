---
title: "equals, hashCode, and the Contracts That Break Collections"
slug: "equals-hashcode-contracts-that-break-collections"
description: "A broken equals or hashCode doesn't crash your program. It quietly corrupts HashMaps and HashSets in ways that only show up much later."
publishedAt: "2025-04-21"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - Collections
  - equals
  - hashCode
---

Of all the contracts in the Java standard library, the `equals`/`hashCode` contract is the one most likely to be broken without anyone noticing.

Get it wrong and nothing throws. Your `HashSet` just starts allowing duplicates, or `HashMap.get()` returns `null` for a key you're sure you put in. These bugs are miserable to track down, because the failure shows up later and looks unrelated to the code that caused it.

## The contract, precisely

`Object.hashCode()`'s documentation gives three rules, but only one causes real damage when broken:

1. **Consistent:** calling it repeatedly on the same object returns the same value, as long as nothing used by `equals` changes.
2. **If two objects are equal according to `equals()`, they must have the same `hashCode()`.** This is the one that breaks collections.
3. Two **unequal** objects don't have to have different hash codes. Collisions are allowed and expected.

Rule 2 isn't a suggestion; `HashMap` and `HashSet` can't work without it. Here's what happens when it's broken:

```java
public class OrderId {
    private final String value;

    public OrderId(String value) { this.value = value; }

    @Override
    public boolean equals(Object o) {
        if (!(o instanceof OrderId other)) return false;
        return value.equals(other.value);
    }

    // No hashCode override — inherits Object's identity-based hashCode
}
```

Two `OrderId`s with the same `value` are `equals()`, but they have **different** `hashCode()`s, because the default implementation is based on object identity.

So a `HashSet<OrderId>` happily stores both as separate elements. And `map.get(new OrderId("A-1"))` returns `null` even after `map.put(new OrderId("A-1"), ...)`, because the lookup lands in a different bucket from the stored entry.

Think of a library: the hash code decides which shelf to look on. If two "equal" books get different shelf numbers, you'll search the wrong shelf and conclude the book isn't there.

## Records get this right by default

This is one of the strongest practical arguments for records over hand-written value classes. Their generated `equals` and `hashCode` come from the same list of components, so they're guaranteed to agree.

```java
public record OrderId(String value) {}
```

No override needed. And no risk of the two methods drifting apart six months later, when someone adds a field to `equals` and forgets `hashCode`, or vice versa.

## Mutable fields are the other trap

Even a correct `equals`/`hashCode` pair breaks collections if the fields they use change **after** the object is put into a hash-based collection.

```java
Set<Tag> tags = new HashSet<>();
Tag urgent = new Tag("urgent");
tags.add(urgent);

urgent.setName("high-priority"); // mutates the field hashCode depends on

tags.contains(urgent);  // often false — it's now in the wrong bucket
tags.remove(urgent);    // often false too — same reason
```

The object is still in the set; iterating over the set will find it. But `contains` and `remove` calculate the **current** hash code, look in the bucket it now points to, and don't find the object, because it's still sitting in the bucket for its **old** hash code.

That's a strong argument for making any class used as a hash key immutable. At the very least, never change the fields used by `equals`/`hashCode` while the object is in a collection.

## A practical checklist

| Rule | Consequence if broken |
| --- | --- |
| Equal objects must have equal hash codes | Duplicates in Sets, failed lookups in Maps |
| hashCode must be consistent while unmutated | Same object "disappears" from collections mid-life |
| equals must be reflexive, symmetric, transitive | Comparisons behave inconsistently depending on argument order |
| Don't use mutable fields in equals/hashCode for map/set keys | Object becomes unfindable after mutation |

If you're overriding one of `equals` or `hashCode` by hand and not the other, stop. That's very likely a bug that will be found in production, not in code review. Prefer records, or your IDE's generator; both keep the two methods in step automatically.

## A real way this goes wrong

An entity uses its mutable `id` in `hashCode`. It's added to a `HashSet` before it's saved, while `id` is still `null`. Then the database assigns an id, and the set can no longer find it.

Elsewhere, Lombok's `@Data` on a JPA entity includes a lazy collection in equality, so simply putting the entity in a `HashSet` triggers database loads.

The mistake is equality that changes while the object is hashed, or equality that touches the database. Use stable business keys, or identity for entities, and never include lazy relations.

## When it's the wrong tool

If identity is enough, don't write custom equality. Don't implement `equals` on an entity just because the IDE warned you. Value objects should be equal by value; entities are usually equal by id, once it's assigned.
