---
title: "Schemaless: How Uber Scaled MySQL Instead of Abandoning It"
slug: "uber-schemaless-datastore-on-mysql"
description: "Why Uber built Schemaless, an append-only document layer on top of sharded MySQL, instead of migrating wholesale to a NoSQL database."
publishedAt: "2025-10-07"
updatedAt: "2026-09-16"
category: "Uber"
tags:
  - Engineering at Scale
  - Uber
  - Databases
  - MySQL
sources:
  - title: "Designing Schemaless, Uber Engineering's Scalable Datastore Using MySQL"
    publisher: "Uber Engineering Blog"
    url: "https://www.uber.com/blog/engineering/"
---

As Uber's trip volume grew, its early datastores hit the wall that catches every fast-growing company:

- **one relational database**, or even a simply sharded one, **couldn't keep up** with write volume and dataset size,
- the operations team spent **too much time** on **manual resharding** and **capacity firefighting**.

The industry-standard answer at the time was "**migrate to a NoSQL database**".

**Uber's engineers made a different call:** keep **MySQL**, and build a scalable datastore layer called **Schemaless** **on top of it**.

## An append-only document store, on ordinary MySQL

Schemaless gives applications a **simple, flexible API**.

**What it stores.** It stores **schemaless JSON documents** (called **cells**), keyed by:

- an **item identifier**,
- a **column name**,
- an ordered **ref key**.

**Writes are append-only.** A new write for a key creates a **new versioned cell**, instead of **overwriting** the old one.

That's deliberately similar in spirit to **Bigtable's** immutable, versioned-cell model. But Schemaless was **purpose-built** for **sharded MySQL**, not a distributed file system.

**Shards behind one interface.** Underneath, data is **horizontally partitioned** across **many MySQL shards**.

- The datastore layer **routes** each key to the **correct shard**.
- To applications, it looks like **one large, horizontally scalable** document store.
- The engine under every shard is **unmodified, boring, well-understood MySQL**.

## Why not just move to NoSQL?

It came down to **operational trust and familiarity**.

**Hard-won MySQL experience.** Uber's infrastructure and database teams already had **deep experience** running MySQL reliably:

- **backup** strategies,
- **replication**,
- **monitoring**,
- tooling for diagnosing **slow queries**.

**The cost of switching.** A wholesale move to an **unfamiliar** NoSQL system would have meant **rebuilding that maturity from scratch**, while **also** trying to solve the original scaling problem.

A **scaling layer on top of a well-understood engine** let Uber keep that maturity, and still get the **horizontal scalability** and **flexible schema** its teams needed.

**Keeping relational strengths.** It also avoided a common NoSQL migration risk: **giving up** the **transactional guarantees** and **tooling maturity** of a mature relational engine.

That trade would have been for scalability a home-grown layer could deliver **on the same relational engine**, if sharding and routing were solved well.

## A foundation, not a final answer

Schemaless became **foundational** at Uber for a period, underpinning **several core services**.

It also shaped Uber's **later-generation** storage systems, which kept building **higher-level abstractions** on **proven lower-level engines**, instead of chasing the latest storage technology for its own sake.

**The broader lesson** from Uber's engineering blog wasn't really about MySQL. It was this:

> Scaling problems are often solvable with a **well-designed layer** on top of infrastructure you **already trust**, instead of **throwing that infrastructure out**.

## How a schemaless layer on SQL goes wrong

Schemaless put **JSON-ish documents** on **sharded MySQL**, so teams could iterate **without a schema change** for every field, while keeping MySQL's **operational comfort**.

**Schemaless becomes schema-less.** **"Schemaless" becomes "schema-less".** Every producer writes **different keys** for "**driver_id**", and readers **guess**.

A mid-size version: **JSON columns** with a **version field**, and a **validator at write time**. Not a free-for-all.

**Unindexable fields.** An **index you can't add**, because the field is **buried in JSON**, so you **scan**. **Promote hot fields to real columns** on a schedule.

**Wide documents.** **Wide documents** that blow up **row size** and **replication**. **Cap them.**

**Duplicates during migration.** **Dual-writing** between old tables and Schemaless during migration, **without idempotency**, will **duplicate trips**.

**Lagging secondary indexes.** **Secondary indexes** that are **eventually consistent**, while the primary row **isn't**. Product reads the index, and **gets a 404** for the document. **Document the lag.**

**Migrations delayed, not escaped.** MySQL still needs schema changes for the **envelope** (shard key, indexes). So you **didn't escape migrations**. You **delayed** them.

**Borrow:** the **envelope-and-payload** pattern.

**Don't borrow:** a **custom datastore name**, until **plain JSONB plus a few generated columns** is genuinely **on fire**.

**The super-row.** **Watch the super-row**: a trip that **accumulates every event forever**. **Archive to cold storage.**

Schemaless is an **API discipline** sitting on SQL. **The discipline is the hard part.**

## What to take away

- Before migrating to a fundamentally different storage technology, ask whether a scaling layer on your current, well-understood engine could get you there instead.
- Operational maturity with a boring technology has real value. Don't discount it when evaluating a flashier alternative.
- An append-only, versioned-write model avoids a lot of update-in-place complexity and concurrency headaches, at the cost of needing a compaction or garbage-collection strategy.
- Horizontal sharding logic doesn't have to live inside the database engine. A well-designed application-level routing layer can add scalability the engine was never built for.
