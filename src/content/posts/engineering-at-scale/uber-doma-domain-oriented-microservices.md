---
title: "DOMA: Taming Microservice Sprawl With Domain Boundaries"
slug: "uber-doma-domain-oriented-microservices"
description: "How Uber's Domain-Oriented Microservice Architecture organized thousands of services into gateways and layers after sprawl made the old model unmanageable."
publishedAt: "2025-06-11"
updatedAt: "2026-09-16"
category: "Uber"
tags:
  - Engineering at Scale
  - Uber
  - Microservices
  - Architecture
sources:
  - title: "Uber Engineering Blog"
    publisher: "Uber"
    url: "https://www.uber.com/blog/engineering/"
---

Uber's engineering organization famously grew into **thousands of microservices**.

That came from a culture that encouraged teams to **spin up new services quickly**, instead of routing around a monolith.

It **solved the original problem**: small teams could ship **independently**, without waiting on a central codebase.

**But it created a new one.** The service graph became so **large and tangled** that it was genuinely hard to know:

- **which services depended on which**,
- **where a domain concept** like "trip" or "rider" was actually **owned**,
- how to make a **cross-cutting change safely**.

Uber's response was **DOMA**: **Domain-Oriented Microservice Architecture**. It's a set of organizing principles for **grouping services by business domain**, instead of letting the graph grow unstructured.

## Domains, layers and gateways

**Group services into domains.** DOMA's core idea: explicitly group related microservices into **domains** that map to **business concepts**.

**Layer each domain.** Then organize each domain internally into **layers** with distinct responsibilities:

- **A gateway (edge) layer.** This is what other domains and external callers **actually talk to**.
- **Internal layers** behind it, which do the domain's real work, but **aren't meant to be called directly** by outsiders.

**Why the gateway matters.** In an **unstructured** microservice graph, any service can end up **calling any other service's internals** directly.

Untangling that later, or safely refactoring an internal service, becomes **nearly impossible** once enough of the organization depends on **undocumented internal behaviour**.

**Funnelling cross-domain calls through a defined gateway** means a domain's internal services can be:

- **refactored**,
- **split** or **merged**,
- **reimplemented**,

**without breaking callers** elsewhere, as long as the **gateway's contract holds**.

That's a familiar principle from good **API design**, applied at the scale of an **entire service-oriented organization**.

## Why this mattered more at Uber's scale

Smaller organizations with **tens** of services can often keep a **mental map** of the whole system, or at least their part of it, without formal boundaries.

**Uber's scale made that impossible.**

A new engineer (or even a tenured one, outside their usual area) had **no practical way** to know which of **thousands** of services legitimately owned a piece of business logic, without:

- an **org chart lookup**, or
- **archaeology through call graphs**.

**A shared vocabulary.** DOMA gave the organization a **shared vocabulary**:

- **domains** as the unit of **ownership**,
- **gateways** as the unit of **controlled access**.

That made **technical reviews** and **organizational questions** ("**who owns trip cancellation logic?**") answerable **in the same terms**.

## A migration, not a rewrite

Uber **didn't rebuild** its service graph from scratch to adopt DOMA.

The existing thousands of services were **regrouped and given gateways incrementally**, **domain by domain**, while the business **kept shipping**.

That's part of why DOMA is presented as an **architecture pattern and set of principles**, not a piece of software.

The value was in the **organizing discipline** it imposed on already-sprawling infrastructure, applied **gradually**, across teams that each had to **buy in** and **do the regrouping work** themselves.

## How domain-oriented microservices go wrong

DOMA was Uber's attempt to cluster microservices into domains, so the organization **didn't drown** in a mesh of tiny repos.

**Microservices without domains.** Microservices **without** domains mean a change that needs **twelve pull requests**, and an **undocumented call graph**.

A mid-size version: **a few domains**, with **clear owners and APIs**, even if each domain is still a **modular monolith**.

**Domains in name only.** A "**domain**" that's just a **renamed team**, with the **same leaky RPCs** inside.

**Shared kernel libraries.** A **shared kernel library** that turns into a **distributed monolith** via **version-pinning hell**.

**Shared tables.** **Data ownership.** If **every service still writes the trips table**, you **didn't** give the data a domain. **Pick one source of truth per concept.**

**Splitting to look like Uber.** Uber had **hundreds** of services. **That was the disease** DOMA treated. If you have **eight**, **don't split them** to look like Uber.

**Borrow the language:**

- **bounded contexts**,
- **published events**,
- **no drive-by PRs** into another domain's data store.

**Cross-domain joins.** **Cross-domain features go through a workflow, not a join.**

**Paging the wrong people.** **On-call should map to domains**, or you'll **page the wrong people**.

**Reviews with no teeth.** The org change only works if **architecture review can reject** a new service that belongs **inside an existing domain**.

Otherwise DOMA is **a slide**, and the graph **keeps growing**.

## What to take away

- Microservice sprawl is a predictable result of low-friction service creation. Plan a domain-grouping strategy before the graph gets too big to reorganize cheaply.
- A gateway layer per domain lets internal services evolve freely. Insist that cross-domain calls go through a defined contract, not directly into another domain's internals.
- Domain boundaries should map to business concepts your organization already reasons about, so the architecture and the org chart share a vocabulary.
- You can retrofit structure onto sprawl incrementally, domain by domain, without a company-wide rewrite. But it takes sustained organizational buy-in, not just a design doc.
