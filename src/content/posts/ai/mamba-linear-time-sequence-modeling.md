---
title: "Mamba: Linear-Time Sequence Mixing With Selective State Spaces"
slug: "mamba-linear-time-sequence-modeling"
description: "Gu and Dao replace attention's quadratic mixing with a selective SSM that filters information as a function of the input. When linear time is the point, and when you still want a transformer."
publishedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Architecture
  - Sequence Models
  - Research
sources:
  - title: "Mamba: Linear-Time Sequence Modeling with Selective State Spaces"
    author: "Albert Gu, Tri Dao"
    publisher: "arXiv 2023"
    url: "https://arxiv.org/abs/2312.00752"
---

Self-attention compares every pair of tokens. Its compute and memory grow **quadratically** with sequence length.

**Structured state-space models (SSMs)** offered mixing that grows only **linearly**. But they often lagged behind on language, which is discrete and packed with information.

**Mamba**, from Gu and Dao, adds **selectivity**. The SSM settings that decide what to remember and what to forget become functions of the *current input*. So the model can ignore noise tokens, and hold on to a token that matters 20,000 steps later.

They pair that with a **hardware-aware parallel scan**, so training doesn't run as a slow, step-by-step RNN.

The pitch to engineers: long context at linear cost, with results on language and genomics that made people take SSMs seriously again.

The pitch is *not* "attention is dead". Hybrid stacks (attention every N layers, Mamba elsewhere) appeared quickly, because some tasks that look things up within the context benefit from a few global lookups.

## Selectivity is the modelling claim

Earlier SSMs were **linear time-invariant (LTI)**: they used the same dynamics for every token. Language isn't like that. A delimiter should reset things. A rare name should persist.

Making certain parameters (B, C, or the step size) depend on the input is how Mamba gets that behaviour. If you implement an SSM *without* selectivity and quote Mamba's numbers, you've actually implemented S4-style mixing. Read the ablation.

**The scan kernel is the systems claim.** A model that's linear in theory, but runs as a slow Python loop, loses to FlashAttention. Mamba is as much a fused-kernel paper as an architecture paper. Porting it to a new accelerator is a project.

## Where transformers still win easily

- Copying a "needle" from the middle of the context.
- Some kinds of associative recall.
- The whole mature ecosystem of serving optimizations: PagedAttention, GQA, speculative decoding.

Mamba's decoding is recurrent, and cache-friendly in a different way: a fixed **state size**, instead of a growing **KV cache**.

Re-benchmark at *your* length, on *your* hardware. A 2,000-token chatbot may not care. A model over a million tokens of logs might.

## An example: a long-trace task

You need to classify a 64,000-token trace.

- A transformer's attention runs out of memory, or crawls.
- Mamba trains.

Then you add a probe: "find the config flag in the middle". Mamba falls behind a hybrid with a small window of attention.

So you ship the hybrid. That's a successful use of the paper: linear mixing by default, with attention as a spice.

## Common mistakes

- **Numerical problems in the scan** with mixed precision, without the authors' kernel.
- **Comparing a Mamba trained on fewer tokens** against a transformer trained to Chinchilla-optimal length.
- **Assuming linear time means constant time.** Linear in a million tokens is still huge.
- **Drop-in replacing every attention layer** in a pretrained transformer, without retraining.

## State size versus context length

An SSM carries a **fixed-size state** per channel, whatever the sequence length. That's the key contrast with a KV cache, which grows forever during decoding.

That state has to be wide enough to hold whatever your task needs to remember. If you shrink it to look cheap, and then fail a copying probe, you haven't proven linear models can't copy. You've proven the state is a bandwidth bottleneck.

Log the state bytes per token against the KV bytes per token, at your target length. The crossover is where Mamba-style mixing starts to win on memory, even before the kernels shine.

## What to take away

- Use input-dependent SSM dynamics when you need linear-time mixing that can still choose to ignore or keep tokens.
- Budget for a real scan kernel. The maths without the kernel is a prototype.
- Mix in attention if your evaluation includes associative recall over long ranges.
- Re-measure serving costs. SSM state and KV cache have different operational profiles.
- Keep transformers when an 8k context and a mature serving engine already meet your service level.
