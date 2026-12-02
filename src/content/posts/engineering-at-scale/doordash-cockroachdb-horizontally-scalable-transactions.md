---
title: "Why DoorDash Moved Critical Transactions onto CockroachDB"
slug: "doordash-cockroachdb-horizontally-scalable-transactions"
description: "DoorDash adopted CockroachDB to get horizontal scalability and strong consistency for order and payment data without the operational pain of manual sharding."
publishedAt: "2025-06-11"
updatedAt: "2026-09-16"
category: "DoorDash"
tags:
  - Engineering at Scale
  - DoorDash
  - Databases
  - Distributed Systems
---

Order and payment data sits at the centre of a delivery marketplace. It comes with a requirement that's easy to state and hard to meet at scale: **transactions must be strongly consistent**.

Double-charging a customer, or losing track of an order's state, breaks trust. It isn't a minor bug.

DoorDash grew fast enough that its traditional relational setup started to strain. That setup was a primary instance handling writes, with read replicas and manual sharding tricks layered on as load grew. It strained under both:

- **write volume**,
- the **operational overhead** of managing sharding by hand.

DoorDash's response was to adopt **CockroachDB**: a distributed SQL database that scales **horizontally**, while still offering the transactional guarantees engineers expect from a traditional relational database.

## The ceiling on vertical scaling and manual sharding

You can scale a single-primary database **vertically** for a long time: bigger instances, more memory, faster storage. But eventually you hit a ceiling, and it doesn't help write throughput once one primary is genuinely saturated.

The usual next step, **manual sharding in the application**, solves throughput. But it brings back the very consistency problems a relational database was chosen to avoid:

- **Cross-shard transactions** become awkward, or impossible.
- **Resharding**, as traffic grows unevenly across shards, becomes a recurring, risky project.
- **Application code fills up with sharding logic** that has nothing to do with the business problem.

DoorDash's order and payment path is also a case where "eventually consistent" doesn't cleanly apply.

A Dasher accepting a delivery, a payment being captured, and a merchant confirming inventory all need to agree on one consistent view of state. Otherwise there are real-world consequences, like a driver turning up for an order that was already cancelled.

## Distributed SQL as a middle path

CockroachDB's pitch, and the reason it fitted DoorDash's problem:

- It **distributes data across nodes automatically**.
- It still offers a **standard SQL interface** with **ACID** transactions.
- It uses the **Raft** consensus protocol underneath, to keep replicated ranges of data consistent as nodes fail or are added.

Application engineers no longer decide which shard a row lives on. The database handles distributing and rebalancing ranges itself.

And transactions don't lose their guarantees at a shard boundary. Transactions spanning several ranges are handled correctly by the database's own distributed transaction protocol.

```sql
-- looks like ordinary SQL to application code
BEGIN;
UPDATE orders SET status = 'confirmed' WHERE order_id = $1;
INSERT INTO payment_captures (order_id, amount) VALUES ($1, $2);
COMMIT;
-- distribution and consensus happen underneath, invisibly
```

## Migrating a live, revenue-critical path

A system this central to the business couldn't be migrated in one big-bang cutover. DoorDash:

- moved services onto the new database **incrementally**,
- **validated** correctness and performance against real traffic before fully committing critical write paths,
- chose **which services moved first** by how sensitive they were to transition risk.

The payoff was less about one performance number, and more about removing a whole category of future scaling projects (manual resharding) from the roadmap.

## What broke as they scaled

**One machine runs out.** Postgres, or a similar single-primary SQL store, is excellent until order and payment writes, or their storage, outgrow one machine. Or until a regional outage takes the primary with it.

**Manual sharding breaks transactions.** Hashing `consumer_id` onto N databases restores capacity. But it destroys transactions that cross shards:

- a Dasher payout that must stay consistent with an order row,
- a refund that touches both payment and order state.

DoorDash's writing on CockroachDB emphasizes strongly consistent SQL with horizontal scale, so those flows didn't become sagas by default.

**Distributed SQL isn't a free lunch.** CockroachDB (and Spanner-class systems) pay for it in:

- **commit latency**, for consensus across regions,
- **operational novelty**: range hotspots, clock uncertainty, and SQL behaviours that surprise people coming from Postgres.

**A marketplace lunch rush is a hotspot factory**: popular restaurants, a busy city, a promo code. If the primary key puts that rush onto one range, you've got a scaled-out database that still behaves like one disk.

**Old assumptions break.** Schema migrations and ORM assumptions from the Django era also break when the database is a cluster.

**Live order traffic needs care.** Migrating it means dual writes, or shadow reads, handled with extreme care. Money and food can't "eventually" appear.

## The same idea for a smaller team

- Stay on one Postgres with replicas until you've **measured** the ceiling.
- If you must split, shard by a key that never needs cross-shard transactions (by city, or by restaurant, not by random UUID).
- Use CockroachDB, or a managed Spanner-like service, when you need SQL, high availability and scale, and can't afford a custom sharding layer.
- Keep payment-critical rows on as few ranges as you can, with keys that spread the load.

## What to take away

- Before reaching for eventual consistency to solve a scaling problem, check whether your real requirement is strong consistency dressed up as a scaling problem.
- Manual sharding swaps a throughput problem for an operational and correctness problem. A distributed SQL database can remove that trade-off, if your workload fits its model.
- Migrate critical, revenue-touching data stores incrementally, service by service, not in one cutover.
- Evaluate new infrastructure against your hardest consistency requirements first, not your average query.
