---
title: "Colossus: What Google Built After GFS Ran Out of Runway"
slug: "google-colossus-gfs-successor"
description: "Why Google's original GFS design hit a scaling wall and how its successor, Colossus, fixed the single-master bottleneck underneath nearly every Google product."
publishedAt: "2025-09-10"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - Distributed Systems
  - Storage
sources:
  - title: "The Google File System"
    author: "Sanjay Ghemawat, Howard Gobioff, Shun-Tak Leung"
    publisher: "SOSP 2003"
    url: "https://research.google/pubs/pub51/"
  - title: "Spanner: Google's Globally-Distributed Database"
    author: "James C. Corbett et al."
    publisher: "OSDI 2012"
    url: "https://research.google/pubs/pub39966/"
  - title: "Colossus under the hood: a peek into Google's scalable storage system"
    publisher: "Google Cloud Blog"
    url: "https://cloud.google.com/blog/products/storage-data-transfer/a-peek-behind-colossus-googles-file-system"
---

The original **Google File System (GFS)** was a genuine breakthrough. But its own success created the problem that eventually retired it.

GFS had a **single master**: one node holding all the filesystem metadata for a cluster. That was simple and effective while Google's storage was merely enormous.

By the mid-2000s, it was approaching **planetary**. And a single master, however well optimized, has a ceiling:

- how many metadata operations it can handle,
- how much memory it has to hold the namespace,
- how long failover takes.

All of these bottleneck on one machine.

Google needed a successor that kept GFS's core lessons (replication, tolerance of failing commodity hardware, huge sequential throughput), while removing that architectural ceiling. The successor was **Colossus**.

Unlike GFS, Bigtable and Spanner, Google **never published a dedicated academic paper** on Colossus. What's publicly known comes from conference talks, engineering blog posts, and references inside later papers like Spanner's.

## Distributing the metadata, not just the data

The headline change was splitting GFS's single master into a **distributed metadata layer**, sharded across many servers.

- **GFS** had already spread the actual file *data* across many chunkservers.
- **Colossus** extended the same idea to the *metadata* itself.

That removed the bottleneck that limited how many files, how much metadata, and how many operations per second a cluster could handle. A Colossus cluster could hold the metadata for an **entire data centre's storage**, instead of being capped by one machine's memory and CPU.

Colossus also moved to **smaller block sizes** than GFS's original 64 MB chunks.

GFS had been tuned heavily for Google's original crawl-and-index batch pipelines. By the Colossus era, storage had to serve everything from Gmail to YouTube to Google Cloud Storage's external customers, with far more varied file sizes and access patterns.

## The storage layer other papers assume

Colossus doesn't have its own famous paper. But it's the **storage substrate** referenced, often briefly, underneath systems that do:

- The **Spanner** paper describes Spanner running on a Colossus-based storage layer.
- Google Cloud's external storage products (**Google Cloud Storage**, and parts of **BigQuery**'s storage) are built on it too.

That says something about system design at Google's scale: **not every foundational piece of infrastructure gets a paper**.

Some of the most load-bearing systems are the ones nobody outside writes about in depth, because they succeeded at being **boring, reliable infrastructure**, rather than a novel research contribution.

## What broke as they scaled

**The master held everything in memory.** GFS's single master (SOSP 2003) kept the whole namespace in memory. When Google's file count and metadata operations outgrew one machine, failover time and RAM became the product.

**New workloads didn't fit.** Colossus distributed metadata, and shrank block sizes, because Gmail, YouTube and Google Cloud Storage weren't MapReduce-sized sequential writes.

The scaling lesson is sharp: **distributing the data but not the metadata only delays the wall**.

**Smaller blocks have a cost.** Smaller blocks help random I/O and small files. But they **increase the volume of metadata**, which is why metadata *had* to scale first.

**Old clients needed a migration path.** Clients and systems built around 64 MB chunks (Bigtable, MapReduce) needed a migration story, not a flag day.

## The same idea for a smaller team

- HDFS with **one NameNode** is GFS at home. A highly available NameNode, and later observer nodes, are the first Colossus-shaped step.
- Object stores hide all of this from you.
- If you run a custom filesystem, plan to **shard the metadata table** before celebrating petabytes of storage servers.
- Keep a compatibility layer for the old block size, until the last batch job that depends on it dies.

## What to take away

- A single coordinator that works today can become tomorrow's bottleneck. Design your metadata layer so it *can* be sharded later, even if you start centralized for simplicity.
- Revisit fixed tuning parameters (like GFS's 64 MB chunks) as your workload diversifies. What was optimal for the original use case may actively hurt newer ones.
- Not every critical system needs to be novel or paper-worthy. Sometimes the most valuable work is making foundational infrastructure boring and reliable enough that nobody has to think about it.
- When a successor replaces core infrastructure, plan for the systems built on the old one (GFS had Bigtable, MapReduce and more on top) to migrate gradually, not all at once.
- Infrastructure that quietly underlies many products deserves the same operational rigour as customer-facing systems, even without the visibility.
