---
title: "Earlybird: Real-Time Search Over Twitter's Firehose"
slug: "twitter-earlybird-real-time-search-firehose"
description: "How Twitter built Earlybird, a Lucene-based inverted index engineered to make freshly posted tweets searchable within seconds of being sent."
publishedAt: "2025-08-12"
updatedAt: "2026-09-16"
category: "Twitter"
tags:
  - Engineering at Scale
  - Twitter
  - Search
  - Real-Time Systems
---

Traditional web search engines assume:

- documents are **fairly static**,
- some **indexing delay** (minutes, hours, longer) is **acceptable**.

The **crawl → index → serve** pipeline was never designed to keep up with content that changes **second by second**.

**Twitter's search problem was the opposite.** Tweets had to become **searchable within seconds** of being posted.

A huge share of what people search on Twitter is happening **right now**:

- **breaking news**,
- **live events**,
- **real-time reactions**.

Results lagging by **minutes** would have **missed the whole point** of the product.

So Twitter built **Earlybird**: a search engine designed **from the ground up** around that real-time requirement, instead of bolting low latency onto a batch-oriented design.

## An inverted index built for constant ingestion

Earlybird was built on **Lucene**, the open-source information-retrieval library, but **heavily modified**.

**The data structure** is still an **inverted index**: a map from **terms** to the **tweets** containing them.

**The difference** is ingestion. Standard Lucene deployments rely on **batch-oriented segment merging**. Earlybird had to:

- **ingest new tweets continuously**, at **high volume**,
- while **serving live queries** against the same index,
- **without pausing** ingestion to reorganize,
- and **without serving stale results** during a merge.

**Using chronological order.** Incoming tweets arrive in **roughly chronological order**. Earlybird **exploited** that.

Indexes were organized so **recency-based retrieval** was **efficient by construction**. That's the **default and most common** mode for Twitter search, because most searches care mainly about **recent, relevant** tweets.

That avoided doing a **full relevance-ranked scan** and then **filtering by time** afterwards.

```
firehose of tweets --> real-time indexing (Earlybird) --> query --> recency + relevance ranked results
```

## Sharding a stream, not a static corpus

Like any large search engine, Earlybird **partitioned** its index across many machines.

**A corpus that keeps growing.** But the corpus was a **continuously growing stream**, not a fixed collection crawled periodically. So Twitter split the index:

- **by time**, so **recent** tweets could be searched **preferentially and efficiently**,
- **across machines** within each time range, to **distribute** ingestion and query load.

That let ingestion throughput and query throughput scale **somewhat independently**, instead of being bottlenecked by one monolithic index.

**Balancing relevance and recency.** Ranking at query time **combined relevance with recency**.

- Returning only the **most textually relevant** tweets from **months ago** would badly miss what users wanted.
- Returning only the **newest** matches, regardless of relevance or engagement, would surface **lots of noise**.

Balancing the two correctly, **fast enough for an interactive query**, was as much of the challenge as the indexing pipeline.

## Serving a firehose without falling behind

The underlying operational challenge: **sustaining ingestion** at the rate of Twitter's **full tweet volume**, **without indexing lag creeping in**.

Any backlog would **directly undermine the real-time promise**, which was the whole reason for building Earlybird instead of using an off-the-shelf engine.

So **ingestion throughput** was protected as jealously as **query latency**, with capacity planning and monitoring built around **both sides** of the system.

## How real-time search goes wrong

Earlybird indexed the **tweet firehose** in near real time, so search could see a **breaking word in seconds**, not after a **nightly Hadoop job**.

A mid-size version:

- a **nearline index** for documents that **must be findable now**,
- a **batch index** for everything else.

**Don't put every field of every row** into a real-time search cluster.

**Mapping explosions.** A **mapping explosion** (a **new nested field per client**) takes the cluster down **at ingest**. Use **schema-on-write**.

**Privacy updates that lag.** A **deleted or protected** tweet that **stays searchable**, because the real-time replica **lagged the protection bit**.

**Privacy updates must be a high-priority ingest path**, not eventual.

**Peak query meets peak ingest.** **Query load during a world event** is also the **ingest peak**.

- **Isolate** ingest from query.
- Have a query syntax that can **shed expensive operators**.

**Recency drowning relevance.** **Relevance for real-time search isn't the same as web search.** Recency can **dominate**, and hide better documents.

Borrow a **simple blending rule**, and a **kill switch to recency-only**.

**The same applies to Elasticsearch.** If you use **Elasticsearch**, the same lessons apply:

- **hot/warm tiers**,
- a **dedicated ingest pipeline**.

**Know what you may drop.** **Twitter could drop tweets. A regulated product may not.** Know which you are.

The firehose is an **availability** and a **moderation** problem as much as an information-retrieval one.

## What to take away

- If your product's core value depends on freshness, don't retrofit a batch-oriented system. Design the ingestion path around low latency from the start.
- Exploit natural ordering in your data (like roughly chronological arrival) in your index structure, instead of paying to re-derive it at query time.
- When two ranking signals both matter (here, relevance and recency), design the ranking function to balance them explicitly, instead of treating one as primary and bolting the other on as a filter.
- Treat ingestion throughput as a first-class metric alongside query latency. A search system that falls behind on indexing has failed, even if its queries are fast.
