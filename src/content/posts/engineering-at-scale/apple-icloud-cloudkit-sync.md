---
title: "CloudKit: Sync That Treats the Cloud as a Structured Store, Not a Folder"
slug: "apple-icloud-cloudkit-sync"
description: "Apple's CloudKit gives apps a record-based, private-and-public database with serverside sync so iPhone and Mac copies of data converge without each developer inventing iCloud Drive semantics."
publishedAt: "2026-10-24"
updatedAt: "2026-10-24"
category: "Apple"
tags:
  - Engineering at Scale
  - Apple
  - Sync
  - iOS
sources:
  - title: "CloudKit documentation"
    publisher: "Apple Developer"
    url: "https://developer.apple.com/documentation/cloudkit"
  - title: "iCloud Design Guide"
    publisher: "Apple Developer"
    url: "https://developer.apple.com/icloud/"
---

iCloud Drive is for **files**. Most apps need **records**: a note, a workout, a game save, with fields, indexes and sharing.

**CloudKit** is Apple's answer, for both third-party and Apple's own apps. It gives you:

- **containers** with public, private and shared databases,
- **`CKRecord`** graphs,
- **subscriptions** for push-driven change notifications,
- a server that owns conflict-resolution rules, which you can influence with **change tags**.

The client SDK works in **operations** (fetch, modify, query). Developers don't have to merge JSON blobs over a generic object store.

For Apple, it's also how Notes, Photos metadata and a long list of system features sync, without each team running its own custom backend.

## Records, zones, and the change token

A CloudKit private database is **per iCloud account**.

**Custom zones** let you group records that should sync together, roughly atomically. A zone is the unit for some sync operations.

Clients keep a **server change token**, and ask "what's happened since this token?" That's the same incremental-sync idea as other mobile stores, with Apple's push service (APNs) waking the app, so you don't have to poll.

Tokens that are too old **expire**. The client then has to refetch everything, a burst you need to handle on a fresh install, or after a long time offline.

**`CKRecord.changeTag` is optimistic concurrency.** You send the tag you last saw. If the server has a newer write, you get a conflict.

Apps that use last-write-wins, without merging individual fields, will **lose data** when two devices edit offline.

CloudKit won't invent your merge for you. It'll tell you both versions existed. Apple's own apps invest in field-level merging. Many third-party apps don't, and users notice.

## Sharing, quotas, and a server you don't operate

**Shared databases and `CKShare`** let a user grant access to part of their record graph. That's a permissions product: revocation, participant lists, and the difference between the **public** database (app-wide, to be used carefully) and the **private** one.

Abuse of the public database is why Apple rate-limits it, and why "just put it in public" isn't a backend strategy.

**Quotas and privacy shape operations.** By design, developers can't get a dump of all users' private data. So debugging sync depends on:

- device logs,
- the CloudKit Dashboard for development containers,
- reports that users choose to send.

Production incidents often come from:

- **schema changes**: adding a field is easy, changing a type or an index isn't,
- **notification storms**: subscriptions that fire too broadly wake millions of devices.

If you're **not** on Apple's stack, the idea to borrow is: structured records with incremental tokens, push invalidation, and explicit conflict tags beat "the whole JSON document is the file".

If you **are** on Apple's stack: treat CloudKit as a database with offline merging, not a fire-and-forget disk in the sky.

**Assets (`CKAsset`) are a separate failure domain.** A record can sync while its file is still uploading. Or a fetch can succeed with the file missing, on a flaky network.

Show a placeholder until the asset is ready, rather than a broken image users try to "fix" by editing the record again. Retry asset downloads separately from record change tokens, so one large video doesn't block the rest of a zone.

## What to take away

- Sync with incremental change tokens and push, not by polling full documents.
- Define merge rules per field. Last-write-wins on a whole record drops offline edits.
- Treat sharing as a first-class permission graph, not a public bucket of records.
- Plan for token resets and first-sync bursts. They look like a DDoS on your own backend.
- Change your schema conservatively. Mobile clients lag behind App Store updates by months.
