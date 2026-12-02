---
title: "How the JIT Compiler Actually Optimizes Your Code"
slug: "how-the-jit-compiler-optimizes-your-code"
description: "The JVM doesn't run your bytecode as-is for long. Here's what C1, C2, and tiered compilation actually do, and why your benchmarks lie without warmup."
publishedAt: "2025-03-28"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - JVM
  - JIT
  - Performance
---

Java code starts out as **interpreted bytecode**: slow, but ready to run straight away. As the program runs, the JVM keeps promoting "hot" methods to native machine code, as it learns which parts of your program actually matter.

That's why a Java microbenchmark that skips warm-up is measuring the interpreter, not your algorithm. It's also why the same method can run ten times faster after a minute of steady traffic than on its first call.

## Tiered compilation: two compilers, not one

Modern HotSpot has two just-in-time (JIT) compilers with different goals, and by default uses both, one after the other:

- **C1, the client compiler,** compiles quickly with light optimisation. Its job is to get off the interpreter fast.
- **C2, the server compiler,** compiles slowly but aggressively, with inlining, loop unrolling and escape analysis. It produces much faster code, at a higher compilation cost.

With **tiered compilation**, a method moves through five levels: interpreted, then C1 with light profiling, then more thorough C1 tiers, and finally C2. It reaches C2 once it's been called often enough, and the JVM has gathered enough profiling data, to justify the expensive compilation.

It's a bit like learning a commute: the first trips use the map, and once you've done the route enough times, you take the shortcuts without thinking.

```
-XX:+PrintCompilation
```

This flag prints every method as it's compiled, and at which tier. It's the fastest way to check whether your hot path has actually reached C2, or is stuck lower down.

## Inlining: the optimisation that unlocks the others

**Inlining** means replacing a method call with the body of the method being called. It's arguably C2's most important optimisation, because many others depend on it.

A small method that's called often, like a getter, a comparator or an `equals` check, gets copied straight into its caller. That removes the cost of the call, and exposes more code to further optimisations like dead code elimination.

```java
// This getter is a prime inlining candidate: small, final, called constantly
public final class Point {
    private final int x, y;
    public int x() { return x; }
    public int y() { return y; }
}
```

The JVM has an inlining budget. Methods above a certain bytecode size (`-XX:MaxInlineSize`, 35 bytes by default) generally aren't inlined, unless they're hot enough to qualify for a bigger limit. That's one practical argument for small methods: not just readability, but real eligibility for inlining.

## Escape analysis and scalar replacement

C2 can work out that an object never **escapes** the method that created it: it's never returned, stored in a field, or passed anywhere else. When it can prove that, the JVM can skip the heap allocation entirely, and keep the object's fields as local variables, sometimes even in CPU registers.

```java
double distance(int x1, int y1, int x2, int y2) {
    Point a = new Point(x1, y1);  // may never actually allocate on the heap
    Point b = new Point(x2, y2);
    return Math.hypot(a.x() - b.x(), a.y() - b.y());
}
```

If `a` and `b` never leave this method, C2 can apply **scalar replacement**: break the object into its separate fields and remove the allocation, along with the garbage collection work it would have caused. This only happens once the method is hot enough for C2; the interpreter and C1 don't do escape analysis.

## Deoptimisation: when the JVM changes its mind

C2 optimises aggressively, based on assumptions from profiling. For example, if a call site has only ever seen one implementation of an interface, C2 can inline it as if it were final.

If that assumption later breaks, say a second implementation appears at runtime, the JVM **deoptimises**. It throws away the compiled code, falls back to the interpreter for that method, then recompiles with the new information.

```
-XX:+PrintCompilation -XX:+UnlockDiagnosticVMOptions -XX:+PrintDeoptimization
```

Frequent deoptimisation is a real performance warning sign. It usually means a call site sees so many types that the JIT can't settle on an assumption. That often comes from using interfaces where a concrete type would do, or from **megamorphic** call sites (ones that see many different implementations) in generic frameworks.

## Why this matters for benchmarking

Any measurement taken before a method reaches its final compilation tier is measuring the JIT warming up, not your code's real performance. That's the whole reason JMH exists, instead of "just time it with `System.nanoTime()`"; it has its own article. The short version: never trust a Java performance number from a run shorter than a few seconds of sustained load.

## A real way this goes wrong

A developer inlines code by hand, copying a method 15 times "to help the JIT". Later a bug gets fixed in only 3 of the copies. Someone else tests escape analysis on a JVM running with `-Xint`, where the JIT is switched off, and ships a conclusion. A megamorphic call site stays slow, while the team blames GC.

The mistake is optimising without a profile. Let HotSpot see the hot paths, keep types monomorphic where it matters, and check with PrintCompilation or async-profiler, not folklore.

## When this is the wrong tool

JIT trivia won't fix an N+1 query. Don't disable the JIT in production to "make it fair". Micro-optimising before running a profiler is the wrong order. Care about the JIT when a hot method shows up in a flame graph.
