---
title: "Chubby: The Lock Service That Quietly Holds Google Together"
slug: "google-chubby-distributed-lock-service"
description: "How Google's Chubby lock service solved distributed coordination and became the foundation GFS, Bigtable, and countless internal systems depend on."
publishedAt: "2025-07-03"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - Distributed Systems
  - Coordination
sources:
  - title: "The Chubby lock service for loosely-coupled distributed systems"
    author: "Mike Burrows"
    publisher: "OSDI 2006"
    url: "https://research.google"
---

Almost every distributed system eventually hits the same small, deceptively hard problem.

How do a group of independent processes **agree on who's in charge** of something, or reliably **find each other**:

- without a human in the loop,
- without splitting into two groups that both think they're right?

Building correct **consensus** from scratch, as Paxos requires, is hard enough that most engineers shouldn't attempt it project by project.

Google's answer was to **build it once, correctly, and expose it as a service**. That service was **Chubby**, described by Mike Burrows in the 2006 OSDI paper *The Chubby lock service for loosely-coupled distributed systems*.

It quietly became the coordination backbone underneath GFS, Bigtable, and a long list of other internal systems.

## A file system, not a lock API

Chubby's cleverest decision was presenting itself as something developers already understood: a **small, simple, hierarchical file system**, with locks tied to files and directories.

- Clients **open a "file"**, as they would anywhere else.
- That file **doubles as a lock**: acquire it, hold it, release it.

That mattered. Most engineers at Google already had file-system intuitions, so adopting Chubby didn't require a new mental model. And that meant teams actually used it correctly, instead of rolling their own ad hoc coordination.

Underneath the familiar interface, Chubby ran **Paxos-based consensus** across a small set of replicas, typically **five**.

- They elected a **master**, which handled client requests.
- The other replicas stood by to take over if it failed.

That gave Chubby **strong consistency** and **high availability**, without every team at Google needing to understand or implement consensus.

## Leader election, and Chubby as a directory

Beyond plain mutual exclusion, Chubby became Google's default mechanism for **leader election**:

1. All the replicas of some service try to acquire one specific Chubby lock.
2. Exactly one succeeds.
3. That one becomes the leader.

That pattern was reused across dozens of internal systems, instead of being reinvented each time.

- **GFS** used Chubby to elect its master, and to store a little critical metadata reliably.
- **Bigtable** used it for master election, discovering servers, and making sure **at most one active master** existed at any time. That prevents the split-brain scenarios that silently corrupt distributed systems.

Chubby also worked as a small, highly available store for **configuration** that had to be consistently visible across a cluster.

It wasn't a general-purpose database. But it was reliable and simple enough that "just put it in Chubby" became a standard answer for **small pieces of critical shared state**.

Its design directly shaped later open-source coordination services. **Apache ZooKeeper**, and later **etcd** (which underlies Kubernetes), cover essentially the same problem space Chubby staked out first.

## What broke as they scaled

**Ad hoc locks don't give you election.** Ad hoc locks in files and databases don't give you distributed election.

Chubby (Burrows, OSDI 2006) is a **coarse-grained** lock service with a filesystem-like API, backed by Paxos. It lets GFS masters, Bigtable and others elect a primary, and store a little metadata.

**It isn't a database.** What breaks a Chubby-like service is using it as a **high-traffic database**. It's for locks and small files, not for your request path.

**Sessions can expire in herds.** The mechanics are client caching of Chubby nodes, keepalives, and session expiry. A network blip that expires thousands of sessions at once triggers a herd of re-elections.

**Its availability is load-bearing.** Google's paper says so explicitly: a Chubby outage looks like a **company-wide coordination outage**.

**The open-source cousins share the niche, and the trap.** ZooKeeper is the open-source cousin (a different API, the same niche). etcd and Consul filled that niche in the Kubernetes era.

Putting high-rate writes on ZooKeeper is the classic scaling mistake.

## The same idea for a smaller team

- Use ZooKeeper or etcd for leader election, plus a small amount of config.
- Use **ephemeral nodes** for liveness.
- Don't store your application's catalogue there.
- Make lease timeouts longer than your GC pauses and short network partitions.

If you only have one primary Postgres, you may not need Chubby-style coordination at all.

## What to take away

- Build (or adopt) coordination primitives once, correctly, instead of letting every team hand-roll leader election or distributed locks. Those bugs are subtle, and expensive to debug in production.
- Expose complex distributed guarantees through a familiar interface (Chubby chose a file system), so engineers use them correctly without understanding the consensus algorithm underneath.
- Use a coordination service for leader election explicitly ("acquire this lock; whoever succeeds is the leader"), instead of building bespoke election logic for each service.
- Keep the coordination layer small, and focused on locks, election and small configuration values. Don't let it become a general-purpose database, which changes its availability and consistency trade-offs.
- If you're not at Google's scale, ZooKeeper, etcd, or a managed equivalent give you Chubby's core guarantees without building consensus in-house.
