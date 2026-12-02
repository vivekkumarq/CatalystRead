---
title: "Minerva: How Airbnb Built One Source of Truth for Metrics"
slug: "airbnb-minerva-single-source-of-truth-metrics"
description: "Why Airbnb kept getting conflicting numbers for the same metric across teams, and how Minerva's centralized definitions and certification process fixed it."
publishedAt: "2025-12-25"
updatedAt: "2026-09-16"
category: "Airbnb"
tags:
  - Engineering at Scale
  - Airbnb
  - Data Engineering
  - Metrics
---

A common problem at fast-growing, data-driven companies: two teams bring two different numbers for what's supposedly the same metric, and nobody can say with confidence which is right, or why they disagree.

For example, "active users" calculated one way by the growth team, and a subtly different way by finance.

Airbnb hit this badly enough that fixing it became a named internal project. Dashboards multiplied. Each analyst wrote their own SQL for familiar-sounding metrics like bookings or nights booked. Small differences in filtering, or in where a day starts and ends, meant the same metric name quietly meant different things in different reports.

## The cost of metric definitions nobody governs

The damage was concrete:

- In leadership meetings, two teams arrived with conflicting numbers for the same question, and time went on arguing over whose SQL was correct instead of what the data meant.
- Trust in dashboards wore away. A viewer couldn't tell whether a number came from a vetted, reviewed definition, or from one analyst's ad hoc query, written months ago for a one-off and never revisited.

As more of the company's decisions leaned on data, this stopped being a nuisance, and became a real risk to the quality of decisions.

## Minerva: centralize the definition, not just the data

Airbnb's answer, described on its engineering blog, was the **Minerva** platform. Its core idea is to **separate a metric's definition from the queries that compute it**.

- Instead of every analyst writing SQL against raw tables, each metric is defined **once** in a central registry: its logic, its dimensions, its filters.
- Minerva **generates** the actual queries and pipelines from that one definition.

Anyone using "nights booked" anywhere in the company, whether in a dashboard, an experiment analysis or an ad hoc query tool, draws from the same governed definition, not their own copy of similar logic.

## Certification as a trust signal

Centralizing definitions doesn't guarantee they're correct. Someone still has to get each definition right, and keep it right as the underlying data model changes.

So Minerva added **certification**. A metric could carry a badge showing it had been reviewed and approved by people with authority over that area. That separates a trustworthy, governed metric from an exploratory one someone is still iterating on.

Consumers get a fast, visible signal of how much to trust a number, without auditing the query themselves every time.

## What broke as they scaled

**Duplication is more than two SQL files.** The same business concept gets computed in Airflow, in a dashboard, in an experiment tool, and in a spreadsheet the finance partner still trusts. Each copy picks up a slightly different filter:

- are cancelled bookings in or out?
- which timezone is "booked at" in?
- do experiences count as nights?

Minerva's bet (generate the computation from a registry) only works if every way of consuming a metric is **forced** through that registry. If a high-status team can still paste SQL into a one-off notebook, and leadership screenshots it, the "source of truth" is theatre.

**Scale hits the compiler too.** A central metric graph that expands into thousands of warehouse queries needs scheduling, incremental computation and cost controls. Otherwise it recreates the runaway warehouse bill you were trying to tame.

Dimension explosion (every metric multiplied by every possible cut) is a combinatorial trap. Airbnb's public Minerva writing emphasizes curated dimensions and a certified core, not "any join anyone wants".

**Ownership is the human bottleneck.** A certified metric whose owner has left the company is a landmine. Certification has to expire, and changes to the underlying tables have to alert the owner. Otherwise the badge becomes a false guarantee, which is worse than no badge, because people stop checking.

## The same idea for a smaller team

1. Pick the ten metrics that show up in leadership reviews.
2. Put each one in a versioned YAML or SQL file, with an owner, a grain (per user per day, per booking) and a timezone.
3. Compute them all in one scheduled job, into one table.
4. Point dashboards at that table, and only that table.
5. When two teams disagree, they change the file, not their private queries.

Add certification later. First, get rid of the duplicate queries.

## What to take away

- If two teams regularly bring conflicting numbers for the same metric name, the cause is almost always duplicated logic maintained separately. The fix is one shared definition, not better communication about whose number to trust.
- Separating "what a metric means" from "how and where it's computed" lets you change the computation (for performance, or a new backend) without touching what everyone downstream relies on.
- A visible certification badge on a metric is cheap to add, and saves people re-checking a query every time they use it.
- Metric governance is ongoing, not a one-time migration. Definitions need owners who keep them correct as the data model changes.
