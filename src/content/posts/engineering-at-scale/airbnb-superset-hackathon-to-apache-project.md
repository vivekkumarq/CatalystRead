---
title: "Superset: From Airbnb Hackathon Project to Apache Top-Level Project"
slug: "airbnb-superset-hackathon-to-apache-project"
description: "How a weekend hackathon tool for exploring data at Airbnb grew into Apache Superset, one of the most widely used open source BI platforms."
publishedAt: "2025-05-14"
updatedAt: "2026-09-16"
category: "Airbnb"
tags:
  - Engineering at Scale
  - Airbnb
  - Data Visualization
  - Open Source
sources:
  - title: "Superset"
    publisher: "Apache Software Foundation"
    url: "https://superset.apache.org"
  - title: "Airbnb Engineering & Data Science"
    publisher: "Airbnb"
    url: "https://medium.com/airbnb-engineering"
---

Airbnb's data team had a familiar problem. Dashboards were built one at a time, in whatever tool each analyst preferred. Nobody else had a shared way to explore the same data without writing new SQL from scratch.

Licensed BI tools existed, but they were often:

- expensive to roll out across a growing company,
- slow to extend,
- a poor fit for the ad hoc, exploratory slicing data scientists actually wanted to do.

The tool that eventually solved this for Airbnb started, notably, as a **weekend hackathon project**, not a planned platform investment.

## A hackathon project with a clear itch

The project was built by Airbnb engineer Maxime Beauchemin (who also created Apache Airflow). It began under the name **Panoramix**, with one aim: let anyone at the company explore data visually, without writing SQL for every question.

The core idea was a **drag-and-drop interface** backed by a **semantic layer**:

- Define a dataset once, with its metrics and dimensions.
- Let users build charts and slice the data interactively.
- No more hand-writing a new query for every variation of a question.

That combination (fast exploration, plus a reusable semantic layer) is what set it apart from a simple SQL notebook.

## Renamed twice, adopted widely

The project was renamed **Caravel** after a trademark conflict, then renamed again to **Superset**.

Inside Airbnb it kept growing:

- support for a wide range of SQL databases, through SQLAlchemy,
- a large library of chart types,
- role-based access control,
- caching to keep dashboards responsive as query volume grew.

What made it stand out from most internal tools was that its problem was common to almost every data-driven company, not specific to Airbnb: self-service exploration and dashboards for a large group of people who know SQL but aren't necessarily engineers.

## From internal tool to Apache project

Airbnb open-sourced Superset. It entered the Apache Incubator in 2017, and became a top-level Apache Software Foundation project in 2021.

That change in governance mattered. Instead of one company's roadmap deciding the tool's direction, a wider community of contributors and committers, from companies well beyond Airbnb, took over its evolution, review process and release schedule.

Airflow had followed the same path a few years earlier. It reflects a recurring pattern in Airbnb's data infrastructure: internal tools built to solve a real, unglamorous operational problem tend to generalize well, because the problem itself (scheduling pipelines, exploring data, visualizing metrics) isn't specific to any one business.

## What broke as they scaled

**A BI tool that runs arbitrary SQL becomes a denial-of-service attack on your most expensive cluster.**

Dashboards refresh when opened. Twenty people opening the same "company pulse" chart means twenty identical heavy queries, unless you cache by query fingerprint, with a cache timeout product owners understand.

Airbnb's version of Superset (and every serious deployment since) had to add:

- asynchronous query execution,
- result caching,
- limits, so an exploratory GROUP BY on a huge fact table couldn't crowd out ETL jobs.

**The semantic layer decays.**

- Metrics defined in the BI tool drift away from metrics defined in the warehouse, or in Minerva-style systems.
- Chart builders save SQL that hard-codes a join "just this once".
- Coarse roles (viewer versus admin) aren't enough once datasets contain personal or financial data. Row-level rules and database impersonation become mandatory, and they're easy to get wrong when a SQLAlchemy dialect layer sits between the user and five kinds of warehouse.

**Open-sourcing changed the failure mode**, from "Airbnb's fork" to "Apache governance plus a thousand deployments". That's good for longevity, and costly for focus: connectors, chart types and security patches now serve airlines, banks and startups, not just a marketplace.

## The same idea for a smaller team

- Give analysts one place to save charts against **named datasets**, not a zoo of CSV exports.
- Cache the five dashboards leadership actually opens.
- Put warehouse query tags and a statement timeout on the tool's service account.
- If your metric definitions already live somewhere else, don't let the BI tool become a second, conflicting dictionary. Connect it to those definitions, or accept that exploration stays exploratory.

Move to Apache Superset or a vendor when you need access control, a chart library and a community more than a gallery of notebooks.

## What to take away

- A tool built to scratch a real, specific internal itch is often a better foundation than one designed top-down as a platform, because every early feature comes from an actual use case.
- A semantic layer that separates "what a metric means" from "how to chart it" lets non-engineers explore data safely, without recreating the governance problems of ad hoc SQL.
- If your internal tool solves a genuinely common problem, open-sourcing it may be a cheaper way to get contributors than growing your own team to build every feature.
- Expect to rename it. Trademark conflicts are common for popular open-source projects, so don't get attached to the first name.
- Self-service tools only remove bottlenecks if they're faster than the workaround (SQL scripts, or a licensed BI seat). Make the common case fast before adding breadth.
