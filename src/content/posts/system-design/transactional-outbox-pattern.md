---
title: "The Transactional Outbox Pattern"
slug: "transactional-outbox-pattern"
description: "How the transactional outbox pattern makes updating a database and publishing an event atomic, without a distributed transaction."
publishedAt: "2025-08-29"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Microservices
  - Message Queues
  - Reliability
---

A very common job: save something to the database, then tell other services about it by publishing an event, say "order confirmed". The trouble is that these are two separate actions, and either order can go wrong:

- **Save, then publish:** the app crashes between the two. The order is confirmed but nobody downstream ever hears about it.
- **Publish, then save:** the save fails. Downstream services react to an order that doesn't exist.

The **transactional outbox** pattern fixes this without needing a transaction that spans the database and the message broker.

```flow
{
 "title": "Saving an order and publishing the event, without losing either",
 "nodes": {
  "svc": "⚙️ Order service@0,50",
  "db": "🐘 Orders + outbox@45,50",
  "relay": "🔁 Relay@85,12",
  "bus": "📨 Kafka@85,88"
 },
 "steps": [
  {
   "t": "Two writes, two systems",
   "tag": "problem",
   "s": "Save the order, then publish *OrderPlaced*. If the app crashes in between, the order exists but nobody hears about it.",
   "go": [
    [
     "svc>db: save order"
    ],
    [
     "svc>bus!: crash before publish"
    ]
   ]
  },
  {
   "t": "One transaction instead",
   "tag": "fix",
   "s": "Write the order **and** an outbox row in the same database transaction. Either both are saved or neither.",
   "go": [
    [
     "svc>db: order + outbox row"
    ]
   ],
   "note": {
    "db": "+one commit"
   }
  },
  {
   "t": "A relay publishes",
   "s": "A separate relay reads new outbox rows and publishes them to Kafka.",
   "go": [
    [
     "relay>db: read new rows"
    ],
    [
     "relay>bus: OrderPlaced"
    ]
   ]
  },
  {
   "t": "Mark sent",
   "tag": "result",
   "s": "After Kafka confirms, the relay marks the row sent. A crash means it publishes again, so consumers must handle duplicates.",
   "go": [
    [
     "bus>relay: ack"
    ],
    [
     "relay>db: mark sent"
    ]
   ],
   "k": "The database commit is the source of truth; the event follows it, at least once."
  }
 ]
}
```

## How it works

Don't publish from the request at all. Instead, write the event into an `outbox` table in the **same** database transaction as the business change. Because it's one transaction, either both rows are saved or neither is.

```sql
BEGIN;
  UPDATE orders SET status = 'confirmed' WHERE id = $1;
  INSERT INTO outbox (id, aggregate_id, event_type, payload, created_at)
  VALUES (gen_random_uuid(), $1, 'OrderConfirmed', $2, now());
COMMIT;
```

Then a separate process reads new outbox rows, publishes them to the real broker (Kafka, for example), and marks them as sent. That process is either a job that polls the table or, more often, a **change data capture** (CDC) tool such as Debezium, which follows the database's own change log.

```text
[App writes order + outbox row in one TX]
          |
          v
   outbox table (durable, same DB)
          |
          v
  [CDC connector tails WAL] ---> Kafka topic ---> consumers
```

## Why CDC usually beats polling

A polling job (`SELECT * FROM outbox WHERE published = false`) works, but events wait up to one poll interval, and if you run several pollers without careful row locking they can publish the same event twice.

CDC reads the database's write-ahead log, the change log the database already writes for every commit. So there's no extra query load and events usually go out in under a second. The cost is operational: Debezium, or whatever you use, is one more system to run, with its own ways to break when its saved position or the table's schema changes.

## Delivered at least once, not exactly once

The outbox promises that if the transaction committed, the event will **eventually** be published. It doesn't promise **exactly** once. The publisher can crash after sending an event but before marking it sent, and send it again on restart.

So every consumer must handle duplicates safely. That's normal for any "at least once" system. The outbox solves "the save and the event must not disagree"; it doesn't, and can't, solve duplicate delivery for free.

## Cleaning up

Left alone, the outbox table grows forever. Delete or archive a row only after the broker has confirmed it received the event, not just after you read the row. Deleting on read brings back the exact gap the pattern exists to close, one step further down the line.

## When it's worth it

Use an outbox whenever "update my database and tell everyone" must stay in step: order confirmations, payment status changes, anything the next step of a saga depends on. For rare, unimportant notifications where missing one now and then is fine, just publish after commit with a retry. That's simpler.

## A worked example

In one Postgres transaction, insert the order and an `outbox` row with the event payload. A poller, or logical replication, publishes the event to Kafka and marks it sent. Consumers ignore events they've already processed. The app never does `INSERT` followed by an HTTP call to another service.

A good test with Testcontainers: commit an order, let the poller run, and check the topic got exactly one message. Then crash the poller before it marks the row as sent, and check the retry doesn't create a second order.

## Common mistakes

- Putting the outbox table in a different database from the business data. Then it isn't the same transaction.
- Several pollers with no `FOR UPDATE SKIP LOCKED`, so they grab the same rows.
- A poller with no proper "where did I get to" marker, so it republishes floods of old events.
- Huge payloads in the outbox.
- Never deleting old rows.
- Publishing before the commit.
- Consumers that can't handle duplicates.
- Changing the event's JSON shape so old rows can no longer be read.
- Treating the outbox table as something to query for business data.

## When it's the wrong tool

If nothing needs to hear about the change, just commit the row. If you need to update two databases, an outbox in one of them doesn't fix that by itself; you've just built a pipeline. For some stacks, CDC straight from the main tables can replace a custom outbox. For events that stay inside one app, Spring's transactional event listeners may be enough. And don't push a very high-frequency stream through an outbox; batch it, or rethink whether it needs to be an event at all.
