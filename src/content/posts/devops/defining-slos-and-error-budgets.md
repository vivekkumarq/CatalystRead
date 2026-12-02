---
title: "Defining SLOs and Error Budgets That Teams Actually Use"
slug: "defining-slos-and-error-budgets"
description: "How to set service level objectives and error budgets that drive real engineering decisions, instead of becoming a number nobody looks at after launch."
publishedAt: "2026-01-12"
updatedAt: "2026-09-16"
category: "DevOps"
tags:
  - SRE
  - Observability
  - DevOps
  - Monitoring
---

An SLO that nobody looks at before shipping a risky change is just a number on a dashboard. The point of service level objectives and error budgets is to turn "is our reliability good enough?" from an argument into a decision that engineering and product agree on **ahead of time**, before there's an incident to argue about.

## SLI, SLO and error budget are three different things

- A **service level indicator** (SLI) is the raw measurement. For example: the share of HTTP requests that succeed within 300 ms.
- A **service level objective** (SLO) is the target for that measurement over a time window. For example: 99.5% of requests meet that bar over a rolling 30 days.
- The **error budget** is what's left over: 100% minus the SLO. It's how much unreliability you're allowed before it counts as a problem.

```
SLI:  proportion of requests with latency < 300ms and status < 500
SLO:  99.5% over a rolling 30-day window
Error budget: 0.5% of requests, or roughly 216 minutes of full downtime equivalent per 30 days
```

Thinking of it as a budget matters. It turns an abstract target into something concrete you can **spend**, which is what makes it useful for decisions rather than just reports. Like a monthly mobile data plan: you know how much you have left, and you decide what's worth spending it on.

## Choose an SLI that matches what users feel

The most common mistake is measuring something convenient instead of something that reflects users' experience. Server uptime is easy to measure and often misleading. A service can report 100% uptime while every request times out at the load balancer before ever reaching it.

Better SLIs are measured as close to the user as possible:

```promql
# Good: measures actual successful, fast responses at the edge
sum(rate(http_requests_total{status!~"5..", le="0.3"}[5m]))
/
sum(rate(http_requests_total[5m]))
```

For multi-step journeys, consider an SLO on the whole journey, like "checkout completed", rather than on any single backend endpoint. Users don't experience your services one at a time; they experience everything a single action touches, all together.

## Use the budget to make decisions, not just to report

An error budget only earns its keep if it changes what people do. A common and effective policy:

- **While the budget is healthy,** feature teams ship freely, including riskier changes.
- **Once it's used up for the current window,** the team switches to reliability work (bug fixes, load testing, hardening) until it recovers.

```yaml
# Example policy encoded as a simple rule of thumb, not a tool config
budget_remaining > 20%:  normal velocity, ship features
budget_remaining 0-20%:  require extra review on risky changes
budget_remaining <= 0%:  freeze non-critical feature releases, prioritize reliability fixes
```

This does two useful things at once. It gives engineering an objective, pre-agreed reason to slow feature work when reliability really has got worse. And it prevents the opposite mistake: chasing "five nines" on a service where users would never notice the difference between 99.9% and 99.99%, at the cost of features nobody agreed to give up.

## Set a realistic target

A target that's too ambitious, say 99.99% for a service that has never measured above 99.7%, means the budget is always blown. The team learns to ignore it, just like an alert that pages constantly and gets muted.

Measure current performance for a few weeks before setting a target. Set the SLO slightly above that baseline, and revisit it every quarter as the service and its usage change. An SLO is a living target tied to what users actually tolerate, not an aspirational number picked once in a planning meeting.

## A real way this goes wrong

One team sets a 99.99% SLO on all HTTP 200 responses, including a health check that runs every second. The budget never burns, while real users fail at checkout on a 2-second timeout that still returns a 200 with an error in the body. Another team sets 99.9% and pages someone every time the budget burns during a week of experiments it had already approved.

The mistakes: an SLO that doesn't match user pain, and a budget that isn't used to make decisions. Measure the user journey, exclude health checks, and spend your budget on launches you chose to make.

## When SLOs are the wrong tool

A three-user internal script doesn't need SLOs. SLOs won't fix a service with no owner. Don't copy Google's 99.99% if you can't staff it. And error budgets are pointless if product won't actually pause features when the budget runs out. Use SLOs when leadership will honour the freeze, and the metric is something users can see.
