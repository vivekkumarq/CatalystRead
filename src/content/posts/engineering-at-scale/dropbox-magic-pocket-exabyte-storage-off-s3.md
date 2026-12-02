---
title: "Magic Pocket: Moving Exabytes Off S3"
slug: "dropbox-magic-pocket-exabyte-storage-off-s3"
description: "How Dropbox built Magic Pocket, its own exabyte-scale storage system, and migrated hundreds of petabytes of user data off S3 without downtime."
publishedAt: "2025-05-14"
updatedAt: "2026-09-16"
category: "Dropbox"
tags:
  - Engineering at Scale
  - Dropbox
  - Storage
  - Infrastructure
sources:
  - title: "Inside the Magic Pocket"
    publisher: "Dropbox Tech Blog"
    url: "https://dropbox.tech"
---

For its first several years, Dropbox stored customer files the way most fast-growing startups did: on **Amazon S3**.

That was the right call early on. Nobody wants to build a storage system while still searching for product-market fit.

But Dropbox's workload was unusual. It was storing and serving an **enormous, ever-growing pile of mostly unchanging file blocks**, at a scale heading towards **exabytes**, and paying S3's per-gigabyte rates on all of it.

At that size, owning the hardware and writing your own storage layer stops being a distraction. It becomes one of the most consequential engineering and financial decisions the company can make.

## Why leave a managed service at that scale?

**Cost was the headline reason.** At exabyte scale, the gap between what a cloud provider charges, and what raw disk, network and data-centre capacity really cost, is enormous. And it compounds every month.

**Control mattered too.** Owning the storage stack meant Dropbox could tune every layer specifically for its own access patterns:

- disk density,
- erasure coding,
- network topology between racks.

A generic multi-tenant cloud product isn't tuned for any one customer. That level of control isn't available to a tenant of someone else's storage service, however large.

## What Magic Pocket actually is

**Magic Pocket** is Dropbox's custom-built, exabyte-scale **block storage system**, running in its own data centres on hardware Dropbox specified.

- **Files are split into blocks.**
- **Each block is stored with erasure coding**, not simple replication. Data and parity fragments are spread across many disks and machines.
- Any single disk, machine, or even rack can fail, and be **repaired without data loss**, while using meaningfully **less raw capacity** than keeping several full copies.
- **A separate index layer** tracks where every block lives, so the system can find, heal and rebalance data across a huge, constantly changing fleet of disks.

The system was built with an explicit goal of **"zero data loss"**. That shaped nearly every design decision, from how aggressively it scrubs disks for silent corruption, to how it verifies data on every write, and periodically afterwards.

## Migrating without anyone noticing

The harder problem wasn't building Magic Pocket. It was **moving hundreds of petabytes** of live user data, actively being read and written, out of S3 and into it:

- without downtime,
- without data loss,
- largely without users noticing.

There was no switch to flip. The migration ran **incrementally**: copying and verifying data in the background while the service kept serving live traffic, with the ability to **fall back** if anything looked wrong.

That kind of migration is as much about operational discipline and **verification tooling** as storage engineering. Every block had to be checksummed and cross-checked. And the team had to be confident in the new system's failure behaviour before cutting traffic over for good.

## The payoff

Once complete, Magic Pocket gave Dropbox a storage layer **built for its workload**, at a fraction of the cost of continuing to rent equivalent capacity.

It also became the **foundation** for the rest of Dropbox's infrastructure. Everything from sync to search ultimately reads and writes blocks through Magic Pocket.

It's often cited as one of the largest live storage migrations ever done. And it set the template Dropbox has followed since: **build the layer that's core to the business and genuinely differentiated, and keep renting the layers that aren't**.

## What broke as they scaled

**S3 is an extraordinary default**, until the bill, and the request pattern of "exabytes of mostly cold user files", dominate the company.

Dropbox could beat general-purpose object storage on cost, while keeping durability, by building its own stack: erasure coding, disk-heavy servers, its own replication.

Staying on S3 broke on economics and architecture. A desktop sync product's pattern of reads and writes isn't a typical AWS customer's. And Dropbox had enough volume to pay for a storage team.

**Migrating without downtime is hard.** It means either dual reads and writes, or flipping a pointer for each object after it's copied, with checksums. Plus a long tail of rarely accessed blobs you still have to move.

**Durability during the copy is a new failure mode.** Two systems have to agree on which one is the source of truth.

Magic Pocket also had to match **S3's operational bar**: repair, bit rot, and disk failure as a daily event. That's S3's eleven-nines lesson, applied in-house.

**They didn't leave AWS entirely.** They left the storage layer they could economically own.

## The same idea for a smaller team

- Stay on S3 or GCS until storage is a **top cost line**, *and* you have a team that can run disks.
- Before designing erasure coding, try **cheaper storage classes** (Glacier, Archive) and **lifecycle rules**.
- If you must self-host, start with three replicas and checksums, not a novel code.
- Treating an object rename as a pointer update is far easier than rewriting clients.

## What to take away

- Re-evaluate build-versus-buy as you grow. A decision that was right at one order of magnitude of data can become expensive at the next.
- Erasure coding is a legitimate way to cut storage overhead compared with plain replication, once you're at a scale where the engineering pays for itself.
- Large migrations succeed on verification and the ability to roll back, not just on the new system being "ready". Build the ability to compare and fall back before you need it.
- Migrate incrementally against live traffic, rather than in one cutover. The safety net matters more than the speed of the move.
- Owning core infrastructure is only worth it when that layer is truly central to your product, and different from what a vendor offers everyone else.
