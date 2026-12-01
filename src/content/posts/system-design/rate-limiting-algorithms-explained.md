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

A rate limiter decides how many requests a client may make in a given time, say 100 a minute, and rejects the rest. It sounds simple. The catch is that each algorithm fails in a different way, and you usually find out which one you picked during an incident, not a design review.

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

## Fixed window counter

The simplest version keeps one counter per time slot (say, per minute) and resets it when the slot ends:

```python
def allow_request(key: str, limit: int, window_seconds: int) -> bool:
    bucket = int(time.time()) // window_seconds
    redis_key = f"rl:{key}:{bucket}"
    count = redis.incr(redis_key)
    if count == 1:
        redis.expire(redis_key, window_seconds)
    return count <= limit
```

It's cheap: one key and one increment. But there's a gap at the edges. A client can use its full limit in the last second of one minute and its full limit again in the first second of the next, so for a moment it gets double the rate.

## Sliding windows

A **sliding window log** saves a timestamp for every request and counts how many fall in the last 60 seconds. It's exact, but memory grows with traffic, which is too expensive for a busy API.

The **sliding window counter** gets close to that for almost no cost. It keeps two counters, this minute and last minute, and counts part of last minute depending on how much of it still overlaps:

```
current_estimate = current_window_count
    + previous_window_count * (overlap_fraction)
```

If you're 15 seconds into this minute, 75% of last minute still counts. This almost removes the edge spike, for one extra counter and a tiny bit of inaccuracy. It's the right choice for most API gateways.

## Token bucket and leaky bucket

A **token bucket** holds up to N tokens and refills at a steady rate. Each request spends a token; no tokens means rejected. Because the bucket can be full when a client wakes up, short bursts are allowed. That matches how real clients behave, idle and then busy, which is why most cloud provider quotas use it.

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

A **leaky bucket** works differently: it puts requests in a queue and lets them out at a fixed pace, like water dripping from a hole. There are no bursts at all, just a smooth flow. Use it when the thing behind you really can't handle spikes, such as a fixed pool of workers. The price is that queued requests wait longer.

## Where you enforce it matters more

Once you run several copies of your service, where the counter lives matters more than which algorithm you chose. If each copy keeps its own counter, ten copies each allow the full limit, so a client can get ten times what you intended. Keeping the counter in Redis, using atomic `INCR` or a Lua script, fixes that but adds a network round trip and one shared point everyone hits.

| Scope | Consistency | Cost |
| ----- | ----------- | ---- |
| In-process | Loose (per-instance) | None |
| Redis / centralized store | Strong | Network round trip |
| Local + async sync | Approximate | Low latency, eventual accuracy |

A practical middle ground: give each copy a local token bucket with limit/N tokens, and sync with a shared store every so often. It's less exact when traffic is uneven, but checking a request stays fast.

## Which one to pick

- **Fixed window** for cheap, rough protection where bursts don't matter.
- **Sliding window counter** as the default for public APIs.
- **Token bucket** when real clients burst and you want to let them.
- **Leaky bucket** when whatever sits behind you truly can't absorb spikes.

None of these is wrong. What hurts is not deciding up front which weakness you'll accept: letting through too much, being unfair to some clients, or adding delay.

## A worked example

Give each API key a token bucket of 100 requests a second with bursts up to 200, stored in Redis with a small script. When a client is over the limit, the gateway returns **429 Too Many Requests** with a `Retry-After` header telling it when to try again. Apply limits per API key, plus one overall ceiling to protect the system. A load test should show the burst being allowed, then a steady stream of 429s.

Decide ahead of time what happens if Redis goes down: let everything through (fail open) or block everything (fail closed).

## Common mistakes

- Counting in each pod's memory, so the real limit is N times higher.
- Clocks that disagree between servers, which skews sliding windows.
- A limiter so heavy it puts more load on Redis than the API itself gets.
- Limiting by IP address when many users share one office or mobile network.
- Clients that retry immediately and all at once, with no random delay.
- A token bucket bug that never refills.
- Logging every rejected request during a bot flood, which floods your logs too.

## When rate limiting isn't the answer

A rate limit isn't authentication, and on its own it won't stop a large botnet. Don't rate-limit health checks. For fairness between paying customers, a quota or credit system may fit better than a flat "100 per second". Limits set in client code are only a request; the server has to enforce them. And if the real bottleneck is one slow SQL query, fix the query, because a 429 only hides the problem.
