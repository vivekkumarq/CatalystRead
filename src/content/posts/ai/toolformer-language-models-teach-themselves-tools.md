---
title: "Toolformer: Self-Supervised Practice at Inserting API Calls into Text"
slug: "toolformer-language-models-teach-themselves-tools"
description: "Schick et al. let a language model decide where API calls would help, executed the calls, and fine-tuned on the traces that actually lowered loss. A recipe for teaching tools without full RL."
publishedAt: "2026-10-13"
category: "AI"
tags:
  - AI
  - Tool Use
  - Language Models
  - Research
sources:
  - title: "Toolformer: Language Models Can Teach Themselves to Use Tools"
    author: "Timo Schick et al."
    publisher: "arXiv 2023"
    url: "https://arxiv.org/abs/2302.04761"
---

Prompting a model to use a calculator works, until the model forgets to call it.

**Toolformer**, from Schick and colleagues, builds a training set in which using a tool is just another kind of token. The steps:

1. Start with a frozen language model.
2. Sample candidate places in text to insert API calls (calculator, calendar, QA, translation, Wikipedia).
3. Actually run those calls.
4. Keep only the insertions that make the model better at predicting the rest of the text.
5. Fine-tune on the filtered examples.

The model learns **when** to make a call, because that behaviour was selected by a loss criterion, not by a human writing "always search".

This is closer to **building self-supervised data** than to ReAct-style prompting. You need sandboxed tools, a sampling budget, and a filter that throws away calls that merely copy into the sentence an answer the model already knew.

## The filter is the method

Inserting API results into every sentence would teach the model to stall on tools.

Instead, they keep a call **only if it lowers perplexity on the text that follows**, compared with not calling. That's a simple, ruthless idea: if the tool didn't help with the next tokens, it isn't supervision.

If you build an internal Toolformer, your metric should have the same flavour (did the call improve downstream correctness?), not "we generated 10k traces".

The paper's tools are **small and typed**. A calculator returns a number. That makes filtering tractable.

If your tool is "run arbitrary SQL on production", you don't have Toolformer. You have an incident. Constrain outputs, cache, and rate-limit.

## Sampling candidates costs compute

You pay for inference to propose calls, and more inference to score each one as keep or drop. That's fine for building a dataset once. It isn't a per-request algorithm.

The deployed model is just a language model that sometimes emits a special call syntax. The **host** executes the call, and the model continues. Host-side execution is non-negotiable, as in any tool-calling system.

**A few tools beat a kitchen sink.** Each tool needs a template for how the model should format its call, and ambiguous formats break the parser. The paper is small-scale by 2026 standards. The idea scales as a way of generating data, not as a reason to add fifty undifferentiated APIs.

## An example: the calculator

1. Sample sentences containing numbers from a corpus.
2. Insert candidate calls like `[Calculator(3/4)]`.
3. Keep the ones that help the model predict a percentage later in the text.
4. Fine-tune.

At inference time, the host intercepts the calculator span, returns `0.75`, and the model carries on.

- If you skip the host and let the model "imagine" the calculator result, you've undone the paper.
- If you keep every candidate without the loss filter, you teach the model to hesitate.

## Common mistakes

- **Tools with side effects** inside the data-generation loop.
- **Keeping examples where the tool output is pasted in, but the model never needed it**, which teaches cargo-cult calls.
- **Call syntax that clashes with natural text.** Use unlikely marker tokens, and test the parser on your corpus.
- **Measuring how often tools are used**, instead of task accuracy.

## What to take away

- Generate tool-use training data by keeping only the calls that improve a measurable next-token or task score.
- Execute tools on the host, both while building the dataset and while serving.
- Start with a few typed tools whose outputs are short and checkable.
- Treat candidate sampling as an offline compute job, not a runtime loop.
- Don't use Toolformer to paper over a missing deterministic service. If the answer always lives in a table, query the table.
