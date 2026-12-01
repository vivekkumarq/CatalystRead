---
title: "Time, Clocks, and the Ordering of Events in a Distributed System"
slug: "time-clocks-ordering-events-lamport"
description: "Lamport's 1978 CACM paper: happens-before, logical clocks, and why wall time is the wrong primitive for causality."
publishedAt: "2026-08-31"
category: "System Design"
tags:
  - System Design
  - Distributed Systems
  - Clocks
  - Causality
sources:
  - title: "Time, Clocks, and the Ordering of Events in a Distributed System"
    author: "Leslie Lamport"
    publisher: "Communications of the ACM, 1978"
    url: "https://lamport.azurewebsites.net/pubs/time-clocks.pdf"
  - title: "Virtual Time and Global States of Distributed Systems"
    author: "Friedemann Mattern"
    publisher: "Parallel and Distributed Algorithms, 1989"
    url: "https://www.cs.cmu.edu/~aplatzer/course/pls18/papers/mattern89virtual.pdf"
---

Leslie Lamport's 1978 paper is the reason distributed systems courses start with ordering events instead of syncing clocks. Different machines don't share one "now"; their clocks drift. The only ordering you can really defend without perfectly synced clocks is **happens-before**. Event `a` happens before event `b` if:

- they're on the same process and `a` came first; or
- `a` is sending a message and `b` is receiving that same message; or
- you can chain those two rules together.

If neither happens before the other, they're **concurrent**. Concurrent doesn't mean "at the same instant". It means the system has no way to tell which came first from cause and effect alone. "Last write wins" using wall-clock time is a policy you choose on top of that, not something the system actually knows.

## Logical clocks

Lamport's fix is simple. Each process keeps a counter and adds one before every event. When it sends a message, it includes its counter. When it receives one, it sets its counter to `max(mine, received) + 1`.

This guarantees that if `a` happened before `b`, then `a`'s number is smaller than `b`'s. It doesn't work the other way: a smaller number doesn't prove `a` caused `b`. That's why you can't use a Lamport clock alone to say "this write depends on that write".

```text
P1:  1:local  2:send(x)           5:recv → clock=max(5,4)+1
P2:           3:recv(x)  4:send(y)
```

You can turn this into one total order by breaking ties with the process id. That's useful for keeping replicas in step, but it isn't real time. A user in Delhi could see a "later" number than a user in Tokyo whose action actually caused theirs, if you show Lamport numbers as if they were clock times.

## Why wall clocks keep coming back

People want to ask "what happened at 14:02 UTC?" Logical clocks can't answer that. TrueTime, Hybrid Logical Clocks and vector clocks each fix a different gap.

**Vector clocks** (Mattern, Fidge) restore the missing direction. Comparing two vectors tells you whether one event caused the other or whether they were concurrent. The cost is a vector with one entry per process, which is why you see them in CRDTs and versioned key-value stores rather than in systems with 10,000 nodes.

Google Spanner's **TrueTime** takes the opposite approach. It measures exactly how uncertain real time is, then waits out that uncertainty. Lamport's paper is still the starting point: if you haven't thought about happens-before, your "ordering" is really just hoping NTP is accurate.

## What it means in practice

Event sourcing, changelog topics and audit logs all need an order. If that order is "whichever broker stored it first", you have an order within each partition, not a true history of cause and effect across services. If two microservices update the same thing without passing some token of what they've seen (a version number, a vector or a fencing token), their updates will clash however nicely you format the timestamps.

You feel this most when debugging. Log lines with timestamps from three different hosts don't form a reliable timeline. Link them with trace ids and parent spans instead; that's happens-before carried through RPC calls. Without those, you're guessing at cause and effect, which is how postmortems end up blaming the wrong thing.

Look at how your code resolves conflicts. If it compares `updated_at`, you've chosen wall-clock order, which will sometimes get the order backwards without telling you. Sometimes the business can live with that. Just know that's the trade you've made.
