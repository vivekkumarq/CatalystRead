---
title: "Understanding JVM Memory Management"
slug: "understanding-jvm-memory-management"
description: "A deep dive into Java stack memory, heap memory, metaspace, and how garbage collection actually reclaims objects."
publishedAt: "2026-08-25"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - JVM
  - Memory Management
  - Garbage Collection
featured: true
featuredOrder: 1
---

Every Java developer eventually reaches the moment when the JVM stops being a black box: an `OutOfMemoryError` in production, a service that pauses for seconds at a time, or a heap dump that needs explaining. This article builds the mental model you need for those moments.

## Two worlds: the stack and the heap

The JVM splits working memory into two very different regions.

**Stack memory** belongs to one thread. Every time a method is called, the JVM pushes a **stack frame** holding the method's local variables, its operand stack, and a reference to its class's constant pool. When the method returns, the frame is popped and that memory is gone. No garbage collector is involved.

**Heap memory** is shared by all threads, and holds every object you create with `new`. References live on the stack; the objects they point to live on the heap.

Think of the stack as sticky notes on your desk, thrown away when a task is done, and the heap as a shared warehouse that someone has to tidy up.

```java
public class OrderService {

    public BigDecimal totalFor(List<OrderLine> lines) {
        BigDecimal total = BigDecimal.ZERO;   // reference on the stack
        for (OrderLine line : lines) {
            total = total.add(line.price());  // new object on the heap each iteration
        }
        return total;
    }
}
```

Here, `total` is a reference on the stack, but each intermediate `BigDecimal` that `add` produces is a new object on the heap. That's why hot loops that churn through immutable objects can put real pressure on the garbage collector.

## Inside the heap: generations

Modern collectors organise the heap around one observation from real programs, the **weak generational hypothesis**: most objects die young.

- **Eden** is where almost every object is born. Allocating here is nearly free: just bumping a pointer in a thread-local allocation buffer (TLAB).
- **Survivor spaces** receive objects that survive a young collection. They're copied back and forth between these spaces, with an age counter.
- **The old generation** receives objects that survive enough young collections. They're **promoted** (tenured) here.

Young collections are frequent and cheap, because they only touch a small, mostly dead region. Old-generation collections are rarer and more expensive.

## Metaspace

Class metadata, meaning the runtime representation of your classes, their bytecode and constant pools, lives in **metaspace**. Metaspace is allocated from native memory, not the heap. It grows on demand, and by default it's only limited by how much native memory is available.

A leak here usually means class loaders are being created and never released, a classic problem in application servers that do hot redeploys. The symptom is `java.lang.OutOfMemoryError: Metaspace`.

## How garbage collection actually works

A garbage collector answers one question: **which objects are still reachable?** It starts from the **GC roots** (thread stacks, static fields and JNI references) and follows every reference it can reach. Everything else is garbage, by definition.

The important consequence: Java doesn't free objects "when nothing uses them any more". It frees them when a GC cycle runs **and** they can't be reached from the roots. One forgotten reference from a long-lived collection is enough to keep an entire object graph alive:

```java
public class SessionRegistry {

    // Grows forever if sessions are never removed — a textbook leak.
    private static final Map<String, UserSession> SESSIONS = new HashMap<>();

    public static void register(UserSession session) {
        SESSIONS.put(session.id(), session);
    }
}
```

## Choosing a collector

The JDK ships several collectors, and the default, G1, is a good general-purpose choice:

| Collector | Optimizes for | Typical use |
| --------- | ------------- | ----------- |
| Serial | Footprint | Small heaps, containers with one CPU |
| Parallel | Throughput | Batch jobs where pauses don't matter |
| G1 | Balanced pauses | Most services (default since JDK 9) |
| ZGC | Sub-millisecond pauses | Large heaps, latency-critical services |

Before tuning anything, measure. Turn on GC logging with `-Xlog:gc*`, and look at pause times and allocation rates. Most "GC problems" are really allocation problems in application code, in disguise.

## In short

1. Stack memory belongs to a method call and is free; heap memory is shared and garbage-collected.
2. Most objects die young. The JVM is built around that, so short-lived objects are cheap.
3. Java leaks are **reachability** leaks: something you forgot about still holds a reference.
4. Metaspace is native memory for class metadata; leaking class loaders leaks metaspace.
5. Measure with GC logs before touching a single flag.

With this model in place, heap dumps and GC logs stop being intimidating. They become a map of exactly what your application is doing with memory.

## A real way this goes wrong

Each request allocates an off-heap `DirectByteBuffer` that's never released. The heap looks fine, but the operating system kills the process. Dynamic proxies leak metaspace. Someone sets `-Xmx` equal to the container's memory limit, leaving no room for thread stacks and direct memory.

The mistake is thinking only about the heap inside a container. Account for native memory, metaspace and the container limit, and use JFR's native memory tracking.

## When this is the wrong tool

A deep dive into JVM memory is the wrong first response to a slow query, and setting 100 GC flags never helps. Learn the memory pools when you run in containers and see the process killed for running out of memory without any `OutOfMemoryError`.
