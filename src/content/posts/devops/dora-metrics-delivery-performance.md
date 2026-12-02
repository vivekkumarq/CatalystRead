---
title: "DORA Metrics: What Four Numbers Measure, and What They Hide"
slug: "dora-metrics-delivery-performance"
description: "Lead time, deploy frequency, change fail rate, and time to restore, how to collect them honestly, and how teams game the dashboard."
publishedAt: "2026-08-24"
updatedAt: "2026-09-16"
category: "DevOps"
tags:
  - DevOps
  - Metrics
  - Continuous Delivery
  - Engineering Culture
sources:
  - title: "Accelerate: The Science of Lean Software and DevOps"
    author: "Nicole Forsgren, Jez Humble, Gene Kim"
    publisher: "IT Revolution, 2018"
    url: "https://itrevolution.com/product/accelerate/"
---

The DORA research programme, by Nicole Forsgren, Jez Humble and Gene Kim and later continued in Google Cloud's reports, found four software delivery measures that line up with how well organisations perform. They're useful precisely because there are only four.

They become harmful when a VP uses them as a scoreboard for individuals, or when a team improves the number by quietly changing what counts as a "deploy".

## The four measures, in practice

**Deployment frequency:** how often you ship to **production**, not how often you merge to main. If one pipeline releases ten services together and users see them together, that's one production event. Counting each microservice separately inflates the number without making batches any smaller.

**Lead time for changes:** from commit (or the first commit of a PR) to production, not from "ticket created in Jira" to commit. If your clock starts when someone remembers to move a ticket, you're measuring paperwork. The research is about the **delivery system**: how long code waits before it reaches users.

**Change failure rate:** what share of releases cause a problem. Write down what counts as a failure: a rollback, a hotfix, or a serious incident caused by the release. Without a definition, people quietly stop linking incidents to deploys.

**Time to restore:** from when users were affected to when the problem was mitigated, not "when we posted in Slack". A four-hour "investigation" where a one-line revert at minute five fixed things shouldn't look like a four-hour outage.

## Gaming, and how to spot it

- Tiny do-nothing deploys to raise frequency.
- Lead time measured in business hours only, excluding weekends, then compared with a competitor that runs 24/7.
- Moving work into "config" or feature flags, so the commit looks instant while the real launch is a week of manual checklists.
- "Restoring" service by switching a feature off for everyone, then not counting the users who are still broken.

None of these is against the rules. They just disconnect the numbers from what the research was about: small batches, fast feedback, and skill at recovering.

## Use them as sensors for the whole system

Plot all four together:

- **High frequency with a high failure rate:** a pipeline that ships unfinished work.
- **Low frequency with long restore times:** worrying. You're not getting practice at recovering.

Speeding up CI caching and test selection often improves lead time more than any pep talk about culture.

Read *Accelerate* for how the surveys were done, and for its warning: copying elite numbers without copying the practices behind them (trunk-based development, test automation, loosely coupled architecture) is cargo cult. The numbers are a diagnosis. The work is still in your pipeline and your architecture.

## Reading a real dashboard

Say you deploy daily, lead time is four days, the change failure rate is 25%, and restore takes 90 minutes.

The story isn't "we deploy a lot". It's "code waits a long time in review or a slow end-to-end suite, then production breaks often, and we're only okay at recovering".

The first thing to fix is usually that wait before code becomes production-bound, through review turnaround times and flaky tests, not a speech about deploying more. Once lead time shrinks, watch the failure rate. If it climbs, you've just sped up an unsafe pipeline.

Compare quarters, not individuals. A team that owns a hardware integration won't match a serverless CRUD team, and the research compared **organisations** and capabilities, not tickets per engineer.

## Common mistakes

- **Per-person scoreboards.** People split PRs and avoid risky work, and the metric stops working as a sensor.
- **Clock games.** Measuring lead time from "pipeline started" instead of the first commit, or counting Helm-only no-op releases as deploys.
- **Single-metric OKRs.** "Double deploy frequency" with no cap on failure rate produces do-nothing deploys.
- **Confusing batch size with service count.** Ten repos released together are one change from the user's point of view.

Here's a real version: a team games lead time by opening PRs for work already merged locally, and leaves hotfixes out of the failure rate. The dashboards look elite, while customers wait six weeks for a feature stuck behind a flag that never turns on. Another organisation pages engineers for not shipping daily on a hardware product with a certification gate. DORA is a diagnostic tool, not a stick.

## When DORA isn't the right frame

A team that can only ship publicly once a quarter, because of app store review, still has an internal pipeline (build, test, promote) worth measuring, but public "elite" figures will only shame them. A research prototype with no production users doesn't need restore-time dashboards. Work that isn't software deployment, like research or legal, doesn't fit at all. And if you haven't even defined what a production deploy is, fix that first; DORA on top of an undefined event is fiction.

## Checklist

- Written definitions of a deploy, a failure, when restore starts and stops, and when lead time starts.
- All four metrics plotted together, with no ranking of individuals.
- A quarterly look for gaming patterns, like do-nothing deploys and launches hidden behind flags.
- Work items aimed at the practices (trunk-based development, tests, decoupling), not at "hitting elite".
