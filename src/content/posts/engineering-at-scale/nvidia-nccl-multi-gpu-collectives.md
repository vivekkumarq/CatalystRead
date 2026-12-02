---
title: "NCCL: Collective Communication When One GPU Is Not Enough"
slug: "nvidia-nccl-multi-gpu-collectives"
description: "NCCL implements all-reduce and friends across GPUs and nodes so data-parallel training can use NVLink, NVSwitch, and InfiniBand without each framework rewriting rings."
publishedAt: "2026-10-17"
updatedAt: "2026-10-17"
category: "NVIDIA"
tags:
  - Engineering at Scale
  - NVIDIA
  - CUDA
  - Distributed Systems
sources:
  - title: "NVIDIA Collective Communications Library (NCCL)"
    publisher: "NVIDIA Developer"
    url: "https://developer.nvidia.com/nccl"
  - title: "NCCL documentation"
    publisher: "NVIDIA"
    url: "https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/index.html"
---

Data-parallel training spends a surprising share of its time **not** in matrix multiplies, but in **all-reduce**.

Every GPU must **average gradients** before the optimizer step.

Naive **peer-to-peer copies**, or a **parameter server**, become the bottleneck as soon as you leave a single board.

**NVIDIA's NCCL** (the NVIDIA Collective Communications Library) provides **topology-aware collectives**:

- **all-reduce**,
- **all-gather**,
- **reduce-scatter**,
- **broadcast**,

over **NVLink, PCIe, NVSwitch, Ethernet and InfiniBand**.

**PyTorch Distributed, Horovod and DeepSpeed all sit on it.**

The library's job is to:

- pick **rings or trees** that match the machine,
- **pipeline** data in chunks,
- keep GPU compute **overlapping** with the network.

## Topology is the algorithm

On a DGX-class node, **NVLink** bandwidth dwarfs **PCIe**.

A ring that hops the **wrong way** turns a 300 GB/s fabric into a **PCIe crawl**.

NCCL **probes the topology** (and can be given hints, with `NCCL_IB_HCA`, `NCCL_P2P_LEVEL` and friends) to build rings that **stay on the fast links**.

**Multi-node jobs add a second level:**

1. **reduce within** each node,
2. then **across** nodes,
3. then **broadcast** back.

Or they use **hierarchical trees**.

Getting this wrong is the classic **"eight GPUs slower than one"** incident, after a change to cluster networking.

**Overlapping communication with compute.** **Chunking** and **CUDA streams** let NCCL split a large tensor, so communication **overlaps** the next kernel.

Frameworks that issue one **blocking** all-reduce **after the entire backward pass** can't hide the latency.

**Gradient bucketing** (PyTorch DDP's default) exists to make NCCL calls:

- **large enough** to saturate the links,
- **early enough** to overlap.

- **Too-small** tensors issue **too many** collectives.
- **Too-large** ones **wait** for the whole backward pass.

## Failures, hangs, and the watchdog

**Collectives are tightly coupled.**

**One rank** that's slow, dead, or on a **different NCCL version** **hangs all the rest**.

**Timeouts** (`NCCL_TIMEOUT`), and framework **watchdogs**, are how you get a **stack trace** instead of a silent 12-hour job.

**Impossible topologies come from:**

- **mixed GPU generations** in one communicator,
- a container that sees a **different subset of devices** on each rank (`CUDA_VISIBLE_DEVICES` mismatches).

**NCCL logging** (`NCCL_DEBUG=INFO`) is noisy, and **indispensable** when first bringing up a fabric.

**Ethernet works, with limits.**

**Ethernet-only** clusters can still run NCCL, with **lower ceilings**.

**GPUDirect RDMA**, and a properly tuned **InfiniBand** fabric, are what large training jobs assume.

Competition from **RCCL** on AMD, and various one-sided networking stacks, doesn't change the design lesson: **the collective library is part of the machine**, not an application detail.

If you write your own ring in Python, you'll **lose** to NCCL's bandwidth.

**Serving uses it too.** For **serving**, all-gathering **sharded weights** (tensor parallelism at inference time) uses the **same primitives**.

Chatting with a 70B model split across GPUs is an **NCCL** problem as much as a kernel problem.

**Pin the right network interface.** In Kubernetes, pin `NCCL_SOCKET_IFNAME`, and the **InfiniBand device list**.

**The wrong network card** (a management Ethernet, while RDMA sits unused) is a common **silent slowdown**.

**Bring-up tests** should:

- **print** NCCL's chosen path,
- **measure** a known all-reduce bus bandwidth,
- **fail the job** if the number is off by an order of magnitude from the hardware's spec.

## What to take away

- Use a topology-aware collective library. Don't hand-roll rings in framework code.
- Size and bucket reductions so they overlap compute, and saturate the fast links you actually have.
- Keep NCCL and framework versions identical across ranks. Mixed stacks hang.
- Set timeouts, and dump `NCCL_DEBUG` on the first hang. The cause is usually topology, device visibility, or a dead rank.
- Design jobs around the real hierarchy (NVLink versus network card). Benchmarks on a laptop's PCIe GPU won't predict a switch fabric.
