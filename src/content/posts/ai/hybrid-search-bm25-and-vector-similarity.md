---
title: "Hybrid Search: Combining BM25 and Vector Similarity"
slug: "hybrid-search-bm25-and-vector-similarity"
description: "Why pure vector search underperforms on keyword-heavy queries, and how to combine it with BM25 using score fusion that actually works."
publishedAt: "2026-07-10"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Search
  - RAG
  - Embeddings
---

Pure vector search does *worse* than keyword search on exactly the queries that matter most in technical and enterprise settings:

- exact identifiers,
- error codes,
- product SKUs,
- acronyms,
- rare proper nouns.

Embedding models are trained to capture **meaning**. A string like "ERR_429_RATE_LIMIT" doesn't have much meaning to capture. It's an identifier, and identifiers are what keyword search was built for.

**Hybrid search** exists because the two methods fail on *opposite* kinds of query.

```flow
{
 "title": "Hybrid search: keywords plus meaning",
 "nodes": {
  "q": "🙋 \"error E-4012 refund\"@0,50",
  "bm": "📚 BM25 keywords@45,12",
  "vec": "🧠 Vector search@45,88",
  "fuse": "🔀 Merge ranks@95,50"
 },
 "steps": [
  {
   "t": "Two kinds of match",
   "s": "The query has an exact code, E-4012, and an idea, refunds.",
   "add": "q"
  },
  {
   "t": "Keyword search finds the code",
   "s": "BM25 matches exact words, so it finds the doc mentioning E-4012.",
   "go": [
    [
     "q>bm: tokens"
    ],
    [
     "bm>fuse: doc 17, doc 3"
    ]
   ]
  },
  {
   "t": "Vector search finds the meaning",
   "s": "Embeddings find documents about refunds even if they say *money back*. But they often miss exact codes.",
   "go": [
    [
     "q>vec: embedding"
    ],
    [
     "vec>fuse: doc 8, doc 17"
    ]
   ]
  },
  {
   "t": "Merge the lists",
   "tag": "result",
   "s": "Combine both rankings, for example with reciprocal rank fusion. Doc 17 is high in both, so it comes first.",
   "note": {
    "fuse": "+doc 17, 8, 3"
   },
   "k": "Keywords catch exact terms, vectors catch meaning; production search usually needs both."
  }
 ]
}
```

## Why embeddings struggle with exact terms

A good embedding model will put "how do I fix a rate limit error" and "ERR_429_RATE_LIMIT troubleshooting" close together. But it may also put that specific error code close to content that's *related but wrong*, because the model is reasoning about meaning, not matching the literal string.

**BM25**, a classic ranking algorithm based on term frequency, is good at exactly the opposite. It rewards exact and near-exact term matches, weighted by how rare and distinctive each term is across the corpus.

A rare error code appearing in a document is:

- a **strong** signal under BM25,
- a **weak, unreliable** signal under pure embedding similarity.

```python
# BM25 rewards rare, exact matches — no semantic understanding needed
bm25_scores = bm25_index.search("ERR_429_RATE_LIMIT", top_k=20)

# Vector search rewards semantic similarity — good for paraphrase, weak for exact IDs
vector_scores = vector_index.search(embed("ERR_429_RATE_LIMIT"), top_k=20)
```

Neither ranking on its own is reliable for a typical mix of queries, which includes both natural-language questions and exact-term lookups.

## Combining scores: don't just average them

BM25 scores and cosine similarity scores live on completely different scales. A BM25 score of 8.2 and a cosine similarity of 0.82 aren't comparable numbers, so naively averaging them is meaningless.

**Reciprocal Rank Fusion (RRF)** avoids the problem by combining **rank positions** instead of raw scores. That makes it robust to the scale mismatch, with no calibration needed.

```python
def reciprocal_rank_fusion(bm25_results, vector_results, k=60):
    scores = {}
    for rank, doc_id in enumerate(bm25_results):
        scores[doc_id] = scores.get(doc_id, 0) + 1 / (k + rank + 1)
    for rank, doc_id in enumerate(vector_results):
        scores[doc_id] = scores.get(doc_id, 0) + 1 / (k + rank + 1)
    return sorted(scores.items(), key=lambda x: x[1], reverse=True)
```

The constant `k` (commonly 60) stops any single ranking's top result from dominating the combined score. It's a reasonable default, but check it against your own query set rather than assuming it transfers.

## When to weight one signal more

Plain RRF treats both signals equally. But a query's intent often tells you which should win:

- A query that's mostly an exact identifier, or a short technical term, benefits from weighting **BM25** higher.
- A long natural-language question benefits from weighting **vector similarity** higher.

Some systems detect this with simple rules (query length, or whether it contains identifiers matching known patterns) and adjust the weights per query, rather than using one fixed formula for everything.

| Query characteristic | Favor |
|---|---|
| Contains exact codes, SKUs, error strings | BM25 |
| Long natural-language question | Vector similarity |
| Acronyms and domain jargon | BM25 |
| Paraphrased or conceptual question | Vector similarity |

## It isn't free: you run and maintain both

Hybrid search means:

- running two indexes,
- keeping them in sync on every document update,
- adding the fusion step to your query latency budget.

For a corpus that's almost entirely natural-language prose, with no meaningful identifiers, adding BM25 may not be worth the operational overhead.

For anything with technical content, product catalogues, or queries that depend on exact matches, the improvement in recall is usually big enough to justify it. Measure it directly on your own golden query set, rather than assuming either way.

## A real way this goes wrong

A docs search replaces BM25 with embeddings only. Queries like `error 0x80070005` and the SKU `NX-14b` now return the nearest neighbours: unrelated prose about "permissions".

Recall looks fine on a paraphrase-heavy evaluation set, and terrible on real production query logs.

The team then adds hybrid search, but adds the scores together without calibrating them. A long BM25 document always wins, because raw BM25 scores and cosine similarities live on different scales. Users see the same three pages every time.

Reciprocal rank fusion, or weighted sums of z-scores tuned on a held-out sample of logs, would have surfaced the error-code match from keyword search, while keeping semantic matches for questions like "how do I fix access denied on install".

## When hybrid search is the wrong tool

- If every query is an identifier, BM25 or an exact index is enough. Vectors just add cost and confusion.
- If queries are only natural-language paraphrases of marketing copy, dense retrieval may dominate, and hybrid is extra moving parts.
- Don't use hybrid search on a 2,000-row table you can filter in SQL.
- Don't tune fusion weights on anecdotes.
- Hybrid is the wrong first step when chunking is broken. No fusion can recover a policy split across two 512-token windows, with the negation in the half that got dropped.

Fix how documents are prepared first, then fuse.
