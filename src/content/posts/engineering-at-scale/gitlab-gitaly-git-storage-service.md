---
title: "Gitaly: Git Storage as an RPC Service Instead of NFS on a Prayer"
slug: "gitlab-gitaly-git-storage-service"
description: "How GitLab extracted Git disk operations into Gitaly so the Rails app no longer spoke filesystem paths to a shared NFS server."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "GitLab"
tags:
  - Engineering at Scale
  - GitLab
  - Storage
  - Distributed Systems
sources:
  - title: "Gitaly"
    publisher: "GitLab"
    url: "https://docs.gitlab.com/administration/gitaly/"
  - title: "Praefect and Gitaly Cluster"
    publisher: "GitLab"
    url: "https://docs.gitlab.com/administration/gitaly/praefect/"
---

GitLab's application used to treat Git repositories as **directories on a disk** that all the Rails nodes could see.

That's a natural design when you're a single box. At the scale of GitLab.com, it became a **distributed-systems accident**:

- NFS,
- locking,
- a storm of Git processes on the file server,
- a failure domain where "the disk is slow" meant every clone, fetch and merge request page was slow.

**Gitaly** is GitLab's answer. Stop talking to Git through a filesystem mount. Talk through an **RPC service that owns the disk**.

## One hop, to a process that may run Git

Gitaly exposes **RPCs for the operations GitLab actually needs**:

- fetch,
- receive-pack (pushes),
- blame,
- walking commits,
- housekeeping.

It doesn't export a POSIX filesystem. **Workhorse** and **Rails** become its clients.

The Git binary and the object database live **next to Gitaly**. So Gitaly can pack, garbage-collect and rate-limit, with knowledge of Git's on-disk layout.

That's a far better API than five application servers all calling `open()` on the same `packed-refs` file at once.

**Extraction made chattiness visible.** Patterns of many small calls (N+1) that were invisible on a local SSD became visible as RPC chatter.

Gitaly's work included **batching and caching**, because a merge request page that fetched commit messages one RPC at a time would never be fast. Extracting Git forced GitLab to notice how chatty a Git web UI really is.

## Replication isn't NFS

A single Gitaly node is still a single disk.

**Gitaly Cluster**, with **Praefect**, added a **router** and a **replica set**:

- A repository can live on several Gitaly nodes.
- One is the **primary** for writes.

That's closer to a database failover story than a clustered filesystem. Split brain, stale replicas, and "which node has the newest refs?" all become **explicit** problems.

A disk failure no longer has to mean "restore from backup" as the only option. But you pay for it in replication lag, and in operational complexity that NFS only pretended not to have.

**Sharding by repository** (assigning projects to storage shards) existed long before the fancy clustering, and it's still the practical lever.

Don't put every customer on one node just because the *average* repo is small. The tail is a monorepo that isn't small at all.

## How Git-as-a-service goes wrong

**Housekeeping collides with fetches.** Housekeeping (repack, `git gc`) runs at the same time as a burst of fetches on a huge repository. It pegs the disk's IOPS, and looks like a total GitLab outage from the user's side.

The fix:

- isolate elephant repos,
- schedule maintenance,
- cap concurrent RPCs per repository.

**Praefect's database is now in the Git path.** If the router can't decide which node is primary, pushes fail, in a way NFS never failed.

They fail **closed**. That's better than silent split brain, and worse if you've never practised failover.

**Stateless pods without real disks.** Treating Gitaly like a stateless Kubernetes pod, without persistent disks that genuinely persist.

**Snapshotting mid-push.** Snapshotting the data directory while Git is receiving a pack is how you back up corruption. Use backup tooling that understands Git, or quiesce first.

**Slow hooks.** Hooks that make slow HTTP calls from inside a receive-pack RPC block pushes for everyone on that node. Keep hooks short, or make them async.

**NFS still in the diagram.** If NFS is still in the diagram "temporarily", you still have the old class of outage. Finish the cutover, or admit you run NFS.

## What to take away

- Wrap a specialized on-disk format (Git, or your own) in an RPC service, instead of sharing it over NFS from application nodes.
- Measure chatty call patterns when you extract a service. The filesystem was hiding your N+1 calls.
- Shard by repository size and traffic, not by equal numbers of projects.
- Replicating Git needs an explicit primary and a backup protocol, not a clustered filesystem and wishful thinking.
