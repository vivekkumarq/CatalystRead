---
title: "Teaching Pinterest to See What's Inside a Pin"
slug: "pinterest-visual-search-object-detection-pins"
description: "How Pinterest built visual search and object detection to let people discover products and ideas by tapping on specific items inside an image."
publishedAt: "2025-08-14"
updatedAt: "2026-09-16"
category: "Pinterest"
tags:
  - Engineering at Scale
  - Pinterest
  - Computer Vision
  - Search
---

A pin is fundamentally an **image**.

The most valuable information in that image often **isn't** in its title, its description, or the board it was saved to.

A photo of a living room might be pinned for the **whole aesthetic**. But a shopper looking at it may only care about **the lamp in the corner**, or **the rug on the floor**.

Pinterest built **visual search** to close that gap. People can **point at one object inside a pin**, rather than the pin as a whole, and find **visually similar** items, or **the same product**, elsewhere on the platform.

## From whole-image search to object-level search

Early visual search on the web generally worked on **whole images**: given an image, find other images that look **similar overall**.

That's a reasonable start, but it doesn't match how people browse a lifestyle or product photo. They notice **one item** within a busy scene, not the whole composition.

So Pinterest's visual search needed an **object detection** step **first**:

1. **Identify** the distinct objects within a pin (a chair, a piece of jewellery, a jacket).
2. Draw **bounding boxes** around them.
3. Only then run **similarity search**, on the **right unit** of interest, not the whole cluttered image.

```text
Pin image -> object detection (bounding boxes: lamp, rug, sofa, ...)
          -> crop region user tapped
          -> visual embedding of that crop
          -> nearest-neighbor search over embeddings of other pins
```

**Detection runs ahead of time.** Detection had to run efficiently across Pinterest's **enormous, constantly growing** image corpus.

Object regions had to be identified and **indexed before** a user ever tapped on them.

What sounds like a single-request computer-vision problem is also a **large-scale, continuously running indexing pipeline**.

## Embeddings and nearest-neighbour search at massive scale

Once a region of interest is identified, it's converted into an **embedding**:

- a **vector** representation, produced by a trained neural network,
- positioned so that **visually and semantically similar** objects land **near each other**.

Finding good results then becomes an **approximate nearest-neighbour (ANN)** search over an **enormous** index of embeddings: one for essentially every distinct object detected across **billions** of pins.

**Brute force doesn't scale.** Comparing a query against **every** embedding simply doesn't scale to that volume within an **interactive** latency budget.

So Pinterest moved to specialized **ANN infrastructure**.

## Connecting visual search to shopping

Visual search became especially valuable once tied to Pinterest's **shopping** features.

A visual match could surface not just other inspirational pins, but **actual purchasable products** that look similar to the detected object.

**That meant bridging two domains:**

- the **aesthetic**, often professionally styled world of **lifestyle and inspiration** photography,
- the more literal, **catalogue-style** world of **product photography** from merchants.

That's harder than comparing images **within one consistent style**. The **same physical object** can look quite different in a curated lifestyle shot and in a plain product-listing photo.

## How visual search goes wrong

Visual search (detect objects on a pin, retrieve similar pins) fails in ways **ranking metrics miss**.

**Uneven detection.** A detector that's **great on fashion** and **weak on food** silently makes **half the catalogue unsearchable**.

A mid-size version:

- **evaluate per vertical** (fashion, food, home, and so on),
- ship a **crop UI**, so people can tell the model what they meant when detection misses.

**Weekly index rebuilds.** **Embedding indexes rebuilt weekly**, while **millions** of new pins arrive. Those pins are **invisible** to visual search until the next batch, and users read that as "Pinterest can't find this".

Borrow a **near-line path** for new embeddings.

**Poisoned indexes.** **GPU batching** adds latency spikes when a **viral camera-search** moment hits. **CPU fallbacks** that return **garbage embeddings** poison the index, if you write them back.

**Never index failed inferences.**

**Harmful look-alikes.** **Safety**: similar-image retrieval can surface **copyrighted or harmful look-alikes** next to a harmless query.

You need **blocklists**, and **review of the retrieval set**, not just of uploads.

**Model upgrades without a dual index.** **Changing embedding dimensions** after a model upgrade, **without** a period of running both indexes, **zeros out recall overnight**.

**Put the embedding version in the key.**

**Starting too big.** Mid-size teams should start with a **managed vector store**, and **one** detector class, then add categories as they can staff quality.

The research demo **isn't** the operating cost. **The index, and the miss path, are.**

## What to take away

- If users care about parts of your content rather than the whole item, invest in detecting and indexing those parts specifically, not just searching whole items.
- Precompute and index embeddings ahead of query time for anything searched at scale. Generating embeddings in real time for every query rarely meets latency budgets.
- Approximate nearest-neighbour search is usually the right trade-off once your index outgrows what brute-force comparison can handle interactively.
- When bridging two different content domains (inspirational versus catalogue imagery, here), expect matching to be harder than same-domain search, and evaluate accordingly.
