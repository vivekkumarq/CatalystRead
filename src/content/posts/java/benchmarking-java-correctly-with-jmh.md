---
title: "Benchmarking Java Correctly with JMH"
slug: "benchmarking-java-correctly-with-jmh"
description: "A System.nanoTime() loop around your code is not a benchmark. It's a measurement of the JIT compiler warming up. JMH exists to fix exactly that."
publishedAt: "2025-09-07"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - JMH
  - Benchmarking
  - Performance
---

Almost every Java developer has written a benchmark like this at some point: wrap the code in a loop, call `System.nanoTime()` before and after, and print the difference.

It's almost always wrong. The arithmetic is fine; the problem is that it ignores three JVM behaviours, **JIT warm-up**, **dead code elimination** and **constant folding**, and any one of them can make the result meaningless.

**JMH** (the Java Microbenchmark Harness), built by the same team that builds the JIT compiler, exists specifically to control for all three.

## Why hand-rolled benchmarks lie

```java
// Don't do this
long start = System.nanoTime();
for (int i = 0; i < 1_000_000; i++) {
    doWork(i);
}
long elapsed = System.nanoTime() - start;
```

Three separate problems hide in this loop:

1. **Warm-up.** The early iterations run in the interpreter, or under the light C1 compiler, because the method hasn't been called often enough to reach the optimising C2 compiler yet. So the measurement mixes cold and warm performance.
2. **Dead code elimination.** If the result of `doWork` is never used, the JIT is allowed to delete the call entirely. You'd be timing an empty loop, with no hint that it happened.
3. **Constant folding.** If the input is effectively constant, the JIT may work out the answer at compile time, so again you're measuring nothing real.

## What JMH does differently

JMH generates a separate harness class for each benchmark method, runs explicit warm-up rounds before measuring, and makes you consume results in a way the JIT can't optimise away.

```java
@BenchmarkMode(Mode.AverageTime)
@OutputTimeUnit(TimeUnit.NANOSECONDS)
@State(Scope.Thread)
@Warmup(iterations = 5, time = 1)
@Measurement(iterations = 5, time = 1)
@Fork(2)
public class HashingBenchmark {

    private final String input = "order-42-status-update";

    @Benchmark
    public int sha256Hash() {
        return DigestUtils.sha256Hex(input).hashCode();
    }
}
```

- **`@Warmup`** runs the method repeatedly before measuring, so C2 has compiled it. This alone fixes the biggest source of error in hand-rolled benchmarks.
- **`@Fork(2)`** runs the whole benchmark in two separate JVM processes and averages them. That evens out JIT decisions and GC state that happened to differ between one JVM and the next.
- **Returning the result**, instead of throwing it away, gives JMH's **blackhole** something to consume, so the JIT can't delete the work as unused.

## Preventing dead code elimination explicitly

When a benchmark method has no natural value to return, inject a `Blackhole` and hand it the result:

```java
@Benchmark
public void processOrder(Blackhole blackhole) {
    Order result = orderProcessor.process(sampleOrder);
    blackhole.consume(result);
}
```

This tells the JIT the computation has a visible effect, so it can't be optimised away. And you avoid the awkwardness of returning a value purely to trick the compiler.

## Comparing alternatives fairly

JMH really pays off when comparing two ways of doing the same thing. That's exactly when a naive benchmark's warm-up bias is most likely to give you a backwards answer.

| Benchmark | Mode | Score |
| --- | --- | --- |
| `hashMapLookup` | AverageTime | 12.4 ns/op |
| `treeMapLookup` | AverageTime | 41.7 ns/op |
| `arrayLinearScan` (n=10) | AverageTime | 8.9 ns/op |

A result like this, where a simple linear scan beats both maps for a ten-element collection, is the kind of surprising, size-dependent finding only a properly warmed-up, statistically sound benchmark reveals reliably. Reasoning from first principles ("maps are always faster than scanning") would have missed it.

## The practical rule

Don't trust any Java performance claim that doesn't state its warm-up iterations, fork count and JVM version. That includes blog posts, and the numbers above, which are illustrative, not measured.

If you're making a real decision from a benchmark, run it yourself with JMH, on your actual JVM and hardware. JIT behaviour, memory layout and even CPU cache effects can shift results between environments that look alike on paper.

## A real way this goes wrong

A microbenchmark times `new ArrayList` in a loop, but the results are never used, so the JIT compiles the work away. The benchmark "proves" allocation is free. A second benchmark shares one mutable list across threads, and ends up measuring a race condition.

JMH without a `Blackhole`, without warm-up, and without stating the GC and CPU affinity is a blog comment, not a measurement. Run with forks, read the allocation profiler, and compare against a profiler on the real service.

## When JMH is the wrong tool

JMH won't tell you why a web request is slow; use a production profiler for that. It's pointless for a three-line method you'll never ship. And don't optimise a nanosecond path that's 0.01% of CPU. Use JMH when you have a hot piece of code you can isolate, and you won't let the JIT delete it.
