---
title: "From Falcor to Federated GraphQL: Netflix's API Layer Grows Up"
slug: "netflix-graphql-federation-dgs-framework"
description: "Why Netflix moved its API layer from the homegrown Falcor model to federated GraphQL, and built the open-source DGS framework to get there."
publishedAt: "2026-02-11"
updatedAt: "2026-09-16"
category: "Netflix"
tags:
  - Engineering at Scale
  - Netflix
  - GraphQL
  - API Design
sources:
  - title: "Netflix Technology Blog"
    publisher: "Netflix"
    url: "https://netflixtechblog.com"
  - title: "Domain Graph Service Framework (DGS)"
    publisher: "Netflix Open Source"
    url: "https://netflix.github.io"
---

Long before GraphQL was mainstream, Netflix had built its own answer to the same underlying problem.

Client apps run on **wildly different devices**: TVs, game consoles, phones, browsers. Each needed data **shaped differently**.

Forcing every device team to use a **generic REST API** meant either:

- **chatty**, multi-request client code, or
- a **proliferation** of device-specific backend endpoints.

Netflix's answer was **Falcor**: a JavaScript library, and an accompanying model, for fetching data **as if the entire backend were one virtual JSON object**. Clients could request **exactly the paths they needed**.

Falcor served Netflix well for years, and was itself open-sourced. But as Netflix's engineering organization and API surface kept growing, the model started to show **real limits**.

## Why Falcor stopped being enough

**Falcor assumed one central owner.** Falcor worked well when a **relatively small, centralized** team owned the API layer.

But Netflix's growth pushed towards **many independent teams**, each owning a **piece** of the overall data graph:

- content metadata,
- personalization,
- membership,
- studio production data.

Falcor didn't have a strong story for that kind of **federated, multi-team** ownership.

**GraphQL had matured.** GraphQL, by contrast, had matured into an ecosystem with:

- strong **tooling**,
- a **typed schema** as a first-class concept,
- and, critically for Netflix, an emerging **federation** model.

**Federation** lets several independently deployed services each own **a slice of one unified graph**. A **gateway** composes them into a **single schema** that clients query.

**Federation was the deciding factor.**

Netflix didn't just want GraphQL's query flexibility. It wanted the **organizational** property that came with federation:

- Teams could **own, develop and deploy** their part of the graph **independently**.
- They didn't need to coordinate schema changes through **one central API team**, which had increasingly become a **bottleneck** under the Falcor model.

## DGS: making federated GraphQL practical on the JVM

Much of Netflix's backend runs on the **JVM**.

Existing GraphQL server tooling for Java and Kotlin didn't give teams the productivity and testing ergonomics Netflix wanted, for building and running individual graph services at scale.

So Netflix built, and open-sourced, the **Domain Graph Service (DGS)** framework. It's a **Spring Boot-based** framework for building GraphQL services, with:

- strong support for **federation**,
- **code generation** from schema definitions,
- **testing utilities** designed for many teams, each owning **one** federated service, instead of one monolithic API.

**DGS is schema-first:**

1. **Define** the GraphQL schema.
2. **Generate** strongly typed data-fetcher interfaces from it.

So individual "domain graph service" teams could focus on implementing **resolvers against a typed contract**, instead of hand-writing boilerplate GraphQL server plumbing over and over, across dozens of services.

## A gradual migration, not a rewrite

Netflix didn't rip out Falcor overnight.

The migration to GraphQL played out **gradually**, service by service and client by client, with **both models coexisting** for an extended period, while teams migrated at their own pace.

That's consistent with how Netflix has approached most major infrastructure transitions (Samza to Flink, Hystrix's retirement, Mesos to Kubernetes-style APIs for Titus):

- a **long coexistence window**,
- **incremental** migration,

rather than a risky, coordinated big-bang cutover, across a company with **hundreds** of independently deployed services.

## How federated GraphQL goes wrong

Federation lets each domain own a slice of the schema, while a **gateway plans a query across subgraphs**. That's how a studio-sized organization avoids one GraphQL monolith.

**Fan-out timeouts.** A query **fans out to fifteen subgraphs**, each with its own 99th-percentile latency. The client times out, while **every subgraph looks "fine"**.

A mid-size version:

- a **small number** of subgraphs,
- strict **query cost** limits,
- entity keys that are **actually indexed**.

**Schema composition breaks.** A field's type changes in **one** subgraph, and breaks the **supergraph** at deploy time. Or worse, at **query time**, if composition is loose.

**Gate deploys on composition tests.**

**N+1 across services.** The gateway resolves a **list of titles**, then calls the artwork subgraph **once per ID**, without batching.

DGS and similar frameworks help, but **only if teams implement dataloaders**.

**Authorization gaps.** A **subgraph trusts the gateway**. Later, some caller hits the subgraph **directly**, and the field restrictions **vanish**.

Borrow a **uniform identity context**, and **never** expose subgraphs to the internet.

**Versioning is political.** "The graph is the product" needs an **owner** who can reject a field that explodes cardinality.

If you only have **four services**, a **single GraphQL server** may be simpler, until your organizational seams are real.

## What to take away

- Recognize when an API model that worked at a smaller scale starts limiting you, not technically, but organizationally. That's a real signal to reconsider.
- Value federation-style ownership when many independent teams need to contribute to one shared API surface, without a central bottleneck team.
- Build or adopt strongly typed, schema-first tooling, so ownership boundaries and contracts stay explicit as the API grows.
- Migrate the API layer incrementally, with a long coexistence window, instead of forcing a synchronized cutover across every client and team.
