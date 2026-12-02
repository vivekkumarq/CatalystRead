---
title: "Knowledge Repo: Airbnb's Answer to Reproducible Data Science"
slug: "airbnb-knowledge-repo-peer-reviewed-data-science"
description: "Why Airbnb's best analyses kept getting lost in personal notebooks, and how Knowledge Repo made data science writing peer-reviewed, searchable and reusable."
publishedAt: "2025-10-09"
updatedAt: "2026-09-16"
category: "Airbnb"
tags:
  - Engineering at Scale
  - Airbnb
  - Data Science
  - Open Source
sources:
  - title: "Airbnb Engineering & Data Science"
    publisher: "Airbnb"
    url: "https://medium.com/airbnb-engineering"
---

A data scientist at a fast-growing company produces a steady stream of analyses: an experiment readout, a deep dive into why a metric moved, a one-off investigation for a product team.

Much of that work has lasting value. The same question tends to come up again months later, asked by someone who has no idea the earlier analysis exists.

Airbnb hit this head on. Valuable analyses lived in personal Jupyter notebooks, scattered Google Docs or Slack threads. They were effectively invisible to anyone who hadn't been in the room when they were first shared, and impossible to check or rerun later.

## Analyses ended up in a graveyard, not a library

The problem wasn't that people weren't doing good analysis. The work had **no durable home**.

A notebook on someone's laptop, or in a personal folder:

- couldn't be searched by colleagues,
- had no review to catch a subtly wrong join or a misleading chart,
- often couldn't even be rerun by its own author a few months later, once the data or their environment had changed.

New analysts repeated investigations that had effectively been done already, because there was no way to discover that the answer existed somewhere in the company.

## Publish it like code, not like a document

Airbnb's answer was **Knowledge Repo**. It treated data science write-ups the way engineering treats code:

1. version-controlled in git,
2. submitted for review through a pull-request-style workflow,
3. published to a shared, browsable, searchable repository only once reviewers with the right expertise had signed off.

Posts could be written in Jupyter notebooks, R Markdown or plain Markdown. Analysts could use the tools they already worked in every day, instead of learning a separate publishing format.

**The peer review step was the important part.** It gave every published analysis a quality signal: someone other than the author had checked the method and agreed it held up. It's the same trust mechanism code review gives a codebase.

## Make past work findable

Once published, an analysis became a **permanent, taggable, full-text-searchable** record that anyone could find later, not something that lived only in the memory of whoever saw it shared first.

That attacked the repeated-investigation problem directly. Before starting a new deep dive, an analyst could search Knowledge Repo for a similar question, and build on that work instead of starting from zero.

Airbnb open-sourced Knowledge Repo. Its underlying idea (treat data science writing with the same rigour, review and durability engineering gives code) influenced how many other data-driven companies handle internal analytics documentation.

## What broke as they scaled

**Review queues.** Peer review for analyses fails the same way code review does when the queue has no limit. Posts sit unreviewed, authors publish to a personal doc instead, and the repository fills with "WIP" notebooks.

**Notebooks don't fit git neatly.** Huge outputs, unpinned package versions, and queries that run up the warehouse bill when a reviewer re-runs the cells. Without execution snapshots or pinned environments, "reproducible" meant "the Markdown still renders", not "the number still computes".

**Discoverability gets worse as the collection grows.** Tags help, until everyone tags "growth". Full-text search returns twenty similar experiment readouts, with no sense of which one used the current metric definition.

So the system needs the same governance Airbnb's Minerva applied to metrics: links to certified metrics, dates, and a way to deprecate a post known to be wrong.

Many companies that copied the idea underinvested in review turnaround and in search, then concluded "knowledge sharing doesn't work". The original problem, analyses living in passing chat, returns the moment publishing is slower than Slack.

## The same idea for a smaller team

You get most of the value from:

- one `analyses/` folder in git,
- a template: question, method, result, caveats,
- a required reviewer who isn't the author.

Render notebooks to Markdown so diffs are readable. Don't commit megabyte outputs. Store a screenshot or a warehouse table name instead.

Search can be `rg` until it isn't enough. Add a proper portal once you can't remember which post explained last quarter's churn dip.

## What to take away

- If your best analyses live only in personal notebooks or passing chat threads, you pay again every time someone redoes work that already exists.
- A light peer review before publishing catches real method errors, and gives readers a reason to trust the work, just as code review does for production code.
- Let analysts write in the tools they already use. Forcing a new authoring format is a common reason internal knowledge tools go unused.
- Build full-text search over past analyses deliberately. Discoverability, not just storage, is what actually prevents duplicated work.
