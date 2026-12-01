---
title: "InnoDB Clustered Indexes: Why the Primary Key Is the Table"
slug: "mysql-innodb-cluster-index-design"
description: "How InnoDB stores rows in primary-key order, what secondary indexes actually contain, and how a UUID PK becomes a random I/O tax."
publishedAt: "2026-08-04"
category: "Databases"
tags:
  - Databases
  - MySQL
  - InnoDB
  - Indexing
sources:
  - title: "InnoDB Clustered and Secondary Indexes"
    publisher: "MySQL Reference Manual"
    url: "https://dev.mysql.com/doc/refman/8.4/en/innodb-index-types.html"
  - title: "High Performance MySQL"
    author: "Baron Schwartz, Peter Zaitsev, Vadim Tkachenko"
    publisher: "O'Reilly"
    url: "https://www.oreilly.com/library/view/high-performance-mysql/9781449332471/"
---

MySQL's InnoDB engine stores data differently from Postgres, and the difference changes how you should design keys. Postgres keeps rows in a heap with indexes on the side. In InnoDB, the **primary key index *is* the table**: rows live in the leaf pages of a B+tree, sorted by primary key. This is called a **clustered index**.

So your choice of primary key decides where every new row physically lands:

- **Always increasing** (like an auto-increment number): new rows append at the right-hand end of the tree.
- **Random**, like a UUID v4: inserts scatter all over the tree, pages fragment, and the in-memory buffer pool thrashes.

## Every secondary index carries the primary key

In InnoDB, a secondary index (say, on `email`) stores the indexed column **plus the primary key**, which it uses to find the full row. There's no separate pointer to a heap.

Two consequences:

- Finding a row through a secondary index usually means two trips down two trees, unless the query can be answered from the index alone.
- A wide primary key costs you on **every** secondary index. Four secondary indexes on a table with a 36-byte UUID key store that 36 bytes four extra times.

```text
PRIMARY KEY (id)  -- clustered leaves = full rows
INDEX (email)     -- leaf: email + id
SELECT name FROM t WHERE email = ?  -- not covering; lookup id in clustered tree
```

So **covering indexes**, which contain every column a query needs, matter even more in InnoDB. `SELECT id FROM t WHERE email = ?` can be answered from the email index alone. `SELECT *` can't.

## Hidden keys and the NOT NULL habit

If you don't declare a primary key, InnoDB quietly creates a hidden 6-byte row id. That sounds convenient until you realise that replicas, online schema-change tools like pt-online-schema-change, and humans have no way to name a row. Always declare an explicit primary key, and prefer `NOT NULL`. In MySQL, nullable unique indexes have historically behaved surprisingly when several rows are NULL.

Always-increasing keys (`BIGINT AUTO_INCREMENT`, ULID, UUID v7) keep inserts landing on one leaf page. The downside is that, at extreme insert rates, everyone fights over that last page. That's a problem of success. Fix it with partitioning or similar tricks, not by switching to random keys as your first move.

Random keys spread inserts out and avoid that hotspot, but at the cost of page splits everywhere and worse locality for range scans. And if you always look rows up by a unique email anyway, you still pay for a random trip into the clustered index for the rest of the row.

## A design checklist

- Keep the primary key **small and stable**.
- Don't use a natural composite key like `(org_id, slug, created_at)` as the clustered key unless that really is how you scan the table in ranges. Those columns get copied into every secondary index.
- Add columns to secondary indexes so your busiest queries are covered, but don't try to cover `SELECT *`.
- `OPTIMIZE TABLE` rebuilds the whole clustered index. It's a heavy rewrite, not something like a vacuum you schedule casually.
- On write-heavy tables, keep an eye on fragmentation and on the change buffer used to maintain secondary indexes.

When someone proposes `UUID()` as the primary key "for distribution", ask whether they need ids that are unique across clients, or inserts that land close together. InnoDB turns that trade-off into a physical one. Postgres's heap can hide a poor primary key behind an index; InnoDB can't.

Read the InnoDB index chapter in the MySQL manual, then run `SHOW TABLE STATUS` and check `information_schema.innodb_indexes` on a table you regret. Those extra bytes in every secondary index are usually the primary key someone chose in week one.
