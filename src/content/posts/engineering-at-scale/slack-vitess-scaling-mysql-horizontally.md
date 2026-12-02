---
title: "How Slack Used Vitess to Scale MySQL Without Leaving SQL"
slug: "slack-vitess-scaling-mysql-horizontally"
description: "Why Slack adopted Vitess to shard MySQL horizontally at the connection-pooling and proxy layer instead of migrating off relational storage entirely."
publishedAt: "2025-07-05"
updatedAt: "2026-09-16"
category: "Slack"
tags:
  - Engineering at Scale
  - Slack
  - MySQL
  - Databases
---

Slack's core data (**channels, messages, users, workspaces**) lived in **MySQL** from early on.

MySQL's **relational model**, **transactional guarantees** and **mature tooling** served the product well through years of growth.

But eventually, every fast-growing company hits the same wall:

- **write throughput** and **storage** outgrow what a small number of large instances can handle,
- and **hand-rolled, application-level sharding** becomes a fragile, hard-to-evolve piece of infrastructure that **every engineer touching data** has to understand.

Slack's answer was to adopt **Vitess**: a database clustering system, originally built at **YouTube**, that lets you **shard MySQL horizontally**, while keeping the **SQL interface** applications already depend on.

## Sharding, without rewriting every query

Vitess sits **between applications and a fleet of MySQL instances**.

It presents what looks like **a single logical database**, while actually **routing queries** to the right physical shard behind the scenes.

- Applications keep speaking **standard SQL**, through what looks like a normal MySQL connection.
- **VTGate**, Vitess's proxy layer, works out which shard (or shards) a query needs to touch, based on the **sharding key**.
- **VTTablet** processes manage the actual MySQL instances underneath: **connection pooling**, **query rewriting**, and **health checking** per shard.

```
application --SQL--> VTGate (routing) --> VTTablet --> MySQL shard 1
                                       \-> VTTablet --> MySQL shard 2
                                       \-> VTTablet --> MySQL shard N
```

So Slack's application code **largely didn't need rewriting** to be shard-aware.

The complexity of "**which shard does this row live on?**" moved **out of application code**, and into Vitess's **routing layer**.

That layer could evolve the sharding scheme **independently** of any one application team's release cycle.

## Resharding without downtime

One of Vitess's most valuable capabilities, for a company whose workloads and data distribution keep shifting, is **live resharding**.

You can **split or merge shards** while the database **keeps serving production traffic**, without a maintenance window, or a painful manual data migration.

Vitess handles:

1. **copying** data to the new shard layout,
2. **keeping it in sync** with ongoing writes during the transition,
3. **cutting traffic over** incrementally.

That turned resharding from a **rare, high-risk, all-hands event** into a **routine operational tool** Slack could reach for as data distribution changed.

## Keeping the relational model where it earned its keep

Adopting Vitess reflected a **deliberate** choice to stay **relational**, instead of moving this data to a NoSQL store.

Slack's workspace and channel data genuinely benefited from **relational guarantees**:

- **transactions**,
- **joins**,
- a **mature query language** that many engineers already knew well.

Instead of **trading those properties away** to solve a scaling problem, Vitess let Slack **keep them**, and solve the scaling problem **at the infrastructure layer**.

So application teams didn't have to **relearn a new data-access paradigm**, just because the storage now spanned many physical shards.

## How Vitess in production goes wrong

Vitess lets you **keep MySQL semantics while sharding**.

It **doesn't** let you keep **every JOIN** and **every cross-shard transaction** you accidentally wrote.

**Scatter queries.** Lifting a Slack-like monolith onto Vitess **without a query inventory**, then watching **scatter queries** fan out to **every shard** on some search-ish endpoint.

A mid-size version:

- **EXPLAIN the top 50 queries**,
- add **shard-key predicates**,
- **ban unconstrained scatter** in CI, if you can parse your SQL.

**Plans that change on upgrade.** **VTGate query plans that change after a version upgrade.** A query that was **targeted** becomes **scatter**, and the primaries' CPUs melt. **Pin versions, and test.**

**Global uniqueness.** **Sequences and unique keys** that were **global** are now **per shard**.

Uniqueness of **channel names** or **emails** needs a **lookup shard**.

**Online resharding needs rehearsal.** **Online resharding at Slack's scale**: you must **dual-write**, or **copy with VReplication**, and switch traffic **without dropping** connection-related rows. **Rehearse on a shadow cluster.**

**VTGate as the hidden bottleneck.** **Connection pooling through VTGate** is a **new bottleneck** that looks like "MySQL is fine". **Watch VTGate's CPU.**

**Do you need it yet?** If you have **one primary**, and it **isn't dying**, you **don't need Vitess yet**. You need **indexes and replicas**.

Borrow Vitess's operational model (a **proxy that enforces sharding**) when the alternative is **manual application sharding** you'll get wrong.

**Vitess is a product you run**, not a flag on RDS.

## What to take away

- Before concluding you must abandon SQL to scale, check whether a horizontal sharding layer (Vitess, or similar) can get you the scale without giving up the relational model you actually rely on.
- Pushing sharding logic into an infrastructure layer, instead of application code, lets your sharding scheme evolve independently of every team's release cycle.
- Live resharding turns a rare, terrifying, high-risk event into a routine operational tool. Worth the upfront investment if you expect your data distribution to keep shifting.
- Don't trade away properties you're actually using (transactions, joins, a mature query language) just to solve a scaling problem that has other solutions.
