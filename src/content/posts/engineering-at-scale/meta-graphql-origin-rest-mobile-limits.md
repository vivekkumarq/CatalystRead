---
title: "Why REST Stopped Working for Facebook's Mobile Apps"
slug: "meta-graphql-origin-rest-mobile-limits"
description: "How Facebook's 2012 mobile rewrite exposed REST's limits and led to GraphQL, a query language built around what the client actually needs."
publishedAt: "2025-12-02"
updatedAt: "2026-09-16"
category: "Meta"
tags:
  - Engineering at Scale
  - Meta
  - GraphQL
  - Mobile
sources:
  - title: "GraphQL: A data query language"
    author: "Lee Byron"
    publisher: "Facebook Engineering"
    url: "https://engineering.fb.com"
---

In 2012, Facebook pushed hard on mobile. That push was famously accompanied by Mark Zuckerberg's admission that betting on HTML5 for the mobile app had been a mistake.

It forced a **rewrite of the News Feed as a native app**. And that rewrite ran straight into a **data-fetching problem** that REST, as Facebook was using it, wasn't built to solve well:

- A single feed screen needed data shaped **very differently** from what the existing REST endpoints returned.
- **Mobile networks** made every extra round trip expensive, in a way that hadn't mattered as much on the web.

## The REST endpoint explosion

With REST, a resource-oriented endpoint like `/posts/123` usually returns a **fixed shape**: the full post object, or close to it, whether or not the client needs every field.

A News Feed screen shows posts, authors, comment previews and like counts. That meant either:

- making **several separate REST calls** and stitching them together, or
- asking backend teams to build and maintain increasingly specific, **feed-shaped endpoints** that mixed several resources together.

Over time, the second path produces a **sprawl** of narrow, single-purpose endpoints:

- each tightly coupled to one screen's needs,
- expensive to maintain,
- awkward to reuse when the next screen needs a slightly different combination of the same data.

## Let the client describe the shape it needs

Facebook's answer, developed internally from around 2012 and open-sourced in 2015, was **GraphQL**.

Instead of the server dictating the response shape per endpoint:

1. The **client sends a query**, describing exactly which fields and nested relationships it needs.
2. The **server returns exactly that shape**. No more, no less.

A single request could ask for:

- a post's text,
- its author's name and profile photo,
- the first three comments, with *their* authors,

all in **one round trip**, without the backend team having pre-built an endpoint for that exact combination.

That attacked the two costs that mattered most on mobile:

- the **number of round trips** (collapsed to one),
- the **amount of data transferred** (only the requested fields, not the whole object).

## A typed schema as the contract

GraphQL's other core piece is a **strongly typed schema**, describing every object, field and relationship the API exposes.

That gave Facebook's client and server teams a **shared, machine-checkable contract**:

- Client code could be **validated against the schema at build time**, catching a broken query before it ever reached production.
- Tooling could **auto-generate** documentation and client code from the same schema.

That schema-first discipline turned out to matter as much for **collaboration between many teams** as the flexible querying did for mobile efficiency.

## How GraphQL goes wrong at the edge

GraphQL fixed Facebook's mobile problems: **over-fetching** REST resources, and **under-fetching** nested graphs.

**Unbounded queries.** A client asks for friends of friends of comments of likes, and the gateway faithfully walks the graph until a database, or the phone's battery, gives up.

Mid-size teams should borrow:

- **persisted queries**,
- **depth limits**,
- **per-field cost**,

not an open playground that looks like the GraphiQL tutorial.

**The N+1 resolver.** Each field looks cheap in traces, until a list of 50 posts each triggers its own user fetch.

**DataLoader-style batching** is mandatory. And it still fails if batch keys explode past the cache, or if authorization differs per node, so you can't blindly fetch a page of rows.

**Schema ownership.** Facebook could treat the graph as one product. A mid-size organization with twenty teams will ship **breaking changes to a field's meaning** without a version, because "GraphQL is versionless".

Use **additive** fields, **deprecation**, and a **schema review** at the gateway.

**Caching.** Caching is harder than with REST URLs. POST bodies and authorization headers mean a naive CDN will either cache too little, or cache **User A's feed as User B's**.

Borrow **GET-safe persisted query hashes**, for **public content only**.

**Mobile still wins with one round trip.** But the server must budget that one round trip as carefully as it would a REST fan-out.

## What to take away

- If your API is sprouting many narrow, screen-specific endpoints, your data-fetching model doesn't match what clients actually need. Letting clients specify the shape can be cheaper than maintaining that sprawl.
- Round trips cost disproportionately more on mobile networks than on the web. When optimizing a mobile API, collapsing several calls into one matters more than web experience suggests.
- A typed schema as the client-server contract catches integration bugs at build time instead of in production, and gives you auto-generated docs and tooling almost for free.
- GraphQL isn't free. It moves complexity into query planning and resolver performance on the server. Adopt it because your fetching patterns genuinely need flexibility, not by default.
