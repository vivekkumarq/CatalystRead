---
title: "Square: When the Hardware Reader and the Payments API Have to Be One System"
slug: "square-hardware-meet-payments-api"
description: "How Square joined card readers, firmware, and a cloud payments API so a tap at the counter still produced an idempotent, reconcilable charge."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Square"
tags:
  - Engineering at Scale
  - Square
  - Payments
  - Hardware
sources:
  - title: "Square Developer"
    publisher: "Square"
    url: "https://developer.squareup.com"
  - title: "Square Engineering"
    publisher: "Block"
    url: "https://developer.squareup.com/blog"
---

Most payments APIs assume the caller is a **browser** or a **server**.

Square's original trick was a **plastic card reader** plugged into a **phone's headphone jack**. Then came a parade of **hardware**, plus **APIs** that developers call from point-of-sale (POS) apps.

The charge still has to clear a **card network**. In between sit:

- **firmware**,
- **Bluetooth, Lightning or USB** connections,
- a merchant's **terrible Wi-Fi**,
- a cloud that **must not double-charge** because the reader timed out.

Hardware and API teams that **don't share a transaction identity** will learn about that coupling **from chargebacks**.

## The reader is an untrusted, intermittent computer

A Square reader captures the **card number** inside a **PCI-shaped boundary**, **encrypts** it, and hands a payload to the POS app.

**The POS app should never see raw card numbers.**

That payload **isn't a completed payment**. It's an **intent**, which the cloud and the acquiring stack must **authorize**.

**Offline mode is also a risk.** **Offline mode** (store-and-forward when the café has no internet) is a **product feature**, and also a **risk feature**.

You've taken on **deferred authorization**. Declines that happen **later** are a **merchant-education** problem, and a **ledger** problem.

**Firmware fragments the fleet.** **Firmware versions fragment the fleet.** A protocol change between reader and app must be **backward compatible**, or you **brick a farmers' market on Saturday**.

Square's developer docs for its **Reader** and **Terminal** APIs exist because **third-party POS software** is now part of that handshake. **The hardware is a platform.**

## APIs that look like REST still start at the counter

Square's **Payments API**, **Orders API** and **idempotency keys** are how a **tap** becomes a **server-side object** a merchant can refund.

Things go wrong at the counter:

- The POS may **retry**.
- The reader may fire **two callbacks**.
- The app may **crash** after the card is approved by the network, but **before** the local UI updates.

**The cloud object is the source of truth.** The **device UI is a cache**. So are **receipt printers** and **kitchen displays**.

**Inventory and catalogue sync** sit next to payments, because a coffee shop thinks in **items**, not payment intents.

That's a **distributed-systems problem wearing a menu**: eventual consistency between devices on the **same account**, with **conflict rules** for when two registers sell **the last muffin**.

## How the hardware/API seam goes wrong

**A new key on timeout.** A client treats a **reader timeout as a failure**, and starts a **new payment** **without** the same idempotency key. The cardholder sees **two holds**.

The fix: **one client-generated idempotency key** for the **whole tap-to-completion lifecycle**, **stored on the device before** the reader is invoked, surviving an **app restart**.

**Offline queues that dump all at once.** **Offline queues** that never drain, then dump **a whole day's charges** into the network at once, and trip **velocity fraud rules** (including Square's own). **Pace the replay.**

**Clock skew.** **Clock skew** on the device makes "authorized offline at 2 a.m." **look fraudulent**. Use **server time** as soon as you reconnect.

**Debug interfaces in production.** Firmware that allows a **debug interface** on production readers is a **PCI incident**. **Signed firmware**, and a **rollback plan**, matter as much as API versioning.

**Testing in ideal conditions.** If you build **hardware plus an API**, run a **lab** that includes:

- **packet loss** to the cloud,
- **Bluetooth flakiness**,
- the app being **killed mid-tap**.

**Contract tests** between firmware and API schemas belong in **CI**.

**Two payment IDs.** Don't let the POS invent a **second payment identifier** that support **can't search**. The dashboard should find the charge by **the same ID the receipt shows**.

## What to take away

- Create the idempotency key before talking to the reader, and persist it across process death.
- Treat the device UI as a cache of cloud payment state, especially after offline mode.
- Version firmware like an API, with signed updates and a rollback that's safe on a busy Saturday.
- Replay queued authorizations with pacing and server-side clocks, so risk systems see reality.
