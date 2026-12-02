---
title: "Eleven Nines: What Amazon S3 Actually Promises About Durability"
slug: "amazon-s3-eleven-nines-durability"
description: "What Amazon S3's famous '99.999999999% durability' figure actually means statistically, and the engineering that backs the promise."
publishedAt: "2025-05-19"
updatedAt: "2026-09-16"
category: "Amazon"
tags:
  - Engineering at Scale
  - Amazon
  - Storage
  - Reliability
sources:
  - title: "Reliability, constant work, and a good cup of coffee"
    author: "Colm MacCárthaigh"
    publisher: "Amazon Builders' Library"
    url: "https://aws.amazon.com/builders-library/"
---

Amazon S3 has long advertised **"eleven nines"** of durability: 99.999999999%. The number is so extreme it's easy to read past without noticing what it actually claims.

It does **not** mean S3 is up 99.999999999% of the time. That's **availability**, a separate and much less extreme guarantee that S3 states independently.

**Durability** is about whether a specific object you stored can still be recovered, bit for bit, at some point in the future.

Eleven nines means that if you store ten million objects, you'd expect to lose **one of them roughly every ten thousand years**, on average.

Getting a number that extreme to mean anything requires engineering data loss out at the storage-system level, not patching over it with alerts afterwards.

## Redundancy is necessary, but not enough

The obvious first move is **redundancy**. S3 stores object data redundantly across multiple devices and multiple Availability Zones. Losing one disk, one rack, or even a whole data centre doesn't lose the object.

But redundancy alone doesn't get you to eleven nines. Devices don't only fail loudly, all at once. They also fail **quietly**:

- a hard drive returns the wrong bits without reporting an error,
- a bit flips in memory,
- a network segment silently corrupts a packet.

If you only check integrity when a customer happens to read an object, a replica can quietly degrade for a very long time unnoticed. By the time you notice, other replicas of the same data might have degraded too.

## Constant work: check everything, all the time

The principle that closes that gap is what AWS calls **"constant work"**, described in the Amazon Builders' Library.

Instead of scaling verification up and down with how busy the system is, S3 **continuously** runs background integrity checks on every stored object. It checksums replicas and compares them against each other, whether or not anyone is reading that data.

The work of "verify everything is still correct" stays roughly **constant**, whether the system is idle or under heavy load.

That's deliberate. Systems whose safety-critical work scales with traffic tend to skimp on that work exactly when things are already stressed, which is precisely the wrong time to skip it.

When the background scan finds a corrupted or missing replica, S3 **repairs it automatically** from the healthy copies, long before a customer would ever notice.

## Checksums end to end, not just at rest

Durability also depends on catching corruption **in transit**, not only on disk.

S3 computes and verifies checksums at several points as data moves through the system:

- on the way in,
- during internal replication,
- again during background verification.

So a bit flip introduced anywhere along the path is caught by the next checksum comparison, instead of silently becoming a "durable" copy that's already wrong.

For some storage classes, S3 also uses **erasure coding**. That lets it rebuild an object from a subset of its encoded pieces, instead of needing a full intact replica.

Together, the system has several independent ways to detect, and recover from, partial data loss.

## What eleven nines really buys you

The statistical framing matters. It turns durability into a property of the **whole system**, not a promise about any one object.

No individual disk or server is eleven-nines reliable. Commodity hardware fails constantly at Amazon's scale.

The eleven nines **emerges** from:

- redundancy,
- continuous, load-independent verification,
- automatic repair,

applied uniformly across an enormous number of objects. The rare failures that do slip through are caught and fixed before they compound into permanent loss.

## What broke as they scaled

**"We replicate to three disks" isn't a durability programme** at S3's object count. Silent disk corruption, firmware bugs and operator errors (like deleting the wrong set of shards) dominate the loss budget.

**Auditors must run even when the fleet is busy.** Constant-work auditors have to visit every object on a schedule, even while the fleet is busy serving reads and writes. Otherwise the safety loop gives way to the revenue loop.

Colm MacCárthaigh's Builders' Library essay on constant work exists because systems that only scrub when idle fail to scrub during exactly the incidents that create corruption.

**Optional checksums don't scale.** A client that skips Content-MD5 (or the later checksum algorithms) can store garbage, which S3 will then faithfully preserve.

AWS added more checksum modes, and trailing checksums, because multipart uploads and high-throughput writes made "hash the whole object in one go" awkward.

**Erasure coding changes the repair maths.** For cheaper storage classes, you rebuild from *k* of *n* shards. That's efficient, until a correlated failure takes out too many shards in one location. Hence the diversity across zones, and the placement rules.

**High durability doesn't mean no outages.** Eleven nines doesn't mean you could list your bucket during a control-plane event. Customers who read the durability marketing as uptime learned the difference the hard way.

## The same idea for a smaller team

- Store **two copies** in failure domains that don't share a disk, a rack or a backup job.
- **Checksum on write.** Periodically re-read and verify a sample, then everything, once you can.
- **Repair automatically.**
- Make delete a **two-phase, logged** operation.
- Keep your uptime target separate from your "we still have the bytes" target.

You won't be quoting eleven nines. You'll still beat "RAID and hope".

## What to take away

- Separate durability (will the data survive?) from availability (can you reach it right now?) in your own service levels. They need different engineering, and shouldn't be confused.
- Don't rely on redundancy alone. Add active, continuous integrity checks that run regardless of read traffic, so silent corruption can't pile up unnoticed.
- Apply "constant work" broadly. Safety-critical background work should run at a steady rate, not slow down under load when it's needed most.
- Checksum data at every boundary it crosses (ingestion, replication and storage), not just once at the edges of your system.
