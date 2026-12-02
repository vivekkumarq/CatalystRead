---
title: "Building Airbnb's Global Payments Platform"
slug: "airbnb-global-payments-platform-currencies-payouts"
description: "How Airbnb built a payments platform that handles dozens of currencies, split payments between guests, and reliable payouts to hosts around the world."
publishedAt: "2026-01-22"
updatedAt: "2026-09-16"
category: "Airbnb"
tags:
  - Engineering at Scale
  - Airbnb
  - Payments
  - Infrastructure
sources:
  - title: "Airbnb Engineering & Data Science"
    publisher: "Airbnb"
    url: "https://medium.com/airbnb-engineering"
---

Airbnb's payments problem is shaped differently from a normal online checkout.

Every transaction has at least **two sides** that must be settled correctly: a guest who pays, and a host who gets paid.

- The host is often paid in a different currency.
- One trip's cost is sometimes split across several guests.
- There's always a **delay**: hosts are generally paid only after the guest actually checks in, not when the booking is made.

Multiply that by hundreds of countries, dozens of currencies and a long tail of local payment methods guests expect to use. Payments stops being an integration task, and becomes a core piece of distributed infrastructure.

## Two-sided settlement, not a single charge

A typical online payment is one event: charge the card, done.

An Airbnb booking is a transaction with several separate obligations:

- what the guest owes,
- what the host is entitled to receive,
- Airbnb's own service fee.

These don't settle at the same time, or necessarily in the same currency.

**Split payments** make it harder still. When a group shares the cost of a trip, one booking can involve several payment methods. Each can succeed, fail or need a retry on its own, without leaving the booking in an inconsistent state.

Getting this right means treating money movement as a set of **durable, auditable records**, not a side effect of an API call. Any doubt about who owes what, in which currency, is a real financial and trust problem, not just a display bug.

## Currency and localization at the core, not bolted on

For a truly global marketplace, currency conversion can't be a formatting detail in the UI:

- A guest sees prices in their local currency, and pays with a method common in their country.
- The host's payout is calculated and delivered in *their* local currency, by their preferred method: a bank transfer, a regional e-wallet, or other routes that vary widely by country.

This needed deep integration with **several payment providers across regions**, not one global processor. No single provider covers everywhere Airbnb operates with acceptable reliability and cost.

## Idempotency and reconciliation as first-class concerns

Payment operations get retried after timeouts or partial failures. So the platform must guarantee that retrying a payout or a charge **never processes it twice**. This is called **idempotency**, and it gets harder to preserve as the system splits into more services, each of which might retry its calls to the others.

On top of that, **reconciliation**, continuously checking that Airbnb's internal ledger agrees with what payment providers and banks report, has to run all the time, not as a one-off check. At global scale, discrepancies are a matter of when, not if. Catching them quickly is what keeps hosts' trust.

## What broke as they scaled

Payments fail in ways ordinary create-read-update apps don't:

- A card authorization can succeed at the processor, then time out on the way back.
- A bank can accept a payout file, and later return it.
- A guest can pay in Brazilian reais while the host expects Korean won, and the exchange rate quoted at checkout isn't the rate when the money is actually captured.

In Airbnb's two-sided, delayed model, those events are **days apart**. So "just retry the request" without a ledger key is how you pay a host twice.

At global scale, the long tail dominates. Each local payment route (wallets, boleto, regional transfers) is its own state machine, its own reconciliation report and its own identity checks, not a config flag. Shared stays multiply the state: a partial capture can't leave a booking in limbo.

**Ledgers and idempotency keys** are the structures that survive that explosion.

## The same idea for a smaller team

- Model money as **append-only entries**, each with a unique idempotency key per intent (charge, capture, refund, payout).
- Store amounts in the currency of the payment method, plus the booked exchange rate if you quoted one.
- Reconcile daily against one payment processor before adding a second.
- Delay host payouts until the event you really mean (check-in, not checkout), even if that's just a cron job and a status flag.
- Add a second payment provider only when a region's authorization rate or payout reliability is a *measured* problem.

## What to take away

- Model a transaction as several parties' obligations from the start, even with one payer today. Retrofitting split payments or multi-party settlement onto a single-charge model is far more painful than designing for it early.
- Treat idempotency as a hard requirement of a payments system, not an optimization. Any retry anywhere in the call path can otherwise silently double-charge or double-pay.
- Choose payment methods and payout currencies deliberately for each region, instead of trusting one processor's "global" coverage. Acceptance rates and reliability vary a lot by country.
- Run reconciliation as a continuous system, not a manual audit. Finding a mismatch between your ledger and a provider's records days late is far more expensive than finding it within hours.
