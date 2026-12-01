---
title: "Calvin: Fast Distributed Transactions by Sequenced Determinism"
slug: "calvin-fast-distributed-transactions"
description: "Thomson, Diamond, Weng, Ren, Shao, and Abadi, SIGMOD 2012: agree on input order, then execute lock-free replicas in lockstep."
publishedAt: "2026-08-28"
category: "System Design"
tags:
  - System Design
  - Distributed Transactions
  - Databases
  - Consensus
sources:
  - title: "Calvin: Fast Distributed Transactions for Partitioned Database Systems"
    author: "Alexander Thomson, Thaddeus Diamond, Shu-Chun Weng, Kun Ren, Philip Shao, Daniel J. Abadi"
    publisher: "SIGMOD 2012"
    url: "https://cs.yale.edu/homes/thomson/publications/calvin-sigmod12.pdf"
  - title: "The Case for Determinism in Database Systems"
    author: "Alexander Thomson and Daniel J. Abadi"
    publisher: "VLDB 2010"
    url: "https://cs.yale.edu/homes/thomson/publications/determinism-vldb10.pdf"
---

The usual way to run a transaction across machines is two-phase commit: everyone votes, then the coordinator decides. Calvin (Thomson and others, SIGMOD 2012) attacks a different bottleneck.

Its idea: once you've agreed on a **single global order** for incoming transactions, every replica can run that same list in the same order and reach the same result, without another round of agreement for the actual data. The agreement moves to the front door (the **sequencer**) instead of happening around every lock.

## Order first, run second

Clients send the transaction's logic, often a stored procedure name plus arguments, to a sequencer. The sequencer, itself replicated, groups requests into small batches (epochs) and puts them in order.

Each replica then receives the batch, works out which rows each transaction will read and write (declared up front, or carefully discovered), takes locks in a fixed order, runs the transactions, and releases the locks. Because every replica sees the same batch in the same order, they don't need to vote again on commit or abort; the same deterministic code produces the same outcome everywhere.

```text
client → sequencer (Paxos/Raft on batches)
       → replicas execute batch i identically
       → replicas do not 2PC the business writes
```

The catch is that everything must be **deterministic**, meaning the same input always gives the same result. Anything that varies breaks it: `NOW()`, random numbers, reading rows you didn't lock, or timing that changes which rows get written. Calvin wants transactions shaped like stored procedures that declare which partitions they touch. Chatty "read a row, think, write another row" transactions fit badly, unless you first do a scouting read and then re-plan.

## Why it beats classic 2PC, and when it doesn't

In classic 2PC, locks stay held while messages travel to a coordinator and back. A slow round trip means locks held longer, and throughput collapses when many transactions want the same rows. Calvin holds locks only while running locally, after the batch is already known. Transactions that want the same rows still have to take turns, but you're no longer paying a network round trip per commit.

If the sequencer is far from your clients, though, you pay that round trip **before** anything runs. Distance still matters. Calvin shines when replicas are in one data centre or a well-connected region and the work looks like stored procedures. It's a poor fit for ORMs that decide which rows to touch only after seeing query results.

Some products are mentioned in the same breath. Fauna has marketed Calvin-style execution. FoundationDB also orders transactions through a sequencer, but it isn't Calvin. Spanner uses TrueTime plus 2PC. The paper's lasting value is that it separates **agreeing on the inputs** from **agreeing on the effects**. Many debates about distributed transactions blur the two.

## Questions for a design review

- Can you name each transaction's write set before it runs?
- Is the transaction code deterministic?
- How does the batch size compare with your latency target?
- What happens when one replica is slow? Does everything wait on that batch?
- How will you change the schema without breaking determinism?

If the answer to the first question is "the ORM will figure it out", you're not building Calvin. You might still want an ordered log of commands (event sourcing, or compacted Kafka topics) without pretending you get Calvin's guarantee that all replicas end up identical.

The paper compares Calvin with 2PC when many transactions fight over the same rows. Read that, then look at your own lock traces. If time is mostly spent waiting on the coordinator, ordering plus determinism is a real improvement. If it's mostly a few hot rows, no scheduler will save you from a single-row hotspot.
