---
title: "perf stat and CPU Counters: What the Hardware Thinks Your Program Did"
slug: "perf-stat-and-cpu-counters"
description: "cycles, instructions, IPC, cache misses, and stalled-cycles: using Linux perf before you rewrite a method the profiler barely saw."
publishedAt: "2026-08-15"
category: "Performance"
tags:
  - Performance
  - Linux
  - Profiling
  - Hardware
sources:
  - title: "perf-stat(1)"
    publisher: "Linux man-pages"
    url: "https://man7.org/linux/man-pages/man1/perf-stat.1.html"
  - title: "Intel 64 and IA-32 Architectures Software Developer's Manual, Volume 3"
    publisher: "Intel"
    url: "https://www.intel.com/content/www/us/en/developer/articles/technical/intel-sdm.html"
---

`perf stat` reads the CPU's built-in **hardware performance counters** for a process or a command. It tells you whether your program is really busy computing, stalled waiting on memory, or getting little done per clock cycle, **before** you start arguing about algorithms.

A flame graph on its own can send you to optimise a function that's 5% of CPU time, when the real cost is cache misses in a serialiser you never looked at.

## The first numbers to read

- **task-clock versus wall-clock:** tells you whether you used more than one CPU.
- **cycles and instructions:** together give **IPC**, instructions per cycle. Low IPC (well below 1 on a big modern core running integer code) usually means the CPU is stalling, on cache misses, branch mispredictions or dependencies between instructions.
- **cache-misses, branches and branch-misses:** narrow down which of those it is.

`perf stat -d` adds L1 and last-level cache (LLC) detail.

```bash
perf stat -d -- java -jar app.jar
# or: perf stat -p $PID sleep 30
```

Compare two builds on the **same** machine, with the same CPU frequency governor and the same set of CPUs. Turbo boost and hyper-threading make casual comparisons noisy, so pin microbenchmarks to specific cores with `taskset`. Virtual machines may hide or block the counters entirely; check `perf` permissions and `kernel.perf_event_paranoid`.

## What counters can't tell you

They can't point at a line of Java code. For that, use `perf record` with `--call-graph` and a JIT symbol map (`perf-map-agent`, or async-profiler in perf mode). `perf stat` only gives totals.

Even so, attaching for 30 seconds during a latency spike is gold. Did IPC drop? Did cache misses jump? That lines up with GC pauses or a noisy neighbour.

Ask for too many events at once and the CPU can't count them all simultaneously. It rotates between them (**multiplexing**), and `perf stat` reports estimates. Keep the event list small.

AMD and Intel name their events differently; `perf list` shows what your CPU supports. Some cloud instances expose only limited counters. Use what you have, or switch to a finer-grained profiler.

## A workflow

1. Reproduce the problem with a load test.
2. Run `perf stat -p` on the process.
3. Read the results:
   - **IPC healthy but task-clock low:** the program is mostly **waiting**, on I/O or locks, so CPU micro-optimisation won't help.
   - **Last-level cache misses dominate:** look at data layout, allocation patterns and false sharing.
4. Then record a full profile.

Skim `man perf-stat`, and your CPU vendor's chapter on performance counters. Then run `perf stat` once on the service you were about to "optimise". If the CPU is mostly idle, the rewrite would have been a hobby.
