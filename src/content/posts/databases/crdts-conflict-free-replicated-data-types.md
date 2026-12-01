---
title: "CRDTs: Conflict-Free Types When You Cannot Afford a Single Primary"
slug: "crdts-conflict-free-replicated-data-types"
description: "State-based versus operation-based CRDTs, the data types that actually ship (counters, maps, text), and when last-write-wins is honest enough."
publishedAt: "2026-09-04"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - Distributed Systems
  - CRDT
  - Collaboration
sources:
  - title: "A comprehensive study of Convergent and Commutative Replicated Data Types"
    author: "Marc Shapiro, Nuno Preguiça, Carlos Baquero, Marek Zawirski"
    publisher: "INRIA Research Report, 2011"
    url: "https://hal.inria.fr/inria-00555588"
---

If two copies of your data both accept writes while they can't talk to each other, a normal single-primary database has to either pick a winner or refuse writes. **CRDTs** (conflict-free replicated data types, described by Shapiro and others) take a third way. They're data types designed so that copies can always be merged, in any order, as many times as you like, and still end up identical.

In the formal terms, the merge is associative, commutative and idempotent, for the state-based kind. That's how collaborative editors, shopping carts and some multi-region caches avoid asking a central coordinator about every keystroke.

## Two families

**State-based CRDTs** (CvRDTs): copies regularly send each other their whole state, or a compact summary. Merging is like taking the maximum of two values, slot by slot. They're easy to reason about, but watch the bandwidth.

**Operation-based CRDTs** (CmRDTs): copies broadcast each operation ("add item X") instead. Messages are smaller, but now every operation must be delivered reliably, often in cause-and-effect order. You've signed up for a broadcast protocol.

```text
G-Counter: each replica increments only its slot; value = sum(slots)
OR-Set:    add unique tags; remove remembers tags; merge unions surviving elements
```

A **G-Counter** (grow-only counter) can't go down. A **PN-Counter** adds a second set of slots for decrements. If your product needs "exactly 3 items in stock worldwide", a CRDT counter is the wrong tool. You want reservations and a primary, or a consensus group.

## Text is the famous hard case

Collaborative text editing uses **sequence CRDTs** (RGA, WOOT, and the internals of Yjs and Automerge). They give every character a unique id, so two people inserting text at the same spot can be merged cleanly. Deleted characters leave markers (**tombstones**) behind, and that metadata keeps growing, so cleaning it up (compaction) is a real product feature.

If you build a Google Docs clone from a blog post, you'll ship a tombstone leak. Use a library, then read the paper so you can debug it.

## Last-write-wins counts, barely

A **last-write-wins** (LWW) register keeps whichever value has the latest timestamp. It's technically a CRDT, and copies do agree in the end, but they agree by throwing the other write away. That's fine for "the user's theme colour". It's not fine for "both people's edits to a legal clause". Calling LWW a CRDT in a design review is accurate but incomplete; say out loud which update gets lost.

Use CRDTs when simultaneous writes are normal and the merge rule matches what the business actually wants: a union of tags, the latest "last seen", collaborative text. Use a single leader when the honest merge rule is "call a lawyer".

## A counter versus a stock reservation

Two warehouses each add to a G-Counter of "widgets counted". Merging adds up each warehouse's slot. That number means "how many we've counted", not "how many we can sell".

Selling the last widget needs a **reservation**: a primary, an atomic compare-and-swap, or a consensus group. Put stock on a PN-Counter and two cut-off warehouses can both sell the last widget, leaving the merged count at −2. The CRDT did exactly its job. The business still oversold.

Shopping carts as **OR-Sets** (observed-remove sets) work better. Adding an item gives it a unique tag, removing remembers that tag, and merging keeps everything not removed. Whether adding the same product on two phones gives one line or two depends on whether you identify items by product code or by tag. That's a product decision, not maths.

## Common mistakes

- **Tombstones that never go away.** Sets and sequences remember removals. Without compaction, or a clean-up point every copy has acknowledged, the metadata becomes bigger than the document. Rolling your own "delete tombstones after 30 days" will bring deleted text back from a laptop that was offline for 31.
- **"Conflict-free" that quietly loses data.** LWW registers drop writes. A map with one LWW register for the whole object loses simultaneous edits to different fields. Use one register per field.
- **Skipping reliable delivery.** Operation-based CRDTs assume every operation arrives, often in causal order. Gossiping operations over UDP with no buffering just loses increments.
- **Two sources of truth.** Writing to a CRDT copy and also to a Postgres row "for reporting" makes lag look like disagreement. Pick one as the source and build snapshots from it.
- **Reused replica ids.** G-Counters need a stable id per copy. Reuse an id and you reuse a slot, which corrupts the sum. Store replica ids alongside the data.
- **Ignoring merge cost.** Measure merge CPU and message size. Large documents need delta-CRDTs, which send only changes, or you'll drain phone batteries.
- **The wrong algebra for the job.** A bank-like balance in an LWW map, or unique emails in an OR-Set, will create or lose money, or bring back emails, depending on merge order.

## Before you ship one, check

- The merge rule is written down in product language: union, maximum, or "this update is lost".
- Every set or sequence type has a tombstone clean-up plan.
- Replica ids are durable and never reused.
- Anything like stock levels has a separate, non-CRDT reservation path.

## When not to use a CRDT

Bank ledgers, "each email can sign up once", single-use coupons: these need serialisable transactions or a carefully isolated reservation. CRDTs are overkill for a single-region CRUD app, and if you can simply lock a row, do that. Also skip them when simultaneous writes are rare; a single-primary database with retries is cheaper to run than compaction and replica identity. Use a CRDT when copies really must accept writes without a primary, and you can show the merge produces the behaviour the product wants.
