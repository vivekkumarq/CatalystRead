---
title: "Search Infrastructure at Airbnb Scale: Elasticsearch and Geo Queries"
slug: "airbnb-search-infrastructure-elasticsearch-geo-scale"
description: "Ranking gets the attention, but Airbnb's search infrastructure has to first find every listing that could plausibly match a map, dates, and filters, fast."
publishedAt: "2026-04-30"
updatedAt: "2026-09-16"
category: "Airbnb"
tags:
  - Engineering at Scale
  - Airbnb
  - Search
  - Elasticsearch
sources:
  - title: "Airbnb Engineering & Data Science"
    publisher: "Airbnb"
    url: "https://medium.com/airbnb-engineering"
  - title: "Elasticsearch: The Definitive Guide"
    publisher: "Elastic"
    url: "https://www.elastic.co"
---

Before Airbnb's ranking model can decide which listings a guest should see first, something has to answer a more basic question, fast: **which listings even qualify?**

That depends on the map area, the dates, the number of guests, and a growing list of filters like amenities or instant book.

At Airbnb's scale, that retrieval step:

- runs against millions of listings,
- has to reflect availability changes within minutes,
- has to respond in the time it takes a map to pan.

That's the problem Airbnb's search infrastructure, built largely on **Elasticsearch**, exists to solve.

## Retrieval comes before ranking

Search at this scale is really two problems stacked on top of each other:

1. **Retrieval:** cheaply narrow millions of listings down to the thousands that could plausibly match. They must be inside the map view, available on the requested dates, and pass hard filters like guest capacity.
2. **Ranking:** only then apply the more expensive ranking model, to order that smaller set.

Running a full ranking pass over every listing in a market, for every search, would be far too slow and costly at Airbnb's volume.

Elasticsearch, built on Apache Lucene's **inverted index**, is well suited to the narrowing step. It's designed to answer exactly this kind of multi-filter query (geographic bounds, date availability, and keyword or amenity filters together) very quickly, across large sets of documents.

## Geographic queries are a first-class problem

A large share of Airbnb searches are spatial:

- A guest drags or zooms the map, and expects results to update to whatever's in view.
- A guest searches a neighbourhood name, and expects listings actually inside it, not just inside a circle around a point that spills into the wrong district.

Elasticsearch's geospatial queries (bounding boxes, distance queries, and **polygons** for irregular boundaries like neighbourhoods or cities) answer "what's in this exact area?" efficiently.

The alternative, fetching a larger result set and filtering it in application code afterwards, wouldn't scale at the same query volume.

## Keeping the index fresh under constant change

Listing availability changes all the time. A listing can be booked, blocked on the host's calendar, or have its price changed at any moment.

Search results have to reflect that almost in real time. Otherwise guests find, and try to book, listings that aren't actually available.

That puts real engineering weight on the **indexing pipeline**. Changes to availability, pricing and content have to flow from Airbnb's main data stores into the search index quickly and reliably, without falling behind during peak traffic or a large batch of calendar updates.

Balancing freshness against the cost of constant re-indexing at this scale is an ongoing tuning problem, not a solved one.

## What broke as they scaled

**Elasticsearch is great at filters and map boxes, and a poor primary calendar.**

Availability at Airbnb is a sparse, fast-changing structure: nights booked, nights blocked, minimum and maximum stays, cut-off times.

- Encode every night as a field on each listing document, and documents explode. Re-indexing a popular market after a weekend of bookings saturates the cluster.
- Under-encode availability, and retrieval returns listings that then fail at booking.

That second case is the classic **"ghost inventory"** problem, which teaches users to distrust search.

**Cluster layout also bites.** A single index for the whole world looks simple, until heap pressure, garbage collection and unbalanced shards from a few dense cities take over.

Geo queries over large areas (a map dragged over a dense downtown) can pull huge candidate sets before ranking even starts.

So Airbnb's search stack treats retrieval as a **budgeted stage**:

1. Constrain the viewport.
2. Apply hard filters first.
3. Only then spend CPU on ranking features.

Replica and refresh settings become product decisions. A one-second refresh gives freshness, and also costs indexing load.

**Partial updates** are another detail that matters. Price and calendar change far more often than a listing's title. Whether you update in place or rewrite whole documents, and whether pricing lives in a separate store checked after retrieval, decides whether your search cluster is a search engine or an accidental system of record.

## The same idea for a smaller team

- Keep an inverted index for fields people combine in queries: location, capacity, amenities.
- Keep availability in a store designed for date ranges. If your catalogue is small, do a cheap geographic retrieval, then filter the candidates by availability.
- When the catalogue is large, precompute a compact availability encoding (for example, a bitset per listing for a rolling window of dates). Accept that far-future calendars are approximate until the user commits to dates.
- Measure your ghost-inventory rate as a first-class service metric, not just slowest-query latency.

## What to take away

- Separate cheap retrieval from expensive ranking as two distinct stages. Narrowing the candidates quickly with an index, before running the costly model, is usually the only way to stay both scalable and fast.
- If your product has a map, use the search engine's built-in geographic queries rather than filtering a list of coordinates in application code. At scale, the performance difference is big.
- Index freshness is a product-quality issue, not just an infrastructure metric. A stale index quietly erodes trust the moment someone acts on a result that's no longer true.
- Budget engineering time for the indexing pipeline as seriously as for the query path. A search system is only as good as how quickly data changes reach the index.
