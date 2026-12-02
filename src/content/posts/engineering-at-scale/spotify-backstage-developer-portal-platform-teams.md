---
title: "Backstage: How Spotify's Internal Sprawl Led to a Developer Portal"
slug: "spotify-backstage-developer-portal-platform-teams"
description: "How thousands of undiscoverable microservices inside Spotify led to Backstage, the developer portal it later open sourced through the CNCF."
publishedAt: "2026-01-17"
updatedAt: "2026-09-16"
category: "Spotify"
tags:
  - Engineering at Scale
  - Spotify
  - Developer Experience
  - Platform Engineering
---

Spotify's **squad-based** engineering culture, with hundreds of small autonomous teams each owning their own services, has a natural side effect.

There are **a lot of services**, built and run independently, with **no single place** to find out:

- **what exists**,
- **who owns it**,
- **whether it's healthy**.

By the mid-2010s, Spotify had **thousands of microservices**. Simply answering "who owns this thing, and is it okay?" had become a recurring source of friction, especially across team boundaries:

- **onboarding** a new engineer,
- tracking down an **on-call owner**,
- auditing which services still used a **deprecated library**.

## The discoverability problem behind the fragmentation

Spotify didn't lack tooling. The tooling was **scattered** across many disconnected systems:

- one place for **CI status**,
- another for **service ownership**,
- another for **documentation**,
- another for **infrastructure provisioning**.

To understand a service you didn't own, you hopped between several internal tools, each with its own login and its own partial view.

That friction:

- **discouraged cross-team contribution**,
- made it much harder for platform teams to **enforce standards** (consistent monitoring, up-to-date dependencies, documented ownership), because there was **no central inventory** to check against.

## One pane of glass, built around a software catalogue

Spotify's answer, **Backstage**, is centred on a **software catalogue**: a structured registry of every service, library and infrastructure component.

Each entry declares metadata:

- its **owning team**,
- its **documentation**,
- its **dependencies**,
- links to its **CI/CD status**.

On top of the catalogue, Backstage added:

- **software templates**, for creating new services with sane defaults built in,
- a **plugin architecture**, so teams can show their own tools (CI dashboards, cost data, incident history) **inside the same portal**, instead of as yet another standalone destination.

The catalogue turned "who owns this, and is it healthy?" from a multi-tool investigation into **a single lookup**.

## Open-sourcing it, and why platform teams matter

Spotify **open-sourced** Backstage in 2020, and donated it to the **Cloud Native Computing Foundation** in 2022. It's since become one of the most widely adopted developer-portal frameworks in the industry.

Spotify's broader lesson, echoed in its public talks: **platform teams earn their keep by removing cross-cutting friction** for everyone else.

A catalogue and a portal don't ship product features directly. But they reduce the **tax every team pays** navigating the company's own infrastructure, and that compounds across **hundreds of squads**.

## How developer portals go wrong

Backstage works when the software catalogue is **true**: owners, on-call, repo and deploy target for every service.

**A YAML wiki nobody updates.** If the catalogue is a wiki full of YAML nobody updates, the portal becomes **the place where information goes to die**.

A mid-size version: a catalogue **generated from running systems and CODEOWNERS**, with a **weekly stale-owner report**, **before** you install a plugin marketplace.

**Gating deploys on day one.** Making Backstage a **gate for deploys** on day one, so product teams invent **shadow pipelines**.

**Forty plugins, no paved path.** 40 plugins and no **paved path**, so the cognitive load exceeds the old wiki's.

**Authorization.** A portal that can **trigger jobs** is **production access**. Treat it like an identity provider.

**Focus.** Spotify could staff a platform-experience team. You should pick **five golden paths** (new service, new data pipeline, on-call sign-up, docs, CI), and **finish them**.

**Shaming scorecards.** Scorecards that **shame** teams, without fixing CI minutes, get ignored or gamed.

Borrow the idea of a **homepage for engineering**, not a second Jira.

**Right-size it.** With **12 services**, a well-kept README index, plus a `service.yaml` in each repo, may be enough, until discoverability actually hurts.

When you do adopt Backstage, **catalogue freshness** is the only service level that really matters. Everything else is a theme.

## What to take away

- As the number of independently owned services grows, ownership and discoverability become their own engineering problem. Don't wait for onboarding pain or incident confusion to force the issue.
- Build a structured catalogue with clear metadata (owner, docs, dependency links) before you need it for compliance audits or incident response, not after.
- Consolidating scattered internal tools behind one portal cuts context-switching for engineers working outside their own area. That cost is easy to underestimate, because it's paid in small, frequent increments.
- Platform work that doesn't ship product features can still pay off handsomely if it removes friction every team pays repeatedly.
