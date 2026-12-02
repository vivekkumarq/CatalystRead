---
title: "Two Pizzas, One Team: Amazon's Operational Culture Beyond the Slogan"
slug: "amazon-two-pizza-teams-operational-culture"
description: "How Amazon's two-pizza teams, operational readiness reviews, and correction-of-error documents work together as an operating system, not just slogans."
publishedAt: "2026-06-16"
updatedAt: "2026-09-16"
category: "Amazon"
tags:
  - Engineering at Scale
  - Amazon
  - Engineering Culture
  - Operations
---

The **"two-pizza team"** is the piece of Amazon's operating culture that made it into general engineering vocabulary. On its own, it's just a sizing rule: a team small enough to be fed by two pizzas, roughly six to ten people.

What made it matter wasn't the headcount. It was what came with it:

- Those small teams were expected to **own a service end to end**.
- Amazon built supporting processes, most visibly **operational readiness reviews** and **correction-of-error documents**, to make that ownership sustainable at scale, rather than just an aspiration.

## Small teams, full ownership

The principle is often summed up as **"you build it, you run it"**, a phrase associated with Amazon CTO Werner Vogels, from a widely cited 2006 ACM Queue interview.

The same people who design and write a service also run it in production, and get paged when it breaks.

That's a deliberate rejection of the traditional split between a development team that ships code, and a separate operations team that keeps it running. That split tends to cause:

- finger-pointing when something goes wrong,
- misaligned incentives even when nothing does. A team shielded from operational pain has less reason to invest in reliability.

**Size matters, because ownership without autonomy doesn't scale.** A team can't genuinely own a service's whole lifecycle if every decision means coordinating with a large group, or waiting on another team's roadmap.

Small teams keep communication overhead low and decisions fast. A two-pizza team can actually behave like an independent, accountable unit, not a subgroup forever waiting on someone else.

## Operational readiness reviews: earning the right to launch

Before a service goes live, or a major change ships, Amazon teams commonly go through an **Operational Readiness Review (ORR)**.

It's a structured, checklist-driven assessment covering things like:

- monitoring and alerting coverage,
- capacity planning,
- handling failures of dependencies,
- rollback procedures,
- on-call readiness.

The point isn't box-ticking for its own sake. It forces the team about to carry a service's operational burden to have actually **thought through what happens when it breaks**, before it breaks in front of customers.

A service that hasn't cleared its ORR generally doesn't launch. That gives the review real teeth, rather than making it advisory.

## Correction of Error: postmortems as a company-wide artifact

When something does go wrong, Amazon analyses it in a **Correction of Error (COE)** document: Amazon's version of a postmortem.

- It looks for **root causes**, often with a "5 Whys" style drill-down, rather than stopping at the surface trigger.
- It explicitly avoids blaming individuals, in favour of finding systemic contributing factors.

A COE typically records:

- what happened,
- the impact on customers,
- the root cause,
- concrete corrective actions, each with an owner and a deadline.

That turns an incident into a forcing function for real follow-through, rather than a one-off conversation that fades once the fire is out.

## The pieces reinforce each other

None of these three practices does much alone:

- Small, autonomous teams without a rigorous pre-launch review would launch under-prepared services.
- Rigorous reviews without real ownership would just be a gate that a separate team resents.
- Postmortems without a culture that reads them and acts on them become theatre.

Together, they're closer to an **operating system** for running production services at scale: teams own what they build, prove readiness before launch, and turn every failure into documented, tracked improvement.

## What broke as they scaled

**"You build it, you run it" without platform help** means 3 a.m. pages for undifferentiated work: certificate rotation, building machine images, ticket queues for IAM permissions.

Two-pizza teams then either quietly grow shadow ops people (breaking the size rule), or let reliability rot.

Amazon's answer at company scale is **paved roads** (IAM, deployment, monitoring), so ownership means owning the *service*, not reinventing load balancers.

**ORRs become cargo cult** when the checklist is 200 items copied from a retail checkout service onto an internal batch job.

**COEs only scale if the actions actually close.** A wiki full of root causes that nobody audits is worse than silence. It trains the company to *perform* blamelessness.

With Amazon's density of services, one incident in a shared library can produce dozens of COEs, each "fixing" a symptom in its own caller. The useful pattern at scale is to push the corrective action up to the shared platform, and track whether the problem recurs.

**Team structure also fights Conway's law.** A two-pizza team that can't ship without four other teams' APIs isn't independent. It's a distributed monolith with extra meetings.

The API mandate and working-backwards documents exist partly to make those dependencies explicit. Size the team to the service, but also size the *service* so a small team can actually run it.

## The same idea for a smaller team

- One on-call rotation, made up of the people who wrote the code.
- A one-page launch checklist: dashboards, paging, rollback, and what you'll do if a dependency dies.
- After an incident, a short write-up with two actions, each with a name and a date.

Don't split a five-person company into two-pizza theatre. And don't hide production behind a separate ops team, if that team can't change the code that pages them.

## What to take away

- Pair owning a service with operating it. The people who build something should feel its operational pain directly, not through another team.
- Keep teams small enough to move and decide on their own. Ownership without autonomy just creates accountability without the power to act.
- Use a structured readiness checklist before launching anything operationally significant, and treat it as a real gate, not a formality.
- Run blameless postmortems that produce owned, tracked actions. A postmortem that doesn't change anything wasn't worth writing.
