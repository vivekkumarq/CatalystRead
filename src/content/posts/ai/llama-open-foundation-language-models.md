---
title: "LLaMA: Open Weights, Honest Scaling, and the Stack Everyone Fine-Tuned"
slug: "llama-open-foundation-language-models"
description: "Touvron et al. trained dense transformers from 7B to 65B on a documented public-data mix and showed smaller models could match larger proprietary ones when you spend tokens well. Why the data mix and tokenizer became the real API."
publishedAt: "2026-10-15"
category: "AI"
tags:
  - AI
  - Language Models
  - Open Source
  - Research
sources:
  - title: "LLaMA: Open and Efficient Foundation Language Models"
    author: "Hugo Touvron et al."
    publisher: "arXiv 2023"
    url: "https://arxiv.org/abs/2302.13971"
---

Through 2022, the strongest language models were only available as APIs.

**LLaMA**, from Touvron and colleagues, released a family of dense, decoder-only transformers in four sizes: 7B, 13B, 33B and 65B. They were trained on a data mix the authors actually listed: Common Crawl, C4, GitHub, Wikipedia, books, arXiv and Stack Exchange.

The claim had a Chinchilla flavour: spend enough tokens on a smaller model, rather than undertraining a giant one. Their 13B model reported performance competitive with much larger predecessors on many English benchmarks.

The industry effect wasn't one number. It was a fixed architecture plus **downloadable weights**, which thousands of labs could instruction-tune, quantize and serve.

If your 2026 stack still says "the Llama architecture", you're living in this paper's aftermath: the tokenizer, the RMSNorm-plus-SwiGLU-plus-RoPE recipe, and the idea that **documenting the data is part of the model**.

## The data mix is part of the architecture

The authors describe filtering Common Crawl, mixing in high-quality sources, and not treating "more web" as automatically better.

Reproduction attempts that ignore the mix and only copy the layer count miss the point.

When you train a company LLM, write down your mix the way Touvron and colleagues did: percentages, filters, and what you excluded. That document will explain surprises in your evaluations better than any new attention variant.

**The reported results are mostly English.** Multilingual products built on LLaMA weights inherited that bias. Later Llama versions changed this, but the 2023 paper isn't a multilingual manifesto. Measure your own languages.

## A deliberately conservative architecture

The model uses:

- pre-normalization,
- SwiGLU activations,
- rotary position embeddings (RoPE),
- no biases in some linear layers.

The authors assembled pieces already in the literature, and trained them hard. That conservatism is a feature.

A novel block you can't stabilize isn't "research taste". It's a delay. LLaMA's win was a clean, reproducible dense baseline at several sizes, giving everyone else's ablations a fair opponent.

**The context length is 2,048 tokens** in this paper. If you needed 32k, you needed later work: NTK-aware interpolation, longer training or different position schemes. Don't blame the 2023 weights for a window they never had.

## An example: choosing a size

- You can serve 7B at decent latency on one GPU, with quantization.
- 65B needs a small cluster.

The paper's plots make clear that 7B isn't 65B.

- For classification with LoRA, 7B may be enough.
- For hard reasoning without tools, you'll feel the gap.

Start with the smallest size that passes your evaluation. LLaMA's whole thesis is that tokens and data beat idle parameters.

## Common mistakes

- **Calling any 7B chat dump "LLaMA"**, without a matching tokenizer and RoPE theta.
- **Using the paper's benchmarks as permission** to skip a private evaluation.
- **Ignoring the licence and data provenance** because the file is on a hub. The paper is a technical report, not your lawyer.
- **Training a 65B model on a 7B token budget**, and wondering why Chinchilla was mentioned.

## The tokenizer is a compatibility contract

LLaMA's SentencePiece-style tokenizer, with byte fallback and its leading-space behaviour, is why so many "Llama-compatible" adapters break when someone swaps in a fast tokenizer clone that disagrees on just one extra ID.

- Hash the vocabulary file in CI.
- When you continue pretraining, don't add tokens without a plan for their embedding rows.

The 2023 report is also a reminder that "open" is a spectrum. The weights, the description of the data mix and the licence are three different things. Read all three before fine-tuning a customer-facing bot on top.

## What to take away

- Publish, or at least document internally, your data mix in as much detail as the architecture.
- Prefer a boring, stable stack of blocks, and spend compute on tokens.
- Offer several model sizes, so products can pick their latency and quality point.
- Treat the tokenizer and context length as compatibility constraints for every adapter you train.
- Don't use the 2023 LLaMA context window or language mix as your 2026 spec for multilingual, long-context work.
