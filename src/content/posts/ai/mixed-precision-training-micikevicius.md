---
title: "Mixed-Precision Training: FP16 Math With FP32 Where the Bits Actually Matter"
slug: "mixed-precision-training-micikevicius"
description: "Micikevicius et al. (2018) trained deep nets with half-precision arithmetic using loss scaling and fp32 master weights. The recipe still sitting under AMP, bf16, and most large-model trainers."
publishedAt: "2026-10-26"
category: "AI"
tags:
  - AI
  - Performance
  - Training
  - Research
sources:
  - title: "Mixed Precision Training"
    author: "Paulius Micikevicius et al."
    publisher: "ICLR 2018"
    url: "https://arxiv.org/abs/1710.03740"
---

FP32 (32-bit floating point) used to be the default number format for tensors, because it felt safe.

Micikevicius and colleagues showed that you can run the heavy matrix multiplications in **FP16** (and later, **bfloat16**), as long as you keep a few pieces in higher precision:

- a **master copy of the weights**, for the update,
- **accumulations** that would otherwise underflow,
- a **loss scale**, so tiny gradients don't vanish in half precision.

Tensor Cores turned this into a speed story, not just a memory story. Almost every modern training stack's Automatic Mixed Precision (AMP) is this paper, plus better defaults.

If you "just cast the model to half precision" and training diverges, you haven't disproved mixed precision. You skipped the recipe.

## Loss scaling is a numerical control loop

FP16 has a narrow exponent range. Gradients in deep networks can be smaller than the smallest number it can represent normally, so they round to zero.

The fix:

1. Multiply the loss by a scale `S`.
2. Backpropagate.
3. Divide the gradients by `S` again ("unscale") before the optimizer step.

**Dynamic loss scaling** adjusts `S` automatically. If you see `inf` or `nan`, lower `S`. If things stay finite for a while, raise it.

**bfloat16** has a much wider exponent range, which makes this far less delicate on GPUs and TPUs that support it. That's why many LLM training runs prefer bf16, while keeping fp32 accumulation in the optimizer.

The 2018 paper is still the right mental model: **precision isn't one knob. Each tensor has a role.**

**Master weights in FP32** stop the optimizer from rounding away small updates. Adam's moment estimates also need more than 16 bits in many setups (fp32 states, or later 8-bit Adam work). If you store everything in FP16, training can *look* like it's working while the weights are actually frozen.

## What changed after 2018

- LayerNorm and softmax still often stay in fp32.
- FlashAttention and fused kernels have their own accumulation rules.
- **FP8 training** (later NVIDIA and Transformer Engine recipes) is mixed precision with yet another format, and yet more scaling.

Read the 2018 paper so you understand *why* those scalers exist, not so you copy FP16 Tensor Core constraints onto an FP8 run.

## An example: training diverges

A ResNet or transformer, with AMP on, and a fixed loss scale of 2^16. On one unusual batch, the backward pass produces the first `inf`.

- Dynamic scaling would have backed off.
- Static scaling blows up the run.

So you enable `inf` checks, skip that step, and reduce the scale.

A second failure: the master weights are in FP16. The loss looks fine, but accuracy never moves. The update `W += lr * g` rounds straight back to `W`. Restore fp32 master weights.

## Common mistakes

- **Measuring AMP speedup on a small GPU**, where you aren't limited by Tensor Core throughput.
- **Logging metrics computed on the scaled loss**, which produces nonsense.
- **Clipping gradients before unscaling them.** The clipping fights the scale.
- **Feeding bf16 tensors into a fused kernel that only supports fp16.**

## Gradients, clipping and logging

- **Unscale before you clip**, and log the *unscaled* global gradient norm. A dashboard of scaled norms will look like the model is exploding, when you've only raised the loss scale.
- **Save the current scale in checkpoints**, so resuming doesn't restart at 2^16 on a run that had backed off to 2^10.
- **Count skipped steps.** When a step skips because of `inf`, track the skip rate. If it's more than a rare blip, your learning rate or initialization is wrong, and the scaling is hiding it.

Mixed precision is a numerical control loop. Operate it like one.

## What to take away

- Choose data types by role: matrix multiplications in reduced precision, master weights and sensitive reductions in fp32.
- Use (dynamic) loss scaling for fp16. Don't treat `inf` as a random CUDA bug.
- Keep the optimizer's maths wide enough that updates can actually be represented.
- Re-validate AMP whenever you change kernels, batch size or model depth.
- Don't cast everything to half precision as a memory hack, without the rest of the method.
