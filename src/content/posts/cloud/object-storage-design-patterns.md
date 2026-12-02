---
title: "S3 and Object Storage Design Patterns That Scale"
slug: "object-storage-design-patterns"
description: "Key design patterns for using S3-style object storage well, from key naming schemes to lifecycle policies, and the mistakes that cause throttling at scale."
publishedAt: "2025-09-22"
updatedAt: "2026-09-16"
category: "Cloud"
tags:
  - AWS
  - Cloud
  - Storage
  - Infrastructure
---

From the outside, object storage looks simple: put a file (a "blob") in, and get it back by its key. But early decisions, especially about how you name keys and how the data is accessed, decide whether it scales smoothly or starts getting throttled under real load.

Most of the painful lessons only show up once traffic grows past what worked fine in testing.

## Key names and the sequential-prefix trap

S3 splits its request capacity internally by **key prefix** (the start of the key). Modern S3 scales these splits much better than it used to. Even so, keys that start with a time or a sequence number can still pile requests onto a narrow range during bursts of writes:

```
# Prone to hot-partitioning under high write throughput
logs/2026-01-15/12-00-00/event-001.json
logs/2026-01-15/12-00-01/event-002.json

# Better: prefix distributes writes across the keyspace
logs/8f3a/2026-01-15T12-00-00-event-001.json
logs/2c91/2026-01-15T12-00-01-event-002.json
```

Putting a short hash at the front (a few hex characters taken from a hash of the object ID) spreads writes across the whole key space instead of bunching them up. This matters most for workloads writing thousands of objects per second into one bucket, like log collection or IoT events.

## Lifecycle rules instead of manual cleanup

Object storage costs grow quietly, because nothing forces you to delete old data. It just sits there being charged for, forever, unless a rule says otherwise.

**Lifecycle rules** automatically move data to cheaper storage classes, and eventually delete it:

```yaml
# S3 bucket lifecycle configuration
Rules:
  - Id: archive-old-logs
    Status: Enabled
    Filter:
      Prefix: logs/
    Transitions:
      - Days: 30
        StorageClass: STANDARD_IA
      - Days: 90
        StorageClass: GLACIER
    Expiration:
      Days: 365
```

This matches a common pattern for logs:

- read a lot in the first month,
- looked at now and then for the next quarter (so move to Infrequent Access after 30 days),
- kept only for compliance after that (Glacier after 90 days),
- deleted after a year.

Set this up when you create the bucket. Cleaning up afterwards, once the bucket holds terabytes, is a much harder project.

## Presigned URLs for direct uploads and downloads

Sending every upload and download through your own application server wastes bandwidth and adds latency, when the storage service can handle the transfer directly.

A **presigned URL** gives time-limited access to one specific object, without exposing any wider credentials:

```javascript
const command = new PutObjectCommand({
  Bucket: 'user-uploads',
  Key: `uploads/${userId}/${fileId}`,
  ContentType: 'image/jpeg',
});
const url = await getSignedUrl(s3Client, command, { expiresIn: 300 });
// client uploads directly to `url`, bypassing your application server
```

This takes the bandwidth cost and latency off your app servers completely. The trade-off: the client controlled the upload, so your server must check the result afterwards. Check its size and content type, and scan it for malware.

## Versioning is a safety net, not a backup

Turning on **bucket versioning** keeps earlier versions of each object, which protects against accidental overwrites and deletes. But people often mistake it for a full backup. Versioning alone does *not* protect you if:

- a compromised account deletes the whole bucket, or
- a lifecycle rule expires old versions faster than you meant it to.

```yaml
Rules:
  - Id: expire-old-versions
    Status: Enabled
    NoncurrentVersionExpiration:
      NoncurrentDays: 30
```

For truly critical buckets, add **MFA delete**, and use **cross-region replication** as your real disaster recovery:

- Versioning handles "someone overwrote the wrong key."
- Replication handles "the main region is gone."

## A good setup

- Keys shaped like `tenant/id/yyyy/mm/uuid`.
- Multipart upload for files above a size threshold.
- Presigned PUT URLs from the client, with limits on content type and size.
- Server-side encryption.
- A lifecycle rule moving data to Infrequent Access after 30 days.
- A separate index in a database, because listing objects isn't a query API.
- Virus scanning in a workflow after the upload, not in the presign step that users wait on.

## Common mistakes

- Using `ListObjects` with no limit as if it were a database.
- Public buckets.
- Guessable keys, like `invoices/123.pdf`, especially with listing left on.
- Presigning with any content type allowed.
- Millions of tiny files with no partitioning.
- Assuming cross-region replication happens instantly.
- Expecting a new object to show up in listings immediately.
- Using object storage as a queue.
- Proxying every byte through your API server, which runs out of memory on a 5 GB video and pays for the data transfer twice.
- Never cleaning up abandoned multipart uploads, so storage fills up with orphaned parts. Add a lifecycle rule for those too.

If others will download uploaded files, add malware scanning as a workflow step.

## When object storage is the wrong tool

- Workloads that need file-system behaviour, like appending to a file or atomic renames.
- Tiny, low-latency key-value lookups. Use Redis or DynamoDB.
- A lock service, or a 100-byte config value that changes twenty times a second.
- A system of record that needs transactions.
- If you need SQL over your objects, you're really building a data warehouse.
- Databases belong on block storage. Object storage is for blobs.
- Don't keep the only copy of a legal record, or the backup your company depends on, in a bucket without versioning, replication and immutability settings you understand.
