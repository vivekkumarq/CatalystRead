---
title: "RoBERTa: BERT's Recipe, Cooked Longer, Without the Sacred Cows"
slug: "robertas-robustly-optimized-bert"
description: "Liu et al. showed BERT was undertrained: more data, bigger batches, no NSP, dynamic masking. A reminder that 'the architecture' is often the optimization and the dataset."
publishedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - NLP
  - Pretraining
  - Research
sources:
  - title: "RoBERTa: A Robustly Optimized BERT Pretraining Approach"
    author: "Yinhan Liu, Myle Ott, Naman Goyal, Jingfei Du, Mandar Joshi, Danqi Chen, Omer Levy, Mike Lewis, Luke Zettlemoyer, Veselin Stoyanov"
    publisher: "arXiv 2019"
    url: "https://arxiv.org/abs/1907.11692"
---

BERT's headline ideas were bidirectional masked language modelling, plus next-sentence prediction (NSP).

**RoBERTa**, from Liu and colleagues, kept the same architecture, and asked a different question: was the **training procedure** leaving accuracy on the table?

They changed only the training:

- trained **longer**,
- with **larger batches**,
- on **more diverse data**,
- **dropped NSP**,
- switched to **dynamic masking**: new masks every time a sequence is seen, instead of one fixed masked dataset.

GLUE and other benchmarks moved enough that "BERT-base versus RoBERTa-base" became a standard comparison.

The lesson is unflattering, and useful. Many "new architectures" in 2019 had smaller effects than simply "train BERT properly".

If a 2026 paper claims a miraculous new block on top of a weakly optimized baseline, RoBERTa is the reviewer's weapon.

## NSP wasn't carrying the weight

They found next-sentence prediction mattered less than Devlin and colleagues suggested, especially once data and training steps increased.

What *did* still matter was **packing whole documents**: filling each sequence with full sentences from the same document, rather than sentences pulled at random from the corpus. That's a question of data layout, not of what you name the loss.

When you pack sequences for an LLM or an encoder, you're in this design space: what counts as a contiguous document, and do you tell the model?

**Dynamic masking** is the other trick that's obvious in hindsight. Static masks waste the fact that the same book will be seen many times. If your data loader caches pre-masked copies, you're closer to the original BERT than you think.

## Bigger batches need a careful learning rate

Large-batch pretraining needs the learning rate scaled up, and enough warmup. They used Adam, with a peak learning rate suited to the batch.

Copying BERT's batch-256 hyperparameters onto an 8k batch is how you diverge, then invent a new activation function to "fix BERT". Match the recipe to the batch.

RoBERTa also used **byte-level BPE** (the GPT-2 tokenizer family) instead of BERT's tokenizer. The tokenizer changes the actual content of each sequence. Don't compare checkpoints with different tokenizers as if only the optimizer differed.

## An example: domain adaptation

You're adapting BERT to legal text. The RoBERTa-style approach:

- drop NSP,
- use dynamic masks,
- pack whole contracts,
- train for more steps,
- use as large a batch as you can, with a scaled learning rate.

Compare that against "3 epochs with BERT defaults".

- If the BERT defaults win, your domain dataset is tiny, and the extra steps overfit.
- If RoBERTa-style wins, you needed better optimization, not a new network.

Report the steps and tokens, not just the architecture names.

## Common mistakes

- **Calling any BERT clone "RoBERTa"** without the training differences.
- **Dropping NSP but also shuffling sentences**, which undoes document coherence.
- **Static masks baked into TFRecords** in a "RoBERTa reimplementation".
- **A huge batch with BERT's learning rate**, followed by surprise NaNs.

## Use replication as a checklist

When a vendor says "RoBERTa-level encoder", ask about:

- extra data or extra steps,
- dynamic masking,
- document packing,
- batch size,
- dropped NSP,
- the tokenizer.

Missing two of those usually means "BERT with a few more epochs".

For domain adaptation, RoBERTa's lesson is to spend GPU time on more in-domain tokens and honest packing, not on restoring NSP because it appeared in the BERT blog post.

Write this checklist into your training config comments, so the next run can't silently revert to static masks.

## What to take away

- Revisit optimization and data before inventing new layers.
- Prefer dynamic masking whenever examples are reused.
- Pack document-coherent sequences. Treat NSP as optional unless you measure it.
- Scale the learning rate with the batch, and write the peak learning rate next to the batch size in the model card.
- Never skip a strong BERT-recipe baseline in encoder papers.
