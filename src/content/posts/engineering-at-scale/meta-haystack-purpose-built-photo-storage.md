---
title: "Haystack: Why Facebook Threw Out Filesystems for Photo Storage"
slug: "meta-haystack-purpose-built-photo-storage"
description: "How Facebook's Haystack replaced a filesystem-per-photo approach with a purpose-built object store to eliminate the metadata bottleneck of billions of images."
publishedAt: "2025-09-01"
updatedAt: "2026-09-16"
category: "Meta"
tags:
  - Engineering at Scale
  - Meta
  - Storage
  - Distributed Systems
sources:
  - title: "Finding a needle in Haystack: Facebook's photo storage"
    author: "Doug Beaver et al."
    publisher: "OSDI 2010"
    url: "https://research.facebook.com"
---

In the mid-2000s, Facebook stored photos the obvious way:

- on **NFS-mounted** commodity file servers,
- **one file per photo**,
- fronted by a caching tier, and a CDN for the popular ones.

That worked while photo volume was modest.

Then Facebook's user base and photo uploads exploded. Its own engineering writing describes growth into the **tens of billions of images**, each stored at several resolutions.

The straightforward approach started falling over for a specific, unglamorous reason: **metadata**.

## The metadata bottleneck

Traditional filesystems are built for **general-purpose** workloads:

- directories,
- permissions,
- arbitrary file sizes,
- frequent modification.

None of that is useful for photos, which are:

- **written once**,
- **read very often**,
- **never modified**.

But you pay for that generality anyway.

Each file on a typical filesystem carries enough metadata (inode information, directory entries) that **just reading a photo could need several disk I/O operations**, purely to resolve the filesystem metadata, before reading a single byte of the image.

**The long tail made caching useless.** At Facebook's scale, most photos were **long-tail** content. Not the handful of viral images cached everywhere, but billions of everyday photos that are still occasionally requested.

So the caching tier couldn't absorb the problem. Each of those long-tail reads paid **multiple disk seeks just for metadata**, and **disk seeks were the scarce resource**.

## Haystack's answer: fewer, bigger files

Facebook's fix, described in a 2010 engineering paper, was **Haystack**.

- Instead of **one filesystem file per photo**, Haystack packs **many photos into a small number of large physical files** (called haystacks).
- It keeps a **compact in-memory index** mapping each photo's ID to its **offset and size** within the right physical file.

**Reading a photo becomes one disk seek** to the right offset, because the metadata needed to find it lives **in memory**, not in an on-disk filesystem lookup.

It's a classic trade:

- **Give up** general-purpose file semantics you don't need (arbitrary edits, fine-grained permissions).
- **Gain** the removal of the metadata-lookup cost that generality was causing.

## Built-in redundancy, and simple operations

Haystack also built **replication and fault tolerance** into the design, instead of relying on the filesystem or a separate layer:

- Each photo is written to **several physical machines**.
- A lightweight **Haystack directory** service tracks which physical volume holds which photo, and routes requests.

**Photos are immutable** once written, so there's no need for complex locking or update coordination. The system only handles:

- **appends** of new photos,
- occasional **deletes**, handled as **tombstone markers** instead of reclaiming space immediately.

That massively simplifies operations, compared with a general read-write storage system.

## How blob stores that skip the filesystem go wrong

Haystack packed many photos into large files because filesystems choked on **billions of inodes and directory entries**.

Mid-size companies hit a milder version:

- **S3** is fine, until listing prefixes, tiny objects and request rates dominate the bill.
- **An NFS filer**, with one file per upload, falls over at a million assets.

Worth borrowing:

- **pack** small blobs together,
- keep a **compact index** from photo ID to offset,
- **never** use directory trees as a database.

**Hard-to-compact packing files.** Deletes punch holes, the volume stays large, and **rebuilds** take longer than the target for a CDN miss.

**Replication races.** Multi-data-centre replication of **immutable** blobs versus **mutable** metadata. Serving a photo from a cache that points at a volume that **hasn't replicated yet** produces broken images that look like application bugs.

Borrow **immutability**: a new upload gets a **new ID**. Old bytes stay until garbage collection, which first checks for references in the metadata store.

**Building Haystack when you don't need it.** Don't invent Haystack if object storage plus a CDN already meets your latency needs. **Do** build a metadata path that never has to **scan a bucket** to find a user's photos.

**Security on a shared disk.** **Encryption and access control** belong in the URL or token layer. A packed volume is a **shared disk**, and one leaked offset map exposes every photo on the spindle.

**Only measuring cache hits.** Measure GET latency on a **cache miss**, not just on a hit. Otherwise you'll ship a store that works in the office, and fails on its first big traffic spike.

## What to take away

- When a general-purpose storage layer's overhead comes from features your workload never uses (fine-grained metadata, arbitrary changes), a purpose-built format that drops those features can remove the overhead entirely, instead of optimizing around it.
- Keep the index from logical IDs to physical locations in memory, and pay a single disk seek only for the actual data. Worth considering whenever "metadata lookup before the real read" shows up in your latency profile.
- Data that's immutable once written (photos, event logs, backups) can usually be stored far more simply than general read-write data. Don't pay for update semantics you don't need.
- Batch many small objects into fewer large physical files, when the *number* of small objects, not the total bytes, is what's stressing your storage.
