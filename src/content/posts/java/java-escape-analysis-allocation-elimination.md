---
title: "Escape Analysis: When the JVM Allocates Your Objects on the Stack (or Not at All)"
slug: "java-escape-analysis-allocation-elimination"
description: "How HotSpot decides an object never leaves a method, what scalar replacement actually removes, and how to read JFR when allocation still spikes."
publishedAt: "2026-09-03"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - JVM
  - Performance
  - JIT
---

Java looks like it puts every object on the heap. But HotSpot's **escape analysis** can prove that a new object never becomes visible to another thread, or stays reachable on the heap after the method returns.

When it can prove that, the JIT may **scalar-replace** the object: split it into separate fields held in registers or on the stack, and skip the heap allocation entirely.

That's why a tight loop that creates a new `Point` on every iteration isn't automatically a GC disaster. It's also why one innocent line that stores that `Point` in a list destroys the optimisation.

## Escape states, informally

- **No escape:** only the method that created the object uses it. It's a candidate for scalar replacement.
- **Argument escape:** it's passed to a method the compiler can't see into. Simpler schemes might still put it on the stack, but HotSpot is conservative.
- **Global escape:** it's stored in a static, a heap field, or shared with another thread. It goes on the heap.

```java
static int manhattan(int x, int y) {
    Point p = new Point(x, y); // often eliminated
    return Math.abs(p.x) + Math.abs(p.y);
}

static Point leak(int x, int y) {
    Point p = new Point(x, y);
    CACHE.add(p); // global escape — allocation stays
    return p;
}
```

Locks on an object that doesn't escape can be removed too; this is called **lock elision**. If no other thread can see the object, the lock is just theatre.

## Why production code still allocates

Some things keep the allocation no matter what:

- reflection;
- `Object[]` varargs;
- storing the object in an array the compiler treats as escaping;
- iterators from an enhanced `for` loop over a custom collection, which often escape;
- **autoboxing**, a classic: `map.get` returning an `Integer` allocates when the JIT can't prove otherwise.

Allocation profiling with JFR tells you the truth. If `Point` still dominates allocations in a loop you thought was scalar-replaced, look at what the JIT actually saw: logging, an interface call it won't inline, or a debug `System.out` you left in. `-XX:+PrintEscapeAnalysis` is a diagnostic flag, not something for production.

## Writing code the JIT can optimise

- Keep hot objects short-lived and inside the method.
- Prefer primitives in hot loops.
- Don't "optimise" by sharing a mutable buffer across threads without measuring. You may lose more to contention than you'd lose to a cheap young-generation allocation.

Escape analysis is one reason the boring style, with local variables and small methods the JIT inlines, is often faster than a clever object pool.

When someone says "Java always garbage-collects my DTOs", ask for an allocation profile from a **warmed-up** JIT, not from `-Xint`. Interpreted mode allocates everything. The compiler is the other half of the language.

## Watching it happen

In source, `manhattan` allocates a `Point`. After C2 compiles it, JFR shows no `Point` allocations in a tight loop; the fields live in registers.

Add `CACHE.add(p)`, and the same JFR run is dominated by `Point` objects and a growing `ArrayList`. A one-line source change flipped escape analysis's answer from "no escape" to "global escape".

A third version passes `p` into an interface method the JIT can't inline, like a `debugLog(Object o)` whose implementation keeps changing. The allocation often comes back. Inlining and escape analysis go hand in hand.

## Common mistakes

- **Profiling in interpreted mode,** or during warm-up, then "proving" Java allocates everything.
- **Varargs `Object...`** wrapping primitives on a hot path.
- **A shared, mutable `Point` pool across threads** to "help the GC", paying for contention and leftover correctness bugs.
- **Reading `-XX:+PrintEscapeAnalysis` in production.** It's a diagnostic flag that produces huge logs, not a control knob.
- **Assuming records always get scalar-replaced.** They follow the same escape rules; a record stored in a list is still a heap object.
- **Trusting a benchmark** that showed no allocations, then storing those small objects in a field in production. They escape, and GC comes back.
- **Folklore flags** like `-XX:+DoEscapeAnalysis` on a JVM where it's already on by default, which changes nothing.

If the object's identity is observed, stored, or passed to code that can't be inlined, it allocates. Measure with JFR allocation profiling, not hope.

## When not to care

Don't worry about allocations that die young and don't show up in a CPU or p99 profile. Don't micro-optimise DTO allocation at a boundary you hit ten times per request. Native code and JNI are invisible to the JVM anyway. If the profiler points at Jackson or SQL, fix that first. And escape analysis is never a reason to write unreadable code. Write clear code, and optimise the allocations the profiler actually shows.

## Checklist

- Allocation profiles come from a warmed-up JIT, running the same workload as the SLO.
- Hot objects stay inside their method, with no debug `toString` that stores them.
- The tightest loops use primitives, and autoboxing has been checked.
- No cross-thread object pool without a measurement proving it beats normal allocation.
