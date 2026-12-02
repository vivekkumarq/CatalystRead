---
title: "Knowledge Distillation: Train the Student on the Teacher's Soft Distribution"
slug: "knowledge-distillation-hinton"
description: "Hinton, Vinyals, and Dean taught small models to match a large model's temperature-smoothed probabilities. Why logits transfer more than hard labels, and how distillation still ships in 2026 stacks."
publishedAt: "2026-10-27"
category: "AI"
tags:
  - AI
  - Distillation
  - Efficiency
  - Research
sources:
  - title: "Distilling the Knowledge in a Neural Network"
    author: "Geoffrey Hinton, Oriol Vinyals, Jeff Dean"
    publisher: "arXiv 2015"
    url: "https://arxiv.org/abs/1503.02531"
---

A large model, or an ensemble of models, is accurate but expensive. A small model trained only on hard labels (one-hot answers) misses useful information in the big model's outputs, like "this 3 looks a bit like a 5".

**Knowledge distillation**, from Hinton, Vinyals and Dean, trains the small **student** to match the large **teacher**'s output probabilities, after raising the teacher's softmax **temperature**. The loss usually mixes:

- a term matching the teacher's softened distribution (KL divergence or cross-entropy), and
- a term on the true hard labels.

Raising the temperature flattens the distribution, so the "dark knowledge" hidden in the less likely classes becomes visible to the loss.

This is still how teams ship on-device classifiers, compress ensembles, and, in the LLM era, train a 7B chat model from a 70B teacher (with a lot of extra machinery). The 2015 paper gives you the loss idea, not the whole alignment stack.

## Temperature is a focusing knob

- **At T=1**, the teacher is often overconfident, and the student mostly just sees the top answer.
- **At a high T**, the student pays attention to the rest of the classes or vocabulary too.

During training, you divide the logits by T. If you mix soft and hard labels, scale the gradient by T², as the paper discusses, or at least don't compare two papers that used different conventions.

If distillation "does nothing", temperature is the first thing to test.

**The teacher doesn't need the same architecture**, or even to be an ensemble. It just has to output a distribution over **the same labels**.

In LLM distillation, a **tokenizer mismatch** is the modern version of "not the same labels". Align the vocabularies, or distill on sequences the student can actually represent.

## What distillation can't fix

- **If the teacher is wrong**, the student learns fluent wrongness.
- **If you need calibration**, matching a very peaked teacher can make it worse.
- **If you need a new skill the teacher doesn't have**, add data first. Distillation doesn't replace it.

Distillation compresses and transfers an existing behaviour. It isn't a pretraining law.

For sequences, matching a teacher token by token (the classic approach) behaves differently from sequence-level sampling (later hybrids with reinforcement learning). Start with the 2015 loss on classification heads. Don't assume it's the only way to distill an LLM.

## An example: a mobile classifier

- **Teacher**: a 50-million-parameter CNN, 92% accurate on your app's 20 classes.
- **Student**: 3 million parameters.
- **Hard labels alone**: the student reaches 86%.
- **Distillation** at T=4, with a 0.7/0.3 mix of soft and hard labels: 90%, and 3× faster on the device.

Then you distill from a teacher trained on a *different* mapping of classes, and lose two classes. The method assumed a shared classification head.

## Common mistakes

- **A student too small** to represent the teacher's decision boundary. The loss looks busy, but accuracy doesn't move.
- **The teacher not in evaluation mode** (dropout still on), so the soft labels are noise.
- **Leaving the temperature at 1** with a teacher that's almost one-hot.
- **Only reporting agreement with the teacher on the training set**, instead of the student's test accuracy.

## Distilling sequences in 2026

Token-level KL against a teacher language model is a direct descendant of the 2015 classification loss. It transfers style and local word choices, but it can also transfer the teacher's hallucinations.

- Mix in ground-truth sequences when you have them, or distill only on prompts where a verifier passed.
- Temperature still matters. Too low, and you clone the teacher's top choice. Too high, and the student learns mush.

For classifiers, stick to the original recipe. For language models, treat Hinton and colleagues as the ancestor of the loss, and add the verifiers that the 2015 paper didn't need.

## What to take away

- When compressing a model that already works, match the teacher's temperature-softened probabilities.
- Sweep the temperature and the hard-label mix. They *are* the method.
- Keep the teacher and student on the same output space (the same classes, or the same tokenizer).
- Freeze the teacher in evaluation mode. You want its average behaviour.
- Don't use distillation as a substitute for data, on tasks the teacher can't do.
