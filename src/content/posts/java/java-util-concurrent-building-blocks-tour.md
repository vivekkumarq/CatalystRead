---
title: "A Practical Tour of java.util.concurrent"
slug: "java-util-concurrent-building-blocks-tour"
description: "Beyond synchronized and Thread, java.util.concurrent has a purpose-built tool for nearly every coordination problem. Here's when to reach for each."
publishedAt: "2025-05-15"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - Concurrency
  - java.util.concurrent
  - Multithreading
---

Many Java concurrency bugs come from reaching for `synchronized` and hand-written `wait`/`notify`, when the standard library already has a class built for exactly that coordination problem.

`java.util.concurrent`, added in Java 5 and expanded steadily since, covers most of what application code needs:

- thread-safe collections;
- atomic variables;
- higher-level synchronisers;
- executors.

Knowing the package well enough to reach for the right piece by name stops you reinventing a worse version of it.

## Atomic variables instead of synchronised counters

For one shared counter or flag, a full `synchronized` block is usually overkill. `AtomicInteger`, `AtomicLong` and `AtomicReference` give you lock-free updates, using **CAS** (compare-and-swap): "set this to the new value, but only if it's still the old value I saw".

```java
private final AtomicLong requestCount = new AtomicLong();

public void recordRequest() {
    requestCount.incrementAndGet();
}
```

```java
private final AtomicReference<Config> currentConfig = new AtomicReference<>(Config.defaults());

public void reload(Config newConfig) {
    currentConfig.set(newConfig); // safe, visible publication to all threads
}
```

When many threads compete, CAS scales better than locks, because no thread is put to sleep and there's no OS context switch; the loser just tries again. Under **heavy** contention on one counter, `LongAdder` scales even further. It spreads the count across several internal cells, and only adds them up when you read the total.

## Concurrent collections

`ConcurrentHashMap` is the default choice for a shared, mutable map used by several threads. It uses fine-grained internal locking, and lock-free reads, instead of locking the whole map like a `synchronized` `HashMap` wrapper.

```java
private final ConcurrentHashMap<String, Session> sessions = new ConcurrentHashMap<>();

public Session getOrCreate(String id) {
    return sessions.computeIfAbsent(id, key -> new Session(key));
}
```

`computeIfAbsent` is atomic for each key. If two threads race to create a session for the same id, only one wins, and the other gets the winner's result.

The naive version, `if (!map.containsKey(id)) map.put(id, new Session(id))`, doesn't give that guarantee. There's a gap between the check and the put where another thread can sneak in.

## Synchronisers for coordinating threads

| Class | Use it when |
| --- | --- |
| `CountDownLatch` | One or more threads must wait until N events complete, one-time use |
| `CyclicBarrier` | A fixed group of threads must all reach a point before any proceeds, reusable |
| `Semaphore` | Limiting concurrent access to a resource pool to N permits |
| `ReentrantLock` | Need explicit lock/unlock, tryLock with timeout, or non-block-structured locking |

A `CountDownLatch` is common in tests and start-up code, for waiting until several background initialisers have finished:

```java
CountDownLatch ready = new CountDownLatch(3);
for (Service service : List.of(cache, database, messageBus)) {
    executor.submit(() -> {
        service.warmUp();
        ready.countDown();
    });
}
ready.await(); // blocks until all three have counted down
```

A `Semaphore` is the right tool when the limit isn't "one at a time" but "at most N at a time". For example, capping parallel calls to a downstream service that can't handle unlimited load. It works like a car park with 20 spaces: when it's full, the next car waits for one to leave.

```java
private final Semaphore outboundLimit = new Semaphore(20);

public Response call(Request request) throws InterruptedException {
    outboundLimit.acquire();
    try {
        return client.send(request);
    } finally {
        outboundLimit.release();
    }
}
```

## Executors over raw threads

Creating and managing `Thread` objects yourself doesn't scale beyond a few ad-hoc tasks. An `ExecutorService` separates submitting a task from managing the threads that run it.

Since JDK 21, there's `Executors.newVirtualThreadPerTaskExecutor()` for I/O-bound work, alongside the traditional fixed and cached thread pools for CPU-bound work.

The common thread through all these classes is one design principle: pick the tool whose contract matches what you actually need, rather than defaulting to `synchronized` and hand-written state checks. Each of these classes was built, tested and hardened against the exact race conditions that hand-written coordination tends to bring back.

## A real way this goes wrong

Someone uses a `ConcurrentHashMap` with `get`, changes the value, then `put`s it back, and loses updates. A `BlockingQueue` feeding a cached thread pool grows to 8,000 threads when a dependency gets stuck. Someone reinvents `wait`/`notify`, badly.

The mistake is choosing a concurrent collection without an atomic way to update it, and using unbounded pools. Use `compute`, bounded executors, and higher-level libraries for pipelines.

## When it's the wrong tool

If a single-threaded event loop would do the job, use that. Don't use `ThreadLocal` as a hidden way to pass parameters around. Skip clever lock-free code until a profiler says you need it. Stick to the toolkit's high-level executors, and maps with atomic APIs.
