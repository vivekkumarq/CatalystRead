---
title: "Why Pinterest Bet on Sharded MySQL Over NoSQL"
slug: "pinterest-sharded-mysql-outlived-nosql-experiments"
description: "Pinterest hit early scaling walls, tried NoSQL alternatives, then built ID-encoded sharded MySQL instead, and it outlasted the exotic options."
publishedAt: "2026-04-23"
updatedAt: "2026-09-16"
category: "Pinterest"
tags:
  - Engineering at Scale
  - Pinterest
  - MySQL
  - Databases
---

Pinterest's hypergrowth years, roughly **2011 and 2012**, pushed it against a wall many fast-scaling startups know.

Its setup had been:

- a **single primary MySQL** database,
- **Memcached** and **Redis** for caching.

That was entirely enough early on. Then user growth **outpaced** what a handful of database servers could serve.

Pinterest's engineers have written candidly about hitting this ceiling, and having to decide, **quickly**, what to build next.

## The NoSQL detour

Like much of the industry at the time, Pinterest evaluated **NoSQL** options that were gaining popularity for exactly this kind of scaling problem. It experimented with systems like **Cassandra** and **HBase** for parts of its workload.

Their own retrospectives describe **real friction on two fronts**:

- **Immature tooling.** The operational tooling around some of these systems was still **immature** at the time.
- **A poor fit for the data.** The **eventual-consistency** and data-model trade-offs **didn't match** how Pinterest's core data needed to behave.

**Pins, boards and the follow graph** benefited from:

- **relational structure**,
- **straightforward** query patterns,
- **strongly consistent** primary storage.

Those properties are easy to take for granted, **until you give them up**.

## Sharding plain MySQL instead

Instead of committing fully to a NoSQL system, Pinterest built a **sharding scheme on top of ordinary MySQL**.

**IDs that carry their shard.** **Object IDs** were designed to **embed shard information** in their encoding.

So an ID **alone** was enough to route a query to the right shard, **without** a separate (and potentially bottlenecked) lookup service.

**Routing and resharding tools.** They built **data-access-layer** tooling to handle routing, and manage **resharding** as the platform grew.

That let them scale **horizontally**, while keeping the **operational maturity** of a technology their team already knew deeply:

- well-worn tooling for **replication**,
- **backups**,
- **failure recovery**.

Rather than learning a newer system's failure modes **for the first time, under production load**.

## Polyglot, but pragmatic

Pinterest paired sharded MySQL with an **aggressive caching layer** in front of it.

It kept using systems like **HBase** for specific **analytical** and **derived-data** workloads, where that model was genuinely the better fit.

It didn't force one storage technology to serve every use case.

That's a different philosophy from both "NoSQL for everything" and "one database for everything":

- **Pick the right tool for each workload.**
- **But don't move your primary, relationally shaped data** off a technology that's working, just because something newer is fashionable.

| Factor | Sharded MySQL | NoSQL alternatives (at the time) |
|---|---|---|
| Team familiarity | High: years of operational experience | Low: new failure modes to learn |
| Data model fit | Strong for relational Pins/boards/graph | Mismatched for some core access patterns |
| Operational tooling maturity | Mature | Still developing |

## What a mid-size team can borrow

Pinterest's arc (try NoSQL, then keep sharded MySQL for a surprising amount of truth) is one of the **most transferable** lessons in this set.

Mid-size teams often leave **Postgres too early**, because a conference talk promised infinite scale.

Only reach for **application-level sharding** when a single primary's **CPU, I/O or backup window** is **actually** the limit. And keep SQL for the relational integrity you still need.

**The win of staying on MySQL was operational familiarity**:

- backups,
- `EXPLAIN` plans,
- skills you can **hire for**.

If your NoSQL experiment needs a **staff engineer** to interpret compaction, and your SQL shards **don't**, Pinterest's conservatism is your roadmap.

Measure the cost of the experiment in **on-call hours**, not just benchmark query rates.

## How sharding goes wrong

**A shard key that seemed obvious.** A shard key that seemed **obvious** (`user_id`), until a feature needs a query **by email**, **by board** or **by pin hash**, and you **can't join across shards**.

**Secondary lookup tables** appear, and you've **rebuilt a distributed database in application code**.

**Schema migrations.** **Schema migrations** across **hundreds of shards**, each with different lag. A rolling `ALTER` that **locks one hot shard** is a **partial outage**.

Borrow `pt-online-schema-change`-style tools, and keep a **shard inventory**.

**Hot shards.** **Hot shards** from celebrity accounts need **extra replicas**, or **key salting**.

**Cross-shard operations.** **Cross-shard transactions**, for things like "copy board", **will glitch**. Design the product to tolerate it, or use an **outbox**.

## What to take away

- Don't discount operational maturity, and your team's existing familiarity with a technology, when evaluating scaling options. It's a real factor, not an excuse to avoid learning something new.
- Encoding shard or location information directly into IDs is a simple, durable sharding technique that avoids a separate routing lookup on every query.
- It's fine, and often better, to use different storage systems for different workloads, instead of forcing one technology to serve every access pattern.
- A technology that looks less impressive on paper, but that your team can run confidently under pressure, often beats a theoretically more scalable option you're still learning.
