---
title: "JSON Columns: When Schemaless Inside SQL Makes Sense"
slug: "json-columns-when-schemaless-makes-sense"
description: "A practical look at JSON and JSONB columns: when they replace a schema migration, when they hide a design problem, and how to index them."
publishedAt: "2025-01-22"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - PostgreSQL
  - JSON
  - Schema Design
  - SQL
---

A JSON column feels like a way to skip the whole schema-migration conversation. Need a new field? Just add it to the payload: no `ALTER TABLE`, no coordinating deploys. That convenience is real.

It's also exactly how a JSONB column turns into a junk drawer. Eighteen months later someone needs to query a field that's sometimes a string, sometimes an array, and sometimes missing.

## Use JSONB, not JSON

Postgres has two JSON types, and the difference isn't a matter of taste:

- `json` stores the exact text you gave it, character for character, and re-parses it every time you read it.
- `jsonb` stores a parsed binary form. It's slightly slower to write but much faster to query, it can be indexed, and duplicate keys are removed.

Unless you really need to keep the exact formatting or key order, use `jsonb`. Plain `json` is close to a trap.

```sql
CREATE TABLE events (
    id bigint GENERATED ALWAYS AS IDENTITY,
    event_type text NOT NULL,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    metadata jsonb
);

-- Querying into the structure directly
SELECT id, metadata->>'user_agent' AS user_agent
FROM events
WHERE event_type = 'page_view'
  AND metadata @> '{"experiment": "checkout_v2"}';
```

## When JSONB helps, and when it's hiding a problem

### Good use: data that really varies

JSONB earns its place when the data really does vary, on purpose, not because the design was rushed. Some examples:

- Webhook payloads from different third-party services.
- Event tracking data where each event type has its own fields.
- Feature flags or user preferences with an open, growing set of keys.

In all of these, a column for every field would mean a migration for every new integration or flag, for data that's usually read as a whole rather than filtered field by field.

### Bad use: normal data hiding in a blob

The warning sign is a JSONB column whose keys are **stable and known**, and appear on every row. That isn't schemaless data. It's a table that hasn't been given proper columns yet.

If most of your queries contain `WHERE metadata->>'status' = ...`, that field wants to be a real column with a real index and a real type. Right now nothing guarantees it's actually a status string and not `null`, a number or a typo.

```sql
-- A sign the schema needs to change: a "hidden" required field
SELECT count(*) FROM events
WHERE metadata->>'status' IS NULL;  -- if this is always 0, it isn't optional
```

## Indexing JSONB properly

A **GIN** index makes "does this JSON contain that?" checks (`@>`) and "does this key exist?" checks (`?`) fast across whole documents:

```sql
CREATE INDEX idx_events_metadata ON events USING GIN (metadata);
```

For one particular field you query all the time, a B-tree index on just that path is often faster and smaller than a full GIN index. Needing one is also a strong hint that the field deserves to become a real column:

```sql
CREATE INDEX idx_events_experiment
ON events ((metadata->>'experiment'));
```

## A rule that holds up

Use JSONB for the part of your data that's truly open-ended. Use real columns for anything you'd mark `NOT NULL` if it weren't buried in a document. A mix is usually right: a few real columns for the fields every row has, plus one JSONB column for the genuinely variable extras. It isn't a choice between "fully relational" and "one big blob".

## A real way this goes wrong

User-defined custom fields go into a JSONB blob. Later the product team needs "all users whose custom country field is DE". The query is a full scan, plus a GIN index that's always slightly wrong, because some rows stored `"DE"` and others stored `{code: "de"}`. No constraints were ever applied.

A generated column or a real column would have been a one-line migration in week one. In year two it's a quarter-long project. The mistake was using "schemaless" as a way to put off decisions. Use JSON for truly irregular payloads you mostly fetch by id, and promote frequently queried keys to proper columns.

## When it's the wrong tool

Never put money, identities, or anything you join on inside a JSON column. It's the wrong default for a new CRUD app, and don't store your whole domain model as one document in Postgres because MongoDB came up in a talk. Use JSON when the shape is owned by a client or a vendor's payload that you can't normalise yet.
