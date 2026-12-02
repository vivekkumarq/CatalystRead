---
title: "The Cost Model of LLM Features: Estimating and Controlling Spend"
slug: "the-cost-model-of-llm-features"
description: "A framework for estimating LLM feature costs before shipping and the concrete levers that control spend once traffic scales beyond a prototype."
publishedAt: "2026-08-07"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Cost Optimization
  - LLMs
  - Inference
---

What an LLM feature costs as a prototype tells you almost nothing about what it'll cost in production, because different things drive the two.

- A **prototype's** cost is driven by whichever model you happened to pick.
- A **production feature's** cost is driven by how many tokens each request really uses, how often it's called, and whether anyone put a ceiling on either.

That second part is usually where the surprise invoice comes from.

## Build the cost model before you ship, not after the bill

The estimate needs three inputs:

1. average **input tokens** per request,
2. average **output tokens** per request,
3. expected **call volume**.

Teams consistently underestimate input tokens, because they forget everything in the prompt beyond the user's actual message:

- system instructions,
- few-shot examples,
- retrieved context,
- conversation history.

A RAG feature with five retrieved chunks of 400 tokens each has already spent 2,000 tokens before the user's question, or the answer.

```python
def estimate_monthly_cost(
    requests_per_day: int,
    avg_input_tokens: int,
    avg_output_tokens: int,
    input_price_per_mtok: float,
    output_price_per_mtok: float,
) -> float:
    daily_input_cost = requests_per_day * avg_input_tokens / 1_000_000 * input_price_per_mtok
    daily_output_cost = requests_per_day * avg_output_tokens / 1_000_000 * output_price_per_mtok
    return (daily_input_cost + daily_output_cost) * 30
```

Run this with realistic numbers, including the RAG context, the conversation history and the system prompt, not just the message the user sees. The gap between the naive estimate and the real one is usually the whole story.

## Output tokens cost more, and you control them more

Most providers charge more per output token than per input token. Output length is also the thing you control most directly.

A prompt that asks for a two-sentence answer, and gets one, costs a fraction of one that rambles for a paragraph when a sentence would do.

Explicit length instructions in the prompt, plus a `max_tokens` cap as a hard backstop, are the cheapest cost lever there is. Most teams underuse it, because it feels like a product decision rather than an infrastructure one. It's both.

## After that, routing is the biggest lever

Not every request needs the most capable model available. A common, effective pattern is to **route by task difficulty**:

- a smaller, cheaper model for classification, extraction and simple lookups,
- the larger model only for genuinely hard reasoning, or high-stakes generation.

| Task type | Reasonable routing choice |
|---|---|
| Intent classification, routing | Small/fast model |
| Simple extraction, formatting | Small/fast model |
| Multi-step reasoning, complex synthesis | Larger model |
| High-stakes user-facing generation | Larger model, worth the cost |

The routing decision itself can be a small model call, or even a non-LLM classifier. So deciding costs a fraction of what running everything through the largest model would.

## Caching adds to routing

- **Prompt caching** reuses the processed form of a fixed prefix (system instructions, few-shot examples) across requests that share it. For any feature with a stable prefix and high volume, it cuts input cost, often a lot.
- **Semantic caching** of whole responses helps further, for repetitive questions.

Neither replaces the other. Prompt caching helps *every* call that shares a prefix, whether or not the question is a repeat. Semantic caching skips the call entirely when the question is a near-duplicate of one already answered.

## Set a budget that's actually enforced

The last piece stops a bug from turning into a financial incident: an infinite retry loop, a runaway agent, or a scraper hammering your endpoint.

- per-user and per-feature rate limits,
- a hard `max_tokens` on every call,
- a circuit breaker that halts a feature when its hourly spend crosses an anomaly threshold.

These are cheap to build, and they turn a potential five-figure mistake into a contained, alertable one.

Cost control for LLM features isn't a one-time estimate. It's the same operational discipline as any other resource whose per-unit cost scales with traffic, and it needs the same guardrails.

## A real way this goes wrong

A product estimates its cost as `requests * $0.002`, a figure from a blog post. Real traffic has:

- 8k-token RAG prompts,
- 15% retries,
- a judge model on every call,
- image tokens on 20% of requests.

The invoice comes in at 12× the spreadsheet. Finance cuts the feature, instead of the hidden second model.

Another team offers unlimited chat because "tokens are cheap", and then one tenant pastes in logs.

The root mistake is incomplete unit economics. Count prompt, completion, cached, embedding, moderation, retry and production-eval tokens separately. Set a budget per tenant, log the cost per *successful user outcome* (not per request), and make retries and judge models first-class line items.

## When a cost model is the wrong tool

- A full FinOps dashboard is premature before you have a single working workflow.
- Don't shrink the model to save pennies while retrieval fetches megabytes.
- Don't use list prices without your real discount and cache hit rate.
- If the feature is rare and high-value (like fraud review), spend on quality rather than shaving tokens.

Cost models are for features that will run at volume, or that can be abused. They're not a reason to skip evals.
