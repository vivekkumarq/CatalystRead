---
title: "Megatron-LM: Slicing Transformers Across GPUs on Purpose"
slug: "nvidia-megatron-lm-model-parallelism"
description: "NVIDIA's Megatron-LM paper showed tensor and pipeline parallelism so Transformer layers larger than one GPU's memory could still train efficiently on DGX-class boxes."
publishedAt: "2026-10-19"
updatedAt: "2026-10-19"
category: "NVIDIA"
tags:
  - Engineering at Scale
  - NVIDIA
  - Machine Learning
  - Distributed Systems
sources:
  - title: "Megatron-LM: Training Multi-Billion Parameter Language Models Using Model Parallelism"
    author: "Shoeybi et al."
    publisher: "arXiv"
    url: "https://arxiv.org/abs/1909.08053"
  - title: "Megatron-LM GitHub repository"
    publisher: "NVIDIA"
    url: "https://github.com/NVIDIA/Megatron-LM"
---

**Data parallelism** replicates the **whole model** on every GPU.

When the model **doesn't fit**, you have to **slice** it.

NVIDIA's **Megatron-LM** (Shoeybi et al.) popularized efficient **tensor parallelism** for Transformers:

- **Split weight matrices** along hidden dimensions, so each GPU owns **a shard of a layer**.
- **All-reduce** or **all-gather** at well-chosen points: after attention heads merge, and after MLP columns.

Combined with:

- **pipeline parallelism** (layers stacked across stages),
- and in later stacks, **sequence parallelism** and **expert parallelism**,

this became the template for training models far bigger than GPU memory.

**The paper's contribution** wasn't the **existence** of model parallelism. GPipe and others came first.

It was a mapping onto **Transformer blocks** that kept **communication volume tolerable** on NVLink.

## Tensor parallelism inside a layer

**Splitting the MLP:**

1. Split the MLP's **first** linear layer **column-wise**.
2. Split the **second** **row-wise** (or the dual arrangement Megatron documents).
3. The **GeLU** then happens **locally**.
4. **One all-reduce** restores the residual stream.

**Attention heads** split naturally across GPUs.

**This communication sits on the critical path of every token.**

That's why Megatron wants:

- **NVLink-connected** GPUs within the tensor-parallel group,
- the tensor-parallel degree to **match the GPUs on one node**,
- **pipeline and data parallelism** to span **across nodes**.

Mix that mapping up, and you run all-reduces over **InfiniBand inside a layer**. It trains, **badly**.

**More reductions, more problems.**

- **Numerics and determinism** suffer as you add more reductions.
- **Load balance** suffers too. Pipeline stages need **similar compute**, but embedding, attention and unembedding **aren't equal**.

**Pipeline bubbles** (idle time while micro-batches fill the pipe) waste GPUs, unless you have:

- **enough** micro-batches,
- a **schedule** (like **1F1B**) that keeps every stage busy.

Megatron-style code is full of these scheduling details, because **at 100+ GPUs, they dominate efficiency**.

## The ecosystem that copied the paper

DeepSpeed, FairScale, **PyTorch FSDP**, and later **Megatron-Core / NeMo** all absorbed these ideas.

- **FSDP** shards like **ZeRO**.
- **Megatron** shards like **model parallelism**.

Production training often **combines** them: **"3D parallelism"** (data × tensor × pipeline).

**Checkpoint format** becomes a distributed puzzle.

**Resharding** when you change the number of GPUs is a feature you'll need the **first time** a cluster reservation changes.

**When it helps a mid-size team.** The useful case for a mid-size team is when a model **almost** fits.

- **Tensor parallelism of 2**, on a dual-GPU workstation, can unblock work.
- **Jumping to 8-way** tensor parallelism on a poorly connected cloud VM **won't**.

**Profile the communication.** The Megatron repo's configs document a **topology**. They're not magic numbers to paste onto a laptop.

**Inference uses the same splits.** **Tensor-parallel decoding** runs NCCL **all-reduces per token**.

That's why serving a large model is a **networking** problem. The paper was about **training**. The industry applied it to **both**.

**Activation memory is the other wall.**

Tensor parallelism shards the **weights**. But **activations** can still blow GPU memory at **long sequence lengths**.

**Sequence parallelism** and **activation checkpointing** are the usual partners, at some cost in compute.

Log **per-rank allocated bytes** during a **short** run, **before** booking a 256-GPU job. Running out of memory at step 2 is the most expensive way to learn the sequence length didn't fit.

## What to take away

- Split Transformer linear layers so communication lands on residual boundaries, not on every inner multiply.
- Keep high-bandwidth tensor-parallel groups on NVLink islands. Use pipeline and data parallelism across nodes.
- Size pipeline micro-batches to hide bubbles. Idle stages are paid-for GPUs.
- Plan checkpoint resharding for when the number of GPUs changes. It will.
- Only combine model parallelism with data/ZeRO sharding after measuring the fabric. 3D parallelism is easy to misconfigure.
