---
title: "QLoRA: Fine-Tune 65B-Class Models on a Single GPU Without Pretending 4-Bit Is Free"
slug: "qlora-efficient-finetuning"
description: "Dettmers et al. combine 4-bit NormalFloat quantization, double quantization, and paged optimizers with LoRA so large models fit in consumer memory. What is exact, what is approximate, and where quality actually drops."
publishedAt: "2026-10-05"
category: "AI"
tags:
  - AI
  - Fine-tuning
  - Quantization
  - Efficiency
sources:
  - title: "QLoRA: Efficient Finetuning of Quantized Language Models"
    author: "Tim Dettmers, Artidoro Pagnoni, Ari Holtzman, Luke Zettlemoyer"
    publisher: "arXiv 2023"
    url: "https://arxiv.org/abs/2305.14314"
---

LoRA already shrank the set of parameters you train. **QLoRA**, from Dettmers and colleagues, attacks the other wall: the frozen base model still has to sit in GPU memory.

It does three things:

1. Stores the base model in a **4-bit NormalFloat (NF4)** format, designed around the typical distribution of pretrained weights.
2. Quantizes the quantization constants themselves (**"double quantization"**), so the metadata doesn't eat the savings.
3. Uses **paged optimizers**, so a spike in Adam's moment buffers doesn't run the job out of memory.

The gradients and the LoRA weights stay in higher precision.

The headline result: a 65B-class model fine-tuned on a single 48 GB GPU.

This isn't "training in 4-bit arithmetic" as a slogan. During the forward pass, the base weights are converted back (dequantized) to the compute data type, often bfloat16, on the fly. You pay extra maths to save memory.

- If your bottleneck is tokens per second on a cluster that already holds 16-bit weights, QLoRA is the wrong lever.
- If your bottleneck is "we have one box and a weekend", this is the paper that made that weekend possible.

## Why NF4, not a generic 4-bit grid

Neural network weights are roughly normally distributed after training. A uniform integer grid wastes codes on the rare extreme values, and under-resolves the crowded middle.

**NF4** places its quantization bins so that each one is used about equally, assuming a Gaussian distribution. **Blockwise** quantization keeps a local scale for each block. Double quantization then compresses those scales.

If you swap NF4 for a naive absmax int4, because that's the only kernel your runtime has, you aren't reproducing QLoRA's quality story. Measure perplexity, or a task evaluation, against a 16-bit LoRA baseline before declaring victory.

## Paged optimizers: a systems footnote that saves runs

Adam stores two moment tensors per trainable parameter. LoRA keeps that set small, but memory still **spikes** sometimes.

The paper's use of unified memory paging admits that **peak** memory, not average memory, is what kills fine-tunes. If your framework kills the job at 99% of VRAM, you don't have a maths problem. You have an allocator problem. QLoRA treated that as in scope.

## An example: a memory budget

You want to adapt a Llama-class 33B model on a 24 GB card.

- 16-bit weights alone don't fit.
- A 4-bit base, plus rank-64 LoRA on the attention and MLP layers, might.
- You still need memory for activations at a reasonable sequence length. **Gradient checkpointing** is part of the recipe, whether or not the paper's abstract mentions your framework.

If you then raise the batch size until you run out of memory, you haven't "failed at QLoRA". You've spent the memory you just freed on a bigger batch. Pick one: longer context, a larger batch, or a higher rank.

## Common mistakes

- **Serving the 4-bit training snapshot with no merge or export path.** Training precision and inference precision are different products.
- **Comparing QLoRA-tuned chat models with 16-bit base models** on chat benchmarks, and blaming the whole gap on quantization. The quality of the instruction data usually matters far more.
- **Training with NF4 and serving with a different 4-bit scheme**, without evaluating. The adapter learned around one particular pattern of noise.
- **Ignoring tokenizer and chat-template mismatches** while debugging "quantization loss".

## What to take away

- When memory is the constraint and you still want LoRA-quality updates, quantize the frozen base, not the adapter.
- Use a quantizer matched to the weight distribution (NF4, in this paper), not just the first int4 kernel in your stack.
- Track peak memory, and page the optimizer state. Average VRAM lies.
- Always keep a 16-bit LoRA or full fine-tuning reference on a slice of data, so you know what 4-bit is costing you.
- Don't use QLoRA when the model already fits in 16-bit, and your evaluation is sensitive to tiny quantization noise (as some classification heads are).
