---
title: "Chain-of-Thought: Make the Model Write the Intermediate Steps You Were Going to Need Anyway"
slug: "chain-of-thought-prompting"
description: "Wei et al. showed that a few worked solutions in the prompt, with explicit reasoning traces, lift large models on math and symbolic tasks. When CoT is load-bearing and when it is theater."
publishedAt: "2026-10-11"
category: "AI"
tags:
  - AI
  - Prompting
  - Language Models
  - Research
sources:
  - title: "Chain-of-Thought Prompting Elicits Reasoning in Large Language Models"
    author: "Jason Wei et al."
    publisher: "NeurIPS 2022"
    url: "https://arxiv.org/abs/2201.11903"
---

**Few-shot prompting** means showing a model a few worked examples in the prompt before your real question. When those examples only show the final answers, models hit a wall on multi-step arithmetic and symbolic puzzles.

Wei and colleagues put the **working** into the examples: not just the final number, but a step-by-step explanation in plain language. On large enough models, this **chain-of-thought (CoT)** prompting made accuracy jump on GSM8K-style maths and similar tasks, compared with examples showing answers only.

Smaller models often didn't get the same lift. The paper is a result about *scale plus prompting*. It doesn't guarantee that "let's think step by step" will rescue a 1-billion-parameter chatbot.

The engineering reading is unromantic. You were going to need those intermediate checks in your product anyway: units, subtotals, tool results. CoT is a way to get the model to write them out, in the same string you already send to a parser. It isn't a proof system.

## Why model size shows up in the plots

The authors stress that CoT becomes useful once a model is already capable enough to copy a reasoning *format*, and to do each small step correctly.

A small model will write a convincing explanation that ends in the wrong number.

- If your evaluation only reads the final number, you'll ship fluent wrongness.
- If your evaluation reads the steps, you'll see that the small model's local arithmetic is already garbage, and no prompt will save it.

**The traces in the paper were written by people**, as few-shot examples. The later "zero-shot CoT" trick ("think step by step") is a cousin, not the same experiment.

Few-shot CoT also eats context. Four long worked solutions can crowd out the actual question. Trim the examples down to the steps that really matter.

## The explanation isn't guaranteed to be faithful

A correct final answer can sit under an inconsistent explanation, and a tidy explanation can hide a guess.

Don't use CoT text as an audit log for regulators, unless you also have a **verifier** that doesn't trust the prose: a code interpreter, unit checks, or retrieval citations. The paper claims better accuracy on benchmarks, not interpretability.

**Self-consistency** (sampling several explanations and taking a vote) is a later add-on. It often helps, and multiplies the cost. Treat it as a product setting with a latency budget, not as part of the 2022 method.

## An example: invoice totals

Say you need totals for invoices with several line items and tax rules. Prompting for the total directly fails once there are five lines.

So you use CoT, with one worked invoice in the prompt, and extract the answer with a regex on "Total:".

But you *also* run deterministic code that adds up the parsed line items, and if the two disagree, you ignore the model's total.

- The explanation is for debugging, and acts as the model's own scratchpad.
- The verifier is the system of record.

That hybrid is how you borrow from the paper without also buying the hallucinations.

## Common mistakes

- **Using CoT for classification tasks that don't need it**, paying tokens for a paragraph that doesn't change the label.
- **Leaking the answer format**, so the model copies "the answer is 42" from an example with a different question.
- **Only checking the final number for an exact match**, while the explanations are nonsense.
- **Assuming CoT reduces jailbreaks.** Extra reasoning tokens can also help the model talk itself into a bad action.

## What to take away

- Put worked explanations in the prompt when the task is genuinely multi-step, and the model is large enough to copy the format.
- Parse and check the intermediate results. Don't treat the chain as an audit log.
- Budget your tokens: short explanations that match the real decision points, not essays.
- Measure small models separately. CoT doesn't substitute for model capacity.
- Skip CoT entirely when a tool or a spreadsheet can do the steps exactly.
