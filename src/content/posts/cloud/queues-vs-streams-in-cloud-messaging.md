---
title: "Queues vs Streams in Cloud Messaging: Picking the Right Primitive"
slug: "queues-vs-streams-in-cloud-messaging"
description: "The real architectural differences between message queues and event streams, and why picking the wrong one causes problems that only show up under load."
publishedAt: "2025-11-03"
updatedAt: "2026-09-16"
category: "Cloud"
tags:
  - Cloud
  - Messaging
  - Architecture
  - AWS
---

Queues and streams both carry messages from a producer to a consumer. It's tempting to treat SQS and Kinesis (or Kafka) as interchangeable, differing mainly in throughput.

The real difference is in **how messages are delivered** and **how consumers relate to the data**. Pick the wrong one and you hit a real architectural problem as soon as you need a second consumer, or need to replay history.

## Reading removes it, or reading leaves it

**A queue** distributes work. Each message goes to one consumer, that consumer processes it, and the message is deleted. Think of a ticket queue at a deli counter: once your number is called, it's gone.

If a second team wants the same messages for a different purpose, a standard queue can't share them. Whoever grabs a message first takes it, and the second consumer can't replay it.

```python
# SQS: a message consumed here is gone for everyone else
response = sqs.receive_message(QueueUrl=queue_url, MaxNumberOfMessages=10)
for msg in response.get('Messages', []):
    process(msg)
    sqs.delete_message(QueueUrl=queue_url, ReceiptHandle=msg['ReceiptHandle'])
```

**A stream** keeps messages for a set retention period. Several independent **consumer groups** can each track their own reading position, called an **offset**. Think of a newspaper archive: anyone can read it, from wherever they left off.

```python
# Kinesis: multiple consumers can each read from their own position
records = kinesis.get_records(ShardIterator=shard_iterator, Limit=100)
# a second, independent consumer reads the same records from its own iterator
```

That's the real dividing line: a read that removes the message, versus a durable log where each reader keeps its own place. Not throughput.

## When to use a queue

Queues are great for sharing out work: a pool of workers pulls jobs, each job should be handled exactly once by exactly one worker, and no other system needs to replay the same events.

Classic examples are processing orders, resizing images and sending emails.

```yaml
# SQS with a dead-letter queue for failed processing attempts
RedrivePolicy:
  deadLetterTargetArn: !GetAtt OrderProcessingDLQ.Arn
  maxReceiveCount: 3
```

A **dead-letter queue** moves a message aside after it fails processing several times (three, here), so it stops blocking the rest. It's a natural fit for queues. It doesn't map neatly onto streams, where one consumer group failing shouldn't remove data that other groups still need.

## When to use a stream

Streams fit **fan-out** and event-sourcing: the same events must reach several independent systems, each for its own purpose. For example, an analytics pipeline, a search index updater and a notification service, all reading the same "order placed" events without getting in each other's way.

```yaml
# Kafka topic consumed independently by three consumer groups
# consumer group: analytics-pipeline
# consumer group: search-indexer
# consumer group: notification-service
```

Streams also support **replay**. You can reprocess old events when a new consumer needs to catch up, or when a bug in a consumer means re-running a window of past events. That's something a queue simply can't do once a message is deleted, and it's limited by how long the stream keeps data.

## The ordering guarantee people get wrong

A common bug is assuming messages are delivered in one global order. Most systems only keep order **within a partition** or a FIFO group:

- **SQS standard queues** don't guarantee any order.
- **SQS FIFO queues and Kinesis** keep order only within one message group ID or partition key.

```python
kinesis.put_record(
    StreamName='order-events',
    Data=json.dumps(event),
    PartitionKey=order_id,  # ensures all events for one order stay ordered
)
```

Choosing `order_id` as the partition key, on purpose, is what keeps all events for one order in sequence.

If you use a random partition key to spread the load, while assuming global ordering, you've made a mistake that only shows up once traffic is high enough for events to interleave across partitions.

## A real way this goes wrong

A team puts order events on a queue and "fans out" by having each consumer read and delete messages. The second consumer never sees most events, so inventory and email fall out of sync.

They "fix" it by switching to a stream, but use it like a queue: no consumer groups, one shared position. Then one bad event blocks everyone.

The root mistake was choosing the wrong delivery and fan-out model:

- **Queues** are for workers competing to handle tasks.
- **Streams** are for replayable facts, where each reader has its own position.

Choose with the likely failure in mind: a second consumer losing messages, versus a partition getting stuck.

## When neither is right

- For 20 jobs a day, a database table plus a worker is enough. A stream is overkill.
- If you need several independent readers of the same history, a queue is the wrong tool.
- Don't use either as a database.
- For a single downstream service, HTTP retries with idempotency keys may beat both.

Pick the tool that matches what you need: competing workers, or replayable history. Try it in staging with realistic volume before you scale it.
