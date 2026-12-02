---
title: "Elasticsearch: Lucene Shards, Replicas, and the Cluster That Is a Distributed Index"
slug: "elasticsearch-lucene-shards-and-replicas"
description: "How Elasticsearch wraps Lucene indexes as shards with replicas so search can scale out, and why shard count is a decision you will live with."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Elastic"
tags:
  - Engineering at Scale
  - Elastic
  - Search
  - Distributed Systems
sources:
  - title: "Scalability and resilience: clusters, nodes, and shards"
    publisher: "Elastic"
    url: "https://www.elastic.co/guide/en/elasticsearch/reference/current/scalability.html"
  - title: "Apache Lucene"
    publisher: "Apache"
    url: "https://lucene.apache.org"
---

Elasticsearch is often called a search engine. More accurately, it's **a distributed system for Lucene indexes**.

- Each **shard** is a Lucene index, living on some node.
- **Replica shards** serve reads, and provide a copy if the primary dies.
- **Queries** fan out to the shards, merge the top-N results, and return them.
- **Aggregations** do a similar scatter-gather.

That's why Elasticsearch can search terabytes. It's also why a bad shard plan can make a 3-node cluster crawl, while average CPU looks "fine".

## Primaries, replicas, and refresh

**A write goes to a primary shard first.** A document is written to a **primary shard** (chosen by hashing `_id`, unless you route it yourself), then copied to the replicas.

**Search is near-real-time.** Lucene's search is **near-real-time**: a **refresh** makes new documents visible, at a cost.

The default one-second refresh is a product choice.

- Logging clusters often relax it.
- Search-as-you-type can't.

**Replicas aren't backups.** The replica count buys both availability and read throughput. But replicas are just extra copies of the same mistake if you delete by query. **Snapshots** to object storage are the backup.

**Masters hold the cluster state.** **Cluster state** (mappings, where shards are assigned) lives on a small set of **master-eligible** nodes.

- Make every node master-eligible on a huge cluster, and you'll suffer.
- Have two masters, and you'll get a split brain.

## Shard maths is capacity planning

**Too few shards:**

- each shard is huge,
- recovery takes hours,
- a node holding a hot shard becomes a hotspot.

**Too many shards:**

- the cluster state bloats,
- every search fans out to hundreds of tiny Lucene indexes,
- heap dies on the overhead.

One index per day, times 5 shards each, times 50 days of retention, is a **shard explosion** Elastic has spent years warning about.

Shrink, rollover and data streams exist because people won't pick the right number on day one, and then never change it.

**Mappings are a schema.** Dynamic mapping that creates a new field for every distinct JSON key in your logs will explode the mapping, and then the cluster. Explicit mappings are operational hygiene.

## How Lucene at scale goes wrong

**Yellow after a node dies.** The cluster goes yellow after a node dies, because there's no room to allocate the replicas. Search still "works" on the primaries, until the *next* node dies.

The fix: disk watermarks, zone awareness, and capacity planned with one node already gone.

**Unbounded aggregations.** `search.max_buckets`, and unbounded aggregations, can run a data node out of memory.

**Ingest and aggregations fighting.** A refresh-heavy indexing pipeline running on the same nodes that serve aggregations. Split hot ingestion from cold search if you must.

**Deep pagination.** Paging deep with `from` + `size` is a quadratic tax. Use `search_after`.

**Script queries.** Script queries in production are a CPU sink.

**Heap sizing folklore.** Heap versus mmap for Lucene files:

- Too little heap, and you GC constantly.
- Too much heap, and there's no page cache left.

Follow current Elastic guidance for your version. Folklore from 2015 is harmful.

**Mapping mistakes.** Reindexing after a mapping mistake is a migration project. Test mappings on a sample first.

**Using it as a primary store.** If you use Elasticsearch as your primary data store, you'll learn about Lucene's delayed durability and version conflicts the hard way. Many teams shouldn't.

Worth borrowing: dashboards of shard counts, and the idea that **the unit of failure is a shard**, not a node.

## What to take away

- Choose shard counts for growth and recovery time. Too many shards is as bad as too few.
- Treat replicas as availability and read scale. Treat snapshots as the backup.
- Freeze your mappings. Dynamic fields from logs will bury the cluster.
- Separate ingest-heavy and query-heavy workloads when they fight over the same heap.
