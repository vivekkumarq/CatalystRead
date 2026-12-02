---
title: "The Dynamo Paper: How Amazon Learned to Love Eventual Consistency"
slug: "amazon-dynamo-eventual-consistency-and-the-shopping-cart"
description: "How Amazon's shopping cart problem led to the 2007 Dynamo paper and reshaped how the industry thinks about availability versus consistency."
publishedAt: "2025-07-24"
updatedAt: "2026-09-16"
category: "Amazon"
tags:
  - Engineering at Scale
  - Amazon
  - Distributed Systems
  - Databases
---

Amazon's retail business runs on a simple but unforgiving rule: **adding an item to the shopping cart should always work.**

A shopper who clicks "add to cart" during a network blip or a server failure, and gets an error, is a lost sale, and maybe a lost customer.

Traditional relational databases, built around **strong consistency**, don't give that guarantee for free. During a network partition or node failure, a strongly consistent system usually has to **refuse some writes**, to avoid showing conflicting data.

That's exactly the CAP theorem trade-off Amazon didn't want to accept here. The problem led directly to **Dynamo**.

## Always writable, by design

Dynamo is described in Amazon's 2007 SOSP paper, "Dynamo: Amazon's Highly Available Key-Value Store". It was built internally to back services like the shopping cart, where **availability mattered more than immediate, strict consistency**.

The core decision was to make the system **"always writable"**. A write should succeed even if some replicas can't be reached, even if that means different replicas briefly hold different versions of the same data.

## The mechanics

Dynamo combined several techniques that together became the template for a generation of NoSQL databases:

- **Consistent hashing** spread data across a ring of nodes, so the cluster could grow or shrink without reshuffling most of the data.
- **Vector clocks** tracked cause and effect between versions of the same object. The system could tell whether one version genuinely replaced another, or whether they were concurrent, conflicting writes that needed reconciling.
- **Sloppy quorums and hinted handoff** let a write succeed even when the "correct" replica was down, and delivered it there later. That traded strict replica placement for availability.
- **Anti-entropy with Merkle trees** let replicas efficiently find and repair differences, through background reconciliation.
- **A gossip protocol** handled cluster membership, with no central coordinator.

## Pushing conflict resolution up the stack

The most interesting decision in Dynamo was **where conflicts get resolved**.

Instead of the database silently picking a winner between two concurrent, conflicting writes, Dynamo could return **both versions** to the application, and let it decide.

For a shopping cart, that meant **merging** the item lists (effectively a union), instead of arbitrarily throwing away one of the customer's additions.

That's a database explicitly declining to solve a problem it doesn't have the business context to solve correctly, and handing it to the layer that does.

## Legacy

The Dynamo paper's ideas spread directly through the industry: **Cassandra, Riak and Voldemort** were all built on its core techniques.

Amazon's own **DynamoDB**, launched in 2012 as a managed service, borrowed the name and the philosophy, but it's a **different system**. It trades some of the paper's ideas, like exposed vector clocks and fully peer-to-peer gossip, for a simpler, more predictable managed operating model.

## What broke as they scaled

**Eventual consistency is fine until money is involved.** A cart missing an item on one replica, and double-charged on another, is a real problem.

The Dynamo paper is honest that **the application must do the merging**. Shopping carts can take the union of items. Account balances can't. Teams that copied Dynamo's always-writable pattern onto ledgers learned that sibling versions, without a merge that preserves money, are data corruption.

**Vector clocks grow.** Many concurrent writers leave clock clutter, and "I can't merge this" objects that operators have to resolve by hand.

**Membership and hinted handoff create operational load.** A node that was down comes back with stale data. Anti-entropy has to catch up before the hints can be retired.

At the size of mid-2000s Amazon retail, gossip and ring membership were manageable. The paper's own authors later built DynamoDB with a different control plane, because customers wouldn't run all that machinery themselves.

**Sloppy quorums leave windows.** A write may not reach its preferred nodes immediately. Reads with R + W > N still have windows of staleness.

Anyone treating Dynamo as "consistent and available under partition" misread CAP. It's **available under partition, with repair afterwards**. It breaks at scale when repair can't keep up with the write rate, or when every replica of a hot key is sick at the same time.

## The same idea for a smaller team

- If the user-facing action must always succeed, write to a local log or queue, and reconcile later.
- If two writers can race, **define the merge**: a union, last-writer-wins with a timestamp you trust, or "ask the user".
- Don't expose vector clocks in a CRUD API.
- When a wrong merge costs money, use a managed store with **conditional writes**.

Save Dynamo-style N, R and W tuning for when you run the database yourself, and have read the paper's failure modes.

## What to take away

- Decide explicitly, for each use case, whether you need strong consistency or whether availability matters more. Don't default to strong consistency just because it's familiar.
- Consider resolving conflicts in the application when it has business context (like "cart items should merge") that a generic database can't infer.
- Consistent hashing is a solid default way to partition data, if you expect the cluster to grow and want to avoid moving lots of data on every resize.
- "Always writable" is a deliberate trade-off, not a free win. Know how much staleness your users can tolerate before building around it.
