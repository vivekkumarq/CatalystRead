---
title: "Latency Budgets: Allocating Your 200ms"
slug: "latency-budgets-allocating-your-200ms"
description: "A 200ms response time target means nothing until it's broken down into a budget per component, otherwise every team assumes someone else owns it."
publishedAt: "2025-06-28"
updatedAt: "2026-09-16"
category: "Performance"
tags:
  - Performance
  - Latency
  - System Design
  - Architecture
---

"This endpoint should respond in under 200 ms" sounds precise. It means almost nothing once a request touches more than one service.

Without splitting that number into a budget for each part, every team on the request's path assumes there's slack somewhere else. Add up everyone's reasonable-looking delays and you're well over the target, without anyone having done anything obviously wrong.

## Why one number isn't enough

Picture a request that goes through an API gateway, an auth service, an application server, a database and a downstream enrichment call. That's five places for delay to pile up, and one end-to-end target doesn't tell any of them their fair share.

The gateway team ships a change that adds 15 ms and calls it negligible. The auth team's token check adds 20 ms, which also seems fine on its own. Each choice is reasonable; together the budget is spent before the request even reaches the application code.

A **latency budget** fixes this by splitting the total explicitly, the way a household budget splits a monthly salary between rent, groceries and transport:

```
Total budget: 200ms
  Network + TLS handshake:     15ms
  Auth/token validation:       20ms
  Application logic:           50ms
  Database query:              60ms
  Downstream enrichment call:  40ms
  Serialization + misc:        15ms
  ------------------------------------
  Total:                      200ms
```

Once this is a shared document rather than an unspoken assumption, a component running over its line becomes a concrete problem with an owner, instead of one anonymous cause of "it's a bit slow".

## Be honest when you split it

The temptation is to give every component a comfortable number and end up with a total well over the real target. That produces a document that looks rigorous and constrains nothing.

Work backwards from the real target, and be honest about which components have hard limits you can't negotiate down. A query on a large table under heavy writes has a different realistic floor from a lookup on a small, cached reference table. Pretending otherwise just pushes the shortfall onto whichever team has the least power to push back.

Keep a small **reserve** unallocated, around 5 to 10%, for natural variation. Otherwise ordinary jitter in one component blows the whole budget every time.

## Where budgets actually change decisions

The real value shows up in **design discussions**, not incidents.

A proposed downstream call adding 60 ms is easy to wave through when there's no visible limit. It's a much sharper conversation when the enrichment line has 40 ms and the new call would blow it. The budget turns "let's keep things fast" into a specific number that someone has to fit inside, or openly renegotiate, with everyone seeing what else would have to shrink.

It also shows where optimisation effort is worth spending. A component comfortably under its allocation isn't a priority, even if it could be made faster. The database query sitting right at its 60 ms limit matters more than shaving 5 ms off something running at 10 ms against a 15 ms allocation. Budgets point performance work at what's actually limiting the total, not at whatever is easiest to profile or was touched most recently.

Revisit the split now and then. As traffic, data volume and architecture change, yesterday's realistic limits stop being realistic, and a budget nobody revisits stops reflecting reality.

## A real way this goes wrong

A 200 ms budget is split as 50 ms each for four services. But each service retries twice with a 100 ms timeout, so the real p99 is 800 ms. DNS lookups and TLS handshakes were forgotten entirely, and nobody budgeted for a user on a slow mobile connection.

The mistake is a budget that ignores retries, the slow tail, and the parts of the network you don't control. Budget at p99, include fan-out and retries, and keep a reserve for the client.

## When it's the wrong tool

A report that can be generated in the background doesn't need a 200 ms target at all. Never cut a correctness check just to hit a made-up number. Budgets help when leadership is willing to drop features that don't fit.
