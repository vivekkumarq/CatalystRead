---
title: "Message Queues vs. Event Streams: Picking the Right Backbone"
slug: "message-queues-vs-event-streams"
description: "Message queues and event streams solve different problems. A practical comparison of consumption models, ordering, replay, and backpressure."
publishedAt: "2025-03-21"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Message Queues
  - Distributed Systems
  - Event-Driven Architecture
---

People use "message queue" and "event stream" as if they meant the same thing. They don't. They're built for different jobs, and picking the one you're used to rather than the one that fits is a common regret six months into production.

## The real difference: who gets each message

A classic **queue**, like SQS or RabbitMQ, hands each message to exactly **one** worker. The worker does the job, confirms it, and the message is deleted. That's ideal for tasks with a single owner: resize this image, send this email, charge this card.

An **event stream**, like Kafka, Kinesis or Pulsar, works more like a logbook that's only ever added to. Many separate readers (consumer groups) can each read the same events at their own pace, and each keeps its own bookmark (its **offset**). Nobody "takes" an event. It's a lasting record that any number of systems can read, read again, or ignore.

```text
Queue:    Producer -> [msg] -> one consumer -> ack -> gone
Stream:   Producer -> [event, event, event...] -> consumer group A (offset 104)
                                                 -> consumer group B (offset 9821)
```

## Ordering, replay and how long data is kept

Queues usually keep order only within one queue or one partition key, and once a message is confirmed it's gone for good. There's no "replay yesterday's traffic".

Streams keep events for a set period, or forever if you have the storage, and keep them in order within each partition. That makes **replay** easy: rebuild a report table, fill a brand-new consumer with history, or reprocess after fixing a bug, just by moving a bookmark back. That's why streams are the usual backbone for event sourcing and change-data-capture pipelines. The log itself is the source of truth.

## Slowdowns and sending to many readers

With a queue, slowness is easy to see: if workers fall behind, the queue gets longer, so you add workers or turn some work away. Sending the same message to several independent systems takes extra setup, like SNS fanning out to several SQS queues, one per subscriber.

With a stream, many readers come free; every consumer group reads on its own. But slowness is sneakier. A slow consumer group doesn't block anyone; it just falls behind. If it falls behind past the retention period, the events it never read are deleted without any error. So with streams you **must** watch consumer lag. It's the difference between "running late" and "lost data".

## Picking one, or both

- Use a **queue** when each piece of work is a separate task with one owner and you want simple, fast delivery.
- Use a **stream** when several systems need the same events, you need replay or an audit history, or you're building read models from one central log.
- Many real systems use both: a stream as the main record, with queues hanging off it for task-style work. For example, a Kafka topic feeds an SQS queue that drives a pool of workers with strict per-item retries and a **dead-letter queue** (DLQ), a holding area for messages that keep failing.

The deciding question usually isn't speed or volume; modern tools handle either. It's this: does more than one system need to read this event, and will you ever need to replay it? If the answer to either is yes, you're building a stream, whatever you call it.

## A worked example

Order confirmation emails go through a work queue (SQS or RabbitMQ). Each email is sent once and the message is deleted. Several workers compete for messages.

"Order placed" events go to a Kafka topic kept for 7 days. Billing, analytics and a new reporting service each read it independently. When the reporting service launches, it replays the last week to fill itself in. You can't do that with SQS.

So billing work fits a queue, and an analytics indexer fits a stream.

## Common mistakes

- Using Kafka as a simple queue with one consumer group, then being surprised by disk usage.
- Using SQS as an event log, then discovering there's no replay.
- Saving audit history in a queue, so it disappears once consumed.
- No dead-letter queue, so one bad message ("poison message") gets retried forever. In a stream it can block a whole partition.
- Assuming a queue keeps order when it isn't a FIFO queue.
- Running many separate queues for fan-out when one stream would be cheaper to operate.
- Putting huge payloads in the broker. Store the file elsewhere and send a reference.

## When you don't need either

If a user is waiting for the answer right now, a normal HTTP call is enough. Don't add a queue in front of a single-threaded worker "for scale" without measuring first. A stream is overkill for ten messages a day. For request and response, an RPC call with a timeout is simpler. And if you need a database write and a message to stay in step, set up a transactional outbox first, then pick the tool. Neither one is a database.
