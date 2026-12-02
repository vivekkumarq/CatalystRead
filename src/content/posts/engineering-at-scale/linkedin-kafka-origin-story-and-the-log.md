---
title: "Why a Job Site Invented Kafka"
slug: "linkedin-kafka-origin-story-and-the-log"
description: "How LinkedIn's tangle of point-to-point data pipelines led to Kafka's commit-log abstraction, and how one internal tool became industry infrastructure."
publishedAt: "2025-10-20"
updatedAt: "2026-09-16"
category: "LinkedIn"
tags:
  - Engineering at Scale
  - LinkedIn
  - Kafka
  - Streaming
sources:
  - title: "Kafka: A Distributed Messaging System for Log Processing"
    author: "Jay Kreps, Neha Narkhede and Jun Rao"
    publisher: "NetDB 2011"
    url: "https://engineering.linkedin.com"
  - title: "The Log: What every software engineer should know about real-time data's unifying abstraction"
    author: "Jay Kreps"
    publisher: "LinkedIn Engineering Blog"
    url: "https://engineering.linkedin.com"
---

Around 2010, LinkedIn's data infrastructure had a shape familiar to anyone who has worked at a fast-growing company.

Every system that **produced** data (the main database, search indexing, the recommendation engine, monitoring) had grown its own custom, **point-to-point** integration with every system that **consumed** it.

That's an integration problem that grows roughly with the **square** of the number of systems. And LinkedIn was adding new systems constantly.

Existing message queues, like **ActiveMQ** and **RabbitMQ**, weren't a natural fit either. They weren't designed for:

- the sheer **throughput** of LinkedIn's activity data (page views, clicks and other high-volume events),
- the **durability** and **replay** semantics needed to feed batch systems like Hadoop reliably.

## One abstraction instead of many pipelines

The insight that became **Kafka** is credited to **Jay Kreps, Neha Narkhede and Jun Rao**.

Stop treating this as many separate integration problems. Build **one unifying abstraction**: a distributed, partitioned, replicated **commit log**.

- **Producers append** events to the log.
- **Consumers read** from it at their own pace.
- Each consumer tracks its **own position (offset)**, independently of the producer and of every other consumer.
- The log **keeps data** for a configurable window of time.

So a real-time dashboard, a Hadoop ETL job and a search indexer can **all read the same stream**, without coordinating with each other, and without the producer knowing who's listening.

**Consumers track their own offsets.** That choice (consumers pull and track their own offsets, instead of the broker pushing and tracking delivery for each consumer) turned out to be central to Kafka scaling to very large numbers of independent consumers, without the broker becoming a bottleneck.

## Becoming LinkedIn's central nervous system

Kafka quickly became the **backbone** connecting most of LinkedIn's systems:

- tracking user activity events end to end,
- feeding data-warehouse ETL pipelines,
- powering the data flows behind features like **"People You May Know"** and news feed relevance.

It also became foundational for **log aggregation** and **operational metrics**. Effectively, it was the plumbing every new system was built to plug into, not something bolted on afterwards.

**"The Log" essay.** Kreps later explained the philosophy in a widely cited essay, *The Log: What every software engineer should know about real-time data's unifying abstraction*.

His argument: a single **append-only log**, treated as the source of truth, can be the foundation that **both** real-time stream processing and batch processing derive from. Real-time and batch don't have to be fundamentally separate problems, with separate pipelines.

## From internal tool to industry infrastructure

LinkedIn **open-sourced** Kafka in 2011, and later donated it to the **Apache Software Foundation**.

Kreps, Narkhede and Rao went on to found **Confluent**, to build commercial infrastructure around it.

What began as a fix for LinkedIn's internal pipeline sprawl became one of the most widely deployed pieces of streaming infrastructure in the industry, far beyond LinkedIn's original use.

## How the log goes wrong once it's the backbone

Once a commit log is the nervous system, failures stop looking like queue outages, and start looking like **silent consumer drift**.

**Retention runs out.** A team pauses a Hadoop job for a week, and comes back to find the retention window has already dropped the offsets they needed.

So the promise of "replay any time" is really "replay within the **cheapest disk budget** someone set last quarter".

**Compaction isn't backup.** Compacted topics hide a different trap. Keys that stop being produced **vanish** from the log's current view. That's correct for changelog semantics, and disastrous if someone treated compaction as a backup.

**Over-partitioning.** Partition count is another decision that ages badly. High-throughput topics tempt operators to **over-partition** for parallelism. Then:

- every consumer group pays for idle tasks,
- rebalances take longer,
- a single poisoned key hashes **forever** onto one hot partition.

Mid-size teams can borrow the **log abstraction** without cloning a 2010 LinkedIn cluster:

- Start with **one well-named topic per business event**.
- **Enforce a schema** when events are produced.
- Choose **retention** that covers your slowest batch job, plus a buffer.

Don't let every microservice invent a private pipe.

LinkedIn's original pain wasn't missing brokers. It was **N-squared integrations**. Recreating that with "just a few extra topics" is how Kafka becomes the next tangle.

## What to take away

- When many systems need to react to the same events, a shared append-only log usually scales better than building N separate point-to-point integrations.
- Let consumers track their own offsets, and read at their own pace, instead of putting delivery tracking on the producer or broker.
- A bounded retention window lets real-time and batch consumers share the exact same stream, instead of maintaining separate pipelines for each.
- Solving your own internal integration sprawl sometimes produces infrastructure worth open-sourcing. The problem is rarely as company-specific as it first looks.
