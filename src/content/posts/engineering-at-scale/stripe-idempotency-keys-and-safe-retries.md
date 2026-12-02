---
title: "Idempotency Keys: How Stripe Made Payment Retries Safe"
slug: "stripe-idempotency-keys-and-safe-retries"
description: "How Stripe's idempotency key design lets clients safely retry payment requests after a timeout without risking a duplicate charge."
publishedAt: "2025-10-02"
updatedAt: "2026-09-16"
category: "Stripe"
tags:
  - Engineering at Scale
  - Stripe
  - APIs
  - Payments
trending: true
---

Every payments API eventually hits the same nightmare:

1. A client sends a request to **charge a card**.
2. The network **times out** before the response comes back.
3. Now **nobody knows** whether the charge went through.

- **Retry blindly**, and you might **charge the customer twice**.
- **Don't retry**, and a legitimate payment might **silently vanish**.

For most APIs this is an annoying edge case. For Stripe, whose whole business is **moving money correctly**, it has to be solved **in the API design**, not patched around by each merchant.

## Idempotency keys

Stripe lets clients attach an **idempotency key** (usually a **client-generated UUID**) to any request that **changes state**, like creating a charge.

**What happens on a retry:**

- If Stripe receives a **second request with the same key** (because the first timed out and the client retried), it **doesn't** process it as a new charge.
- It **returns the stored result** of the original request.
- If the original is **still being processed** when the retry arrives, Stripe makes the retry **wait for that same result**, instead of racing ahead and creating a second charge.

**This changes the client's problem.** It used to be: "**did my request actually happen?**" A client generally **can't** answer that from a timeout alone.

Now it's: "**attach a key once, and retry as many times as you like.**" That's a much easier contract for engineers to reason about and get right.

## The details that make it hold up

**Same key, same request.** A key has to **mean the same thing** on every retry. So Stripe **checks the request parameters** against the stored request for that key.

If a client **reuses a key** but sends **different parameters**, the request is **rejected as an error**. It doesn't silently return a stale response for a **different** intended operation.

That stops a subtle class of bugs, where a key is **accidentally reused** across genuinely different requests.

**Scoping and expiry.**

- Keys are **scoped per API credential**.
- Stored results **expire** after a bounded window, commonly cited as around **24 hours**.

So the system doesn't have to store every key **forever**.

## Pairing retry safety with API versioning

Stripe has written about pairing this retry discipline with a **deliberate versioning strategy**:

- Each merchant integration is effectively **pinned** to the API version that was live when it was built.
- Stripe maintains internal **compatibility and transformation layers**, so new changes can ship continuously **without breaking** old, unmaintained integrations.

As a result, Stripe runs **a large number of API versions** at once.

**The two together matter:**

- **Idempotency keys** protect against **transient network failures** during a single request.
- **Version pinning** protects against **Stripe's own evolution** breaking requests that used to work.

## How idempotency keys go wrong

Idempotency keys make client retries safe for creating charges and customers.

**Reuse and expiry.** A key **reused for a different payload**, or a key that **expires before the client gives up**, so the second try **creates a second charge**.

A mid-size version:

- keys **scoped to API key plus endpoint**,
- stored with a **hash of the request**,
- a **conflict error** if the body doesn't match.

**Network retries without a key.** A **load balancer retries a POST** that already committed, **without a key**, because the client library only set the key for "**user clicked twice**". **Network retries need the same key too.**

**Keys in an evicting cache.** **Storing idempotency records in a cache with eviction.** A successful charge record disappearing is **how you double-bill**. Put them in the **database**, with a TTL measured in **days**, not minutes.

**Concurrent requests.** **Concurrent requests with the same key** need a **lock**. Otherwise you run **two side effects**, then try to remember both.

Stripe's model: **first writer wins**. Others **wait**, or get the **saved response**.

**Generic 500s.** **Don't return a generic 500** while waiting on the lock. The client will **retry with a new key**.

**Undocumented endpoints.** **Document which endpoints are idempotent.** GETs aren't where you hide this.

**Forgetting webhooks and jobs.** **Webhooks and jobs need their own keys too.**

**Unsearchable keys.** If your **support team can't find a charge by idempotency key**, the feature is **unfinished**.

## What to take away

- Add idempotency key support to any endpoint that isn't naturally idempotent (creating a payment, placing an order, sending an email or notification), anywhere a retry after a timeout could cause a duplicate side effect.
- Store idempotency results with a bounded time-to-live, not forever. You need a window that covers realistic retry behaviour, not infinite storage.
- Validate the request body against the stored request for a reused key, not just the key's presence, to catch accidental reuse across different requests.
- Think about API versioning and backward compatibility before thousands of integrations depend on your exact current behaviour. Retrofitting it later is much harder than designing for it early.
