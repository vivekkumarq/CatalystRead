---
title: "RAG Architecture in Production: What Actually Breaks"
slug: "rag-architecture-in-production"
description: "A field guide to the parts of retrieval-augmented generation that fail under real traffic, real documents, and real users."
publishedAt: "2026-06-02"
category: "AI"
tags:
  - AI
  - RAG
  - LLMs
  - Vector Search
  - Embeddings
trending: true
updatedAt: "2026-09-12"
sources:
  - title: "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks"
    author: "Patrick Lewis et al."
    publisher: "NeurIPS 2020"
    url: "https://arxiv.org/abs/2005.11401"
---

**Retrieval-augmented generation (RAG)** looks deceptively simple in a demo:

1. Embed the user's query.
2. Fetch the top-k most similar chunks.
3. Stuff them into a prompt.
4. Let the model answer.

In production, that pipeline is maybe twenty percent of the system. The rest is:

- ingestion jobs that keep documents fresh,
- retrieval that degrades gracefully when the index drifts,
- a feedback loop that tells you answers are quietly getting worse, before a customer files a ticket about it.

## Retrieval quality is the bottleneck, not generation

Most teams spend their first few weeks tuning the prompt template, and their next six months discovering that the model was never the problem. The retriever was handing it the wrong context.

If the top 5 chunks don't contain the answer, no amount of prompt engineering can recover it.

Before touching the LLM call, instrument retrieval on its own:

- log the query, the retrieved chunk IDs and their similarity scores,
- regularly sample and grade whether the *right* chunk showed up in the top k.

Teams that skip this end up debugging "hallucinations" that are really retrieval misses wearing a generation costume.

## Chunking decisions you can't cheaply undo

Chunk size and overlap are the two settings everyone tunes once and never revisits. That's a mistake, because they interact with your document types in ways that don't generalize.

A 512-token chunk works for prose, but shreds tables and code blocks into meaningless fragments.

A practical default is **structure-aware chunking**: split on markdown headers, code fences and table boundaries first. Only fall back to fixed-size windows within a section that's still too long.

```python
def chunk_document(doc: str, max_tokens: int = 400) -> list[str]:
    sections = split_on_structure(doc)  # headers, code fences, tables
    chunks = []
    for section in sections:
        if count_tokens(section) <= max_tokens:
            chunks.append(section)
        else:
            chunks.extend(sliding_window(section, max_tokens, overlap=50))
    return chunks
```

Re-chunking a live index is expensive: it means re-embedding everything and cutting over. So treat your chunking strategy as a deliberate decision, with a **versioned index you can roll back**, not something you patch in place.

## Reranking closes the gap embeddings leave

**Bi-encoder** retrieval (embed everything, compare with cosine similarity) is fast but lossy. It squeezes a whole document into one vector before it ever sees the query.

A **cross-encoder reranker** scores each query-chunk pair directly. It catches relevant passages that embedding similarity ranked too low, and it's cheap to add:

1. Retrieve the top 50 with your vector index.
2. Rerank them down to the top 8.
3. Put only those into the prompt.

In practice, this one addition improves how well answers are grounded more than switching embedding models does.

## What actually breaks at scale

A few failures show up almost everywhere once traffic grows:

| Symptom | Usual cause |
|---|---|
| Answers cite stale facts | Ingestion pipeline lags source-of-truth updates |
| Retrieval works in staging, not prod | Index built from a different chunking config than the retriever expects |
| Latency spikes under load | Reranker running synchronously on the request path without batching |
| Silent quality regression | No offline eval gate on embedding model or prompt changes |

None of these are exotic. They're problems of operational discipline.

Treat your retrieval index like a service with its own service levels:

- freshness lag,
- recall@k on a golden set of queries,
- slowest-request (p99) latency.

Ship changes to chunking, embedding models or rerankers behind the same regression suite you'd use for a code change. From the model's point of view, a bad chunk is indistinguishable from a bad prompt, and it will confidently answer with whatever garbage you hand it.

The academic origin is Lewis and colleagues, "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks" (NeurIPS 2020). Its useful inheritance is the split: a **parametric** model, plus a **non-parametric** index you can update without retraining.

Production RAG is that split, plus all the ingestion and evaluation work the paper could ignore. If you can't update a fact without a fine-tune, you didn't ship RAG. You shipped a prompt with a vector database logo on the slide.

## A real way this goes wrong

A RAG bot answers HR policy questions from a wiki export.

- Chunks are 512 tokens with no overlap, and the sentence "contractors are not eligible" lands in the *next* chunk.
- Retrieval returns the benefits-overview chunk, and the model says contractors get parental leave.
- The index refreshes weekly, so a same-day policy change never appears.
- Citations point at page titles, not chunk IDs, so the on-call engineer can't see what was actually in the context.

The failure is in retrieval and document operations, not the chat model. Overlapping or section-aware chunks, a daily (or event-driven) index, and logging retrieved chunk IDs with their scores would have turned this into "a missed document", not a mysterious hallucination.

## When RAG is the wrong tool

- When there's no corpus.
- When the answer must be a single row from a transactional database. Query the database.
- When the user needs a guaranteed calculation.
- For a 20-page handbook you can simply put in the prompt.
- Don't use RAG to "ground" a model while also stuffing uncited web search results next to your corpus.
- If access control matters, retrieval must filter by permissions, or you'll leak data.
- Fine-tuning won't fix a stale index.
