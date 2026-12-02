---
title: "Spanner and TrueTime: How Google Made Globally Consistent Transactions Possible"
slug: "google-spanner-truetime-globally-consistent-transactions"
description: "How Google used GPS and atomic clocks to bound time uncertainty and give Spanner globally consistent ACID transactions across continents."
publishedAt: "2025-06-19"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - Distributed Systems
  - Databases
sources:
  - title: "Spanner: Google's Globally-Distributed Database"
    author: "James C. Corbett et al."
    publisher: "OSDI 2012"
    url: "https://research.google"
---

Distributed databases have long faced a hard trade-off.

- **Spread data across several data centres**, for availability and locality.
- And you usually **give up strong consistency**.

Why? Because there's no cheap way to know the true global order of transactions happening on opposite sides of the planet at nearly the same instant.

Google needed **both**:

- **global distribution**, for products like AdWords billing,
- **strict consistency**, because billing systems can't tolerate any ambiguity about the order of transactions.

The answer, described in the 2012 OSDI paper *Spanner: Google's Globally-Distributed Database*, was to attack the problem at its root: **clock uncertainty**.

## The clock problem

In any distributed system, servers' clocks **drift** relative to each other.

Standard **NTP** synchronization still leaves uncertainty of tens of milliseconds or more.

If you give each transaction a single timestamp and trust it blindly, two transactions on different machines can:

- appear to happen "at the same time" when they didn't,
- or worse, appear **out of order** relative to what really happened.

Most systems sidestep this by avoiding cross-machine timestamp ordering altogether, using logical clocks, or accepting weaker consistency.

## TrueTime: time as an interval

Google's approach was to make clock uncertainty **explicit and bounded**, instead of pretending it doesn't exist.

**TrueTime**, the API underneath Spanner, doesn't return a single timestamp. It returns an **interval**, `[earliest, latest]`, that's **guaranteed** to contain the true current time.

That interval is kept narrow (typically a few milliseconds) by equipping data centres with **GPS receivers** and **atomic clocks**, as redundant, cross-checked time sources. Not just network-synchronized clocks.

## Commit-wait

The interval enables a technique called **commit-wait**.

1. When Spanner commits a transaction, it assigns it a timestamp.
2. It then **deliberately waits out** the remaining uncertainty in that timestamp's interval.
3. Only then does it make the transaction's effects visible.

That guarantees that, by the time any other transaction could possibly see the write, **real time has actually passed** the assigned timestamp, everywhere in the system.

The result is **external consistency** (a form of strict serializability):

> If transaction A commits before transaction B starts, in real time, then A's timestamp is guaranteed to be smaller than B's, **globally**.

And it does that **without a central coordinator** for every transaction.

**Underneath:**

- **Paxos** replicates each data shard, for fault tolerance.
- **Two-phase commit**, layered on those Paxos groups, coordinates transactions spanning several shards.

TrueTime and commit-wait are what let this machinery produce timestamps that mean something **globally**, not just within one data centre.

| Component | Role |
|---|---|
| TrueTime API | Bounds clock uncertainty using GPS + atomic clocks |
| Commit-wait | Waits out uncertainty before exposing a commit |
| Paxos | Replicates each data shard for fault tolerance |
| Two-phase commit | Coordinates transactions spanning multiple shards |

Spanner shipped as **ACID**, **SQL-capable** and **globally distributed**, with very high availability targets. It later became the basis for the public **Cloud Spanner** product.

It's still one of the clearest examples of a distributed-systems problem solved by improving the **physical infrastructure** (better clocks), not just the software protocol.

## What broke as they scaled

**Without a time bound, you can't order transactions.** Multi-region databases without a time bound can't order transactions. You either choose between linearizability and availability, or use ugly workarounds.

Spanner (Corbett et al., OSDI 2012) uses TrueTime (GPS and atomic clocks exposing an **interval**, not a point), plus commit-wait, so a transaction's timestamp is guaranteed to be in the past for any later reader.

**The cost is commit latency.** You have to wait out the uncertainty, `ε`.

- If clocks are poorly synchronized, `ε` grows, and transactions crawl.
- So Spanner's engineering is as much about **clock discipline**, and Paxos groups per directory, as it is about SQL.

**It isn't a local Postgres.** Treating Spanner like a local Postgres also breaks things:

- chatty ORM round trips **across continents**,
- **hot ranges**,
- schema designs that ignore **locality**.

External consistency is real. It isn't free.

Google Cloud Spanner is the public descendant. The idea worth remembering is the **TrueTime API**, not the meme that "Google has magic clocks".

## The same idea for a smaller team

- Use **single-region Postgres** with synchronous replicas.
- If you need cross-region reads of slightly old data, read from replicas, and accept the staleness.
- **CockroachDB** and **Cloud Spanner** exist for when you need the Spanner-shaped contract, without GPS racks.

Don't invent TrueTime with NTP and hope. Commit-wait with a large `ε` is just a slow database.

## What to take away

- Treat clock uncertainty as a first-class, bounded quantity in any system that orders events across machines, instead of assuming clocks are synchronized.
- If you can't deploy atomic clocks, hybrid logical clocks, or NTP with a known and monitored error bound, still let you reason explicitly about ordering, instead of hoping.
- Before reaching for a globally consistent design, check whether your product really needs global ordering. Many systems only need consistency within a region, or within one customer's data.
- Understand what commit-wait-style techniques cost. Trading latency for stronger guarantees is a real trade-off, not a free lunch.
