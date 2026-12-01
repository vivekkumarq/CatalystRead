---
title: "Write-Ahead Logging: The Contract Between Crash Recovery and Your Commits"
slug: "write-ahead-logging-crash-recovery"
description: "Why databases write the log before the page, how REDO and UNDO recover, and the fsync choices that turn a power loss into silent corruption or lost commits."
publishedAt: "2026-08-30"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - Postgres
  - Reliability
  - Storage
sources:
  - title: "ARIES: A Transaction Recovery Method Supporting Fine-Granularity Locking and Partial Rollbacks Using Write-Ahead Logging"
    author: "C. Mohan, Don Haderle, Bruce Lindsay, Hamid Pirahesh, Peter Schwarz"
    publisher: "ACM TODS, 1992"
    url: "https://dl.acm.org/doi/10.1145/128765.128770"
---

A database can't write every changed page to its exact place on disk each time you commit; that would be far too slow. So it cheats, safely. It writes a short **log record** describing the change, makes sure that record is on disk, and only then tells you "committed". The actual table pages are written to disk later, whenever convenient.

If the machine crashes, recovery reads the log and **redoes** committed work that hadn't reached the table files yet, and **undoes** anything from transactions that never committed. ARIES (Mohan and others) is the classic description of this process, and Postgres, InnoDB and many other engines are relatives of that design.

Think of a shopkeeper who writes every sale in a notebook first and updates the stock shelves later. If the lights go out, the notebook tells them exactly what happened.

```flow
{
 "title": "Write-ahead log: how a commit survives a crash",
 "nodes": {
  "app": "⚙️ App@0,50",
  "db": "🐘 Database@38,50",
  "wal": "📒 WAL on disk@85,12",
  "data": "💽 Data files@85,88"
 },
 "steps": [
  {
   "t": "Commit",
   "s": "The app commits a change. Before saying OK, the database appends a record of it to the **write-ahead log** and flushes that to disk.",
   "go": [
    [
     "app>db: COMMIT"
    ],
    [
     "db>wal: append + fsync"
    ],
    [
     "db>app: OK"
    ]
   ]
  },
  {
   "t": "Data pages later",
   "s": "The actual table pages are updated in memory and written to disk later, in batches. That's much faster.",
   "go": [
    [
     "db>data: later, in bulk"
    ]
   ],
   "note": {
    "data": "behind"
   }
  },
  {
   "t": "Crash",
   "tag": "problem",
   "s": "Power goes out before the data pages were written.",
   "down": "db"
  },
  {
   "t": "Replay",
   "tag": "fix",
   "s": "On restart, the database reads the WAL from the last checkpoint and redoes every committed change. Nothing that was acknowledged is lost.",
   "up": "db",
   "go": [
    [
     "wal>db: replay"
    ],
    [
     "db>data: apply"
    ]
   ],
   "note": {
    "data": "+caught up"
   },
   "k": "Log first, data later: the log is the promise, the data files catch up."
  }
 ]
}
```

## The log always goes first

The rule is strict: a changed page may not reach disk until the log records protecting it are safely on disk. Break that rule and a crash can leave a page holding a change whose log never made it, or a half-written page with no way to rebuild it. **Checkpoints** exist to limit how much log recovery has to replay. They don't let you skip the rule.

```text
commit():
  append log records
  fsync(log)          # this is the durability line
  return success to client
  # data pages flush whenever the buffer manager feels like it
```

That `fsync`, forcing the log onto the physical disk, is the delay you feel when you commit. (Some databases use `fdatasync`, or **group commit**, which flushes many transactions in one go.) Turning it off because a benchmark looked better means promising durability you don't have.

In Postgres, `synchronous_commit = off` openly tells the client "committed" before the log is safely on disk. Only use it when the product owner has agreed that losing the last few transactions in a crash is acceptable.

## Redo, undo, and logging the undo

On restart, the database finds the last checkpoint and replays the log forwards (**redo**), so the table pages match everything that happened. Then it rolls back transactions that never committed (**undo**).

ARIES also logs the undo steps themselves, using **compensation log records**. So if the machine crashes again in the middle of recovery, it just carries on; there's no need for a third algorithm.

This is also what makes savepoints and fine-grained locking work. You see it as "I rolled back to a savepoint and the data looks right". Storage engineers see it as a log that can never be trimmed past the oldest unwritten page or an undo still in progress.

## Replication is the same log

**Physical replication** ships those same log bytes to a replica. **Logical replication** decodes them into row changes. If you don't understand the WAL, "replica lag" is just a number on a cloud dashboard. If you do, it means "the replica hasn't replayed the log up to this position yet".

Settings like `max_wal_size`, replication slot retention and `archive_command` are capacity planning for the log, not side quests.

When a postmortem says "we lost 3 seconds of writes", ask three things. Was the log on the same disk as a huge table scan? Was fsync turned off? Did the cloud disk's flush actually reach physical storage? The WAL is only as trustworthy as the storage under it.

## A worked example

In Postgres, `COMMIT` returns once the WAL is flushed, depending on `synchronous_commit`. After a crash, the database replays WAL from the last checkpoint.

A simple test proves it: insert a row, commit, `kill -9` the database, restart it, and the row is still there, while uncommitted data is gone. You'll also see why a full WAL disk stops all writes.

Replicas stream the WAL; a lagging replica is just a slow reader of the log.

## Common mistakes

- `synchronous_commit=off`, then a crash loses orders the app thought were committed.
- `fsync=off` to win a benchmark, then a power cut loses "committed" data.
- WAL on the same failing disk with no backup plan.
- Checkpoints too rare, so recovery takes ages, or too frequent, so the disk is hammered.
- Deleting WAL files too early.
- An app assuming a file it wrote is durable just because the database is.
- Backing up data files without the WAL needed to make them consistent.
- Building a home-made WAL in Redis lists and never checkpointing, so recovery replays for hours.
- Treating the WAL as a business audit log and grepping it for events. It was never meant for that.

## When it's the wrong tool

The WAL isn't a product audit log; for that, use a table or an event store. Don't write your own WAL for an app that should simply use a database. In-memory caches have no WAL unless you turn on something like Redis's AOF, which is a separate durability setting. Object storage versioning isn't crash recovery for a running database.

If you can't afford the fsync delay, you're choosing a weaker durability promise. That's allowed, but write it down.
