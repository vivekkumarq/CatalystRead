---
title: "GC Pause Tuning Beyond Defaults: Measure First, Then Move the Knobs"
slug: "gc-pause-tuning-beyond-defaults"
description: "G1, ZGC, and the flags that steal latency: pause goals, heap sizing, and the allocation rate that no collector can hide."
publishedAt: "2026-08-22"
category: "Performance"
tags:
  - Performance
  - JVM
  - Garbage Collection
  - Java
sources:
  - title: "HotSpot Virtual Machine Garbage Collection Tuning Guide"
    publisher: "Oracle"
    url: "https://docs.oracle.com/en/java/javase/21/gctuning/"
  - title: "JEP 439: Generational ZGC"
    publisher: "OpenJDK"
    url: "https://openjdk.org/jeps/439"
---

The default G1 garbage collector on a 512 MB container and default G1 on a 32 GB heap are very different machines. Tuning starts with **GC logs** (`-Xlog:gc*:file=gc.log`) and your **allocation rate**, not with a wiki page of `-XX:+Use*` flags from 2014.

If your app allocates 2 GB of new objects a second, it will collect often. No pause-goal flag makes that work disappear; flags only change when and where you pay for it.

## Pause goals aren't promises

G1's `-XX:MaxGCPauseMillis=200` is a **goal**, not a guarantee. G1 sizes the young generation to try to meet it.

- If the young generation ends up tiny, it collects constantly and throughput collapses.
- If the heap is too small, mixed collections and old-generation pressure cause long pauses anyway.

So fix the heap size first, and how much data is genuinely live. In containers that usually means setting `-Xms` equal to `-Xmx`, with care.

`-XX:InitiatingHeapOccupancyPercent` controls when concurrent marking starts. Set it from real occupancy graphs, not folklore.

```text
-Xlog:gc*,gc+ergo*=debug
# allocation rate, pause times, to-space exhaustion, humongous allocations
```

**Humongous objects**, large arrays that are big relative to G1's region size, are a classic cause of pauses and fragmentation. Fix the code that allocates them, not just the collector.

## When to switch collectors

- **ZGC** (including generational ZGC) aims for very short pauses on large heaps, at some cost in CPU, throughput and memory.
- **Shenandoah** is a similar idea, available on some distributions.
- **Parallel GC** maximises throughput, which suits batch jobs.

Switching to ZGC because a big company's slide said so isn't a plan. Switch when your logs show p99 pauses beyond your SLO **and** your live data set is large enough that G1's mixed collections can't meet the goal.

CMS has been removed, so don't copy CMS flags. And `UseAdaptiveSizePolicy` behaves differently depending on the collector.

## Containers and memory outside the heap

With `MaxRAMPercentage` and a container memory limit, leave headroom for everything that isn't heap: metaspace, thread stacks, the code cache and direct buffers. A heap that fills the whole container gets killed for running out of memory.

Direct memory leaks are sneaky: GC looks perfectly fine while the process's overall memory (RSS) keeps climbing until it dies.

Read the tuning guide chapter for **your** collector. Then take one GC log from production, work out the allocation rate, and only then change a flag. If you can't explain the last long pause from the log, you're not tuning; you're spinning a lottery wheel.
