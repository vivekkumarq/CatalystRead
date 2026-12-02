---
title: "Designing Idempotent Endpoints: Keys, Storage, and Semantics"
slug: "idempotent-endpoints-keys-storage-semantics"
description: "A concrete pattern for idempotency keys in Spring Boot APIs, covering storage choice, request matching, and what to return on a replayed request."
publishedAt: "2025-12-15"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - REST APIs
  - Backend Engineering
  - Databases
---

Networks retry. Clients retry. A mobile app that times out waiting for a response can't know whether the server finished the request before the connection dropped, so it sends it again.

For a `GET`, that's harmless. For a `POST` that charges a card or places an order, a naive retry means doing it **twice**. "Add a unique constraint and catch the exception" only gets you part of the way.

## The contract: same key, same result, every time

An **idempotency key** is a unique token, usually a UUID, that the client generates and sends with a request that changes something. The server uses it to recognise a retry and return the original result, instead of doing the work again.

```java
@PostMapping("/payments")
public ResponseEntity<PaymentResult> createPayment(
        @RequestHeader("Idempotency-Key") String idempotencyKey,
        @Valid @RequestBody PaymentRequest request) {

    return idempotencyService.executeOnce(idempotencyKey, request, () -> paymentService.charge(request));
}
```

The key must come from the **client**, not the server. Only the client knows whether two requests are the same intent sent twice, or two genuinely separate actions. A key generated on the server defeats the whole point.

Think of it like a cheque number: the bank won't cash the same cheque twice, however many times it's presented.

## Storage: one record per key, with enough state to spot a race

The simplest correct design stores three things for each key:

- a **fingerprint** of the request, so you can catch the same key being reused for a different payload, which should be rejected;
- the current **status**;
- the **result**, once it's known.

```sql
CREATE TABLE idempotency_keys (
    id VARCHAR(64) PRIMARY KEY,
    request_hash VARCHAR(64) NOT NULL,
    status VARCHAR(20) NOT NULL,
    response_body JSONB,
    response_status INT,
    created_at TIMESTAMP NOT NULL DEFAULT now(),
    expires_at TIMESTAMP NOT NULL
);
```

```java
@Transactional
public <T> ResponseEntity<T> executeOnce(String key, Object request, Supplier<T> operation) {
    String requestHash = hash(request);

    Optional<IdempotencyRecord> existing = repository.findByIdForUpdate(key);
    if (existing.isPresent()) {
        IdempotencyRecord record = existing.get();
        if (!record.getRequestHash().equals(requestHash)) {
            throw new IdempotencyKeyConflictException(key);
        }
        if (record.getStatus() == Status.COMPLETED) {
            return ResponseEntity.status(record.getResponseStatus()).body(record.getResponseBody());
        }
        throw new RequestInFlightException(key); // another request with this key is still processing
    }

    repository.insertInProgress(key, requestHash);
    T result = operation.get();
    repository.markCompleted(key, result);
    return ResponseEntity.ok(result);
}
```

`findByIdForUpdate`, a `SELECT ... FOR UPDATE`, matters more than it looks. Without a row lock, two requests arriving at the same moment with the same key can both see "no record yet" and both run the operation. That's exactly the double charge the whole mechanism exists to prevent.

Inserting an "in progress" row **before** running the operation closes that race. The second request finds the row already there, and waits or is rejected, instead of slipping past the check.

## What to return, and when keys expire

A replayed request should get back **exactly** what the original got: the same status code and the same body. From the client's point of view it's the same request, and a different shape on retry breaks any client code written against the original response.

If a key comes back with a **different** payload, reject it with `409 Conflict`. That's a client bug, a key reused for two different actions, and it should be loud, not silently accepted.

Keys don't need to live forever. Keeping them for 24 to 72 hours covers realistic retries: a client timeout, a mobile app put in the background and resumed, a load-balancer failover. A scheduled job, or a database TTL where the store supports one, clears expired rows so the lookup on every request stays fast.

## Keys don't replace database constraints

Treat the idempotency layer as a fast path that catches almost all retries cleanly, not as your only guarantee. Keep a real unique constraint on the business data too, such as an `order_number` or the payment provider's transaction id. That's the last line of defence for the rare gap the key table misses, like a key that legitimately expired between a client's first attempt and its retry.

## A real way this goes wrong

Keys are stored in memory on each pod, so a retry lands on a different pod and the customer is charged twice. Keys expire after 10 seconds, but the client retries after 30. The key is built from the user id alone, so two unrelated payments collide.

The mistake is a key store that isn't shared, and a key that isn't unique to one intent. Use a shared store with a sensible TTL, keys generated by the client for each action, and the same request hash check.

## When it's the wrong tool

`GET` requests don't need idempotency keys; they're already safe to repeat. Keys won't fix a downstream system that isn't atomic. And never build the key from the user alone. Use them on payment and create endpoints that clients retry.
