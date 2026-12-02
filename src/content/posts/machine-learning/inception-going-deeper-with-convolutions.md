---
title: "Inception: Multi-Scale Convolutions in One Block, and the Cost of Naïve Width"
slug: "inception-going-deeper-with-convolutions"
description: "Szegedy et al. (GoogLeNet) stacked 1×1, 3×3, and 5×5 paths with pooling, using 1×1 bottlenecks to keep FLOPs in check. Auxiliary classifiers, and why multi-scale blocks still reappear."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Computer Vision
  - Deep Learning
  - Research
sources:
  - title: "Going Deeper with Convolutions"
    author: "Christian Szegedy et al."
    publisher: "CVPR 2015"
    url: "https://arxiv.org/abs/1409.4842"
---

VGG-style networks get deeper by stacking 3×3 convolutions. **GoogLeNet** (Szegedy and colleagues) instead goes *wider* at each layer.

Its **Inception module** runs 1×1, 3×3 and 5×5 convolutions, plus pooling, **side by side**, then joins (concatenates) their outputs. That lets the network look at several scales at once.

To do this without an explosion in parameters, they put **1×1 convolutions** in front of the expensive filters, as **bottlenecks** that first shrink the number of channels. (This idea came from the Network-in-Network paper.)

The 22-layer network that won ILSVRC 2014 was this block, plus global average pooling, plus extra "auxiliary" classifiers partway through the network.

The idea that lasted: **let the network choose the scale, and only pay for a 5×5 filter after reducing the channels.** EfficientNet, the factorizations in Inception v2 and v3, and some MixConv designs are all relatives. Naively stacking 5×5 filters everywhere is exactly what they were avoiding.

## Auxiliary classifiers were a training crutch

In 2014, deep networks still struggled to pass gradients all the way back. The auxiliary classifier heads added extra losses partway through, to help.

Later, better initialization and batch normalization made them optional.

- If you copy auxiliary heads into a ResNet-50 with BN, you may just be adding noise.
- If you train a 2014-style deep network *without* BN, you may still want them.

Match the era of the rest of your recipe.

**Global average pooling**, instead of giant fully connected layers, cut parameters and overfitting. That change is easy to borrow, and it's still the right call for classification.

## Factorize later, but remember the bottleneck

Inception v3 famously replaces a 5×5 filter with stacked 3×3 filters, and uses asymmetric convolutions. The 2014 paper is about the block diagram and the 1×1 reduction.

Whenever you widen a model, ask: **did I reduce the channels before the expensive spatial convolution?** That one question prevents a lot of accidental FLOP bombs.

## An example: a FLOP surprise

You add a 5×5 path "like Inception", with no 1×1 reduction, on a 512-channel feature map. Training slows down and you run out of VRAM.

You insert a 1×1 convolution down to 64 channels, then the 5×5, then concatenate. Problem solved.

The paper's figure is really a resource diagram. Draw it with the channel counts, not just with nice-looking towers.

## Common mistakes

- **Channel counts that don't add up** at the concatenation in a custom Inception block.
- **Auxiliary losses weighted so heavily** that the main classifier gets neglected.
- **Padding mismatches**, so the parallel paths produce different spatial sizes.
- **Citing GoogLeNet to justify any wide module**, including 7×7 filters with no bottleneck.

## Auxiliary heads in a modern training setup

If you bring back auxiliary classifiers, down-weight them (the original scaled their losses by 0.3), and drop them at inference. They're for training only.

Also note how aggressively GoogLeNet bottlenecks its channels. The channel counts in the 2014 table *are* the real architecture. A "wide Inception" that ignores them is a different network.

When a compiler fuses the parallel paths, check that the ReLUs are still in the right place. Fusion bugs like to move activations across the concatenation.

For transfer learning, GoogLeNet-era checkpoints are rare compared with ResNet ones. Only use a modern Inception-v3 descendant if you already depend on that family. Otherwise, take the bottleneck idea and use it inside a ResNet or EfficientNet with an official public checkpoint that you can actually download, quantize and serve.

## What to take away

- Use parallel multi-scale convolutions with 1×1 bottlenecks when objects appear at mixed sizes.
- Prefer global average pooling over huge dense classifiers.
- Treat auxiliary heads as optional once you have normalization and residual connections.
- Count the channels before adding spatial kernels.
- Use residual 3×3 stacks when you want a simpler, better-supported default than 2014 Inception.
