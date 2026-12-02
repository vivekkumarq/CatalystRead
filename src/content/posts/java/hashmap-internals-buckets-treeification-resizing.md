---
title: "HashMap Internals: Buckets, Treeification, and Resizing"
slug: "hashmap-internals-buckets-treeification-resizing"
description: "HashMap's average O(1) performance depends on assumptions about hash distribution and load factor that are worth understanding before they're violated."
publishedAt: "2025-08-12"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - HashMap
  - Collections
  - Data Structures
---

`HashMap` gets treated as a black box that's "just fast", and for most code that's a fine simplification.

But its O(1) average speed rests on specific assumptions: a well-spread hash function, a sensible load factor, and enough starting capacity. Once you understand the bucket structure underneath, a surprising number of "HashMap is slow" reports turn out to be one of those assumptions quietly broken.

## Buckets and hash spreading

Inside, a `HashMap` is an array of `Node`s, called the **table**. Each entry's position in the array comes from its key's hash code. It's like a wall of numbered pigeonholes: the hash code tells you which hole to use.

`hashCode()` isn't used directly. `HashMap` first **spreads** it, XOR-ing the hash with its own top 16 bits shifted down. That reduces collisions between hash codes that only differ in their high bits.

```java
static final int hash(Object key) {
    int h;
    return (key == null) ? 0 : (h = key.hashCode()) ^ (h >>> 16);
}
```

The bucket index is `hash & (table.length - 1)`, a bitwise AND instead of a modulo. That's why the table length is always a power of two: it makes the mask exact and fast.

When two keys land in the same bucket, that's a **collision**. It's resolved by **chaining**: the bucket becomes a linked list of all the entries with that index.

## Load factor and resizing

`HashMap`'s default constructor starts with a capacity of 16 and a **load factor** of 0.75. Once the number of entries passes capacity × load factor, the table doubles in size.

Resizing means re-hashing every entry and inserting it into the new, larger table. That one operation is O(n).

```java
Map<String, Order> orders = new HashMap<>();       // resizes multiple times as it grows
Map<String, Order> ordersSized = new HashMap<>(1024); // sized up front, no resize churn
```

If you know roughly how many entries a map will hold, size it when you create it, and you avoid repeated resize-and-rehash cycles. One resize is a small cost. But it adds up in a loop that builds many maps, or one enormous map, over and over.

| Load factor | Trade-off |
| --- | --- |
| Lower (e.g., 0.5) | Fewer collisions, more memory used per entry |
| Default (0.75) | JDK's balance of memory and lookup speed |
| Higher (e.g., 0.9) | Less memory overhead, more collisions and longer chains |

## Treeification: the JDK 8 safety net

Before JDK 8, a bucket with many collisions turned into an O(n) linked-list scan. That was a real, exploitable denial-of-service attack. If an attacker controlled the keys going into a server-side `HashMap`, like form field names or HTTP headers, they could craft keys that all hash to the same bucket, turning every lookup into a linear scan.

Since JDK 8, once a bucket holds 8 or more entries (and the table has at least 64 buckets), it converts from a linked list to a **red-black tree**. That cuts the worst-case lookup in that bucket from O(n) to O(log n).

```java
// TREEIFY_THRESHOLD = 8 in HashMap's source
// If a single bucket's chain reaches this length, it becomes a tree node structure
```

Treeification works best when keys are `Comparable`. If they aren't, it falls back to comparing class names and identity hashes to break ties. It's a defensive mechanism, not something you configure. It exists so that a poor, or hostile, hash function degrades gracefully instead of catastrophically.

## Why a bad hashCode still hurts

Even with treeification, a hash function that crowds most keys into a few buckets means most lookups walk a tree, instead of landing in a nearly empty bucket. O(log n) is far better than O(n), but still worse than O(1).

That's the practical payoff of a correct, well-spread `hashCode()`. It's not only about correctness (that's the `equals`/`hashCode` contract); it keeps every bucket nearly empty in the first place, which is the whole basis of `HashMap`'s speed.

## A real way this goes wrong

Someone writes `new HashMap(1_000_000)` thinking it's a capacity in items, but the load factor still triggers a resize. Keys are `URL` objects, whose `hashCode` does a DNS lookup. Under attack, on a pre-treeification JVM, many keys collide in one bucket and requests spin.

The mistake is keys with expensive or attacker-controlled hashes, plus folklore about capacity. Use immutable keys with well-spread hashes, size the map as expected entries divided by the load factor, and don't let untrusted input pick the key type.

## When it's the wrong tool

`HashMap` is wrong for several threads writing at once; use `ConcurrentHashMap` or a lock. It's not a cache, because it has no eviction. Don't micro-tune treeification. Use it as a single-thread dictionary with sensible keys.
