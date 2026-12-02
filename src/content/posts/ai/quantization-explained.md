---
title: "Quantization Explained: What You Lose and What You Gain"
slug: "quantization-explained"
description: "A practical breakdown of LLM quantization techniques, the real quality trade-offs behind them, and how to decide how far to push it."
publishedAt: "2026-07-18"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Quantization
  - Inference
  - LLMs
---

**Quantization** gets pitched as a free lunch: a smaller model, faster inference, "minimal quality loss". The reality is more specific than that.

The quality cost is real, it's uneven across tasks, and how far you can safely quantize depends entirely on what you're using the model for. Treating it as one dial, from "full precision" to "aggressively quantized", hides the decisions that actually matter.

## What's actually being reduced

Model weights are normally stored as 16-bit floating-point numbers (fp16 or bf16). Quantization stores them, and computes with them, at **lower precision**, commonly 8-bit integers (**int8**) or 4-bit representations.

That directly shrinks the memory footprint. And because inference is largely limited by memory bandwidth, it also speeds up generation: less data has to move through memory for each token.

```text
fp16:  16 bits/weight  →  baseline size, baseline quality
int8:   8 bits/weight  →  ~50% size, small quality loss on most tasks
int4:   4 bits/weight  →  ~25% size, noticeable loss on some tasks
```

The size reduction is simple arithmetic. The quality impact is where it gets task-dependent.

## Where quality loss shows up first

Overall benchmark scores (perplexity, general QA accuracy) tend to hold up reasonably well down to int8, and often even int4, for many models.

But averages hide where the damage concentrates. These degrade much more than fluent text generation or general conversation:

- precise numeric reasoning,
- multi-step logical chains,
- recalling rare facts.

A quantized model can sound just as coherent, while being measurably worse at arithmetic, or at recalling a fact it would have got right at full precision. If your application relies on those abilities, benchmark on your own task, not a general leaderboard, before deciding a level of quantization is safe.

## Quantization methods aren't interchangeable

- **Post-training quantization (PTQ)**: quantize the weights of a model that's already trained, with no retraining. It's fast and cheap, but the model never learned to cope with the lost precision, so quality drops more at aggressive bit widths.
- **Quantization-aware training (QAT)**: simulate quantization during training or fine-tuning, so the model adapts its weights to be robust to it. Better quality at a given bit width, but it needs training infrastructure and data, not a quick step afterwards.
- **Weight-only versus weight-and-activation quantization**: quantizing only the stored weights (and computing at higher precision) is safer and simpler. Quantizing activations too gives more speed, but is more sensitive to outlier values, and needs careful calibration to avoid sudden drops in quality.

```python
# Conceptual: weight-only int8 quantization
def quantize_weights(weights_fp16, scale=None):
    scale = scale or (weights_fp16.abs().max() / 127)
    weights_int8 = (weights_fp16 / scale).round().clamp(-127, 127).to(int8)
    return weights_int8, scale  # scale needed to dequantize during compute
```

## Deciding how far to push it

| Use case | Reasonable starting point |
|---|---|
| High-stakes reasoning, numeric/financial tasks | fp16 or int8, validate carefully before going lower |
| General chat, summarization, creative tasks | int8 usually safe, int4 often acceptable |
| Edge/on-device deployment, cost-constrained batch jobs | int4 or lower, accept the trade-off deliberately |
| Anything user-facing with brand risk from visible errors | Benchmark on your specific eval set before committing |

The only reliable way to answer "how far can we quantize?" is to run your own eval suite (the same one you'd use for a model swap) at each candidate precision, against your own mix of tasks.

A quantization level that's fine for a summarization feature can be unacceptable for one that does arithmetic on user data, even though it's the same underlying model.

## The infrastructure trade-off is real too

Lower precision isn't free on the infrastructure side either:

- Not every GPU has efficient kernels for every bit width.
- int4 inference sometimes trades memory savings for extra compute, depending on hardware support.

Check the actual latency and throughput gains on your target hardware, rather than assuming speed scales linearly with bit width. The theoretical size reduction doesn't always turn into a proportional speed-up.

## A real way this goes wrong

- A team quantizes a model that writes invoices to int8. BLEU on a chat eval is "close enough", but in a handful of cases, amounts like `1099` become `1098`. They ship anyway, because average exact-match on a general benchmark barely moved.
- A second team quantizes the embeddings used for legal search to 4-bit. The nearest neighbours shuffle just enough that a critical statute falls out of the top five.

The root mistake is using a generic quality number for a task that's sensitive to numbers or retrieval. Keep a task-specific exact-match slice, compare calibration methods, and leave residual layers at higher precision if that's where the errors concentrate.

Quantization is a product change, not a compiler flag.

## When quantization is the wrong tool

- If the model already fits with room to spare, and latency is fine, don't quantize just for the blog post.
- If errors on digits, code or rare names are unacceptable and you have no evals, quantization is the wrong knob.
- Don't mix quantized embeddings with an index built from full-precision vectors without rebuilding the index.
- Quantization-aware training is overkill for a one-off batch job.

Prefer a smaller full-precision model you can evaluate, over an aggressive 3-bit experiment on your critical path.
