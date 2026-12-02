---
title: "Lazy Loading Strategies Across the Stack"
slug: "lazy-loading-strategies-across-the-stack"
description: "Lazy loading isn't just deferred images. The same principle applies to JS bundles, database relations, and API responses, each with its own trade-offs."
publishedAt: "2025-02-10"
updatedAt: "2026-09-16"
category: "Performance"
tags:
  - Performance
  - Lazy Loading
  - Frontend
  - Backend
---

Most engineers first meet lazy loading through one example: images below the fold. That narrow picture undersells it.

The idea is always the same: **don't pay to load something until the moment you actually need it**. What changes from layer to layer is what "the cost" is, and what "the moment you need it" looks like.

## Front end: bundles and below-the-fold content

**Code splitting** is lazy loading for JavaScript itself. Instead of shipping one bundle with every route and feature, the first load ships only what the first screen needs, and the rest loads on demand.

```javascript
// Only fetched when the user actually navigates to /settings
const SettingsPage = lazy(() => import("./SettingsPage"));
```

Watch the loading state this creates. A lazy route that isn't prefetched shows a spinner on first visit, which is a bad trade if nearly everyone clicks through to it from the homepage. **Prefetching** on hover or when the browser is idle often gets you the smaller bundle without the visible delay.

**Images and iframes** are the familiar case, and they're largely solved now that `loading="lazy"` is a native HTML attribute; you no longer need a library and an IntersectionObserver. The remaining judgement call is what **not** to lazy-load. Anything above the fold, especially the likely Largest Contentful Paint element, should load eagerly. Lazy-loading your hero image is a common, avoidable way to make a page feel slower.

## Back end: related records

ORMs face the same choice between **eager** and **lazy** loading of related records.

An ORM that lazy-loads by default is convenient until it produces an N+1 pattern: loop over 100 orders, each fetching its line items separately, and one request becomes 101 database round trips.

```python
# N+1: one query per order to fetch line items
for order in orders:
    print(order.line_items)  # triggers a query each iteration

# Eager loading: one additional query, fetched up front
orders = Order.query.options(joinedload(Order.line_items)).all()
```

The opposite mistake is eager-loading everything by default, which puts the cost on every request whether it needs that data or not. Choose by how the data is used:

- eager-load relations you know the endpoint uses;
- lazy-load the ones it only sometimes needs;
- treat any lazy relation accessed inside a loop as a bug waiting for someone to profile it.

## API design: fields and pagination

Lazy loading also applies to API design, even though it's rarely called that.

A `GET /users/:id` that returns the user, their orders, each order's line items and each item's product eagerly loads everything any client could ever want, whether or not this client needs it.

- **Field selection** lets clients ask only for the relations they need.
- **Pagination** means never returning an unbounded list by default.

Both are lazy loading for response payloads instead of code or database rows.

## The general rule

At every layer, two questions decide whether lazy loading is right:

1. Is this genuinely **not needed** for a good share of requests?
2. Is loading it on demand (a spinner, an extra round trip, a cache miss) **cheaper** than always loading it up front?

If both answers are yes, lazy loading is close to free performance. If the thing is needed almost every time anyway, lazy loading just moves the cost later and adds a loading state on top.

## A real way this goes wrong

A site lazy-loads every image below the fold, including the hero, and its Largest Contentful Paint gets worse. The checkout module is lazy-loaded, so on a 3G connection the "Pay" button does nothing for 2 seconds. And the back end lazy-loads ORM relations inside a loop.

The mistake is treating lazy loading as a default instead of a trade-off. Load the critical path eagerly, and lazy-load the rest with a proper loading state.

## When it's the wrong tool

Never lazy-load the thing the user came to do. Don't split a 2 KB helper into its own chunk, creating a waterfall of requests. Use lazy loading for genuinely optional weight.
