---
title: "Trunk-Based Development and Merge Queues"
slug: "trunk-based-development-and-merge-queues"
description: "How trunk-based development and merge queues reduce integration pain compared to long-lived feature branches, and what they require to work in practice."
publishedAt: "2025-10-15"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Software Engineering
  - DevOps
  - CI/CD
  - Engineering Culture
---

Long-lived feature branches feel safe in the moment, and turn out expensive overall.

Each one postpones integration to some later date. And the cost of merging doesn't shrink while it waits. It grows, because every day the branch and the main line (the **trunk**) drift further apart, and all those changes have to be reconciled eventually.

**Trunk-based development** is a bet that paying the integration cost continuously, in small daily pieces, is cheaper than paying it all at once at the end.

## What trunk-based development actually needs

The practice is simple to state: everyone commits to one shared branch often, usually at least daily, instead of working alone for days or weeks.

What makes it workable is everything that must be true so that frequent integration doesn't keep breaking trunk.

**Unfinished work must be safe to merge.** Feature flags do the job that branches used to do. A half-built feature lives behind a flag, gets merged into trunk in pieces, and stays switched off in production until it's ready.

This separates "merged" from "released". That's what makes daily integration bearable instead of terrifying.

**Fast, reliable CI is essential.** Trunk-based development only works if a broken trunk is caught and fixed within minutes, not discovered hours later by the next person who pulls.

A test suite that takes forty minutes, or one with so many flaky tests that people automatically re-run failures instead of investigating them, undermines the whole idea.

## Merge queues close the last gap

Even with fast CI, two changes can each pass their tests against trunk, and still break trunk *when combined*, if they touch related code in incompatible ways.

A **merge queue** closes this gap. It tests each change against trunk *as it will actually be* after every change ahead of it in the queue has merged, not against the trunk as it was when the change was proposed.

```yaml
# Example: GitHub merge queue configuration
merge_group:
  branches: [main]
  build_concurrency: 5

# Each PR is tested against trunk + all queued changes ahead of it,
# not against a possibly-stale base branch snapshot.
```

This matters more as the team and the number of merges grow:

- **At low volume**, two conflicting changes rarely land close together, and manual rebasing catches most problems.
- **At high volume**, a merge queue is the difference between trunk staying green and trunk breaking several times a day from combinations nobody tested together.

## What you give up, and what you don't

Teams moving away from long-lived branches often worry they'll lose the isolation that let them work on something risky without affecting anyone.

In practice, **feature flags provide that isolation at runtime** instead of in source control, which is usually the better trade. The code is integrated and tested continuously, even while the feature is switched off, instead of piling up merge debt out of sight.

The prerequisite most teams underestimate is investing in the test suite and CI *before* adopting this workflow, not after. Trunk-based development doesn't create the discipline of small, frequent, well-tested changes. It requires that discipline to exist already. Otherwise it just breaks trunk faster than a branch-heavy workflow ever could.

## A good setup

- Main is always green.
- PRs are small. The merge queue rebases each one, runs CI, then merges.
- Unfinished work hides behind feature flags.
- No GitFlow-style release branches for a SaaS product.
- A broken main stops the queue.
- Measure how long PRs wait in review, not how many weeks branches live.

## Common mistakes

- **A queue that holds up the whole company** because of one slow test. If CI takes 40 minutes, the queue becomes a day long, and people start bypassing it.
- **Long-lived feature branches** that are called "trunk-based".
- **A merge queue without required checks.**
- **Admins skipping the queue** with a direct merge.
- **Feature flags that are never cleaned up.**
- **Requiring ten approvals as well as the queue.**
- **Tests that only run nightly**, so the queue is just theatre.

The root mistake is a process that doesn't match how fast your CI is. Keep branches short, make tests faster, and keep the queue to a few minutes.

## When it's the wrong tool

- Regulated release trains that need a branch should still integrate into main often.
- Open-source projects with occasional maintainers may use GitHub Flow with longer-lived PRs.
- A solo hobby repo doesn't need a merge queue, and neither do two developers.
- Don't fight for trunk-based development while CI takes 90 minutes and is flaky. Fix CI first.
- Don't do it for a binary you can't hide behind a flag, if you have no other way of hiding unfinished work.
- If you can't test, you can't do trunk-based development.
- Never hide a broken main by skipping CI.

Use it when integration happens often and your CI is honest. Where a mistake could cost a user money or access, add checks in CI rather than trusting defaults.
