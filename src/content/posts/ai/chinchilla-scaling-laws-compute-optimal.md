---
title: "Chinchilla: Compute-Optimal Training Means More Tokens, Not Only More Parameters"
slug: "chinchilla-scaling-laws-compute-optimal"
description: "Hoffmann et al. showed Kaplan-style laws overemphasized parameters. For a fixed FLOP budget, smaller models trained on more tokens win. How to use the 20-token rule without cargo-culting 2022 hardware."
publishedAt: "2026-10-17"
category: "AI"
tags:
  - AI
  - Scaling
  - Language Models
  - Research
sources:
  - title: "Training Compute-Optimal Large Language Models"
    author: "Jordan Hoffmann et al."
    publisher: "arXiv 2022"
    url: "https://arxiv.org/abs/2203.15556"
---

Kaplan and colleagues gave the industry a mental model: bigger models are better, and you can stop training relatively early for a model's size.

Hoffmann and colleagues retrained a large set of models with a **fixed compute budget**, and asked a different question: given a set number of FLOPs, how should you split them between **model size (parameters)** and **training data (tokens)**?

Their answer: the large models of the time were **undertrained**. The compute-optimal point they popularized was roughly **20 tokens per parameter**. Their Chinchilla model had 70 billion parameters trained on 1.4 trillion tokens, and this smaller, longer-trained model beat a much larger, shorter-trained Gopher-style baseline on many evaluations.

If you're planning a pretraining run, this paper is your budget meeting.

And parameters aren't free at inference time either. A 70B model that was compute-optimal to train can be cheaper to *serve* than a 280B model that never saw enough data.

## Three methods, one conclusion

They estimated the compute-optimal frontier in three different ways. One was **IsoFLOP curves**: keep the FLOPs fixed, vary the model size, and see which size reaches the lowest loss.

The confidence comes from all three methods agreeing. A single power-law fit through a messy scatter plot wouldn't carry the same weight.

If all you remember is "20 tokens per parameter", remember it's a **2022 fit**, for their architecture, tokenizer and data.

Later Llama models used far *more* tokens than Chinchilla-optimal, because inference cost, and a fixed serving size, change the goal. **Training-optimal isn't serving-optimal.**

Overtraining a 7B model on lots of tokens can be perfectly rational if you'll serve that 7B model a billion times. Chinchilla never forbade that. What it forbade was pretending a 500B model trained on too few tokens is "the properly scaled one".

## Data quality still sits outside the law

Scaling laws assume extra tokens look like the earlier ones. Duplicates, contamination with test data, and low-quality synthetic text all change the curve.

Hoffmann and colleagues didn't give anyone a licence to scrape until the FLOP budget is full. If your loss falls while your private evaluation stays flat, you're optimizing for the pretraining data, not for your product.

**The optimizer, batch size and learning-rate schedule are part of "compute" too.** A badly tuned 70B model isn't a Chinchilla replica. The paper's runs were careful. A one-off run may not be.

## An example: splitting the FLOPs

Say your budget can train either a 30B model on T tokens, or a 7B model on roughly four times T. (These are order-of-magnitude figures, and depend on the architecture.)

Chinchilla says to check which one lands closer to the frontier. Then remember that you have to *serve* the winner.

- If the overtrained 7B model wins on your app's evaluation and fits on a single GPU, you've applied the 2022 lesson plus a 2026 serving constraint.
- If you've already committed to serving a 70B model, put extra tokens into that 70B, rather than growing to a 140B you can't host.

## Common mistakes

- **Using Kaplan's exponents** to size a 2026 training run.
- **Treating 20× as a moral law**, even after changing the tokenizer, moving to mixture-of-experts, or repeating data.
- **Ignoring inference.** Training-optimal models can still be too big to deploy.
- **Comparing Chinchilla 70B with a chat-tuned 70B**, as if the paper measured instruction following.

## What to take away

- For a fixed training budget, choose model size and token count *together*. Don't just make the model deeper.
- Re-fit, or at least re-check, the tokens-per-parameter ratio on your own stack. The number is a starting point, not a constant.
- Separate training-optimal from serving-optimal. Overtrain small models when serving costs dominate.
- Keep data quality in the loop. Extra tokens of junk aren't Chinchilla tokens.
- Don't cite the paper to justify a giant, undertrained model because "Kaplan said parameters".
