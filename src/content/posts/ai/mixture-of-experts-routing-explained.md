---
title: "Mixture of Experts: Sparse Routing When Dense MLPs Become the Bill"
slug: "mixture-of-experts-routing-explained"
description: "How top-k expert routing works, why load balancing losses exist, and the serving problems (expert parallelism, tail latency) the Switch Transformer paper made unavoidable."
publishedAt: "2026-08-09"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Transformers
  - Systems
  - Research
sources:
  - title: "Outrageously Large Neural Networks: The Sparsely-Gated Mixture-of-Experts Layer"
    author: "Noam Shazeer et al."
    publisher: "ICLR 2017"
    url: "https://arxiv.org/abs/1701.06538"
  - title: "Switch Transformers: Scaling to Trillion Parameter Models with Simple and Efficient Sparsity"
    author: "William Fedus, Barret Zoph, Noam Shazeer"
    publisher: "JMLR 2022"
    url: "https://arxiv.org/abs/2101.03961"
---

A dense transformer spends compute on every token, in every feed-forward block.

**Mixture-of-Experts (MoE)** replaces that block with many **experts** (separate feed-forward networks), plus a **router** that sends each token to just one or a few of them.

- **Total parameters** can be enormous.
- **Compute per token** stays close to a small dense model, as long as routing is sparse.

Shazeer's 2017 sparsely-gated MoE, and the later **Switch Transformer** (one expert per token), are the papers that turned this into a systems problem as much as a modelling one.

## Routing is a tiny classifier with huge side effects

The router is usually a softmax over the experts, computed from a linear projection of each token's hidden state.

- **Top-1** (Switch) or **top-2** (many production MoEs) experts run for each token.
- The rest sit idle for that token.

If the router sends everything to expert 0, you have a dense model with extra unused weights, and a traffic jam on one shard.

**Load-balancing** auxiliary losses (and later ideas like **expert-choice routing**) exist because, left alone, softmax routers collapse.

**Capacity factors** are the serving equivalent: how many tokens an expert will accept in one step. Tokens beyond that **overflow**: they skip the expert, or take a residual path. That's a cliff in quality you'll never see in a toy notebook with eight experts on one GPU.

## Serving means expert parallelism

Experts live on different devices. Each token's hidden state must be **dispatched** (an all-to-all exchange) to the right GPU, computed there, then sent back. In naive implementations, that communication dominates.

Batching tokens that share experts, and handling uneven expert popularity, is why MoE inference engineering is its own team.

**Tail latency is ugly.** Each step waits for the slowest expert shard. "99% of tokens are cheap" on average can hide a slowest-request latency that looks just like the dense model you thought you'd avoided.

## When MoE is the wrong pitch

- If you can't afford a fast communication fabric.
- If your batch sizes are tiny, like interactive decoding at batch 1. A smaller dense model distilled from the MoE may win.
- If you need bit-identical reproducibility across two serving stacks. Routing plus capacity overflow adds a lot of randomness.

Read the Switch Transformer paper for its systems tables, not just the parameter count in the abstract.

The product question is: are we buying more parameters per FLOP, and can we afford the all-to-all? If the answer to the second part is no, the first number is a slide, not a fleet.

## An example: one routing step

- A batch of 8,192 tokens, 64 experts, top-1 Switch routing, and a capacity factor of 1.25.
- With uniform routing, each expert sees about `8192/64 = 128` tokens. Capacity allows `128 × 1.25 = 160`.
- If expert 7 attracts 400 tokens, 240 of them overflow.

Those tokens skip the expert MLP, or take a residual path. Quality drops on exactly the tokens the router was *most* confident about.

A training log that only reports the mean routing probability will look healthy, while the overflow rate on a few experts is 30%.

**Plot a histogram of tokens per expert** every N steps. The auxiliary load-balancing loss should flatten it. If it doesn't, the coefficient is too small, or the router's inputs have collapsed (the hidden states are too similar).

**Expert-choice routing** (where experts pick tokens) flips the queueing problem around. It isn't a free lunch: unpopular tokens may never get picked.

## Common mistakes

- **Router collapse** onto a handful of experts: unused parameters, overloaded shards, and worse quality than a dense model of the same active size.
- **All-to-all congestion** when decoding with tiny batches. The dispatch overhead outweighs the MLP savings.
- **Non-determinism.** Capacity overflow and dropped tokens mean two engines can produce different forward passes for the same input.
- **Checkpoint mismatches.** Saving expert shards separately, then restoring with a different number of devices, silently shuffles the experts.

## Operational gotchas

- Expert parallelism wants a fast interconnect. Clusters on Ethernet alone often lose the MoE bet.
- Watch the slowest step time, not the mean FLOPs.
- For serving, pack requests so tokens that share experts get batched together. A naive first-in-first-out queue of batch-1 chats looks like a dense model with extra latency.
- If the product is chat at batch 1 and you can't afford packing, distill to a dense model.

## A real way this goes wrong

A team picks an MoE checkpoint because a blog said it was "70B quality at 12B active".

In production, a code-heavy customer always hits the same experts. Those experts stay hot while others sit idle, and the batching behaves like a dense model with worse tail latency. The load-balancing losses were trained on a web crawl, not on this mix of traffic.

A second failure: they shard experts across nodes without pinning them, and a single slow expert stalls every token.

Routing is a scheduling problem. Measure expert utilization for each class of traffic, limit expert parallelism where the network is the bottleneck, and keep a dense fallback in case the router collapses on a new domain.

## When MoE is the wrong tool

- If you can't batch enough tokens to spread the cost of routing.
- If you need uniform latency on tiny prompts.
- If you think it's "free capacity". You still pay memory for every expert that's loaded.
- For a narrow task, distill a dense model instead of serving a sparse giant.
- Don't choose MoE to fix a prompt that's twice as long as it needs to be.
- If you call a hosted API, routing internals aren't your lever. Price, context and evaluations are.

## Checklist

- The overflow (dropped-token) rate is tracked as a first-class metric, next to the loss.
- Load-balancing loss (or expert-choice routing) is on, and expert histograms get inspected.
- The serving plan covers all-to-all communication, packing, and the slowest expert shard.
- Reproducibility requirements are written down before anyone promises bit-identical evaluations.
