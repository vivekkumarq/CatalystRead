---
title: "Embeddings, Explained With Minimal Math"
slug: "embeddings-explained-math-lite"
description: "What embeddings actually are, why distance in that space means something, and how to reason about them without wading through linear algebra."
publishedAt: "2026-04-29"
updatedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Deep Learning
  - NLP
  - Embeddings
---

An **embedding** is a list of numbers that represents something (a word, an image, a product, a user) so that **similar things end up with similar lists of numbers**.

That's the whole idea. Everything else, like dot products, cosine similarity or how many dimensions you choose, is implementation detail serving that one property.

## Why not just use a one-hot vector?

The simplest way to represent a category is **one-hot encoding**: a vector of all zeros, with a single 1 marking which category it is.

That works, but it throws away every relationship between categories. "Cat" and "dog" end up exactly as different as "cat" and "spreadsheet", because every pair of one-hot vectors is the same distance apart. There's no way to say "these two are similar".

Embeddings fix this. They learn a shorter, dense vector for each item, arranged so the geometry of the space reflects real similarity:

- two words that appear in similar contexts end up close together,
- two products often bought by the same customers end up close together.

The individual dimensions usually don't mean anything you can name. You can't point at dimension 47 and say "that's formality". But the overall geometry carries meaning.

## How the numbers are learned, without the calculus

You don't design embeddings by hand. You **learn** them:

1. Train a model on a task where good embeddings help it do well.
2. Keep the learned vectors, and throw away the rest of the model.

Word2Vec's skip-gram objective is a clean example. Given a word, predict the words that appear near it in real text. A model that's good at this has *had* to place words with similar neighbours close together, because that's what makes the prediction easy.

```python
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np

# embeddings for "king", "queen", "man", "woman" — illustrative values
king = np.array([0.21, 0.88, -0.15, 0.42])
queen = np.array([0.24, 0.91, -0.10, 0.05])

similarity = cosine_similarity([king], [queen])[0][0]
```

**Cosine similarity** measures the angle between two vectors, ignoring their length. It answers "do these point in the same direction?" That tends to be a more robust measure of similarity than straight-line (Euclidean) distance, especially in the high-dimensional spaces where embeddings live.

## The famous analogy trick isn't magic, it's geometry

The classic demonstration is `king - man + woman ≈ queen`.

It works because training pushes the model to encode relationships as **consistent directions** in the space. If "man to king" and "woman to queen" both represent the same relationship (person to monarch), and the model has learned that relationship consistently, then the difference between one pair roughly equals the difference between the other.

It doesn't always work as neatly as the famous example suggests. But the underlying idea, relationships as *directions* and not just items as *points*, is real, and shows up throughout embedding-based systems.

## What the number of dimensions trades off

| Dimensionality | Trade-off |
|---|---|
| Low (e.g. 50-100) | Fast, cheap, may underfit complex relationships |
| Medium (e.g. 300-768) | Common default for text; balances capacity and cost |
| High (e.g. 1500+) | Captures finer distinctions; more storage and compute per comparison |

More dimensions aren't free. Every dimension adds storage and compute to every similarity search you run. Past a certain point, extra dimensions mostly hold noise or repeated information, not new signal.

## Where this shows up beyond language

The same idea powers:

- **recommendation systems**: user and item embeddings, where being close means "likely a good match",
- **image search**: visually similar images end up close together,
- **semantic search** over documents: finding things by meaning rather than shared keywords.

In every case, the work has two stages:

1. Train, or download, a model that produces good embeddings for your domain.
2. Build a fast **nearest-neighbour search** over the vectors, with a library like FAISS or an HNSW-based index. Comparing against every item one by one stops being practical well before a few million items.

## A real way this goes wrong

- A cosine score of 0.82 is shown to users as an "82% match", even when comparing vectors from two differently trained models.
- One batch of vectors is L2-normalized and the next isn't. After half the corpus is re-embedded, the nearest-neighbour rankings shuffle.

The root mistake is treating a geometric score as a calibrated probability, and mixing vectors from different spaces. Normalize according to a documented policy, rebuild indexes all at once, and evaluate with labelled pairs.

## When embeddings are the wrong tool

- Looking up an exact ID.
- Explaining legal relevance with a pretty 2D plot.

Use embeddings for similarity you can actually measure, with one fixed model version per index.
