---
title: "The Java Memory Model: Happens-Before Is the Contract, Not volatile Folklore"
slug: "java-memory-model-happens-before"
description: "JSR-133: what synchronization actually publishes, why double-checked locking needed a rewrite, and how to reason without folklore."
publishedAt: "2026-08-30"
category: "Java"
tags:
  - Java
  - Concurrency
  - JVM
  - Memory Model
sources:
  - title: "JSR-133: Java Memory Model and Thread Specification"
    author: "Jeremy Manson, Bill Pugh, Sarita Adve"
    publisher: "JCP"
    url: "https://www.cs.umd.edu/~pugh/java/memoryModel/jsr133.pdf"
  - title: "Java Language Specification: Memory Model"
    publisher: "Oracle"
    url: "https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html"
---

The Java Memory Model (JMM) is the contract between your threads and the JIT compiler. It does **not** promise that writes become visible to other threads "soon". Instead, it defines a relationship called **happens-before**.

If action A happens-before action B, then B is guaranteed to see A's writes, plus everything that already happened-before A.

If two accesses **race**, with no happens-before in either direction, a reader may see a stale value, a default `null`, or an object whose constructor looks unfinished. That last case is how double-checked locking became a cautionary tale, before JSR-133 fixed `volatile`.

## The edges you actually get

- **Program order:** within a single thread, earlier actions happen-before later ones.
- **Locks:** unlocking a monitor happens-before the next lock of **that same** monitor.
- **volatile:** a `volatile` write happens-before later `volatile` reads of the same variable.
- **Threads:** starting a thread happens-before its first action, and its last action happens-before `join()` returns.
- **final fields:** they get a special publication guarantee at the end of the constructor, as long as you don't leak `this` during construction.

```java
// Safe publication via volatile
class Holder {
  static volatile Config cfg;
  static void init() { cfg = new Config(); } // writes in Config.<init> visible after read of cfg
}
```

With a plain `static Config cfg`, no `volatile` and no lock, another thread can see `cfg != null` and **still** see the `Config`'s fields at their default values. Publishing the reference didn't happen-before the read.

It's like posting a parcel: without a delivery guarantee, the recipient might see the delivery notice before the parcel actually arrives.

## volatile is not a lock

`volatile` gives you visibility, and a kind of atomicity for reading or writing that **single** reference or primitive. It doesn't make `i++` atomic, and it doesn't tie two fields together.

When you need something cheaper than full `volatile`, the `java.util.concurrent` atomics and `VarHandle` give you explicit memory orders: plain, opaque, release/acquire, and volatile.

`synchronized` is still the default tool when you update a **group** of fields; the lock is what publishes them. Copy-on-write and concurrent collections document their own happens-before rules. For example, a successful `ConcurrentHashMap.put` happens-before a later `get` that sees it.

## How to debug without myths

"I added `Thread.sleep` and now it works" is not a memory-model fix. Sleeping changes timing, not the happens-before relationship.

The real tools:

- **jcstress**, for small concurrency litmus tests;
- **code review for publication:** every object shared between threads needs a documented edge, whether a lock, `volatile`, a concurrent data structure, or thread start and join.

Don't use `sun.misc.Unsafe` fences unless you're writing a library and can name the exact ordering you need. And don't assume x86's strong hardware memory model will save a racy Java program: the JIT can still reorder things in ways the JMM allows.

Read JLS §17 and the JSR-133 FAQ on final fields. Then look at your singletons, your lazy caches, and your "immutable" objects that leak `this`. Happens-before isn't academic. It's why a production JVM is allowed to break programs that were only ever tested on a quiet laptop.
