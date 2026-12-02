---
title: "Files On-Demand: OneDrive's Trick for Making a Cloud Namespace Look Local"
slug: "microsoft-onedrive-files-on-demand-sync"
description: "How OneDrive placeholders, reparse points, and a cloud filter driver let Windows show entire libraries without downloading every byte."
publishedAt: "2026-09-30"
updatedAt: "2026-09-30"
category: "Microsoft"
tags:
  - Engineering at Scale
  - Microsoft
  - Storage
  - Sync
sources:
  - title: "OneDrive Files On-Demand"
    publisher: "Microsoft Support"
    url: "https://support.microsoft.com/en-us/office/learn-about-files-on-demand-3d3a351e-d7c1-4e32-9b37-a3b0a4f4e0e5"
  - title: "Cloud Filter API"
    publisher: "Microsoft Learn"
    url: "https://learn.microsoft.com/en-us/windows/win32/cfapi/cloud-files-api-portal"
---

Sync clients used to have a simple, terrible default.

If the user has 1 TB in the cloud, **download 1 TB**. Or make them **pick folders**.

- Laptops don't have 1 TB free.
- Users don't know which folders they'll open next quarter.

**OneDrive Files On-Demand**, built on Windows' **Cloud Filter** API (the Cloud Files API), works differently:

- Remote files appear locally as **placeholders**.
- Explorer shows the **name, size and a status icon**.
- **Opening** a file **hydrates** its content from the cloud.
- **Unpinning** it **dehydrates** it again.

The **namespace** is complete. The **disk** isn't.

## Placeholders are a filesystem fiction that must not leak

A placeholder isn't a zero-byte toy.

Applications call `CreateFile`, memory-map files, and expect `ERROR_SUCCESS`.

1. The **filter driver** intercepts reads.
2. It asks the OneDrive service to **fetch the blocks**.
3. Only then does it satisfy the I/O request.

**If hydration is slow**, the app sees a **slow disk**, not a custom OneDrive error. **If the fetch fails**, the driver must return a coherent NTSTATUS.

Office, photo viewers and backup tools all exercise **different paths**: opportunistic locks, memory-mapped I/O, directory enumeration.

Microsoft built the Cloud Filter API because doing this in a user-mode sync loop, with SMB-like fakery, was a **compatibility nightmare**.

**Status icons are contracts.** **Status icons** (cloud-only, locally available, always keep on this device) are **user-facing contracts**, mapped to **pin states**.

**"Always keep on this device" is a durability request**: the file must survive being offline.

Teams that implement "on demand" without a pin that actually **bypasses eviction** will lose the CFO's slide deck on an aeroplane.

**Eviction policy is a product decision**:

- least-recently-used, among **unpinned** files only,
- with safeguards so Windows updates and the OS disk don't starve.

## Sync, conflicts, and the hydration stampede

Files On-Demand doesn't remove the hard sync problems:

- **concurrent edits**,
- **deleted on the server, but dirty locally**,
- **permission changes**.

**It adds a new problem: hydration storms.**

A poorly written antivirus, or a desktop search indexer, that opens **every file** in a library will pull **the entire cloud onto disk**, and saturate the WAN.

OneDrive has had to coordinate with **Windows Search** and **Defender**, so those agents understand placeholders, and don't treat them as ordinary local files.

Any vendor that copies "cloud files" without a similar **exemption list** will recreate the storm.

**Partial hydration** (by block) matters for large media.

- Downloading a 4 GB video just to seek through the first 10 seconds is a **bad default**.
- The Cloud Files API supports **ranges**.
- The service and cache must be **aligned** with that, or you pay full-object GET prices on S3-style backends.

**Hashes and version IDs remain the source of truth.** A placeholder that hydrates **v3** while the user thought they had **v2** is a silent overwrite waiting to happen.

**Conflict copies**, not silent last-writer-wins, are how Office-shaped products stay trusted.

## What a mid-size team can borrow

The lesson isn't a Windows driver. It's the **product split**:

1. **Enumerate cheap metadata** for the whole tree.
2. **Fetch the bytes** on first real use.
3. Let the user **pin** what they need offline.
4. **Teach every scanner** on the machine about the placeholder type.

Without that last step, "on demand" is a **self-inflicted denial of service**.

## What to take away

- Separate listing the namespace from downloading blobs. Users can navigate trees they never fully materialize.
- Implement an explicit pin / offline contract. Eviction must never touch pinned files.
- Block or educate full-tree scanners (backup, antivirus, search), so they don't hydrate everything.
- Hydrate large objects by range, and make sure version tokens match between placeholder metadata and the GET.
- Surface conflicts as extra files or in the UI, not as silent cloud last-write-wins on users' documents.
