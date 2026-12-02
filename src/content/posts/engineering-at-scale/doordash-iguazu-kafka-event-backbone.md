---
title: "Iguazu: DoorDash's Kafka-Based Backbone for Analytics and ML"
slug: "doordash-iguazu-kafka-event-backbone"
description: "How DoorDash built a unified, Kafka-based event pipeline named Iguazu to feed analytics and machine learning from a sprawling microservices fleet."
publishedAt: "2025-09-28"
updatedAt: "2026-09-16"
category: "DoorDash"
tags:
  - Engineering at Scale
  - DoorDash
  - Kafka
  - Data Engineering
---

Once a platform splits into many independent microservices, a new problem appears that a monolith never had.

Every service produces useful signals: an order was placed, a Dasher accepted a delivery, an app screen was viewed. But those signals are **scattered** across dozens of independently owned systems, with no shared way to collect, validate or route them.

DoorDash's analytics and machine-learning teams needed a **consistent stream of events from the whole platform**, not a patchwork of one-off integrations built by each service team.

That led to **Iguazu**: DoorDash's central event-ingestion platform, built on **Kafka**.

## One paved path, instead of many one-off pipelines

Before a unified platform existed, each service team invented its own way to get data out:

- direct database dumps,
- ad hoc scripts,
- bespoke logging pipelines.

Each had different reliability guarantees, different schemas, and a different amount of engineering behind it.

That doesn't scale organizationally:

- Every new **consumer** has to learn a different integration for each producer.
- Every **producer** team has to solve reliable delivery from scratch.

Iguazu gives every service **one well-supported way to emit events**: Kafka topics with defined schemas.

- **Producers** integrate once.
- **Consumers** (real-time fraud detection, a batch analytics job, a machine-learning feature pipeline) all read from the same well-governed stream, instead of building custom extraction against a dozen services.

## Schema enforcement: unglamorous, and critical

A shared event pipeline is only as useful as the data flowing through it is trustworthy.

So a big part of Iguazu's design is **validating schemas where events are produced**. Malformed or incompatible events are caught before they spread downstream and corrupt a dashboard or a training dataset.

That's the kind of investment that never shows up in a feature demo. But it decides whether hundreds of downstream consumers trust the pipeline enough to build critical systems on it.

```text
Service A --\
Service B ---> Kafka topics (schema-validated) --> Iguazu --> consumers:
Service C --/                                                - analytics warehouse
                                                               - real-time ML features
                                                               - fraud detection
```

## Real-time and batch consumers from one source

A key goal was serving two very different patterns from the same event stream:

- **Real-time** systems, like fraud detection or live operational dashboards, which need events within seconds.
- **Batch** systems, like the analytics warehouse or offline model training, which consume the same events hourly or daily.

Instead of building and maintaining two pipelines, Iguazu sends the same validated stream to both stream processors and warehouse loaders.

One well-tested producer integration serves every downstream use. A new use case doesn't need changes on the producer side.

## Reliability at the edges, not just the middle

Iguazu sits between hundreds of producing services and dozens of consuming systems. So DoorDash had to design carefully for failures at **both** edges:

- A producer's bad deploy shouldn't be able to **flood** the pipeline with malformed events.
- A slow or failing consumer shouldn't be able to **back up** the whole system for everyone else.

Isolating producers and consumers from each other's failures, while still sharing one event backbone, was as much of the work as building the pipeline in the first place.

## What broke as they scaled

**Without a paved path, you get a zoo.** Microservices without a standard event path produce a zoo of "I'll POST to your webhook" integrations, each with its own retries and schema.

Iguazu is a Kafka-centred backbone: producers emit once, and many consumers (analytics, ML, the search index, billing) subscribe.

**Poison schemas and silent field reuse.** That's what breaks at scale. A boolean that used to mean `is_dashpass` now means something else, and every downstream model quietly degrades.

A **schema registry** with compatibility checks is the unglamorous core.

**Partitioning matters too.** Using a hot restaurant's ID as the key concentrates a lunch rush on one partition. Consumer lag during that rush is a product outage for anything that assumed Kafka was "real time".

**Exactly-once is a myth** across a whole company. Platforms like Iguazu usually provide at-least-once delivery, plus idempotent consumers, plus a documented service level for lag.

**Dual use doubles the blast radius.** Serving both stream processing *and* dumping to the warehouse means one bad producer can page the feature store, and blow up the data-lake bill, at the same time.

## The same idea for a smaller team

- One Kafka topic (or even one SQS queue) per important fact, like `order_placed`.
- An Avro or JSON schema, kept in git.
- A warehouse sink, plus one streaming consumer.
- No ad hoc HTTP fan-out for analytics.
- Add a schema registry when the third consumer appears.
- Watch consumer lag.
- Compact topics that are really changelogs.

## What to take away

- Build one well-supported way to emit events across your organization, instead of letting every team invent its own extraction pipeline.
- Enforce schemas where events are produced. Validating early costs far less than cleaning corrupted data downstream later.
- Serve real-time and batch consumers from the same validated stream, instead of maintaining parallel pipelines that drift apart.
- Isolate producers and consumers from each other's failures, so one bad actor on either side can't degrade the shared pipeline for everyone.
