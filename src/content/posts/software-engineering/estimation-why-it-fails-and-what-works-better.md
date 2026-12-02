---
title: "Estimation: Why It Fails and What Works Better"
slug: "estimation-why-it-fails-and-what-works-better"
description: "Why software estimates are systematically wrong in the same direction, and the practices that produce more useful forecasts than a single number ever could."
publishedAt: "2026-07-19"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Software Engineering
  - Project Management
  - Planning
  - Engineering Culture
---

Ask an engineer how long a task will take, and you'll get a number. Compare those numbers with reality across enough tasks, and a pattern appears that has nothing to do with the engineer's skill: estimates are wrong, and they're wrong in the *same direction*, almost every time.

Understanding that this bias is built into the situation, not personal, is the first step towards estimates that are actually useful for planning.

## An estimate is a best case dressed up as one number

When someone estimates a task, they're almost always picturing the path where nothing unexpected happens:

- the API behaves the way the docs say,
- the tests don't reveal an edge case that needs its own design discussion,
- the dependency has no undocumented quirks.

That picture is a fair estimate of the **best case**. The problem is that it gets reported and recorded as *the* estimate. Real work has a long tail of ways to take longer than the best case, and almost no ways to come in much faster.

That imbalance is the core reason estimates skew optimistic in nearly every study of software estimation, whatever the team, method or experience level. Better estimators don't fix it. It's a feature of estimating any process that has many more ways to be slow than fast.

## A single number hides what matters

A single number like "three days" sounds more precise than it is, and throws away the most useful thing the estimator knows: **how confident they are**.

"Three days, but it could be a week if the migration script needs rework" is far more useful for planning than "three days", because it tells the listener where the risk lives.

A **three-point estimate** makes this explicit. The estimator has to spell out the pessimistic case instead of quietly assuming it away, and whoever is planning gets a real sense of the uncertainty:

```
Task: Migrate user search to new indexing service
Optimistic:   3 days  (reindex script works as designed)
Likely:       6 days  (some data cleanup needed)
Pessimistic: 12 days  (schema mismatch requires a migration tool)
```

## What actually makes estimates better

**Break work into smaller pieces.** This improves accuracy more reliably than any estimating skill, because uncertainty grows faster than the size of the work.

One unknown hidden in a two-week task can swing the whole estimate by a week. The same unknown in a half-day task can only do half a day's damage. Splitting the work doesn't remove the unknown, but it confines it to one small piece, instead of letting it inflate everything around it.

**Use your team's real history.** Your team's actual past throughput (velocity, cycle time, whatever you track) predicts future delivery far better than working out effort from scratch for every task.

A team that reliably finishes about eight points of work per sprint will keep finishing about eight, almost however carefully each task was sized. Errors on individual tasks tend to average out across many tasks, even when they don't cancel out on any single one.

## What estimates are really for

The habit that does the most damage is treating an estimate as a **commitment** instead of a **forecast**, and then punishing the team when reality differs from a number they gave weeks or months earlier, with incomplete information. Reality was always going to include some unknowns.

Estimates are useful for:

- deciding what order to do things in,
- prioritizing,
- rough capacity planning.

They stop being useful, and start doing harm, the moment they're treated as a promise held against the team that made an honest guess.

## A real way this goes wrong

Story points get multiplied into a date that sales has already promised to a customer. Unknowns are estimated as if they were known. The buffer gets eaten by extra scope, not by risk.

The root mistake is giving a number without a range of uncertainty. Instead:

- give ranges,
- run a short spike to explore the unknowns,
- cut scope when needed,
- re-estimate once you've learned more.

## When detailed estimates are the wrong tool

- Don't estimate a research spike in detail.
- Don't estimate to three decimal places.
- If a date really is a commitment, it needs buffers and scope cuts, not tighter Fibonacci numbers.

Use forecasts when you have historical throughput. Treat dates as decisions you make, not wishes. And if the situation only *sounds* like the textbook case, check the real constraints first: run a spike before committing to a rewrite.
