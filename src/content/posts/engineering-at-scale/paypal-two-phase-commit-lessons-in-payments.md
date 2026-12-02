---
title: "PayPal and Two-Phase Commit: When Distributed Transactions Were the Wrong Kind of Safety"
slug: "paypal-two-phase-commit-lessons-in-payments"
description: "How PayPal's architecture outgrew two-phase commit across databases, and why eventual consistency with compensating actions became the payments pattern."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "PayPal"
tags:
  - Engineering at Scale
  - PayPal
  - Distributed Systems
  - Payments
sources:
  - title: "PayPal Engineering"
    publisher: "PayPal"
    url: "https://medium.com/paypal-tech"
  - title: "Dan Pritchett on eventual consistency"
    publisher: "ACM Queue / PayPal era writing"
    url: "https://queue.acm.org/detail.cfm?id=1394128"
---

**Two-phase commit (2PC)** promises a comforting sentence: **either every participant commits, or none do**.

PayPal, like other large payment platforms, discovered that 2PC across **independently failing databases**, and **network partitions**, gives you a different sentence:

> Either every participant commits, or you **stall, holding locks**, while a coordinator wonders whether a participant died.

Dan Pritchett's well-known writing from his PayPal era (and the industry that cited it) argued that **availability** and **partition tolerance**, for a global payments experience, pushed them towards:

- **eventual consistency**,
- **explicit reconciliation**,
- **compensating transactions**,

instead of **one distributed commit** over the whole estate.

## Why 2PC feels right for money

**Money shouldn't fork.** If the wallet is debited and the merchant credit fails, you want an **abort**.

2PC's **prepare / commit** protocol is the textbook fix.

**But at PayPal's scale**, the participants aren't two MySQL nodes in one rack. They're:

- wallet services,
- risk,
- merchant accounts,
- and later, entirely different datastores.

A coordinator that must hear from **all** of them extends the failure domain to the **slowest**, and the **most partitioned**.

**Locks held during prepare** are how a **regional blip** becomes a **global queue** of stuck transfers.

**Recovery is heuristic.** The operational reality of 2PC is **heuristic recovery**. After a crash, you may **not know** whether a participant committed. You log, you inquire, and you hope the resource managers agree.

**Payments already need that inquiry loop** for card networks that **aren't in** your 2PC anyway.

Putting 2PC in front **doesn't remove** the need for recovery. It **adds a coordinator**, which can itself become the incident.

## Sagas, compensations, and the ledger as coordinator

The pattern that replaced "one commit" is **"a sequence of local commits, with an explicit undo"** (a **saga**):

1. **Debit** the wallet, with an **idempotent hold**.
2. **Credit** the merchant.
3. If the credit **can't** happen, **release or reverse** the hold.

**The ledger's state machine is the coordinator**, not XA.

Users may see **"pending"**. **Pending is a feature.** It's better than a locked table, and a timeout.

**ACID still matters locally.** This **isn't** an argument that ACID inside one database is optional. PayPal still needed **strict local transactions**.

The lesson is about **where a transaction's boundary sits**:

- Keep it **inside one resource** whenever you can.
- Design the **cross-resource** protocol as a **business workflow**, with retries.

## How abandoning 2PC goes wrong, without a workflow

**"Eventual consistency" as an excuse.** "Eventual consistency" used as an excuse for **fire-and-forget**:

1. The debit **succeeds**.
2. The credit message is **dropped**.
3. **Nobody compensates**.
4. A user's money has **vanished**.

The fix:

- an **orchestration record** per transfer,
- **timeouts**,
- a **sweeper** that finds and resolves stuck ones.

At least 2PC was **trying** to keep a list of participants.

**Compensations that aren't true inverses.** A **partial currency conversion** can't always be undone at the **same rate**.

Define the money you **guarantee**, versus the money you **estimate**.

**Dual writes without an outbox.** **Dual writes** from the application **without an outbox**:

1. The process writes **database A**.
2. It **crashes** before writing **database B**.

You've rebuilt 2PC's failure, **without** a prepare log.

Use an **outbox**, or a **ledger event**, as the source of truth.

**XA spreading too far.** If you still use **XA** for a narrow pair of databases, **isolate it**. Don't let a **reporting warehouse** join the commit.

**Unexplainable unknowns.** **Prepare timeouts** should fail towards a state you can **explain to a customer**, not a silent unknown.

**Document the customer-visible states**: pending, completed, reversed.

**"Unknown" isn't a state you should show**, without a ticket.

## What to take away

- Keep ACID local. Treat cross-service money movement as a workflow with compensations, not XA by default.
- Persist each transfer's list of participants and its state, and sweep up the unknowns.
- Prefer holds and "pending" over locks that span network calls.
- Dual writes without an outbox are 2PC's failure mode, with less recovery.
