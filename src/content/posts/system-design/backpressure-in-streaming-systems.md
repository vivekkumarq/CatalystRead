---
title: "Backpressure in Streaming Systems"
slug: "backpressure-in-streaming-systems"
description: "Bounded buffers, reactive pull-based demand, and log-based pull consumption: three ways streaming systems handle a slow consumer."
publishedAt: "2025-09-16"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Distributed Systems
  - Performance
  - Event-Driven Architecture
---

Picture a pipeline where one part produces data fast and the next part handles it slowly. If nothing tells the fast part to slow down, the data piles up in between until the process runs out of memory or the queue fills the disk. **Backpressure** is the "slow down" signal. It makes the whole pipeline run at the speed of its slowest step on purpose, instead of finding that limit by crashing.

```flow
{
 "title": "When the consumer can't keep up",
 "metrics": [
  "Queue length",
  "Memory"
 ],
 "nodes": {
  "p": "📤 Producer 5k/s@0,50",
  "q": "⏳ Buffer@45,50",
  "c": "⚙️ Consumer 2k/s@95,50"
 },
 "steps": [
  {
   "t": "Mismatched speeds",
   "tag": "problem",
   "s": "The producer sends 5,000 events a second but the consumer handles 2,000. The buffer in between grows every second.",
   "go": [
    [
     "p>q: 5k/s"
    ],
    [
     "q>c: 2k/s"
    ]
   ],
   "m": {
    "Queue length": "3k",
    "Memory": "200 MB"
   }
  },
  {
   "t": "Unbounded means crash",
   "tag": "problem",
   "s": "Left alone, the buffer eats memory until the process is killed, losing everything in it.",
   "note": {
    "q": "!growing"
   },
   "m": {
    "Queue length": "!9M",
    "Memory": "!7.8 GB"
   }
  },
  {
   "t": "Push back",
   "tag": "fix",
   "s": "Bound the buffer. When it's full, the producer is told to slow down or wait. That signal is **backpressure**.",
   "go": [
    [
     "q>p!: full, slow down"
    ]
   ],
   "m": {
    "Queue length": "+10k max",
    "Memory": "+300 MB"
   }
  },
  {
   "t": "Or drop, or scale",
   "tag": "result",
   "s": "If you can't slow the source, decide what to drop (oldest, sampled) or add consumers. Just don't let the buffer decide by crashing.",
   "k": "Every queue needs a limit and a plan for when it's hit."
  }
 ]
}
```

## Where the pressure comes from

Sooner or later, every pipeline has a step that's slower than the one before it. It might be an API with a rate limit, a database that writes more slowly as the table grows, or some CPU-heavy processing. Backpressure passes that slowness back up the chain, so the fast steps don't keep producing into a pile nobody can clear.

```text
[Fast producer] -> [Buffer] -> [Slow consumer]

Without backpressure: buffer grows unbounded -> OOM
With backpressure: producer told to slow down or blocks
```

## A queue with a size limit

The simplest backpressure is a queue with a maximum size. When it's full, the producer either waits (blocks) or the system deliberately rejects or drops new items (**load shedding**).

```python
from queue import Queue

# maxsize turns this into a backpressure mechanism, not just a buffer
work_queue = Queue(maxsize=1000)

def produce(item):
    work_queue.put(item)  # blocks once queue is full — this IS the backpressure

def consume():
    while True:
        item = work_queue.get()
        process(item)
        work_queue.task_done()
```

This works well inside one program. Once the producer and consumer are separate services, "wait" means holding a connection open or leaving a caller's request hanging, and that causes its own problems further up.

## Let the consumer ask for what it can handle

Reactive libraries such as Project Reactor, RxJava and Akka Streams flip the direction. Instead of the producer pushing until told to stop, the consumer asks for a set number of items it's ready for:

```java
Flux.range(1, 1_000_000)
    .onBackpressureBuffer(500)         // bounded buffer, not unbounded
    .publishOn(Schedulers.boundedElastic(), 32)  // consumer pulls in batches of 32
    .subscribe(this::process);
```

The consumer's `request(n)` calls are the backpressure signal; the producer can't send more than was asked for. This is the right model when you control both ends in one process, or over a protocol with built-in flow control, like gRPC streaming.

## When you don't control the producer: Kafka

Log-based systems like Kafka avoid the problem differently. Nothing is pushed. Consumers read at their own pace by moving a bookmark (an **offset**), and Kafka keeps the data until its retention period runs out. A slow consumer simply falls behind, and that lag is limited by retention time and disk, not by a producer that needs telling.

This is arguably the sturdiest model because no coordination is needed. The catch: if a consumer falls behind past the retention window, the oldest data is deleted, quietly rather than with a loud error.

## Pick your least-bad option

When a system is truly overloaded, every backpressure strategy comes down to three unpleasant choices:

1. **Make the producer wait.** Upstream gets slower, and that can spread.
2. **Drop data.** Pick the least important data to lose.
3. **Buffer without limit.** This only delays the crash.

No strategy avoids all three. Your job is to choose which one hurts least, on purpose, rather than getting whatever the default settings give you.

## A worked example

A producer writes 10,000 messages a second into Kafka. The consumer writes to a slow database and manages only 2,000 a second. With no backpressure, the consumer keeps pulling and stores the extra in memory until it crashes. With backpressure, the consumer pauses polling when its own bounded work queue is full (Kafka's `pause` and `resume`), and the backlog shows up as consumer lag, a number you can watch and alert on, instead of a growing heap.

The same idea appears elsewhere. An HTTP server can return 429, or stop reading from the socket so TCP itself slows the sender. Reactive streams do it with `request(n)` credits.

In a load test, the good outcome is latency rising smoothly, not a sudden cliff when garbage collection takes 30 seconds.

## Common mistakes

- Dropping messages without telling anyone.
- A thread pool with an unlimited queue.
- Retrying 429s immediately and in lockstep, so clients overload you even harder.
- Applying backpressure at the wrong step: the edge waits while the core keeps accepting work.
- Promising "at least once" delivery while holding everything in an in-memory buffer that's lost on crash.
- Pausing a Kafka consumer and never resuming it.
- Logging every dropped message at 10,000 a second, so the logger becomes the bottleneck.

## When you don't need it

If the producer is a person filling in a form, a 429 with a friendly message is enough; you don't need a reactive pipeline. Backpressure won't fix a database that's simply too small; you still need capacity. For replaying old data, let it lag in storage rather than slowing down live users. Never apply backpressure by blocking the event loop of a shared Node.js process. And batch jobs can usually just run as fast as the disk allows with a bounded thread pool.
