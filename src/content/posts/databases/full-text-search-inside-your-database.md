---
title: "Full-Text Search Inside Your Database (Before You Reach for Elasticsearch)"
slug: "full-text-search-inside-your-database"
description: "How to use your database's built-in full-text search before reaching for a separate search cluster, and where it stops being enough."
publishedAt: "2025-02-07"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - PostgreSQL
  - Full-Text Search
  - Performance
  - SQL
---

Setting up an Elasticsearch cluster for a search box that handles a few queries a second is a common early decision that ages badly. It's one more service to run, one more pipeline keeping it in sync with your main database, and one more thing that can break. Postgres's built-in text search handles this well enough for a large share of real apps.

## `LIKE` isn't search

First, rule out `ILIKE '%term%'`. A wildcard at the start means a normal B-tree index can't be used, so every search scans the whole table. It also knows nothing about word forms, word boundaries or relevance: searching "running" won't find "run", and results come back in no useful order.

## How Postgres search actually works

Postgres turns text into a **`tsvector`**: a sorted list of normalised words (**lexemes**) with their positions. Words are cut down to their root ("running" becomes "run"). Your search terms are turned into a **`tsquery`** the same way, and the two are matched.

```sql
ALTER TABLE articles ADD COLUMN search_vector tsvector
    GENERATED ALWAYS AS (to_tsvector('english', title || ' ' || body)) STORED;

CREATE INDEX idx_articles_search ON articles USING GIN (search_vector);

SELECT id, title,
       ts_rank(search_vector, query) AS rank
FROM articles, to_tsquery('english', 'database & performance') AS query
WHERE search_vector @@ query
ORDER BY rank DESC
LIMIT 20;
```

The generated column keeps the search vector in step with the text automatically on every write. The **GIN** index makes the `@@` match fast even across millions of rows; this is a real index lookup, not a scan in disguise. `ts_rank` sorts by relevance out of the box, based on how often terms appear. If you weight your vectors, a match in the title can count more than a match in the body.

## Where it really runs out

Built-in search has real limits, and knowing them stops you over- or under-building:

- **No typo tolerance by default.** "postgre" won't match "postgres" unless you add the `pg_trgm` extension, which compares overlapping three-letter chunks.
- **No faceted search** or the heavy relevance tuning Elasticsearch's query language offers.
- **Search shares the database's resources.** Every search competes for the same CPU and disk as your app's writes, which matters once search becomes a big share of your traffic.

```sql
-- Typo tolerance via trigram similarity, a separate but complementary tool
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_articles_title_trgm ON articles USING GIN (title gin_trgm_ops);

SELECT title, similarity(title, 'postgre performance') AS sim
FROM articles
WHERE title % 'postgre performance'
ORDER BY sim DESC;
```

## A sensible rule

If search is a **supporting feature**, like filtering support tickets, searching your blog, or letting users find their own documents, Postgres full-text search plus `pg_trgm` covers most real needs. You skip a sync pipeline, and results always include data that was just written.

Reach for a dedicated search engine when search **is** the product: faceted navigation across dozens of filters, very fast responses at very high volume regardless of database load, or relevance tuning complex enough to justify running another system. Most apps never cross that line, even though their architecture diagram assumed they would from day one.

## A worked example

For a product catalogue of 200,000 rows, add a generated `tsvector` column with a GIN index, and query with `websearch_to_tsquery`, which understands search-box style input. Rank with `ts_rank`. Handle synonyms with a dictionary. For SKU codes, which the text parser tokenises badly, keep a simple `ILIKE` or exact-match fallback.

Check `EXPLAIN ANALYZE` to confirm the GIN index is being used.

## Common mistakes

- No index, so every search re-parses every row.
- Word stemming mangling SKU codes, or turning them into ignored "stop words".
- Using a different language setting for indexing and searching.
- Updating the `tsvector` from app code inconsistently.
- Ranking that ignores how recent a result is.
- Searching inside JSON blobs without extracting the text first.
- Building the vector from a column that mixes the title with raw HTML, so boilerplate dominates the ranking.
- Rebuilding the vector on every tiny save, blocking writers.
- `OR`-ing many terms without an index, so queries time out.
- Expecting Elasticsearch-style typo tolerance by default.

## When it's the wrong tool

At 100 million documents, with facets and per-user scoring, you want a search engine. The same goes for fuzzy search over logs, near-real-time search on a huge stream of new data, or many languages with different analysers. If "search" is really an exact id lookup, use the primary key, and don't use full-text search instead of a unique index on SKU. On the other end, Elasticsearch is the wrong first tool for 2,000 rows. Stay in the database while your content is modest and your queries are word search plus normal SQL filters.
