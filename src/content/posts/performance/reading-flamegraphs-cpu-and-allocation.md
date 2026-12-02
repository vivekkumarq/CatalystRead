---
title: "Reading Flame Graphs: From a Wide Plateau to a Line of Code"
slug: "reading-flamegraphs-cpu-and-allocation"
description: "How to interpret width versus height, distinguish on-CPU from off-CPU, and use allocation flames to catch the copy you cannot see in the source."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Performance"
tags:
  - Performance
  - Profiling
  - Observability
  - JVM
sources:
  - title: "Blazing Performance with Flame Graphs"
    author: "Brendan Gregg"
    publisher: "USENIX / brendangregg.com"
    url: "https://www.brendangregg.com/flamegraphs.html"
---

A **flame graph** is a chart of many stack traces stacked together.

- **Width** shows how often a function appeared in the sampled stacks, or how many bytes it allocated in an allocation flame graph.
- **Height** is just how deep the call stack is.

A tall thin tower isn't "worse" than a short wide plateau. The wide plateau is where the cost is. Brendan Gregg's visualisation caught on because you can spot that plateau with your eyes, instead of reading 80,000 samples as text.

## CPU flame graphs

These show where the process was running on the CPU when it was sampled.

A wide `jsonParse` frame means the process spent a lot of its sampled time there. It doesn't mean `jsonParse` is slow in big-O terms; it might simply be called a million times.

Click to zoom in, search for your own package name, and ignore kernel frames until you've ruled out your own code.

If stacks look suspiciously short, with frames missing, you probably need frame pointers or DWARF debug info, or you profiled a JIT without symbol maps. A Java flame graph without `-XX:+PreserveFramePointer` or a properly set-up async-profiler will lie to you.

## Off-CPU and wall-clock time

If the problem is "p99 is 2 seconds" and the CPU flame graph is mostly a sliver of `epoll_wait`, you profiled the wrong thing. The process isn't busy; it's **waiting**.

Waiting on a database, a lock or a DNS lookup needs an off-CPU or tracing view instead: scheduler traces, JFR wall-clock profiling, or eBPF. Everyone makes the mistake of using a CPU flame graph to debug I/O waits once.

## Allocation flame graphs

Here, width means bytes allocated, or samples of allocations. A constructor that looks cheap in the source can dominate if it runs once per row. Escape-analysis failures also show up here: a `Point` you assumed was allocated on the stack still appears.

Colour usually comes from a hash of the function name, not "heat". Don't invent a temperature scale the tool doesn't have.

## A working loop

1. Reproduce the problem with production-like data.
2. Capture 20 to 30 seconds, not 200 ms.
3. Check that the wide frame is your code, or a library you can change.
4. Change one thing, then capture again.

If two captures in a row look unrelated, your workload isn't stable. Fix the experiment before you "optimise".

Keep Gregg's site as your reference for how to read the charts. Vendor UIs rename buttons, but width-means-cost never changes.

## A real example: a CPU plateau

A Java service's p99 jumped after a library upgrade. A 30-second CPU flame graph from async-profiler shows a wide plateau under `com.fasterxml.jackson.databind`.

Zoom in, and most of the width is in `BeanDeserializer`, for a DTO with nested maps, called from a new "enrich every row" filter. The problem isn't "Jackson is slow". It's "Jackson × N rows × a bigger object tree". The fix is fewer objects or slimmer JSON, not a faster CPU.

If the same ticket had shown a thin Jackson tower and a wide `epollWait` or `Unsafe.park`, you'd stop reading the CPU graph and capture an off-CPU or JFR wall-clock view of the database call instead.

## Ways the picture misleads

- **Too short a capture.** 200 ms during a GC pause or a one-off admin call is a random snapshot. Capture tens of seconds under the load that matches your SLO window.
- **Mixed processes.** A host-wide flame graph without filtering by PID or container blends sidecars into your app. Filter first.
- **Missing inlined frames.** Aggressive inlining folds functions into their callers. The cost accounting is correct, but it's a poor map back to your source. Use a tool that shows inlined children, or accept that the plateau means "this whole compiled unit".
- **Mistaking allocation for CPU.** Bytes aren't milliseconds. A function that allocates a lot may still be cheap, if those objects die young. Use allocation graphs to find **who** allocates, and GC and CPU data to decide whether it **matters**.
- **Comparing colours.** Default palettes hash names, so two red frames aren't "hotter" than others.
- **Misreading width and depth.** Optimising a wide plateau that turns out to be GC rather than your own code, or treating a 2-second sample taken during a GC pause as normal.

## When a flame graph is the wrong first tool

Rare 2-second stalls at 3 a.m. need tracing with timestamps, not a 30-second averaged chart. A process doing both batch work and serving needs two separate captures, not one blended graph. Delays spread across services need distributed traces. If you can't reproduce the problem, improve observability first (exemplars, logs with trace ids) rather than staring at a laptop profile of a different workload. And don't optimise a frame that's 0.3% of the total. Use flame graphs when your hypothesis is "hot methods on the CPU" or "heavy allocation".

## Checklist

- Width is the cost; height is only depth.
- Capture length and workload match the incident.
- You've chosen on-CPU, off-CPU or allocation deliberately.
- One change, then capture again. Unstable graphs mean an unstable experiment.
