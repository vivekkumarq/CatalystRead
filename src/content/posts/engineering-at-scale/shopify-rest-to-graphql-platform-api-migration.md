---
title: "From REST to GraphQL: Rebuilding Shopify's Platform API"
slug: "shopify-rest-to-graphql-platform-api-migration"
description: "Why Shopify moved its Admin and Storefront APIs from REST to GraphQL as the primary way tens of thousands of apps talk to the platform."
publishedAt: "2025-11-10"
updatedAt: "2026-09-16"
category: "Shopify"
tags:
  - Engineering at Scale
  - Shopify
  - GraphQL
  - API Design
sources:
  - title: "Shopify Engineering Blog"
    publisher: "Shopify"
    url: "https://shopify.engineering"
  - title: "GraphQL Ruby Documentation"
    publisher: "graphql-ruby"
    url: "https://graphql-ruby.org"
---

Shopify's platform is only as valuable as the **ecosystem of apps** built on it.

For years, that ecosystem talked to Shopify through a **REST Admin API**: **versioned endpoints**, returning **fixed JSON shapes**, for products, orders, customers and inventory.

That worked well enough while the API was small. But as Shopify's data model grew **more interconnected**, REST's fixed responses started **costing real money**:

- apps routinely fired **several sequential requests** just to assemble **one screen**,
- they **over-fetched** fields they didn't need,
- and **under-fetched** ones they did.

## Where REST started to strain

**Several calls for one screen.** A merchant-facing app showing an **order**, with its **line items**, **fulfilment status** and **customer details**, might need **three or four** separate REST calls.

Each returned a **whole resource**, whether the app needed ten fields or two.

**At Shopify's volume, over-fetching was real load.** At Shopify's request volume (**tens of thousands** of third-party apps, plus Shopify's own admin surfaces), that over-fetching wasn't just an inconvenience. It was:

- **measurable load** on backend services,
- **measurable latency** for developers.

**Versioning multiplied the surface.**

- Every **breaking change** meant a **new API version**.
- Shopify had to keep **several versions running at once** for backward compatibility.

That **multiplied** the surface the platform team had to maintain and test.

## Betting on GraphQL as the primary API

Shopify adopted **GraphQL** early, relative to the rest of the industry, and invested directly in the **Ruby GraphQL ecosystem**.

The **`graphql-ruby`** library, which much of the Rails GraphQL world runs on, is maintained with **deep Shopify involvement**.

GraphQL lets API consumers **describe exactly the shape of data they need**, in **one request**.

What used to be **several REST round trips** collapses into **one query**, which the server resolves efficiently.

```graphql
query {
  order(id: "gid://shopify/Order/12345") {
    name
    totalPriceSet { presentmentMoney { amount currencyCode } }
    lineItems(first: 10) {
      nodes { title quantity }
    }
  }
}
```

**The schema became documentation, and a contract.**

- Fields are **strongly typed**.
- **Deprecations** are visible **directly in the schema**, not buried in changelog prose.
- **Introspection** lets tools explore the API **without leaving the editor**.

## Migrating an ecosystem, not just an endpoint

**Building** a GraphQL API wasn't the hard part. Plenty of companies do that.

**The hard part** was migrating an **ecosystem** of independent, **third-party-owned** apps that depended on REST staying stable. Some hadn't been touched by their developers **in years**.

Shopify's approach was **gradual**:

1. **Introduce** GraphQL **alongside** REST.
2. Give it **years** to mature, and reach **feature parity**.
3. Only **then** begin **formally deprecating** REST endpoints, on a **calendar-based schedule**.

That gave developers a **long, clearly communicated runway**, instead of an abrupt cutover.

## What a mid-size team can borrow

Shopify had to move a **public ecosystem** of apps from REST to GraphQL, **without stranding partners**. That's harder than an internal rewrite.

A mid-size version:

- **overlap periods**,
- **partner previews**,
- a **translation layer**, so old REST shapes keep working while new fields live in GraphQL.

**Never strand the integration economy** that pays for your platform.

If you have **twenty internal clients**, and **no external apps**, a simpler **REST version bump** may be cheaper.

The transferable idea: **treat partner apps as first-class production**, with the same care as checkout.

## How API migrations go wrong

**Unenforceable sunsets.** A **sunset date** that legal sent, which engineering **couldn't enforce**, because a **top app** still used some private REST oddity. **Inventory those oddities first.**

**Unbounded queries.** GraphQL that exposes **unbounded** product connections.

A badly written app pages through with a **page size of 250**, plus **nested metafields**, and **your API becomes their database**.

**Query-cost analysis**, and **rate limits by calculated query cost**, are the Shopify-shaped fix.

**Versioning doesn't really go away.** **Versioning still exists in practice**: unstable versus stable APIs, and **deprecation headers clients ignore**.

**Measure, then act.** Borrow **telemetry** on deprecated-field usage, **by app ID**:

1. **email** the developer,
2. then **block**.

**Widened access.** **Auth scopes must be remapped carefully**, or you'll **widen access by accident** in the new graph.

## What to take away

- Over-fetching and under-fetching compound at scale. Measure how many round trips your API consumers actually need for common screens, not just per-endpoint latency.
- A strongly typed schema works as living documentation. Deprecations become visible in tooling, instead of hidden in release notes.
- When migrating a public API with third-party consumers, run the old and new systems in parallel for a long overlap before deprecating anything.
- Announce API sunsets on a fixed, published calendar, not an open-ended "eventually". Predictability matters more to integrators than speed.
