---
title: "The LMAX Disruptor: Mechanical Sympathy for a Trading Journal"
slug: "disruptor-lmax-mechanical-sympathy"
description: "Thompson, Farley, Barker, and co. on the Disruptor: ring buffers, sequence barriers, and avoiding locks when microseconds are the product."
publishedAt: "2026-08-27"
category: "System Design"
tags:
  - System Design
  - Java
  - Concurrency
  - Performance
sources:
  - title: "Disruptor: High performance alternative to bounded queues for exchanging data between concurrent threads"
    author: "Martin Thompson, Dave Farley, Michael Barker, Patricia Gee, Andrew Stewart"
    publisher: "LMAX"
    url: "https://lmax-exchange.github.io/disruptor/disruptor.html"
  - title: "Mechanical Sympathy"
    author: "Martin Thompson"
    publisher: "mechanical-sympathy.blogspot.com"
    url: "https://mechanical-sympathy.blogspot.com/"
---

LMAX built a trading exchange that had to record and process orders inside one process, at speeds where Java's standard concurrent queues became the bottleneck. Their answer, the **Disruptor**, is a ring buffer created once up front, plus strict rules about who may write to which slot.

The phrase **mechanical sympathy**, from Martin Thompson, means designing with the hardware in mind: respect CPU cache lines and the memory model, and accept that a lock that "only sometimes" has contention still wrecks your slowest response times.

## A ring, not a linked queue

The slots sit in an array whose size is a power of two. A producer claims a **sequence number**, writes its event into `buffer[sequence & mask]`, then publishes that number. Consumers wait until the number is visible, read the slot, and move their own cursor forward.

Reuse the event objects and, once running, nothing new is allocated for each event, so the garbage collector has nothing to do. There's also no linked list whose pointers the CPU has to chase around memory.

How consumers wait is a choice. **Busy-spinning** gives the lowest latency but keeps a CPU core at 100%. Yielding or blocking is gentler. Exchanges spin; back-office jobs block. Copying the spin setting into a Kubernetes sidecar on a shared machine steals CPU from your neighbours and still misses your targets.

```text
producer claims seq 42 → writes slot 42 → publishes 42
consumer gate waits until published ≥ 42 → handles event → advances
```

## Stages that follow each other

Real pipelines have more than one producer and one consumer. You might write each event to disk, then decode it, then run business logic, then copy it to a backup. The Disruptor handles this with **barriers**: a consumer can't go past a sequence number until the earlier stages have reached it. It's a flow of work through cache-friendly storage, not an actor framework.

The beginner mistake is **false sharing**. If two cursors sit on the same 64-byte cache line, two CPU cores keep fighting over it, even though they're updating different values. The library pads its cursors to avoid this. Build your own ring, forget the padding, and you'll "prove" the Disruptor is no faster than `ArrayBlockingQueue`.

## When it's the wrong shape

If producers and consumers are on different machines, you already have a network in the way; that's what Kafka is for. The Disruptor is for handing work between threads **inside one process**, where cache-friendliness matters.

If your work arrives in bursts and you need to push back on HTTP threads, a bounded blocking queue is easier to reason about. And if you allocate a new object every time you publish, you've thrown away the whole point about avoiding garbage collection.

The Disruptor is happiest with a **single writer**. Multiple producers need atomic compare-and-swap on the cursor, which makes things harder. That's why many LMAX-style systems deliberately have one thread take all incoming work: putting things in a single line is cheaper than coordinating several writers.

Read LMAX's technical paper for the waiting strategies and the consumer graph. Then profile with a tool that shows cache misses, not just "synchronized is slow". Mechanical sympathy is something you can measure: cache misses per event, stalled CPU cycles, allocation rate. If those numbers look calm, you may not need a Disruptor. If they're on fire and you're still passing objects through a `LinkedBlockingQueue` in a matching engine, you're paying for convenience on your hottest path, which is fine only if you've decided that on purpose.
