---
title: "jcstress: Concurrency Testing That Treats the JMM as an Adversary"
slug: "jcstress-concurrency-testing"
description: "OpenJDK's jcstress harness: litmus tests, outcome histograms, and how to catch publication bugs that unit tests will never see."
publishedAt: "2026-08-31"
category: "Java"
tags:
  - Java
  - Concurrency
  - Testing
  - JVM
sources:
  - title: "jcstress: Java Concurrency Stress tests"
    publisher: "OpenJDK"
    url: "https://github.com/openjdk/jcstress"
  - title: "Sample jcstress tests in the JDK"
    publisher: "OpenJDK"
    url: "https://github.com/openjdk/jdk/tree/master/test/jdk/org/openjdk/jcstress"
---

JUnit on a quiet laptop won't show you a stale `config` reference. That bug only happens when two CPU cores, the JIT and a thousand iterations line up just so.

**jcstress**, the OpenJDK concurrency stress harness, is built for exactly that. You declare:

- **actor** methods, which run at the same time on different threads;
- a **state** object they share;
- a **result** that records what each actor saw.

The harness runs a huge number of iterations, varies how the code is compiled, and prints a histogram of the outcomes it saw. You mark which outcomes are acceptable, and any forbidden outcome fails the test.

## A litmus test, not a business test

You're not testing the checkout service. You're testing a **publication protocol**: how one thread hands data safely to another.

A typical case: thread 1 writes some fields, then publishes a reference. Thread 2 reads the reference, then reads the fields. Under the Java Memory Model, without a happens-before edge between them, thread 2 can see `(ref != null && field == 0)`: the reference arrived, but the data didn't. jcstress will try its hardest to make that happen.

```java
@JCStressTest
@Outcome(id = "0, 0", expect = ACCEPTABLE, desc = "default")
@Outcome(id = "1, 1", expect = ACCEPTABLE, desc = "ok")
@Outcome(id = "1, 0", expect = FORBIDDEN, desc = "saw ref, missed field")
public class Publish {
  @Actor public void writer(S s) { s.x = 1; s.v = 1; }
  @Actor public void reader(S s, II_Result r) { r.r1 = s.v; r.r2 = s.x; }
}
```

(A real test uses jcstress's annotations and result classes properly; the point here is the histogram, not this sketch.)

Make `v` volatile, and the `1, 0` outcome should disappear. That's the whole method: **predict the possible outcomes from the memory model, then demand that the JVM matches**.

## Running it so the result means something

- Use the jcstress fat JAR, or the Maven plugin.
- Run it on the CPU you care about. AArch64 and x64 reorder memory operations differently.
- Don't run only under `-Xint`. You want the actors compiled by C2, because that's where the reordering happens.
- Treat `INTERESTING` outcomes as "the harness saw something you should classify".
- A forbidden outcome that only appears now and then is still a bug.

jcstress is a poor fit for "this servlet should return 200". It's a great fit for custom concurrent queues, object pools, lazy initialisation, and any `Unsafe` or `VarHandle` code you were dared to write.

If you only use `ConcurrentHashMap` and `synchronized`, you may never need it, until the day you write a cache with a plain `HashMap` and a boolean flag.

## Complementary tools

- **TLA+** lets you specify and check a protocol design.
- **jcstress** tests how your Java version of it actually compiles and runs.
- **JMH** measures speed. Don't use it to test correctness.

Other ecosystems have thread sanitisers. On the JVM, jcstress plus code review is the practical pair.

Read the OpenJDK jcstress README, and a few of the tests under `test/jdk`. Then pick one racy class in your repo and write down a forbidden outcome. If you can't name a forbidden outcome, you don't understand the protocol yet, and a unit test won't either.
