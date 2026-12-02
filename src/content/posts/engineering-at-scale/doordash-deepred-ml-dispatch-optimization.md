---
title: "DeepRed: How DoorDash Matches Orders, Dashers, and Time"
slug: "doordash-deepred-ml-dispatch-optimization"
description: "Inside DoorDash's dispatch system, which uses machine learning to balance delivery time, cost, and fairness when assigning orders to Dashers."
publishedAt: "2025-08-05"
updatedAt: "2026-09-16"
category: "DoorDash"
tags:
  - Engineering at Scale
  - DoorDash
  - Machine Learning
  - Optimization
---

Matching a delivery order to a driver sounds simple: find the nearest available person, and send them the job.

At DoorDash's scale, that naive approach leaves enormous efficiency on the table. Thousands of markets run at once, with wildly different densities of restaurants and Dashers, and "nearest" produces worse outcomes for everyone:

- longer waits for customers,
- less efficient routes for Dashers,
- unnecessary delays for merchants.

DoorDash built a dispatch system (referred to internally by names including **DeepRed**) that treats assignment as a **continuous optimization problem**, solved with machine learning, not a nearest-neighbour lookup.

## Assignment = prediction + optimization

The dispatch problem splits into two parts, which DoorDash's system handles separately but together.

**1. Prediction.**

- How long will this order take to prepare at this merchant?
- How long will this Dasher take to reach the merchant?
- How long will the delivery leg take, given current traffic and distance?

**2. Optimization.** Given those predictions for every plausible pairing of orders and Dashers in a market, which set of assignments minimizes overall delivery time and cost?

And it must do that while keeping the system fair and stable, rather than greedily optimizing one order at a time in a way that starves other orders of good options.

Both halves matter:

- **Great optimization on bad predictions** makes confidently wrong decisions.
- **Great predictions with greedy assignment** still makes choices that are locally good and globally wasteful. Sending the closest Dasher to every order, one at a time, can leave a cluster of later orders with no good options at all.

## Batching decisions, instead of deciding order by order

Instead of assigning each order the instant it's ready, DoorDash's dispatch considers **batches** of orders and available Dashers together, over short time windows.

That opens up assignments a purely one-at-a-time system would never find. For example, one Dasher picks up two orders from restaurants near each other and delivers both, cutting total time and cost compared with sending two separate Dashers.

```text
Naive:    order arrives -> assign nearest available Dasher -> repeat
Batched:  collect orders + Dashers in window -> jointly optimize
          assignments (including multi-order batches) -> dispatch
```

Batching means making many assignment decisions within **tight latency budgets**. Customers and Dashers both expect a near-instant response.

Exact solutions to this kind of matching problem don't scale to real-time constraints at high order volume. So DoorDash uses efficient **approximate** optimization instead.

## Feedback loops between predictions and outcomes

The predictions feeding the optimizer (prep time, travel time, delivery time) are themselves machine-learning models. DoorDash **continuously retrains** them against what actually happened on each delivery.

A model that consistently underestimates prep time at one merchant will keep producing late assignments, until retraining corrects for that merchant's real behaviour.

That makes the accuracy of these predictions as operationally important as the optimizer sitting on top of them.

## What broke as they scaled

**Greedy assignment stacks up inefficiencies.** "Assign the nearest Dasher to this new order" looks optimal, and produces compounding waste:

- one Dasher gets three bad trips while another sits idle,
- a batch that should have been one stacked delivery becomes two cars.

DoorDash's DeepRed and related dispatch posts frame assignment as prediction plus optimization:

1. Predict duration, the probability a Dasher accepts, and cost.
2. Solve a matching over a **batch** of orders and Dashers, not a single queue.

**Batching introduces delay.** Waiting 30 seconds to build a better matching, versus assigning immediately, is a product decision at the lunch peak.

**Fairness is a constraint, not an afterthought.** Fairness and Dasher experience (not always giving the same person the worst miles) are constraints *in* the optimizer, not an apology afterwards.

**Feedback loops bite.** If you train on historical assignments, you encode yesterday's greedy policy.

**The state space is huge.** Geography and time make it enormous. You can't run one global optimization every second. So you shard by region and time horizon, with heuristics for the rest.

**Predictions will be wrong sometimes.** When they are (rain, a closed road), the optimizer needs a way to reassign without bouncing Dashers back and forth.

## The same idea for a smaller team

- Nearest Dasher, with a cap on active deliveries each, plus a simple stack if the second pickup is on the way.
- Measure late deliveries, and Dasher idle time.
- Try a 10-second batching window in one city before buying an OR-tools cluster.
- Log predicted versus actual duration. That log, not the solver, is the start of DeepRed.

## What to take away

- Split hard assignment problems into a prediction stage and an optimization stage, and invest in both. Good optimization on bad predictions still gives bad outcomes.
- Batch decisions over a short time window when it unlocks better overall outcomes, instead of always deciding greedily as each item arrives.
- Use approximate, latency-bounded optimization when an exact solution can't be computed within your real-time limits.
- Continuously retrain the models feeding an optimizer against real outcomes. Stale predictions quietly degrade an otherwise well-designed system.
