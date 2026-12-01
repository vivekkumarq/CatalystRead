---
title: "Snowflake Time Travel and Zero-Copy Clones, for People Who Pay for Storage"
slug: "snowflake-time-travel-and-zero-copy-clones"
description: "How micro-partitions make undrop, time travel, and clone cheap at first, and why Fail-safe plus retained history still shows up on the bill."
publishedAt: "2026-08-10"
category: "Databases"
tags:
  - Databases
  - Snowflake
  - Data Warehousing
  - Storage
sources:
  - title: "Understanding & Using Time Travel"
    publisher: "Snowflake Documentation"
    url: "https://docs.snowflake.com/en/user-guide/data-time-travel"
  - title: "Cloning Considerations"
    publisher: "Snowflake Documentation"
    url: "https://docs.snowflake.com/en/user-guide/object-clone"
---

Snowflake stores tables as **micro-partitions** that are never changed once written. A write creates new partitions instead of overwriting old bytes.

That one design choice is why two handy features exist as plain SQL rather than a weekend restore project:

- **Time Travel**: query a table as it was at an earlier moment, with `AT` or `BEFORE` a timestamp or statement id.
- **Zero-copy clones**: `CREATE TABLE … CLONE`.

It's also why storage bills confuse teams who think "clone" means "free forever".

## Time Travel means keeping old partitions around

For a set retention period (often 1 day by default, and up to 90 days for some objects on enterprise editions), Snowflake keeps the partitions needed to rebuild older versions of a table. `UNDROP`, which brings back a dropped table, uses the same machinery.

After Time Travel expires there's a further period called **Fail-safe**, for Snowflake-managed storage. During it, only Snowflake support can recover data. You can't query it with `AT`, but you still pay for the storage.

```sql
SELECT * FROM orders AT (TIMESTAMP => '2026-08-10 12:00:00'::TIMESTAMP);
CREATE TABLE orders_dev CLONE orders;
```

A clone copies **pointers**, not data, when you create it, which is why it's instant. But as `orders` and `orders_dev` change independently, each keeps partitions the other no longer uses. A clone gets expensive when both sides keep changing. A nightly clone of a 200 TB table that QA then rewrites isn't a free trick; it's a second table whose storage cost just arrives later.

## What it's not for

Time Travel isn't change data capture for your applications. Use it for recovery, for answering "what did this table look like then?", and for spinning up environments. If you need to process changes as they happen, use streams and tasks, or an external log.

It also doesn't replace access control. A clone copies the structure, but you still have to manage who can read personal data in the copy.

**Transient** and **temporary** tables have a shorter Fail-safe, or none at all. They exist so you don't pay disaster-recovery storage for scratch data. Teams that make every ETL landing table permanent with 90-day Time Travel end up with a warehouse-sized version of git history they never wanted.

## Good operating habits

- Set Time Travel **high** on important "gold" tables you'd lose sleep over restoring.
- Set it **low** on raw dumps.
- Clone for CI and developer sandboxes, then drop the clones.
- Watch `TABLE_STORAGE_METRICS` (or the account usage views) for `TIME_TRAVEL_BYTES` and `FAILSAFE_BYTES`, not just active bytes.
- Remember that a `MERGE` or large `UPDATE` that rewrites every partition keeps the old ones until retention runs out. A big update is a storage event.

Cross-cloud and replication features copy data in their own ways, so don't assume a clone in one account is a disaster-recovery plan.

Snowflake's own page on cloning considerations is honest about the limits: unique keys, sequences, stages and pipes don't all clone the way a new engineer would hope. Read it before scripting `CLONE DATABASE` as your onboarding process.

Time Travel is a gift that comes from never changing partitions. Treat retention as a product decision with someone owning the budget, not a default left at maximum because "storage is cheap". In a warehouse, storage is a line item that grows with every rewrite you forgot to expire.
