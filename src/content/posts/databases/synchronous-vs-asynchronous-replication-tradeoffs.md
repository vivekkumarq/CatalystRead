---
title: "Synchronous vs Asynchronous Replication: The Real Trade-offs"
slug: "synchronous-vs-asynchronous-replication-tradeoffs"
description: "What synchronous and asynchronous replication actually guarantee during a failover, and why the choice is really about how much data you can lose."
publishedAt: "2024-12-18"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - Replication
  - Distributed Systems
  - PostgreSQL
  - Reliability
---

Replication settings usually get decided once, early, by accepting whatever the default was. Nobody looks again until a failover happens and someone finds out what "replica" really meant.

The sync-versus-async choice isn't mainly about speed. It's about how much **committed** data you're willing to lose if the main database (the **primary**) dies. That's a business question dressed up as a technical one.

```flow
{
 "title": "Sync or async replication",
 "metrics": [
  "Write latency",
  "Data at risk"
 ],
 "nodes": {
  "app": "⚙️ App@0,50",
  "p": "🐘 Primary@45,50",
  "r": "🐘 Replica (other zone)@95,50"
 },
 "steps": [
  {
   "t": "Async: answer first",
   "s": "The primary commits, replies to the app, and ships the change to the replica a moment later.",
   "go": [
    [
     "app>p: write"
    ],
    [
     "p>app: OK"
    ],
    [
     "p>r: later"
    ]
   ],
   "m": {
    "Write latency": "+2 ms",
    "Data at risk": "!last ~1 s"
   }
  },
  {
   "t": "Primary dies",
   "tag": "problem",
   "s": "If the primary is lost right after replying, writes not yet shipped are gone, even though the app was told OK.",
   "down": "p"
  },
  {
   "t": "Sync: wait for the replica",
   "tag": "fix",
   "s": "With sync replication, the primary waits until the replica confirms before replying. Failover loses nothing.",
   "up": "p",
   "go": [
    [
     "app>p: write"
    ],
    [
     "p>r: ship"
    ],
    [
     "r>p: stored"
    ],
    [
     "p>app: OK"
    ]
   ],
   "m": {
    "Write latency": "!+8 ms",
    "Data at risk": "+none"
   }
  },
  {
   "t": "The catch",
   "tag": "result",
   "s": "Every write now waits on a network round trip, and if the replica is down, writes stall. Many teams run one sync replica nearby and others async.",
   "k": "You trade write latency for not losing acknowledged data."
  }
 ]
}
```

## What "committed" means depends on the mode

With **asynchronous** replication, the primary commits, tells the client "done", and then sends the change to replicas whenever it gets to it. If the primary crashes before a replica catches up, that transaction is gone, even though the client was told it succeeded. This is the default for Postgres streaming replication and most managed databases, because it adds no delay to writes.

With **synchronous** replication, the primary waits until at least one replica confirms it has the transaction before telling the client "done". Lose the primary, and anything you were told was committed is guaranteed to exist on another machine.

```sql
-- postgresql.conf on the primary
synchronous_standby_names = 'ANY 1 (replica_a, replica_b)'
synchronous_commit = on
```

`synchronous_commit` also has in-between settings:

- `remote_write` waits until the replica has received the data and handed it to its operating system, but not necessarily written it to disk.
- `local` waits only for the primary's own log flush, so for replication purposes it behaves like async.

These exist because "synchronous" isn't on-or-off. It's a range of exactly how much safety you're paying for in delay.

## The delay adds up

With sync replication, every commit waits for a network round trip to the replica, plus the replica's own disk write. In the same availability zone, that might be a few milliseconds. To a replica in another region for disaster recovery, it can be tens to hundreds of milliseconds, on **every** write.

That's why most teams that use sync replication keep the synchronous replica nearby (same region, different zone) and use async for the far-away disaster-recovery copy. They layer the two rather than picking one for everything.

## The failure nobody plans for

The dangerous case is when the synchronous replica itself becomes unreachable. Depending on configuration, one of two things happens:

- The primary **blocks all writes** until the replica returns, turning one replica outage into a full outage.
- The primary **quietly falls back to async**, removing the safety you thought you had, without any alarm.

Postgres's `ANY n (...)` setting, shown above, softens this. It needs confirmation from any `n` of a named group rather than one specific server, so a single replica failing doesn't freeze the primary.

## Choosing on purpose

Don't ask "sync or async?" in the abstract. Ask: for this particular data, what would it cost to lose the last few seconds of writes if the primary died right now?

For an audit log or a financial ledger, the answer is usually "unacceptable", which justifies paying the delay for at least one nearby synchronous replica. For analytics events or data you could rebuild, async is almost always right: the speed saving applies to every write, and in practice that small loss window rarely matters.

## A real way this goes wrong

A payment API commits on a primary that uses an async replica. During a failover, the replica that gets promoted is missing the last 2 seconds of charges. Support then issues refunds based on reads from that replica, which never saw those commits. Marketing wanted "high availability", but nobody agreed to pay for synchronous commits.

If a failover must never lose committed data, you pay the sync (or quorum) delay. If reads are allowed to lag, keep them separate, and never read something like payment status from a lagging replica.

## When each is the wrong choice

Sync replication is wrong if the replica is on another continent and your target is 20 ms at p99. Async is wrong for the only copy of ledger rows you'll promote in a failover. Don't mix the two without telling the application which it's getting. Decide based on a written **RPO** (recovery point objective: how much data you can afford to lose), not a checkbox.
