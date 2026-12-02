---
title: "Ingest Pipelines and ILM: How Elastic Moves Documents In and Indexes Out Without a Cron Wiki"
slug: "elastic-ingest-pipelines-and-ilms"
description: "How Elasticsearch ingest pipelines transform documents on the way in, and how Index Lifecycle Management rolls data from hot to delete without custom jobs."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Elastic"
tags:
  - Engineering at Scale
  - Elastic
  - Observability
  - Data Engineering
sources:
  - title: "Ingest pipelines"
    publisher: "Elastic"
    url: "https://www.elastic.co/guide/en/elasticsearch/reference/current/ingest.html"
  - title: "ILM"
    publisher: "Elastic"
    url: "https://www.elastic.co/guide/en/elasticsearch/reference/current/index-lifecycle-management.html"
---

Two operational problems dominate Elasticsearch when it's used for logs and metrics:

1. **Every document arrives ugly.**
2. **Every document should get cheaper as it ages.**

Elastic has a tool for each.

- **Ingest pipelines** are sequences of processors that run as data arrives (on ingest nodes, or in Beats or Logstash). They grok, add geo information, drop fields, and enrich.
- **Index Lifecycle Management (ILM)** is a state machine that moves an index from **hot** (writes plus fast search) to **warm**, **cold**, **frozen**, and finally **delete**, based on age or size.

Together, they replace a pile of cron jobs someone used to run with `curator` and a prayer.

## Pipelines are code running in the cluster

A pipeline is a list of processors, each with failure handlers.

**Grok mismatches.** If a grok pattern doesn't match, you choose: drop the document, keep it, or send it to a failure index.

**Enrich processors add a dependency.** Enrich processors that call a policy to join data from, say, a CMDB are powerful, and they're also a dependency. If enrich is down, ingestion stalls or skips.

**Where the work runs matters.**

- Heavy grok on dedicated **ingest nodes** is right.
- Heavy grok on **data nodes that also serve searches** is how 99th-percentile latency dies.

**Version your pipelines.** A bad grok pattern shipped to production is a parsing outage.

Simulation APIs exist. **Use them in CI.** The alternative is discovering that 40% of your logs no longer extract `status_code` after an app change.

## ILM is a product policy

Hot, warm and cold are points on a **cost curve**.

- **Rollover** (on `max_primary_shard_size` or `max_age`) creates a new write index, so shards don't grow forever.
- **Shrink** and **force-merge** in the warm phase cut the number of shards and segments, for cheaper storage.
- **Frozen tiers / searchable snapshots** (in later Elastic versions) push old data out to object storage.
- **Delete** is the only *complete* cost control.

Teams that never delete will fund Elastic with their entire cloud budget.

**Data streams** wrap the write alias and ILM pattern for you, so you don't hand-manage indexes like `logs-000123`.

They're the default you want for **append-only** observability data. They aren't magic for documents that need updates, because data streams assume immutability.

## How ingestion and lifecycle go wrong

**ILM doing heavy work at the wrong time.** An ILM policy that force-merges on hot nodes during peak hours.

**Rollover that never fires.** A client bypasses the alias and writes straight to a concrete index name, so rollover never happens.

The fix: clients only ever write to **data streams or aliases**, and the ILM "explain" API is in the on-call runbook.

**HTTP calls per document.** An ingest pipeline that makes an HTTP call for every document is a throttled, self-inflicted outage.

**Retention set by guesswork.** A delete phase that's too aggressive for compliance, or too timid for cost. Get legal to sign off on the retention number.

**Grok backtracking.** A slightly wrong pattern that backtracks can multiply ingest CPU tenfold. Use `dissect` when you can.

**Stale enrich indexes.** A stale enrich index will attach yesterday's team owner to today's host. Schedule enrich rebuilds.

**Stuck ILM.** If ILM gets stuck (showing `error` in explain), it won't quietly catch up after the cluster goes yellow. You'll run out of disk. Alert on ILM errors, and on rejected ingest counts.

The idea is worth borrowing even without Elastic: **lifecycle as a state machine over partitions of data**, not a human who occasionally "cleans up S3".

Test pipeline changes against samples of production data in CI. Never grok in production first.

## What to take away

- Parse and enrich on a dedicated ingest path, with simulation tests in CI.
- Roll indexes over automatically by size and age. Never let one write index grow forever.
- Write only to aliases or data streams, so ILM can roll them over.
- Alert when the lifecycle gets stuck. A full disk is a very late symptom.
