---
title: "Squads, Tribes, and Chapters: Spotify's Org Model and Its Trade-offs"
slug: "spotify-squads-tribes-chapters-guilds-org-model"
description: "Why Spotify organized engineering around autonomous squads instead of functional teams, and what the model got right and wrong as the company scaled."
publishedAt: "2025-07-17"
updatedAt: "2026-09-16"
category: "Spotify"
tags:
  - Engineering at Scale
  - Spotify
  - Engineering Culture
  - Organization Design
---

Around 2012, Spotify published a couple of short papers describing how its engineering organization was structured.

The vocabulary (**squads**, **tribes**, **chapters**, **guilds**) spread through the tech industry far beyond Spotify.

It became one of the **most cited, most copied, and most misunderstood** pieces of engineering org design of the decade.

Understanding **what it actually solved**, and **where it later strained**, is more useful than treating it as a template to copy wholesale.

## Autonomy as the organizing principle

**A squad** was a **small, cross-functional** team (engineers, a designer, sometimes a product owner) with **end-to-end ownership** of one piece of the product, like **search** or the **radio** feature.

The explicit goal was to **minimize dependencies** between squads, so each could design, build, test and ship **without waiting** on another team's roadmap or release cycle.

That was a direct reaction to a classic large-company failure: a **small feature change** needing **sign-off and sequencing across five teams** before it ships.

In Spotify's own framing, squads were like **small startups**:

- **autonomous** enough to move fast,
- **aligned** enough to serve a common mission.

## Chapters and guilds: the counterweight to silos

**The risk with fully autonomous squads:** a backend engineer on the search squad, and one on the playlist squad, **stop learning from each other**. Technical practices **drift apart** across the company.

Spotify's answers:

**Chapters.**

- A chapter brought together people with the **same discipline** (say, all backend engineers), across different squads, within a **tribe** (a group of related squads).
- It was usually led by someone who was also their **line manager**, responsible for **craft development**.

**Guilds.**

- A **looser, opt-in** version of the same idea, spanning the **whole company**.
- Anyone interested in a topic (web performance, accessibility) could join, whatever their squad or tribe.

Chapters and guilds existed specifically to **counteract the centrifugal force** of squad autonomy. Without them, the organization would **fragment into isolated fiefdoms**, with no shared standards.

## Where the model strained

The model was **never a rigid org chart** Spotify followed forever. Spotify itself was candid that it **evolved continuously**, and was **never fully "implemented"** as originally described.

**The tension never went away.** As the company scaled well past its original size, the tension the model was built to manage (**autonomy versus coordination**) **didn't go away**. It just showed up in new places:

- **duplicated infrastructure work** across squads,
- **unclear ownership** when a problem crossed tribe boundaries.

**Copies without the foundations.** Spotify's later public commentary acknowledged that outside companies often copied the **structure and vocabulary** **without**:

- the underlying **trust**,
- the **coaching** investment,
- the **product-strategy alignment**,

that made it work internally. That's a big part of why "Spotify model" transplants **often disappointed**.

## How the Spotify model goes wrong

**Autonomy without aligned interfaces.** Every squad ships a **different account model**, and the user feels like they're using **five products**.

A mid-size version:

- **small teams** with a **clear customer**,
- plus **mandatory platform contracts** for **identity**, **events** and **design**.

Skip the full taxonomy if you have **40 engineers**. It becomes **meetings about meetings**.

**Powerless chapters.** **Chapters** that don't control **hiring** or **standards**, so "chapter lead" is just a **calendar role**.

**Ignored guilds.** **Guilds** that produce optional RFCs **nobody follows**.

**Copying a 2012 snapshot.** Spotify itself **evolved**. Cargo-culting **2012 Spotify** is the anti-lesson.

**Duplicated work.** Product failures look like **duplicated effort**: three different playlist features, because there was **no tribe-level roadmap**.

Platform failures look like **every squad running its own Kafka**. Borrow a **small platform team**, with a **paved path**, and the **authority to say no**.

**Unowned shared systems.** On-call that follows **squad** lines can leave a **shared database with no owner**. Align incident roles to **systems**, not just feature teams.

**Unlimited autonomy.** If you adopt this model, **write down what a squad may *not* change**: **auth**, **billing**, **brand**, **threat model**. Autonomy over those is **how you get a headline**.

**The org chart isn't architecture, but it will produce one.** Design both.

## What to take away

- Decide deliberately what your team boundaries optimize for (shipping speed on a specific product surface, or consistent technical practice). A single team structure rarely maximizes both.
- If you give teams autonomy, build an explicit, funded way (not just a Slack channel) for people in the same discipline to compare notes across teams. Otherwise standards drift, and duplicate work creeps in.
- Org structures aren't static architecture. Treat any model you adopt as a starting hypothesis you'll revise as the company's size and problems change.
- Be sceptical of adopting another company's org vocabulary without the cultural and management investment that made it work there. The labels are the easy part to copy.
