---
title: "Generics Variance: Covariance, Wildcards, and PECS"
slug: "generics-variance-covariance-wildcards-pecs"
description: "Wildcard generics confuse most developers on sight, but the PECS rule turns a wall of question marks into a mechanical, memorable decision."
publishedAt: "2025-08-25"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - Generics
  - Wildcards
  - API Design
---

`List<? extends Number>` and `List<? super Number>` look almost identical, but mean nearly opposite things. That's why wildcard generics are the part of Java's type system people memorise a rule for, rather than really reason about.

The rule, **PECS** ("Producer Extends, Consumer Super"), is completely mechanical once you see the problem underneath. So let's start with the problem, then the mnemonic.

## Why a List<Integer> isn't a List<Number>

It feels obviously safe to use a `List<Integer>` wherever a `List<Number>` is expected. Every `Integer` is a `Number`, after all.

But Java generics are deliberately **invariant** by default: `List<Integer>` is **not** a subtype of `List<Number>`. The reason is mutation.

```java
List<Integer> ints = new ArrayList<>();
List<Number> numbers = ints; // if this compiled...
numbers.add(3.14);           // ...this would silently corrupt a List<Integer>
```

If that assignment were allowed, the second line would put a `Double` into what's really a `List<Integer>`. The damage wouldn't show until much later, when something reads an `Integer` back out and gets a `ClassCastException` on a completely unrelated line.

Invariance closes that hole completely. The cost is flexibility, and wildcards exist to give it back safely, in exactly the cases where it **is** safe.

## Producer extends: reading safely

`? extends T` means "some unknown subtype of `T`".

- You **can** safely read a `T` out of it, because every element really is at least a `T`.
- You **can't** safely add to it, because the compiler doesn't know the real type, so anything you add might not match.

Think of a fruit bowl labelled "some kind of fruit". You can always take out a fruit. But you can't put an apple in, because it might be the banana bowl.

```java
static double sum(List<? extends Number> numbers) {
    double total = 0;
    for (Number n : numbers) {  // reading is safe — every element is at least a Number
        total += n.doubleValue();
    }
    return total;
    // numbers.add(5); would not compile — the list might actually be a List<Integer>
}

sum(List.of(1, 2, 3));       // List<Integer> accepted
sum(List.of(1.5, 2.5));      // List<Double> accepted too
```

## Consumer super: writing safely

`? super T` means "some unknown **supertype** of `T`". It's the reverse trade-off:

- You **can** safely add a `T`, because a list of any supertype of `T` can hold a `T`.
- Reading only gives you `Object`, because the compiler doesn't know how far up the hierarchy the real type is.

```java
static void addNumbers(List<? super Integer> list) {
    list.add(1);      // safe — an Integer fits in any supertype-of-Integer list
    list.add(2);
    // Number n = list.get(0); would not compile — could only be read as Object
}

List<Number> numbers = new ArrayList<>();
addNumbers(numbers);   // List<Number> accepted, since Number is a supertype of Integer
```

## PECS as a mechanical rule

| You're writing a method that... | Use | Mnemonic |
| --- | --- | --- |
| Only reads elements out of the collection | `? extends T` | Producer Extends |
| Only writes elements into the collection | `? super T` | Consumer Super |
| Both reads and writes | Exact type `T`, no wildcard | Neither applies |

`Collections.copy` is the textbook example that needs both roles at once, and its signature spells PECS out directly:

```java
public static <T> void copy(List<? super T> dest, List<? extends T> src)
```

`src` is only ever read from; it **produces** `T`s, so it uses `extends`. `dest` is only ever written to; it **consumes** `T`s, so it uses `super`.

Once you name each parameter by its role (does it hand data **out**, or take data **in**?) instead of reasoning about subtyping directly, PECS stops being a mnemonic you look up. It just becomes the obvious shape of the signature.

## A worked example

- `copy(List<? extends T> src, List<? super T> dst)` follows PECS.
- You can't add anything to a `List<? extends Animal>`, except `null`.
- Arrays are covariant, and broken because of it; prefer lists.
- A listener parameter takes a `Consumer<? super T>`.

The compile error you get when adding a `Dog` to a `List<? extends Animal>` **is** the lesson.

## Common mistakes

- Raw types, like plain `List` used to silence the compiler, which leads to heap pollution.
- Confusion over `List<List<?>>`.
- Arrays of parameterised types.
- Mixing up `Class<T>` and wildcards.
- Heap pollution through generic varargs.
- Forcing an exact `T` where a wildcard would allow more callers, like an API that takes `List<Animal>` so callers can't pass a `List<Dog>`.
- Using `List<? extends T>` in a method that needs to add.
- `@SuppressWarnings("unchecked")` as architecture.

## When it's the wrong tool

If every type is the same concrete class, skip wildcards. Reflection-heavy code will fight generics. Don't PECS a public API into unreadability for a single call site, and don't wildcard every parameter. Kotlin's declaration-site variance is a different language, so don't copy its syntax. If you need trees of mixed types, visitors or sealed types may be clearer than `?`. Use PECS at API boundaries where it removes casts, and keep the internals simple.
