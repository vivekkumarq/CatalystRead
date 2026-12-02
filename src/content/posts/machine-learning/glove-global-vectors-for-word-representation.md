---
title: "GloVe: Word Vectors From a Global Co-Occurrence Matrix, Not Only From Local Windows"
slug: "glove-global-vectors-for-word-representation"
description: "Pennington, Socher, and Manning factorize a log co-occurrence matrix with a weighted least-squares objective. When count-based vectors still beat a hastily trained Word2Vec, and when contextual models replaced both."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - NLP
  - Embeddings
  - Research
sources:
  - title: "GloVe: Global Vectors for Word Representation"
    author: "Jeffrey Pennington, Richard Socher, Christopher D. Manning"
    publisher: "EMNLP 2014"
    url: "https://aclanthology.org/D14-1162/"
---

**Word2Vec** learns word vectors from small local windows of text, one window at a time, using SGD.

**GloVe**, from Pennington, Socher and Manning, takes a different route:

1. First, count how often every pair of words appears near each other across the whole corpus (the **co-occurrence** counts).
2. Then train vectors so that the dot product of two words' vectors approximates the **logarithm** of how often they co-occur.
3. Use a **weighting function** that reduces the influence of very rare and very frequent pairs.

The authors argued this uses the corpus's global statistics more efficiently, and showed strong results on word analogy and similarity tasks.

Static word vectors like these are no longer the default way to capture what a sentence means. But they're still:

- a baseline for classic NLP,
- a teaching tool for "vector arithmetic",
- sometimes the right lightweight feature for a linear model.

If your "embeddings" are 300-dimensional GloVe vectors glued onto a huge transformer, you're mixing eras.

## The weighting function *is* the method

Without it, raw log co-occurrence would let words like "the" and "and" dominate everything. GloVe's weighting function `f(X_ij)` caps the influence of large counts. Skip it, and you learn a space that's mostly about grammar.

The window size, and whether you separate left context from right context, also change the shape of the space.

Analogy tasks are one particular probe, not a universal quality measure. With frozen GloVe vectors, downstream tasks like part-of-speech tagging or named-entity recognition can disagree with analogy scores.

**Out-of-vocabulary words** are the real operational pain. GloVe has a fixed vocabulary. Subword models (fastText, and later BPE) exist because of this.

If your domain is biomedical, GloVe trained on Wikipedia will miss the terms that matter. Retrain the counts on your own domain's text. Don't expect 2014 Wikipedia vectors to know your product SKUs.

## Contextual versus static vectors

- **BERT-style models** give a different vector for each *occurrence* of a word, depending on its sentence.
- **GloVe** gives one vector per *word*, whatever the context.

So different meanings of a word get squashed together. That's fine for bag-of-words classifiers, but bad for "bank" the river versus "bank" the company.

Don't build a modern semantic search system on cosine similarity over GloVe without admitting you're working in 2014.

## An example: retraining on your own domain

You build a co-occurrence table over 20,000 terms from your support tickets and train GloVe on it. Now the nearest neighbours of `refund` look like *your* product, not like Wikipedia.

- A linear SVM on averaged GloVe vectors slightly beats TF-IDF.
- A fine-tuned sentence encoder beats both.

You keep GloVe as a cheap baseline in CI, so the encoder can never quietly regress below a simple count-based floor. That's a healthy way to use it.

## Common mistakes

- **Normalizing vectors inconsistently** between training and querying.
- **Using analogy puzzles as a gate** for shipping a classifier.
- **Adding GloVe to a model that already learns its own embedding table**, and counting the same information twice.
- **A huge vocabulary with a tiny vector size**, which underfits rare words.

## Vector arithmetic is a demo

`king - man + woman` is a teaching visual, not a guarantee about fairness or meaning. Gender and stereotype directions live in the same space.

If you use GloVe in a ranking product, test for those directions. Count-based methods make the corpus's statistics obvious: they'll reflect whatever was crawled. That openness is useful compared with a mysterious 768-dimensional sentence encoder, but it isn't neutrality.

Combine GloVe with a stopword policy and a domain-specific stoplist, so similarity isn't dominated by words like "the".

## What to take away

- When you want cheap, static word features, fit vectors to global log co-occurrence counts, with a cap on very frequent pairs.
- Retrain on your own domain's counts. Off-the-shelf Wikipedia GloVe is only a generic starting point.
- Keep a static-embedding baseline underneath your neural encoders.
- Plan for out-of-vocabulary words. A fixed vocabulary is a real product limit.
- Use contextual encoders when meaning depends on the sentence.
