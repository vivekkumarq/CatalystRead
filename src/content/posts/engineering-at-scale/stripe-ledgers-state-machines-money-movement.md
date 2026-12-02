---
title: "Modeling Money Movement: Ledgers, State Machines, and Exactly-Once Effects"
slug: "stripe-ledgers-state-machines-money-movement"
description: "How Stripe models money movement with immutable ledger entries and explicit state machines to guarantee correctness even when networks and services fail."
publishedAt: "2026-08-12"
updatedAt: "2026-09-16"
category: "Stripe"
tags:
  - Engineering at Scale
  - Stripe
  - Distributed Systems
  - Reliability
---

Most distributed systems can tolerate an occasional inconsistency that gets **quietly corrected later**: a stale cache entry, a duplicated notification.

**A payments system can't.**

- Money that appears to **move twice**,
- or a charge whose **final state is ambiguous** after a network failure,

is a **direct financial and trust problem**, not a cosmetic bug.

Stripe's engineering writing describes the core building blocks it relies on to keep money movement correct, even when requests **fail, retry, or arrive out of order**:

- an **immutable ledger** as the source of truth,
- **explicit state machines** governing how a payment's status can change.

## Why an immutable, append-only ledger

**No mutable balance.** Stripe **doesn't** store a balance as a **single number** that gets incremented and decremented.

Its accounting model is built around **ledger entries**:

- an **append-only, immutable** record of **every individual movement** of money,
- a **balance** is a **derived** value, computed by **summing** the relevant entries, not a field that's overwritten.

**This is double-entry bookkeeping.** That borrows directly from **centuries-old double-entry bookkeeping**, for good reason.

- **Any balance can be reconstructed** and **audited** from first principles, at any point in time.
- A bug that computes a balance wrongly can be **diagnosed and corrected** by **reprocessing the entries**, instead of leaving **no trace** of how a corrupted number came about.

## State machines make invalid transitions impossible

A payment's lifecycle is modelled explicitly as a **state machine**:

- **created**,
- **requires action**,
- **processing**,
- **succeeded**,
- **failed**.

Each state has a **well-defined set** of states it may move to next. **Every other transition is rejected by construction.**

**This makes retries safe.** Say a client's request to **capture** a payment **times out**, and it **retries**. The state machine makes sure the retry either:

- **safely does nothing**, because the payment **already moved** to the target state, or
- is **rejected outright**, because the payment moved to a state where that transition **no longer makes sense**.

What it **can't** do is accidentally **process the same payment twice**.

## Idempotency ties it together

None of this works **without idempotency** at the API layer.

Stripe's **idempotency key** mechanism makes sure a retried request with the same key **returns the same result** as the original, instead of **executing again**.

That's what makes it safe for client libraries to **retry aggressively** on network failures.

**How the three pieces fit:**

- The network is **unreliable**, so clients **must retry**.
- Retries must **never** cause a financial effect **more than once**.
- **Idempotency** connects those two facts.

Each piece on its own is **necessary but not sufficient**. Together they give the **exactly-once effect** a payments system needs, on top of network delivery that's fundamentally **at-least-once**.

## How money ledgers go wrong

Stripe models money as **state machines and ledgers**, not a mutable `balance` column.

A mid-size version:

- **append-only** entries,
- **explicit transitions** (authorized → captured → refunded),
- a **nightly reconciliation** comparing the ledger with processor reports.

**Updating a single integer is how you lose a dollar you can't explain.**

**Half-finished refunds.** A **refund path** that writes to the **processor first** and the **ledger second**, then **crashes**. Now the world and your database **disagree**. **Pick an order**, and write a **recovery job**.

**Floats for money.** **Currencies, rounding and partial captures.** If you store **floats**, you'll **invent money**. Use **integer minor units** (cents, paise).

**Support tools that bypass the rules.** A **state machine in code** that doesn't match the **states in the table**. Then a **support tool** "fixes" a row into a state **no transition allows**. The tool has become **a second ledger**. **Restrict support tools to the same transitions.**

**Unprotected transitions.** **Idempotency on every transition** is mandatory.

**Editing history.** Ledgers need **immutability for audits**. An **UPDATE of history** is a different product, called **fraud**.

**Starting too late.** If you're not Stripe, **still** keep a **double-entry-style** record for **customer balance versus cash**.

The first time finance asks "**why doesn't this add up?**", you'll wish you had. Start on **day one of the first paid feature**, not after the Series B.

## What to take away

- Model financial (or otherwise sensitive) state changes as an append-only log of events, not a mutable current-value field. You get auditability and reconstruction almost for free, at the cost of computing derived values instead of reading them directly.
- Explicit state machines, with a defined set of legal transitions, turn a whole class of "how did this get into an impossible state?" bugs into transitions the system simply refuses to make.
- Idempotency keys are what make retries safe in a system with real-world, irreversible effects. Without them, "just retry on failure" is a liability, not a safety net.
- These three building blocks (immutable ledger, explicit state machine, idempotent operations) reinforce each other. Adopting only one still leaves gaps the others exist to close.
