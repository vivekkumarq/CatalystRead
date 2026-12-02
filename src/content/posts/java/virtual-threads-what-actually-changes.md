---
title: "Virtual Threads in Java: What Actually Changes"
slug: "virtual-threads-what-actually-changes"
description: "Virtual threads remove the cost of blocking, not the need for careful concurrency design. Here's exactly what improves and what stays your problem."
publishedAt: "2025-01-08"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - Virtual Threads
  - Concurrency
  - JVM
---

Virtual threads became a standard feature in JDK 21, and the pitch was simple: write normal blocking code, and get the throughput of async code without the callback soup.

That pitch is mostly true, but "mostly" is doing a lot of work. Knowing exactly what the JVM changed, and what it deliberately left alone, is the difference between using virtual threads well and shipping a service that mysteriously stalls under load.

## The problem they actually solve

**Platform threads** are thin wrappers around operating-system threads. Each one reserves a chunk of stack memory, typically around 1 MB, and is genuinely expensive to create, schedule and switch between.

A thread-per-request server built on platform threads tops out at a few thousand concurrent connections. Not because the CPU is busy, but because most of those threads are just parked, waiting on a socket read or a database round trip.

**Virtual threads** separate the "thread" your code sees from the OS thread that actually runs it. Thousands of virtual threads share a small pool of **carrier** platform threads. When a virtual thread blocks on I/O, the JVM unmounts it from its carrier, and the carrier is free to run something else. Your code never knows this happened.

It's like a restaurant where waiters don't stand at your table while the kitchen cooks. They take your order, serve other tables, and come back when your food is ready.

```java
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    List<Future<String>> results = orders.stream()
        .map(order -> executor.submit(() -> fetchInventoryStatus(order)))
        .toList();

    for (Future<String> result : results) {
        System.out.println(result.get()); // blocking, but cheap now
    }
}
```

`fetchInventoryStatus` can make a synchronous HTTP request, and that's fine: one virtual thread per order, blocking naturally, no reactive pipeline needed.

## What changes in practice

- **Thread-per-task is viable again.** You can start a virtual thread per request, per row, or per outbound call, without exhausting the OS thread table.
- **Blocking I/O stops being expensive.** `Thread.sleep`, `Socket.read` and JDBC calls now release the carrier thread, instead of tying it up.
- **Thread pools for I/O-bound work become pointless.** Pools exist to spread out the cost of creating threads and to cap concurrency. Virtual threads are cheap to create and almost free to throw away, so you usually create a new one per task instead of reusing them.

## What stays exactly the same

Virtual threads don't change Java's memory model. They don't make your code thread-safe, and you still need locks around shared mutable state. A race on a shared counter is still a race, whether the threads involved are platform or virtual.

They don't add magic parallelism either. CPU-bound work still needs real CPU cores. A tight number-crunching loop on ten thousand virtual threads, on a four-core machine, gives the same throughput as four platform threads, plus scheduling overhead.

## Where pinning still bites

The one sharp edge is **pinning**. A virtual thread that blocks inside a `synchronized` block, or during certain native calls, can't be unmounted from its carrier, so the carrier is stuck waiting too.

```java
synchronized (lock) {
    // A blocking call here pins the carrier thread —
    // no other virtual thread can use it until this returns.
    remoteCache.get(key);
}
```

The fix is usually mechanical: replace `synchronized` with `java.util.concurrent.locks.ReentrantLock` around any block that also does blocking I/O.

JDK 24 removed most `synchronized`-related pinning. But on earlier versions, this is the first thing to check when virtual threads don't deliver the throughput you expected. Run your load tests with `-Djdk.tracePinnedThreads=full`, and you'll see exactly where it happens.

## A real way this goes wrong

Virtual threads are switched on. A `synchronized` block calls JDBC and pins its carrier. Ten million virtual threads are created, with a semaphore of 8 guarding the database, except one code path forgets the semaphore, and the database melts. Thread-locals from an MDC logging library bloat every task.

The mistake is treating "unlimited threads" as unlimited capacity, without limiting the resources they block on. Virtual threads change the cost of **waiting**, not the capacity of Postgres. Limit your I/O, avoid pinning, and be careful with thread-locals.

## When they're the wrong tool

Virtual threads won't speed up CPU-bound work like cryptography. They won't fix a `synchronized` bottleneck on a hot lock. Skip them if your stack still pins everywhere. Use them to simplify blocking I/O code, once you've put limits on the real resources.
