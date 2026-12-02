---
title: "Square's Idempotent Charges: The Same Tap Must Not Become Two Captures"
slug: "square-idempotent-card-charges"
description: "How Square's Payments API uses idempotency keys so retries from POS apps and readers do not double-charge cards."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Square"
tags:
  - Engineering at Scale
  - Square
  - Payments
  - APIs
sources:
  - title: "Idempotency in Square APIs"
    publisher: "Square"
    url: "https://developer.squareup.com/docs/build-basics/common-api-patterns/idempotency"
  - title: "Payments API"
    publisher: "Square"
    url: "https://developer.squareup.com/reference/square/payments-api"
---

**Card networks will happily authorize twice, if you ask twice.**

Square's public **Payments API** documents **idempotency keys** for that reason. A POS, a backend, or a Terminal device **will retry**, and a "retry" **isn't a new sale**.

**The contract:**

- The key is a **string the client chooses**.
- A **second** request with the **same key and the same payload** returns the **original** payment.
- The **same key with a different body** is a **conflict**.

That contract is simple to explain, and **easy to implement wrong at the counter**.

## Where the key has to live

**If the key is generated after the reader returns, you've already lost.** A crash between **authorizing** and **persisting** can't be replayed.

The key must be:

1. **born** when the merchant presses **charge**,
2. **written to local storage**,
3. **then sent**.

Square's servers **remember the result** for a documented window.

Clients that **mint a new UUID on every timeout** are implementing the **opposite** of idempotency.

**Keys that are too clever.** Square also has to deal with keys that are **too clever**.

A key derived **only from amount and merchant** makes **two real $4 coffee sales collide**.

Keys should be **unique per attempt-of-intent**, not per amount.

- **A UUID** is boring, and **correct**.
- Including the **order ID** can be right, if the order ID is itself **unique per tap**.

## Concurrent retries

**Two in-flight POSTs with the same key** are the interesting case.

The server **must not** run **two authorizations** against the network. That implies:

- a **lock**, or
- a **"first writer wins, second waits"** pattern,
- and a response that's **the same payment object**.

**Get the error responses right:**

- Returning a **500** while waiting on the lock trains the client to **generate a new key**.
- Returning a **409** on a **body mismatch** trains the client to **stop reusing keys** across **different carts**.

**Downstream must be idempotent too.**

- **Webhooks** and event streams must carry the **payment ID**, not "we think it worked".
- **Inventory decrements** should be **idempotent on the payment ID** too, or you'll **stock out twice** on one latte.

## How idempotent charges go wrong

**Retries without the key.** A **load balancer retries a POST** that already reached the acquirer, and the application **didn't send the key** (or a proxy **stripped the header**). You've got a **double hold**.

The fix:

- **require keys** on **all mutating** payment endpoints,
- store them in a **durable table**, with a **hash of the body**, not in a **cache** that evicts them.

**Keys expiring too soon.** Keys that **expire in minutes**, while a cashier is still **on hold with the bank**. The second try becomes a **new charge**.

The TTL should cover **realistic human delays**. After that, a new sale should get a new key.

**Shared sandbox confusion.** Testing with a **reused key** in a **shared sandbox**, then concluding the API is "broken" because it returns the **first dummy payment**. **Namespace keys** by merchant and environment.

**Every step needs its own key.** **Partial failures**: authorized, but **capture failed**.

**Idempotency on create isn't automatically idempotency on capture.** Each mutating step needs **its own key**, or a **state machine** that turns repeats into no-ops.

**Searchable by key.** **Support tooling should look up by idempotency key**, because that's what the POS has when the **receipt printer jammed**.

**Reconciling by amount and date.** If finance **can't join** processor reports to Square payment IDs, you'll reconcile **by amount and date**. That's how you **hide a double charge** on a busy Saturday.

## What to take away

- Require client-chosen idempotency keys on every payment mutation, persisted before the first network call.
- Reject reusing a key with a different body. Don't silently return the old payment for a new cart.
- Serialize concurrent requests with the same key. Never answer a lock wait with a generic 500.
- Give capture, refund and webhook handlers their own idempotent identities, tied to the payment.
