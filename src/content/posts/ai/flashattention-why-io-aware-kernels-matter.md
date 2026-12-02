---
title: "FlashAttention: Why IO-Aware Kernels Matter More Than Another 2% BLEU"
slug: "flashattention-why-io-aware-kernels-matter"
description: "Dao et al. showed that attention was memory-bound, not math-bound. Here is the IO story and what it changed for long-context training."
publishedAt: "2026-07-28"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Performance
  - Transformers
  - GPUs
sources:
  - title: "FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness"
    author: "Tri Dao, Daniel Y. Fu, Stefano Ermon, Atri Rudra, Christopher Ré"
    publisher: "NeurIPS 2022"
    url: "https://arxiv.org/abs/2205.14135"
---

Standard attention builds a full `N × N` matrix of scores, and stores it in the GPU's high-bandwidth memory (**HBM**). For a 4k-token context that matrix is already huge. At 16k, it starts to dominate memory, and the kernel spends its time waiting for data to load, not doing maths.

**FlashAttention**'s claim is blunt: the naive algorithm is **IO-bound**, limited by moving data rather than computing. If you fuse the softmax into the same kernel, and never write the full matrix to HBM, you get **exact** attention (not an approximation) that's both faster and uses less memory.

That's why long-context training became practical on the same chips, and why almost every serious training stack now ships a FlashAttention-style kernel (or a vendor equivalent), instead of a naive PyTorch `matmul + softmax + matmul`.

## Tiling, online softmax and exactness

The kernel:

1. loads blocks of Q, K and V into the GPU's small, fast on-chip memory (SRAM),
2. computes one block of scores,
3. updates the output step by step, using an **online softmax** that keeps a running maximum and a running sum.

Softmax is numerically sensitive to the maximum value, so this has to be done carefully. It isn't "just loop over tiles". The paper's contribution is showing you can do it without changing the mathematical result.

**Approximate attention** methods (Linformer, Performer, sparse patterns) tried to avoid the quadratic cost by changing the *function*. FlashAttention kept the function, and changed the **memory traffic**.

For many real sequence lengths, that was the better trade. You still pay quadratic compute, but you stop paying quadratic writes to HBM.

## What to bring to a design review

- **If someone says "we can't do 32k context, attention is O(n²) FLOPs"**, ask whether they're actually running out of memory on the score matrix first. Memory is often the real limit, before FLOPs.
- **If someone proposes a new approximate attention for a 2k-context coding model**, ask for a kernel-level profile. You may already be compute-bound, and approximation would only hurt quality.
- **Training and inference are different shapes.** Inference decoding is often limited by the memory bandwidth of the **KV cache**. That's a related, but not identical, IO story (FlashDecoding, paged attention, GQA). Don't cite FlashAttention as if it solved decoding.

The paper is a reminder that "the algorithm" and "the algorithm as it actually hits the memory hierarchy" are different things. In GPU-era ML, the second is often what decides whether the first can ship.

## An example: profiling it

Profile naive attention against FlashAttention on an 8k sequence, batch size 2, hidden size 1024.

NVIDIA Nsight, or a simple CUDA memory snapshot, shows the naive version allocating a multi-gigabyte scores tensor. FlashAttention keeps that layer's activations close to the expected `O(N)` range. Step time drops, even though the FLOP count is similar.

Record both step time and peak allocated memory in your experiment log. Then a later "optimization" that brings the full matrix back will be obvious.

When you enable a vendor kernel, **pin the versions**. A silent fallback to plain maths attention, on an unsupported head dimension, looks like a performance regression in your app, not a kernel problem.

## Common mistakes

- **Assuming FlashAttention changed the complexity class.** It's still quadratic compute.
- **Numerical edge cases** in mixed-precision softmax with extreme score ranges.
- **Custom masks the kernel doesn't support**, which silently fall back to a slow path.
- **Sequence packing where padding tokens still take part**, because the mask was never passed to the fused kernel.
- **Expecting decoding speed to double.** Decoding is limited by KV-cache bandwidth, and someone "turning on FlashAttention" won't fix that.
- **Compiling for one GPU architecture and running on another**, which silently uses a worse kernel.

## A real way this goes wrong

- An inference stack enables a new attention kernel on GPUs without the needed tensor-core path. It silently falls back to a memory-hungry implementation, and runs out of memory at 8k context, after a "successful" deploy.
- Another team copies a fused kernel into a training job with custom masking, and gets wrong gradients on padded tokens because the mask wasn't plumbed through. The loss still goes down, but some positions are systematically ignored.

The root mistake is treating FlashAttention as a compiler switch with no golden test. Before celebrating the memory savings, compare logits, and a short training step, against a reference attention on padded, packed and variable-length batches.

## When this is the wrong lever

- **Tiny sequences** (a few hundred tokens) may already be compute-bound, so fusion helps less.
- **Contexts of a million tokens** may still need approximate attention, if you can't pay quadratic FLOPs.
- It doesn't replace architecture choices (GQA, sliding windows) for memory at extreme lengths.
- **CPU inference and small edge NPUs** need different kernels.
- If you're limited by network all-reduce, or a CPU runtime, this won't help.
- It won't fix a 100k-token prompt you shouldn't be sending.
- If you call a hosted API, you don't choose the kernel anyway.
- Don't swap vendor kernels every week on a production trainer without numerical checks.

If you can't measure HBM traffic, don't argue from the paper's title. Measure bytes and time. Use fused attention when you own the GPU path, have tests, and context length is genuinely the memory bottleneck.

## Checklist

- Before proposing approximations, measure whether you're out of memory on the score matrix or out of FLOPs.
- Masks and packing are actually used by the fused kernel.
- Decoding and KV-cache IO are discussed separately from training attention.
- The kernel's architecture matches your GPU, and any fallbacks show up in profiles.
