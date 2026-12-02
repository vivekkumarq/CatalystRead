---
title: "MAE: Mask Most of the Image, Reconstruct Pixels, Get a Strong ViT Encoder"
slug: "mae-masked-autoencoders"
description: "He et al. mask a large fraction of patches, encode the visible few, and decode pixels with a light decoder. Why 75% masking is the point, and how MAE pretraining changed vision self-supervision."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Computer Vision
  - Self-Supervised Learning
  - Research
sources:
  - title: "Masked Autoencoders Are Scalable Vision Learners"
    author: "Kaiming He et al."
    publisher: "CVPR 2022"
    url: "https://arxiv.org/abs/2111.06377"
---

BERT learns language by hiding (masking) some words and predicting them. Images have far more redundancy than text, so hiding 15% of an image is too easy: the network just fills in the gap from the nearby texture.

**MAE** (masked autoencoders), from He and colleagues, works like this:

1. Split the image into patches, and hide a **high** fraction of them. They prefer 75%.
2. Run a **ViT encoder** on the *visible* patches only.
3. Run a small **decoder** that sees the encoded patches plus placeholder "mask tokens", and predicts the pixel values of the hidden patches.

That makes pretraining efficient in both data and compute. The encoder never sees mask tokens during pretraining, so it only processes about a quarter of the sequence.

After pretraining, you **throw the decoder away**, and either fine-tune the encoder or train a linear probe on top of it. The product is a good starting point for the encoder, not an inpainting demo, even though the reconstructed images are a useful debugging view.

## The lopsided design is the trick

A heavy encoder working on few patches, plus a light decoder working on the full set, is how MAE keeps FLOPs down.

- If you encode *all* patches plus mask tokens, like a naive "BERT for vision", you lose that win.
- If you only mask 15%, the task stays too local.

The high mask ratio isn't just a cute number. It forces the model to reason about the whole image.

**MAE versus contrastive learning:**

- MAE's loss is simple: mean squared error on pixels, optionally normalized per patch. You need a decoder and a mask sampler.
- Contrastive methods need large batches and carefully chosen augmentations.

These suit different production limits. If you can't afford SimCLR-sized batches, MAE is friendlier. If you need the model to ignore a specific change, like colour jitter in your domain, contrastive learning may match the product better.

## The fine-tuning recipe matters

The paper reports both linear probes and full fine-tuning. A weak linear probe doesn't mean the encoder is weak.

Use the paper's fine-tuning recipe (learning rate, layer-wise decay, number of epochs) before giving up on MAE.

For detection and segmentation, you need adapters such as an FPN on top of the ViT. MAE doesn't produce a multi-scale feature pyramid on its own.

## An example: a masking bug

You sample random patches correctly, but a bad implementation inserts the mask tokens *before* the encoder. Compute goes up, and accuracy behaves like a different paper.

Unit-test that the encoder's sequence length is `(1 - mask_ratio) * N`.

Also look at the reconstructions. If they're too sharp too early, the task may be too easy, meaning the mask ratio is too low.

## Common mistakes

- **Leaving the decoder attached** during fine-tuning, wasting memory, or not loading the right weights into the encoder.
- **Pixel loss on data where meaning isn't in the pixels.** You end up reconstructing lighting, not objects. Try a HOG or perceptual target, but only if you measure the difference.
- **Pretraining on tiny datasets**, where the model just memorizes images. MAE isn't magic few-shot learning.
- **Comparing with a supervised ViT pretrained on JFT**, as if the data were the same.

## Beyond classification

MAE encoders feed detectors and segmenters through ViT adapters, like a simple FPN or ViTDet. Pixel pretraining doesn't magically create multi-scale feature maps. You still need to build a neck.

If detection mAP is weak after a great ImageNet fine-tune, suspect the neck and the input resolution first, not the MAE loss.

Keep a reconstruction view in your training job. If the reconstructions stop looking like the kind of images you care about (X-rays versus ImageNet photos), your pretraining domain is wrong.

## What to take away

- Mask aggressively, so the model can't just copy from neighbouring patches.
- Encode only the visible patches, and keep the decoder small and disposable.
- Use MAE when you want good ViT starting weights without the large-batch cost of contrastive learning.
- Follow a known fine-tuning recipe before judging the encoder.
- Prefer contrastive or supervised pretraining when the invariances you need are specific, and your labels or augmentations already capture them.
