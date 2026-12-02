---
title: "Bahdanau Attention: Let the Decoder Look Back at Every Encoder State"
slug: "bahdanau-neural-machine-translation-attention"
description: "Bahdanau, Cho, and Bengio replaced the single seq2seq vector with a learned weighted sum of encoder states. Alignments you can plot, and the additive scoring function later papers simplified."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - NLP
  - Attention
  - Research
sources:
  - title: "Neural Machine Translation by Jointly Learning to Align and Translate"
    author: "Dzmitry Bahdanau, Kyunghyun Cho, Yoshua Bengio"
    publisher: "ICLR 2015"
    url: "https://arxiv.org/abs/1409.0473"
---

Early sequence-to-sequence (seq2seq) models had an **encoder** that packed the whole source sentence into a single vector, and a **decoder** that generated the translation from it.

Bahdanau, Cho and Bengio changed that. Their model keeps **all** of the encoder's hidden states. Then, at each step of the decoder:

1. It scores how well the decoder's current state matches each encoder state.
2. It turns the scores into weights with softmax.
3. It takes a weighted sum of the encoder states (the **context vector**), and feeds that in as extra input to the decoder.

Those weights act as a **soft alignment** between output and input words. You can plot them, and sometimes see clear word-to-word matches.

Translation quality jumped on longer sentences. That result is the practical reason attention became essential.

This version is called **additive attention**: the score comes from a small neural network applied to `[decoder state; encoder state]`. Luong later popularized dot-product scoring, and Vaswani and colleagues made *scaled* dot-products the default in the transformer.

So in 2026, "attention" usually means the transformer kind. But if you're asking why attention exists in machine translation at all, this is the paper.

## Alignment plots help, but don't prove anything

A tidy alignment plot can still lie: the model may still mistranslate. But it's far more readable than a 1,024-dimensional blur. In production, alignment plots work as a debugging tool:

- If attention is **smeared evenly** across everything, the decoder isn't really looking.
- If it's **sharply focused on the wrong word**, you have a bug, or a reordering the model can't represent.

The paper used a **bidirectional** encoder, which reads the sentence in both directions. That matters, so the representation at each position also knows about the words to its right.

Training with teacher forcing (feeding in the correct previous word) plus attention can quietly cheat on tasks that mostly copy the input. Measure the actual generated output, not just the token-level loss.

## How much it costs

Each decoder step costs time proportional to the length of the source. For sentence-level translation, that's fine. For very long inputs, you'll want chunking, local attention (a later idea), or transformers with sparse patterns.

Bahdanau attention isn't an algorithm for 100,000-token inputs. It's the right complexity for translating sentences.

## An example: a copy task

- Source: `A B C D`. Target: `C D A B`, with a tiny vocabulary.
- **Without attention**, a small seq2seq model fails as the sequences get longer.
- **With Bahdanau attention**, the alignments jump around in the right order.

This also splits failures neatly:

- If the alignments are right but the output words are wrong, the problem is the decoder's final softmax.
- If the alignments are wrong, the problem is the scoring network or the bidirectional encoder.

## Common mistakes

- **Not masking padding** in the encoder, so attention weight lands on padding tokens.
- **Using the decoder state from the wrong time step** (an off-by-one error).
- **Additive attention in float16** without care, so the scores saturate.
- **Calling transformer attention a "Bahdanau layer"** in a design doc, which confuses the team about masks and heads.

## From additive scores to production translation

Most teams won't ship additive-attention LSTMs today. But they'll still build "the decoder looks back at the encoder", and the same failures carry over: padding masks, length mismatches, and alignments that look confident while the word is wrong.

If you're building a custom pointer-generator model (one that can copy words directly from the input), start from this additive or dot-product block, and add the copy mechanism afterwards.

Don't start with a 12-layer transformer if the product fills in a 40-token form. A Bahdanau-sized seq2seq model may already be enough, and it's easier to debug with alignment plots.

## What to take away

- When a single vector is a bottleneck, condition each decoder step on a weighted sum of the encoder states.
- Plot alignments as a debugging tool.
- Mask padding, and use a bidirectional encoder when you have the whole input up front.
- Additive and dot-product attention are different scoring functions with the same softmax-then-sum shape.
- Move to transformers when you want parallel training and multi-head mixing. Keep this paper as the origin of "look back at the input".
