---
title: "Multi-Query Attention: One Key/Value Head, Many Queries, Smaller Decode Cache"
slug: "multi-query-attention-shazeer"
description: "Shazeer 2019 shared keys and values across attention heads to speed autoregressive inference. The quality trade versus full multi-head, and why GQA later filled the gap."
publishedAt: "2026-10-23"
category: "AI"
tags:
  - AI
  - Transformers
  - Inference
  - Research
sources:
  - title: "Fast Transformer Decoding: One Write-Head is All You Need"
    author: "Noam Shazeer"
    publisher: "arXiv 2019"
    url: "https://arxiv.org/abs/1911.02150"
---

When a transformer decodes, it reloads the keys and values of all past tokens at every step. Multi-head attention multiplies that memory traffic by the number of heads.

**Multi-query attention (MQA)**, from Shazeer, keeps several **query** heads, but just **one key head and one value head** per layer. The attention scores still get several different query "views", all looking at the same K/V stream.

The KV cache shrinks by roughly the number of heads, and step-by-step decoding gets faster when memory is the bottleneck.

It's a 2019 inference paper that quietly became the default in some large decoder stacks in 2023 and 2024, and was then generalized by grouped-query attention (GQA). If you only learned attention from Vaswani and colleagues, MQA is the first big fork of the attention block motivated by serving.

## Why quality can change

The heads in MHA aren't decorative. They can specialize. Forcing them to share K and V reduces that specialization.

Shazeer reported speed-ups with limited quality loss on the translation-style setups in the paper. That's not a blanket "MQA is free". Later LLM work sometimes saw drops on tasks that seem to need diverse keys.

If you convert a trained MHA model to MQA by averaging the heads, and serve it straight away, you're running an untested architecture. Train with MQA, or uptrain after converting, then evaluate.

The "one write-head" idea in the title is about the incremental update: for each new token, you write a smaller chunk of K/V. Prefill still processes whole sequences. MQA is a decoding story first.

## How it relates to grouped-query attention

GQA is MQA with **more than one** KV head. If MQA hurts your "needle in a haystack" evaluation, add groups before going all the way back to full MHA.

Shazeer's paper is still the right citation for the cache analysis and the original trick. GQA is the dial in between.

## An example: an ablation

Train the same 1B decoder from scratch with MHA and with MQA, matching FLOPs as closely as you can. Measure two things:

- translation quality or language-model cross-entropy,
- tokens per second at batch size 1, with a long prefix.

If cross-entropy is within a hair and tokens per second jumps, MQA wins for that product. If cross-entropy jumps, try GQA with 4 KV heads.

Don't publish only the speed-up.

## Common mistakes

- **Implementing a single *query* head.** That isn't MQA. It's just tiny attention.
- **Broadcasting K/V across query heads wrongly** in a fused kernel.
- **Serving MQA weights with an MHA graph**, causing shape errors or silent repetition.
- **Expecting MQA to speed up training of bidirectional encoders** in the same way. The cache argument is about autoregressive decoding.

## Retrofitting versus training with MQA

Training with MQA from scratch is the clean experiment in the paper. Retrofitting a finished MHA LLM by averaging its K/V heads is a deployment hack.

If you must retrofit, run a short uptraining (the GQA paper is the better citation for that conversion), and evaluate long-context tasks.

MQA's bandwidth maths still explains why decoding traces show HBM saturation on models with many fat heads. Use that maths to decide whether you're actually memory-bound before rewriting attention.

**When profiling, separate prefill from decoding.** MQA's win is in decoding bytes. A benchmark that only measures training step time misses the point of the 2019 paper, and you'll keep full MHA in a latency-sensitive chat stack for no reason.

## What to take away

- When decoding bandwidth is the limit, share K/V across query heads.
- Train or uptrain. Don't average MHA heads at export time and hope.
- Treat MQA as the extreme point, and GQA as the compromise.
- Benchmark long decoding at batch size 1, not just training tokens per second.
- Avoid MQA if your evaluation is sensitive and you can afford more KV heads.
