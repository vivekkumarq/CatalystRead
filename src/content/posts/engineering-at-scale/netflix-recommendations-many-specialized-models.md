---
title: "Netflix's Homepage Isn't One Recommender. It's Dozens Working Together"
slug: "netflix-recommendations-many-specialized-models"
description: "Why Netflix's personalization system is architected as many specialized algorithms for ranking, rows, and artwork rather than a single model."
publishedAt: "2026-05-05"
updatedAt: "2026-09-16"
category: "Netflix"
tags:
  - Engineering at Scale
  - Netflix
  - Recommendation Systems
  - Machine Learning
sources:
  - title: "The Netflix Recommender System: Algorithms, Business Value, and Innovation"
    author: "Carlos A. Gomez-Uribe and Neil Hunt"
    publisher: "ACM Transactions on Management Information Systems, 2015"
  - title: "Netflix Technology Blog"
    publisher: "Netflix"
    url: "https://netflixtechblog.com"
---

Open the Netflix homepage. What looks like **one personalized page** is really the output of **many independent algorithms**, each solving a **narrower** problem, combined at render time.

Netflix has been public about this architecture for years, notably in its write-up ***Netflix Recommendations: Beyond the 5 Stars***.

The underlying philosophy (**decompose personalization into specialized components**, instead of one monolithic model) has only deepened since.

## Different problems need different models

Deciding what to recommend isn't **one** problem. It's several:

- **Which rows** should appear on your homepage at all? ("Continue Watching", "Trending Now", genre rows, "Because You Watched X".)
- **What order** should those rows appear in?
- **What order** should titles appear in **within** each row?
- Separately: **what artwork and text** should represent a given title, to a given member?

Each of these is its own **prediction task**, with its own signals and its own evaluation criteria.

Netflix builds and trains **largely separate models** for each, instead of making one system responsible for all of it.

**For example:**

- **Row selection and ranking** cares about which genres and themes are currently resonating with a member, and how to balance **familiar** content against **discovery**.
- **Per-row ranking** cares about ordering titles by how likely the member is to watch them.
- **Artwork personalization** is a different problem again.

Artwork **doesn't change what's recommended**. It changes **how** the same title is presented.

It uses **contextual bandits** to pick the image most likely to earn a click, given a member's viewing history. The same movie might sell better with a shot of its **lead actor** for one viewer, and its **explosive action** for another.

## A page-construction layer glues it together

Each row, and each ranking, comes from a **different** specialized model.

So a **separate layer** assembles the final page. It decides:

- **how many rows** to show,
- how to **resolve overlaps**, so the same title doesn't appear redundantly across several rows in confusing ways,
- how to balance **exploration** (surfacing something new, to see if it lands) against **exploitation** (leaning on what's already known to work for that member).

That page-construction problem is itself treated as an **optimization target**, not a rendering afterthought.

Netflix runs experiments on **layout and mixing strategy**, the same way it experiments on the underlying ranking models.

## Why decompose, instead of one big model?

Specialized models have practical advantages a single end-to-end model would struggle to match:

- **Independent iteration.** Teams can improve one row type's algorithm without redeploying, or risking regressions in unrelated parts of the page.
- **Different signals for different tasks.** Viewing history matters enormously for **ranking**. Image click-through data is what actually improves **artwork selection**. Separate models can each specialize on the features that move **their** metric.
- **Tractable experiments.** Netflix can A/B test a change to, say, the "Trending Now" ranking **in isolation**, without confusing it with changes to unrelated rows. That's far harder to reason about if everything runs through one giant model.

This mirrors the **microservices** philosophy Netflix applied to its backend generally:

- **Decompose** a complex problem into independently ownable, independently deployable pieces.
- **Accept** the coordination overhead of a composition layer.
- **Gain** speed, and fault isolation, in return.

## How a model zoo goes wrong

Netflix's many specialized models beat a single ranking function, because the **homepage, search, similar titles and notifications** have **different objectives**.

**A zoo with no keeper.** At smaller companies, the failure is a **zoo without a keeper**:

- each team ships its own model,
- **feature pipelines disagree**,
- A/B tests **can't isolate** why the homepage got worse.

A mid-size version:

- **one** feature-store contract,
- a **small number** of models, each with a **clear owner**,
- a **default ranker** that stays on if a specialist fails to load.

**Offline metrics that lie.** **Offline metrics** that don't match in-session behaviour, because:

- the training window **missed a catalogue change**, or
- **position bias** was ignored.

**Over-filtering.** **Cascading personalization** that filters the catalogue so hard a **new title can't be discovered**.

**Exploration budgets are operational**, not research garnish.

**Cold start.** **Cold start** for new members and new titles still breaks pretty models. Borrow a **non-personalized popularity fallback**, with **regional** catalogues.

**Many models, many SLAs.** **Many models mean many service levels.**

- If the **artwork** model times out, show a **default image**.
- If the **row selector** fails, show a continuation of **"Continue Watching"**.

**Never block playback on ranking.**

**Unwritten hiding policies.** **Document which model is allowed to hide a title entirely.** That's a **policy** decision, which will be audited after a controversy, not just after an outage.

## What to take away

- Don't force unrelated prediction problems into one model just because they feed the same product surface. Separate concerns usually separate cleanly into separate models too.
- Build an explicit composition (or arbitration) layer when you combine several models' outputs. Don't leave that logic implicit, or scattered.
- Let each subsystem use the signals that are actually relevant to it, instead of forcing one shared feature set across all of them.
- Design for independent iteration. Being able to A/B test one component without disturbing the rest is worth real architectural investment.
