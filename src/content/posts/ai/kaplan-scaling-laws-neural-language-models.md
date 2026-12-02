---
title: "Kaplan Scaling Laws: Loss as a Power Law in Size, Data, and Compute"
slug: "kaplan-scaling-laws-neural-language-models"
description: "Kaplan et al. 2020 fitted smooth power laws for transformer language-model loss. What the laws still help you plan, and which extrapolation the Chinchilla generation had to unwind."
publishedAt: "2026-10-18"
category: "AI"
tags:
  - AI
  - Scaling
  - Language Models
  - Research
sources:
  - title: "Scaling Laws for Neural Language Models"
    author: "Jared Kaplan, Sam McCandlish, Tom Henighan, Tom B. Brown, Benjamin Chess, Rewon Child, Scott Gray, Alec Radford, Jeffrey Wu, Dario Amodei"
    publisher: "arXiv 2020"
    url: "https://arxiv.org/abs/2001.08361"
---

Before Kaplan and colleagues, people scaled language models the way they scaled everything else: if the smaller one helped, try a bigger one.

This paper treated **test loss** as something you could plot on log-log axes against **parameters**, **dataset size** and **compute**, and get a roughly straight line.

That enabled a very real operational dream:

1. Train a series of small models.
2. Fit an exponent to the trend.
3. Predict how much lower the loss will go if you spend 10× more.

GPT-3's planning came out of that culture.

The exponents they reported, and especially the implied split between growing parameters and growing data, were later revised by Hoffmann and colleagues (Chinchilla).

That doesn't make the 2020 paper "wrong" in the sense of fake plots. It makes it a **fit** on one particular training setup, including how long they trained relative to model size.

Fits aren't physical constants. They're excellent project-management tools, as long as you re-estimate them on *your* tokenizer, data and schedule.

## What to take from the plots

- **Loss improves predictably** over a wide range. In the small-model range they studied, there's no magic cliff for next-token log loss. That's still why you can run small "IsoFLOP-style" pilots.
- **Overfitting is real** when data is small compared with parameters. Don't blindly train a huge model on a tiny corpus. That warning survived every later scaling paper.
- **They studied transformers**, not "neural networks" in general. CNNs and LSTMs can have different slopes. Citing Kaplan to size a recommender system is just decorating a slide.

## Where people over-applied it

**Smooth loss isn't smooth product metrics.** A 0.05 drop in cross-entropy can mean a new skill, or nothing at all, depending on the task.

Kaplan-style plots won't tell you when chain-of-thought reasoning appears. They also say nothing about the cost of alignment, tokenizer quirks or contaminated evaluations.

**Their allocation advice put more weight on parameters than Chinchilla did.** If your 2026 planning doc still uses 2020 allocation rules, update the doc, not just the bibliography.

Keep the 2020 contribution: **measure a scaling trend before you bet the company on a single run.**

## An example: a pilot run

Train 50M, 150M and 500M models on the same data mix, with the same ratio of tokens to parameters (use a modern ratio). Plot the evaluation cross-entropy.

If the line isn't roughly straight on log-log axes, something is wrong:

- your data pipeline is broken,
- your learning rate is off, or
- you're already repeating data and overfitting.

Fix that before launching a 30B job. That use of Kaplan is much healthier than quoting their table of exponents from memory.

## Common mistakes

- **Extrapolating from two points.** You need a series.
- **Mixing architectures on one plot**, and fitting a single slope through them.
- **Optimizing cross-entropy** when the product actually depends on retrieval quality.
- **Ignoring inference cost**, which the training-loss law doesn't account for.

## What to take away

- For pilots, plot loss against scale on log-log axes, and demand a trend before a hero run.
- Re-fit the exponents on your own stack. Don't tattoo 2020 numbers onto a 2026 cluster.
- Watch for overfitting when parameters outgrow the amount of unique data.
- Use cross-entropy scaling as a health check, not as a stand-in for every product KPI.
- Don't treat Kaplan's allocation rules as the final word on tokens versus parameters.
