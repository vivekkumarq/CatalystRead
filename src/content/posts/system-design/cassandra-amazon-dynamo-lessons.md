---
title: "Cassandra and the Dynamo Lessons Amazon Published First"
slug: "cassandra-amazon-dynamo-lessons"
description: "How Lakshman and Malik's SIGOPS 2010 Cassandra paper took Dynamo's consistent hashing, hinted handoff, and tunable quorum into a wide-column store."
publishedAt: "2026-08-16"
category: "System Design"
tags:
  - System Design
  - Cassandra
  - Dynamo
  - Distributed Systems
sources:
  - title: "Cassandra: A Decentralized Structured Storage System"
    author: "Avinash Lakshman and Prashant Malik"
    publisher: "ACM SIGOPS Operating Systems Review, 2010"
    url: "https://www.cs.cornell.edu/projects/ladis2009/papers/lakshman-ladis2009.pdf"
  - title: "Dynamo: Amazon's Highly Available Key-value Store"
    author: "Giuseppe DeCandia et al."
    publisher: "SOSP 2007"
    url: "https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf"
---

Facebook's inbox search needed a database that could take a huge number of writes, survive data-centre problems, and stay online when a copy of the data was unavailable. In 2010, Avinash Lakshman and Prashant Malik described **Cassandra**, which borrowed Amazon Dynamo's ideas for spreading and copying data and combined them with a Bigtable-style data model.

If all you remember is "Cassandra is AP", you'll tune it wrong and then blame the database.

## Dynamo's ring, Cassandra's columns

Dynamo showed two useful things. First, **consistent hashing** with virtual nodes lets you add machines without reshuffling every key. Second, **sloppy quorum** with **hinted handoff** keeps accepting writes even when the "right" replica is sick: another node holds the write and passes it on later.

Cassandra kept the ring and the gossip protocol servers use to learn about each other. Each key is hashed to a position on the ring and stored on the next `RF` nodes (RF is the replication factor, the number of copies). No single server leads a row; any replica can coordinate a request.

The data model isn't a simple key-to-blob store. Rows hold columns, stored as name-value pairs sorted by name. That suited inbox search, and later time-series data, very well. It's why Cassandra looks like a distributed map of sorted maps rather than something like Redis.

## Consistency is a setting you choose per request

Every read or write says how many replicas must respond: `ONE`, `QUORUM` (a majority), `LOCAL_QUORUM`, or `ALL`. Dynamo's key insight was the rule `R + W > N`: if the replicas you read from and the replicas you wrote to must overlap, every read sees the latest write.

Operators still get this wrong both ways. Everything at `ONE` gives the best availability, and also the best chance of reading something another client never saw. Everything at `ALL` means one slow replica decides your slowest response times.

```text
N = 3, W = QUORUM, R = QUORUM  →  overlapping majority, last-write-wins per cell
N = 3, W = ONE,    R = ONE     →  hinted handoff and read repair become load-bearing
```

Conflicts are settled by "last write wins", using timestamps that clients set (and later, servers). That's not a smart merge. If clocks disagree, an older value can come back to life. Sensible timestamps and writes that are safe to repeat matter much more here than in a regular SQL database.

## What the design means when you're on call

- **Writes go to a commit log and an in-memory table, then into sorted files on disk** (SSTables). This is the LSM-tree approach. Merging those files (**compaction**) isn't optional housekeeping; it's what keeps reads cheap. If compaction falls behind, deleted-data markers (tombstones) pile up and reads slow down without limit.
- **Gossip** spreads information about the ring. A network split that heals with conflicting schemas or ring layouts is a real incident, not a footnote.
- **Hinted handoff** has a coordinator hold writes for a replica that's down. If hints overflow or the coordinator dies too, you rely on **repair**, a background process that compares replicas and fixes differences. Teams that switch repair off because it's expensive learn why the Dynamo paper spent pages on Merkle trees, the hash trees that make comparing replicas cheap.

The 2010 promise still holds: you can scale writes by adding nodes, you can survive losing replicas, and you don't get full transactions for free. **Lightweight transactions**, which run Paxos for a single partition, came later for exactly that reason. Use them for things like "this username must be unique", not as a general transactional workload you wish ran on Spanner.

Choosing Cassandra today means choosing Dynamo's availability maths plus the day-to-day work of an LSM database. Read Lakshman and Malik for the ring and the column model, and DeCandia and colleagues (the Dynamo paper) for why hinted handoff exists. Then plan time for repair, compaction, and choosing the consistency level your product actually needs.
