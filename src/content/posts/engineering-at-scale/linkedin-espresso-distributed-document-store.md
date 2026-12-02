---
title: "Espresso: The Document Store Behind LinkedIn's Member Data"
slug: "linkedin-espresso-distributed-document-store"
description: "Why LinkedIn built its own distributed document database to replace Oracle for online member data, and how it married timeline consistency with Kafka."
publishedAt: "2025-07-02"
updatedAt: "2026-09-16"
category: "LinkedIn"
tags:
  - Engineering at Scale
  - LinkedIn
  - Databases
  - Distributed Systems
sources:
  - title: "Espresso: LinkedIn's Distributed, Timeline Consistent Document Store"
    publisher: "ICDE 2013"
    url: "https://engineering.linkedin.com"
---

For years, LinkedIn's main online data store for member-facing features was a **sharded Oracle** deployment. By the early 2010s, it was straining under the site's growth:

- **Oracle licensing costs** grew painfully with data volume.
- **Schema changes** needed careful, coordinated migrations across shards.
- **The relational model didn't match** how product teams actually thought about their data: as **documents**, like a member's profile, a set of connections, or a stream of updates.

LinkedIn built **Espresso**: a distributed, **document-oriented** database, designed specifically for these online, low-latency, high-availability workloads. Instead of continuing to stretch a relational system built for a different era of the product.

## A document model, with real secondary indexes

Espresso stores data as **documents**, grouped into **resources** (similar in spirit to tables).

- Each document has a **key**.
- It can optionally be **sub-keyed** for nested collections.

That's a natural fit for things like "all the positions on a member's profile" or "all the comments on a post".

**Unlike** many first-generation NoSQL stores, which gave up on anything beyond primary-key lookups, Espresso supported:

- **secondary indexes**,
- simple **relational-style queries within a partition**.

LinkedIn's product teams genuinely needed to **filter and sort**, not just fetch by key.

That put Espresso in a deliberate **middle ground**:

- more flexible than a pure key-value store,
- without the full cost and complexity of distributed joins and transactions across partitions.

**Under the hood**, storage on each node was built on **MySQL's InnoDB** engine. Espresso didn't reinvent low-level storage. It added distribution, partitioning, routing and replication **on top of** a proven local storage engine.

## Timeline consistency, with Kafka as the replication backbone

Espresso's most distinctive choice was making **Kafka a core part of its own replication**, not just an external system.

1. **Every write** to Espresso was captured as a **change event**.
2. It was published to **Kafka**.
3. Kafka served as the **durable, ordered change stream** used for both:
   - **cross-data-centre replication**,
   - **feeding derived systems**, like search indexes and other downstream stores.

That gave Espresso what LinkedIn called **timeline consistency**:

- Replicas and derived views might **lag** the primary.
- But they applied changes **in the same order** the primary did.
- So consumers never saw updates **out of sequence**, even if they saw them slightly late.

This mattered a lot for LinkedIn's wider architecture. New derived data systems didn't need their own bespoke change-capture mechanism against Espresso. They could simply consume the **same Kafka change stream** replication already relied on.

## Powering profiles and social features

Espresso became the online store behind core LinkedIn features:

- **member profiles**,
- **InMail-style messaging metadata**,
- parts of the **news feed's serving path**.

It replaced large swathes of the old Oracle footprint.

It was built for the specific mix of requirements LinkedIn's product needed:

- **high write availability** across data centres,
- **predictable low latency** for read-your-own-writes interactions,
- a **schema-flexible** document model, so adding a field didn't mean a full migration project.

## How a document store next to Kafka goes wrong

Espresso-style document stores tempt teams because they look like "Mongo with timelines".

**Hot partitions.** The operational tax is **partitioning** by member or entity, then living with **hot keys** when a celebrity, a viral post, or a buggy client loop hammers one partition.

**Non-idempotent applies.** Timeline consistency with a change log helps secondary indexes stay honest, but **only if the apply path is idempotent**.

A retry that double-applies a partial document merge can wipe fields that a concurrent writer just set.

**Building your own database.** Mid-size teams should borrow the **document-plus-changelog idea** without building a new database. **Postgres JSONB**, or a managed document service, plus a **CDC topic**, is often enough, until a single Oracle-shaped bottleneck is real.

Don't copy a **custom consistency story you can't test**. Espresso's pairing with Kafka only works if every writer agrees on:

- the document **schema**,
- the **clock** for timeline versions,
- **who wins** a conflict.

**Schema evolution forks readers.** Schema evolution that adds a **required** nested field, while old writers keep publishing documents without it.

- Readers fork into two code paths.
- A rebuild of the derived indexes **silently drops records**.

Gate new fields with **defaults**, and **dual-read**.

**Averages that hide hot shards.** Measure 99th-percentile latency on the **hot partition**, not the cluster average. Averages hide the member whose profile shard is on fire.

## What to take away

- When a relational store's rigidity is the real pain, a document model with limited secondary indexing is often the right middle ground. Not everything needs full joins, and not everything can live with pure key-value lookups.
- Building local storage on a proven engine like InnoDB, and adding distribution on top, is usually less risky than writing a new storage engine.
- If you already run a durable, ordered log for other purposes, use it as your change-capture backbone, instead of building a separate replication mechanism for every data store.
- "Timeline consistency" (ordered, but possibly delayed) is a pragmatic middle ground between strict and eventual consistency, and it's often exactly what the product needs.
