---
title: "The Saga Pattern for Distributed Transactions"
slug: "saga-pattern-for-distributed-transactions"
description: "Choreography versus orchestration, compensating actions, and the eventual consistency you actually get from the saga pattern."
publishedAt: "2025-05-15"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Distributed Systems
  - Microservices
  - Reliability
---

Inside one database, "charge the card, reserve the stock, book the courier" can be one transaction: if any step fails, everything rolls back. Split those steps across three services with three databases and that safety net is gone. You can't run one transaction across all of them without gluing them back into one system.

The **saga** pattern is the usual answer. Break the big job into a series of small local transactions, one per service, and give each step a way to undo itself if a later step fails.

```flow
{
 "title": "An order saga with an undo",
 "nodes": {
  "o": "🛒 Order@0,50",
  "inv": "📦 Inventory@45,8",
  "pay": "💳 Payment@45,92",
  "ship": "🚚 Shipping@95,50"
 },
 "steps": [
  {
   "t": "Reserve stock",
   "s": "The order service asks Inventory to reserve the item. It commits locally.",
   "go": [
    [
     "o>inv: reserve"
    ],
    [
     "inv>o: reserved"
    ]
   ]
  },
  {
   "t": "Charge",
   "s": "Then Payment charges the card. Also a local commit.",
   "go": [
    [
     "o>pay: charge"
    ],
    [
     "pay>o: charged"
    ]
   ]
  },
  {
   "t": "Shipping fails",
   "tag": "problem",
   "s": "No courier serves the pin code. There's no global rollback across three databases.",
   "go": [
    [
     "o>ship: book"
    ],
    [
     "ship>o!: not serviceable"
    ]
   ]
  },
  {
   "t": "Compensate backwards",
   "tag": "fix",
   "s": "Run the undo steps in reverse: refund the payment, release the stock.",
   "go": [
    [
     "o>pay: refund"
    ],
    [
     "o>inv: release"
    ]
   ]
  },
  {
   "t": "Ends consistent",
   "tag": "result",
   "s": "The order is marked cancelled and nothing is left half-done. Make each step and each undo safe to repeat.",
   "k": "A saga swaps one big transaction for small ones plus undo steps."
  }
 ]
}
```

## Two ways to run a saga

**Choreography**: no one is in charge. Each service listens for the previous step's event, does its part, and announces its own event.

```text
OrderService: OrderCreated
   -> PaymentService listens, charges card, emits PaymentCaptured
      -> InventoryService listens, reserves stock, emits StockReserved
         -> ShippingService listens, schedules shipment
```

The services stay loosely connected, but the overall flow is hard to see. No single place shows "this is what checkout does", and adding a step means changing the events of the services around it.

**Orchestration**: one coordinator calls each step in order and decides what to do when something fails.

```python
class CheckoutSaga:
    def run(self, order):
        try:
            payment.charge(order)
            inventory.reserve(order)
            shipping.schedule(order)
        except InventoryError:
            payment.refund(order)
            raise
        except ShippingError:
            inventory.release(order)
            payment.refund(order)
            raise
```

The flow is written in one place and easy to test. The price is that the coordinator knows about every service, which is a small, deliberate coupling in exchange for being able to see what's going on.

## Undo steps aren't rollbacks

The hard part isn't the ordering. It's that "undo" here isn't a database rollback. Once the payment service has taken the money, undoing it means issuing a refund. That's a new, visible transaction, not an eraser. So undo steps (called **compensations**) need to be designed properly:

- **They can fail too.** A refund can fail because the card expired or the account closed. You need a plan for that, usually a queue for a human to review, not endless retries.
- **They must be safe to repeat.** The step that triggers a refund might itself be retried after a timeout, and you don't want two refunds.
- **Undo in reverse order.** Start with the most recent step and work backwards.

## What consistency you actually get

A saga gives you "correct in the end", not "all at once". For a short while, from milliseconds to minutes, the payment has gone through but the stock isn't reserved yet. Anyone looking at the order then sees a half-finished state.

Two things help. Give the order a clear `PENDING` status until the saga finishes, so other code knows not to trust it yet. And keep sagas short: the longer one runs, the more chances a half-done state leaks into a screen or another system.

## When you don't need a saga

If all the steps live in one service with one database, use a normal transaction. A saga solves a problem you don't have yet, and you'd be writing undo code for failures that `ROLLBACK` already handles for free. Reach for sagas only when the steps belong to services that don't share a database.

## A worked example

An order needs three steps: reserve stock, charge the card, create the shipment. Each step is a local transaction that also sends a message. The undo steps are: release the stock, refund the card, cancel the shipment.

With orchestration, the coordinator keeps a small state machine recording which step it's on, and saves it to the database so a restart doesn't lose track. With choreography, draw the event graph on paper first to make sure it can't loop forever.

The test to write: make the charge fail and check that the stock reservation gets released.

## Common mistakes

- Undo steps that aren't safe to repeat, so a retry refunds twice.
- No timeout on a step, so a stuck saga waits forever.
- Keeping the saga's progress only in memory, so a crash forgets where it was.
- No undo step for something like a payment capture, so the money gets stuck when a later step fails.
- Choreography with hidden loops.
- Assuming an undo can take back things the customer already saw, like a confirmation email.
- Writing to the database and sending the message separately, without an outbox, so one can happen without the other.
- Using a saga when everything is in one database.

## When it's the wrong tool

If one Postgres transaction can do the job, use it. Moving money between accounts in one database is better done with a ledger table than a saga. For a few data stores you control in one region, two-phase commit or a consensus system may be simpler. And if a step truly can't be undone, like a parcel already handed to a courier, you need a different business process, not a saga library. A saga isn't two-phase commit. Use it when you can't have one transaction and every step can be compensated.
