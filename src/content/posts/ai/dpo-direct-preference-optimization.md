---
title: "DPO: Preference Tuning Without a Separate Reward Model and PPO Loop"
slug: "dpo-direct-preference-optimization"
description: "Rafailov et al. showed you can fit the RLHF objective by classifying preferred vs rejected completions under a closed-form policy. Why teams adopted it, and when the missing reward model still matters."
publishedAt: "2026-10-03"
category: "AI"
tags:
  - AI
  - Alignment
  - Fine-tuning
  - Research
sources:
  - title: "Direct Preference Optimization: Your Language Model is Secretly a Reward Model"
    author: "Rafael Rafailov, Archit Sharma, Eric Mitchell, Stefano Ermon, Christopher D. Manning, Chelsea Finn"
    publisher: "NeurIPS 2023"
    url: "https://arxiv.org/abs/2305.18290"
---

**RLHF**, as InstructGPT described it, is a three-part machine:

1. a supervised (SFT) policy,
2. a **reward model** trained on human preferences,
3. an on-policy **reinforcement learning** optimizer (PPO).

**Direct Preference Optimization (DPO)** asks whether you really need parts 2 and 3 as separate jobs.

The authors start from the same goal PPO pursues: maximize reward while staying close (in KL divergence) to a reference model. They work out what the optimal policy looks like in terms of the reward, flip that around, and end up with a loss you can train like **ordinary supervised learning**, on pairs of preferred and rejected answers.

The practical pitch is brutal, in a good way:

- Keep a frozen **reference model**, usually the SFT checkpoint.
- Take your preference pairs.
- Increase the likelihood of the winner *relative to* the loser, scaled by a value called **beta**, which plays the role of the KL temperature.

No sampling during training, no critic network, no PPO hyperparameters. For many labs, that's the difference between "we'll try alignment next quarter" and "we shipped a preference tune this week".

## What the maths is doing, in plain words

If the optimal policy is a softmax over rewards relative to the reference, then the reward of an answer can be written as a **log-ratio** of the policy to the reference, plus a term that cancels out when you compare two answers.

So the DPO loss is really a **binary classification** on the gap between those log-ratios:

- When the winner is already much more likely than the loser under the current policy, the gradient goes quiet.
- When the model prefers the rejected answer, it gets a strong push.

**Beta** is the setting people treat like a cousin of the learning rate:

- A **small beta** lets the policy move further from the reference.
- A **large beta** keeps it conservative.

Copy a beta from a 7B recipe into a 70B run without looking at the implicit reward margin, and you'll either underfit the preferences or wreck the SFT model's fluency.

## The hidden assumption: off-policy pairs

DPO doesn't need samples from the *current* policy, which is why it's cheap. But that means your pairs might come from an older policy, a different model, or people writing both sides.

That can work. It can also teach the model to reject styles the current policy never even produces, or to chase quirks in synthetic losers. If your rejected answers are all *obviously* bad, DPO becomes a weak "don't be that dummy" classifier, and you'll wonder why win rates stop improving.

PPO still exists because sampling from the live policy finds new failure modes that a static set of pairs never contained. DPO, plus later rounds of *fresh* pairs, is often the grown-up version of "we replaced RLHF".

## An example: a coding model

You fine-tune a coding model with SFT. You collect 10,000 pairs: a correct patch that passes its unit tests, versus a plausible patch that fails them. You run DPO with the SFT model as the reference.

Offline win rate on held-out pairs looks great. But online, the model starts refusing to write code in the rejected style, even when that style is a perfectly valid API.

You inspect the losers, and find they were all "too verbose". The model learned brevity, not correctness. Preference data without a task oracle (like the tests) optimizes whatever dimension the annotators *actually* used.

## Common mistakes

- **Reference mismatch.** Using a different tokenizer, chat template or base checkpoint from the one that produced the SFT logits. The log-ratios become junk.
- **Large beta and a large learning rate together.** The policy collapses into saying the preferred phrase for every prompt.
- **Skipping SFT.** DPO on a raw base model fights its completion habits, rather than shaping instruction-following.
- **Only evaluating on the training pairs' domain.** You need a real generation evaluation, not just the loss's pairwise accuracy.

## What to take away

- Use DPO when you have preference pairs and want a closed-form alternative to PPO. Don't use it when you have no reference policy.
- Keep beta, KL-to-reference and a generation evaluation on the same dashboard.
- Refresh the rejected samples as the policy improves. A static set of dummies saturates.
- Check what annotators *actually* preferred (length, tone, hedging) before trusting a win rate.
- Reach for on-policy RL when the failures you care about aren't in the offline set.
