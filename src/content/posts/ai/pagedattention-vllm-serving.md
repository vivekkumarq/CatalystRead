---
title: "PagedAttention: Treat the KV Cache Like a Virtual-Memory Problem"
slug: "pagedattention-vllm-serving"
description: "Kwon et al. (vLLM) allocate KV cache in pages, remap on the fly, and stop wasting giant contiguous buffers on every sequence. Throughput, sharing for prefixes, and the operational model of an LLM OS."
publishedAt: "2026-10-22"
category: "AI"
tags:
  - AI
  - Inference
  - Serving
  - Research
sources:
  - title: "Efficient Memory Management for Large Language Model Serving with PagedAttention"
    author: "Woosuk Kwon et al."
    publisher: "SOSP 2023"
    url: "https://arxiv.org/abs/2309.06180"
---

LLM serving runs out of **memory** even when compute is plentiful.

Each request's key/value (KV) cache grows with every token. Naive serving engines reserve one contiguous buffer, sized for the *maximum* length, for every slot. Most sequences are much shorter than the maximum, so you either fragment memory or over-reserve it, and end up admitting fewer requests at once.

Kwon and colleagues borrowed an idea from operating systems: **virtual memory**.

- Split the KV cache into fixed-size **pages** (blocks).
- Keep a **block table** for each sequence, saying where its pages are.
- Write an attention kernel that gathers keys and values from those pages.

That's **PagedAttention**. The **vLLM** system built around that kernel is how many teams actually serve open models.

The paper is systems research, not a new architecture. Transformers stay transformers. You get higher occupancy because reserved memory tracks the tokens actually *used*. Plus tricks like **sharing pages for identical prefixes**, such as the same system prompt across many users.

## Fragmentation was the silent capacity killer

If you reserve an 8k slot for a 2k prompt, you've paid 4× the KV memory. Multiply that by your batch size.

Paging lets each sequence grow as it needs to. The cost is indirection: attention kernels must understand block tables.

If your custom fused kernel assumes the KV cache is contiguous, you can't just drop paging in without a rewrite. That's why this landed as a whole engine (vLLM), not a two-line PyTorch change.

**Prefix sharing is a product feature hiding in the allocator.** Twenty concurrent chats with the same 1,000-token policy prompt shouldn't store twenty copies of those keys. Copy-on-write, when a user's suffix diverges, is the natural next step.

If all your prompts are unique, sharing won't save you anything. Paging still will.

## Scheduling is the other half of the paper

How you schedule each iteration, how you mix prefill with decoding, and how you batch requests of different lengths, decide your tokens per second.

PagedAttention makes mixed lengths less painful. It doesn't choose your service level. A prefill-heavy workload still needs a policy, so that one 32k prompt doesn't stall interactive decoding for everyone else.

Read about the whole system, not just the kernel diagram.

## An example: checking occupancy

You serve a 13B model on one 80 GB GPU.

- With contiguous, maximum-length reservation, you can admit 4 concurrent 8k chats.
- With paging, you admit 12 at the same 95th-percentile latency, because most chats are only 1 to 2k tokens long.

Then you add a 32k analysis job, and decoding latency spikes. The fix is a separate pool, or a cap on prefill length, not "more paging". **Memory managers don't replace admission control.**

## Common mistakes

- **Pages so small** that block-table overhead and inefficient gathering eat the gain.
- **Pages so large** that you've reinvented internal fragmentation.
- **Prefix cache entries that go stale** after a LoRA swap. Pages aren't keyed by *model* identity unless you make them so.
- **Assuming PagedAttention reduces attention compute.** It reduces wasted memory and improves batching.

## Invalidating the prefix cache

Shared prompt pages are a **cache**. Invalidate them whenever LoRA adapters, speculative draft models or tokenizer versions change.

A cache hit on a page computed with yesterday's adapter is a silent correctness bug, not a speed-up. Key the cache by `(model_id, adapter_id, prompt_hash)`.

Also size the pool for the *worst* decoding length you'll admit, not the average. Paging reduces waste, but it can't admit a 128k job on a GPU that can't hold 128k tokens of KV even for one user.

## What to take away

- Allocate the KV cache in pages with a block table. Stop reserving the maximum sequence length contiguously for every slot.
- Share prefix pages for repeated system prompts.
- Pair paging with an admission policy for long prefills.
- Adopt the serving engine as a whole. Don't half-port the kernel into a stack that only supports contiguous memory.
- Don't expect paging to fix a model that doesn't fit even at batch size 1.
