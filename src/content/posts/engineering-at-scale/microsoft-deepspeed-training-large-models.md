---
title: "ZeRO to Trillions: DeepSpeed and the Memory Wall of Large Training"
slug: "microsoft-deepspeed-training-large-models"
description: "How Microsoft's DeepSpeed library partitioned optimizer state, gradients, and parameters so teams could train models that would not fit on a single GPU's memory."
publishedAt: "2026-09-24"
updatedAt: "2026-09-24"
category: "Microsoft"
tags:
  - Engineering at Scale
  - Microsoft
  - Machine Learning
  - Distributed Systems
sources:
  - title: "ZeRO: Memory Optimizations Toward Training Trillion Parameter Models"
    author: "Rajbhandari, Rasley, Ruwase, and He"
    publisher: "arXiv / SC 2020"
    url: "https://arxiv.org/abs/1910.02054"
  - title: "DeepSpeed: Extreme-scale model training for everyone"
    publisher: "Microsoft Research Blog"
    url: "https://www.microsoft.com/en-us/research/blog/deepspeed-extreme-scale-model-training-for-everyone/"
---

Training a large neural network is a **memory** problem before it's a **compute** problem.

A dense model doesn't only store its **weights**. It also stores:

- **gradients**,
- **optimizer state** (Adam keeps extra tensors for every parameter),
- **activations** for the backward pass.

Those extras **dwarf** the parameters themselves.

**Data-parallel** training used to **replicate all of that on every GPU**. So the largest model you could train was roughly the largest model that fitted **on one device**, however many devices you rented.

Microsoft's **DeepSpeed** library, and the **ZeRO** (Zero Redundancy Optimizer) papers behind it, attacked that **redundancy**.

**Shard** the optimizer state, then the gradients, then the parameters, across the data-parallel ranks. Then the cluster's **total** memory becomes the limit.

## Three stages of not copying everything

- **ZeRO-1** partitions **optimizer state**. Each rank owns a slice of Adam's moments, and only updates that slice.
- **ZeRO-2** also partitions **gradients**.
- **ZeRO-3** partitions the **parameters themselves**. A rank materializes a full layer only when it needs it for compute, then discards it, or reduces it.

**The trade-off:** communication grows as you shard more aggressively.

You trade **memory headroom** for **all-gather** and **reduce-scatter** operations on the critical path.

**DeepSpeed made it configuration.** DeepSpeed's contribution for product teams was turning those stages into **configuration flags** on top of PyTorch, plus complementary tricks:

- **activation checkpointing**,
- **mixed precision**,
- **CPU and NVMe offload**.

So a research group could climb from "fits on 8 GPUs" to "fits on 64, with offload", **without rewriting the model**.

**Offload is the unglamorous hero.** When GPU memory is still too small, **ZeRO-Offload**, and later **ZeRO-Infinity**, push optimizer state (and even parameters) out to **host memory** or **NVMe**, overlapping the copies with compute.

Throughput drops, but the run becomes **possible**.

That matters when the alternative is "wait for the next GPU generation", or "shrink the model until the science changes".

## What still breaks when the flags look easy

**DeepSpeed isn't a compiler that makes topology irrelevant.**

- A cluster with weak **NVLink**, or a poor **InfiniBand** fabric, will spend the whole job in NCCL collectives.
- **ZeRO-3's parameter gathering** is especially sensitive to latency.

**Distributed failures appear.** Heterogeneous nodes, stragglers, and **preemption** in shared clouds produce **deadlocks and timeouts** that a single-node training loop never showed.

**Checkpointing becomes a distributed protocol.**

- **Every rank's shard** must be saved **coherently**.
- **Resuming** must remap shards if the number of GPUs has changed.

Teams that checkpoint as if there were one process discover this on the **first restart after a spot instance is reclaimed**.

**Numeric issues hide under memory wins.** Mixed precision with dynamic loss scaling, partitioned gradients, and fused kernels can **diverge**, in ways that full-replication FP32 used to hide.

You need **the same evaluation recipe** at small scale and large scale, plus a budget for "this configuration is fast, and wrong".

**More parallelism dimensions.** **Pipeline and tensor parallelism** (often combined with ZeRO, and overlapping with Megatron-style model parallelism) add another scheduling dimension:

- **bubble** time,
- **micro-batches**,
- **imbalance** between stages.

DeepSpeed's Megatron and pipeline integrations exist because **ZeRO alone isn't always** the fastest way to use a given machine.

**"For everyone" has limits.** The research blog's pitch, "extreme-scale training for everyone", is true in the sense that **the code is open**. It's false if "everyone" means a laptop.

The idea worth borrowing is the **accounting**:

1. Write down **every tensor** that training holds.
2. Decide which copies are **redundant** across ranks.
3. **Shard or offload** those copies, **before** rewriting the model's architecture.

## What to take away

- Inventory training memory by type of tensor: parameters, gradients, optimizer state, activations. Replicated optimizer state is usually the first free lunch.
- Increase sharding in stages, and measure tokens per second against memory. ZeRO-3 isn't automatically faster.
- Treat host or NVMe offload as a correctness-preserving way to finish a run, then buy faster interconnects if the job is on the critical path.
- Make distributed checkpoints a tested path, including resuming on a different number of GPUs.
- Keep a small-scale numeric baseline. Memory tricks that change the order of reductions can change the model.
