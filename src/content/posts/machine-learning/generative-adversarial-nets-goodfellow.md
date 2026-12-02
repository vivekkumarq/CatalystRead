---
title: "GANs: Adversarial Training as a Two-Player Game, and Why It Is Still Hard"
slug: "generative-adversarial-nets-goodfellow"
description: "Goodfellow et al. trained a generator against a discriminator so samples would match the data distribution. Mode collapse, unstable losses, and when diffusion replaced the GAN default."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Generative Models
  - Deep Learning
  - Research
sources:
  - title: "Generative Adversarial Nets"
    author: "Ian J. Goodfellow et al."
    publisher: "NeurIPS 2014"
    url: "https://arxiv.org/abs/1406.2661"
---

Generative models that work by maximizing likelihood can be mathematically intractable, and likelihoods measured pixel by pixel can be a blunt measure of quality.

**Generative Adversarial Nets (GANs)**, from Goodfellow and colleagues in 2014, set up two networks instead:

- a **generator** `G(z)`, which turns random noise into samples (like images),
- a **discriminator** `D(x)`, which tries to tell real samples from fake ones.

They're trained against each other in a **minimax game**: the generator keeps improving until its samples are hard for the discriminator to tell apart from real data. Think of a forger and an inspector, each forcing the other to get better.

The paper is short and very influential. It started a decade of tricks to make training stable: DCGAN, WGAN, spectral normalization, StyleGAN.

The engineering truth: **the loss curve you plot isn't a quality score.** A low generator loss can just mean the discriminator has stopped working. Metrics like FID, and human evaluation, exist because this game isn't like training a classifier on a fixed dataset.

## Why training fights you

- **If `D` is too strong**, the gradients reaching `G` vanish, and it stops learning.
- **If `D` is too weak**, `G` only gets noise to learn from.
- **Mode collapse:** `G` produces just a few convincing kinds of sample that fool `D`, and ignores the rest of the data.

The original value function, and the "saturating" and "non-saturating" versions of the generator loss, behave differently in the extremes. If you implement the first equation in the paper, and not the practical generator loss they also discuss, you'll reproduce 2014's pain.

**GANs don't give you a likelihood.** You can't easily rank "how real is this sample?" using `p(x)` unless you bolt something extra on. People still try to use `D(x)` for anomaly detection, and suffer for it. Choose a method that matches what the product needs.

## Where GANs still make sense

Fast, one-step generation still often benefits from a GAN loss: style transfer, some super-resolution, and historically some speech vocoders.

Diffusion plus an adversarially trained decoder (as in latent diffusion's VAE) is a descendant of GANs, not a contradiction.

If you need to generate a full range of images from noise in 2026, you'll probably start with a diffusion or flow model, unless latency rules it out. Cite Goodfellow for the *game*, not as your default image generator.

## An example: mode collapse

You train a DCGAN-style model on CelebA faces. After 10,000 steps it only ever produces two faces. The discriminator's accuracy sits at 50%, because both "real" and "fake" look like those two faces.

Your options: add a term that rewards diversity, lower `G`'s learning rate, or use minibatch discrimination (from later papers). Or switch to a VAE or a diffusion model (DDPM), because what you really needed was coverage of the data, not sharp detail. That's an allowed decision.

## Common mistakes

- **Reporting the discriminator's loss as a measure of quality.**
- **Mismatched architectures**, like a 3-layer generator against a 20-layer discriminator.
- **Evaluating on training images** that the GAN has memorized.
- **Using the plain GAN loss on 256-pixel ImageNet** without ten years of tricks, then declaring GANs "debunked".

## Metrics that survived the GAN decade

- **Inception Score** rewarded sharp, easy-to-classify images, and could be gamed.
- **FID** is better, but still isn't a user study.

For a product, test the actual result. Does the upscaler help OCR? Does the face swap get flagged? Keep a small human review panel. The 2014 minimax maths doesn't choose your metric for you.

If you add a GAN loss to a diffusion decoder, log both the reconstruction loss and the adversarial term, and look at samples every week. GANs taught everyone not to trust the training curve, and that lesson outlived DCGAN.

## What to take away

- When likelihood is intractable, a learned critic can give a generator something to train against.
- Watch the samples and how much of the data they cover, not just the game's losses.
- Keep `G` and `D` roughly matched in strength, and tune their learning rates separately.
- Use a GAN loss as an extra term when you already have a reconstruction or diffusion backbone.
- Prefer more stable families of generative models when you need full coverage and a likelihood-style evaluation.
