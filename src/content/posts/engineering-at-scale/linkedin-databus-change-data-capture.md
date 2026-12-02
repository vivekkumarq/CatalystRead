---
title: "Databus: Change Data Capture Before CDC Was a Category"
slug: "linkedin-databus-change-data-capture"
description: "How LinkedIn built Databus to stream low-latency, ordered change events out of Oracle and MySQL years before change data capture became a common pattern."
publishedAt: "2025-09-10"
updatedAt: "2026-09-16"
category: "LinkedIn"
tags:
  - Engineering at Scale
  - LinkedIn
  - Change Data Capture
  - Distributed Systems
sources:
  - title: "LinkedIn Engineering Blog"
    publisher: "LinkedIn"
    url: "https://engineering.linkedin.com"
---

Long before **"change data capture" (CDC)** was a term people reached for by default, LinkedIn had a very concrete version of the problem.

Its primary databases (Oracle, and later MySQL) held the source of truth for things like **member profiles**. But dozens of downstream systems needed to know **the instant that data changed**:

- search indexes needed reindexing,
- caches needed invalidating,
- derived stores needed to stay in sync.

And all that had to happen **without**:

- hammering the primary database with polling queries,
- or requiring application code to explicitly **dual-write** to every downstream consumer.

The naive approaches all shared a flaw. They either:

- put unacceptable **load** on the primary,
- introduced unbounded **lag**,
- or required every producer to remember to notify every consumer, which never survived an organization constantly adding new consumers.

LinkedIn built **Databus** to solve change capture **once**, as its own infrastructure, instead of leaving each team to bolt on its own fragile notification mechanism.

## Capturing changes without burdening the source

Databus taps into the **low-level transaction logs** that Oracle and MySQL already keep for their own durability and replication.

It doesn't add query load to the primary, or require application-level write-through logic.

1. A **relay** tier reads these change events.
2. It transforms them into a **common, source-agnostic format**.
3. It serves them to consumers as an **ordered, replayable stream**, keyed by **transaction commit order**.

So the source database's normal operation is essentially **undisturbed**, however many downstream systems subscribe.

## Bounded lookback, and bootstrap

A defining piece of Databus's design is separating **two very different consumer needs**.

**1. Caught-up consumers** just need the **live, low-latency** stream of new changes. Databus relays hold a rolling, **bounded window** of recent events **in memory** for this.

**2. New or badly lagging consumers** need to catch up **from scratch**. Serving that from the same in-memory window would be prohibitively expensive.

So Databus adds a separate **bootstrap service**:

1. It serves a **consistent snapshot** of the full dataset, as of a given point.
2. The consumer then **switches seamlessly** to the live relay stream, from that point forward.

This **bootstrap-then-stream** pattern means new consumers don't need special handling, or a one-off data export, every time a new downstream system wants in.

```
Oracle/MySQL txn log --> relay (bounded in-memory window, ordered by commit)
                                    |
                     caught-up consumers <--- live stream
                                    |
                new/lagging consumers <--- bootstrap snapshot --> switch to live stream
```

## An idea that came before its industry category

Databus's core pattern:

- read a database's **internal change log**, instead of polling or relying on application-level notification,
- give every downstream consumer an **ordered, replayable stream**,

is recognizable today as **change data capture**: now a well-established category, with tools like **Debezium** built around the same idea.

LinkedIn was solving this at production scale years before the term was common, largely because the volume of derived systems consuming member data made anything short of a proper CDC pipeline unworkable.

## How change streams go wrong

CDC looks clean, until a **primary failover**, a **long-running transaction**, or a **schema change** lands in the same hour.

**Ordering is a contract.** Databus-era systems had to preserve **commit order**, so search and caches never applied an update before the insert it depended on.

Mid-size teams that bolt a logical decoder onto Postgres or MySQL often skip that ordering contract, and then spend weeks debugging "impossible" application states.

**Backfill bursts.** A replica falls behind during a bulk backfill, then catches up by **bursting** mutations that overwhelm downstream consumers.

- The source database looks healthy.
- The search cluster falls over.
- Operators throttle the wrong layer.

**Treating the binlog as a public API.** Application teams start encoding business events **only** as row changes, then can't reconstruct **why** a row changed, only **that** it did.

CDC is a great **fan-out mechanism**, and a poor **event model**. Copy LinkedIn's split:

- Use the database log for **faithful replication of state**.
- Emit **explicit domain events** when product meaning matters.

**Transaction boundaries.** Watch transaction boundaries. A multi-row checkout that streams as independent row events will briefly look like **a paid cart with no line items**.

If you can't describe the isolation story for those windows, don't put the stream on a member-facing path yet.

## What to take away

- Tap the database's own transaction log, instead of polling or requiring dual writes. The source system's load stays essentially unaffected, however many consumers exist downstream.
- Separate "catch up from scratch" from "stay current". A bounded in-memory live stream and a full-snapshot bootstrap service solve very different needs, and don't have to share a code path.
- Give every consumer independent, ordered replay, instead of best-effort delivery. New downstream systems can then be added without special-casing each one.
- If you're building change capture today, look hard at existing CDC tooling before reinventing what LinkedIn had to build from first principles.
