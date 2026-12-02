---
title: "Practical Tuning Signals for G1 and ZGC"
slug: "practical-g1-zgc-tuning-signals"
description: "Most GC tuning advice is cargo culted flags copied from a blog post. Here's how to read the actual signals before you touch anything."
publishedAt: "2025-03-17"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - JVM
  - Garbage Collection
  - Performance
---

The most common GC tuning mistake isn't picking the wrong collector; it's tuning before measuring. Flags copied from a conference talk about a service with a completely different allocation pattern will do nothing, or make things worse.

Before you touch a single `-XX` flag, find out what your app's real allocation and pause behaviour looks like. Both G1 and ZGC give you that data, if you know where to look.

## Start with GC logging, not flags

Every tuning session should start the same way:

```
-Xlog:gc*:file=gc.log:time,uptime,level,tags
```

This logs every collection, with its pause length, its cause, and heap usage before and after. Read a few hundred lines of it before forming an opinion.

Two numbers matter most at first: **how often** it pauses, and **how long** each pause lasts. Sixty young-generation pauses a minute at 5 ms each is fine. Four pauses a minute at 400 ms each is a real latency problem, even if the total GC time is similar.

## G1: reading allocation pressure

G1 splits the heap into regions, and aims for a configurable pause target (`-XX:MaxGCPauseMillis`, 200 ms by default) rather than a fixed heap layout. When G1's pauses get long or frequent, the log almost always points to one of these:

- **A high allocation rate.** Look at the Eden region size, and how quickly young collections repeat. If they fire every second under normal load, your allocation rate is the bottleneck, not the collector. That's an application problem (too much object churn), not a JVM flag problem.
- **Humongous allocations.** G1 treats any object bigger than half a region as **humongous**, and puts it straight into the old generation, skipping the young generation. Large byte arrays and oversized collections show up here; `-Xlog:gc+humongous=debug` will confirm it. The fix is usually in the app: stop allocating huge arrays, or raise `-XX:G1HeapRegionSize` so fewer objects cross the threshold.
- **Mixed collections falling behind.** If old-generation usage climbs steadily across mixed collections, G1 isn't reclaiming old regions as fast as objects are being promoted. That's often a real memory leak rather than a tuning problem.

```
-XX:+UseG1GC
-XX:MaxGCPauseMillis=150
-XX:InitiatingHeapOccupancyPercent=35
```

Lowering `InitiatingHeapOccupancyPercent` starts concurrent marking earlier, which helps when mixed collections keep falling behind.

## ZGC: when pause time is the whole point

ZGC aims for pauses under a millisecond, whatever the heap size, by doing almost all its work at the same time as your application threads. If you're reaching for ZGC, it's almost always because even a tuned G1 can't keep pauses low enough for a latency-sensitive service with a large heap.

| Signal | G1 | ZGC |
| --- | --- | --- |
| Typical pause | 10–200ms | Sub-millisecond |
| Heap size sweet spot | Small to medium | Medium to very large |
| CPU overhead | Lower | Higher (more concurrent work) |
| Tuning surface | Large, many flags | Small, mostly self-tuning |

ZGC's main tuning lever isn't a pause-time flag. It's making sure there are enough concurrent GC threads (`-XX:ConcGCThreads`) to keep up with your allocation rate, and enough spare heap.

If ZGC's logs show **Allocation Stall** events, the collector is falling behind your app's allocation rate. The fix is more heap or fewer allocations, not a magic flag.

```
-XX:+UseZGC
-XX:+ZGenerational
-Xmx8g
```

`ZGenerational` adds a young generation to ZGC. It's the default from JDK 21 onwards, and later releases settled it further. It closes much of the throughput gap ZGC used to have against G1.

## The rule that actually matters

Change one flag at a time, under realistic load, and compare the GC logs before and after. All tuning advice, including everything above, is a starting hypothesis, not a guarantee. The right collector for a batch ETL job is often wrong for a request-serving API, even on identical hardware.

## A real way this goes wrong

A team grows the heap to 64 GB to hide a leak, sets G1's pause goal to 1 ms, and burns CPU on concurrent marking, when the real issue is the allocation rate. Elsewhere, ZGC is switched on for a tiny heap, where its extra machinery doesn't pay off. The flags were copied from a 2018 blog post.

The mistake is tuning without knowing the allocation rate, the live data size, and the pause distribution. Fix leaks and object churn first. Then choose the collector that matches your pause-versus-throughput needs.

## When this is the wrong tool

A pile of GC flags won't fix a memory leak. Don't switch collectors every week. Default G1 is fine for many services. Tune when you have GC logs and a written pause target.
