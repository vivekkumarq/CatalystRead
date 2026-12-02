---
title: "GPipe: Pipeline Parallelism With Micro-Batches and a Predictable Memory Story"
slug: "gpipe-pipeline-parallelism"
description: "Huang et al. split a deep net across accelerators, pump micro-batches through the pipeline, and recompute activations to fit giant models. Bubble time, batch size, and when tensor parallelism is the better split."
publishedAt: "2026-10-24"
category: "AI"
tags:
  - AI
  - Distributed Training
  - Performance
  - Research
sources:
  - title: "GPipe: Efficient Training of Giant Neural Networks using Pipeline Parallelism"
    author: "Yanping Huang et al."
    publisher: "NeurIPS 2019"
    url: "https://arxiv.org/abs/1811.06965"
---

**Data parallelism** copies the whole model onto every chip. When the model doesn't fit on one chip, you have to split it up.

**GPipe**, from Huang and colleagues, puts consecutive layers on consecutive accelerators, like stations on an assembly line. It then runs a **pipeline of micro-batches**: while chip 2 works on micro-batch `k`, chip 1 works on micro-batch `k+1`.

They used it to train giant CNNs and a large transformer, combined with two other techniques:

- **gradient accumulation**, so the optimizer still sees one large logical batch,
- **activation recomputation**, so memory grows with the pipeline, not with every layer's stored tensors on every chip.

The idea (pipelined dataflow) is older than GPipe. The paper turned it into a recipe people could copy, for training models on TPUs and GPUs that were "too deep to fit".

## Bubbles are the tax

At the start and end of each step, some chips sit idle, waiting. Those idle gaps are called **bubbles**.

The bubble fraction shrinks as you increase the number of micro-batches relative to the number of pipeline stages:

- **8 stages and 8 micro-batches**: you'll hate your utilization.
- **8 stages and 32 micro-batches**: much better, but you need a global batch big enough to slice that finely.

That ties pipeline depth to batch size, and batch size to optimization: batch-norm statistics, Adam's effective batch, and generalization. GPipe isn't free parallelism. It's a constraint on the shape of your batches.

In the original synchronous design, the weights update after the pipeline drains. Asynchronous variants with stale weights exist elsewhere, but they're a different reliability story.

## Recomputing activations versus storing them

To backpropagate through a stage, you need its activations. Storing all of them, across a deep pipeline, blows up memory.

GPipe's **checkpointing** recomputes the forward pass within a stage during the backward pass. You spend extra FLOPs to save memory. That trade is now standard even without pipelines (activation checkpointing in Megatron-style trainers).

If you turn off recomputation and run out of memory, you haven't disproved GPipe. You've just chosen the other side of the trade.

## An example: splitting a model

- A 48-layer transformer on 8 GPUs, with 6 layers per GPU.
- A global batch of 256, split into micro-batches of 8, gives 32 micro-batches. The bubble is acceptable.
- Then you notice GPU 0 is bottlenecked by the embeddings, and GPU 7 by the final softmax.

Rebalance the stages by parameter count *and* FLOPs, not by number of layers. Uneven stages are why pipelines look "buggy" in traces.

## Common mistakes

- **Too few micro-batches.**
- **Combining pipeline and data parallelism** without thinking about the all-reduce of the accumulated gradients.
- **Batch normalization across micro-batches**, with statistics that don't match the logical batch you intended.
- **Assuming pipelining removes the need for tensor parallelism** on very wide layers. Sometimes you need both (as in later work: 1F1B scheduling, Megatron).

## 1F1B and later schedulers

GPipe's "flush at the end" schedule is easy to reason about, but leaves more bubble than the **one-forward-one-backward (1F1B)** schedules used in later Megatron-style trainers.

If a vendor's slide says "pipeline parallel", it may not mean GPipe's schedule. The memory profile changes too: 1F1B can store fewer activations than a naive GPipe flush.

When you debug a hang, first ask which schedule you're on, then check the micro-batch count. A mismatch between the documented GPipe schedule and an actual 1F1B implementation is a common reason "the paper's formula doesn't match our traces".

## What to take away

- When the model doesn't fit, split consecutive layers across devices, and fill the pipeline with micro-batches.
- Choose the micro-batch count to hide bubbles, and treat that as a constraint on optimization.
- Recompute activations within each stage, and measure the FLOP cost.
- Balance stages by *time*, not by layer count.
- Prefer tensor or sequence parallelism when the bottleneck is one very wide layer, rather than depth.
