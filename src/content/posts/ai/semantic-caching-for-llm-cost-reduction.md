---
title: "Semantic Caching for LLM Cost Reduction"
slug: "semantic-caching-for-llm-cost-reduction"
description: "How semantic caching cuts LLM spend by reusing responses to meaningfully similar queries, and the correctness traps that come with it."
publishedAt: "2026-07-06"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Caching
  - LLMs
  - Cost Optimization
  - Embeddings
---

**Exact-match caching** catches the same string sent twice. In most real applications, that's a small share of traffic, because users phrase the same question a dozen different ways.

**Semantic caching** catches "what's your refund policy?" and "how do refunds work?" as the same underlying question. That's where the real cost savings are, for high-traffic, repetitive workloads like support bots and internal search.

## The basic mechanism

1. Embed the incoming query.
2. Search a cache of previously answered queries by vector similarity.
3. If a match scores above a threshold, return the cached response instead of calling the model.

```python
def get_cached_or_generate(query: str, threshold: float = 0.92):
    query_vec = embed(query)
    match = cache_index.search(query_vec, top_k=1)

    if match and match.score >= threshold:
        record_cache_hit()
        return match.cached_response

    response = call_llm(query)
    cache_index.insert(query_vec, response, ttl=cache_ttl_for(query))
    record_cache_miss()
    return response
```

The **threshold** is the whole product decision squeezed into one number. Treat it that way, rather than picking 0.9 because it looked reasonable.

## The threshold is a correctness problem, not a tuning knob

**Set it too low**, and you'll serve a cached answer to a question that's only superficially similar.

"What's your refund policy for annual plans?" matching a cached answer about *monthly* plans is a wrong answer delivered with full confidence. That's worse than having no cache at all, because the user has no reason to doubt it.

**Set it too high**, and the cache barely fires. You've added latency and infrastructure for almost no savings.

There's no universal safe number. It depends on how distinct the questions in your domain are, and how costly a confident wrong answer would be.

**A practical safeguard:** for high-stakes answers, don't cache on similarity alone. Add a cheap second check. Do the key entities in the cached answer (plan names, dates, amounts) actually match the entities extracted from the new query? Only then serve the cache hit.

## Cache invalidation is the part nobody plans for

A cached answer is only valid as long as the facts behind it are. If the refund policy changes, every cached answer about refunds is now confidently wrong, until it expires.

Tie each cache entry's time-to-live (TTL) to how often its facts change, not to one global default:

- **Pricing and policy** answers need short TTLs, or explicit invalidation hooks tied to updates in your CMS or database.
- **Genuinely static** questions (how a feature works, conceptually) can be cached much longer.

| Query type | Suggested TTL strategy |
|---|---|
| Pricing, policy, inventory | Short TTL + explicit invalidation on source update |
| How-to / conceptual | Long TTL, safe to cache aggressively |
| Personalized (account-specific) | Do not semantic-cache across users |
| Time-sensitive ("what's new this week") | Very short TTL or exclude from cache entirely |

## Measure savings, not just hit rate

A high cache hit rate *feels* like a win. But the number that matters is **money saved**, against the cost of running the cache:

- embedding every query,
- maintaining the index,
- the latency the lookup adds on a miss.

For low-traffic applications, embedding every query can eat a big chunk of the savings. Semantic caching is most worth building for high-volume, repetitive workloads.

A support bot fielding thousands of daily variations on a few dozen real questions is the textbook case. A low-traffic internal tool with highly varied questions usually isn't.

## A real way this goes wrong

A team caches completions by embedding the user's question, and returning the nearest previous answer within a cosine similarity of 0.92.

- "Cancel my family plan" and "cancel my personal plan" collide, and a user gets the other flow's confirmation text.
- Prices change, but the cache keeps serving last week's quote, because nobody included the prompt version or the retrieval set in the cache key.

The hit rate looks fantastic. The refund tickets don't.

The root mistake is treating semantic closeness as equivalence. Either cache only on normalized intents you've classified as genuinely identical, or use exact keys built from the prompt, tools and document hashes. Use short TTLs on anything that could change money, policy or identity.

## When semantic caching is the wrong tool

- If questions are unique (coding, long documents, tool-using agents), hit rates will be noise, and you'll still pay for embeddings.
- For a FAQ, an exact-string cache is simpler and safer.
- Don't cache tool-using answers that depend on live account state.
- Don't use a loose similarity threshold to save a few cents in a high-stakes domain.
- If volume is low, the cache is just extra state to invalidate.

Turn it on when you have repeated, low-stakes prompts, and a versioned cache key that includes everything that could change the answer.
