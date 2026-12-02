---
title: "Grouped-Query Attention: Cut KV Heads Without Going All the Way to One"
slug: "grouped-query-attention"
description: "Ainslie et al. interpolate between multi-head and multi-query attention by sharing key/value heads across groups of queries. The serving win, the quality trade, and how to uptrain an MHA checkpoint."
publishedAt: "2026-10-19"
category: "AI"
tags:
  - AI
  - Transformers
  - Inference
  - Research
sources:
  - title: "GQA: Training Generalized Multi-Query Transformer Models from Multi-Head Checkpoints"
    author: "Joshua Ainslie, James Lee-Thorp, Michiel de Jong, Yury Zemlyanskiy, Federico Lebrón, Sumit Sanghai"
    publisher: "arXiv 2023"
    url: "https://arxiv.org/abs/2305.13245"
---

In standard **multi-head attention (MHA)**, every query head has its own key and value projection. During decoding, that means a large **KV cache**: keys and values stored for every head, in every layer, for every token.

**Multi-query attention (MQA)** shares a *single* key/value head across all the query heads. That shrinks the cache dramatically, sometimes at a cost in quality.

**Grouped-query attention (GQA)**, from Ainslie and colleagues, sits in between. It divides the query heads into **groups**, with one key/value pair per group.

The paper shows you can get close to MHA quality with memory closer to MQA. It also gives a way to **uptrain** an existing MHA checkpoint into GQA, instead of training from scratch.

If you serve long-context LLMs, this paper is why your config has `num_kv_heads` as a separate number from `num_attention_heads`.

## The cache is the product

**Prefill** (processing the prompt) can still be compute-heavy. But **decoding** is often limited by memory bandwidth, because the KV cache is reloaded for every new token.

Fewer KV heads means fewer bytes moved. GQA isn't a new scoring function. It's a way of sharing K and V.

Quality depends on whether those shared heads can still cover the roles the separate MHA heads had learned:

- **Too few groups**, and you drift towards MQA's failures, where some tasks get worse.
- **Too many groups**, and you've saved nothing.

**The uptraining recipe matters** if you already have MHA weights. Merge the K/V heads (for example, by mean-pooling them), then run a short continued training. That's far cheaper than a new pretraining run.

If you skip the uptraining and just average the heads at export time, expect a silent drop in evaluation scores. The paper is a *conversion method*, not only an architecture.

## How it combines with other serving tricks

GQA stacks with RoPE, with FlashAttention-style kernels, and with paged KV caches.

- It doesn't replace quantization.
- It doesn't fix quadratic prefill if you still build a huge QK^T matrix without a fused kernel.

Pick your bottleneck. If GPU memory is dominated by the KV cache at 32k context, GQA belongs on your shortlist. If you're at 2k context and compute-bound on a huge batch, the win shrinks.

## An example: choosing the groups

A model with 32 query heads:

- **MHA**: 32 KV heads.
- **MQA**: 1 KV head.
- **GQA with 8 groups**: 4 query heads share each KV head.

Measure an MMLU-style benchmark, a long-context "needle in a haystack" test, and the cache size in GB at 16k context.

- If the needle test drops but MMLU doesn't, you gave retrieval-in-context too few KV heads. Add more groups.
- If both are flat and the cache is still huge, look at quantization and paging next.

Don't change GQA, the RoPE theta and the context length all on the same day.

## Common mistakes

- **Export bugs**: repeating the wrong KV head across a group, or an off-by-one in the reshape.
- **Uptraining too briefly** after converting a well-trained MHA model.
- **Comparing a GQA 7B with an MHA 7B** that were trained on different numbers of tokens.
- **Assuming GQA helps encoder-only BERT serving** in the same way. The decode-time KV cache is a story about autoregressive generation.

## Kernel and shape contracts

GQA only pays off if the attention kernel actually *groups* the keys and values.

If PyTorch's `repeat_interleave` expands the KV back to full MHA shapes before a dense kernel, you can erase the memory saving entirely, and still look "correct" on a toy test.

Check the cache tensor: in the stored layout, `num_kv_heads` should be smaller than `num_heads`.

When exporting to ONNX or a custom runtime, add a unit test proving that a model with 32 heads and 8 KV heads can't be loaded into a graph expecting 32 KV heads. Most serving bugs in this family are shape contracts, not maths.

## What to take away

- Set the number of query heads separately from the number of KV heads, and tune the groups against cache size and quality.
- Convert MHA checkpoints with a proper uptraining step, not a one-off average at inference time.
- Measure long-context tasks, not just short multiple-choice questions.
- Combine GQA with paging and fused attention. It isn't a standalone miracle.
- Don't go all the way to MQA by default if you have room for a few KV heads and a sensitive evaluation.
