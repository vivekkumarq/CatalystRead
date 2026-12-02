---
title: "Percolator: How Google Killed the Full Web Recrawl"
slug: "google-percolator-incremental-indexing"
description: "How Google's Percolator system replaced batch MapReduce reindexing with incremental, transactional updates and cut search index latency dramatically."
publishedAt: "2025-11-14"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - Distributed Systems
  - Data Engineering
sources:
  - title: "Large-scale Incremental Processing Using Distributed Transactions and Notifications"
    author: "Daniel Peng and Frank Dabek"
    publisher: "OSDI 2010"
    url: "https://research.google"
---

For years, Google built its search index the way MapReduce was designed to build things: in **large batch passes** over the entire web crawl, producing a new index from scratch each time.

That worked. But it had a **structural** limitation, unrelated to how well it was implemented.

A batch job that reprocesses everything has a latency that grows with the size of the **entire corpus**, not with the size of **what changed**.

As the web grew, and Google wanted fresher results, rebuilding the whole index to reflect a small fraction of updated pages became an increasingly bad trade. Enormous compute was spent reprocessing pages that hadn't changed, just to surface the few that had.

**Percolator**, described in the 2010 OSDI paper *Large-scale Incremental Processing Using Distributed Transactions and Notifications* by Daniel Peng and Frank Dabek, was Google's answer: turn index updates from a **batch** problem into an **incremental** one.

## Transactions on top of Bigtable

Percolator's core contribution was adding **multi-row, distributed ACID transactions** on top of **Bigtable**, which on its own only offered atomicity within a single row.

That sounds narrow. But it unlocked a completely different way of thinking about the indexing pipeline:

- Instead of a MapReduce job sweeping the whole dataset,
- **individual documents could be updated transactionally**, and independently,
- with correctness guarantees for updates touching several pieces of related data (a page and its outgoing links, say), even though they lived in different Bigtable rows.

**How it works:**

- A **two-phase commit** protocol, layered over Bigtable.
- **Timestamps**, to implement **snapshot isolation**:
  - Readers see a consistent snapshot of the data, **without blocking writers**.
  - Writers commit only after acquiring **locks** on every row they touch.

That gave application code the transactional guarantees engineers expect from a traditional database, on top of infrastructure built for massive scale, not transactional correctness.

## Observers: computation triggered by change, not by schedule

The second piece was a notification framework built around **observers**: code registered to run automatically **whenever a particular Bigtable column changed**.

Instead of a scheduled batch job asking "what changed since last time?", Percolator **inverted** the model. A write to a tracked column **directly triggered** the relevant downstream computation, cascading through as many dependent updates as needed.

For example:

1. Indexing a newly crawled page
2. could trigger link-graph updates,
3. which could trigger relevance recalculations for the affected pages.

All driven by **data changes**, not by a periodic full sweep.

**Google reported a dramatic improvement.** Moving from the batch MapReduce pipeline to Percolator cut the **average age of documents** in the index dramatically: from the batch pipeline's multi-day cycle, down to **minutes**.

And it did so at roughly comparable overall resource cost, because Percolator's incremental work grew with **what actually changed**, not the size of the whole web.

## What broke as they scaled

**Batch freshness was the bottleneck.** MapReduce could rebuild a search index, but the latency of a full pass **became** the freshness of the web.

Percolator layered snapshot-isolated transactions and observers on Bigtable, so a crawled page could trigger incremental work (link graph, index postings) **without rerunning the world**.

**Each approach breaks differently.**

- **Batch-only indexing** breaks with multi-day staleness.
- **Naive per-document updates** break with write storms, and inconsistent derived views.

**It's a specific protocol.** Percolator's timestamps, its locks stored in Bigtable columns, and its worker-driven observers are a **specific protocol**, not "just use a queue".

Failed observers must never leave the index half-updated.

Later Google systems, and the industry's stream processors, chase the same idea with different APIs.

## The same idea for a smaller team

- When a row changes, **enqueue a job** to update the derived data.
- Use a **transactional store** if those updates must be atomic.
- Don't rebuild the whole search index nightly if only 1% of documents changed.

**Kafka plus a worker** is Percolator-shaped. True Percolator-on-Bigtable is for when you already have Bigtable.

## What to take away

- Ask whether your batch pipeline's cost grows with total data size, or with the amount of actual change. If it's the former, incremental processing triggered by writes is often the fix.
- Layering transactional guarantees on top of a scalable but weakly consistent store (as Percolator did with Bigtable) can be cheaper than switching to a fully transactional database.
- An observer or trigger model (computation reacts to data changes, instead of running on a fixed schedule) reduces both latency and wasted work, compared with periodic full recomputation.
- Snapshot isolation lets readers avoid blocking on in-flight writes. That matters enormously once you have many concurrent transactional updates.
- Incremental architectures trade implementation complexity (locks, timestamps, cascading triggers) for latency. It's only worth it once staleness is costing you something measurable.
