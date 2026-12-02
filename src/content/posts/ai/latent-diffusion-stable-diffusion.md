---
title: "Latent Diffusion: Move the Denoiser Off Pixels and Onto a Compressed Map"
slug: "latent-diffusion-stable-diffusion"
description: "Rombach et al. run DDPM-style denoising in a VAE latent space so high-resolution synthesis is affordable. Conditioning, the autoencoder trade, and why this became Stable Diffusion."
publishedAt: "2026-10-10"
category: "AI"
tags:
  - AI
  - Generative Models
  - Diffusion
  - Research
sources:
  - title: "High-Resolution Image Synthesis with Latent Diffusion Models"
    author: "Robin Rombach, Andreas Blattmann, Dominik Lorenz, Patrick Esser, Björn Ommer"
    publisher: "CVPR 2022"
    url: "https://arxiv.org/abs/2112.10752"
---

Running diffusion directly on 512×512 RGB pixels is expensive. The U-Net spends much of its capacity on high-frequency noise that people can't even see.

Rombach and colleagues split the job in two:

1. First, train an **autoencoder** that compresses an image into a smaller **latent** representation, shrinking it by a factor of 4, 8 or more.
2. Then run the **diffusion process in that latent space**, and decode back to pixels just once at the end.

**Cross-attention** lets the denoiser take in sequences of tokens from a text encoder. That's the path that became **Stable Diffusion**.

The systems idea is simple: compress, denoise, then decode. You accept some autoencoder artifacts (faces, small text, fine geometry) in exchange for higher resolution and bigger batches.

If your product is "readable letters on a sign", measure that trade-off *first*, not last.

## Two models, two places to fail

**The autoencoder** is trained with a mix of reconstruction, adversarial and sometimes perceptual losses, so its latents stay well-behaved for generation.

If the autoencoder (a VAE) blurs text, no amount of prompt engineering in latent space will bring back the real letters. People blame the diffusion U-Net for "bad hands" that actually started in the codec.

Evaluate the two separately: reconstruction alone, versus full generation.

**The diffusion U-Net** is a DDPM-style denoiser with extra cross-attention blocks. Text conditioning is an *input*, not a promise of world knowledge.

**Classifier-free guidance** (a later practice around these models) scales up the difference between the conditional and unconditional predictions. It's a sampling-time setting with a quality-versus-diversity curve. Push it too high, and you get saturated, overconfident images.

## Conditioning as an engineering API

The paper goes beyond text-to-image. Layouts, class labels and other conditioners plug into the same backbone. That's the reusable idea:

- A product that only wanted class-conditional ImageNet still benefits from computing in latent space.
- A product that wants **inpainting** (filling in a region) adds a masked latent and a mask channel, instead of retraining from pixels.

Fine-tuning methods like DreamBooth, and LoRA on the U-Net, inherited this stack, because the frozen VAE acts as a shared codec.

**If you swap the VAE, the U-Net's weights become invalid.** Treat the autoencoder's identifier as part of the model card.

## An example: inpainting

1. Encode the image.
2. Mask a region in latent space.
3. Denoise with the text "replace the sky".
4. Decode.

Visible seams at the edges come from how the mask was dilated, and from the VAE's spatial downsampling, not from "diffusion being random".

Align the mask to the latent grid. If you mask in pixel space and then encode, you've smeared the hole. That kind of bug is specific to latent diffusion.

## Common mistakes

- **Evaluating only FID**, while users care about text and faces.
- **Guidance too high, prompts too long and no policy for negative prompts**, while the team argues about the data.
- **Training the U-Net in latent space with a VAE that isn't frozen**, so the latent distribution drifts.
- **Assuming that open U-Net weights mean you can change the text encoder** without testing them together.

## What to take away

- When pixel-space U-Nets are blowing your budget, run the denoising in a compressed latent space.
- Version the autoencoder together with the denoiser. They're one system.
- Measure how well the autoencoder reconstructs the details your product cares about (text, faces, edges) before tuning prompts.
- Treat conditioners as cross-attention inputs you can swap: text, layouts, edges.
- Don't use latent diffusion if you need pixel-perfect document rendering. Use a graphics stack, or a specialized super-resolution path.
