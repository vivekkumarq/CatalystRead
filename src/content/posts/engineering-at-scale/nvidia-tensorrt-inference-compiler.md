---
title: "TensorRT: Compiling Neural Nets for the Inference SKU"
slug: "nvidia-tensorrt-inference-compiler"
description: "TensorRT lowers trained networks into fused, precision-calibrated kernels so production inference can use Tensor Cores instead of running training graphs unchanged."
publishedAt: "2026-10-18"
updatedAt: "2026-10-18"
category: "NVIDIA"
tags:
  - Engineering at Scale
  - NVIDIA
  - Machine Learning
  - Performance
sources:
  - title: "NVIDIA TensorRT documentation"
    publisher: "NVIDIA"
    url: "https://docs.nvidia.com/deeplearning/tensorrt/latest/index.html"
  - title: "TensorRT developer page"
    publisher: "NVIDIA"
    url: "https://developer.nvidia.com/tensorrt"
---

**Training frameworks** optimize for **flexibility** and **backward passes**.

**Production inference** wants **maximum tokens or images per second**, at a quality bar, on a **specific GPU**, often in **FP16** or **INT8**.

**NVIDIA TensorRT** is a **compiler and runtime** for that job:

1. **Ingest** ONNX (or framework graphs).
2. Apply **layer fusion**, **kernel auto-tuning** and **precision calibration**.
3. **Emit an engine**, bound to one GPU architecture.

The same ResNet or Transformer that trained in PyTorch can run **several times faster** as an engine.

**If** you accept the workflow: building engines **per GPU model**, and **validating accuracy** after quantization.

## Fusion, tactics, and why the builder takes minutes

TensorRT's **builder** searches a space of **"tactics"** (kernel implementations) for each layer, given:

- the **target GPU**,
- the **batch size**,
- the **precision**.

That search is why:

- **building an engine is slow**,
- you **persist engines as artifacts** in CI, instead of building on every box at boot.

**Fusion reduces memory round trips.** A **conv-bias-relu** becomes **one** kernel.

Transformers add **attention fusions**, and later **sparse** or **FP8** paths on new architectures.

**Dynamic shapes** complicate the search. You give **optimization profiles** (min / opt / max), so the engine can handle **variable sequence lengths** without a rebuild per request.

**INT8 calibration** uses a **representative dataset** to choose scale factors.

A **bad calibration set** (the wrong domain) produces a **fast, wrong** model.

Teams must measure the **product metric** (not just top-1 ImageNet accuracy) **on the engine**, not on the PyTorch FP32 graph.

**Mixed precision (FP16)** is easier, but still **not bit-exact**. Some layers stay **FP32**, because they're numerically brittle.

## Deployment: Triton, plugins, and the ONNX gap

**Unsupported operators** fall out to **plugins**, or force a fallback.

**Real graphs always have one custom op.**

- TensorRT's **plugin interface** is how NVIDIA and vendors extend the compiler.
- It's also how engines become **non-portable C++**.

**NVIDIA Triton Inference Server** commonly hosts TensorRT engines, with **batching** and **multi-model scheduling**.

**The operational loop:**

1. **Export** ONNX.
2. **Simplify** it.
3. **Build** an engine in CI, for **each GPU generation** you run.
4. **Canary** the accuracy.
5. **Serve.**

**Version skew is the outage.**

- An engine built for **SM 8.0** won't run on a **different major architecture**.
- A **TensorRT major upgrade** means rebuilding **everything**.

Pin the builder **in the same image that serves**, or at least on the same release train.

**Dynamic batching** in the server can **invalidate** assumptions you tuned at batch=8 in the builder. Include the **real batch distribution** in your optimization profiles.

**Batching policy belongs next to the engine.**

A static engine built for **batch 32** will underperform, or fail, on **batch-1** chat traffic.

Either:

- build **multiple** engines, or
- use **profiles** that cover the **live histogram** of batch sizes.

Throughput-oriented **vision APIs** and latency-oriented **token APIs** shouldn't share one optimization profile "because they're both TensorRT".

## The lesson, even if you never touch TensorRT

The split is worth borrowing:

- **Train** in a flexible graph framework.
- **Deploy** with a specialized compiler that knows the chip.

**ONNX is the handshake.** **Accuracy tests after lowering are mandatory.**

## What to take away

- Compile inference graphs for the target GPU and batch profile. Don't serve training-mode graphs unchanged.
- Persist engines as CI artifacts. Tactic search doesn't belong in the request path.
- Validate product accuracy after lowering to FP16 or INT8, with a calibration set from the right domain.
- Pin TensorRT and the GPU architecture for each slice of the fleet. Engines aren't portable across generations.
- Budget for custom plugins for the one op ONNX won't express, and test it as hard as the rest of the network.
