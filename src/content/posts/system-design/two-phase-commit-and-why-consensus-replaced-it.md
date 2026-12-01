---
title: "Two-Phase Commit, Blocking, and Why Consensus Took Over Coordination"
slug: "two-phase-commit-and-why-consensus-replaced-it"
description: "How 2PC actually runs, why a crashed coordinator freezes the world, and how Raft/Paxos-backed transaction coordinators changed the picture."
publishedAt: "2026-07-18"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Distributed Transactions
  - Databases
  - Reliability
sources:
  - title: "Notes on Distributed Databases"
    author: "Bruce G. Lindsay et al."
    publisher: "IBM Research, 1979 (2PC lineage)"
    url: "https://dominoweb.draco.res.ibm.com/reports/RJ2571.pdf"
  - title: "Consensus on Transaction Commit"
    author: "Jim Gray and Leslie Lamport"
    publisher: "ACM TODS, 2006"
    url: "https://www.microsoft.com/en-us/research/publication/consensus-on-transaction-commit/"
---

**Two-phase commit** (2PC) is the classic way to make a change across several databases all-or-nothing. A coordinator asks every database, "can you commit this?", and if all say yes, tells them all to commit.

It's also the algorithm that taught many on-call engineers what "stuck" looks like: a row locked in a Mumbai database because a coordinator in Singapore died after the database said "ready" and before it heard "go".

```flow
{
 "title": "Two-phase commit, and where it blocks",
 "nodes": {
  "co": "🧭 Coordinator@0,50",
  "a": "🗄️ Bank A@60,12",
  "b": "🗄️ Bank B@60,88"
 },
 "steps": [
  {
   "t": "Phase 1: prepare",
   "s": "The coordinator asks both databases: can you commit? Each locks the rows and says yes.",
   "go": [
    [
     "co>a: prepare",
     "co>b: prepare"
    ],
    [
     "a>co: yes",
     "b>co: yes"
    ]
   ],
   "note": {
    "a": "locked",
    "b": "locked"
   }
  },
  {
   "t": "Phase 2: commit",
   "s": "All said yes, so the coordinator tells both to commit.",
   "go": [
    [
     "co>a: commit",
     "co>b: commit"
    ]
   ],
   "note": {
    "a": "+done",
    "b": "+done"
   }
  },
  {
   "t": "Coordinator crashes mid-way",
   "tag": "problem",
   "s": "If it crashes after *prepare* but before *commit*, both databases sit holding locks, unable to decide alone.",
   "down": "co",
   "note": {
    "a": "!stuck, locked",
    "b": "!stuck, locked"
   }
  },
  {
   "t": "Why consensus took over",
   "tag": "result",
   "s": "2PC blocks when one node fails. Systems now run the coordinator's decision through Raft or Paxos so a majority can carry on.",
   "k": "2PC is atomic but blocking; it needs a highly available coordinator."
  }
 ]
}
```

Jim Gray and Leslie Lamport later showed that deciding whether to commit is really a consensus problem. That idea is what connects old-style 2PC to systems like Spanner and CockroachDB, which don't freeze when one machine disappears.

## How it works, and where it gets stuck

1. The coordinator sends `PREPARE` to every participant.
2. Each participant saves enough to recover either way, then votes `YES` or `NO`.
3. If every vote is `YES`, the coordinator records "commit" and sends `COMMIT`. Otherwise it sends `ABORT`.
4. Participants confirm, and the coordinator forgets the transaction.

The trap is between steps 2 and 3. A participant that voted `YES` has made a promise. It can't decide to commit or abort on its own. If the coordinator dies right then, the participant is **blocked**: it has to keep its locks until a new coordinator works out the decision from a surviving log, or a person steps in.

```text
Participant (prepared, locks held)
        |
        |  coordinator crash, no backup of the decision
        v
   blocked until timeout heuristics or operator intervention
```

Some systems add a rule like "give up and abort after N seconds". That can make things worse: one participant receives a late "commit" and commits, while another has already aborted. Now the transaction is half done, and the customer reports something that "can't happen".

## Why three-phase commit didn't fix it

Three-phase commit adds an extra round so participants can work out the decision from each other if the coordinator dies. But it assumes network delays are bounded, and real networks don't promise that; a slow message looks just like a crashed server. So most databases never adopted it. They avoided distributed commits, used sagas instead, or stored the decision somewhere more reliable.

## Store the decision with consensus

The fix is to stop trusting one coordinator's disk. Store the commit-or-abort decision in a Raft or Paxos group. Now any majority of coordinator nodes can finish the job, even if one dies. Participants still prepare, but they're no longer waiting on a single machine. That's the idea in Gray and Lamport's "Consensus on Transaction Commit": the hard part is agreeing on one bit, commit or abort, and saving it safely.

It also explains why "just use one transaction across two microservices" is expensive. Either you pay for a consensus group, locks held during prepare, and a recovery process, or you use a saga and accept idempotency keys and explicit undo steps for anything involving money. Both are valid. HTTP calls plus 2PC with a single coordinator is neither.

When you design a checkout that touches payments and inventory, decide which of those two worlds you're in before you draw any boxes.

## A worked example

With 2PC, the coordinator asks everyone to prepare, the databases lock the rows, and the coordinator commits. Kill the coordinator after prepare and the participants sit there blocked. XA transactions spanning MySQL and a JMS message broker show this in real life.

With Raft, a majority of nodes record the decision. There's no single disk everyone is stuck waiting on; recovery just reads the log.

A chaos test makes the difference obvious: kill the 2PC coordinator, then separately kill one Raft follower, and see which system keeps working.

## Common mistakes

- Running 2PC across a slow wide-area network.
- Timeouts that abort on one side and commit on the other.
- Manual "best guess" decisions that leave participants disagreeing.
- Putting 2PC in the path of a user-facing request that has a latency target.
- A consensus cluster of two servers, which has no real majority.
- Treating a saga as if it were 2PC.
- Running the coordinator on a single VM. When it dies mid-way, locks can be held for hours.

## When it's the wrong tool

2PC is a poor default between microservices, and you shouldn't use it across HTTP calls at all. If one database transaction fits the job, use that. Consensus is also the wrong tool for something like a shopping cart that can merge conflicting edits. If you need writes to keep working in several regions during a network split, neither 2PC nor a single Raft group will make that trade-off disappear.

Use idempotent APIs and sagas for business workflows. Leave consensus to the inside of a database product that implements it well.
