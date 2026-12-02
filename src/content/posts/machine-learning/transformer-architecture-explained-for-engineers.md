---
title: "The Transformer Architecture, Explained for Engineers"
slug: "transformer-architecture-explained-for-engineers"
description: "A practical walkthrough of self-attention, multi-head attention, and positional encoding for engineers who need to reason about transformers, not just use them."
publishedAt: "2026-03-02"
updatedAt: "2026-09-12"
category: "Machine Learning"
tags:
  - Machine Learning
  - Deep Learning
  - Transformers
  - NLP
trending: true
sources:
  - title: "Attention Is All You Need"
    author: "Ashish Vaswani, Noam Shazeer, Niki Parmar, Jakob Uszkoreit, Llion Jones, Aidan N. Gomez, Łukasz Kaiser, Illia Polosukhin"
    publisher: "NeurIPS 2017"
    url: "https://arxiv.org/abs/1706.03762"
---

Every modern language model you've used, from code completion to translation, is built on one core idea from 2017: **replace recurrence with attention**.

Once you understand why that trade worked, the rest of the architecture stops feeling like magic. It starts to feel like an engineering decision you'd have made too, given the same constraints.

## The problem with recurrent models

RNNs and LSTMs process a sequence one token at a time, carrying a hidden state forward. That creates two problems:

1. **It's sequential.** You can't compute step 50 until step 49 is done. On modern hardware, with thousands of parallel cores sitting idle, that's a bad trade.
2. **Early information fades.** Information from early tokens has to survive dozens of hidden-state updates to influence a decision late in the sequence, and in practice it degrades.

Transformers solve both at once. Every token attends directly to every other token, in a single matrix multiplication, with no sequential bottleneck.

## How self-attention works

For each token, you compute three vectors, each through its own learned linear projection of the token's embedding:

- a **query (Q)**: what this token is looking for,
- a **key (K)**: what this token offers,
- a **value (V)**: the content it passes on.

The attention score between token i and token j is the dot product of i's query and j's key, scaled, then passed through softmax. The output is a weighted mix of the values.

```python
import numpy as np

def self_attention(X, Wq, Wk, Wv):
    Q = X @ Wq
    K = X @ Wk
    V = X @ Wv
    d_k = K.shape[-1]
    scores = Q @ K.T / np.sqrt(d_k)
    weights = np.exp(scores) / np.exp(scores).sum(axis=-1, keepdims=True)
    return weights @ V
```

**Dividing by `sqrt(d_k)`** matters more than it looks. Without it, dot products grow large as the number of dimensions increases. Softmax then saturates, and gradients vanish. It's an easy detail to skip when writing your own implementation, and then wonder why training stalls.

## Why several heads instead of one

A single attention head learns one idea of "relatedness". **Multi-head attention** runs several smaller attention operations in parallel, each with its own Q, K and V projections, then joins and projects the results.

In practice, different heads specialize. Some track grammar, some track which words refer to the same thing, others mostly look at neighbouring tokens. You get this specialization for free from gradient descent. Nobody assigns roles to the heads by hand.

## Positional encoding: attention has no sense of order

Self-attention treats its input as a **set**, not a sequence. Swap two tokens, and the attention between all the other pairs is unchanged. That's a problem for language, where word order carries meaning.

The fix is to add position information into the embeddings. Options include fixed sinusoidal functions, learned position embeddings, or, more common in current models, **rotary positional embeddings (RoPE)**, which encode *relative* position by rotating the query and key vectors according to how far apart they are.

## Encoder, decoder, and encoder-decoder stacks

| Variant | Attention pattern | Typical use |
|---|---|---|
| Encoder-only (BERT-style) | Bidirectional. Every token sees every other | Classification, embeddings |
| Decoder-only (GPT-style) | Causal mask: token i only sees j <= i | Text generation |
| Encoder-decoder (T5-style) | Encoder bidirectional, decoder causal + cross-attention | Translation, summarization |

The **causal mask** in decoder-only models is just a matrix of negative infinity above the diagonal, added before the softmax. It costs almost nothing to compute. Yet it's the whole reason these models can be trained to predict the next token without seeing the future.

## What this means in practice

If you're fine-tuning rather than building from scratch, two settings matter most day to day:

- **Context length.** Attention cost grows with the *square* of the sequence length, so doubling the context roughly quadruples the attention FLOPs.
- **Number of layers versus heads per layer.** This trades depth of reasoning against breadth of parallel relationships.

Neither is free, and "more" isn't automatically better. Profile before scaling either one.

The 2017 paper is short by modern standards, and still worth reading end to end. Its architecture table, the scaled dot-product formula and the argument against recurrence have all aged well. Later work (FlashAttention, RoPE, grouped-query attention, mixture-of-experts) is mostly about making the same core cheaper or able to handle longer contexts, not replacing it.

## A real way this goes wrong

- An engineer copies a transformer block into a latency-critical ranking service, with 8,000 tokens of unstructured text per request, no plan for pooling, and only a CPU. The slowest requests take seconds.
- Another drops the positional encodings "because attention is permutation-invariant", and then the model can't tell apart queries where word order matters.

The root mistake is architecture tourism. Attention costs grow quadratically unless you window or restrict it, and positions are part of the model. Start from the sequence length you can actually afford.

## When a transformer is the wrong tool

- A handful of numeric features.
- A first model on 500 labelled rows.
- Replacing a SQL lookup.

Use one when sequence structure really matters, and you have the compute, the data and a serving budget.
