---
title: "Cheaper Than Triple Replication: Erasure Coding in Windows Azure Storage"
slug: "microsoft-azure-storage-erasure-coding-durability"
description: "How Microsoft replaced three full copies of blob data with a local reconstruction code that keeps durability high without tripling disk."
publishedAt: "2026-09-21"
updatedAt: "2026-09-21"
category: "Microsoft"
tags:
  - Engineering at Scale
  - Microsoft
  - Storage
  - Reliability
sources:
  - title: "Erasure Coding in Windows Azure Storage"
    author: "Cheng Huang et al."
    publisher: "USENIX ATC 2012"
    url: "https://www.usenix.org/conference/atc12/technical-sessions/presentation/huang"
  - title: "Windows Azure Storage: A Highly Available Cloud Storage Service with Strong Consistency"
    author: "Calder et al."
    publisher: "SOSP 2011"
    url: "https://dl.acm.org/doi/10.1145/2043556.2043571"
---

Cloud object storage is a **durability** product first, and a **capacity** product second.

If a disk, a rack, or a whole data centre fails, customers' blobs still have to be **reconstructable**.

**The obvious way to buy durability is replication.** Keep **three full copies**. Lose one or two, and keep serving.

Triple replication works, and Windows Azure Storage used it. But the cost is **brutal at exabyte scale**:

- every petabyte of customer data uses **three petabytes** of disk,
- plus the network traffic to keep the copies in sync.

Microsoft's 2012 USENIX ATC paper described how Azure Storage moved a large share of that data onto **erasure coding**. Specifically, a **local reconstruction code (LRC)**, designed so that **typical failures** can be repaired by reading only **a few fragments**, instead of an entire stripe.

## Replication's bill, and coding's catch

**Erasure coding** splits a blob into:

- ***k*** **data** fragments,
- ***n − k*** **parity** fragments,

so that **any *k* of the *n* pieces** can rebuild the original.

**Reed–Solomon** codes are the textbook choice, and they're **storage-efficient**. A 6+3 scheme stores **1.5×** the original data, instead of 3×.

**The catch is reconstruction cost.** When a **single disk** dies, a Reed–Solomon decoder often needs ***k*** **fragments** to rebuild **one** missing piece.

At Azure's density, that "small" repair becomes a **cluster-wide read storm**:

- many nodes ship data,
- disks that were healthy become busy,
- the window during which a **second** failure would be fatal stays open longer than operators like.

Azure's engineers treated **reconstruction bandwidth as a first-class service-level target**, not an afterthought.

They wanted the storage savings of coding, **without** turning every disk failure into a *k*-wide shuffle. That constraint, more than the algebra, is what produced LRC.

## Local reconstruction, instead of a global decode

LRC works like this:

- Data fragments are grouped into **local groups**, each with its own **local parity**.
- A **smaller** number of **global parities** is added on top.

**A single-disk failure** inside a group can be rebuilt from:

- the **other fragments in that group**,
- plus the **local parity**.

That's a **handful of reads**, without touching the rest of the stripe.

Only **rarer, multi-failure patterns** fall back to the more expensive **global** reconstruction.

The paper reports that this design **cut reconstruction cost dramatically** compared with a similar Reed–Solomon layout. And it kept durability in the same astronomical range that triple replication had advertised: many nines, with the remaining risk dominated by **correlated failures** and **operational error**, not independent disk failures.

**Coding isn't applied blindly to every byte.**

**Hot, newly written, or small objects** still prefer **replication**:

- the CPU and metadata overhead of striping tiny blobs is wasted,
- the first minutes after a write are exactly when you most want a simple extra copy.

Azure Storage's earlier SOSP paper already described a stamped, partitioned architecture, with a stream layer and an object layer.

Erasure coding sits in that stack as a **storage-efficiency stage**, applied once data is **sealed**, and **cold enough** to be worth the encoding cost.

**Placement still matters.** Operators still have to place fragments with **failure-domain awareness**: different disks, different racks, and, if the product promises it, different buildings.

Otherwise the maths assumes an **independence** the data centre doesn't actually provide.

## How erasure-coded storage goes wrong

**A silent reconstruction backlog.** Disks fail **faster** than the repair worker can finish, especially if the worker **shares disks** with customer traffic.

LRC helps, because each typical repair is cheap. But it **doesn't** help if:

- placement packed too many fragments of the same stripe onto **one rack**,
- a software bug **corrupts parity**, and the system only discovers it on a later read.

**Periodic scrubbing** (reading fragments, and checking they still match the code) is part of the durability story that customers never see on a pricing page.

## What to take away

- Treat repair bandwidth and repair time as inputs to durability, not as background jobs you hope finish overnight.
- Prefer codes (or layouts) that rebuild common single failures from a local subset of fragments. Save global decoding for rare cases.
- Keep replication for fresh and tiny objects. Only encode once data is sealed, and large enough to make striping worthwhile.
- Place fragments across independent failure domains, then verify the placement with chaos tests that actually kill racks, not just processes.
- Scrub stored parities on a schedule. Durability claims die when latent bit rot meets the first real disk loss.
