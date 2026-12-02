---
title: "ViT: Image Patches as Tokens, and the Data Hunger That Came With Them"
slug: "vision-transformer-vit-dosovitskiy"
description: "Dosovitskiy et al. dropped the conv inductive bias, split images into patches, and trained a transformer on ImageNet-21k-scale data. When ViTs beat ResNets, and when they need the extra data or distillation."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Computer Vision
  - Transformers
  - Research
sources:
  - title: "An Image is Worth 16x16 Words: Transformers for Image Recognition at Scale"
    author: "Alexey Dosovitskiy et al."
    publisher: "ICLR 2021"
    url: "https://arxiv.org/abs/2010.11929"
---

CNNs have two assumptions built in:

- **locality**: nearby pixels matter most, and
- **translation equivariance**: a cat is a cat wherever it appears in the image.

The **Vision Transformer (ViT)**, from Dosovitskiy and colleagues, drops those assumptions, at least at the start of the network. Instead it:

1. cuts the image into 16×16 **patches**,
2. turns each patch into a vector with a linear layer,
3. adds **position embeddings**,
4. runs a standard transformer encoder, with a special **class token** (or, in later versions, pooling across all patches).

On large enough pretraining datasets (JFT-300M or ImageNet-21k scale in the paper), ViT matches or beats ResNets, while being efficient to pretrain.

But trained *from scratch* on mid-sized ImageNet-1k, the missing convolutional assumptions hurt, unless you regularize heavily or use distillation (as DeiT later did).

So the real choice is about **data and compute**, not "attention sees pixels better". If you have 5,000 labelled photos, a ResNet-50, or a hybrid with a convolutional stem, is still the grown-up choice.

## Patch size is your stride

On a 224-pixel image, 16×16 patches give a 14×14 grid of tokens.

- **Smaller patches** mean more tokens, quadratically more attention cost, and finer detail.
- **32×32 patches** are cheaper, and blinder.

That's your resolution dial.

Position embeddings are learned for one specific grid. Interpolating them for a new image size sometimes works, and is a known fine-tuning trick. If you change the aspect ratio a lot (say, a wide dashcam image), test that interpolation carefully.

**Hybrid models** (a convolutional stem, then a transformer) bring locality back. The pure ViT paper proves you *can* go without convolutions at scale. It isn't an order to throw away a useful stem.

## Compute versus accuracy

The paper emphasizes FLOPs and days of TPUv3 time, not just top-1 accuracy. ViT-L at 224 pixels versus ResNet-152 is a comparison of whole systems.

Copy their honesty and always report the pretraining dataset size. "ViT-B/16" without the pretraining set is an incomplete name.

## An example: training on ImageNet-1k from scratch

You train ViT-B/16 on ImageNet-1k only, with light augmentation, for 90 epochs. It loses to ResNet-50.

Your options: add RandAugment and mixup, train longer, use DeiT-style distillation, or pretrain on a larger dataset. The paper already warned you about this. Don't conclude that transformers can't see.

## Common mistakes

- **Leaving out the positional embeddings.**
- **Copying class-token pooling versus mean pooling** from the wrong descendant model.
- **Fine-tuning at a new resolution without interpolating** the position embeddings.
- **Quadratic cost at 512 pixels with tiny patches**, on a GPU that was fine at 224.

## Class token versus pooling

The original ViT uses a learned class token. Many later recipes average (mean-pool) the patch tokens instead.

Loading pretrained weights from one style into a head that expects the other causes a silent drop in accuracy. When you load a checkpoint, check the pooling mode.

For dense prediction you need the patch tokens anyway. The class token is just a convenience for classification. DeiT's distillation token is yet another variant. Write the pooling mode in the model card, the same way you write the patch size.

**Hardware likes ViT**, because it's made of big matrix multiplications. That doesn't mean ViT-L is cheaper than a CNN at batch size 1 on a CPU. Benchmark the device you'll actually ship on, not the TPU used for pretraining. At small resolutions, the patch embedding step can take a surprising share of the time.

## What to take away

- When you have scale, treat patches as tokens, and use a transformer encoder as your vision backbone.
- Match the model size to the pretraining data. Mid-sized datasets still benefit from convolutional assumptions or distillation.
- Treat patch size and image size as linked compute dials.
- Interpolate position embeddings deliberately when you change resolution.
- Keep CNNs when labels are few and pretraining is only ImageNet-1k scale.
