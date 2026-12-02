---
title: "The Tail at Scale: Hedged Requests and Why p99 Is a Systems Problem"
slug: "tail-latency-hedged-requests-dean"
description: "Dean and Barroso, CACM 2013: latency variability, hedged and tied requests, and the queueing that makes averages look fine."
publishedAt: "2026-08-16"
category: "Performance"
tags:
  - Performance
  - Latency
  - Distributed Systems
  - Reliability
sources:
  - title: "The Tail at Scale"
    author: "Jeffrey Dean and Luiz André Barroso"
    publisher: "Communications of the ACM, 2013"
    url: "https://research.google.com/pubs/pub40801.html"
  - title: "The Power of Two Choices in Randomized Load Balancing"
    author: "Michael Mitzenmacher"
    publisher: "IEEE TPDS"
    url: "https://ieeexplore.ieee.org/document/954642"
---

Google's paper "The Tail at Scale" (Jeffrey Dean and Luiz Barroso, CACM 2013) is the source of **hedged requests**, and of the answer to "why is our p99 twenty times our p50?".

The key idea: when one request fans out to many backend calls, a backend that's slow only 1% of the time makes the **parent** request slow far more often. With `n` backends, the chance that at least one is slow is `1 - 0.99^n`, and that grows fast.

These small slowdowns come from garbage collection, compaction, packet loss, noisy neighbours and queueing, not from one bad algorithm. The average hides them. Users feel the parent request waiting.

```flow
{
 "title": "Hedged requests cut the slow tail",
 "metrics": [
  "p99"
 ],
 "nodes": {
  "c": "💻 Client@0,50",
  "a": "🖥️ Replica A@70,12",
  "b": "🖥️ Replica B@70,88"
 },
 "steps": [
  {
   "t": "Usually fast",
   "s": "Most requests to replica A return in 10 ms.",
   "go": [
    [
     "c>a: get"
    ],
    [
     "a>c: 10 ms"
    ]
   ],
   "m": {
    "p99": "!250 ms"
   }
  },
  {
   "t": "Sometimes slow",
   "tag": "problem",
   "s": "Now and then A pauses for garbage collection or a noisy neighbour, and one request takes 250 ms.",
   "note": {
    "a": "!GC pause"
   }
  },
  {
   "t": "Send a backup",
   "tag": "fix",
   "s": "If A hasn't answered within the usual p95 time, send the same request to replica B too.",
   "go": [
    [
     "c>a: get"
    ],
    [
     "c>b: hedge after 15 ms"
    ]
   ]
  },
  {
   "t": "Take the first answer",
   "tag": "result",
   "s": "B answers quickly; cancel A. Extra load is only a few percent, but the slow tail mostly disappears.",
   "go": [
    [
     "b>c: 12 ms"
    ]
   ],
   "m": {
    "p99": "+30 ms"
   },
   "k": "Only hedge requests that are safe to send twice."
  }
 ]
}
```

## Variability is part of the workload

Even identical machines have a long tail of slow responses. If you wait for **all** of 50 backend services, you inherit the slowest one. If you wait for the **first** of two replicas to answer, you cut that, as long as the replicas slow down independently.

Dean and Barroso describe two techniques:

- **Hedged requests:** if the first request hasn't returned after a short delay, send a duplicate to another replica, use whichever answers first, and cancel the other.
- **Tied requests:** send two at once, with a cancellation protocol so the slower one can stop working as soon as the other starts.

```text
parent fans out to 50 leaves
P(parent slow) ≈ 1 − (1 − P(leaf slow))^50
hedge: second request after p95 wait of the first
```

The cost is extra load. If every client hedges immediately, you double your traffic and make the tail **worse**. So:

- hedge only after a delay matched to the real p95;
- hedge only on the critical path;
- hedge only requests that are safe to repeat.

That last point isn't optional. Charging someone twice is not a latency improvement.

## What else the paper recommends

- **Split big requests into smaller parallel ones,** but only if you're also managing the tail.
- **Use latency-aware load balancing:** send work to the replica with the shorter queue, or pick two at random and choose the less busy.
- **Separate small and huge requests,** so a big scan doesn't sit in front of an interactive request.
- **Keep queues short.** A long server queue is a tail factory.
- **Degrade gracefully under load,** by dropping optional fan-out calls. That's a product decision, not just an infrastructure one.

## In today's stacks

gRPC retries with backoff are **not** hedging. Hedging means sending a speculative duplicate **in parallel**. Some service meshes offer it; measure how much extra traffic it creates. Hedged database reads against replicas need care if users must see their own writes.

Read the paper's figures on fan-out. Then plot p50 and p99 for one parent endpoint, and switch off a retry that was firing immediately. If both p99 and CPU drop, you were DDoSing yourself in the name of reliability. The tail is a queueing problem with a cancellation protocol, not a reason to buy a bigger instance.
