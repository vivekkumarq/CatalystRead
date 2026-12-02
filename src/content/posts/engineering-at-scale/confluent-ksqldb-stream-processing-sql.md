---
title: "ksqlDB: Stream Processing That Looks Like SQL Until the Watermark"
slug: "confluent-ksqldb-stream-processing-sql"
description: "How Confluent's ksqlDB turned Kafka topics into tables and streams you can query with SQL, and why event-time windows still leak through the syntax."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Confluent"
tags:
  - Engineering at Scale
  - Confluent
  - Stream Processing
  - Apache Kafka
sources:
  - title: "ksqlDB"
    publisher: "Confluent"
    url: "https://docs.ksqldb.io"
  - title: "Kafka Streams"
    publisher: "Apache Kafka"
    url: "https://kafka.apache.org/documentation/streams/"
---

Confluent's **ksqlDB** is a SQL layer on top of **Kafka Streams**.

You declare **persistent queries** (`CREATE STREAM`, `CREATE TABLE`, joins, windowed aggregations), and ksqlDB runs them as distributed stream processors that read from and write to Kafka topics.

The pitch: a data engineer can maintain a pipeline without compiling a Flink job.

The reality: SQL hides **state stores**, **repartition topics** and **watermarks**, until something arrives late, gets skewed, or is reprocessed.

- Used well, ksqlDB is a fast path from one topic to a derived topic.
- Used as "Postgres on Kafka", it's a disappointment.

## Streams versus tables

- A **stream** is an unbounded sequence of events.
- A **table** is the latest value for each key (a changelog).

That duality is the core of Kafka Streams, and ksqlDB exposes it directly.

A `SELECT` from a table looks like a lookup. But it's really a **materialized state store**, backed by a **changelog topic**. On restart, it's rebuilt from the changelog (or from snapshots, depending on configuration).

If you treat a table as a database without a compaction policy, the changelog grows forever.

**Joins require co-partitioning.** If two streams don't share the same key and the same number of partitions, ksqlDB will **repartition** them, which means extra topics and extra latency.

**Windowed joins need grace periods.** Data that arrives after the grace period is dropped, or sent to a dead-letter queue. It isn't magically included.

## Persistent queries are jobs

A ksqlDB query is a **long-running job**, with its own capacity, lag and failure modes.

- **Pull queries** (interactive lookups against a table) go to the node that owns the key. They aren't a cluster-wide SQL warehouse.
- **Push queries** stream results continuously.

Mixing them without understanding locality creates hot nodes.

**Exactly-once processing (EOS)** is available, in the Kafka Streams sense. It isn't cheaper. Idempotent sinks and transactional produces have a cost.

At-least-once delivery, plus idempotent writes, is often the grown-up default.

## How SQL-on-streams goes wrong

**Unbounded state.** A `GROUP BY` with no window, on a high-cardinality key, keeps state forever, and the disks fill up. The fix: always window or expire, and cap the number of unique keys.

**Schema changes that poison the query.** The source topic's schema changes in a way ksqlDB doesn't handle, so the query fails on every record and falls behind. Pair ksqlDB with Schema Registry, and a compatibility policy.

**Running a single server "for simplicity".** Then you lose all pull-query availability when it goes down. It's a cluster. Run it like one.

**Replays with side effects.** Reprocessing from the earliest offset duplicates side effects, if the sink isn't idempotent.

**Silent late data.** Events arriving after the watermark are skipped silently. Measure the dropped-late metrics.

**The wrong tool for batch correctness.** If you really need batch correctness, a warehouse job may be simpler than window gymnastics.

The table-versus-stream split is worth borrowing, even if you write Java.

Don't use ksqlDB as a replacement for ClickHouse. They answer different questions:

- "What's the latest status of this order?" is ksqlDB's kind of question.
- "What was the 95th percentile of all orders last quarter?" is ClickHouse's.

A few more habits:

- **Capacity-plan the internal topics.** They aren't free.
- **Name persistent queries like production services**, with owners and service-level targets on lag. A SQL string on a wiki with no pager is still a job that can take down a downstream table someone uses as a cache.
- **Treat changing a query as a cutover:** create a new output topic, run old and new side by side, then switch consumers. Rebuilding in place replays side effects.

## What to take away

- Treat changelog tables and event streams as different things, even under SQL syntax.
- Co-partition join keys. Treat repartitioning as a cost you can see in the topic list.
- Bound state with windows or retention. A high-cardinality `GROUP BY` is a disk bomb.
- Version schemas, and make sinks idempotent, before you enable replay.
