---
title: "Stripe's Four-Phase Pattern for Migrating Databases Without Downtime"
slug: "stripe-online-database-migrations-dual-writing"
description: "How Stripe moves data between database schemas and systems while staying live, using a four-phase dual-write and backfill pattern instead of a maintenance window."
publishedAt: "2026-02-09"
updatedAt: "2026-09-16"
category: "Stripe"
tags:
  - Engineering at Scale
  - Stripe
  - Databases
  - Migrations
---

A payments company **can't take the database offline** for a schema migration.

A maintenance window means **declined charges** and **broken checkouts**, for as long as it lasts.

Stripe has written about the general pattern its teams use to move data between **schemas**, **tables**, or even **entirely different database systems**, while staying **fully live and consistent**, **without ever pausing writes**.

The pattern isn't exotic. **The discipline** is in doing **every phase in order**, and **verifying each one** before moving on.

```
1. Dual-write: every write goes to old and new
2. Backfill: copy pre-existing data old -> new
3. Verify: compare old and new for discrepancies
4. Cut over reads, then stop writing to the old system
```

## Phases one and two: write to both, then backfill

**Phase one: dual-write.** Application code starts **dual-writing**. Every write that would go to the **old** location **also** goes to the **new** one.

From that point on, **no new data** is ever missing from the destination.

**Phase two: backfill.** **Only once dual-writing is live** does the **backfill** begin: copying **historical** data (from before dual-writes started) from old to new.

**The classic mistake is the wrong order.**

- If you **backfill first**, and turn on dual-writes **afterwards**,
- there's a **window** where data written **during the backfill** can be missed by **both** processes.

That **silently drops records** that need to exist in the new system.

## Phase three: verify before you trust it

Before **any** read traffic moves to the new location, Stripe's pattern calls for **verification**.

Data in the old and new locations is **compared**, either **continuously** or in a **batch process**, to catch discrepancies caused by:

- bugs in the **dual-write logic**,
- edge cases in the **backfill**,
- **race conditions** between concurrent writes.

This phase is often the **longest** and **least glamorous**. But it turns "we **believe** the new system is correct" into "we've **measured** that it's correct".

That matters enormously when the data **represents money**.

## Phase four: move reads, then retire the old writes

**Move reads gradually.** Only after verification shows the new location is trustworthy does **read traffic move over**, usually **gradually**:

- a **percentage** of reads at a time, or
- **one internal consumer** at a time.

So a discrepancy verification missed shows up as a **small, contained problem**, not an outage.

**Stop old writes last.** **Writes to the old system stop last.** They're kept as a **safety net**, until confidence is high enough that two write paths aren't worth the cost.

**Every phase can be undone.** If a problem turns up, the **previous phase's state** is still the source of truth. The migration can **pause or roll back**, without an emergency fix under pressure.

## How online migrations go wrong

Stripe's online migrations (dual-write, backfill, dual-read, cutover) exist because **money can't go read-only for a weekend**.

A mid-size version, even for a **single Postgres**:

1. **Add** the new column or table.
2. **Write both.**
3. **Backfill in chunks**, with **throttling**.
4. **Compare.**
5. **Switch reads.**

**Don't skip the compare step.**

**Dual writes outside one transaction.** **A dual-write that isn't in the same transaction** as the old write. A crash leaves **one side updated**. If you can't write both transactionally, use an **outbox**.

**Backfill overwriting newer data.** A **backfill that races live writes**, and "wins" with **older data** because it used a **stale snapshot**. **Key by updated-at, or a version number.**

**Logging mismatches but serving anyway.** A **dual-read that randomly disagrees**, which you **log**, but still **serve the new path**. That's an **incident in slow motion**. **Serve the old path** until the mismatch rate is below a **written threshold**.

**What you can staff.** Stripe can staff migration tooling. You can staff **a checklist and a feature flag**.

**Mixing migrations with behaviour changes.** **Never mix** a data migration with a **product behaviour change** in the **same flag**.

**Index builds are production traffic.** **Index builds** on large tables need the same care as **code deploys**. They are production traffic.

**Pausing writes.** If you're tempted to **stop writes**, ask whether a customer is **submitting a payment at that moment**. **Someone is.**

## What to take away

- Order matters. Start dual-writes before backfilling, not after, or you create a window where in-flight data is missed by both processes.
- Treat verification as its own first-class phase, with its own budget of time and effort. Skipping it just moves the risk of undiscovered discrepancies from the migration into production.
- Move reads over gradually, rather than all at once, so a bug surfaces as a small, contained issue instead of a full outage.
- Keep the old write path alive until you're confident in the new system, and retire it last. It's your rollback plan for the entire migration.
