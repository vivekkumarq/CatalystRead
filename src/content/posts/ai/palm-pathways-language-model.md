---
title: "PaLM: Pathways-Scale Dense Models and What Actually Moved the Benchmarks"
slug: "palm-pathways-language-model"
description: "Chowdhery et al. trained a 540B dense decoder with Pathways on TPU pods. Discontinuous jumps on reasoning, multilinguality, and the infrastructure story behind a single giant dense model."
publishedAt: "2026-10-16"
category: "AI"
tags:
  - AI
  - Language Models
  - Scaling
  - Research
sources:
  - title: "PaLM: Scaling Language Modeling with Pathways"
    author: "Aakanksha Chowdhery et al."
    publisher: "Journal of Machine Learning Research, 2023"
    url: "https://arxiv.org/abs/2204.02311"
---

**PaLM** is what happens when you take the GPT-3 recipe (a dense, decoder-only transformer trained on next-token prediction) and push it to **540 billion parameters**, on Google's **Pathways** system.

Chowdhery and colleagues report more than benchmark tables. They also describe the training infrastructure: how to keep a huge TPU pod busy, how they set up parallelism, and which evaluation tasks improved smoothly with scale versus which ones **jumped**.

The jumps got the most attention: chain-of-thought style reasoning, and certain BIG-bench tasks that looked almost flat until the largest model.

That's a planning warning:

- If you only train the 8B cousin and conclude "this task is impossible for LMs", you might be measuring a size threshold, not a law of nature.
- If you only read the 540B numbers, you'll spec a model you can't serve.

## Pathways is part of the paper

A 540B dense model is a distributed systems project. Pipeline and sharded data parallelism, replica scheduling and failure recovery decide whether the run even finishes.

The architecture details matter: SwiGLU, parallel attention and feed-forward in some blocks, RoPE, and shared input and output embeddings. But they aren't why "Pathways" is in the title.

If you aren't on TPU pods, the lesson that transfers is: **design the training system first, then the novel layer.** At this scale, steps lost to straggling machines matter more than clever kernels.

They also discuss building the dataset at scale: filtered web, books and code. **Contamination and memorization get worse as capacity grows.** Read PaLM's few-shot results on public benchmarks with the same suspicion GPT-3 invited: did the 540B model see the test set? Use private evaluations to decide whether to ship.

## Smooth scaling versus sudden jumps

Some metrics improve predictably with scale. Others sit near chance level, until suddenly they don't.

The paper's discussion of these discontinuities is more useful than any single SuperGLUE clone. For product forecasting, plot your *actual* task against model size, on the models you can afford. Don't interpolate a 540B result from an 8B failure and a blog post.

PaLM's multilingual and code results also argued for **mixing those domains into pretraining**, not treating them as add-on fine-tunes only. If your PaLM-style run is English-only, don't expect PaLM-style translation anecdotes.

## An example: checking whether scale helps

You have 8B and 62B models, plus a 540B-class teacher you can only distill from.

- On a customer FAQ task with retrieval, the 8B model already saturates, because the documents do the work.
- On a multi-step internal policy question *without* retrieval, you see a jump at 62B, and can't afford 540B.

So you invest in retrieval, instead of chasing PaLM. The paper tells you scale *can* unlock skills. It doesn't tell you that your task is one of them.

## Common mistakes

- **Citing PaLM to justify an untested 10× increase in parameters**, when your real bottleneck is data or evaluation.
- **Ignoring serving.** A 540B dense model is a research artifact for most companies.
- **Copying architectural details** (like parallel layers) without the rest of the training recipe.
- **Treating sudden benchmark gains as aligned product behaviour.**

## What to take away

- Log which tasks scale smoothly and which jump. Don't forecast from a single model size.
- Treat the training orchestrator as a first-class design, not an afterthought for the cluster.
- Mix code and multilingual data into pretraining if they're product surfaces, not just English web.
- Use PaLM-scale numbers as proof something is possible, then distill or retrieve down to a model you can serve.
- Don't start a 540B dense training run to fix a RAG pipeline that can't retrieve the right paragraph.
