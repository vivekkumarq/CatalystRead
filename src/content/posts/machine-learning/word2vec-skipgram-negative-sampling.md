---
title: "word2vec: Skip-gram, Negative Sampling, and Why Embeddings Went Mainstream"
slug: "word2vec-skipgram-negative-sampling"
description: "Mikolov et al. turned distributional semantics into a scalable training trick. How skip-gram works, why negative sampling exists, and what still applies to modern embeddings."
publishedAt: "2026-08-05"
updatedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - NLP
  - Embeddings
  - Research
sources:
  - title: "Efficient Estimation of Word Representations in Vector Space"
    author: "Tomas Mikolov, Kai Chen, Greg Corrado, Jeffrey Dean"
    publisher: "ICLR Workshop 2013"
    url: "https://arxiv.org/abs/1301.3781"
  - title: "Distributed Representations of Words and Phrases and their Compositionality"
    author: "Tomas Mikolov et al."
    publisher: "NeurIPS 2013"
    url: "https://arxiv.org/abs/1310.4546"
---

Count-based co-occurrence matrices already existed before word2vec. What word2vec did was make the same linguistic bet ("words that appear in similar contexts have similar meanings") cheap enough to train on a news crawl overnight. Then it showed that simple vector arithmetic sometimes captured analogies.

That combination, not the mere existence of word vectors, is why every later embedding model inherited the core product idea: **map tokens into a space where "nearby" means "related"**.

## Skip-gram versus CBOW

word2vec has two variants:

- **CBOW** (continuous bag of words) predicts a word from its neighbours.
- **Skip-gram** predicts the neighbours from a word.

Skip-gram is slower per token, but usually better for **rare words**, because each rare word gets to be the centre word with many context predictions. For a product vocabulary with a long tail of SKUs or error codes, that difference still shows up.

**The naive bottleneck is the softmax** over the whole vocabulary. With a million-word vocabulary, every training step becomes a million-way classification.

The follow-up paper offered two ways out: hierarchical softmax, and **negative sampling**. Negative sampling turns the problem into "tell the real context word apart from k random noise words". That's just logistic regression against a tiny set of negatives.

```python
# conceptual skip-gram with negative sampling
loss = -log(sigmoid(v_context · v_center))
for v_neg in negative_samples:
    loss += -log(sigmoid(-v_neg · v_center))
```

**Subsampling frequent words** like "the" and "of" isn't a preprocessing footnote. Those words dominate context windows and teach the model very little. The 2013 papers treat frequency-based subsampling as part of the algorithm.

## What aged, and what didn't

**What aged:**

- Static word vectors can't handle words with several meanings: "bank" is one single point. Contextual models (ELMo, BERT) replaced that for most NLP.
- Subword tokenizers replaced "one vector per word" for open vocabularies.

**What aged well:**

- **Noise-contrastive training**, as a way to scale softmax-like objectives. Contrastive sentence embeddings and many retrieval trainers are its cousins.
- **The evaluation habit.** Analogies were a demo, not a complete metric, and Mikolov already reported several kinds of task. If your embedding launch only shows a t-SNE plot, you're behind 2013.
- **Data and negatives matter more than fancy architecture.** A badly sampled set of negatives still wrecks metric learning in 2026.

If you ship a **two-tower retrieval model**, you're closer to skip-gram than to a 12-layer transformer: one vector for the query-like thing, one for the document-like thing, trained with in-batch or sampled negatives. Reading the 2013 papers with that mapping in mind is more useful than treating them as NLP history.

## An example: one negative-sampling step

Say the vocabulary has 100,000 words, embeddings have 100 dimensions, the window is 5, and you use `k = 5` negatives.

For the centre word "red" and the true context word "wine", you push `v_wine · v_red` up, and push five noise words down.

**How you pick the noise matters.** Drawing noise uniformly is too easy, and frequent words never become hard negatives. The papers sample from word frequency raised to the power 3/4. Compared with raw frequency, that over-samples rarer words, and makes the logistic problem usefully harder.

If your two-tower trainer only uses in-batch negatives, popular items dominate every batch, and you recreate a biased softmax. Mix in explicit negatives, or subsample popular documents.

Subsampling "the" with a probability based on its frequency is the other half. Without it, most windows teach almost nothing.

## Common mistakes

- **Collapsing multiple meanings.** One vector for "bank" is a known limit. Don't sell it as a model that understands word senses.
- **Frequency-based negatives in retrieval.** You end up training a popularity model, then wonder why long-tail SKUs never get retrieved.
- **Using analogies as the only evaluation.** `king - man + woman` is a demo. Track a real task, like retrieval nDCG, NER F1 or duplicate-ticket matching.
- **Huge windows on noisy logs.** Context that isn't really language, like session IDs or timestamps, pulls embeddings towards junk.
- **A tiny corpus with a huge embedding size.** Frequent words get decent vectors, while rare SKUs collapse into noise.
- **Treating cosine similarity as "similar items"** without checking that opposites often sit near each other, because they share contexts. A team ends up shipping "similar items" that are actually opposites.

The root mistake is treating an unsupervised geometry as a catalogue of meaning. Use domain-appropriate tokenization, subsample frequent tokens, and evaluate with labelled pairs of similar and dissimilar items, not a t-SNE screenshot.

## When not to use static word2vec

- Contextual, token-level models own modern NLP, and handle "bank" (river) versus "bank" (finance).
- It's the wrong tool for sentence similarity.
- SKUs and code identifiers built from characters want subword tokenization, not a fixed word list.
- With only 10,000 sentences (or a 200-document corpus), a PPMI matrix plus SVD may be more honest than undertrained skip-gram.
- Never train word2vec on dumps of personal data. The vectors memorize it.

Use it for cheap co-occurrence vectors on large amounts of unlabelled text, when you'll measure the result on a real downstream task.

## Checklist

- The negative-sampling distribution is documented (3/4-power frequency, in-batch, or hard negatives).
- Frequent-word subsampling is on for language-like data.
- Evaluation uses a real product task, not just a t-SNE screenshot.
- Rare, long-tail behaviour has been checked, and the skip-gram versus CBOW choice made on purpose.
