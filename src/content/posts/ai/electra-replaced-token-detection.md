---
title: "ELECTRA: Pretrain by Detecting Replaced Tokens, Not Only by Masking Them"
slug: "electra-replaced-token-detection"
description: "Clark et al. train a discriminator to tell original tokens from plausible replacements a small generator inserted. Sample-efficient encoder pretraining, and when MLM is still simpler."
publishedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - NLP
  - Pretraining
  - Research
sources:
  - title: "ELECTRA: Pre-training Text Encoders as Discriminators Rather Than Generators"
    author: "Kevin Clark, Minh-Thang Luong, Quoc V. Le, Christopher D. Manning"
    publisher: "ICLR 2020"
    url: "https://arxiv.org/abs/2003.10555"
---

**Masked language modelling (MLM)**, as in BERT, only learns from the 15% of tokens you mask. The rest of each forward pass goes mostly unused.

**ELECTRA**, from Clark and colleagues, trains two networks instead:

- a small **generator**, an MLM model that proposes replacement tokens,
- a **discriminator**, which looks at *every* position and decides: original, or replaced?

It's a bit like a spot-the-difference game, played on every word. ELECTRA got strong GLUE-style results with less pretraining compute, especially for small models, where BERT-base budgets hurt.

The product reading: if you're pretraining an encoder from scratch on a modest cluster, replaced-token detection is a sample-efficiency trick worth testing against MLM. If you're just downloading BERT, there's no need to reimplement ELECTRA.

## Two networks, but you keep one

The generator only exists to produce hard negatives. You usually throw it away, and fine-tune the **discriminator** as your encoder.

Training stability depends on the generator being well matched:

- **Too weak**, and its replacements are obvious.
- **Too strong**, and they're indistinguishable too early.

The paper discusses weight sharing and size ratios. If your discriminator is 99% accurate on replacements by step 100, the generator is too dumb. You're not learning language, you're learning "this position looks weird".

Unlike MLM, the discriminator's task at each position is **binary**, not a softmax over the whole vocabulary. That's cheaper, and different.

You **can't** fill in masks with ELECTRA as trained. It isn't a generative encoder. Downstream, you still add a classification head, just like with BERT.

## When MLM wins on simplicity

MLM has one loss, one model and a huge ecosystem. ELECTRA's extra generator means more moving parts, more hyperparameters, and more ways to diverge.

For a one-off research pretrain on a known recipe, MLM may be the right default, *even if* ELECTRA is more efficient on paper. Efficiency claims need checking against your tokenizer, your data and your batch size.

## An example: a small-encoder bake-off

Use the same slice of C4, and the same number of steps, for BERT-style MLM and for ELECTRA. Then fine-tune both on a ticket classifier with 5,000 labels.

- If ELECTRA wins by a point using half the GPU hours, keep it for the next domain-adaptive pretrain.
- If they tie, keep MLM, so the next hire can read Devlin and colleagues and understand the code.

That's a grown-up outcome.

## Common mistakes

- **Using the generator as the encoder.**
- **Making the generator as big as the discriminator**, which burns the compute you meant to save.
- **Demoing ELECTRA as a mask-filler.**
- **Replacements that copy the original token too often**, so the discriminator learns nothing.

## Domain-adaptive pretraining

ELECTRA's sample efficiency shows most clearly when you continue pretraining an encoder on a specialized corpus (tickets, logs, contracts) with a limited GPU budget.

- **Keep the generator small**, so most of the FLOPs go to the discriminator you'll actually fine-tune.
- **Keep a held-out probe**, MLM-style or a small labelled set, to detect collapse. If replaced-token accuracy is perfect and downstream F1 is flat, the generator is too weak, or the domain is too repetitive (for example, logs whose vocabulary is just 20 error codes).
- **Mix in general text** if your domain corpus is tiny, so the encoder doesn't forget English.

## What to take away

- When pretraining FLOPs are scarce, supervise *every* position with a discriminator.
- Keep the generator small. It's a noise source, not the product.
- Fine-tune the discriminator like BERT. Don't expect generative MLM behaviour.
- Test against MLM on your own data before rewriting the pretraining stack.
- Stick with MLM if your team needs a single-objective, well-trodden path.
