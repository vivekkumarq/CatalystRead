---
title: "Why Uber Walked Away From Postgres"
slug: "uber-postgres-to-mysql-migration"
description: "The write amplification, replication, and connection-handling problems that pushed Uber off Postgres and onto a MySQL-based storage stack."
publishedAt: "2025-05-14"
updatedAt: "2026-09-16"
category: "Uber"
tags:
  - Engineering at Scale
  - Uber
  - Databases
  - MySQL
sources:
  - title: "Why Uber Engineering Switched from Postgres to MySQL"
    publisher: "Uber Engineering Blog"
    url: "https://www.uber.com/blog/engineering/"
---

Uber's earliest production database was **Postgres**, chosen the way most young startups choose: it was **familiar**, **capable**, and **good enough to launch with**.

A few years, and an **explosion of trip volume**, later, Uber's engineering team published one of the industry's **most discussed** migration stories: a move off Postgres, onto a **schema-on-top-of-MySQL** stack.

The post **ruffled feathers** in the Postgres community. Partly because Uber's reasoning was **specific to its own replication topology and write patterns**, not a blanket claim that MySQL is better.

Understanding **what actually went wrong** is more useful than the headline.

## Write amplification from indexing and MVCC

**How Postgres updates rows.** Postgres implements **MVCC** (multi-version concurrency control) by writing a **new row version** on every update.

By default, it also **touches every index** on the table when a row changes, even if the changed column **isn't indexed**. Each index needs a pointer to the **new row version**.

**Why that hurt Uber.** For **write-heavy** tables with several **secondary indexes** (common in a trip and dispatch data model), **one logical update** generated **disproportionate physical write volume**.

**How MySQL differs.** MySQL's **InnoDB** engine uses a **clustered primary-key index**, and updates secondary indexes **more narrowly**. For Uber's access patterns, that meant **markedly less write amplification**.

## Replication that didn't fit the failure model

**Physical replication.** At the time, Postgres replication was **physical**:

- it shipped **raw data-file changes** to replicas,
- replicas had to run **compatible binaries**,
- the stream carried **disk-level detail**, not **logical row changes**.

**What Uber needed.** Uber's operational needs included things like:

- running **different index sets** on replicas,
- taking a replica through **maintenance** without a **full resync**.

**Logical replication** (native to MySQL's **binlog**-based approach at the time) supported that flexibility **more naturally**.

Uber's engineers also found the **tooling and community experience** for diagnosing MySQL replication problems **more mature** at their scale.

## Connection handling under a stateless fleet

Uber's **stateless** application fleet meant **huge numbers** of processes **opening and closing** database connections **continuously**.

**Process-per-connection was expensive.** **Postgres uses one process per connection.**

- Each connection is a **full OS process**, with **real memory overhead**.
- Scaling connection counts needs a **separate pooler**, such as **PgBouncer**, in front of the database.

**MySQL handled churn more cheaply.** **MySQL uses one thread per connection**, which handled Uber's **connection churn** more cheaply out of the box. That mattered at the connection volumes Uber's fleet generated.

## The reaction, and the nuance that got lost

The original post drew **significant pushback** from the Postgres community. They pointed out, **correctly**, that:

- several of the issues had been **addressed**, or were **addressable** through **configuration**, **extensions**, or **newer Postgres versions**,
- **MySQL has its own well-known sharp edges**.

**Uber's engineers were fairly transparent:** this **wasn't** a claim that MySQL is categorically superior.

It was that MySQL's **specific behaviour** matched **their** replication topology, write patterns and connection model **better, at the time** they evaluated it.

The migration went on to underpin later Uber storage systems, including the **sharded-MySQL**-backed **Schemaless** datastore.

## How a database engine migration goes wrong

Uber's move away from Postgres was about **replication**, **failover**, and how the database behaved under **their write pattern**. Not a generic "MySQL is faster" slogan.

**Copying the destination, not the diagnosis.** Mid-size teams that copy **the destination** without copying **the diagnosis** get the worst of both: **a data move**, and **the original bottleneck**.

Borrow a **written list** of the Postgres behaviours that **actually page you**:

- **replica lag**,
- **vacuum**,
- **failover time**.

Then check whether a **version upgrade**, **connection pooling** or **partitioning** would remove them **first**.

**SQL dialect drift.** A **transaction isolation** assumption, a **CTE**, or a `RETURNING` clause that **silently changes meaning**.

**Dual-run a shadow MySQL** with **sampled queries**, and **diff the results**.

**Type differences.** **Sequences and ID generation**, **boolean types**, and how **`NULL` sorts**.

**Writes back to the old engine.** A **cutover** that moves the primaries, but leaves a **long-running analytics replica** on the old engine. Then a job **writes back**. **Freeze writes to the old side.**

**Taking a flame war as architecture.** Uber had a history of **custom patching**. You probably have **RDS**. **Don't take a blog flame war as architecture.**

**Rushing the migration.** If you **do** migrate, treat it as an **online dual-write program**, with a **rollback measured in hours**, not a weekend job.

**Borrow:** honesty about **why** the current engine fails, plus a **compatibility test suite**.

**Avoid:** rewriting the data layer as a **résumé event**, while the product still fits on **one well-run primary and two replicas**.

## What to take away

- Benchmark database write amplification against your actual index layout and update patterns, not generic vendor claims. The "same" workload can behave very differently on MVCC versus clustered-index engines.
- Match a database's replication model to your failure-recovery needs, not just its steady-state performance.
- Connection-handling cost scales differently across database engines. A stateless, high-churn application fleet has different needs from a few long-lived connections.
- Publish migration reasoning carefully. "This fitted our specific constraints" and "this technology is categorically better" read very differently, and usually only one is true.
- Revisit old infrastructure decisions periodically. Database engines evolve, and a trade-off that was decisive years ago may no longer hold.
