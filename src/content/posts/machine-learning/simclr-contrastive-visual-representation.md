---
title: "SimCLR: Contrastive Visual Learning With Augmentations as the Task"
slug: "simclr-contrastive-visual-representation"
description: "Chen et al. showed that a simple InfoNCE setup with strong augmentations, a projection head, and large batches learns ImageNet features without labels. What to copy, and why the batch is part of the algorithm."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Self-Supervised Learning
  - Computer Vision
  - Research
sources:
  - title: "A Simple Framework for Contrastive Learning of Visual Representations"
    author: "Ting Chen, Simon Kornblith, Mohammad Norouzi, Geoffrey Hinton"
    publisher: "ICML 2020"
    url: "https://arxiv.org/abs/2002.05709"
---

**SimCLR**, from Chen and colleagues, learns image features without labels. Here's how:

1. Take one image and create **two augmented views** of it (for example, two different random crops with colour changes).
2. Encode both views with a CNN.
3. Pass each through a small MLP called the **projection head**.
4. Train with a contrastive loss (**InfoNCE**), so that the two views of the same image agree, while every *other* image in the batch acts as a **negative** to push away.

The authors tested every part:

- the augmentations (random crop plus colour distortion turned out to be crucial),
- the projection head (which you throw away afterwards),
- nonlinear versus linear heads,
- batch size.

The headline: this simple framework, at enough scale, came close to the quality of features learned with ImageNet labels.

If you implement contrastive learning with weak augmentations and a batch of 32, you haven't implemented SimCLR. The paper is really about systems and augmentations, dressed up as a loss function.

## Augmentations decide what the model ignores

Random cropping (with flipping) plus strong colour distortion teaches the model that colour isn't part of what makes an object *that* object.

If your downstream task *is* about colour, like fruit ripeness or brand logos, you may have trained the signal away. Customize the augmentations to the invariances you actually want. SimCLR's defaults reflect ImageNet-style, object-centred photos.

**The projection head soaks up information** that helps the contrastive task but hurts a linear probe. That's why you evaluate the *backbone* with a linear probe, not the head. Fine-tuning can recover some of that information. Don't ship the projection MLP's output as your embedding without measuring it.

## Batch size is your supply of negatives

InfoNCE needs negatives. SimCLR uses the other images in the batch, so bigger batches help. The paper goes up to 4,096.

Later, MoCo used a **queue** of past examples to relax this requirement. If you can't fit large batches, use a memory-bank method. Otherwise SimCLR will look "disproven".

The **temperature τ** controls how sharp the comparisons are. Sweep it.

L2-normalized embeddings are part of the usual implementation. InfoNCE without normalization behaves differently, so stick with a known recipe.

## An example: a colour task that fails

You pretrain SimCLR on fruit photos with the default colour jitter, then train a linear probe to predict ripeness. It fails.

You reduce the colour distortion and keep the crops. Ripeness prediction recovers, though telling individual images apart may get slightly weaker.

The algorithm was doing exactly what you asked. Write down which invariances you want *first*.

## Common mistakes

- **Using the same view twice** (no augmentation), which leads to collapse.
- **Evaluating the projection head** instead of the backbone.
- **A tiny batch with no queue**, then declaring contrastive learning dead.
- **Fine-tuning with a huge learning rate on every layer from the start**, which overwrites a good encoder. Use layer-wise learning rates, or freeze first and unfreeze later.

## Collapse and identical embeddings

If all the embeddings end up almost the same, InfoNCE has **collapsed**. Watch the spread of the embedding norms, and the average cosine similarity to random negatives.

Methods like SimSiam and BYOL, which use a stop-gradient instead of negatives, exist because people wanted smaller batches. If you can't reach SimCLR-sized batches, switch methods rather than slowly drifting towards a constant vector.

Keep the code paths for the two views identical, except for the random augmentation. A bug that crops view 1 but only resizes view 2 accidentally creates an easy task.

**Multi-GPU training** needs negatives gathered correctly across all GPUs. If each GPU only compares against its own examples, you've silently shrunk the batch. Log the effective number of negatives. A broken all-gather is the usual reason a multi-GPU run does worse than a single-GPU run with a large batch. Fix it before touching the temperature or adding fancy augmentations.

## What to take away

- Define self-supervision as agreement under the augmentations whose changes you genuinely want the model to ignore.
- Throw away the projection head for downstream embeddings.
- Supply enough negatives, through a big batch or a queue.
- Normalize embeddings and sweep the temperature.
- If your batch can't grow and you won't add a queue, switch methods.
