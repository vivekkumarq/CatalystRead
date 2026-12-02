---
title: "Photon: Vectorized Execution for the Lakehouse CPU"
slug: "databricks-photon-vectorized-query-engine"
description: "Databricks built Photon as a native, vectorized engine so SQL and Spark workloads could leave interpreted row-at-a-time execution on the table."
publishedAt: "2026-10-07"
updatedAt: "2026-10-07"
category: "Databricks"
tags:
  - Engineering at Scale
  - Databricks
  - Query Engines
  - Performance
sources:
  - title: "Photon: A Fast Query Engine for Lakehouse Systems"
    author: "Behm et al."
    publisher: "SIGMOD 2022"
    url: "https://dl.acm.org/doi/10.1145/3514221.3526054"
  - title: "Announcing Photon"
    publisher: "Databricks Blog"
    url: "https://www.databricks.com/blog/2021/06/17/announcing-photon-next-generation-query-engine-on-the-databricks-lakehouse-platform.html"
---

Spark's original execution model was built for **flexibility**:

- operators running on the JVM,
- code generation, in later Tungsten releases,
- a runtime that could host arbitrary user-defined functions (UDFs).

Flexibility has a tax. Processing one row at a time, virtual function calls, and poor use of SIMD leave much of a modern CPU idle when the job is SQL over Parquet or Delta.

**Photon**, Databricks' engine described at SIGMOD 2022, is a **vectorized execution runtime written in C++** that plugs into the lakehouse query planner.

**Batches of column values** move through operators designed like a database's, not like a generic RDD `map`.

The pitch: more speed on the **same data files** customers already store, without a second copy in a proprietary warehouse format.

## Vectors, not rows, and native memory

**Vectorized engines** process thousands of values per operator call. That spreads out the cost of each call, and lets the CPU use SIMD instructions.

Photon takes that textbook approach (from MonetDB/X100 and Arrow-style batches), and engineers it around Spark's realities:

- nullable columns,
- nested types,
- the need to **fall back** to Spark when a UDF or an unsupported expression appears.

The SIGMOD paper is explicit about **adaptive execution**: run Photon where it can, and Spark where it must, within one query.

That hybrid is the product requirement. A pure rewrite that banned Python UDFs would never migrate the existing customers.

**Native code brings a different failure mode.** A crash in Photon kills the process. It isn't a caught JVM exception in one task.

So Databricks has to treat the engine like a database kernel:

- fuzz-test expressions,
- bound memory,
- isolate failures.

**Matching Parquet's encodings matters.** Columnar layouts that match Parquet's encodings (dictionary, run-length) avoid decoding into rows and back. That conversion is where much of lake query time actually goes.

**Predicate pushdown** and **late materialization** (only decode the columns you need, after filters run) matter as much as "we wrote it in C++".

## Compatibility is the real benchmark

TPC-DS numbers sell engines. Customer queries keep them.

Photon had to match Spark SQL's semantics exactly:

- nulls,
- ANSI versus non-ANSI modes,
- floating point,
- timestamps,
- the long tail of Spark functions.

Any discrepancy is a **silent correctness incident** in someone's finance pipeline. So the engineering programme is as much a **test corpus** as a kernel.

Photon is a **CPU** engine. Databricks later added other accelerators. But the lesson from Photon is that the first huge win came from using the chip you've already paid for, correctly.

**Shuffle and I/O still dominate many jobs.** A faster filter doesn't help if you scan a badly clustered 100 TB table.

Photon is paired with Delta's data layout (Z-ordering, and later clustering), because the engine and the table format share a planner.

Smaller teams can't drop Photon in-house. But they can copy the **priority order**:

1. file layout and predicate pushdown,
2. then a columnar runtime,
3. then micro-optimizations.

Rewriting a pipeline in a new language, without fixing tiny files, is how "vectorized" demos fail in production.

## What to take away

- Execute columnar batches with SIMD-friendly operators. Row-at-a-time interpreters waste lakehouse hardware.
- Keep a fallback path for UDFs and unusual types. Hybrid engines ship. Purist engines stall migrations.
- Treat native query kernels as crash domains: fuzz them, bound their memory, and test SQL semantics against a huge corpus.
- Decode only the columns you need, after predicates. Scan cost still beats CPU cleverness on real tables.
- Fix file layout and clustering before betting the budget on a new runtime.
