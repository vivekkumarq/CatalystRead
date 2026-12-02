---
title: "Profiling Before Optimizing: A Workflow"
slug: "profiling-before-optimizing-a-workflow"
description: "The fastest way to waste a sprint is optimizing code that was never the bottleneck. A repeatable workflow for measuring before you touch anything."
publishedAt: "2024-09-26"
updatedAt: "2026-09-16"
category: "Performance"
tags:
  - Performance
  - Profiling
  - Engineering Practices
  - Debugging
---

The most expensive mistake in performance work isn't a bad optimisation. It's a **good** optimisation applied to code that was never the bottleneck.

An engineer spends three days making a function twice as fast, ships it, and total request latency doesn't move, because that function accounted for 4% of the time. Profiling before optimising isn't a nice habit; it's the only way to know whether those three days were worth spending at all.

## Start with a number, not a hunch

"This feels slow" is a reason to investigate, not a target. Before touching any code, measure what users actually experience: page load time, API response time at a specific percentile, or job completion time. Measure under the same conditions you'll use after the change.

Without that baseline, you can't tell a real improvement from noise. And noise is bigger than most people expect: network jitter, cache state and background load can easily swing a measurement by 20% from one run to the next.

Pick the percentile that matches what you're trying to fix. The median and the p99 are often caused by completely different things:

- the **median** is usually about how efficient the normal path is;
- **p99** is usually about one slow path, lock contention, or occasional garbage-collection pauses.

Optimising the wrong percentile is a quieter version of optimising the wrong function.

## Profile instead of guessing

Once you know something really is slow, a **profiler** tells you where the time actually goes, instead of where you assume it goes.

**CPU profilers** show which functions use CPU or wall-clock time, and flame graphs are the most useful way to view them. They're the right tool when a process is maxing out a core. They're the wrong tool when the process is mostly **idle and waiting**, on a database, a downstream service or a lock, which is a far more common cause of slowness in web backends than raw CPU cost.

```bash
# Sampling a running Node process without restarting it
node --prof app.js
node --prof-process isolate-*.log > profile.txt
```

For slowness caused by waiting on I/O, **distributed tracing** is the better lens. It shows the waterfall of calls a single request makes, which reveals problems a profiler on any one service would miss completely:

- an N+1 query pattern spread across a loop;
- a chain of calls running one after another that could run in parallel;
- a downstream service that's slow for reasons your code can't see.

## Change one thing, measure again, repeat

After finding a bottleneck, the instinct is to fix everything the profile showed in one go. Resist it. Change one thing, measure again under the same baseline conditions, and confirm the number actually moved before the next change.

That catches two problems: optimisations that help less than they looked like they would on paper, and optimisations that help on their own but interact badly with something else you changed at the same time.

It also protects you from the most common profiling trap: chasing whatever the flame graph makes visually obvious. A wide bar means a function took a lot of total time, not that shrinking it is easy, safe, or worth the effort compared with a narrower bar elsewhere that happens to have a much simpler fix. Profiling tells you where the time is; your judgement decides which place is worth an afternoon.

## A real way this goes wrong

A team spends a week micro-optimising JSON serialisation, when a profile would have shown a 400 ms synchronous file-system call. Or they capture a profile on an idle laptop, which looks nothing like production.

The mistake is skipping a realistic load. Profile under production-like traffic, change the biggest item, and measure again.

## When profiling isn't the first step

If you have no slow-query log and the API is actually waiting on a lock, a CPU profile won't help. Don't spend 200 ms of curiosity profiling a service whose dashboard is green, either. Profile when users feel the slowness and you can reproduce it. And if a staging run at production-like volume doesn't reproduce the benefit, ship a smaller change you can revert in one deploy.
