---
title: "From Heuristics to Learned Ranking: Airbnb Search's Evolution"
slug: "airbnb-search-ranking-heuristics-to-learned-models"
description: "How Airbnb's search ranking moved from hand-tuned heuristics to gradient-boosted trees and eventually neural networks, and what each transition actually bought."
publishedAt: "2026-06-27"
updatedAt: "2026-09-16"
category: "Airbnb"
tags:
  - Engineering at Scale
  - Airbnb
  - Machine Learning
  - Search
---

Airbnb search isn't quite like ordinary web search.

Ranking has to balance a guest's stated preferences (dates, location, price range) against how likely the **host** is to accept the booking. Success is an outcome for both sides of a marketplace, not just relevance to a query.

Airbnb's engineering blog has documented, in unusual detail for the industry, how its search ranking evolved through several distinct generations. The reasoning behind each move is a useful case study in **when extra model complexity is actually worth it**.

## Starting with hand-tuned rules

Airbnb's earliest ranking used hand-written heuristics:

- boost listings with better reviews,
- penalize listings far from the searched location,
- weigh price against typical booking patterns in that market.

This was easy to understand and reason about. Just as important, it was easy to launch: no training data or model infrastructure needed.

But heuristic ranking has a ceiling. Every new signal has to be weighed by hand against every existing one, by an engineer's judgment. That becomes unmanageable as signals multiply, and their interactions get more complex than any hand-tuned formula can capture.

## The move to gradient-boosted trees

Airbnb's widely cited next step was a machine-learned model: **gradient-boosted decision trees (GBDT)**, trained on real booking outcomes instead of hand-set weights.

This let the model learn **non-linear interactions** between signals, which a hand-tuned weighted sum can't represent well. For example:

- price sensitivity might vary with trip length,
- review count might matter differently at different price points.

Airbnb's write-up was also frank about the operational lessons:

- **Feature engineering mattered enormously.**
- **The training objective had to reflect business goals**: bookings, not just clicks.
- Getting from a promising offline metric to a real online improvement took a lot of iteration.

## Neural networks, and knowing when the jump pays off

Airbnb later moved parts of its ranking to **neural networks**, and wrote about that frankly too, including the fact that its **first attempt didn't clearly beat** the existing GBDT model, despite the added complexity.

The real gains came later, from a different architecture combined with better feature representations, not from switching model families alone.

That's what makes it stand out among search-ranking case studies: it isn't a simple success story. Airbnb stressed that a more sophisticated architecture doesn't automatically give a better result, and that feature engineering and training method mattered as much as the model type.

## What broke as they scaled

**Click models ignore half of a marketplace's objective.** A listing that wins clicks but gets rejected by the host, or converts poorly because the guest never meant to book, poisons the training data if you optimize for the wrong label.

Airbnb's posts on ranking (including making booking the target, and handling **position bias**) had to confront **feedback loops**:

- The model promotes what was already shown near the top, so popular listings collect more data.
- Cold listings starve.
- New hosts look worse than they really are.

**Feature pipelines break next.** Training uses yesterday's warehouse snapshot, but serving needs the listing's price and reviews *now*. Training-serving skew on even a few features can wipe out a GBDT gain.

Neural ranking added learned representations (listing embeddings, query and session context), but also a serving path that must fetch those vectors within the search latency budget. That's another reason the first neural attempt could lose to trees fed well-debugged tabular features.

**Evaluation is its own scaling problem.** Offline NDCG on historical logs is biased by whichever ranker produced those logs. Airbnb invested in online experiments, and in techniques to make logged data usable. A "better" model that only looks good offline still has to ship through the same search box guests use to plan trips.

## The same idea for a smaller team

1. Write a scoring function you can print out: distance, price relative to the map view, number of reviews, availability.
2. Log the features you actually used at serving time.
3. Once you have enough booked sessions, train a tree model on those same features, with booking (or host acceptance) as the label.
4. Run it as a **shadow scorer** before it controls the list.

Don't start with a two-tower neural ranker until your experiment design explicitly addresses logging, bias and two-sided outcomes.

## What to take away

- Start with understandable heuristics when you don't yet have the training data or signal volume for a learned model. They ship faster, and are easier to debug when something looks wrong.
- Move to a learned model when your signals and their interactions genuinely exceed what manual tuning can capture, not just because a fancier approach exists.
- Choose a training objective that reflects the outcome you actually care about, not a proxy that's merely easier to measure. Airbnb's experience shows this matters more to real results than model architecture.
- A more complex model isn't guaranteed to beat a simpler one. Be honest about whether the added complexity is paying for itself before committing to it in production.
