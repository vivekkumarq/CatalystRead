---
title: "Store-and-Forward: The Simple Idea Behind WhatsApp's Delivery Guarantees"
slug: "whatsapp-store-and-forward-message-delivery-acks"
description: "How WhatsApp's store-and-forward architecture and layered acknowledgment model deliver messages reliably even when recipients are offline."
publishedAt: "2025-06-20"
updatedAt: "2026-09-16"
category: "WhatsApp"
tags:
  - Engineering at Scale
  - WhatsApp
  - Messaging
  - Distributed Systems
---

**Mobile networks drop connections constantly.** A phone:

- goes into a **tunnel**, a **subway**, or a **dead zone**,
- or simply gets **locked**, and its radio **sleeps** to save battery.

A messaging platform serving **billions** of people has to treat "**the recipient is unreachable right now**" as the **normal case**, not an edge case.

WhatsApp built its reliability around an old idea from early networking: **store-and-forward**.

- A message that **can't be delivered immediately** is **held safely** on the server.
- It's **pushed out the moment** the recipient reconnects.
- It's **not dropped**, and the sender **doesn't have to retry**.

## Hold it until it can be delivered

**Persist first.** When a message reaches WhatsApp's servers, it's **persisted before anything else happens**.

- If the recipient's device has an **open connection**, the message is **pushed immediately**.
- If not, it **waits in a queue** tied to that user, until their device **reconnects** and the server can push it.

**Sender and recipient are decoupled.** That **decouples** the sender's experience (the message goes through, and is acknowledged **quickly**) from the recipient's **connectivity** entirely.

That matters enormously at global scale, where a meaningful fraction of users are **offline at any moment**, because of:

- **spotty networks**,
- **low-end devices**,
- **aggressive battery management**.

**Why Erlang fitted.** WhatsApp's architecture historically ran on **Erlang** and the **BEAM** VM.

Each user's **mailbox-like queue** mapped naturally onto a **lightweight, isolated process**: cheap enough that WhatsApp could hold **millions** of pending queues at once, without the resource contention that makes the same design expensive on a **thread-per-connection** model.

## Three checkmarks, three distinct guarantees

The ticks in WhatsApp's UI (**one grey tick**, **two grey ticks**, **two blue ticks**) correspond to a **real three-stage delivery pipeline**, not just a UI flourish:

- **One tick:** the message **reached WhatsApp's server**, and was **persisted**.
- **Two ticks:** it was **delivered to the recipient's device**.
- **Blue ticks:** the recipient's client confirmed it was **actually read**.

Each transition is a **separate acknowledgement**, sent back through the system.

**Group chats multiply the work.** Each one has to be tracked **per message, per recipient**. That multiplies quickly in **group chats**, where one message may need delivery and read receipts tracked **independently for every participant**.

```text
Sender -> Server:      message stored, single check
Server -> Recipient:   message pushed, double check
Recipient -> Server:   read receipt, blue check
Server -> Sender:      blue check rendered
```

**Why the layers help.** This layered model gives WhatsApp a **clean way to reason** about exactly where a message is in its lifecycle, at any moment.

And it gives users an **honest signal** about what actually happened, instead of a vague "**sent**" that hides whether the message **ever reached anyone**.

## Designing for at-least-once, not exactly-once

Store-and-forward over unreliable mobile networks naturally gives **at-least-once** delivery.

A **retry after a lost acknowledgement** can push **the same message twice**.

**De-duplicate at the edge.** WhatsApp's clients **de-duplicate by message ID**. That moves the harder half of exactly-once delivery to **the edge**, where duplicate detection is **cheap**, instead of the **network layer**, where it's **expensive and fragile**.

## How store-and-forward messaging goes wrong

WhatsApp's store-and-forward, plus **delivery and read acknowledgements**, is a **protocol**, not a database trick.

The server **holds an encrypted blob** until a device is online, then **deletes what it can**.

A mid-size version:

- **offline queues with a cap**,
- **separate** "delivered" and "read" receipts,
- a client that **still works without receipts**, if the other person **turns them off**.

**Mailboxes that never empty.** An **unbounded offline mailbox** for a user who **abandoned the app**, **filling disks**.

Add **TTLs** and **size caps**, with a user-visible "**message too old**".

**Lost acks.** **Ack loss.** The server thinks it **delivered**, but the client **crashed before persisting**, and the message is **gone**.

Use **at-least-once delivery to the client**, plus **de-duplication by ID**.

**Read receipts are a privacy feature.** **Read receipts** have **privacy implications**. They're **not free telemetry**.

**Group ack storms.** **Group acks** can **storm a server** if every participant acknowledges a **viral message** at once. **Batch them.**

**Which device counts?** **Multi-device complicates "delivered"**: delivered **to which device**? **Define it.**

**Reordering on retry.** If you build on a **generic chat API**, still **persist a monotonic ID per chat**, so retries **don't reorder** messages.

**Borrow the mental model.** Borrow the **grey-tick / double-tick mental model** in your protocol, even if your UI looks different.

**Retention that contradicts the product.** **Avoid:** storing **plaintext forever "for search"**, while advertising **disappearing messages**. **Retention must match the story.**

**Monitoring the wrong number.** **Page on mailbox depth**, not just on send rate. The **silent failure** is a **growing pile of undelivered ciphertext**.

## What to take away

- Persist before you attempt delivery, so a crash or disconnect between "received" and "delivered" never means silent data loss.
- Model delivery as a small, explicit state machine (received, delivered, read), not a single boolean, if users benefit from knowing which stage a message reached.
- Prefer at-least-once delivery with client-side de-duplication over trying to build exactly-once guarantees into the transport layer.
- Isolate each recipient's queueing state, so one slow or offline consumer never blocks or degrades delivery to everyone else.
