---
title: "Neo4j Property Graph Indexes: What RANGE, TEXT, and POINT Actually Buy"
slug: "neo4j-property-graph-indexes"
description: "Labels, relationship types, and property indexes: how Cypher plans stay cheap, and why a graph is not an excuse to skip data modeling."
publishedAt: "2026-08-14"
category: "Databases"
tags:
  - Databases
  - Neo4j
  - Graph
  - Indexing
sources:
  - title: "Indexes for search performance"
    publisher: "Neo4j Operations Manual"
    url: "https://neo4j.com/docs/operations-manual/current/performance/index-configuration/"
  - title: "Cypher query tuning"
    publisher: "Neo4j Cypher Manual"
    url: "https://neo4j.com/docs/cypher-manual/current/query-tuning/"
---

A **property graph** is made of nodes, relationships between them, labels on nodes (like `:User`), and key-value properties on both. Neo4j is built for this, but it will still scan everything if you treat it like a pile of documents.

Recent Neo4j versions have several named index types: **RANGE**, **TEXT**, **POINT** and **LOOKUP**. They exist so a Cypher query can start from a **small, known set of nodes** instead of walking the whole store.

## Start from a label plus a property, not the whole graph

The default **lookup** indexes let the planner find nodes by label and relationships by type. That's not enough for `MATCH (u:User {email: $e})`. For that you want a uniqueness constraint, or a RANGE or TEXT index, on `User(email)`. Without one, the planner may check every `:User` node.

You can index relationship properties too, but most models keep the attributes you query on nodes, and keep relationship types specific (`FOLLOWS` rather than a generic `RELATED`).

```cypher
CREATE CONSTRAINT user_email IF NOT EXISTS
FOR (u:User) REQUIRE u.email IS UNIQUE;

EXPLAIN MATCH (u:User {email: $e})-[:FRIEND]->(f)
RETURN f.name;
```

`EXPLAIN` and `PROFILE` show which you got. `NodeIndexSeek` means the index was used; `NodeByLabelScan` means every node with that label was checked, which is how "graphs are slow" stories begin.

## Dense nodes and supernodes

Indexes won't save you from a celebrity node with millions of relationships. Following `:FOLLOWS` out of such a hub means walking a huge chain of relationships; that's the **dense node** problem.

Modelling tricks help:

- Split relationships by type or date, like `FOLLOWS_2026`.
- Add intermediate nodes.
- Don't store the high-degree edge in the transactional graph at all.

Use the right index type for the job. TEXT indexes, and full-text indexes, are for searching text, not for exact matches on emails. POINT indexes are for location queries. Using RANGE for everything is simpler, until tokenisation matters.

## Transactions and consistency

Neo4j's clustered setup (Causal Clustering, and the architecture that replaced it) gives you causally consistent reads if you pass **bookmarks** between requests. Indexes update in the same transaction as the node, so you should never see a committed node missing from a unique index.

What you **will** see are planner surprises after adding an index: a new constraint can change the plan of a query that used to work fine. Treat indexes as schema, and review them like migrations.

Don't index every property "just in case". Extra writes and storage size are real costs. Index the conditions your top queries use, plus the uniqueness rules your domain actually requires.

## When a graph is the right tool

Graphs shine when **the relationships are the data**: variable-length paths, pattern matching, spotting fraud rings. If every query is `WHERE id = ?` with no path to follow, a relational primary key lookup is simpler. If every query filters an unindexed property across a whole label, you've built a slower Postgres.

Read the operations manual on index types, then `PROFILE` the five Cypher queries that run most in production. The first step in each plan tells you almost everything.
