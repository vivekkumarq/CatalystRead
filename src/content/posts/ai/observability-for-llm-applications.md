---
title: "Observability for LLM Applications: Tracing, Tokens, and Feedback Loops"
slug: "observability-for-llm-applications"
description: "What to actually instrument in an LLM application beyond latency and error rate, and how to close the loop from production traffic to eval sets."
publishedAt: "2026-07-22"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Observability
  - LLMs
  - Tracing
trending: true
---

Traditional application observability (latency, error rate, throughput) tells you almost nothing useful about an LLM application's real health.

A request can return 200 OK in 400 ms with a confident, wrong or unhelpful answer, and none of your existing dashboards will show it. LLM observability needs a different set of signals, layered on top of the standard ones.

## Trace the whole chain, not just the model call

One user-facing response in a RAG or agent system might involve:

1. rewriting the query,
2. a retrieval call,
3. a rerank step,
4. one or more generation calls.

If you only log the final LLM call, you can't tell whether a bad answer came from bad retrieval, a bad rerank, or bad generation over good context.

Structure your traces so each step is a labelled **span**, with its own inputs, outputs and latency, nested under the overall request.

```python
with tracer.span("rag_request") as request_span:
    with tracer.span("retrieval") as span:
        chunks = retrieve(query)
        span.log(query=query, chunk_ids=[c.id for c in chunks], scores=[c.score for c in chunks])

    with tracer.span("rerank") as span:
        reranked = rerank(query, chunks)
        span.log(input_count=len(chunks), output_count=len(reranked))

    with tracer.span("generation") as span:
        response = generate(query, reranked)
        span.log(prompt_tokens=response.usage.input_tokens,
                  completion_tokens=response.usage.output_tokens,
                  model=response.model)
```

When a user reports a bad answer, this turns "the model was wrong" into a real root cause. Was the right chunk even retrieved? If so, did the model ignore it?

## Break down tokens and cost by feature, not just in total

A single "total tokens this month" number tells you your bill, not where the money's going.

Break token usage and cost down by feature, by prompt version, and ideally by customer or tenant, if your product serves many. That lets you answer questions like "did last week's new prompt version raise the cost per request?" or "which feature is really driving our LLM spend?", instead of finding out when the invoice arrives.

| Dimension | Why it matters |
|---|---|
| Per feature/endpoint | Identifies which product surface drives spend |
| Per prompt version | Catches cost regressions from prompt changes before they scale |
| Per model | Tracks impact of routing decisions and model upgrades |
| Cache hit rate (if applicable) | Separates real generation cost from cache-served responses |

## Feedback loops cover what eval sets can't

Offline evals catch failures you already know about. They can't catch what you haven't thought to test.

Production feedback surfaces the failures your eval set doesn't cover yet:

- **explicit** feedback, like thumbs up or down, and corrections,
- **implicit** feedback, like the user immediately rephrasing and asking again, abandoning the conversation, or manually reversing an agent's action.

The loop that actually improves quality over time:

1. Collect feedback.
2. Regularly sample and review the negative signals.
3. Feed confirmed failures back into the eval suite, so the same regression can't ship silently again.

## What to alert on

Alerting on slowest-request latency and 5xx errors is necessary, but not enough. Also alert on:

- **a sudden drop in average response length**, which often means truncated or degraded generation,
- **a spike in retries or fallback-path usage**,
- **a spike in the negative feedback rate** over a rolling window,
- **for agents, a spike in tasks hitting the maximum tool-call limit**, which usually means something upstream changed and the agent is thrashing.

None of these show up in standard infrastructure monitoring. All of them are cheap to compute once you're already logging structured traces.

## A real way this goes wrong

An LLM feature logs only the final answer and a thumbs-up. After a model upgrade, refund suggestions start leaving out the 14-day window.

Average latency doesn't change. Thumbs-up even goes *up*, because the answers are punchier. Nobody can see that `prompt_tokens` jumped, that retrieval returned a stale chunk, or that the tool schema failed and the model guessed.

A trace for each request, with the prompt version, retrieval IDs, tool inputs and outputs, token counts, cost, and an evaluation label on a sample, would have caught it within a day.

The root mistake is watching the chat bubble instead of the pipeline. User feedback arrives late and is biased. Traces plus targeted evals are how you debug.

## When heavy observability is the wrong tool

- Logging full prompts is the wrong default if they contain personal data and you have no redaction or retention policy.
- A distributed-tracing cathedral is overkill for a weekend prototype with 20 users. A structured log line may be enough.
- Don't build a custom LLM APM before you even have request IDs and versioned prompts.
- Observability doesn't replace product metrics. If the feature is "draft an email", measure how often drafts are sent and how much they're edited, not just BLEU against a judge.

Instrument the parts of the path that can silently change your answers.
