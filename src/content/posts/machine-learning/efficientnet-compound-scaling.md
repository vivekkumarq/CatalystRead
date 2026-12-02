---
title: "EfficientNet: Scale Depth, Width, and Resolution Together"
slug: "efficientnet-compound-scaling"
description: "Tan and Le replaced one-dimensional scaling with a compound coefficient that grows depth, width, and input size in a fixed ratio. NAS-found mobile blocks, and when compound scaling is the wrong knob."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Computer Vision
  - Efficiency
  - Research
sources:
  - title: "EfficientNet: Rethinking Model Scaling for Convolutional Neural Networks"
    author: "Mingxing Tan, Quoc V. Le"
    publisher: "ICML 2019"
    url: "https://arxiv.org/abs/1905.11946"
---

To make a CNN bigger, people used to make it deeper, *or* wider, *or* feed it larger images.

Tan and Le argue that these three directions affect each other:

- A **deeper** network needs higher image resolution to make use of its larger receptive field.
- A **wider** network needs higher resolution to make use of its extra channels.

**EfficientNet** starts from a baseline model, EfficientNet-B0. B0 was found by neural architecture search (NAS), and is built from MBConv-style blocks. They then scale depth, width and resolution **together**, using one **compound coefficient** φ, within a fixed FLOP budget.

B1 to B7 are just that rule applied with larger φ. They aren't seven unrelated architectures.

If you "scale ResNet by 2× depth only" and compare it with EfficientNet-B4, you didn't run their experiment. Scaling all three together is the actual claim.

## The baseline still matters

Compound scaling a bad B0 gives you a bad B4. The authors spent their search on mobile inverted bottleneck blocks with squeeze-and-excitation.

If you apply the φ rule to a poorly regularized AlexNet descendant, you get a *bigger* poorly regularized network. Borrow the scaling rule only *after* you have a strong small model.

**Resolution changes everything else too**: training augmentation, batch-norm statistics and memory. B7 isn't B0 with a flag flipped. It's a different hardware problem.

If your GPU runs out of memory at 600 pixels, you can't reach the paper's B7 result. Serve at a resolution you can afford, and don't quote B7 accuracy at B0 latency.

## It doesn't transfer automatically

The φ values that are best for ImageNet may not be best for your detection model. Detectors that used EfficientNet backbones had to retune. Classification FLOPs aren't detection FLOPs.

If you can, re-run the compound idea on *your* training setup, with a small grid over depth, width and resolution.

## An example: scaling only one direction

You take B0, double only the resolution, and train with the same batch size.

Accuracy goes up a little, speed is destroyed, and batch norm gets noisy because the batch had to shrink to fit in memory.

Compound scaling would have grown depth and width less aggressively, and kept FLOPs within a planned budget. Plan the budget first (your target latency in milliseconds), *then* choose φ.

## Common mistakes

- **Using unofficial B7 weights** trained at the wrong image size.
- **Scaling FLOPs by 2^φ without the paper's α, β and γ constants**, and still calling it EfficientNet.
- **Dropping the squeeze-and-excitation blocks** from MBConv, but keeping the name.
- **Comparing against an untuned ResNet** as if that were the 2019 baseline.

## Architecture search versus the scaling rule

B0 came from a neural architecture search over MBConv and SE blocks. The compound coefficient is a *scaling* rule on that family. Applying φ to a random convnet is an experiment, not EfficientNet.

If you just need a mobile classifier, B0 or a later MobileNet may already meet your latency limit. Growing to B4 on the device is how you miss your frame rate.

Use the paper to argue against scaling in only one direction in design reviews. Then pick a checkpoint whose resolution matches your camera, not the ImageNet training script.

Compound scaling also affects **regularization**. A larger φ often needs more dropout and stronger RandAugment. If you scale the network but keep B0's augmentation, B4 can overfit. Scale the training recipe too, not just the tensors in the paper's summary table.

## What to take away

- Scale depth, width and resolution together, within a FLOP or latency budget.
- Invest in a strong small baseline (by search or otherwise) before growing it.
- Fix your serving resolution and latency first, then choose φ.
- Retune when your task isn't 224-pixel ImageNet classification.
- Don't grow only depth and call it compound scaling.
