---
title: "Idempotency in Distributed Systems: Making Retries Safe"
slug: "idempotency-in-distributed-systems"
description: "Idempotency keys, atomic check-and-write, and why PUT being idempotent by spec doesn't make it the right tool for a retried write."
publishedAt: "2025-06-02"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Distributed Systems
  - Reliability
  - Backend Engineering
---

Here's the situation that makes idempotency necessary. Your app sends "charge ₹500" to a server. The server charges the card, then crashes before the reply gets back. Your app has no idea whether the charge happened, so it tries again. Without protection, the customer pays twice. With **idempotency**, the second attempt does nothing and simply returns the first result.

An operation is idempotent if doing it twice has the same effect as doing it once.

```flow
{
 "title": "Making a retried payment safe",
 "nodes": {
  "app": "📱 App@0,50",
  "api": "🔌 API@40,50",
  "keys": "🔑 Idempotency keys@85,12",
  "db": "🏦 Payments@85,88"
 },
 "steps": [
  {
   "t": "Send with a key",
   "s": "The app creates a unique key for this payment and sends it with the request.",
   "go": [
    [
     "app>api: pay ₹500, key=7f3a"
    ]
   ]
  },
  {
   "t": "Do the work once",
   "s": "The API stores the key, charges the card and saves the result against the key.",
   "go": [
    [
     "api>keys: claim 7f3a"
    ],
    [
     "api>db: charge"
    ]
   ]
  },
  {
   "t": "Response lost",
   "tag": "problem",
   "s": "The network drops the reply. The app doesn't know if it worked.",
   "go": [
    [
     "api>app!: timeout"
    ]
   ]
  },
  {
   "t": "Retry with the same key",
   "tag": "fix",
   "s": "The app retries with the same key. The API sees it's done and returns the saved result instead of charging again.",
   "go": [
    [
     "app>api: pay ₹500, key=7f3a"
    ],
    [
     "api>keys: seen"
    ],
    [
     "keys>api: saved result"
    ],
    [
     "api>app: paid, once"
    ]
   ],
   "k": "Retries are only safe when the server can recognise a repeat."
  }
 ]
}
```

## Idempotency keys

The usual tool is a unique key that the client sends with the request. The server uses it to spot "this is a retry of something I've already done", not a new request.

```python
def charge_card(request):
    idempotency_key = request.headers["Idempotency-Key"]
    existing = db.idempotency_records.find(idempotency_key)
    if existing:
        return existing.response  # replay, don't reprocess

    result = payment_gateway.charge(request.amount, request.card)
    db.idempotency_records.insert(idempotency_key, result, ttl_days=7)
    return result
```

The **client** must create the key, not the server. If the server made a fresh key for every attempt, each retry would look new and you'd be back to double charges. The usual choice is a UUID created once per user action, like one tap on "Pay", and reused for every retry of that action.

## The race between checking and saving

The code above has a bug. Two retries arriving at the same moment can both run `find`, both see nothing, and both charge the card. The check and the "claim this key" step need to happen as one atomic action. The simplest way is a unique constraint on the key column: the second insert fails, and that request waits for, or reads, the first one's result.

```sql
INSERT INTO idempotency_records (key, status)
VALUES ($1, 'in_progress')
ON CONFLICT (key) DO NOTHING
RETURNING key;
-- if no row returned, another request already owns this key
```

## HTTP verbs don't solve this for you

You'll often hear "PUT is idempotent, POST isn't", as if that settles it. `PUT /accounts/1/balance` with `{"balance": 500}` is technically idempotent: send it twice and the balance is still 500. But it's a bad fit for money. If two clients set the balance at the same time, one silently overwrites the other.

What you usually want is a `POST` that adds a transaction, with a key: `POST /accounts/1/transactions` with `{"amount": -50, "idempotency_key": "..."}`. It records an event instead of overwriting a value, it's safe to retry, and nobody's update gets lost.

## Other places it matters

- **Message consumers.** Queues like SQS, and Kafka with default settings, deliver messages "at least once", so the same message can arrive twice. Treat that as normal and use the same key-and-check idea when processing messages.
- **Calls inside a saga.** If one step of a multi-step workflow calls an outside API, that call needs its own idempotency key. Retrying the workflow shouldn't send duplicate requests to a third party.

You can't add idempotency at the front door and forget it. Every step that might retry needs it, because the whole chain is only as safe as its weakest step.

## A worked example

The client sends `POST /charges` with the header `Idempotency-Key: <uuid>`. The server stores key → response in a table with a unique constraint on the key. A retry with the same key gets back the stored 200, with no second charge. A request with the same key but a different body gets a 409 Conflict. Keys are kept for 24 hours. The handler saves the key and does the work in the same database transaction (or uses an outbox), so they can't get out of step.

The test that matters: send two identical POSTs in parallel with the same key, and check there's exactly one charge row.

## Common mistakes

- Keeping keys only in memory, so a restart forgets them.
- Not storing the response, so a retry after success gets an error.
- Using the user id as the key, so a user can never make a second payment.
- Missing the unique constraint, so the race above still happens.
- Doing side effects outside the transaction, like sending the "payment received" email twice.
- Reusing one key for different operations.
- Creating a new UUID on every retry, which defeats the whole point.
- Accepting the same key with a different body. Store a hash of the request body and reject mismatches.

## When you don't need it

GET requests should already be safe to repeat without a key. Internal calls that already carry a natural unique id, like `order_id`, can use that instead. For data you're happy to lose occasionally, like metrics, "at most once" may be enough. Idempotency also can't save a handler whose result changes each time, for example one that builds an id from the current time. And a header alone doesn't give you exactly-once messaging; you still need a transactional outbox plus consumers that handle duplicates.

Use idempotency keys wherever a retry could apply something twice, and always on payments.
