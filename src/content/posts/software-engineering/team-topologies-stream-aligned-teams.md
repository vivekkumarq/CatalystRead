---
title: "Team Topologies: Stream-Aligned Teams and the Platforms They Should Consume"
slug: "team-topologies-stream-aligned-teams"
description: "Skelton and Pais: stream-aligned, platform, enabling, and complicated-subsystem teams, and the interaction modes that stop a matrix from forming by accident."
publishedAt: "2026-09-01"
category: "Software Engineering"
tags:
  - Software Engineering
  - Organizations
  - Team Topologies
  - Platform
sources:
  - title: "Team Topologies"
    author: "Matthew Skelton and Manuel Pais"
    publisher: "IT Revolution, 2019"
    url: "https://teamtopologies.com/"
  - title: "Team Topologies resources"
    publisher: "teamtopologies.com"
    url: "https://teamtopologies.com/resources"
---

**Conway's law** says your org chart leaks into your architecture: systems end up shaped like the teams that build them.

**Team Topologies**, by Matthew Skelton and Manuel Pais, gives you four team types, so you can *choose* how that leak happens:

- **Stream-aligned teams** own the flow of changes for one stream of value that users see.
- **Platform teams** build internal products that reduce how much other teams need to know.
- **Enabling teams** coach other teams, temporarily.
- **Complicated-subsystem teams** look after a genuinely hard area (a pricing engine, a video codec), so every stream team doesn't have to become a specialist.

## Cognitive load is the real limit

A stream team that also has to be a Kubernetes distribution vendor, a database administrator and a mobile shop won't deliver a steady stream of anything. It's simply carrying too much in its head.

The platform's job is to provide a **paved road** with a good user experience, not a ticket queue with "platform" in its name. If stream teams have to open a ticket to get a namespace, you've built a bottleneck, not a platform.

Teams interact in different **modes**:

- **X-as-a-Service**, for a mature platform: teams just use it.
- **Collaboration**, while an API is still being worked out together.
- **Facilitating**, for enabling teams coaching others.

```text
stream  --X-as-a-Service-->  platform (golden paths)
stream  --collaboration-->   complicated-subsystem (early)
enabling --facilitating-->   stream (for a quarter, then leave)
```

**Reverse Conway:** split your services along the team boundaries you *want*. Don't share one database between two stream teams "for efficiency".

## Anti-patterns the book names

- A frontend team and a backend team, split so that shipping a checkbox needs a project manager.
- A platform made of specialists, with no product manager.
- Enabling teams that quietly become permanent owners.
- A matrix organization whose dotted lines recreate the old silos.

**Team size:** small enough for trust, large enough to ship. Roughly Dunbar-style limits apply. The book prefers the "two-pizza team" rule of thumb, without pretending it's physics.

## How to use this without reorganization theatre

1. Map your value streams.
2. Name where cognitive load is too high: too many tools, too many services.
3. Pick **one** platform area to turn into a product: CI, observability or a developer portal. Not all three in one month.
4. Time-box any enabling engagement.

If, six months later, every change still needs a change advisory board and three teams, you have a topology of **coordination**, not streams.

## Getting started

Read the chapters on team types and interaction modes in *Team Topologies*. Then look at last quarter's dependencies between teams.

Every arrow that means "waiting for the other team" is a candidate for a platform API, or for merging two teams. The vocabulary is only useful if it changes who waits on whom.
