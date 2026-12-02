---
title: "Seq2Seq: Encode the Source, Decode the Target, Train With Teacher Forcing"
slug: "seq2seq-sequence-to-sequence-learning"
description: "Sutskever, Vinyals, and Le mapped variable-length input to variable-length output with a stacked LSTM encoder-decoder. Reversing the source, beam search, and the bottleneck that attention soon fixed."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - NLP
  - Sequence Models
  - Research
sources:
  - title: "Sequence to Sequence Learning with Neural Networks"
    author: "Ilya Sutskever, Oriol Vinyals, Quoc V. Le"
    publisher: "NeurIPS 2014"
    url: "https://arxiv.org/abs/1409.3215"
---

Classification networks expect an input of fixed size. Translation needs something different: a sentence of length N goes in, and a sentence of length M comes out.

**Seq2seq** (sequence-to-sequence), from Sutskever, Vinyals and Le, solves this with two parts:

1. An **encoder** LSTM reads the source sentence, and its final hidden state becomes a single vector that stands for the sentence's "meaning".
2. A **decoder** LSTM then generates output tokens one at a time, until it produces an end marker.

They used deep LSTMs, a large vocabulary with some tricks, and, famously, **reversed the source sentence**. That made the start of the source sit closer, in time, to the start of the target. They generated output with **beam search** (keeping several of the best partial translations at each step).

This is the ancestor of every encoder-decoder transformer, and of T5.

The 2014 bottleneck, one vector having to hold the whole source sentence, is also why Bahdanau's attention paper arrived right after. If you train seq2seq without attention on long documents, you're choosing that bottleneck on purpose.

## Teacher forcing versus free running

- **During training**, the decoder is fed the *correct* previous token (**teacher forcing**).
- **During inference**, it's fed its *own* previous prediction.

That mismatch, called **exposure bias**, is a known weakness. Scheduled sampling, and later reinforcement learning and sequence-level objectives, try to close it.

If your model scores well on teacher-forced loss but badly on BLEU for generated output, you're in this gap.

Beam search helps somewhat and reduces variety. It's a way of decoding, not a training algorithm.

**Capacity and data were always the point.** The paper's deep stacks (four layers) needed careful initialization and lots of data (WMT). A two-layer seq2seq on 10,000 sentence pairs won't look like the paper.

## Should you reverse the source?

Reversing the source was an alignment hack, to suit how LSTMs process time. Attention models mostly don't need it. Copying source reversal into a transformer is cargo cult.

Copying the *idea*, making the architecture's built-in sense of order suit the language pair, is fair.

## An example: the bottleneck in action

You encode an 80-token paragraph into one 1,024-dimensional vector, and decode a summary. The decoder forgets the middle of the paragraph.

The fix is to add attention (the next paper in this line), or shorten the input. Concluding "LSTMs are weak" is wrong. The problem was the interface: a single state. Plot the size of the encoder's state at each time step, and watch it saturate.

## Common mistakes

- **No end-of-sequence handling**, so decoding never stops.
- **A beam so wide** that bias towards certain lengths dominates. Use length normalization.
- **Mismatched vocabularies**, like subword BPE versus whole words, when trying to reproduce BLEU scores.
- **Evaluating with teacher forcing** and reporting it as if it were generation.

## Length, unknown words and subwords

The 2014 models fought "unknown word" (UNK) tokens with very large softmax layers. Subword tokenization later removed much of that pain.

If you reproduce seq2seq on whole words, you'll hit UNKs on names. That's historical, not a reason to give up on encoder-decoders.

Length normalization in the beam, coverage penalties (a later idea) and a minimum output length are all product settings. Log the average generated length against the average target length. A model that always outputs 12 tokens when targets are 40 tokens long doesn't have "low BLEU". It has a length bug.

Share the embeddings between encoder and decoder when the vocabularies match. The 2014 models did, and it still saves parameters. Don't share them when the source and target use very different scripts, unless you have a shared tokenizer.

## What to take away

- When input and output lengths differ, split the job into an encoder state plus a decoder that generates one token at a time.
- Use beam search, with length handling, as a baseline decoder.
- Expect the single-vector bottleneck to hurt on long inputs. Add attention, or split the input into chunks.
- Train with teacher forcing, evaluate on generated output, and never mix the two in one results table.
- Reversing the source is from the LSTM era. Don't paste it into attention models.
