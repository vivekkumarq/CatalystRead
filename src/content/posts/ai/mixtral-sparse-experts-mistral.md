---
title: "Mixtral: Sparse Experts in a Dense-Looking Decoder You Can Actually Serve"
slug: "mixtral-sparse-experts-mistral"
description: "Jiang et al. replace some MLP blocks with a Mixture-of-Experts router (Mixtral 8×7B). Active parameters per token stay modest; capacity and serving constraints do not. How to think about MoE without the hype."
publishedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Mixture of Experts
  - Language Models
  - Research
sources:
  - title: "Mixtral of Experts"
    author: "Albert Q. Jiang et al."
    publisher: "arXiv 2024"
    url: "https://arxiv.org/abs/2401.04088"
---

A dense 47B model spends 47 billion parameters' worth of MLP compute on every token.

**Mixtral 8×7B**, from Jiang and colleagues, keeps a 7B-scale attention stack. But in each feed-forward (FFN) layer, it sends each token to just **2 of 8** expert MLPs.

So the quoted "47B parameters" is its *capacity*. The parameters actually *active* for each token are closer to a 13B dense model.

The authors showed this sparse decoder matched or beat denser models on many benchmarks, while decoding faster than a dense model of similar capacity.

If you already understand Shazeer-style mixture-of-experts (MoE), Mixtral is a clean, open, decoder-only example, with a specific routing choice (top-2), and a serving story to match.

That serving story is the catch: you must **load all eight experts**, even though each token only uses two, unless you use expert parallelism or offloading.

- **Memory** behaves like a dense model.
- **Compute** behaves like a sparse one.

That mismatch is the whole product conversation.

## Routing is load balancing plus quality

A **router** scores the experts, and the top 2 get the token, each with a weight.

If the router collapses onto two favourites, you've paid for eight MLPs and use two. Auxiliary balancing losses, capacity factors and dropped tokens are the operational guts of MoE.

The paper is fairly pragmatic about training. But your fine-tune can still unbalance the experts if your domain is narrow. **Log expert utilization.** A dead expert is just unused memory.

**Fine-tuning MoE models** is its own fork in the road:

- **Adapting only attention** is safer, but may under-adapt.
- **Adapting the router** can wreck load balance.

Experiment on a slice first.

## Serving it isn't "it's basically 13B"

- All eight experts may not fit on one GPU.
- **Expert parallelism** splits experts across GPUs, and adds all-to-all communication.
- Latency at small batch sizes can disappoint, because routing is irregular.
- Prefill and decoding behave differently.

Engines like vLLM added dedicated MoE kernels for a reason. If you run Mixtral in naive PyTorch, you won't reproduce anyone's tokens-per-second slide.

## An example: the capacity conversation

You're building a finance chatbot.

- A dense 13B model fits on one GPU, and is good enough.
- Mixtral-level quality would help with rare jargon, but 8×7B won't fit in your GPU memory.

So either you run Mixtral on two GPUs with expert parallelism, or you stay dense and use RAG for the jargon.

Mixtral is the right paper when you have the memory and interconnect for its experts, and a broad domain that actually uses them. It's the wrong paper when you have one 24 GB card.

## Common mistakes

- **Quoting 47B quality and 13B cost** in the same sentence, without the memory caveat.
- **Fine-tuning that breaks routing**, so two experts end up handling every token.
- **Comparing batch-1 decoding** against a dense 7B running on a kernel-optimized stack.
- **Assuming every MoE uses Mixtral's design** of 8 experts with top-2 routing.

## Prefill versus decoding for MoE

During **prefill**, many tokens hit the same layer together, so experts get used more densely. **Decoding** is a skinny, irregular matrix multiplication.

Kernel libraries that fuse grouped matrix multiplications matter much more than a PyTorch `index_select` over experts.

If your benchmark is training FLOPs, you'll overstate decoding speed. Measure tokens per second at the batch size and sequence length you actually serve.

Also pin the router's data type. A router in fp16 that saturates will collapse its routing, even if the experts themselves are healthy.

## What to take away

- Count active FLOPs and resident parameters separately. Both are real costs.
- Monitor expert load. Balance is a production metric.
- Plan your serving (expert parallelism, kernels) before committing to MoE quality.
- When fine-tuning, keep an eye on the router, not just LoRA on attention.
- Stay dense when memory is your scarcest resource and your domain is narrow.
