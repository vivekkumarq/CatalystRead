---
title: "Speculative Decoding: Draft Cheap Tokens, Verify With the Model You Actually Trust"
slug: "speculative-decoding-faster-inference"
description: "Leviathan et al. use a small draft model to propose token blocks and the large model to accept or reject them in parallel. Same distribution, fewer serial large-model steps, and the acceptance-rate math that decides whether you win."
publishedAt: "2026-10-21"
category: "AI"
tags:
  - AI
  - Inference
  - Performance
  - Research
sources:
  - title: "Fast Inference from Transformers via Speculative Decoding"
    author: "Yaniv Leviathan, Matan Kalman, Yossi Matias"
    publisher: "ICML 2023"
    url: "https://arxiv.org/abs/2211.17192"
---

Autoregressive decoding is **serial**: each forward pass of the large model depends on the token it just produced.

**Speculative decoding** (also called speculative sampling) breaks that serial chain, *without changing the large model's output distribution*:

1. A cheaper **draft** model proposes several future tokens.
2. The large model scores all those positions in **one parallel pass** (like a small prefill).
3. A **rejection sampler** keeps a prefix of the draft, in a way that's mathematically identical to sampling from the large model alone.

Leviathan and colleagues made this practical, and spelled out the acceptance rule.

The product promise is **lower latency**, not a new style of English.

- If your draft model is a poor imitator, you accept about one token at a time, and pay extra overhead.
- If it's a good imitator, you skip several serial large-model steps per round.

## Correctness comes from a sampling theorem, not a vibe

The algorithm is designed so the output follows exactly the same distribution as the target model. That's why labs like it more than "just train a smaller model". You keep the 70B (or API-quality) behaviour.

You *don't* keep it if you:

- approximate the rejection step,
- clamp logits differently, or
- use a draft model with a different tokenizer.

Then you have a faster, *different* model. Say so in your evaluation.

**The acceptance rate is the key metric.** It depends on the temperature, how well the draft model is aligned with the target, and the domain.

- Code, with its rigid syntax, can accept long chunks.
- Open-ended poetry may not.

Tune the draft depth. Longer drafts only help while they stay plausible.

## Systems constraints

- **You need to run two models.** Memory must hold both, or you swap them in and out and lose the win.
- **A shared vocabulary and chat template are mandatory.**
- **Descendants try to avoid the second model.** Medusa-style heads and self-speculative methods draft from the target model itself. The 2023 paper is the two-model template.

**Batching is harder.** Batching speculative requests is uglier than batching normal decoding. If your server is already packed with large batches, the win shrinks. Speculative decoding shines when you're latency-bound on small batches.

## An example: choosing a pair

- **Target:** a 70B instruct model.
- **Draft:** a 7B model trained on the same mix, with SFT.
- **Draft length:** K=5 tokens.

Log the mean accepted length.

- If it's 1.2, you're losing. Distill the 7B on 70B outputs from your domain, and try again.
- If it's 3.5, ship it, and watch the temperature. At T=0 (greedy), acceptance often rises. At T=1.0, it falls.

Don't quote a speed-up from a greedy internal benchmark if production samples.

## Common mistakes

- **A tokenizer mismatch** that silently breaks the rejection test.
- **Measuring wall-clock time on an idle GPU**, then serving under a batch of 32.
- **A draft model instruction-tuned differently**, so it proposes the wrong register (verbose versus terse).
- **Claiming identical quality without a side-by-side evaluation**, after "simplifying" the sampler.

## Measure the right speed-up

Report:

- the mean accepted length,
- target-model forward passes per output token,
- end-to-end milliseconds, at your production batch size and temperature.

A 3× speed-up on an empty GPU at T=0 won't survive a loaded server at T=0.8.

If you touched the sampler, also track quality, with a side-by-side evaluation or a KL estimate. Speculative decoding is *allowed* to be boring: the same strings, with fewer serial steps. If the strings change, you've shipped a different model, and you should say so.

## What to take away

- Keep the target distribution by using a proper rejection rule. Treat speed-ups without that rule as distillation.
- Track mean accepted tokens as your health metric.
- Run a compatible draft model alongside. The tokenizer and template are part of compatibility.
- Use speculation for latency-bound, small-batch decoding, not as a universal throughput hammer.
- Skip it when a well-distilled 7B model already meets your quality bar. Serving one model is simpler.
