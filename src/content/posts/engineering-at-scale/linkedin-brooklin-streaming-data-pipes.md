---
title: "Brooklin: Generic Streaming Pipes Between LinkedIn's Systems"
slug: "linkedin-brooklin-streaming-data-pipes"
description: "How LinkedIn built Brooklin as a single, generic streaming pipeline service to replace a sprawl of one-off connectors moving data between Kafka, Espresso, and beyond."
publishedAt: "2026-03-15"
updatedAt: "2026-09-16"
category: "LinkedIn"
tags:
  - Engineering at Scale
  - LinkedIn
  - Streaming
  - Data Infrastructure
sources:
  - title: "LinkedIn Engineering Blog"
    publisher: "LinkedIn"
    url: "https://engineering.linkedin.com"
---

By the mid-2010s, LinkedIn had:

- **Kafka** as its central log,
- **Espresso** and other stores as sources of change data,
- **dozens of systems** that needed data moved reliably between them.

For example:

- mirroring Kafka topics across data centres,
- streaming Espresso changes into derived stores,
- bridging data into and out of external systems.

Each pipeline had historically been built as its **own bespoke connector**. Each one re-solved the same hard problems (partition assignment, checkpointing, failure recovery, backpressure), with slightly different bugs.

- **Databus** had solved change capture specifically.
- **Kafka's MirrorMaker** handled Kafka-to-Kafka replication.

But neither was a general answer to **"move a stream of data from system X to system Y, reliably"**.

LinkedIn built **Brooklin**: a single, generic streaming-pipeline service, meant to replace that sprawl of one-off connectors with **one configurable, operable** piece of infrastructure.

## Pluggable connectors on a shared runtime

Brooklin separates two things:

- **the generic machinery** of running a streaming pipeline,
- **the source- and destination-specific logic** of reading and writing a particular system.

A **shared runtime** handles the undifferentiated heavy lifting every connector used to reimplement:

- distributing tasks across a cluster,
- assigning and **rebalancing** partitions as nodes join or leave,
- **checkpointing** progress,
- **recovering** from failures.

**Connectors** plug in the specifics:

- a Kafka-mirroring connector knows how to read from and write to Kafka topics,
- a change-capture connector knows how to consume a source database's change stream,
- and so on.

None of them has to solve distribution or fault tolerance itself.

```
source system --> connector (source-specific read logic)
                        |
                 Brooklin runtime (task distribution, checkpointing, rebalancing)
                        |
               connector (destination-specific write logic) --> destination system
```

With this plugin model, supporting a new source or destination means **implementing a well-defined connector interface**, not standing up a new distributed system from scratch.

## Multi-tenant by design

Brooklin was meant to replace **many** independent pipelines, not be stood up fresh for each one. So it runs many **datastreams** (Brooklin's term for a configured pipeline) **multi-tenant**, on a **shared cluster**.

Each datastream has its own configuration, like throughput limits and topic mappings.

That let LinkedIn run **one** Brooklin deployment serving many teams' pipelines, instead of each team running its own. Both the operational burden, and the engineering effort that used to be duplicated per pipeline, got consolidated.

## Replacing point-to-point sprawl with one operable system

The payoff mirrored what Kafka itself had delivered a few years earlier.

Instead of an integration problem that grows with the number of systems, LinkedIn had **one piece of infrastructure** new pipelines could be configured into, with:

- consistent operational behaviour,
- consistent monitoring,
- **one team of experts** who understood its failure modes deeply.

Before, that knowledge had been scattered thinly across every team that ever built a one-off connector.

## What a mid-size team can borrow

Brooklin's value wasn't a new protocol. It was **refusing to let every team write yet another brittle connector**: Kafka to Espresso, a database to a search index, one cluster to another region.

Mid-size companies hit the same wall earlier than they expect:

- The **first three** pipes are a weekend of scripts.
- The **thirtieth** is an on-call rotation nobody staffed.

A practical version:

- **one** mirroring and CDC-style service,
- a small, **versioned** connector interface,
- **quotas**,
- a dashboard showing **lag by pipeline**, not by host.

**Connectors that look healthy while dropping data.** The concrete failure is a connector that "keeps running" while **dropping records** after a schema change at the source. Operators see healthy process metrics, and stale destinations.

Brooklin-shaped systems need:

- **poison-message isolation**,
- **explicit backpressure** when the sink is slower than the source,
- a rule that **schema evolution is a first-class event**, not an email.

**Offset translation bugs.** Mirror-maker-style copies also hide offset-translation bugs. A restart that rewinds too far duplicates writes into a store that isn't idempotent.

If your sinks can't take duplicates, the pipe is lying about "at-least-once".

Copy the **operations model** first (one team owns pipes, product teams declare their sources and sinks), before copying any particular Java service.

## What to take away

- When you see several teams reimplementing the same distribution, checkpointing and failure-recovery logic for different pipelines, that's the signal to extract a shared runtime.
- A pluggable connector interface lets you add new sources and destinations incrementally, without redesigning the core each time.
- Multi-tenancy from the start (one cluster serving many pipelines, each with its own configuration) is usually cheaper to run than a dedicated cluster per pipeline, even though it needs more careful resource isolation.
- Consolidating scattered point-to-point integrations into one general system pays off in operational knowledge as much as code. One team can become deeply expert in one system's failure modes.
