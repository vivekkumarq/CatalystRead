---
title: "Where Discord Reached for Rust, and Why"
slug: "discord-rust-hot-path-rewrites"
description: "From swapping Go for Rust in the Read States service to speeding up Elixir's WebSocket handling, how Discord chose specific hot paths for a rewrite."
publishedAt: "2025-08-01"
updatedAt: "2026-09-16"
category: "Discord"
tags:
  - Engineering at Scale
  - Discord
  - Rust
  - Performance
---

Discord's engineering culture has never treated any one language as sacred:

- **Elixir** runs the gateway.
- **Python** and **Go** have both been used for services.
- Over time, **Rust** has quietly taken over a growing number of the system's hottest, most latency-sensitive paths.

What's notable isn't that Discord uses Rust. It's how **deliberately targeted** the adoption was.

There was no company-wide rewrite mandate. Each move to Rust followed the same pattern:

1. Real production data showed a specific service was an outlier for garbage collection or latency.
2. Rust was brought in as a **surgical fix** for that specific bottleneck.

## Read States: Go's garbage collector under pressure

One of the clearest, most publicly documented examples is the **Read States** service. It handles the per-user, per-channel "have you seen this message?" bookkeeping, at enormous request volume, with low, predictable latency.

Discord originally built it in Go, and it served well for a long time. But as load grew, the team saw **periodic latency spikes** that traced back to **Go's garbage collector**.

The service's memory pattern (large in-memory caches, with lots of churn) meant GC pauses showed up as visible spikes at the tail. That's easy to miss on average-latency dashboards, and painful in 99th-percentile numbers.

**Rust has no garbage collector.** It checks ownership and borrowing at compile time instead. That removed the whole class of GC latency spikes by construction.

Discord's engineers also noted that Rust's compile-time **memory safety** meant the rewrite avoided a category of bugs (use-after-free, data races) that would otherwise be a real risk when hand-optimizing such a performance-sensitive service.

```
Go service: steady latency, periodic GC-pause spikes at p99
Rust service: no GC pauses; latency variance driven by actual load, not collector behavior
```

## Speeding up Elixir at its own boundaries

Rust also found its way into the Elixir-based gateway. Not by replacing Elixir, but by **accelerating specific operations at its boundaries**, through native interoperability.

The BEAM runtime is excellent for concurrency and fault isolation. It isn't optimized for raw, CPU-bound work, like certain kinds of high-throughput encoding and serialization.

Discord called Rust from Elixir, through native interfaces, to speed up hot operations in the gateway's data path. That's the kind of work where a tight, allocation-conscious native implementation clearly beats the general-purpose BEAM doing the same computation.

The pattern:

- keep the orchestration and concurrency model in the language built for it,
- drop into Rust only for the specific CPU-bound inner loop.

That gave Discord the best of both, without rewriting the whole gateway.

## Choosing rewrites with data, not dogma

Each example started from a **concrete, measured production problem**, not a general belief that Rust is simply better.

- The Read States rewrite followed directly from observed, GC-driven tail latency.
- The Elixir acceleration followed from profiling that found specific CPU-bound bottlenecks at the runtime's boundary.

Discord's public writing consistently frames Rust as the right tool for a specific, identified job, not a wholesale platform migration.

That discipline is worth noticing. It's easy for one successful rewrite to turn into pressure for unjustified rewrites everywhere else.

## What broke as they scaled

**Go's GC isn't uniformly bad.** It becomes a product incident when the heap is large, the allocation rate is high, and the 99th-percentile target is tight. Read States, with its hot in-memory maps, is exactly that shape.

**The risk of a rewrite is semantic drift.** Unread badges are visible to users, so a faster wrong answer is a bug. Discord needed parity tests against the Go service, not just a benchmark of raw writes.

**The BEAM stayed the right home for WebSockets.** It's still the right place to hold millions of WebSocket processes.

What broke was **CPU at the edge** of that world: encoding, compression, or tight data transforms, where the BEAM's per-process GC and execution trade-offs lose to a Rust **NIF** (native implemented function).

But native code that can crash the VM is the opposite of "let it crash" isolation. So that boundary has to stay small, and well tested.

**Culture can over-apply Rust.** A culture that celebrates Rust can reach for it too often. Discord's story is useful precisely because it keeps Elixir (and historically Go) in the mix.

Scaling the *organization* means having a playbook: measure tail latency, identify GC or CPU, rewrite one box, stop.

## The same idea for a smaller team

- Flame-graph the service that pages you.
- If the time goes on GC, or on copying giant JSON blobs, consider a tighter runtime, or precomputing.
- Most CRUD APIs should stay in your main language.
- If you mix Rust into Elixir or Python, isolate it behind a clear C ABI, and treat a NIF crash as a serious design smell.
- Rewrite one service, and only once you can A/B test it.

## What to take away

- Let production tail-latency data, not intuition, show you where a garbage collector (or any runtime overhead) is costing you. GC pauses hide in averages, and show up at the 99th and 99.9th percentiles.
- A language rewrite doesn't have to be all-or-nothing. Using a fast, safe systems language just for the CPU-bound inner loop of a system written in something else is a legitimate, lower-risk pattern.
- Compile-time memory safety matters *more* in highly optimized, hand-tuned code, where avoiding GC would otherwise raise the risk of memory bugs.
- Treat each rewrite as a targeted response to a measured bottleneck. Don't let one success become a mandate to rewrite everything in the same language.
