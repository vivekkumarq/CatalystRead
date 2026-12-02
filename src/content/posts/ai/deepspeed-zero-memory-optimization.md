---
title: "ZeRO: Shard Optimizer State, Gradients, and Parameters Instead of Replicating Them"
slug: "deepspeed-zero-memory-optimization"
description: "Rajbhandari et al. (ZeRO) split Adam's memory across data-parallel ranks so you can train models that would OOM if every GPU held a full copy. Stages 1–3, communication volume, and when not to go to ZeRO-3."
publishedAt: "2026-10-25"
category: "AI"
tags:
  - AI
  - Distributed Training
  - DeepSpeed
  - Research
sources:
  - title: "ZeRO: Memory Optimizations Toward Training Trillion Parameter Models"
    author: "Samyam Rajbhandari, Jeff Rasley, Olatunji Ruwase, Yuxiong He"
    publisher: "arXiv 2020"
    url: "https://arxiv.org/abs/1910.02054"
---

Standard **data parallel** training is simple, and greedy with memory. Every GPU (rank) holds a full copy of:

- the parameters,
- the gradients,
- Adam's two moment buffers.

Those optimizer states take up most of the memory when you train in mixed precision with fp32 master weights.

**ZeRO** (Zero Redundancy Optimizer), from Rajbhandari and colleagues, **shards** these tensors across the GPUs, so each one only holds a slice. It comes in stages:

- **Stage 1** shards the optimizer state.
- **Stage 2** also shards the gradients.
- **Stage 3** also shards the parameters, gathering them just in time for the operation that needs them.

The authors framed this as a path to training trillion-parameter models on clusters that were already good at all-reduce.

DeepSpeed turned the paper into a default config flag. If you've ever set `zero_stage: 2` to fit a full fine-tune of a 7B model onto a few GPUs, you've used this work.

## Communication is the other side of the trade

Sharding saves memory by moving bytes around instead.

ZeRO-3 in particular gathers parameters for the forward and backward passes, then reduce-scatters the gradients. On a slow interconnect, the model can fit in memory and still stall every step.

The paper's analysis is worth reading as a budgeting exercise: memory per GPU versus extra communication.

- Machines connected with **NVLink** suit ZeRO-3 far better than machines on **Ethernet**.
- **Offloading to the CPU** (the later ZeRO-Offload) is another point on the same curve: even more memory headroom, and even more latency.

If your model already fits with plain DDP and your network is slow, ZeRO makes things *worse*. Fitting in memory isn't the only goal. Tokens per second is.

## Combining with pipeline and tensor parallelism

ZeRO shards *data-parallel* state. You can combine it with **tensor parallelism** (splitting layers within a node) and **pipeline parallelism** (splitting layers across nodes). The number of possible configurations explodes.

Start from a known, working 3D-parallel recipe. Don't turn on ZeRO-3, pipeline-8 and tensor-parallel-8 all on the same night. The paper's contribution is the data-parallel memory axis, not a complete cluster compiler.

## An example: a fine-tune that doesn't fit

- A full fine-tune of a 13B model, with Adam, on four 40 GB GPUs.
- Plain DDP runs out of memory because of the optimizer state.
- ZeRO-2 fits, and throughput is acceptable over NVLink.
- You try ZeRO-3. It fits a slightly larger batch, but you lose 30% of your tokens per second on the extra node connected by Ethernet.
- So you stay at ZeRO-2.

That's a successful reading of the paper: pick the stage that solves your memory problem, and stop *before* communication starts to dominate.

## Common mistakes

- **ZeRO-3 with tiny micro-batches**, so the cost of gathering parameters dominates.
- **Saving checkpoints wrongly.** Each GPU only holds a shard, so a naive `state_dict` is incomplete.
- **A custom optimizer that ZeRO doesn't wrap**, which mixes up precision and master weights.
- **Assuming ZeRO makes training faster.** It's a *memory* technique.

## Checkpointing and resuming are part of ZeRO

Because the parameters live in shards, a naive `torch.save(model.state_dict())` on rank 0 is a trap.

- Use the engine's consolidated export when you need a single file for inference.
- Test reloading on a *different* number of GPUs than you trained on. The first time you resume a ZeRO-3 job on 4 GPUs after training on 8, you'll find out whether your conversion script really works.
- Write down how the training data type maps to the serving data type. A sharded bf16 training run doesn't magically become an fp16 vLLM snapshot.

**Watch CPU memory when offloading.** You can "fit" on the GPU, then run the node out of memory, because Adam's states now live on the host. ZeRO moves memory pressure around. It doesn't delete bytes.

## What to take away

- Shard the optimizer state first (stage 1 or 2), when Adam's buffers are why you're running out of memory.
- Only move to sharding parameters (stage 3) when you must, and only on a fast interconnect.
- Weigh communication against memory, and plot tokens per second for each stage.
- Use the engine's checkpoint format. Shards aren't full copies.
- Skip ZeRO when plain DDP fits, and the interconnect is the scarce resource.
