---
title: "LoRA: Fine-Tune the Delta, Not a Second Full Copy of the Weights"
slug: "lora-low-rank-adaptation"
description: "Hu et al. inject trainable low-rank matrices into frozen linear layers so adaptation is small, swappable, and close in quality to full fine-tuning on many language and diffusion tasks."
publishedAt: "2026-10-04"
category: "AI"
tags:
  - AI
  - Fine-tuning
  - Efficiency
  - Research
sources:
  - title: "LoRA: Low-Rank Adaptation of Large Language Models"
    author: "Edward J. Hu, Yelong Shen, Phillip Wallis, Zeyuan Allen-Zhu, Yuanzhi Li, Shean Wang, Lu Wang, Weizhu Chen"
    publisher: "ICLR 2022"
    url: "https://arxiv.org/abs/2106.09685"
---

Fully fine-tuning a large transformer means storing optimizer state for every parameter, and shipping a whole new checkpoint for every task.

**LoRA** (Low-Rank Adaptation), from Hu and colleagues, bets that the *change* to each weight matrix is **low rank**: it can be described by far fewer numbers than the matrix itself.

So you:

1. **freeze** the original weight matrix `W`,
2. learn two thin matrices, `A` and `B`,
3. have the layer compute `(W + BA)x`, with a scaling factor.

The result is an adapted model whose new part fits in a file measured in megabytes, instead of tens of gigabytes.

The authors showed this on GPT-2 and GPT-3-class language models, with quality close to full fine-tuning at the ranks they tried.

The industry consequence was **adapters as a deployment unit**: one frozen base model, many LoRA "heads", merged either when loading or at serving time. If you're still duplicating 7B checkpoints for each customer's tone of voice, you're paying a storage tax the paper already itemized.

## Where to attach the adapters

The original experiments put LoRA on the attention projection matrices, and discussed leaving the MLP layers frozen to save cost.

Later practice often adapts more layers, including the MLP linear layers, especially for domain shifts that go beyond "the style of attention".

**Rank `r` isn't a moral value.** Rank 8 on the query and value matrices can be plenty for a change of style, and far too small for a new language. If you don't sweep `r`, and the dropout on the adapter, you're guessing.

**Initialization matters.** Typical recipes start `B` at **zero**, so the adapter does nothing at step zero, and can't smash the base model in the first batch.

**Learning rates** for LoRA are often higher than for full fine-tuning, because there are fewer parameters. Copying the full fine-tuning learning rate is a common cause of underfitting.

## Serving is the other half of the value

Cheaper training is nice. The operational win is bigger:

- **Swap adapters** without reloading the 16-bit base weights.
- **Merge** `W' = W + BA` for a single-task endpoint, so inference looks like a normal dense model.

Serving many adapters at once (different customers, different `B` and `A`) needs a policy for memory, and for routing each request to the right adapter. None of that is in the 2021 maths, and all of it is why LoRA won in products.

Merging isn't free of numerical fuss if you quantize the base and keep adapters at higher precision. That's QLoRA's story. Plain LoRA assumes you can afford the base model in the precision you train with.

## An example: choosing an adapter

You have a 7B instruct model, and need to classify legal clauses.

1. Freeze the base, add rank-16 LoRA on all attention linear layers, and train one epoch on 8,000 labels.
2. Compare it with a simple classification head on frozen embeddings.

- If the head already meets your service level, LoRA is just extra moving parts.
- If the domain vocabulary is new, the next experiment is adding LoRA to the MLP layers too, not a bigger rank on Q alone.

Rank is capacity. Where you attach it is your built-in assumption.

## Common mistakes

- **Training LoRA on a base model you won't ship.** Adapters don't transfer across architectures or tokenizer versions.
- **Leaky evaluation.** The adapter memorizes 8,000 training prompts that are also in the test set.
- **Stacking adapters trained independently**, and hoping they combine. They often fight.
- **Not merging for latency-sensitive, single-customer serving**, and paying for extra matrix multiplications forever.

## What to take away

- When you need many task variants of one base model, assume the update is low rank by default.
- Start adapters as the identity (zero `B`), so early steps can't destroy the pretrained model you paid for.
- Sweep the rank, and which linear layers you adapt. Don't cargo-cult "QKV only".
- Merge for serving when there's one adapter per endpoint. Keep them separate when you serve many customers.
- Don't use LoRA for a problem that a linear probe on frozen features already solves.
