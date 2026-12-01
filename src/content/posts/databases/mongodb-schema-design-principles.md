---
title: "MongoDB Schema Design Principles That Hold Up in Production"
slug: "mongodb-schema-design-principles"
description: "Schema design principles for MongoDB that hold up under real query patterns, not just the ones that look clean in a demo."
publishedAt: "2025-07-10"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - MongoDB
  - Schema Design
  - NoSQL
  - Data Modeling
---

"Schemaless" is the word that gets MongoDB adopted, and the word that gets it blamed for a mess two years later. MongoDB doesn't remove the need to design your schema. It changes the question from "what do the rules allow?" to "what does my application actually read?" That's a different design process, not the absence of one.

## Design around how data is read, not around things

In a relational database you usually model the things first (posts, comments, users) and how they relate, then write queries against that. In MongoDB you work backwards from the query: what does the app fetch together, how often, and in what shape?

A blog post and its comments show the difference. Relationally, comments naturally live in their own table with a foreign key. In MongoDB, if comments are always shown with their post and there aren't too many, putting them inside the post document (**embedding**) means one read instead of two.

```javascript
// Embedded: one read gets the post and its comments together
db.posts.insertOne({
  title: "Understanding Replication Lag",
  body: "...",
  comments: [
    { author: "ava", text: "Great writeup", createdAt: ISODate("2025-06-01") },
    { author: "raj", text: "Clarified a lot, thanks", createdAt: ISODate("2025-06-02") }
  ]
});
```

The relational version of the same read is a join:

```sql
-- What the same "post with its comments" read looks like relationally —
-- correct, and an extra round trip MongoDB's embedding avoids
SELECT p.title, p.body, c.author, c.text, c.created_at
FROM posts p
LEFT JOIN comments c ON c.post_id = p.id
WHERE p.id = 42
ORDER BY c.created_at;
```

## Embed or reference? Three questions

1. **How big can the embedded list get?**
2. **Is the embedded data ever read or updated on its own,** without its parent?
3. **Does more than one parent need the same data?**

A product's reviews can run into thousands. That pushes towards MongoDB's 16 MB document limit and makes every update slower as the array grows, so store reviews separately and **reference** them.

A shipping address inside each order is different, and here copying is the right call. Changing a customer's address shouldn't change past orders; an old order should show where it was actually shipped.

```javascript
// Referenced: comments live in their own collection once the post
// has enough of them that embedding would bloat every post read
db.comments.insertOne({
  postId: ObjectId("665f1a2b3c4d5e6f7a8b9c0d"),
  author: "ava",
  text: "Great writeup",
  createdAt: ISODate("2025-06-01")
});
db.comments.createIndex({ postId: 1 });
```

### The mistake that looks like a feature: arrays that never stop growing

An array that grows forever, like "add every event this user triggers to their user document", is the single most common MongoDB design mistake. It feels convenient early on: one document, one read. Later, documents approach the 16 MB limit, every update rewrites the whole document on disk, and indexes slow down as arrays grow.

The fix is the one relational design already knows. Once a list of related items has no upper bound, give it its own collection with a reference back to the parent.

## Indexes matter just as much as in SQL

No schema doesn't mean no query planning. MongoDB has its own `explain()`, its own B-tree-style indexes, and the same basic rule: a query without a matching index scans the whole collection.

```javascript
db.orders.createIndex({ customerId: 1, createdAt: -1 });
db.orders.find({ customerId: 42 }).sort({ createdAt: -1 }).explain("executionStats");
```

Field order in a compound index matters exactly as it does in SQL. This index serves `{customerId: 42}` on its own, and `{customerId: 42, createdAt: ...}` together, but not a query on `createdAt` alone.

## The real principle

Use MongoDB's flexibility to match each document's shape to how it's read, not as permission to skip design. Teams that get burned let the schema grow by accident from whatever got inserted first. Teams that do well design document shapes as carefully as a relational schema; they just optimise for how data is accessed instead of for normalisation.

## A real way this goes wrong

An orders collection embeds an ever-growing history of line items. Documents grow past 16 MB, every update rewrites the whole blob, and adding one item becomes a heavy write.

Another team goes the other way: references everything, then fetches related data one query at a time in the app (the N+1 problem) without planning `$lookup` joins. A third shards on `createdAt`, so every new insert hits the same chunk.

The mistake each time is treating embed-versus-reference as a belief rather than a question of how big things grow. Cap your arrays, choose a shard key that spreads writes, and design for the queries you actually run.

## When it's the wrong tool

MongoDB is the wrong choice if you need multi-document transactions everywhere and are really wishing it were Postgres. If a spreadsheet is the product, document modelling won't help. Don't copy a user's name into five places with no plan for updating it. Use MongoDB when the document really is how the data is read, and you can live with its limits on transactions and joins.
