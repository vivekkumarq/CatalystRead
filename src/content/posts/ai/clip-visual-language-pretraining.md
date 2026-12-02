---
title: "CLIP: Contrastive Pretraining as a Shared Embedding Space for Images and Text"
slug: "clip-visual-language-pretraining"
description: "Radford et al. trained image and text encoders to match captions at web scale. Zero-shot classifiers, retrieval, and why the prompt template is part of the model."
publishedAt: "2026-10-06"
category: "AI"
tags:
  - AI
  - Multimodal
  - Computer Vision
  - Research
sources:
  - title: "Learning Transferable Visual Models From Natural Language Supervision"
    author: "Alec Radford et al."
    publisher: "ICML 2021"
    url: "https://arxiv.org/abs/2103.00020"
---

A supervised ImageNet classifier learns a **fixed** set of labels. **CLIP**, from Radford and colleagues, learns something more flexible: how well an image and a piece of text belong together.

It trains two encoders:

- a **vision encoder** for images,
- a **text encoder** for captions.

They're trained on 400 million (image, caption) pairs from the web, so that matching pairs get high cosine similarity, and mismatched pairs don't.

At test time, you can turn class names into captions, like "a photo of a {label}", embed them once, then pick the class whose text embedding is closest to the image. That gives you a **zero-shot** classifier, whose vocabulary is a prompt rather than a trained classification head.

This pattern is everywhere in products:

- image search by typed query,
- moderation that scores "does this image match this policy phrase?",
- multimodal RAG that retrieves in a shared space.

If you only remember "CLIP is for zero-shot ImageNet", you've missed the point. The point is the interface: **a shared embedding space, trained with a contrastive loss**.

## The contrastive loss at web-scale batch sizes

The training loss looks at the similarity matrix for a whole batch. Each image should pick out its own caption, and each caption its own image, using a symmetric cross-entropy. A **temperature** value, learned or tuned, sharpens the comparisons.

**Batch size isn't a detail.** Contrastive learning needs hard negatives, and a small batch gives a weak set of negatives. CLIP's compute story is as much about "huge batches over the similarity matrix" as about ResNet versus ViT.

The paper compares vision backbones and scaling. ViT variants became the default descendant. The text encoder is a transformer over BPE tokens.

- Replace the text encoder with a bag of words, and you lose composition: "red car" versus "car".
- Replace the image encoder with a tiny CNN, and you lose the zero-shot results people quote.

## Prompts are weights you can change without training

Zero-shot accuracy moved with prompt engineering: using an ensemble of templates, more descriptive class names, and later, learned prompts. That's both a feature and a trap.

A product that hard-codes `a photo of a {x}` will quietly fail on diagrams, screenshots and medical scans. The model didn't "not work". Your text just didn't match the kind of captions it was trained on.

**CLIP is not a detector.** A high similarity to "a photo of a person" doesn't give you a bounding box.

**CLIP is not a captioner.** Its text encoder scores strings that *you* propose. It can't write an open-ended caption unless you add a generator. Teams that ask CLIP to "describe the image" are using the wrong paper.

## An example: a zero-shot classifier head

You have 40 product categories.

1. Write 40 prompt templates for each category, embed them, L2-normalize them and average them. Store the result as a 40 × d matrix.
2. At inference, embed the image once, and take the category with the highest cosine similarity.
3. Log the top 3 scores.
4. When the top two scores are close, fall back to a supervised classifier or a person.

That hybrid is more honest than claiming CLIP replaced labelling. CLIP replaced labelling for the *easy* part of the distribution, and for new categories you can name in English.

## Common mistakes

- **Spurious text correlations.** Captions that mention watermarks, stock-photo credits or "screenshot" leak into the space.
- **Social stereotypes** carried over from web alt-text. Zero-shot isn't a fairness story.
- **Treating cosine similarity as a probability.** Using CLIP embeddings as classifiers on a small in-domain set without calibration is risky.
- **Using a text-tuned space for image-to-image retrieval**, without checking that its geometry suits your metric.

## What to take away

- Train, or reuse, a joint space when your interface is "score this image against this text", not a fixed label set.
- Treat prompt templates as part of the shipped model, and version them.
- In any reimplementation, keep batch size and L2 normalization explicit.
- Pair CLIP-style retrieval with a fallback for close scores, or for domains far from web photos.
- Don't use CLIP as an object detector or an open-ended captioner.
