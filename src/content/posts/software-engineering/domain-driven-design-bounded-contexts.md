---
title: "Bounded Contexts in Domain-Driven Design: The Map That Stops a Shared Database"
slug: "domain-driven-design-bounded-contexts"
description: "Evans and the later context-mapping patterns: ubiquitous language per context, anti-corruption layers, and why one Customer model is a lie."
publishedAt: "2026-09-02"
category: "Software Engineering"
tags:
  - Software Engineering
  - DDD
  - Architecture
  - Domain Modeling
sources:
  - title: "Domain-Driven Design"
    author: "Eric Evans"
    publisher: "Addison-Wesley, 2003"
    url: "https://www.domainlanguage.com/ddd/"
  - title: "Domain-Driven Design Distilled"
    author: "Vaughn Vernon"
    publisher: "Addison-Wesley"
    url: "https://www.informit.com/store/domain-driven-design-distilled-9780134434421"
---

This site already covers DORA and *Accelerate* as delivery metrics. This article is about **domain modelling**, and specifically Eric Evans' idea of a **bounded context**.

A model, like `Customer` or `Order`, is only valid inside a boundary where everyone uses the words the same way. Evans calls that shared vocabulary the **ubiquitous language**.

For example:

- To **Billing**, a Customer is a payment method and a tax ID.
- To **Support**, a Customer is a history of tickets.

Same word, different meanings. Forcing both into one table and one class is how you get a "god object" and a year of mapping bugs.

## Draw the contexts before the microservices

A bounded context is a **language** boundary. It might become a service, a module or a database schema.

Start with a **context map**, which shows how contexts relate to each other:

- **Upstream / downstream**: one context depends on another.
- **Customer / supplier**: the downstream team's needs shape what the upstream team builds.
- **Anti-corruption layer (ACL)**: a translation layer, for when you must use a messy legacy model without letting its terms leak into yours.
- **Shared kernel**: a small library that both sides share. Keep it small, or it turns back into the monolith.
- **Conformist**: you simply accept the upstream model as it is.

```text
Sales  --ACL-->  Legacy ERP (upstream)
Identity  --OHS (open host service)-->  several downstreams
```

Events like `OrderPlaced` are translations at the boundary. They don't promise that every context's idea of an Order is the same.

## Tactical DDD is optional. The map isn't.

Aggregates, value objects and repositories help *inside* a context. Using them across a shared database without a context map is just ceremony.

If two teams can't agree what "closed" means for a ticket, they're in two different contexts (or they need a meeting to agree on one language). Merging contexts is allowed. It's a product decision.

Two warning signs:

- **Microservices that share one database** are usually one context pretending to be three.
- **Microservices that read and write each other's tables directly** skipped the anti-corruption layer.

## How to run a workshop

- Use **event storming**, or just a whiteboard listing terms that clash.
- Highlight words that mean different things to different teams.
- Assign an owner to each context.
- Don't try to carve out 40 contexts in a week. Find the 3 that are already causing pain.

## Getting started

Read Evans' chapter on bounded contexts, and Vaughn Vernon's distilled context-mapping patterns. Then pick one overloaded word in your codebase and split it into separate types, even if the table stays shared for another quarter.

That type split is your first honest map. A new Kubernetes service without a split in language is a bounded **deployment**, not a bounded context.
