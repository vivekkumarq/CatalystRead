---
title: "Core ML: Inference That Ships in the App Binary"
slug: "apple-coreml-on-device-inference"
description: "Apple's Core ML runtime runs converted models on CPU, GPU, and Neural Engine so features like camera effects and keyboard suggestions do not need a round trip to a datacenter."
publishedAt: "2026-10-27"
updatedAt: "2026-10-27"
category: "Apple"
tags:
  - Engineering at Scale
  - Apple
  - Machine Learning
  - On-device
sources:
  - title: "Core ML documentation"
    publisher: "Apple Developer"
    url: "https://developer.apple.com/documentation/coreml"
  - title: "Core ML Tools"
    publisher: "Apple"
    url: "https://apple.github.io/coremltools/"
---

A camera shutter can't wait for a round trip across the internet.

Apple's on-device features (scene classification, parts of on-device dictation, lifting a subject out of a photo, next-word prediction on the keyboard) all run through **Core ML**.

- A model package (`.mlmodel` or `.mlpackage`) is **compiled for the device**.
- A runtime executes it, assigning each operation to the **CPU**, the **GPU** (through Metal) or the **Neural Engine (ANE)**.
- `coremltools` converts models from PyTorch or ONNX. The real work is quantization and mapping operations.

The product bet is latency, privacy (pixels stay on the device) and working offline.

The engineering bet is that a converted model will produce numbers close enough to the original training that QA won't reject the feature.

## Conversion is the product

**Not every PyTorch operation has a Neural Engine kernel.** During conversion, an unsupported operation is either broken down into smaller ones, falls back to the CPU (slow and battery-hungry), or fails.

Teams that train with exotic activation functions find this out at the Core ML compile step, which is the wrong time.

The discipline:

- keep an **allowlist of supported operations** during training,
- run a **golden-image test**: the same input tensor, with a bounded numeric difference from the Python output.

**Quantization** (FP16, INT8, and later palettization) is needed to fit models in memory and to use the Neural Engine efficiently. It's also where accuracy dies, if the calibration set is wrong.

**Model size is an App Store tax.** A 200 MB vision model in the app binary hurts download conversion.

Apple provides background download and on-demand resource patterns. Core ML models can be compiled at install time, or on first launch (`MLModel.compileModel`).

Compiling on first launch, on the main thread, freezes the app for users. Cache the compiled model in the app's container.

## Scheduling the silicon, without melting the phone

The runtime's compute-unit hints (`cpuOnly`, `cpuAndGPU`, `all`) aren't cosmetic.

- The **Neural Engine** is great for steady, CNN-like graphs, and can be worse, or unavailable, for models with a lot of control flow.
- The **GPU** competes with UI rendering.

**Thermal and battery throttling change performance mid-session.** A demo on a plugged-in iPhone 15 Pro doesn't predict a warm iPhone in a pocket.

Profile with Instruments (the Core ML and Neural Engine instruments) on the **slowest** device you claim to support.

**Privacy is a process.** If you log images for debugging, you've built the cloud pipeline you said you didn't need.

**On-device also means you can't hot-patch a bad model** without an app update, or a downloaded model with its own signing story. Model deployment needs to think about signing and rollback, like any other asset.

The idea worth borrowing is splitting product features into **"must run on the device"** and **"can run on a server"**. For the on-device ones:

- constrain the operations used in training,
- test conversion in CI,
- budget for size and heat,
- never block the UI thread on compiling or the first inference.

**Preprocessing must match training.** A vision model trained on a particular crop and colour space will look like "Core ML is inaccurate" if the camera buffer arrives in a different format.

Keep the preprocessing inside the model package where you can, so iOS and Python can't drift apart. Where you can't, share one documented tensor layout, and fail closed if the buffer size is wrong.

## What to take away

- Train within the set of operations your on-device runtime actually accelerates.
- Golden-test converted and quantized models against the training framework, on a fixed batch.
- Compile and load models off the main thread, and cache the compiled result.
- Profile on the slowest supported device, under thermal load, not just the flagship model in the ads.
- Sign and version downloaded models. On-device doesn't mean it can't be patched, but you need a plan.
