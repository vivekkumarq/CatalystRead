---
title: "Object Storage Consistency and the Request Patterns That Survive It"
slug: "s3-consistency-and-request-pattern-design"
description: "What read-after-write means on S3 today, why list-after-delete still bites, and how to design keys, retries, and multipart uploads around that."
publishedAt: "2026-08-19"
updatedAt: "2026-09-16"
category: "Cloud"
tags:
  - Cloud
  - S3
  - Storage
  - Distributed Systems
sources:
  - title: "Amazon S3 now provides strong read-after-write consistency"
    publisher: "AWS News Blog"
    url: "https://aws.amazon.com/blogs/aws/amazon-s3-update-strong-read-after-write-consistency/"
  - title: "Amazon S3 Strong Consistency"
    publisher: "AWS Documentation"
    url: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html"
---

For years, S3 tutorials started with a warning: "eventual consistency on overwrite and delete." That meant a read straight after a write might return the old data.

In 2020, AWS announced **strong read-after-write consistency** for new puts, overwrites and deletes, in every region. Now, a GET after a successful PUT of the same key sees that write. That change retired a whole set of "keep retrying until the object appears" hacks.

It did *not* retire the need for good key design. It didn't change how listing works. And your *application's* workflow across several keys is still not a transaction.

## What "strong" covers, and what it doesn't

Strong consistency applies **per key**, to the store's own operations. It doesn't make two keys change together atomically.

Say you upload `manifest.json` and `data/0001.parquet` as two separate PUTs. A reader can still catch you in between: see the new manifest but miss a part, or the reverse. The fix is to upload the manifest last and treat it as the "commit" record.

**Listing is the remaining surprise.** A LIST may lag behind, or still include keys you just deleted, depending on the prefix and timing. Don't build workflows that treat LIST as a reliable, ordered transaction log. Instead:

- keep an index of the keys you care about in DynamoDB or Postgres, or
- use one commit object that names the full set.

```text
Good:  put parts → put manifest (immutable versioned key)
Bad:   put parts → expect LIST(prefix) to be the source of truth immediately
```

## Predictable keys beat clever retries

- **PUT is idempotent** for the same body: repeating it gives the same result. Multipart uploads aren't, if you mix upload IDs.
- **Use deterministic keys**, built from a content hash, or a business ID plus a version.
- **Retries after a timeout should reuse the same key.** Don't create `file-copy-2`. Otherwise you leak objects, and can't tell which one your database row points to.

To stop two workers overwriting the same key, use **conditional writes**: `If-None-Match: *` when creating, or ETag-based updates where supported.

If the object is your system of record, turn on versioning. Without it, you have no trail to investigate later.

## Request patterns that keep bills and latency sane

- **Don't make small random reads of huge objects.** Use range GETs, or split the file into chunks.
- **Tiny objects** (kilobytes of JSON, millions of times a day) usually belong in a database. Use S3 for blobs.
- **Cross-region replication is asynchronous.** Don't assume a PUT in `us-east-1` is already readable in `ap-south-1` for a user's request.

The 2020 consistency upgrade is real. Delete those old code comments that say "wait 2 seconds after PUT". Replace them with the actual guarantee you need: either read-your-own-write on a single key, or a multi-object commit protocol you designed on purpose.

## Example: committing with a manifest

1. Upload the parts to `runs/2026-09-16/job-9f3c/parts/0001.parquet` through `000N`.
2. Only after every part succeeds, PUT `runs/2026-09-16/job-9f3c/manifest.json`, listing every part key and its checksum.
3. Readers get the manifest key from a database row, or from a `current.json` that's written last. They never LIST the prefix to decide whether the job is complete.
4. A retry of part `0001` uses the same key and the same bytes, or a new versioned key if it really must be replaced.

For multipart uploads, use one upload ID per set of parts, and abort abandoned uploads on a timer. Otherwise you pay to store incomplete parts.

## Common mistakes

- **Using LIST as a transaction log.** Clients see half a prefix and process it. During a flood of writes, a job that lists to find new objects can miss keys and never recover, because there's no inventory or event to fall back on.
- **Timing out, then retrying under a new key.** You get orphaned objects and a database pointing at the old name.
- **Expecting read-your-write across regions.** Replication lag isn't covered by the 2020 guarantee. A pipeline that writes `latest.json` and reads it straight away from another region will sometimes see yesterday's file.
- **Overwriting without versioning** on a system-of-record object, which leaves no trail and can hide bad data.
- **Millions of tiny JSON PUTs a day.** The per-request cost dominates. That data wanted a database.

The root mistake is treating object storage like a normal file system. Use unique keys, find new objects through S3 Inventory or event notifications, and rely on read-after-write only where the provider actually guarantees it.

## When not to treat S3 as a database

- Secondary indexes, multi-key transactions, querying by attribute, or fast conditional logic.
- Conditional PUTs help for one key, but they don't replace DynamoDB for a work queue.
- Don't build a queue from list-and-delete on a busy prefix.
- Don't use S3 as the source of truth for a lock unless you fully understand TTLs and fencing. People rebuild ZooKeeper badly out of objects.
- If you need POSIX file behaviour, use a file system.

Use a database for rows that change, and S3 for immutable blobs with explicit versions.

## Checklist

- Workflows across several objects have an explicit commit object. LIST is not the commit.
- Keys are deterministic, so retries don't create copies.
- Objects that are the system of record have versioning or immutability turned on.
- Cross-region reads are clearly treated as asynchronous, and large blobs are read with range GETs.
