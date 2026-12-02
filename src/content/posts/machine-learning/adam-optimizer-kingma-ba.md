---
title: "Adam: Adaptive Moments That Became the Default Optimizer, With the Caveats Intact"
slug: "adam-optimizer-kingma-ba"
description: "Kingma and Ba combined RMSProp-style second moments with momentum and a bias correction. Why Adam trains transformers, and when the paper's own advice still says to try SGD."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Optimization
  - Deep Learning
  - Research
sources:
  - title: "Adam: A Method for Stochastic Optimization"
    author: "Diederik P. Kingma, Jimmy Ba"
    publisher: "ICLR 2015"
    url: "https://arxiv.org/abs/1412.6980"
---

An **optimizer** decides how a model's weights change at each training step. Plain **SGD** (stochastic gradient descent) uses one global learning rate, and treats every parameter the same.

**Adam**, from the paper by Kingma and Ba, gives each parameter its own effective step size. It keeps two running averages:

- an average of the **gradient** (the "first moment"), which acts like momentum, and
- an average of the **squared gradient** (the "second moment"), which measures how big and noisy that parameter's gradients usually are.

Each step moves in the direction of the first average, divided by the square root of the second, plus a tiny number called **epsilon**. So parameters with large, noisy gradients take smaller steps, and parameters with small, steady gradients take relatively bigger ones.

Kingma and Ba also added **bias correction**. Both averages start at zero, so without correction they'd be too small during the first steps.

Adam became the default for language models, for GANs of a certain era, and for most "I just want this to train" notebooks.

The paper gives you an optimizer, not a guarantee of the best test accuracy. Later work, including AdamW, exists because Adam regularizes differently from SGD, and because L2 weight decay was often implemented wrongly with adaptive methods.

## What the settings actually do

- **`beta1`** (often 0.9) controls the momentum-like average.
- **`beta2`** (often 0.999) controls how long the second-moment memory lasts. If it's too large and the noise keeps changing, Adam can hold on to an out-of-date scale.
- **`eps`** prevents division by zero, and also puts a floor on how adaptive the steps can be. A very tiny `eps` can be unstable in fp16.
- **The default learning rate of 0.001** is a guess from the era of image classification CNNs. Transformers often use 1e-4, or a warmup that ramps up to a peak. Copying 0.001 into a 7-billion-parameter pretraining run is how you get NaNs, and then wrongly blame mixed precision.

Bias correction isn't optional in the original paper. Some frameworks offer Adam with and without it. Match the paper if you're reproducing results. Match the framework's well-tested default if you're shipping.

## When SGD still wins

For image classification, well-tuned SGD with momentum and a cosine schedule can generalize better than Adam on some classic CNNs. If you have the budget to tune SGD, don't assume Adam is better in theory.

But if you have a transformer, a weekend and a noisy loss, Adam (or AdamW) is the sensible default. The paper's experiments are small by today's standards, and the algorithm scaled anyway.

Part of Adam's original motivation was **sparse gradients**, as in NLP embeddings and recommenders. Adagrad-style optimizers add up squared gradients forever and never forget. Adam's average fades old values. That's why it can keep making progress late in training on features that have become rare.

## An example: training blows up

The loss explodes at step 200. The learning rate is 1e-3, `beta2` is 0.999, training is in fp16, and there's no warmup.

Try, in order: add warmup, lower the learning rate, raise `eps`, and switch to AdamW. If it *still* explodes, the bug is probably in the network (initialization, residual scaling), not in Adam. Optimizers often get blamed for architecture fires.

## Common mistakes

- **Implementing weight decay as L2 inside the Adam update.** See AdamW.
- **No warmup** for large-batch transformer training.
- **Comparing 3 epochs of Adam with 90 epochs of SGD**, and declaring a winner.
- **An `eps` so large** that the second moment does nothing, leaving you with something like sign-SGD that uses extra memory.

## Memory and fused implementations

Adam stores two extra tensors for every parameter. That's why techniques like ZeRO exist, to spread that memory across devices.

**Fused** Adam kernels reduce memory traffic during the update, but they must still apply bias correction and `eps` the way you expect. When you switch from a textbook loop to `fused=True`, run a few steps on a tiny network and compare the results.

Also, sparse embedding bags sometimes use a sparse version of Adam. Using dense Adam on embeddings can make the update dense and blow up memory. Check which parameter groups use which optimizer.

## What to take away

- Use per-parameter adaptive steps, with bias-corrected averages, when the loss is noisy and the model has very different kinds of parameters.
- Treat 0.001 / 0.9 / 0.999 as a starting point, not a law. Retune the learning rate and warmup as you scale.
- Keep an eye on `eps` in mixed precision.
- Try SGD with momentum when a mature computer-vision recipe already exists.
- Don't combine "Adam + L2" without reading Loshchilov and Hutter's AdamW paper.
