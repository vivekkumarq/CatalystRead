---
title: "DDPM: Diffusion as Denoising Score Matching You Can Sample"
slug: "denoising-diffusion-probabilistic-models"
description: "Ho, Jain, and Abbeel trained a noise-conditional denoiser and sampled by reversing a Gaussian chain. The training objective that still sits under a lot of modern image generators."
publishedAt: "2026-10-09"
category: "AI"
tags:
  - AI
  - Generative Models
  - Diffusion
  - Research
sources:
  - title: "Denoising Diffusion Probabilistic Models"
    author: "Jonathan Ho, Ajay Jain, Pieter Abbeel"
    publisher: "NeurIPS 2020"
    url: "https://arxiv.org/abs/2006.11239"
---

There are three broad ways to generate images:

- **GANs** generate in one forward pass, and fight a discriminator.
- **Autoregressive models** generate pixel by pixel.
- **Denoising diffusion probabilistic models (DDPMs)** do something different.

A DDPM takes a fixed process that adds Gaussian noise to an image, step by step, until it's almost pure noise. Then it trains a neural network to **predict the noise** (or something closely related) at each step, so you can run the process **backwards**, from noise to image.

Ho, Jain and Abbeel showed that a simple **mean-squared error** objective on that noise prediction was enough to produce images that competed with GANs on CIFAR and CelebA-HQ, with a likelihood story attached.

The engineering takeaway is the split: a dumb, fixed corruption process, plus a learned denoiser.

- You **don't** train a discriminator.
- You **do** run the network many times when sampling.

That trade (stable training, slow sampling) is the one that later work (latent diffusion, distillation, better solvers) keeps renegotiating.

## The loss people actually implement

The full variational bound on the reverse process is ugly. The paper's simplified training loss isn't:

1. Pick a timestep `t` at random.
2. Add the matching amount of noise to the clean image `x0`.
3. Have a U-Net predict that noise.
4. Take the mean-squared error.

The network is **conditioned on `t`**, through timestep embeddings. That isn't a mystery detail. Leave it out, and you're asking one set of weights to denoise every noise level at once, and it will fail in a boring way.

Each reverse step uses the noise prediction to estimate the previous, slightly less noisy image. Small errors **compound** across hundreds of steps.

That's why the choice of **sampler** (DDPM's ancestral sampler, DDIM, later higher-order ODE solvers) became its own research area. The trained denoiser and the sampler are linked, but they're separate pieces of software. Swap the sampler without evaluating, and you'll "improve speed" straight into artifacts.

## Why U-Nets show up here

The backbone is a **U-Net**, with residual blocks and self-attention at the coarser resolutions. Its skip connections help the network carry over fine detail that should survive light noise.

If you swap the U-Net for a tiny MLP "just to see the idea", you'll see the idea, and no images. Build it like an image-to-image model, because that's what denoising is.

## A training loop, conceptually

1. Take a batch of images.
2. Sample a timestep `t`, and sample noise (epsilon).
3. Form the noisy image `x_t`.
4. Predict epsilon, take the MSE, and step with Adam.
5. Keep an **EMA** (exponential moving average) of the weights to use for sampling.

At sample time, start from Gaussian noise, and step `t` down from T to 1.

The first bug you hit is usually an off-by-one in the noise schedule, or forgetting to scale the images to the range the schedule assumes. The second is measuring FID on 50 images and declaring a winner.

## Common mistakes

- **Too few steps at sample time**, with an ancestral sampler tuned for T=1000.
- **Learning rate and EMA mistakes**, so the training loss looks healthy while samples are pure noise.
- **Trading coverage for fidelity.** Diffusion collapses far less than GANs, but a weak backbone still produces blurry images.
- **Treating the simplified loss as a likelihood.** If you need bits per dimension, use the actual bound they also discuss.

## What to take away

- When GAN training is too unstable for your team, separate a fixed forward corruption from a learned reverse denoiser.
- Condition the network explicitly on the noise level.
- Treat the sampler as a product setting with its own evaluation, not as "the architecture".
- Sample with EMA weights. The raw training weights often look worse.
- Don't run hundreds of denoising steps in a user-facing loop without distillation or a faster solver.
