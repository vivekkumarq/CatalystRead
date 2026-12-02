---
title: "Java Flight Recorder in Production: Events, Durations, and the Overhead Bargain"
slug: "java-flight-recorder-production-profiling"
description: "Always-on JFR: which event templates belong in prod, how to dump recordings on a stall, and what JFR will not tell you that async-profiler will."
publishedAt: "2026-09-03"
category: "Java"
tags:
  - Java
  - JFR
  - Profiling
  - Observability
sources:
  - title: "Java Flight Recorder"
    publisher: "Oracle JDK documentation"
    url: "https://docs.oracle.com/en/java/javase/21/jfrog/java-flight-recorder.html"
  - title: "JEP 328: Flight Recorder"
    publisher: "OpenJDK"
    url: "https://openjdk.org/jeps/328"
---

Java Flight Recorder (JFR) is the JDK's built-in event recorder. It keeps recent events in a **ring buffer**, and it's designed to stay switched on in production with little overhead, as long as you choose the right set of events. It works like an aircraft's black box.

It records method samples, allocation samples, GC pauses, lock contention, I/O, and your own custom `jdk.jfr.Event` subclasses, all into a `.jfr` file. You can open that file in JDK Mission Control, or read it with `jfr print`. Once you have a 60-second recording from the bad minute, you no longer have to guess which endpoint is slow.

This isn't a rerun of "how to use async-profiler". async-profiler shines at wall-clock and allocation flame graphs, with a simple agent. JFR shines at **events you can line up against each other**, like GC plus allocation plus parked threads, with a supported, always-on story.

## Templates control the overhead

The first choice is between the `default` and `profile` settings:

- **`default`** has overhead that's usually just noise. Start with this in production.
- **`profile`** adds more method sampling and allocation events. The overhead becomes measurable if you have a tight latency SLO, so use it on a canary, or for a timed recording.

A simple runbook: `jcmd <pid> JFR.start name=on name=prod settings=default`, and `JFR.dump` when an incident happens. Filling the disk with endless recordings is an own goal, so set `maxage` and `maxsize`.

```text
jcmd $PID JFR.dump name=prod filename=/var/tmp/stall.jfr
```

Custom events should be **duration events** wrapped around something like a repository call, not one log line per row. High-frequency custom events will dominate CPU and file size. Use thresholds, so you only record, say, I/O slower than N milliseconds.

## What to look at first in a recording

- GC pause events, compared with application threads that are parked.
- Allocation samples pointing at a deserialiser.
- Socket read times that match a slow dependency.
- Class loading inside a hot loop (it still happens).
- Virtual-thread pinning, which newer JFR event sets record. If you're on virtual threads (Project Loom), use a JDK that captures it.

JFR won't always give you a perfect wall-clock flame graph of native code, so mix tools. But don't run three profilers at once on the JVM that's having the incident, unless you know how they interfere with each other (through safepoints and signals).

## Safety and privacy

Recordings contain method names, thread names, URLs if you put them in events, and sometimes strings that look like queries. Treat `.jfr` files as production data. Don't attach one to a public support ticket. Turn off events that capture argument values unless you need them.

Read JEP 328 to see why JFR was added to OpenJDK. Then put `JFR.dump` in your incident runbook, next to thread dumps. A 30-second recording from the actual stall is worth more than an hour of trying to reproduce it on a laptop without production's GC settings.
