---
title: "BERT: Why Bidirectional Pretraining Changed How We Fine-Tune Language Models"
slug: "bert-pretraining-what-changed-after-gpt"
description: "Masked language modeling versus left-to-right GPT, next-sentence prediction, and what still matters when you fine-tune encoder models in products."
publishedAt: "2026-07-24"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - NLP
  - Transformers
  - Research
sources:
  - title: "BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding"
    author: "Jacob Devlin, Ming-Wei Chang, Kenton Lee, Kristina Toutanova"
    publisher: "NAACL 2019"
    url: "https://arxiv.org/abs/1810.04805"
---

GPT showed that a decoder-only transformer, trained to predict the next token, learns surprisingly useful representations.

**BERT**, from Devlin and colleagues, asked a different question. If your job is classification, finding spans of text, or ranking, rather than open-ended generation, why force the model to ignore everything to the *right* of each word?

So they trained an **encoder** that sees both sides of a sentence. It works by hiding (masking) random tokens and asking the model to fill them in. That one training change, plus a second task ("are these two sentences next to each other?"), produced the 2018 to 2019 wave of "we fine-tuned BERT and beat the leaderboard" papers.

Search ranking, content moderation and ticket routing systems still run BERT's descendants (and smaller distilled copies), because the job there is *understanding*, not chatting.

## Masked language modelling isn't a party trick

A left-to-right model can only use the words *before* a token. But for a word in the middle of a query, the words *after* it are often what make its meaning clear.

BERT masks 15% of the tokens. Most become `[MASK]`, some are replaced with a random token, and some are left unchanged. Predicting them forces every layer to build a representation that works from both directions.

The `[MASK]` token doesn't appear during fine-tuning for most classification tasks. The paper itself flags this mismatch between pretraining and fine-tuning. In practice, it hurt less than people feared for sentence-level tasks. Later work, like RoBERTa dropping next-sentence prediction and SpanBERT masking whole spans, showed which pieces really mattered.

## Next-sentence prediction, and the walk-back

BERT's second objective tried to teach how sentences connect. Half the time, segment B really did follow segment A.

RoBERTa and others later found that **next-sentence prediction (NSP)** was a weak signal, compared with more data and better masking.

If you're reproducing BERT for a product, don't treat NSP as sacred. *Do* treat two things as sacred: **context from both directions**, and a **large unlabelled corpus**.

## Fine-tuning is where it becomes a product

The original recipe is deliberately simple:

1. Take the hidden state of the `[CLS]` token (or mean pooling, in later variants).
2. Add a small classification head.
3. Train for a few epochs at a low learning rate.

That's why BERT spread into enterprise NLP so quickly. You didn't need to train 110 million parameters from scratch on your 12,000 labelled tickets.

Where teams get hurt:

- **Domain mismatch.** An encoder trained on Wikipedia and BookCorpus is a weak starting point for legal contracts or stack traces. Continue pretraining on unlabelled text from your own domain before the labelled fine-tune.
- **Maximum length.** BERT's 512-token limit comes from its architecture. Truncating a 4,000-token policy document silently drops the clause you care about. Chunking and hierarchical models exist because of this, not because product managers love complexity.
- **Using BERT as a chatbot.** Encoder-only models are the wrong tool for open-ended generation. Use them to retrieve, classify and extract. Generate with a decoder.

Read the paper's GLUE numbers as history, not as a promise that anything labelled "BERT" will match them. The useful inheritance is the training idea: if your task is understanding a span in context, train the model to need both sides of that span.

## An example

- **Masked LM:** mask 15% of tokens, and predict them from both sides.
- **NSP:** later questioned, and sometimes replaced with a sentence-order task.
- **Fine-tuning:** a classification head on `[CLS]`.
- **A useful comparison:** mean-pooled frozen embeddings versus full fine-tuning, on a 2,000-label dataset.
- **Modern cousins:** RoBERTa dropped NSP and used more data. Encoder-only models are still useful for retrieval and classification, and cheaper than a decoder LLM.

A confusion matrix after fine-tuning beats "BERT is magic".

## Common mistakes

- Using BERT decoder-style for long generation.
- Fine-tuning on text leaked from the test set.
- Choosing `[CLS]` pooling when mean pooling works better for similarity (or the other way round).
- Ignoring the 512-token maximum.
- Moving to a new domain (say, Wikipedia to legal text) without continued pretraining.
- Evaluating a generative chat system with a masked language model.

## A real way this goes wrong

In 2026, a team still fine-tunes BERT-base for a support classifier, with next-sentence-prediction-era defaults and truncation at 128 tokens. Tickets that describe the real problem in sentence three get the generic label.

They then try to "make it generative" by decoding text from the `[CLS]` vector, and are surprised by garbage.

The mistakes: using a masked-language encoder as a generator, and truncating the evidence. Bidirectional pretraining still shines for classification and span tagging, *when you control the maximum length and use a tokenizer suited to your domain*. It doesn't replace a decoder for drafting replies.

Measure your truncation rate in production. If 30% of tickets get clipped, you're classifying a prefix, not a document.

## When BERT is the wrong tool

- Open-ended chat and agents: use decoder LLMs.
- Contexts of 100,000 tokens.
- If bag-of-words search is enough, try BM25 first.
- With very few labels, a linear model on TF-IDF may win.
- Don't BERT-encode images.
- For RAG, use a dedicated embedding model (often descended from BERT), not a chat checkpoint.
- Don't upgrade if a linear model on strong features already meets your service level.
- Don't pretrain from scratch on a tiny corpus just "to get a company BERT".

Use an encoder when you need cheap, bidirectional representations for labels or retrieval embeddings that you'll evaluate properly. Use a decoder when you must generate.
