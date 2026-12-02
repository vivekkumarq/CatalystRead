---
title: "GPT-3: When Scale Made Few-Shot Prompting a Product Surface"
slug: "gpt3-few-shot-learners-paper"
description: "Brown et al. showed that a 175B decoder, prompted with a handful of examples, could do tasks no one fine-tuned it for. What that changed for APIs, eval, and when prompting is the wrong tool."
publishedAt: "2026-10-01"
category: "AI"
tags:
  - AI
  - Language Models
  - Research
  - Prompting
sources:
  - title: "Language Models are Few-Shot Learners"
    author: "Tom B. Brown et al."
    publisher: "NeurIPS 2020"
    url: "https://arxiv.org/abs/2005.14165"
---

Before GPT-3, the default way into a new NLP task was a labelled dataset and a fine-tune.

Brown and colleagues trained a **175-billion-parameter** decoder on a filtered mix of Common Crawl. Then, for a large part of the paper, they **refused to update its weights**. Instead, they put a task description and a few input/output examples into the context window, and asked the model to continue.

On many benchmarks, the few-shot results weren't state of the art. But they were good enough to change the product question from "how do we collect 50,000 labels?" to "what fits in the prompt?"

That's the engineering claim worth keeping. Scaling up the model and the data made **in-context learning** a usable interface, not a curiosity on a 1.5B checkpoint. The API era of language models descends directly from it: you ship a string, not a training job.

## Zero-, one- and few-shot aren't three different models

The paper is careful about the protocol:

- **Zero-shot**: an instruction plus the test input.
- **One-shot**: adds a single worked example.
- **Few-shot**: adds several examples.

The same frozen weights serve all three. Performance usually rose with more examples, but the curve was noisy and depended on the task.

If you treat "few-shot" as a magic prefix in a vendor dashboard, you'll miss the real levers: *which* examples, in *which order*, with *which* separator tokens.

**Context length was already the budget.** GPT-3's window was large for 2020 and small for 2026. Every example you add is a token you can't spend on the user's document.

Teams that paste twenty messy tickets into the prompt aren't "doing few-shot". They're burning the window, and hoping the model's bias towards recent text picks the right pattern.

## What the paper measured, versus what products need

The evaluations included SuperGLUE-style tasks, translation, closed-book QA, arithmetic and generating news articles.

The generated samples turned into a product warning: **fluency isn't factuality, and likelihood isn't a citation.**

The authors already discussed **data contamination**: the risk that a web-scale training set has already seen the test set. If your 2026 evaluation set is on GitHub, assume the model family has had a chance to memorize its shape.

Few-shot classification in a production system is still a trade-off. You skip building a training pipeline, but you inherit:

- prompt brittleness,
- a cost for every token,
- outputs that aren't calibrated probabilities without extra work.

Fine-tuning, or a small specialist model, is still cheaper when the task is stable and the labels are known.

## An example: budgeting the prompt

You're building a support-intent tagger with 12 labels.

- **Zero-shot**: a list of the labels, plus one ticket.
- **Few-shot**: two examples per label is 24 examples. That may already overflow a tight window once the ticket itself is long.

So instead, you pick one hard example for each pair of labels that get confused, freeze the prompt, and log whenever the model outputs a string outside your schema.

That log becomes your dataset for a later fine-tune. The paper's contribution is the existence of that first frozen baseline, not a rule that you must stay frozen forever.

## Common mistakes

- **Never testing the order of examples.** Shuffle the few-shot block and watch accuracy move. If you didn't measure that, you don't have an evaluation, you have a lucky paste.
- **Instructions that contradict the examples.** The model will often follow the nearest examples. Write one contract and stick to it.
- **Using generation benchmarks as a safety story.** The paper proves in-context learning exists. It isn't a paper about harmlessness.
- **Thinking 175B is the lesson.** The lesson is the scaling trend plus the prompting interface. Distilled and later instruction-tuned models changed the zero-shot story again.

## What to take away

- When labels are expensive and the task is still changing, freeze a strong model and treat the prompt as your first product surface.
- Budget examples the way you budget memory. Every example competes with the user's input.
- Log schema failures from few-shot outputs. That log is the cheapest path to a specialist model later.
- Assume public evaluations are contaminated. If a number decides whether you ship, use private held-out tasks.
- Don't use few-shot prompting as a classifier when you already have 100,000 clean labels and a latency budget of tens of milliseconds.
