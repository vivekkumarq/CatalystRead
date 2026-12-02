---
title: "RoPE: Rotary Position Embeddings That Travel Better Than Absolute Vectors"
slug: "rotary-positional-embeddings-rope"
description: "Su et al. rotate query and key pairs by an angle that depends on position, encoding relative offset in the dot product. Why LLaMA-style models adopted it, and what breaks at lengths you did not train."
publishedAt: "2026-10-20"
category: "AI"
tags:
  - AI
  - Transformers
  - Architecture
  - Research
sources:
  - title: "RoFormer: Enhanced Transformer with Rotary Position Embedding"
    author: "Jianlin Su, Yu Lu, Shengfeng Pan, Ahmed Murtadha, Bo Wen, Yunfeng Liu"
    publisher: "arXiv 2021"
    url: "https://arxiv.org/abs/2104.09864"
---

**Absolute positional embeddings** add a learned vector `p_i` to the token at position `i`. That works, until you care about the *relative* distance between tokens, or want sequences longer than the trained table.

**Rotary position embeddings (RoPE)**, from Su and colleagues, do something different. They **rotate** pairs of dimensions in the query and key vectors, by an angle that depends on position. As a result, the inner product `q_i^T k_j` depends on `i - j`: how far apart the two tokens are.

Su and colleagues introduced this in RoFormer, and argued that it gives the model a built-in sense of relative position, without a full relative-attention implementation.

Decoder-only LLMs from LLaMA onwards made RoPE the default.

If you implement attention and "forget positions", or you add absolute embeddings **and** RoPE, you'll be debugging for a week. Pick one scheme, and document the theta base.

## What actually gets rotated

- In the original formulation, **values aren't rotated**. The scores come from the rotated Q and K.
- Dimensions are rotated in **pairs**.
- The rotation frequency uses a **base** (often 10,000), which controls how quickly the high-frequency pairs wrap around. That base is a hyperparameter.

Changing the base at inference time to stretch the context (NTK-aware scaling, YaRN and similar) is a later trick. The 2021 paper is the encoding, not a complete long-context product.

Because the relative structure lives in the dot product, extrapolating to longer sequences behaves *better* than with a learned absolute table. But it isn't infinite. Attention still saturates, and kernels still cost O(n²) unless you change them. RoPE isn't a complexity paper.

## How it interacts with caching

The KV cache stores keys after they've been rotated for their positions. (Alternatively, you store them unrotated and rotate on the fly. That's an implementation choice.)

**An off-by-one in position indices is the classic bug.** Every token attends as if it were shifted by one, and the loss looks merely "a bit worse" instead of crashing.

Write a unit test: two tokens, a known rotation, and a known score.

## An example: serving longer than you trained

You train at 2,048 tokens with base 10,000, then serve at 8,192 with no interpolation. Quality falls on the far-away tokens, and needle-in-a-haystack tests fail.

So you try linear interpolation of positions, or a new base. Each method needs an evaluation at the target length, not a blog screenshot.

RoPE made this kind of research possible, because there's a continuous angle to adjust. With learned absolute embeddings, you'd need a new table, and usually a fine-tune.

## Common mistakes

- **Applying RoPE to the values, or to the feed-forward network.**
- **Mixing up degrees and radians, or pairing the wrong dimensions**, after rewriting a fused kernel.
- **Changing sequence packing**, so positions reset in the wrong places inside a packed batch.
- **Citing RoPE as the reason you can do a million tokens of context**, without the kernels and training recipe for that length.

## Long-context recipes are separate papers

NTK-aware scaling, YaRN and position interpolation aren't in the 2021 RoFormer write-up. They're later patches on the same rotation.

If you change `rope_theta` at serving time without any fine-tuning, evaluate retrieval from the middle of the context, not just perplexity on a sliding window. Perplexity can look fine while the model can't actually use token 12,000.

RoPE made these patches possible. It didn't finish them.

## What to take away

- Prefer rotary Q and K when you want relative-position structure, and a path to longer contexts.
- Unit-test position indices against the cache.
- Treat theta (the base) as part of the checkpoint's identity.
- Evaluate at the length you actually serve. Training length isn't a licence.
- Don't stack absolute embeddings on top of RoPE "for safety".
