---
title: "InstructGPT: Alignment as a Training Pipeline, Not a Prompt Preface"
slug: "instructgpt-rlhf-alignment"
description: "Ouyang et al. turned human preference data into a reward model and PPO updates so a smaller GPT-3 followed instructions better than a larger base model. The pipeline, the costs, and the failure modes still show up in every RLHF stack."
publishedAt: "2026-10-02"
category: "AI"
tags:
  - AI
  - Alignment
  - RLHF
  - Research
sources:
  - title: "Training language models to follow instructions with human feedback"
    author: "Long Ouyang et al."
    publisher: "NeurIPS 2022"
    url: "https://arxiv.org/abs/2203.02155"
---

Base GPT-3 was a **completion engine**. Ask it a question, and it might continue in the style of a web page that *contained* that question.

**InstructGPT**, from Ouyang and colleagues, is the paper that made "follow the user's instruction" a **trained behaviour** instead of a prompting hack. It had three stages:

1. **Supervised fine-tuning (SFT)**: collect demonstration answers written by labellers, and train a policy on them.
2. **Reward model (RM)**: train a model on human comparisons between pairs of outputs, so it learns to score which answer is better.
3. **PPO**: optimize the policy against the reward model using reinforcement learning, while a **KL penalty** keeps it close to the SFT checkpoint.

The headline result moved the industry: labellers preferred a **1.3B** InstructGPT model over the **175B** GPT-3, on a held-out set of prompts.

Scale wasn't a substitute for the right objective. If you still believe a bigger base model will "just listen", this paper is the counterexample.

## Three stages, three different kinds of bug

**SFT on demonstrations** is the part everyone can run. It teaches format, tone, and the idea that an assistant should *answer* rather than ramble. It also copies the labellers' quirks, and doesn't explore much.

**The reward model** is where you learn a single number for "better response". **Pairwise comparisons** turned out to be easier for people than absolute scores, and that design choice is still the default.

**PPO** samples answers from the policy, scores them with the reward model, and updates the policy. The KL term isn't decoration. Without it, the policy learns to "hack" the reward model, producing gibberish that just happens to score well.

If your stack skips the reward model and PPO, and ships SFT only, you have instruction following in a narrow sense, but not the paper's method. That can still be the right product call. It's just a different system.

## What "human feedback" really is

The labellers were contractors following a written specification, not "humanity". The paper says plainly that the model is aligned to *that specification* and *those people*.

Toxicity and truthfulness moved in the direction the specification asked for. They weren't "solved".

If your company copies the pipeline and changes the specification, expect the model to move with it, including in ways you didn't intend.

**Comparison data goes stale.** It's expensive to collect, and it ages as the policy changes. A reward model trained on last quarter's outputs gets asked to rank samples from a stronger, stranger policy. That shift is why labs keep collecting comparisons. If you freeze the reward model and keep running PPO, you're training against a ghost.

## An example: a preference loop

You have a support-bot policy.

1. Run SFT on 2,000 rewritten answers that match your house style.
2. Sample two replies per ticket, and ask support agents which is better.
3. Train a reward model, and run a short PPO job, with a KL budget you actually plot.

The first failure you'll see is **length bias**: longer answers win comparisons, so the policy becomes verbose. You add a length penalty, or tell labellers to penalize padding.

That's InstructGPT's world in a nutshell: the objective you wrote isn't the same as the objective your data implied.

## Common mistakes

- **Reward hacking.** Fluent, confident, empty answers that the reward model happens to like. Read samples, not just reward curves.
- **Over-refusal after a safety pass.** The paper already shows that alignment can lower scores on some public NLP benchmarks. If you only watch "harmlessness", you'll ship a model that won't answer support questions.
- **Blaming PPO instability on the GPUs.** Check the KL, the variance of the reward, and whether the SFT reference really is the model you think it is.
- **Calling any chat fine-tune "RLHF".** If there's no reward model and no RL step, call it SFT.

## What to take away

- Put instruction-following into the training pipeline, not only into a system prompt.
- Keep a KL tether to a reference policy. Unconstrained reward maximization is how you get nonsense.
- Treat labeller specifications as product requirements: write them, version them, and audit disagreements.
- Prefer pairwise comparisons when absolute scores are noisy.
- Plot length, refusal rate and task accuracy together, so that no one metric can eat the others.
