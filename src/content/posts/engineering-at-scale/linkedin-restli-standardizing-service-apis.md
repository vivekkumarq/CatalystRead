---
title: "Rest.li: Standardizing APIs Across Hundreds of LinkedIn Teams"
slug: "linkedin-restli-standardizing-service-apis"
description: "How LinkedIn's move to a service-oriented architecture forced a standardized REST framework, and why schema-driven API contracts paid off at scale."
publishedAt: "2025-07-20"
updatedAt: "2026-09-16"
category: "LinkedIn"
tags:
  - Engineering at Scale
  - LinkedIn
  - APIs
  - Service Architecture
sources:
  - title: "LinkedIn Engineering Blog"
    publisher: "LinkedIn"
    url: "https://engineering.linkedin.com"
---

As LinkedIn broke its original monolith into **hundreds of independent services**, a new kind of chaos appeared. It had nothing to do with data storage or stream processing.

**Every service team invented its own conventions for exposing an API**:

- some returned XML, some JSON, with inconsistent field naming,
- some signalled errors with HTTP status codes, others with fields in the payload,
- pagination, filtering and batching were all reinvented, service by service.

As a result:

- Client code filled up with one-off logic to handle each service's quirks.
- There was no reliable way to **generate a client** automatically.
- You couldn't reason about a service's **contract** without reading its implementation.

LinkedIn built **Rest.li** to make API design a **solved problem**, instead of something each team re-argued from scratch.

## Schema-first contracts, not implementation-first APIs

Rest.li's central idea: **define an API's data model and interface declaratively, in a schema, before writing any implementation code**.

The schema format was **PDSC** (later **PDL**).

- A resource's schema describes its fields, types and structure, independently of any service's Java classes.
- Rest.li **generates** both the **server-side bindings** and **strongly typed client bindings** from that one schema.

So a service's contract becomes an **explicit, versioned artifact**, not something implied by whatever the code happens to serialize.

Client and server can evolve somewhat independently, as long as the schema contract is respected.

**Rest.li also imposed real conventions on top of HTTP:**

- consistent patterns for **collection** resources, **association** resources, and **simple** resources,
- consistent meanings for GET, CREATE, UPDATE, PARTIAL_UPDATE, DELETE, and **batched** versions of each,
- a shared way to express **finders** (queries) and **actions** (RPC-style operations that don't fit CRUD neatly).

A service built with Rest.li automatically got a **documentable, discoverable** API shape, not an ad hoc one.

```
resource.pdsc (schema) --> generated server bindings
                        \-> generated Java/Python client bindings
```

## Client-side load balancing, and D2

Rest.li wasn't only an API framework. It was paired with **D2 (Dynamic Discovery)**, a **client-side** service discovery and load-balancing layer.

- Instead of routing every call between services through a **central load balancer**,
- D2 let clients **discover healthy instances directly**, and spread requests themselves,
- using cluster membership tracked in **ZooKeeper**.

So adopting Rest.li for a new service got you, all at once:

- a generated, **type-safe client**,
- a **standardized** API shape,
- **load-balanced** service discovery.

That made it the **path of least resistance** for new services, not a compliance burden layered on top of easier alternatives.

## Hundreds of services, one dialect

By standardizing on Rest.li, LinkedIn made it possible for **any engineer to call any other team's service**:

- with a generated client,
- predictable semantics,
- automatic API documentation,
- and no tribal knowledge about that particular service's conventions.

LinkedIn open-sourced Rest.li. Its emphasis on schema-driven contracts also shaped how the company later thought about API design more broadly, including efforts to unify internal and external-facing APIs.

## What a mid-size team can borrow

Rest.li was a reaction to hundreds of teams inventing slightly different HTTP styles, until clients couldn't be generated and operations couldn't be automated.

Mid-size organizations hit this around the **twentieth** service, not the two-hundredth.

The lesson isn't "use Rest.li". It's:

- **schema-first** resources,
- **consistent error envelopes**,
- a **generated client** that can't be hand-edited without losing the next regeneration.

**OpenAPI**, plus generated clients, plus a **linter** that rejects one-off query parameters, gets you most of the benefit.

## How API standardization goes wrong

**Standardizing the framework, not the semantics.** You standardize the framework, while leaving **authorization, pagination and idempotency** as folklore. You end up with beautiful IDL, and production incidents where two services paginate with **different cursor meanings**.

**Compatibility theatre.** Teams add fields freely because "JSON is flexible", then mobile clients crash on unexpected unions.

Rest.li-style discipline means:

- **additive** changes,
- **explicit versions** when you break things,
- a **deprecation calendar**.

Borrow a **compatibility test** that runs **old clients against new servers** in CI.

**Forcing REST on everything.** Don't require every internal RPC to look like a public REST API, if you already have a good RPC stack. The point was **one contract**, not a particular set of verbs.

**Unmeasured onboarding.** Measure **onboarding time** for a new endpoint. If a competent engineer still needs a tribal guide to ship a resource, the standard is incomplete.

## What to take away

- Define your API's data model in a schema before writing implementation code. Generated bindings save far more time than they cost, especially beyond a handful of services.
- Standardizing conventions (pagination, batch operations, error semantics) pays off more and more as the number of services and callers grows.
- Pairing an API framework with client-side service discovery removes a whole class of routing infrastructure you'd otherwise build separately.
- Make the standardized path the easiest path. Adoption follows convenience, not mandates.
