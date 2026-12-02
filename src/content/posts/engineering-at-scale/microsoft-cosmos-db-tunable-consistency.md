---
title: "Five Consistency Levels, One Global Database: Cosmos DB's Tunable Tradeoff"
slug: "microsoft-cosmos-db-tunable-consistency"
description: "How Azure Cosmos DB made consistency a per-request choice instead of a cluster-wide religion, and what that means for globally distributed apps."
publishedAt: "2026-09-20"
updatedAt: "2026-09-20"
category: "Microsoft"
tags:
  - Engineering at Scale
  - Microsoft
  - Databases
  - Distributed Systems
sources:
  - title: "Consistency, Availability, and Convergence"
    author: "Mahajan, Alvisi, and Dahlin"
    publisher: "University of Texas at Austin technical report"
    url: "https://www.cs.utexas.edu/~lorenzo/papers/cac-tr11.pdf"
  - title: "Azure Cosmos DB consistency levels"
    publisher: "Microsoft Learn"
    url: "https://learn.microsoft.com/en-us/azure/cosmos-db/consistency-levels"
  - title: "Schema-Agnostic Indexing with Azure DocumentDB"
    author: "Shukla et al."
    publisher: "VLDB 2015"
    url: "https://www.vldb.org/pvldb/vol8/p1668-shukla.pdf"
---

Most globally distributed databases pick one point on the CAP map, and live with it. You get either:

- a **strongly consistent** cluster, which pays in **latency** whenever a write has to wait on distant replicas, or
- an **eventually consistent** store, which is fast, until a user refreshes and sees **last week**.

**Azure Cosmos DB** (the successor to DocumentDB) treated that binary choice as a **product failure**.

It offers **five well-defined consistency models**. An application chooses a **default** for its account, and can **override it per request**.

The engineering claim isn't that consistency is free. It's that **the same replication pipeline** can serve **different correctness needs**, without spinning up a second database.

## Why one global default is the wrong product

Different data needs different guarantees:

- **A mobile session** that writes a user's own profile, then immediately reads it back, needs a **strong** guarantee, in that user's region.
- **A product catalogue**, updated hourly and read worldwide, **doesn't**.

**Only eventual consistency?** Teams paper over the first case with caches, version fields, and "please wait two seconds" UI.

**Only linearizability?** Teams pay for **trans-continental round trips** on the second case.

**The five levels**, from strongest to weakest:

1. **Strong**: coordinates across regions.
2. **Bounded staleness**: puts a **numeric cap** on how far replicas may drift, in time or versions.
3. **Session**: a client that wrote a document **will see its own writes**, even while other clients lag. This is the **workhorse** for interactive apps.
4. **Consistent prefix**: readers **never** see writes **out of order**.
5. **Eventual**: no ordering or freshness promise.

Each has **documented** latency and availability properties, not folklore.

Publishing those contracts in the service description (not burying them in a paper) is what made the knob **usable by application teams**, not just storage engineers.

## How one replica pipeline serves five answers

Under the hood, Cosmos DB keeps a **partitioned log of operations** (multi-master, or with a single write region), and **replicates** it.

Consistency is implemented by:

- **how much of that log** a read may observe,
- **how many replicas** must acknowledge a write.

In practice:

- **A strong read** waits until a quorum can prove **no newer committed write** exists in the configured replica set.
- **An eventual read** may return **any prefix** of the log.
- **Session tokens** travel with the client, so a follow-up read can wait until the replica has applied **at least that token**.
- **Bounded staleness** tracks lag against a configured window, and **stalls or redirects** when the window would be violated.

**That only works if** the system can **measure lag**, and clients can **carry session state**.

**Lose the session token**, and "session consistency" silently degrades to something closer to prefix, or eventual:

- a new browser tab,
- a load balancer that hashes poorly,
- a retry that forgot its headers.

**Failover exposes untested assumptions.** Operators who treat the five names as marketing copy, and never test failover, discover this during a **region outage**.

When write regions move, tokens issued against the old primary no longer mean what the app assumed.

**Indexing depends on consistency too.** The VLDB work on **schema-agnostic indexing** sits beside this story. Automatic indexing of JSON documents is only useful if the query engine reads a replica that's **consistent enough for the query's meaning**.

A **uniqueness check** against an **eventual** replica is a race condition with a name.

So Cosmos DB ties **indexing**, **conflict resolution** (last-writer-wins, or stored procedures) and **consistency** into **one product surface**, instead of leaving each as a separate experiment.

## What to take away

- Publish a small, named menu of consistency options, with their latency and failure semantics. Default the common path (often session), instead of making every caller invent a protocol.
- Carry a session or fencing token on the client for "read your writes". Treat a missing token as a first-class bug, not an edge case.
- Bound staleness with numbers (time or versions) that alerting can watch. Unbounded "eventual" isn't a service level.
- Don't run uniqueness checks, inventory decrements or payment captures against a replica that's allowed to lag. Use strong consistency, or a single write region, for those keys.
- Test region failover with the same client code production uses, including header propagation. Otherwise the consistency you bought won't be the consistency you get.
