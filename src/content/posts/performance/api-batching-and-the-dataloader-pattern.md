---
title: "API Batching and the DataLoader Pattern"
slug: "api-batching-and-the-dataloader-pattern"
description: "How request batching and the DataLoader pattern eliminate N+1 query storms in APIs, with a look at when batching helps and when it just adds latency."
publishedAt: "2025-10-30"
updatedAt: "2026-09-16"
category: "Performance"
tags:
  - Performance
  - Backend Engineering
  - API Design
  - Databases
---

N+1 query problems tend to hide until real production load exposes them.

Picture a GraphQL resolver that fetches a list of orders, then loops over each order to fetch its customer. It looks perfectly reasonable in code review, and it's a disaster under real traffic: one API call quietly becomes 101 database round trips. **Batching** collapses those round trips back into something the database and network can handle.

## Why N+1 is so easy to write

Resolver-based APIs and ORMs make N+1 easy to write by accident, because each fetch looks correct on its own. A resolver for `order.customer` that runs `SELECT * FROM customers WHERE id = ?` is fine by itself.

The problem only appears when it runs once per order in a list. Nobody notices until the list grows from 10 items in a demo to 500 in production, and an endpoint that took 40 ms starts taking four seconds.

The fix isn't to stop using resolvers or ORMs. It's to **delay** the fetches slightly and **batch** them before they hit the database.

## The DataLoader pattern

**DataLoader**, originally built at Facebook for GraphQL, solves this with two ideas: batching and per-request caching.

Instead of running a fetch immediately, each call registers a key and gets back a promise. DataLoader collects every key requested within the same tick of the event loop, then makes **one** batched fetch for all of them.

```javascript
const customerLoader = new DataLoader(async (customerIds) => {
  const customers = await db.query(
    'SELECT * FROM customers WHERE id = ANY($1)',
    [customerIds]
  );
  const byId = new Map(customers.map(c => [c.id, c]));
  return customerIds.map(id => byId.get(id) ?? null);
});

// Each call below queues a key; DataLoader batches them into one query
const results = await Promise.all(
  orders.map(order => customerLoader.load(order.customerId))
);
```

The batch function **must** return results in the same order as the keys it was given. That's the contract DataLoader relies on to hand each result to the right caller.

The per-request cache means that calling `.load(5)` twice in the same request returns the same promise instead of running a second query. That matters when the same record appears in several places in one response.

## Batching beyond GraphQL

The same idea works elsewhere:

- **REST APIs** can offer batch endpoints, like `POST /customers/batch` with a list of ids, so clients don't fire N separate requests.
- **Service-to-service calls** benefit too. A service that needs prices for 50 SKUs should call a batch pricing endpoint once, not make 50 network calls in a loop.

## When batching isn't the answer

Batching adds a tiny delay to the fastest single requests, because it waits to collect a batch. For latency-critical lookups of a single item, where there's rarely anything to batch, that wait doesn't pay off.

Batching also assumes the downstream system handles bulk requests better. Some legacy APIs, or badly indexed tables, are no faster with a batch than with N separate queries. Then you've added complexity for nothing.

The real sign you need batching is the same expensive operation running many times with different keys inside one logical request. Profile before adding DataLoader everywhere. Add it where query counts actually climb with data volume, and measure the **number of queries** before and after, not just response time. A drop in query count is the clearest sign the fix is working.

## A real way this goes wrong

A GraphQL page triggers 200 resolvers, each hitting the database. A DataLoader is added, but its cache key is only the record id, ignoring the viewer's permissions, so batching leaks a private row to another user. Another loader has no maximum batch size and builds a 10,000-id `IN` list that times out. A third caches a record that changes for 5 minutes.

The fixes: include the tenant and permissions in the key, cap batch sizes, and don't cache what you can't invalidate.

## When DataLoader is the wrong tool

If one SQL join would do the job, write the join. DataLoader won't fix N+1 calls to a remote API that has no batch endpoint. And don't batch writes that must be independent transactions. DataLoader is for combining identical reads within a single request.
