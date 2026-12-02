---
title: "Choosing and Evaluating Embedding Models for Retrieval"
slug: "choosing-embedding-models"
description: "How to pick an embedding model for your retrieval stack using benchmarks that actually correlate with your data, not just MTEB leaderboard rank."
publishedAt: "2026-06-05"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Embeddings
  - LLMs
  - RAG
trending: true
---

Every embedding model vendor shows an **MTEB leaderboard** screenshot, and almost none of those rankings predict how a model will do on *your* documents.

MTEB averages across dozens of unrelated tasks and domains. A model that's great at clustering news articles can be mediocre at retrieving your internal API docs. The only benchmark that really matters is one built from **your own queries and your own corpus**.

## Build a golden set before comparing anything

1. Collect 100 to 300 real user queries, from support tickets or search logs, or have a domain expert write realistic ones.
2. Label by hand which document (or documents) should be retrieved for each.

It's tedious and nobody wants to do it. That's exactly why skipping it is the most common mistake in choosing an embedding model. Without it, you're choosing on vibes and marketing copy.

```python
golden_set = [
    {"query": "how do I rotate API keys", "relevant_doc_ids": ["docs/auth/rotation.md"]},
    {"query": "rate limit for webhook endpoint", "relevant_doc_ids": ["docs/webhooks.md#limits"]},
]

def recall_at_k(model, golden_set, k=5):
    hits = 0
    for item in golden_set:
        results = model.search(item["query"], top_k=k)
        if any(r.id in item["relevant_doc_ids"] for r in results):
            hits += 1
    return hits / len(golden_set)
```

**Recall@k** here means: for what share of queries does a correct document appear in the top k results?

## What actually separates models

- **Domain fit.** General-purpose embeddings do worse on code, legal or medical text than domain-tuned versions. If your corpus is specialized, test at least one domain model, even if its general benchmark scores look worse.
- **Context length.** Some embedding models silently truncate past a token limit, so long chunks get scored on their first paragraph only. Check how truncation actually behaves, not just the advertised maximum.
- **Dimensions versus storage cost.** A 3,072-dimension embedding isn't automatically better than a 768-dimension one for your task, and it triples your vector storage and index build time. Many newer models support **Matryoshka**-style truncation: you can cut the vector to 256 dimensions and lose surprisingly little recall. Test that before committing to the full size.
- **Asymmetric versus symmetric retrieval.** Search queries and documents look different: a short question versus a long passage. Models trained for *asymmetric* retrieval (separate query and passage encoders, or instruction prefixes) usually beat symmetric ones for search.

## Hosted API or self-hosted?

| Factor | Hosted API | Self-hosted |
|---|---|---|
| Latency | Network round-trip per batch | Local, lower and more predictable |
| Cost at scale | Per-token, adds up on re-embedding | Fixed infra cost, better at high volume |
| Model control | Vendor decides updates/deprecation | You pin the exact checkpoint |
| Ops burden | None | GPU capacity planning, batching, monitoring |

If you re-embed your corpus often, because documents change frequently or you're iterating on chunking, API costs add up fast. Teams doing more than a few million embeddings a month usually find that self-hosting a mid-sized open model pays for itself within a quarter.

## Re-run the evaluation every time you swap models

Embedding models aren't drop-in replacements for each other, even within one vendor's lineup. A new version can shift the vector space enough that your reranker's calibration, or your similarity thresholds, stop making sense.

Treat swapping the embedding model as a **migration**:

1. Re-embed the full corpus.
2. Re-run the golden-set evaluation.
3. Compare recall@k side by side before switching traffic over.

**Never run two embedding models against the same index.** Cosine similarity between incompatible vector spaces is meaningless. You'll get results that look plausible but are really noise.

## A good process

- Pick a list of candidates, both open models and APIs.
- Evaluate on *your* queries: recall@10, on a labelled set of 200 query-document pairs.
- Measure dimensions, latency, cost and multilingual support.
- Use the same chunking for every candidate.
- Only try a small fine-tune or adapter after you have a baseline.
- Write down the trade-offs, for example "a 3% recall gain cost 4× the latency".

If you use cosine similarity, normalize the vectors when the model expects it.

## Common mistakes

- Choosing from the leaderboard alone.
- Mixing embedding spaces in one index.
- Changing chunk size when swapping models, without re-embedding.
- Using asymmetric query and document models as if they were symmetric.
- Sending personal data to a third-party embedding API against policy.
- Assuming English MTEB results apply to your support tickets.

## A real way this goes wrong

A search team downloads the top embedding model from the leaderboard, indexes 4 million chunks and ships. Queries in German, and queries that are error codes, both get worse.

The leaderboard measured English paraphrase-style tasks. A domain model scoring 5% lower on the public board would have kept SKUs together.

They also store vectors that were never normalized in a database that compares with cosine, so scores aren't comparable across batches. The rebuild costs a week of silently bad search.

The root mistake is choosing embeddings like a brand, instead of by a retrieval metric on your own query log: recall@k, MRR, and a separate slice for identifiers. Store the model version in the index metadata, so you can never half-upgrade.

## When embeddings are the wrong tool

- Keyword-heavy corpora with exact SKUs need lexical search.
- If documents are 20 tokens of structured IDs, a hash index wins.
- Don't embed every keystroke for autocomplete over known titles.
- Using a giant LLM's hidden states as "embeddings", without a retrieval evaluation, is guesswork.
- Skip weekly model shopping if the real bottleneck is chunking and metadata filters.
- A giant multilingual model is overkill for an English-only catalogue of part numbers.
- Don't re-embed nightly without a recall regression set.
- Don't assume rankings of OpenAI versus open-source models transfer to legal or medical text.

Choose a model that shows a *measured* improvement on your labels. Stay with a slightly worse model if the cost of rebuilding the index and storing bigger vectors outweighs the quality gain.
