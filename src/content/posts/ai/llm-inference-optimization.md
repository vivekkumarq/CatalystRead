---
title: "LLM Inference Optimization: Batching, KV Cache, and Speculative Decoding"
slug: "llm-inference-optimization"
description: "The core techniques that make LLM inference fast and affordable at scale: batching, KV cache management, and speculative decoding explained."
publishedAt: "2026-07-14"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Inference
  - LLMs
  - Performance
---

Serving an LLM efficiently is a different engineering problem from training one. It's dominated by a fact that surprises people coming from ordinary web services: **for most of the time it spends writing a response, generation is limited by memory bandwidth, not by compute.**

Understanding why changes what you optimize.

```flow
{
 "title": "Batching and the KV cache",
 "metrics": [
  "Tokens / s"
 ],
 "nodes": {
  "users": "👥 Requests@0,50",
  "sched": "⏳ Scheduler@36,50",
  "gpu": "🖥️ GPU@72,50",
  "kv": "🧠 KV cache@100,92"
 },
 "steps": [
  {
   "t": "One at a time",
   "tag": "problem",
   "s": "Serving one request at a time leaves the GPU mostly idle, waiting on memory.",
   "go": [
    [
     "users>sched"
    ],
    [
     "sched>gpu: 1 request"
    ]
   ],
   "m": {
    "Tokens / s": "!40"
   }
  },
  {
   "t": "Batch them",
   "tag": "fix",
   "s": "Group many requests into one forward pass. With continuous batching, new ones join as others finish.",
   "go": [
    [
     "sched>gpu: batch of 32"
    ]
   ],
   "m": {
    "Tokens / s": "+900"
   }
  },
  {
   "t": "Don't redo the past",
   "tag": "idea",
   "s": "Each new token needs attention over all earlier tokens. The **KV cache** keeps their keys and values so they aren't recomputed every step.",
   "go": [
    [
     "gpu>kv: store K, V"
    ],
    [
     "kv>gpu: reuse"
    ]
   ]
  },
  {
   "t": "Memory is the limit",
   "tag": "result",
   "s": "The KV cache grows with context length and batch size, so GPU memory decides how many users you can serve at once.",
   "note": {
    "kv": "!fills memory"
   },
   "k": "Throughput comes from batching; latency per token comes from caching."
  }
 ]
}
```

## Why generation is limited by memory

To produce each output token, the GPU has to read the model's **entire set of weights** (plus the growing key-value cache) from memory. But it does relatively little computation per token, compared with all that data movement.

That's why **batching**, generating tokens for many requests together, gives such huge throughput gains. The weights are read from memory once, and reused for every request in the batch, spreading the expensive part over more useful work.

A single request with no batching leaves most of the GPU's compute sitting idle, waiting on memory.

## Continuous batching fixes the naive kind

**Naive batching** groups requests that arrive together, then waits for the whole batch to finish before starting the next.

But requests finish at different lengths. Short ones sit idle, waiting for the longest, wasting GPU slots they could have freed.

**Continuous** (or "in-flight") batching adds a new request into the running batch as soon as any slot frees up, instead of batching at fixed intervals.

```text
Naive batching:     [A B C D] wait-for-slowest [E F G H] wait-for-slowest ...
Continuous batching: [A B C D] -> C finishes -> [A B E D] -> B finishes -> [A F E D] -> ...
```

This is the single biggest lever most inference-serving frameworks (vLLM, TensorRT-LLM and similar) apply. It's largely why self-hosted serving throughput improved so much once those frameworks matured. The model didn't change. The scheduling did.

## The KV cache: the memory cost of not recomputing attention

The **key-value (KV) cache** stores the attention keys and values for every token already generated. That way, the model doesn't recompute attention over the whole sequence from scratch for each new token.

It's essential for speed, but expensive in memory. It grows linearly with sequence length and batch size. For long-context workloads, it's often the real limit on how many requests a GPU can serve at once, more than the model weights themselves.

```python
# Rough KV cache size per request (conceptual)
kv_cache_bytes = (
    2  # keys and values
    * num_layers
    * num_heads
    * head_dim
    * sequence_length
    * bytes_per_param  # 2 for fp16
)
```

Two techniques help:

- **Paged attention** manages the KV cache in fixed-size blocks, instead of one contiguous chunk, much like an operating system manages virtual memory. It reduces fragmentation, so a server can fit more requests into the same GPU memory.
- **Grouped-query attention** is an architecture choice made at training time. Several query heads share each key/value head, which directly shrinks the KV cache.

## Speculative decoding: extra compute for lower latency

**Speculative decoding** uses a small, fast "draft" model to propose several tokens ahead. The full model then checks them all in a single forward pass, accepting the ones that match what it would have produced, and falling back to normal generation where they differ.

Checking several tokens at once is cheap compared with generating them one by one. So this can noticeably cut latency when the draft model's guesses are often right, which happens more with predictable text (code, structured output) than with creative writing.

## What to tune, roughly in priority order

| Lever | Effect |
|---|---|
| Continuous batching | Biggest throughput win, minimal quality trade-off |
| KV cache memory management (paged attention) | More concurrent requests per GPU |
| Quantization | Smaller memory footprint, some quality trade-off: see quantization specifically |
| Speculative decoding | Lower latency on predictable content, extra engineering complexity |

For most teams that aren't building their own inference stack from scratch, the practical takeaway is: choose a serving framework that already does continuous batching and KV cache management well, rather than hand-rolling these optimizations.

## A real way this goes wrong

- A chat service turns on continuous batching and a large KV cache on one GPU. Median latency looks great, until a few users paste in novels. Their long sequences pin cache memory, the batch size collapses, and everyone else's slowest requests explode.
- Speculative decoding is switched on with a draft model trained on a different domain. Most guesses get rejected, so you pay for the draft without any speed-up.
- Another team quantizes the weights to 4-bit but keeps the KV cache in fp16, then runs out of memory on context lengths that used to fit.

The root mistake is optimizing one kernel metric in isolation. Cap the maximum sequence length per request, isolate heavy jobs, measure tokens per second on a realistic mix of short and long prompts, and treat the KV cache as a first-class capacity budget.

## When inference optimization is the wrong focus

- If you get a few requests a minute, buy a bigger instance or use an API. Custom batching kernels won't pay back.
- Speculative decoding doesn't help when the draft is inaccurate, or the sequences are tiny.
- Quantization is wrong if evaluations show failures on numbers or code, and you have no quality gate.
- Don't chase FlashAttention versions while your prompt still includes a 200,000-token dump.

Inference optimization is for a hot path with a cost or latency target, not a weekend refactor of a prototype that doesn't even have evaluations yet.
