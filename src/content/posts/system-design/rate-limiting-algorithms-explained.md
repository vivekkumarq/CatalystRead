---
title: "Rate Limiting Algorithms: Token Bucket, Sliding Window, and What Actually Fits"
slug: "rate-limiting-algorithms-explained"
description: "Fixed window, sliding window, token bucket, and leaky bucket rate limiters compared, with the burst and fairness trade-offs each one hides."
publishedAt: "2025-03-04"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Distributed Systems
  - Backend Engineering
  - Scalability
---

Rate limiting looks like a solved problem until production traffic exposes which failure mode you actually chose. Every algorithm trades off memory, precision, and burst tolerance differently, and the wrong pick tends to surface only under load, usually during an incident, not a design review.

```flow
{
 "title": "Token bucket: allow bursts, cap the average",
 "metrics": [
  "Tokens"
 ],
 "nodes": {
  "c": "📱 Client@0,50",
  "lim": "🚧 Limiter@45,50",
  "api": "🖥️ API@95,50"
 },
 "steps": [
  {
   "t": "A bucket of tokens",
   "s": "Each client has a bucket holding up to 10 tokens. It refills at 1 token a second.",
   "add": "c lim api lim-api",
   "m": {
    "Tokens": "10"
   }
  },
  {
   "t": "Requests spend tokens",
   "s": "Each request takes one token and goes through.",
   "go": [
    [
     "c>lim: req"
    ],
    [
     "lim>api: ok"
    ]
   ],
   "m": {
    "Tokens": "9"
   }
  },
  {
   "t": "A burst is fine",
   "tag": "idea",
   "s": "Ten quick requests drain the bucket, but all succeed. Short bursts are allowed.",
   "go": [
    [
     "c>lim: 9 more"
    ],
    [
     "lim>api: ok"
    ]
   ],
   "m": {
    "Tokens": "!0"
   }
  },
  {
   "t": "Empty bucket",
   "tag": "problem",
   "s": "The 11th request finds no token and gets **429 Too Many Requests** with a Retry-After header.",
   "go": [
    [
     "c>lim: req"
    ],
    [
     "lim>c!: 429"
    ]
   ]
  },
  {
   "t": "Refill",
   "tag": "result",
   "s": "A second later there's one token again. Over time the client is held to 1 request a second on average.",
   "m": {
    "Tokens": "+1"
   },
   "k": "Bucket size sets the burst; refill rate sets the long-run limit."
  }
 ]
}
```

## Fixed Window Counters

The simplest implementation increments a counter per time bucket and resets it on rollover:

```python
def allow_request(key: str, limit: int, window_seconds: int) -> bool:
    bucket = int(time.time()) // window_seconds
    redis_key = f"rl:{key}:{bucket}"
    count = redis.incr(redis_key)
    if count == 1:
        redis.expire(redis_key, window_seconds)
    return count <= limit
```

It's cheap (one key, one increment) but it has a boundary problem: a client can burn its full limit in the last second of one window and the full limit again in the first second of the next, doubling the effective rate at the edge.

## Sliding Window Log and Sliding Window Counter

A sliding window log stores a timestamp per request and counts entries within the trailing window. It's exact, but memory scales with request volume: untenable for a busy endpoint.

The sliding window counter approximates it cheaply: weight the previous window's count by how much of it still overlaps the current window.

```
current_estimate = current_window_count
    + previous_window_count * (overlap_fraction)
```

This removes the boundary spike almost entirely at the cost of one extra counter and a small approximation error. The right trade for almost every API gateway.

## Token Bucket and Leaky Bucket

Token bucket allows bursts up to the bucket capacity, refilling at a steady rate. It's the algorithm behind most cloud provider quotas because it matches how real clients behave: idle, then bursty.

```python
class TokenBucket:
    def __init__(self, capacity: int, refill_rate: float):
        self.capacity = capacity
        self.tokens = capacity
        self.refill_rate = refill_rate
        self.last_check = time.monotonic()

    def allow(self) -> bool:
        now = time.monotonic()
        elapsed = now - self.last_check
        self.tokens = min(self.capacity, self.tokens + elapsed * self.refill_rate)
        self.last_check = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False
```

Leaky bucket instead queues requests and drains them at a fixed rate. No bursts at all, just smoothing. It fits downstream systems that genuinely cannot handle spikes, like a fixed-capacity worker pool, at the cost of added latency for queued requests.

## Where the Algorithm Actually Runs

The algorithm matters less than where you enforce it once you're distributed. Per-instance counters are simple but let N instances each grant the full limit. A 10x overshoot behind ten pods. Centralizing in Redis with atomic `INCR`/Lua scripts fixes that but adds a network hop and a single point of contention.

| Scope | Consistency | Cost |
| ----- | ----------- | ---- |
| In-process | Loose (per-instance) | None |
| Redis / centralized store | Strong | Network round trip |
| Local + async sync | Approximate | Low latency, eventual accuracy |

A pragmatic middle ground: give each instance a local token bucket sized at limit/N, and periodically reconcile against a shared store. You lose exactness under uneven load distribution but keep the enforcement path off the hot request loop.

## Picking One

Match the algorithm to the traffic shape you're actually defending against: fixed window for cheap, approximate protection where bursts don't matter; sliding window counter as the default for public APIs; token bucket when legitimate clients burst and you want to allow it gracefully; leaky bucket when the thing behind you truly cannot absorb spikes. The mistake isn't picking the "wrong" one. It's not naming which failure mode (overshoot, unfairness, added latency) you're willing to live with before traffic tells you.

## A worked example

Token bucket 100 rps burst 200 per API key in Redis (`INCR` + TTL or a proper token script). Sliding window log for a stricter UX. Gateway returns 429 and `Retry-After`. You apply limits per key, not globally, plus a global ceiling. A load test shows burst allowed then smooth reject.

Fail-open vs fail-closed when Redis is down is an explicit decision.

## Failure modes

In-memory limits per pod (N times the limit). Clock skew in sliding windows. Costly limits that hit Redis more than the API. Limits on IP behind a NAT. No jitter on client retries. Token bucket that never refills due to a bug in last-refill timestamp.

Logging every reject at info for a bot flood.

## When this is the wrong tool

Rate limits are not auth. They will not stop a clever distributed botnet alone. Do not rate-limit health checks. For fairness among tenants, a quota system with credits may fit better than a generic 100 rps. Client-side rate limits are advisory. If the bottleneck is one SQL query, fix the query; a 429 is a bandage.
