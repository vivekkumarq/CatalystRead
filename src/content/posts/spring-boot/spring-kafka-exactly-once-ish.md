---
title: "Spring Kafka and Exactly-Once-ish: Transactions, EOS, and the Remaining Gaps"
slug: "spring-kafka-exactly-once-ish"
description: "read-process-write with Kafka transactions, idempotent producers, and why 'exactly once' still stops at the database unless you join the TX."
publishedAt: "2026-09-07"
category: "Spring Boot"
tags:
  - Spring Boot
  - Kafka
  - Messaging
  - Transactions
sources:
  - title: "Spring for Apache Kafka reference: transactions"
    publisher: "Spring"
    url: "https://docs.spring.io/spring-kafka/reference/kafka/exactly-once.html"
  - title: "KIP-98: Exactly Once Delivery and Transactional Messaging"
    publisher: "Apache Kafka"
    url: "https://cwiki.apache.org/confluence/display/KAFKA/KIP-98+-+Exactly+Once+Delivery+and+Transactional+Messaging"
---

Kafka's transactional API (KIP-98) lets a producer write to **several partitions atomically**: either all the messages are committed, or none are. With `isolation.level=read_committed`, consumers skip messages from transactions that were aborted.

Spring Kafka exposes this through `KafkaTransactionManager`, `@Transactional` on a listener, and `transactionIdPrefix`. In the right setup, that gives you **exactly-once between Kafka topics**.

It does **not** give you exactly-once from Kafka into Postgres, unless the database work is part of the same atomic operation, which it usually isn't.

## What exactly-once actually covers

**Idempotent producers** (`enable.idempotence=true`) already stop a retry from writing a duplicate to the same partition, within one producer session.

**Transactions** add a transaction id, sequence numbers and commit markers, so a `read_committed` consumer never sees messages from an aborted transaction.

A `@KafkaListener` that only publishes to another topic can use `kafkaTemplate.executeInTransaction`, or a transactional listener container. Then the consumed offset and the produced messages are committed together. This is called **consume-transform-produce**.

```java
@Transactional
@KafkaListener(topics = "orders")
public void on(Order o) {
  kafkaTemplate.send("orders-enriched", enrich(o));
}
```

With the right `KafkaTransactionManager` and after-rollback rules, a failure aborts the messages that were produced.

But the **listener** can still be called twice for the same message after a rebalance. Your handler must be safe to run again if the transaction aborted before it committed.

## The database is the plot hole

If you call `repository.save()` and then `kafkaTemplate.send()`, you're writing to two separate systems, and either one can fail without the other. Kafka transactions don't include JDBC.

The standard fix is the **outbox pattern**:

1. Write your business row **and** an "outbox" row in one database transaction.
2. A separate publisher reads the outbox and sends the messages to Kafka.

XA distributed transactions exist too, but they carry a different, heavy operational cost. Turning on exactly-once in Kafka does not make a dual write disappear.

`read_committed` consumers lag slightly behind, because they wait for transaction markers. `read_uncommitted`, historically the default in some clients, can see aborted data. Don't mix isolation levels in one pipeline without saying so explicitly.

## Spring settings that bite

- **`transactionIdPrefix`** must be unique for each **instance** of a transactional producer, and stable across restarts, so Kafka can fence off a zombie instance. It must not collide across the replicas of a Kubernetes deployment.
- **Transaction timeouts** that are too short cause aborts during GC pauses.
- **`MAX_POLL_INTERVAL` versus processing time:** if handling a batch takes longer than the poll interval, the consumer is kicked out of the group, the transaction aborts, and another instance retries the work. Design for that.

## Exactly-once is a spectrum

Name the path you mean:

- **Kafka to Kafka:** Spring can help directly.
- **Kafka to database:** needs idempotent consumers. Exactly-once settings are no substitute for an idempotency key on the message.
- **Database to Kafka:** needs an outbox.

Read the exactly-once chapter of the Spring Kafka docs, and the guarantees in KIP-98. Then trace one message all the way into the database, with a unique key. If a crash can insert it twice, you were never exactly-once; you were only transactional inside the broker.
