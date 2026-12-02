---
title: "jemalloc vs tcmalloc: Fragmentation, Arenas, and the Allocator You Inherited"
slug: "jemalloc-vs-tcmalloc-fragmentation"
description: "Why long-lived services bloat RSS, how arenas and size classes work, and when switching allocators is a real lever versus a blog meme."
publishedAt: "2026-08-20"
category: "Performance"
tags:
  - Performance
  - Memory
  - Linux
  - Allocators
sources:
  - title: "jemalloc"
    publisher: "jemalloc.net"
    url: "https://jemalloc.net/"
  - title: "tcmalloc"
    publisher: "Google"
    url: "https://github.com/google/tcmalloc"
---

glibc's built-in `malloc` is fine until a long-running C++ or Rust service's memory use (RSS) keeps growing while the amount of data it actually holds doesn't. That gap is usually **fragmentation**:

- free lists that can't satisfy the next size requested;
- memory arenas that never give pages back to the operating system;
- threads fighting over one global lock.

Think of a car park full of awkward gaps: plenty of empty space in total, but nowhere to park a bus.

**jemalloc**, from the FreeBSD and Facebook/Meta lineage and used by many runtimes, and **tcmalloc**, from Google, are allocators built to handle this better. They use fixed size classes, per-thread caches, and settings for **decay**, meaning how quickly unused memory goes back to the OS.

## Arenas and caches

Both keep **thread-local caches**, so most `free` calls don't need a lock.

jemalloc's **arenas** scale with the number of threads. Too many arenas waste memory; too few cause contention. A setting like `MALLOC_CONF=background_thread:true,dirty_decay_ms:…` controls how fast dirty pages are returned. tcmalloc has similar settings (`TCMALLOC_*`, and per-CPU caches in newer versions).

A spike in allocation without decay looks just like a memory leak on a Grafana chart.

```text
size classes: 8, 16, 32, ... 
thread cache → arena → mmap pages
decay: madvise(DONTNEED) over time
```

A note for Java developers: the JVM manages its own heap, so this is about **native** memory, in things like Envoy, Redis and Python extensions, or code called through JNI. Putting jemalloc under a JVM can still help native allocations like direct buffers and zlib, if you `LD_PRELOAD` it carefully. Measure; don't cargo-cult it.

## How to choose

Look at the allocator's own statistics: `malloc_stats_print` for jemalloc, or tcmalloc's pprof output.

- **If the ratio of RSS to live data stays high after a load spike,** that's fragmentation. Try jemalloc with more aggressive decay, or tcmalloc, on a single canary instance.
- **If the live data itself grew,** you have a real leak, and no allocator will save you.

glibc has also improved, and on some distributions the gap is smaller than a blog post from 2015 suggests.

Huge pages, `MADV_HUGEPAGE` and container memory limits all interact. An allocator holding on to dirty pages can push a container over its limit, because the OOM killer counts them. Set decay when you run inside tight cgroup limits.

## How to test it

1. Use `LD_PRELOAD` in **one** replica, under the same workload as the others.
2. Compare RSS and latency.
3. Watch for crashes caused by mixed allocators, such as memory freed by a different library than the one that allocated it.

For the real rollout, build your image against one allocator, rather than relying on preload order.

Read jemalloc's tuning guide and tcmalloc's design README. Then pull allocator stats from production before you rewrite any cache. Fragmentation shows up as a gap between RSS and live bytes. If you've never plotted live bytes, you're guessing.
