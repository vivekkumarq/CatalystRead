---
title: "Ranking Search Results Across DoorDash's Three-Sided Marketplace"
slug: "doordash-search-discovery-ranking-marketplace"
description: "DoorDash's search ranking has to satisfy consumer relevance, merchant fairness, and operational reality like store hours and prep time all at once."
publishedAt: "2025-12-08"
updatedAt: "2026-09-16"
category: "DoorDash"
tags:
  - Engineering at Scale
  - DoorDash
  - Search
  - Machine Learning
  - Ranking
sources:
  - title: "DoorDash Engineering Blog"
    publisher: "DoorDash"
    url: "https://careers.doordash.com/blog"
---

Search and discovery on DoorDash looks familiar on the surface: a consumer types a query, or browses the homepage, and the system returns relevant results.

But "relevant" has more layers than in a normal e-commerce search box. A good result has to:

- **match** what the consumer is looking for,
- be a store that's **actually open**,
- be **close enough** to deliver in a reasonable time,
- be able to **prepare the order** without an excessive wait.

On top of that sits a marketplace of thousands of merchants who all want fair visibility, and a business with its own incentives about which stores to surface.

So ranking becomes a genuinely **multi-objective** problem, not just relevance scoring.

## Relevance is necessary, but not enough

Matching a query's text against a store's name, cuisine tags or menu items is table stakes. Someone searching "sushi" should get sushi restaurants.

But a text-relevant result is still a **poor result** if it's:

- currently closed,
- thirty minutes outside a reasonable delivery radius,
- so busy that prep time would push delivery far past what the customer will tolerate.

DoorDash's ranking has to blend text and category relevance with **real-time operational signals**:

- store hours,
- current order volume at the merchant,
- estimated prep and delivery time.

What gets surfaced must be not only topically right, but **actually deliverable** in a timeframe the customer will accept.

## Personalization on top of relevance

DoorDash also has to rank an entire **homepage** of recommended stores and dishes, for a consumer who hasn't typed anything at all.

That leans more on **personalization**: order history, favourite cuisines, price sensitivity, time-of-day patterns.

It's the classic **candidate generation plus ranking** structure:

1. A broad, **cheap** pass narrows the whole merchant catalogue down to a plausible set of candidates, for this consumer and context.
2. A more **expensive**, learned ranking model orders that smaller set, using richer features.

```text
Full merchant catalog
        |
  candidate generation (cheap, broad filter:
  location radius, category match, open now)
        |
  learned ranking model (relevance + personalization
  + operational signals: prep time, ETA, past orders)
        |
  final ranked results shown to consumer
```

## The three-sided fairness problem

Consumers, merchants and Dashers all depend on the marketplace's health. So ranking can't just maximize short-term consumer engagement.

A **brand-new merchant** with no order history will lose a naive popularity ranking every single time. That's a **cold-start** problem:

- With no visibility, new merchants never build the order history they need to rank well.
- That's bad for the marketplace's long-term merchant supply, even if a short-term engagement metric looks fine.

So ranking systems in marketplaces like this build in deliberate mechanisms, like **exploration slots** and **new-merchant boosts**. Newer and smaller merchants get a fair chance to be discovered, instead of rankings simply compounding existing popularity.

## Closing the loop with real engagement data

A ranking model is only as good as the labels it's trained on.

DoorDash uses **real consumer behaviour** (clicks, orders, repeat visits to a merchant) as the feedback signal to continuously retrain its ranking models.

A static, hand-tuned scoring formula goes stale as tastes and the merchant catalogue change.

## What broke as they scaled

**Consumer relevance alone ranks the wrong stores.** It happily ranks closed stores, 90-minute ETAs, and merchants who can't take any more orders at 6:30 p.m.

DoorDash's search writing treats ranking as a **three-sided problem**:

- the diner's query,
- the merchant's fairness and capacity,
- logistics: Dasher availability, prep time, distance.

A model trained only on clicks will promote the restaurant that photographs well, and starve the one that actually delivers on time.

**Hard filters come first.** Hard filters (open now, delivers to this location, cuisine) must run *before* ranking. Otherwise you waste model CPU on candidates that are impossible anyway.

It's the same retrieve-then-rank split as Airbnb search, with a time-varying inventory of what's "open".

**Personalization without exploration creates filter bubbles**, which hurt new merchants. DoorDash has written about mixing exploration and business constraints into ranking itself, rather than bolting them on afterwards.

**Fairness is operational.** If ranking always sends demand to the same five chains, local restaurants leave the platform. That's a product policy encoded as features and constraints, not a nice slide.

## The same idea for a smaller team

1. Filter to what's feasible: open, in range, with capacity.
2. Sort by a simple score: distance, rating, ETA.
3. Cap how often the same chain takes the top slots.
4. Log what you showed.
5. Once you have conversion data, train a model on those same features.

Don't optimize for clicks if the business actually cares about completed deliveries.

## What to take away

- Treat operational feasibility (can this actually be fulfilled well?) as a ranking input, not a filter tacked on after relevance scoring.
- Use a cheap candidate-generation pass to narrow the field before running an expensive ranking model.
- Build deliberate mechanisms that give new or small participants visibility. Pure popularity ranking compounds existing advantage, and starves new supply.
- Retrain ranking models continuously on real engagement data, instead of relying on static, hand-tuned scoring rules.
