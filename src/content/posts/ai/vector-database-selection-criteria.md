---
title: "Vector Database Selection Criteria for 2026"
slug: "vector-database-selection-criteria"
description: "The technical criteria that actually predict whether a vector database will hold up in production, beyond raw ANN benchmark numbers."
publishedAt: "2026-06-17"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Vector Databases
  - RAG
  - Embeddings
trending: true
---

Vector database benchmarks compare recall and queries per second on static, pre-loaded datasets. That's not what breaks in production.

What breaks is:

- **filtered search** while writes are happening at the same time,
- **index rebuild time** when you change embedding models,
- **metadata query patterns** the benchmark never tested.

Choose a vector store based on how your system actually behaves, not the leaderboard.

## Filtered search is the real test, not raw ANN speed

Almost no production retrieval query is a pure similarity search. It's similarity search **plus filters**: tenant ID, document permissions, date range, document type.

Approximate nearest-neighbour (ANN) indexes, HNSW especially, don't naturally combine with filters. A naive implementation either:

- **filters after retrieval**, and returns too few results when the filter is selective, or
- **filters before searching**, and loses the speed benefit of the index.

Ask vendors specifically how they handle pre-filtering versus post-filtering. Benchmark with *your* filter selectivity, not an unfiltered query.

```python
# Post-filtering: fast but can starve results
results = index.search(query_vector, top_k=10)
filtered = [r for r in results if r.tenant_id == current_tenant]  # may return 0-2 usable results

# Pre-filtering aware index: slower per-query, correct result count
results = index.search(query_vector, top_k=10, filter={"tenant_id": current_tenant})
```

## Write throughput and stale indexes

Read-heavy benchmarks ignore what happens when documents change often.

- Some vector databases handle **upserts** efficiently, with incremental index updates.
- Others need **periodic full rebuilds**. You either accept staleness between rebuilds, or pay for a blue-green index swap.

If your corpus changes hourly (support tickets, chat logs, live inventory), how writes behave matters more than query latency at rest.

## Multi-tenancy: isolation versus cost

| Approach | Isolation | Cost at scale |
|---|---|---|
| Separate index per tenant | Strong | Expensive: index overhead multiplies |
| Shared index, metadata filter | Weak (relies on filter correctness) | Efficient |
| Namespace/partition-aware store | Strong | Moderate: purpose-built for this |

If you're building a multi-tenant SaaS product, this one decision can shape your infrastructure bill more than embedding size or model choice.

Proper **namespace** support, rather than isolation bolted on with metadata filters, avoids the failure where a bug in the filter logic leaks one tenant's documents into another tenant's search results.

## Operational maturity beats feature checklists

A vector database with fewer exotic features, but mature backup and restore, monitoring, and a clear consistency model, will wake you up at 2am far less often than one with every ANN algorithm variant and no operational tooling.

Concretely, check:

- Can you restore to a point in time, and how long does it take at your data size?
- How soon is a write searchable: immediately, eventually, or is it configurable?
- Does it expose per-query latency and recall metrics, or do you have to build that yourself?
- If you need to re-embed the whole corpus with a new model, can you build a new index beside the old one and cut over, or does it need downtime?

## Don't plan for scale you don't have yet

Below a few million vectors, most managed vector databases, and even `pgvector` on a well-tuned Postgres, perform about the same for typical RAG workloads.

At that scale, what matters is **operational simplicity** and how well it fits your existing stack, not raw throughput. Save the specialized, horizontally scaled vector store for when you've actually measured a bottleneck, not because a blog post said you'd need it eventually.

## An example: making the choice

Requirements:

- 20M vectors, of dimension 768,
- filtering on `tenant_id`,
- 95th-percentile query time under 30 ms,
- an ops team that knows Postgres.

What to do:

1. Prototype pgvector and a dedicated engine, with the same embeddings.
2. Measure recall as you vary `ef` / `nprobe`.
3. Run a backup-and-restore drill.
4. Estimate the cost at 5× growth.

If your filters are selective, check whether the engine applies metadata before or after the ANN search. That's where recall falls off a cliff.

## Common mistakes

- Ignoring filters.
- Measuring only latency, never recall.
- A single node whose RAM won't fit the index.
- Vendor lock-in to a proprietary index with no export.
- Treating the vector database as the system of record.
- Too few shards.
- Being surprised by how long HNSW takes to build.
- Different writers mixing cosine, dot product and L2 distance.

## A real way this goes wrong

A startup puts 80k embeddings in a dedicated vector database, because the architecture diagram had one.

- They then need metadata filters (tenant, permissions, `created_at`), and discover the filter runs *after* the ANN search. It returns 2 results that pass the permission check, while the true neighbours were dropped.
- They add overfetching, and latency triples.
- They still leak a neighbour from another tenant, through a misconfigured namespace.

Postgres with pgvector would have been boring and correct at that scale.

The root mistake is buying ANN infrastructure before having a story for filtering and tenancy. Measure recall with the same filters production uses, not a bare top-k on a research dataset.

## When a vector database is the wrong tool

- Under 100k vectors, use numpy, a local FAISS index, or even SQL. Exact nearest-neighbour search may be fine.
- If keyword search is good enough, skip vectors entirely.
- A vector database won't replace Redis for sessions.
- Don't buy a cluster for a demo.
- When updates *are* the product (like stock levels), use a transactional store, with embeddings as derived data. The ANN index isn't the ledger.
- Under a few million vectors with strong SQL filters, or when the real bottleneck is bad chunking, a specialized vector database is the wrong tool.
- It's also wrong if you can't operate its backups and rebuilds.
- Don't pick a vendor because of a demo with 3D plots.

Stay in your operational database until recall under filters, your service levels and operating cost tell you you've outgrown it.
