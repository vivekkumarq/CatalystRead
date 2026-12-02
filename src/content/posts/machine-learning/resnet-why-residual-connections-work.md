---
title: "ResNets: Why Skip Connections Let Us Train Hundreds of Layers"
slug: "resnet-why-residual-connections-work"
description: "He et al. 2016 showed degradation was an optimization problem. Residual blocks, identity shortcuts, and what that still means for modern networks."
publishedAt: "2026-08-02"
updatedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Deep Learning
  - Computer Vision
  - Research
sources:
  - title: "Deep Residual Learning for Image Recognition"
    author: "Kaiming He, Xiangyu Zhang, Shaoqing Ren, Jian Sun"
    publisher: "CVPR 2016"
    url: "https://arxiv.org/abs/1512.03385"
---

Plain convolutional networks got **worse** as they got deeper, even on the *training* set. That was the puzzle.

If extra layers can just pass their input through unchanged (the identity), a deeper network should at least match a shallower one. He and colleagues treated this as an **optimization failure**: it was too hard for SGD to find identity-like mappings through a stack of nonlinear layers.

Their fix looks almost too small. Let each block learn a **residual** `F(x)`, and output `y = F(x) + x`.

If the best thing a block can do is nothing, the weights of `F` can shrink towards zero, and the **skip connection** carries `x` straight through. Think of it as a shortcut lane next to each block.

Suddenly, ImageNet models with 50, 101 and 152 layers trained cleanly, and the 2015 ILSVRC results jumped.

## Identity shortcuts versus projections

- **When the shapes match**, the skip is a plain identity, with no extra parameters.
- **When a block downsamples, or changes the number of channels**, a projection (usually a 1×1 convolution) lines the shapes up.

The paper's experiments suggested identity skips weren't just cheaper but also better behaved.

Later architectures kept the idea even as the inside of `F` changed: bottlenecks, grouped convolutions, and transformers with a residual stream.

The **transformer residual stream** is the same instinct in different clothes. Each layer adds an update to a running representation, rather than rewriting it from scratch. Once you see it, many "why is this architecture stable?" conversations get shorter.

## Batch norm, initialization, and the rest of the recipe

ResNets didn't win on skip connections alone. He initialization, batch normalization, and a training schedule that could actually run long enough were all part of the package.

If you strip BN out of a 2016-style ResNet and keep the skips, don't be surprised when training misbehaves. On the other hand, modern ConvNeXt-style networks keep the residuals while swapping out what's inside each block.

## What to borrow for non-vision work

When a deep stack is hard to train, ask whether each layer is being forced to rebuild the whole representation.

Adding updates on top of a highway for the old state is a strong default: in residual MLPs, U-Nets and diffusion backbones. When a skip really is the wrong assumption, because you genuinely need to forget the input, say so explicitly. Don't just leave the skip out by accident.

The paper's degradation plot is still the slide to show a sceptic. Training error going *up* with depth isn't "more capacity, so it overfits". It's the optimizer losing its way. Residuals were the constraint that made the optimizer's job possible.

## An example: the identity path

A 34-layer plain network has *higher* training error than an 18-layer one, on the same data.

Add identity skips, so each block can compute `x + F(x)` with `F` close to zero. Now the deep network's training error at least matches the shallow one, and usually beats it.

If you instead add a projection shortcut with a large random 1×1 convolution everywhere, you bring back a hard mapping at every block. Keep the identity when shapes match.

In a transformer, the residual stream is the `x`, and attention plus the MLP are `F`. Initializing the last linear layer of `F` to zero or near zero (a later trick) is the same idea: start close to the identity.

## Common mistakes

- **Skipping around the wrong tensor.** Adding `x` to a downsampled map without a projection is a shape bug. People "fix" it with interpolation hacks that destroy the identity idea.
- **Removing BN but keeping 2016-level depth.** The paper's recipe was a bundle. Deep residual MLPs without normalization often need extra care with initialization and learning rate.
- **Putting dropout on the skip itself.** If you drop the identity path, you no longer have a guaranteed highway.
- **Exploding residuals in very deep stacks.** Some later work scales the residual: `x + α F(x)`. If the loss explodes at depth 100 or more, check the scale of `F`, not just the learning rate.
- **Changing everything at once.** A team adds residuals but also changes the stem, optimizer and data on the same day, then concludes residuals "did nothing".
- **Putting a ReLU in the wrong place**, so the skip can't act as an identity, and depth starts hurting again.

The fix: hold everything else fixed, check that a zero-initialized residual block starts out as an identity, and watch training loss as depth increases.

## When not to add a skip

- When a layer must forget, like a hard gate that zeroes out the past, or some discrete bottlenecks.
- In a two-layer network, where identity isn't the problem.
- When you already have an LSTM-style gated highway, and a second skip would double-count.
- For a two-layer tabular network.
- Residuals won't fix bad labels, a broken learning rate or a bad data pipeline.
- Don't build 152 layers for a mobile CPU just to copy a paper.

Use residuals when you actually need depth and can train it. Otherwise, a smaller feed-forward network is enough.

## Checklist

- Identity shortcuts wherever the channel count and spatial size match.
- Degradation is diagnosed by plotting training error against depth, not just validation overfitting.
- What's inside each block (BN, initialization) still matches a known working recipe.
- The skip isn't dropped out, and `F` can shrink to zero.
