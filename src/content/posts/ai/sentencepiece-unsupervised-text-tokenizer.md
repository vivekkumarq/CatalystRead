---
title: "SentencePiece: Unsupervised Tokenization You Can Train on Raw Text"
slug: "sentencepiece-unsupervised-text-tokenizer"
description: "Kudo and Richardson built a language-independent trainer for subword models (BPE and unigram) that sits on raw sentences, not whitespace-tokenized words. Why tokenizer choice is a model API."
publishedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Tokenization
  - NLP
  - Research
sources:
  - title: "SentencePiece: A simple and language independent subword tokenizer and detokenizer for Neural Text Processing"
    author: "Taku Kudo, John Richardson"
    publisher: "EMNLP 2018"
    url: "https://arxiv.org/abs/1808.06226"
---

Word-level vocabularies struggle with word forms, typos, and languages that don't put spaces between words. Character-level sequences are very long. **Subword tokenizers** sit in between.

**SentencePiece**, from Kudo and Richardson, is a **software and algorithm package** that trains BPE or **unigram language-model** segmentation directly from raw sentences.

It treats the input as a plain sequence of Unicode characters, with a special symbol standing in for spaces. So you don't need a language-specific word tokenizer in front of it.

They aimed it at neural machine translation pipelines. It became the default trainer behind a huge number of translation and LLM tokenizers.

If you've ever loaded a `tokenizer.model` file next to a checkpoint, you've used SentencePiece's worldview: **the tokenizer is a serialized model**, not a regex you reimplemented in three languages.

## BPE and unigram, in one tool

- **Byte-pair encoding (BPE)** repeatedly merges the most frequent pairs.
- **The unigram LM** keeps a vocabulary with probabilities, and can *sample* different segmentations of the same text, which works as a form of regularization.

The paper's point is that both live behind one train-and-detokenize API.

But you can't switch algorithms without retraining the neural network, however much people hope you can. **The vocabulary's identity *is* the input embedding table.** Change the SentencePiece model, and you need to retrain, or at least resize and continue training, the embeddings.

**Space handling is the bug farm.** SentencePiece's `▁` symbol (U+2581) marks the start of a word, if you trained it that way. Detokenization isn't `" ".join`. If you detokenize as if it were a Python split, you'll glue or split words wrongly, then blame BLEU on the model. Always use the library's detokenizer.

## Language independence is a design choice, not a miracle

A shared 32k vocabulary across 100 languages will starve the rare scripts. SentencePiece will still *run*. But fairness across languages comes down to vocabulary size and data mix.

Train the tokenizer on the same mix you actually pretrain on. Otherwise rare languages turn into long strings of characters, and your maximum length clips them first.

## An example: a tokenizer mismatch

You train T5 with SentencePiece model A, then serve it with SentencePiece model B, which used a different byte-fallback policy.

Loss looks fine in tests, because they re-tokenize consistently. But in production, users with emoji hit `<unk>`, or their token counts explode. Latency and context budget both die.

Freeze the `.model` file in the same artifact as the weights, and version it.

## Common mistakes

- **Splitting on whitespace first, then also running SentencePiece**, so spaces get encoded twice.
- **Training the tokenizer on a different corpus** from the language model.
- **Detokenizing by hand** with string replacement.
- **A huge vocabulary that looks "expressive"**, but wrecks batching: everything is one token, except the words you actually care about, which fragment.

## Character coverage and byte fallback

A vocabulary that can't represent a user's language will either emit `<unk>`, or, with **byte fallback**, explode a single word into many tokens and blow the context budget.

Look at histograms of token length per language *before* freezing a 32k model.

Retraining SentencePiece after pretraining means a new model. If you must add tokens (a company name, a control token), add a few rows and continue training, rather than rebuilding the whole vocabulary. The trainer is cheap. The embedding table isn't.

## What to take away

- Train subword models on raw text, into a single serialized artifact, and ship it with the network.
- Choose BPE or unigram deliberately. Unigram's sampling is a regularizer, not a free upgrade.
- Always detokenize with the official inverse, including the space symbol.
- Fit the vocabulary size to your language mix. Don't starve scripts.
- Never swap tokenizer files independently of the embedding weights.
