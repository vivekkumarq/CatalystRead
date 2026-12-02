---
title: "Error Budgets and Toil: How Google Turned Operations Into an Engineering Discipline"
slug: "google-sre-error-budgets-and-toil"
description: "How Google's Site Reliability Engineering practice used error budgets and a hard cap on toil to align reliability work with product velocity."
publishedAt: "2026-02-10"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - SRE
  - Reliability
sources:
  - title: "Site Reliability Engineering: How Google Runs Production Systems"
    publisher: "Google SRE"
    url: "https://sre.google"
---

Ben Treynor Sloss founded Google's **Site Reliability Engineering (SRE)** function around 2003. He described it with a line that became the discipline's unofficial motto:

> "SRE is what happens when you ask a software engineer to design an operations function."

Instead of a traditional ops team that reacts to whatever breaks, Google staffed reliability work with **software engineers**.

Their mandate: solve operational problems the way you'd solve any engineering problem. **Build systems and set policies that reduce the need for human intervention**, instead of adding more humans to intervene.

## The error budget: reliability as something you spend

The idea that made SRE more than a rebranding is the **error budget**.

**No service is 100% reliable**, and chasing 100% is usually wasted effort:

- Users generally **can't tell** 99.99% availability from 100%.
- But the cost of chasing that last fraction of a percent grows enormous.

So SRE starts by setting an explicit **Service Level Objective (SLO)**, say 99.9% availability over a rolling window.

The gap between that target and perfection is a **budget** the service is allowed to spend.

**That reframing changes team incentives directly.**

- **Within budget:** the team is free to ship features, take reasonable risks and move fast. They haven't used up the unreliability they're allowed.
- **Budget spent:** feature launches **pause**, and the team's priority shifts to reliability work, until the budget recovers.

That gives product teams and SREs a **shared, quantitative, non-political** way to decide "should we launch this now, or fix stability first?" Instead of that decision being a recurring argument.

## Name toil, and cap it

SRE also named a specific category of work: **toil**.

Toil is operational work that's:

- **manual**,
- **repetitive**,
- **automatable**,
- **grows linearly** with the service,
- leaves **no lasting engineering value** once it's done.

Examples: restarting a stuck process by hand, manually provisioning a new instance, hand-editing a config for a routine change.

Google's SRE practice explicitly **capped** toil. It famously targeted no more than about **50%** of an SRE's time on operational toil, with the rest reserved for engineering work that **reduces future toil**.

**That cap is a forcing function**, not just a wellness policy.

If toil creeps above the cap, the answer isn't "hire more SREs to absorb it". It's "**the team must build automation** to bring toil back down".

Otherwise, the whole discipline collapses back into a traditional ops team that never gets ahead of its own workload.

## Blameless postmortems and shared ownership

SRE's third pillar is the **blameless postmortem**: analysing an incident to find the **systemic** contributing factors, rather than blaming individuals.

The theory: people don't cause outages on purpose. A culture of blame just teaches people to **hide** information, instead of surfacing it.

Google published much of this practice in its freely available **SRE book**. That helped spread error budgets, SLO-driven engineering and blameless postmortems across the industry, well beyond companies at Google's scale.

## What broke as they scaled

**Perfect reliability fights launches.** Every change is a risk, so 100% reliability fights every product launch.

Google SRE (the Beyer et al. book *Site Reliability Engineering*, and its follow-ons) made that explicit with error budgets:

- The allowed unreliability comes from the SLO.
- When the budget is spent, launches freeze, and reliability work takes priority.

Without a budget, SRE and product argue from vibes.

**Toil was capped**, so SREs didn't become a human automation hole as the fleet grew.

**What breaks the model:**

- **A bad SLO**: too loose, too tight, or measuring the wrong thing.
- **A culture that ignores the freeze.**
- **Shared fate** across services. One dependency can spend everyone else's budget.

Attribution, and **multi-window alerting** (discussed in later SRE work), exist because naive error-rate pages don't scale.

**Postmortems need owned actions.** Blameless postmortems only scale if their actions have **owners**. Otherwise, the error budget is just a slide.

## The same idea for a smaller team

1. Pick **one SLO** (say, 99.9% of requests succeed, over 30 days).
2. Calculate the **error budget**.
3. If you burn it, **stop** features that add risk.
4. List your **toil hours**, and automate the top item.

You don't need an SRE job title. You *do* need a number that both product and ops respect.

## What to take away

- Set an explicit reliability target, rather than an implicit "as reliable as possible". A number you can budget against beats a vague aspiration.
- Use the error budget to settle the tension between feature speed and reliability with data, not politics.
- Name your toil, and put a ceiling on it. An uncapped operational burden only grows.
- Run postmortems that hunt for systemic causes, not individual blame. It's the only way people keep giving you honest information about what actually went wrong.
