---
title: "T5: Every NLP Problem as Text-to-Text, With a Clean Encoder-Decoder"
slug: "t5-text-to-text-transfer-transformer"
description: "Raffel et al. cast translation, classification, and summarization as string-to-string tasks on a masked span-filling pretrained encoder-decoder. The framework still hiding behind a lot of seq2seq fine-tunes."
publishedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - NLP
  - Transformers
  - Research
sources:
  - title: "Exploring the Limits of Transfer Learning with a Unified Text-to-Text Transformer"
    author: "Colin Raffel et al."
    publisher: "Journal of Machine Learning Research, 2020"
    url: "https://arxiv.org/abs/1910.10683"
---

BERT classifies. GPT generates left to right. **T5**'s bet is that *both* kinds of task should look like sequence-to-sequence: put the task name in front of the input, and generate the answer as text.

Raffel and colleagues:

1. Pretrained an **encoder-decoder** model by hiding spans of text from the C4 dataset, and training it to generate the missing spans.
2. Fine-tuned that same model on GLUE, translation, summarization and question answering, changing only the input and output strings.

The paper is a giant **controlled study** of architectures, objectives, datasets and scaling, not a single "T5 layer".

What engineers inherited is the **interface**. You don't have to add a classification head for each task. You just generate `"entailment"`.

That's convenient, and easy to get wrong. If the model emits `"entailment "` with a trailing space, your exact-match evaluation fails. **Normalizing outputs** is part of the method in production.

## The ablation catalogue is the real gift

They compared causal language modelling, prefix language modelling, span corruption, model sizes and more.

Even if you only ever ship T5-base with the default span corruption, you benefit from someone having already run that expensive grid.

When you invent a new objective in 2026, borrow their discipline: change one thing at a time, keep compute the same where possible, and use C4 as a known data mix.

**Encoder-decoder versus decoder-only is a real fork in serving.** T5 has to run the encoder over the whole input, then decode.

- For short classification, that's fine.
- For long-context chat, decoder-only models won the ecosystem.

T5-family models (including Flan-T5) stayed strong as teachers, and at explicit input-to-output transformations ("translate this", "extract that"). Pick the interface first, then the topology.

## C4: "Colossal Clean"

The dataset work inside the paper matters. Cleaning Common Crawl into C4 is a technical and political act: you decide what counts as "bad" text.

Replications that skip the cleaning, or that over-clean minority dialects, won't match. Document your filters.

## An example: classification as text

- **Input:** `cola sentence: They her.`
- **Target:** `not_acceptable`

You constrain decoding to a two-word allowlist. Accuracy matches a BERT classification head, but running it costs more.

You keep T5 because tomorrow the same checkpoint also has to summarize. If it will never need to summarize, BERT is cheaper. A unified architecture is a tax you pay for unified operations and transfer.

## Common mistakes

- **Exact-match evaluation on un-normalized outputs.**
- **Pretraining with span corruption, then expecting GPT-style chat**, without any instruction data.
- **Task prefixes that collide** (`translate` versus `translation`), so fine-tunes don't transfer.
- **Ignoring the encoder's maximum length** on documents you stuffed in as text.

## Prefix collisions, and multilingual T5

mT5 and later text-to-text models keep the same interface, with a bigger vocabulary and more languages.

Prefix design still decides whether `summarize:` and `summarise:` are one task or two. Keep your prefixes in a registry.

For classification, constraining decoding to the label set is cheaper than hoping the model stays on vocabulary.

T5's unified interface is only an operational win if you unify evaluation too: exact match after normalization, not a different metric for every internal team.

## What to take away

- Represent mixed tasks as prefixed strings going into one seq2seq model, when you want a single training and serving path.
- Copy T5's ablation discipline, not just its default objective.
- Constrain decoding when you do classification as generation.
- Use encoder-decoder when the input is a whole document and the output is a transformation of it, not a long chat.
- Prefer an encoder-only or decoder-only specialist when you only have one of those jobs.
