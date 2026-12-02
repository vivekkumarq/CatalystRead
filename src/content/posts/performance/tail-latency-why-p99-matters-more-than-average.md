---
title: "Tail Latency: Why p99 Matters More Than Average"
slug: "tail-latency-why-p99-matters-more-than-average"
description: "Why average response time hides the experience of your worst-served users, and how to measure, diagnose, and reduce tail latency in production systems."
publishedAt: "2026-04-10"
updatedAt: "2026-09-16"
category: "Performance"
tags:
  - Performance
  - Backend Engineering
  - Observability
  - Distributed Systems
---

A service with a 50 ms average response time sounds fast. It sounds much less fast when you learn that one request in every hundred takes four seconds.

An average squashes a whole spread of response times into one number, and in doing so it erases exactly the part that decides whether your unluckiest users think the product is broken.

## What the tail actually means

Percentiles describe the **shape** of response times, not just the middle:

- **p50**, the median, is what a typical request experiences.
- **p99** is what the request slower than 99% of all others experiences.

For a service handling a million requests a day, p99 describes 10,000 requests. That's not a rounding error; it's a daily audience the size of a mid-sized company.

Tail latency matters more than the average because of **compounding**. Say one page load makes 20 backend calls, and each has a 1% chance of being slow. The chance that at least one of the 20 is slow is roughly 18%, not 1%.

Modern apps are built from many chained calls (API gateways, microservices, database queries, cache lookups), and a slow tail in any one of them reaches the user far more often than the per-call percentage suggests. It's like a train journey with 20 connections: each might be on time 99% of the time, yet you'll miss one surprisingly often.

## Common causes of a long tail

- **Garbage collection pauses.** These hit whichever request happens to be running at that moment, however simple it is.
- **Connection pool exhaustion.** When demand exceeds the available connections, some requests queue behind others and inherit all their waiting time.
- **Lock contention.** Locks and mutexes cause the same queueing inside your code.
- **Noisy neighbours.** On shared infrastructure, another tenant's batch job eating CPU or disk can slow your tail without any change in your own code.
- **Cold caches.** A CDN miss, a query-plan cache miss after a restart, or a cold-started serverless function hits the slowest requests hardest. A cache hit is fast by definition; a miss pays the full cost.

## Measuring it, and making it shorter

Record percentiles directly instead of working them out from averages later. Most metrics libraries and APM tools support histogram-based percentiles natively.

```python
import time
from prometheus_client import Histogram

REQUEST_LATENCY = Histogram(
    'request_duration_seconds',
    'Request latency',
    buckets=[.01, .025, .05, .1, .25, .5, 1, 2.5, 5, 10]
)

start = time.time()
handle_request()
REQUEST_LATENCY.observe(time.time() - start)
```

The bucket boundaries matter. Too coarse and you lose detail exactly where the tail lives; too fine and the storage cost grows.

Shortening the tail usually means reducing **variation**, not speeding up the typical path:

- **Hedged requests.** Send a duplicate to a second backend if the first hasn't answered within a threshold, and take whichever returns first. A little extra load buys a much shorter tail.
- **Tight, well-tuned timeouts.** One slow dependency shouldn't drag down everything waiting on it.
- **Right-sized connection and thread pools.** Then normal load doesn't queue. This is often the single biggest win, because queueing delay is one of the most common, and least visible, causes of a long tail.

Track p99 and p99.9 as proper SLOs alongside the average, and treat a regression in them as urgently as a spike in errors. A widening tail is often the earliest sign of a capacity problem that hasn't reached the average yet.

## A real way this goes wrong

Average latency is 40 ms, but p99 is 2 seconds, because of a stop-the-world GC pause every minute plus retries that multiply the load. The SLO is based on the average, so it looks fine while customers quietly leave. Then someone "fixes" p99 by dropping slow requests.

The mistake is managing the mean. Track p99 and p99.9, hedge or shed load, and fix the actual pauses.

## When p99 isn't the thing to obsess over

If you get 20 requests a day, just look at a histogram of all of them. And never hide a slow tail by counting timeouts as successes. Tails matter when you have enough users, and enough fan-out, to make them common.
