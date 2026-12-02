---
title: "Attention Is All You Need: What the 2017 Paper Actually Changed"
slug: "attention-is-all-you-need-paper-walkthrough"
description: "A field reading of Vaswani et al.: why dropping recurrence unlocked GPU training, and which pieces of the original transformer teams still keep."
publishedAt: "2026-07-21"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Transformers
  - Deep Learning
  - Research
sources:
  - title: "Attention Is All You Need"
    author: "Ashish Vaswani et al."
    publisher: "NeurIPS 2017"
    url: "https://arxiv.org/abs/1706.03762"
---

Before 2017, strong sequence models were mostly **recurrent** (RNNs and LSTMs). Attention already existed, as an add-on on top of LSTMs (Bahdanau et al., Luong et al.).

Vaswani and colleagues made a sharper claim: you can **throw the recurrence away**, and let attention do the whole job of mixing information across positions. The paper is famous because that bet paid off, not because it invented the word "attention".

The engineering payoff showed up immediately. Training no longer had a chain of hidden states to compute one after another, so a TPU or GPU could spend each step on large matrix multiplications. Translation quality on the WMT benchmarks jumped, while training time dropped.

Everything since (BERT, GPT, T5, the models behind coding assistants) descends from that argument about training time.

## The original architecture

The paper describes an **encoder-decoder** model for machine translation: six encoder layers and six decoder layers.

- **Each encoder layer** has multi-head self-attention, plus a position-wise feed-forward network, with residual connections and layer normalization.
- **Each decoder layer** adds two things: *masked* self-attention, so position `i` can't see the future, and **cross-attention** into the encoder's output.

Scaled dot-product attention is written as:

```text
Attention(Q, K, V) = softmax(QK^T / sqrt(d_k)) V
```

The `sqrt(d_k)` term is there for a reason they spell out. Without scaling, dot products grow with the number of dimensions, and softmax saturates. If you reimplement this and "simplify" the scaling away, you aren't implementing the paper.

**Positional encodings** in the original were fixed sine waves, added to the embeddings. The authors already noted that learned position embeddings worked about as well. The industry later moved to relative and rotary schemes, because absolute sine waves get awkward when you want contexts far longer than the training length.

## What didn't survive unchanged

These were choices of their era:

- label smoothing,
- the particular warmup learning-rate schedule,
- byte-pair encoding as described.

Later models changed the structure too:

- **Decoder-only** language models dropped the encoder entirely.
- **Encoder-only BERT** dropped the causal mask.
- **Mixture-of-experts** replaced the dense feed-forward block in some layers.
- **FlashAttention** changed how the same maths moves through memory.

None of that contradicts the paper's thesis. The thesis was about architecture: mixing information globally with attention is enough, and it parallelizes. Later work is about cost, length and data, not a return to LSTMs as the default.

## How to read it as a practitioner

Read section 3 and table 1, then the ablation study in section 5.

The ablations are the antidote to mysticism. Heads, depth and key size are treated as dials with measured BLEU scores, not as philosophy. When a vendor's slide says "we use a transformer", ask which of those dials they moved, and what they measured. That's the same scientific habit the paper is asking for.

If you remember one sentence from the introduction, make it this: **replacing recurrence with attention was a decision about hardware utilization, as much as about modelling long-range dependencies.** Both readings are correct, and both still explain:

- why inference is expensive today (naive attention is still quadratic in sequence length),
- why GPUs are the default (what's left is dense linear algebra).

## An example: a tiny transformer

Build a 2-layer toy transformer:

1. Embed the tokens and add positional encodings.
2. Apply multi-head attention, `softmax(QK^T / sqrt(d_k)) V`.
3. Add a residual connection and normalization, then a feed-forward network.

Implement one head first, then split `d_model` across several heads. Train it with teacher forcing on a tiny translation pair. Compare running with and without the causal mask, to see the model "cheat" by looking at future tokens.

Then count its parameters against an RNN of similar depth on the same task. Attention won on quality at scale and on parallelism, not in a 10-line demo.

## Common mistakes

- **Forgetting the `sqrt(d_k)` scale**, so softmax saturates.
- **No mask on the decoder's self-attention.**
- **Mixing up queries and keys** in encoder-decoder cross-attention.
- **Leaving out positional encoding**, then wondering why word order is lost.
- **Reading "attention is all you need" as "no feed-forward network".**
- **Copying 2017 dropout rates** into a 2024 LLM recipe.

## A real way this goes wrong

A team reads the 2017 paper and puts multi-head attention into a product ranker, training on 40,000 rows with no positional scheme beyond "we added an MLP".

Offline AUC looks fine, because the features are mostly bag-of-words anyway. But in production, swapping two clauses in a query ("refund then cancel" versus "cancel then refund") doesn't change the score. They conclude "attention doesn't work", and pile on LSTM folklore.

The real mistake was copying the architecture without the problem it was built for: long-range dependencies in sequences where **order matters**, with enough data and proper positions. Positional encodings, depth and compute aren't optional decorations.

If your task is tabular, a transformer is an expensive kernel. If your task depends on sequence order, leaving out positions is the bug, not the paper.

## When the transformer is the wrong tool

- Tabular data with 20 features: use gradient boosting.
- Tiny sequences, where an LSTM is enough.
- When you need strictly linear time at a million tokens, without approximations.
- Some vision backbones, where CNNs still win (even though ViTs exist).
- A handful of unordered flags.
- A first model for a 500-row spreadsheet.
- A 12-layer network on a mobile CPU, justified by citing the paper.
- RNNs are still fine for tiny on-device models with no GPU.
- Never cite the paper as a reason to skip evaluation.

Use a transformer when you have sequences, positions, and a training budget big enough to make it work.
