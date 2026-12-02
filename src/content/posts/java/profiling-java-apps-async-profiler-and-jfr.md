---
title: "Profiling Java Apps with async-profiler and JFR"
slug: "profiling-java-apps-async-profiler-and-jfr"
description: "Guessing at performance problems wastes time twice: once guessing, once confirming the guess was wrong. Here's how to actually see what the JVM is doing."
publishedAt: "2025-07-04"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - Profiling
  - JFR
  - Performance
---

The fastest way to waste an afternoon on a performance problem is to guess which method is slow, optimise it, and find throughput didn't move, because the real bottleneck was somewhere else.

Java has had genuinely low-overhead profilers for years: **Java Flight Recorder** (JFR) and **async-profiler**. The only real barrier is knowing which one answers which question.

## JFR: always on, low overhead

JFR ships with every modern JDK. It's designed to run continuously in production, with overhead low enough to leave on permanently, usually well under 2%.

It records a structured stream of events: GC pauses, allocation samples, thread states, lock contention and, with the right settings, method-level samples.

```
java -XX:+FlightRecorder \
     -XX:StartFlightRecording=duration=60s,filename=recording.jfr \
     -jar app.jar
```

You can also start and stop a recording on a running process, without restarting it, using `jcmd`:

```
jcmd <pid> JFR.start duration=120s filename=recording.jfr
```

The `.jfr` file opens in JDK Mission Control, which turns the raw events into flame graphs, allocation hot spots and GC timelines.

Because JFR is always sampling cheaply, it's the right first move for "something got slower in production and I don't know why". You don't need to reproduce the problem locally; you just need a recording from the window when it happened.

## async-profiler: deeper, on demand

async-profiler is a separate open-source tool. It samples using OS-level signals (`perf_events` on Linux) rather than the JVM's internal safepoints.

That avoids **safepoint bias**, a real problem with older profilers. They could only take samples at JVM safepoints, so they over-counted code near safepoint checks, and under-counted tight loops that never hit one.

```
./profiler.sh -d 30 -f flamegraph.html <pid>
```

That command samples the running process for 30 seconds and produces an interactive flame graph. async-profiler can also sample **allocations** specifically, which is the fastest way to find the call site producing the most garbage:

```
./profiler.sh -e alloc -d 30 -f alloc-flamegraph.html <pid>
```

## Reading a flame graph

A flame graph's x-axis is **not** time. It's sorted alphabetically or by sample count, and a frame's width shows the share of samples in which that frame was on the stack. The y-axis is stack depth, with the root at the bottom.

A practical way to read one:

1. **Find the widest frames near the top of a stack,** the deepest and most specific. That's where time is actually spent, not just passed through.
2. **A wide frame low down with a narrow child** means the time is spent in that frame's own code, not in what it calls.
3. **Many separate narrow towers with the same top frame** usually means one hot method is called from many places. It's worth caching or optimising centrally, rather than at each call site.

## Which tool for which question

| Question | Tool |
| --- | --- |
| "What changed in production last hour?" | JFR, continuous recording |
| "Which method burns the most CPU right now?" | async-profiler, CPU mode |
| "What's generating all this garbage?" | async-profiler, `-e alloc` mode |
| "Are threads blocked on locks?" | JFR lock contention events, or async-profiler lock mode |
| "What does GC pause behavior look like over a day?" | JFR, long recording, Mission Control GC view |

## A habit worth building

Attach a profiler **before** forming a hypothesis, not after.

It's tempting to look at a slow endpoint and decide "it's probably the JSON serialisation". Sometimes that's right. Sometimes the real cost is a connection pool starved under load, while the serialisation code sits idle waiting for a connection. A 30-second flame graph settles it, instead of an afternoon spent optimising the wrong thing.

## A real way this goes wrong

Someone takes a 2-second CPU profile in the middle of a GC pause, and rewrites a random method. Allocation profiling is off, but the real problem is young-generation churn. Or async-profiler runs on an unsupported JDK version without the right diagnostic options, and silently samples badly.

The mistake is short, biased profiles. Capture under real load, include allocations and locks, and only change what the flame graph actually points at.

## When it's the wrong tool

A profiler won't find a missing database index; check the SQL first. Don't run high-overhead method tracing in production all week. Profile when you have a symptom and a representative load.
