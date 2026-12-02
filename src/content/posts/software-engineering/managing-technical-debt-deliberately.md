---
title: "Managing Technical Debt Deliberately"
slug: "managing-technical-debt-deliberately"
description: "Technical debt taken on deliberately with a repayment plan gets paid back; debt that accumulates silently almost never does."
publishedAt: "2025-11-25"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Software Engineering
  - Engineering Practices
  - Software Architecture
  - Team Culture
---

"Technical debt" is used for two different things, and they need opposite responses:

- debt taken on **on purpose** to hit a deadline, with a plan to pay it back, and
- debt that piled up because **nobody was watching**.

Treating both the same way, as one ever-growing backlog item nobody prioritizes, is why most technical debt never gets paid down. Teams that manage it well track the two separately from the start.

## Debt has an interest rate

The metaphor works better if you take the finance part seriously.

- **Low-interest debt:** a slightly awkward module boundary. Mildly annoying to work in, but not slowing anything down.
- **High-interest debt:** a shared utility function with no tests that three teams now depend on. Every change to it risks breaking something invisible until it ships.

High-interest debt **compounds**. It makes *future* work slower, not just this one piece of code uglier. That's the debt worth prioritizing, even when nothing is on fire.

```text
Low interest:  awkward but stable — pay down opportunistically
High interest: actively slowing every change nearby — schedule deliberately
```

## Make it visible, not just known

Debt that lives only in engineers' heads competes with features that have tickets, stakeholders and deadlines, and it loses every time, because whoever sets priorities can't see it.

The fix is mechanical. Debt gets a ticket like anything else, with a concrete statement of what it's costing right now. For example: "This migration script has no rollback. The last incident took 6 hours to recover from because of it." Not just "clean this up".

A cost can be argued about and prioritized. "This is messy" can't.

## Budget for it instead of fighting for it

Teams that keep debt under control usually share one thing: a **standing allocation**, not a fresh negotiation every sprint. Common versions:

- **A fixed share of each sprint**, often 10 to 20%, reserved for debt work and defended like an SLA.
- **The "boy scout rule":** every PR that touches a file leaves it a little better than it found it. This handles low-interest debt that doesn't deserve its own ticket.
- **A regular dedicated week or sprint**, for debt too big for the boy scout approach but not urgent enough to interrupt the roadmap.

Whichever you choose, the point is the same. Paying down debt stops being a negotiation that starts from zero every planning cycle, because that's a negotiation debt always loses against a shipping deadline with someone's name attached.

## Say no to debt you can't afford

The other half of "deliberate" is refusing debt at the moment it's taken on, not just paying it back later.

When someone proposes a shortcut, have a real conversation:

- What does skipping this cost us?
- When do we plan to pay it back?
- Who owns making sure that happens?

Debt taken on with an explicit repayment plan and an owner gets paid back far more often than debt that piles up silently. That's because it was a *decision*, and a decision can be tracked. An accident can't.

The teams that manage debt well aren't the ones with less of it. They're the ones who can tell you, for any piece of debt in the system, why it's there, what it costs, and when it's scheduled to go away.

## A practical approach

- Keep a **debt register**: the item, the trigger (why now), the cost of delay and a proposed small slice of work.
- Pay down debt when it blocks a feature, not as a three-month rewrite.
- Write characterization tests before a risky cleanup.
- Name a budget, for example 15% of a sprint, and demo the risk you reduced.
- Sometimes the best payment is deletion. Remove a dead feature flag instead of "refactoring" around it.

## Common mistakes

- Endless rewrites.
- A list of 400 items nobody reads.
- Calling every minor inconvenience "debt".
- Never actually scheduling the payment.
- Confusing product debt (building the wrong feature) with technical debt.
- Gold-plating.
- Using debt as an excuse to skip tests.
- A "debt sprint" that rewrites a module nobody asked to change, while the real debt is a missing backup.
- Never measuring the interest, like incidents or slower lead time.

The root mistake is treating debt as a feeling. List what it costs, set a time limit, and stop when the metric improves.

## When a debt programme is the wrong tool

- If the product is dying, don't pay down its debt.
- A greenfield rewrite is usually the wrong way to pay.
- A "debt sprint" with no visible reduction in risk is wasted.
- Counting TODO comments is the wrong KPI.
- If the real problem is understaffing or unclear ownership, a rewrite won't help.
- Skip "architecture astronomy": grand designs with no concrete payoff.
- Don't rewrite something you could simply delete.

Pay down the debt that's actually burning you, and leave the scars that don't. If a situation only *looks* like the textbook case, check the real constraints first, and run a small spike before committing to a big rewrite.
