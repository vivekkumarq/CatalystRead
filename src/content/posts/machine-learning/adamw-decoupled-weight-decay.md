---
title: "AdamW: Decouple Weight Decay From the Adaptive Gradient Step"
slug: "adamw-decoupled-weight-decay"
description: "Loshchilov and Hutter showed that L2 regularization is not weight decay once the optimizer is adaptive. The decoupled decay every transformer schedule actually uses."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Optimization
  - Deep Learning
  - Research
sources:
  - title: "Decoupled Weight Decay Regularization"
    author: "Ilya Loshchilov, Frank Hutter"
    publisher: "ICLR 2019"
    url: "https://arxiv.org/abs/1711.05101"
---

**Weight decay** gently pulls a model's weights towards zero at every step, so the model doesn't rely too heavily on any one weight. It's a common way to reduce overfitting.

People used to add it as an L2 penalty to the loss, `loss + λ||w||²`, expecting it to behave the way weight decay does with SGD. With Adam, it doesn't.

Adam divides each parameter's update by its own adaptive scale. So the L2 term gets scaled differently for every weight, and the *effective* decay is no longer `λ`. Some weights get barely any decay, others far more.

Loshchilov and Hutter fixed this by **decoupling** the two steps:

1. Take the normal Adam step, using only the loss gradient.
2. *Then* shrink the weights directly, by a factor like `w ← (1 - ηλ) w`, without involving Adam's adaptive scale.

They called this **AdamW**. When transformer training recipes say "weight decay 0.1", they almost always mean this.

If your code still adds L2 to the loss and passes the total to Adam, you're *not* following the ViT or GPT recipe, even if your YAML says `weight_decay`. Read the optimizer class.

## Why it changed the generalization story

Adaptive optimizers were accused of generalizing worse than SGD. Part of that gap turned out to be the broken weight decay.

AdamW narrowed the gap on image models in the paper, and became standard in language models because everyone copied the same decoupled implementation. It isn't a magic regularizer. It's the regularizer you *thought* you had all along.

**Don't decay everything.** Decay should usually skip biases and normalization scales. If layer-norm gains are decayed towards zero, the model can suffer. Most modern trainers split parameters into groups for this. And decaying embeddings without thinking may over-regularize the one matrix that needs capacity most.

## Schedules and decay are linked

In common implementations, the decay is multiplied by the learning rate. So a cosine schedule that brings the learning rate down to zero also brings decay down to zero near the end. That may be what you want.

If instead you implement decay as a fixed `λ` that doesn't depend on the learning rate, you have a different algorithm. Write down which one you use. The paper discusses how this relates to SGD's version of decay.

## An example: the config that lies

Your config says `optimizer: adam, weight_decay: 0.01`, but the framework applies that as L2 in the loss.

You switch to `AdamW` with decoupled decay of 0.01, at the same peak learning rate. Training loss goes up slightly, and validation gets better. That's the paper's result.

If both runs look *identical*, your "AdamW" class is probably a wrapper that still uses L2. Check whether the update includes a separate `- lr * wd * w` term alongside the adaptive step.

## Common mistakes

- **Decaying every parameter**, including normalization layers.
- **Copying a large `wd` value from an SGD recipe.** SGD's λ isn't the same as AdamW's λ.
- **Using `AdamW` *and* adding `loss += l2`**, which regularizes twice.
- **Comparing papers** that tied weight decay to the learning rate schedule in different ways.

## Parameter groups in real trainers

A typical transformer split:

- **decay:** weight matrices,
- **no decay:** one-dimensional parameters, like biases and norm scales,
- **embeddings:** a judgment call. Many language model recipes decay them, some don't.

Write the split down in the model card. Two runs both labelled "AdamW 0.1" aren't comparable if their groups differ.

When you import a recipe from a GitHub README, print `optimizer.param_groups` once to check. The paper's contribution was decoupling. Your team's job is not to silently decay the wrong tensors.

Also remember: if your schedule reaches a learning rate of zero, decay reaches zero too, in implementations that multiply `wd` by the learning rate. If you want a minimum level of decay, say so and implement it. Documented coupling is fine. Surprise coupling is how two labs end up unable to reproduce each other's runs.

## What to take away

- Apply weight decay as a separate step on the weights, not as L2 inside Adam's gradient.
- Leave normalization parameters, and usually biases, out of decay unless measurements say otherwise.
- Only call the optimizer AdamW in configs when the implementation really is decoupled.
- Retune λ when switching from SGD. Don't copy the number.
- Keep decay and the learning rate schedule in one diagram, so you know how much regularization happens late in training.
