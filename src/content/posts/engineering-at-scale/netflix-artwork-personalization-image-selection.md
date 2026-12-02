---
title: "The Same Movie, a Different Poster: Inside Netflix's Artwork Personalization"
slug: "netflix-artwork-personalization-image-selection"
description: "How Netflix decides which of several images to show for the same title, and why artwork selection became its own machine-learning problem."
publishedAt: "2026-01-15"
updatedAt: "2026-09-16"
category: "Netflix"
tags:
  - Engineering at Scale
  - Netflix
  - Personalization
  - Machine Learning
sources:
  - title: "Netflix Technology Blog"
    publisher: "Netflix"
    url: "https://netflixtechblog.com"
  - title: "The Netflix Recommender System: Algorithms, Business Value, and Innovation"
    author: "Carlos A. Gomez-Uribe and Neil Hunt"
    publisher: "ACM Transactions on Management Information Systems, 2015"
---

Two members open Netflix. Both get the **same title** recommended in their "Trending Now" row. And they see **two completely different images** for it:

- one showing the show's **romantic leads**,
- the other showing an **explosive action scene** from later in the season.

That's not a bug, or a random assignment.

It's Netflix's **artwork personalization** system deciding, **per member**, which of several candidate images for the same title is **most likely to earn a click**, based on what that member has actually watched and engaged with before.

## Artwork is its own recommendation problem

It's tempting to treat artwork as a **presentation detail**, downstream of the "real" decision:

1. First, decide **what** to recommend.
2. Then, just pick a poster.

**Netflix's data said otherwise.**

The same title, recommended to the same audience, gets **meaningfully different engagement** depending on which image represents it.

Different images **signal different things** about a show, and resonate with viewers who came to Netflix for different reasons:

- A viewer whose history is full of **raunchy comedies** might click on an image emphasizing the show's **comedic ensemble**.
- A viewer who mostly watches **tense dramas** might be drawn in by an image of the same show's **most dramatic character**.

So Netflix treats artwork selection as **its own personalization problem**, with its own models, separate from the models that decide what to recommend.

## Contextual bandits, not one "best" image

The goal is to pick the most engaging image **for a specific member**, in a **specific context**.

So Netflix's artwork system leans on **contextual bandits**: techniques designed for exactly this kind of **repeated** decision.

- You choose among **several options** (the candidate images),
- based on **context** (the member's viewing history and preferences),
- and **update your strategy** based on the **outcome** (did they click?).

A bandit balances:

- **exploiting** images already known to perform well,
- **exploring** less-tested images that might perform **even better** for some group of members,

instead of locking in one "winning" image forever, based on early data.

**How it differs from an A/B test.**

- **An A/B test** runs one experiment, to find **a single best image for everyone**.
- **The bandit system** continuously decides, **per member**, which image to show, and keeps refining those decisions from the engagement data, instead of converging on one static answer.

## Producing the candidates in the first place

None of this works without **several genuinely good candidate images** to choose between.

That pushed artwork personalization **upstream**, into content production and creative operations.

Netflix's creative teams produce **multiple treatments** of key art for a title, **specifically** so the personalization system has real options. Not a single image plus a handful of low-effort crops.

That's a reminder: **a personalization system is only as good as the diversity of genuinely distinct options** it has to choose from.

No amount of modelling sophistication compensates for every candidate looking essentially the same.

## How personalized artwork goes wrong

Choosing a thumbnail per member **looks** like a small ML trick. It **behaves** like a content-distribution and fairness problem.

Different artworks have:

- different **file sizes**,
- different **crop safety**,
- different **licensing**.

**Confused users.** A model that picks a face-heavy still for one group, and logo-only key art for another, can create a **support nightmare**: "why does this title look different on my partner's account?"

**A practical version:**

- a **handful** of artwork variants,
- **constrained** tests,
- a **guaranteed default asset** that always exists, at every encoding size.

**Missing variants.** A variant is **missing at the CDN** after the ranker selected it. The client shows a **broken image**, on the most expensive surface in the product.

Treat **asset completeness** as a **launch blocker** for the model, not a CDN ticket.

**Clickbait feedback loops.** Click-through on sensational art trains the system towards **clickbait covers**, which hurt the **completion rate**.

Optimize for a metric **downstream of the click**. Or at least constrain the candidate set with **editorial rules**.

**Localization.** **Text inside an image doesn't translate.** A personalization system that ignores language will ship English lettering into other countries' catalogues.

**Bad cache keys.** **Cache keys must include the artwork ID**, not just the title ID. Otherwise you'll serve the wrong still after a swap.

**No kill switch.** Keep a **kill switch** that pins everyone to the **default art** when the selector misbehaves.

## What to take away

- Don't assume presentation details downstream of a "real" decision are unimportant. Measure whether they actually affect the outcome you care about.
- Use bandit-style approaches, not one-shot A/B tests, when a decision is made repeatedly and should be personalized, instead of resolved to one global answer.
- Balance exploration and exploitation explicitly. Committing too early to an early winner can cost you a better option you never gave a fair chance.
- A personalization system's ceiling is often set by the diversity of its inputs (the candidate content), not just by model sophistication.
