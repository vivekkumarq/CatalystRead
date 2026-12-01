---
title: "Event Sourcing Fundamentals: Storing Facts Instead of State"
slug: "event-sourcing-fundamentals"
description: "Why storing immutable facts instead of current state changes how you build, replay, and evolve systems, and when it isn't worth the cost."
publishedAt: "2025-04-09"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Event-Driven Architecture
  - Software Architecture
  - Databases
---

Most systems store only the current state of things and overwrite it on every change. Run `UPDATE orders SET status = 'shipped'` and whatever the row said a moment ago is gone. **Event sourcing** turns this around. The thing you actually store is a list of facts that only ever grows, and the current state is something you work out from those facts, and can rebuild any time.

Think of a bank passbook. It doesn't store "your balance is ₹12,400". It lists every deposit and withdrawal, and the balance is just the sum.

## Store events, not state

An **event** is something that happened. It's named in the past tense and never changed once written: `OrderPlaced`, `PaymentCaptured`, `OrderShipped`. The event store never updates or deletes a row. It only adds new ones.

```sql
CREATE TABLE events (
    stream_id UUID NOT NULL,
    sequence_no INT NOT NULL,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (stream_id, sequence_no)
);
```

`stream_id` groups the events for one thing, like one order or one account. `sequence_no` keeps them in order and also catches clashes: if you try to insert a sequence number that already exists, someone else wrote first, so you reload and try again.

## Getting the current state back

The current state is simply all the events for a stream, applied in order:

```python
def rebuild_order(events: list[Event]) -> Order:
    order = Order.empty()
    for event in events:
        order = order.apply(event)
    return order
```

That's fine for a few events, but not for an account with 50,000 of them. Two standard fixes:

- **Snapshots.** Every so often, save the worked-out state, so rebuilding starts from the latest snapshot instead of from event one.
- **Projections.** Separate read tables kept up to date by listening to the events. Each one is shaped for one kind of query, instead of forcing one schema to serve every screen.

Put together, that's usually what people mean by "event sourcing plus **CQRS**": the events are what you write to, and the projections are what you read from.

## Changing event formats over time

The events never change, but the code reading them does. An event saved two years ago still has to make sense today. Two approaches work:

- **Upcasting.** When reading an old version of an event, convert it to the current shape on the fly, so the rest of the code sees only one format.
- **Tolerant readers.** Consumers read only the fields they need and ignore or default anything they don't recognise, so adding fields never breaks old readers.

What doesn't work is rewriting history. Never editing old events is the whole point, so you handle changes by leaving old rows alone, not by "fixing" them.

## When it's worth the effort

Event sourcing pays off when you need a real audit trail, when "what happened, and in what order" matters to the business (ledgers, inventory, heavily regulated domains), or when several differently shaped read views must stay in step with one write path.

It's a poor fit for simple create-read-update-delete apps where nobody ever asks "how did we get here?". You'd pay for event versioning, projections that lag a little behind, and reads that are briefly out of date, all for a history nobody looks at. Look at the requirements, not the technology: if the business already wants an audit log or a "replay this account" support tool, event sourcing answers a question you'd have to answer anyway.

## A worked example

A bank account records `AccountOpened`, `MoneyDeposited` and `MoneyWithdrawn` events, only ever adding new ones. The balance is calculated by applying them in order, with a snapshot saved every N events. A subscriber keeps an `account_balance` table up to date for fast reads. The audit trail is simply the event log. When an event's shape changes, you add a new version (`Deposited.v2`) and upcast the old ones.

A good test replays a fixed list of events and checks the final balance.

## Common mistakes

- Events that get edited. Then it's not a log any more.
- Huge blobs stored inside events.
- Rebuilding every projection from production data each time the app starts.
- No snapshots, so a request has to apply 10 million events, or a replay takes an hour.
- "Event sourcing" a CRUD app with a single `EntityUpdated` event.
- No plan for GDPR deletion requests.
- Writing the current state and the events separately, so they can disagree.
- Treating a projection as the source of truth, so it slowly drifts.
- Consumers assuming events from different accounts arrive in a global order.

## When it's the wrong tool

If you don't need an audit of facts, a normal current-state table is enough. For something like article text, simple version history is better. Product analytics event streams aren't the same thing as an event-sourced ledger. If the domain has no rules worth replaying, skip it. And mixing event sourcing with direct SQL updates to the same data guarantees the two will disagree. Event sourcing isn't a message bus; use it when the log of facts is the product.
