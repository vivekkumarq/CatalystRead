---
title: "API Versioning and Deprecation Policy"
slug: "api-versioning-and-deprecation-policy"
description: "A practical framework for versioning APIs and deprecating old versions without breaking clients you don't control or can't even see."
publishedAt: "2025-12-28"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Software Engineering
  - API Design
  - Backend Engineering
---

The hardest part of API versioning isn't choosing a scheme. It's accepting that once an API has outside users, you can no longer change it freely. Every future change has to go *around* that constraint, not through it.

Internal APIs where you control every caller can be looser. Public APIs, or internal ones used by many teams, can't. A policy you set up before the first breaking change is much cheaper than one you're forced to make up during an incident, caused by breaking someone you didn't even know was calling you.

## What counts as a breaking change

These all break clients, even when they look like tidying up:

- removing a field,
- renaming a field,
- changing a field's type,
- making validation stricter on an existing request.

These are generally safe, because well-behaved clients ignore fields they don't recognize:

- adding a new optional field,
- adding a new endpoint.

The trap is the middle ground:

- changing the shape of an error response,
- adding a new *required* field,
- changing the default behaviour when a parameter is left out.

These look small, but they quietly break clients that relied on the old behaviour, sometimes without either side noticing until much later.

Write this list down as policy. Don't leave each engineer to judge case by case. "Is this breaking?" is exactly the kind of question reasonable people disagree on under deadline pressure, and a written standard settles it before that pressure arrives.

## Versioning schemes and their trade-offs

- **In the URL** (`/v1/orders`, `/v2/orders`): the most visible, and the easiest for users to understand and route. But it encourages copying whole endpoints, even for a change to one field.
- **In a header** (`Accept: application/vnd.api+json; version=2`): URLs stay stable, and you can negotiate versions more precisely. But it's less discoverable. Someone browsing your API can't see the version in the URL.

```
GET /v2/orders/42
Accept: application/vnd.example.orders.v2+json

Response includes X-API-Version header confirming what was served
```

Whichever you pick, the bigger decision is **granularity**:

- **Versioning the whole API as one unit** is simpler to reason about. But clients have to accept unrelated changes to get the one they need.
- **Versioning individual resources or endpoints** is more flexible, but harder to track and document consistently.

Most teams are better off versioning the whole API, until it's big enough that bumping the version for one endpoint's change becomes the bigger problem.

## Deprecation is a process you communicate, not an event

A deprecation policy needs a **minimum support window**, often six or twelve months. Announce it *before* the clock starts. Users shouldn't discover it when an old version stops working.

Tell people through every channel you have:

- deprecation headers on responses from the old version (`Deprecation: true`, `Sunset: <date>`),
- updated documentation,
- direct contact with known high-traffic users, if you know who they are.

**Track real usage** of deprecated versions before removing them, not just the date. If a version scheduled for removal next month still gets meaningful traffic, extend the window and find out who's stuck. Don't hold the deadline regardless.

Teams that handle deprecation well treat the sunset date as a target that adapts to real usage data. Teams that handle it badly treat it as a fixed line, enforced against users who had no idea it was coming.

## Design so future changes hurt less

You can avoid a surprising amount of future versioning pain at design time:

- include a version identifier in the response body itself,
- use envelope structures that cope with new fields gracefully,
- avoid fragile formats that depend on the position of fields.

None of this removes the need for a versioning policy. But it greatly widens the range of changes that don't need one.

## A real way this goes wrong

`v2` launches, and `v1` breaks in the same week. Clients can't pin to the old version. A header-based version is undocumented, and mobile apps already installed on phones stop working. The deprecation notice was a Slack message.

The root mistake is versioning without overlap. Run old and new versions side by side, publish sunset dates, track usage of old versions, and keep a compatibility test suite.

## When you don't need this

- A private API used only by a UI you ship together with it doesn't need URL versions.
- Don't create versions on a whim.
- An additive change may be better than a whole v2.

Use a versioning policy when outside users can't update in lockstep with you. And try the change in staging, with realistic data, before customers find the problem for you.
