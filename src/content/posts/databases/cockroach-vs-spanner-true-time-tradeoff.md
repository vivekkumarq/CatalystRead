---
title: "CockroachDB vs Spanner: TrueTime, Hybrid Clocks, and the Consistency Tax"
slug: "cockroach-vs-spanner-true-time-tradeoff"
description: "Spanner waits out clock uncertainty; CockroachDB combines hybrid logical clocks with uncertainty intervals. Same serializability goal, different physics."
publishedAt: "2026-08-05"
category: "Databases"
tags:
  - Databases
  - Spanner
  - CockroachDB
  - Distributed Systems
sources:
  - title: "Spanner: Google's Globally-Distributed Database"
    author: "James C. Corbett et al."
    publisher: "OSDI 2012"
    url: "https://research.google/pubs/pub39966/"
  - title: "CockroachDB: The Resilient Geo-Distributed SQL Database"
    author: "Rebecca Taft et al."
    publisher: "SIGMOD 2020"
    url: "https://dl.acm.org/doi/10.1145/3318464.3386134"
---

Google Spanner and CockroachDB both promise **serializable SQL** on data spread across many machines: transactions behave as if they ran one at a time, even across regions. But they get there in very different ways, and the difference is all about clocks.

- **Spanner** uses **TrueTime**. Instead of one exact time, it returns a range, `[earliest, latest]`, guaranteed to contain the real current time. GPS receivers and atomic clocks in Google's data centres keep that range tiny. When a transaction commits, Spanner **waits until that range has passed**, so commit timestamps line up in one correct global order.
- **CockroachDB** runs on ordinary server clocks, plus **hybrid logical clocks** (HLC) and an "uncertainty window". If a read falls in the uncertain zone around a write, the read retries.

## TrueTime is a hardware and operations bet

The Spanner paper (Corbett and others) is clear. If the clock uncertainty (ε) is small, the wait is short, and you can give commits timestamps that form one consistent global order, without a single sequencer that every transaction has to pass through.

Without TrueTime, you can't honestly copy that commit-wait trick. Cloud Spanner is that bet sold as a service. "We'll just run NTP really well" isn't TrueTime: NTP doesn't give you a guaranteed bound on uncertainty backed by Google's hardware and failure model.

CockroachDB's SIGMOD 2020 paper describes data split into **ranges** (shards), each kept in sync with Raft, as a sorted key-value store with SQL on top. That's closer to Spanner's architecture than to a single Postgres server. For time, hybrid logical clocks track both cause-and-effect order and physical time. Clock skew can force **read retries**. Operators still need to keep NTP tight, but when skew exceeds the assumptions, the protocol has a software answer: retry.

```text
Spanner:   commit timestamp t, wait until now > t + ε
Cockroach: HLC ts, if read overlaps uncertainty → restart
```

## Geography is the real difference you'll feel

Both systems hurt when one transaction touches rows whose "home" servers (leaseholders) are on different continents. Each has controls for this: Spanner's directories and placement rules; CockroachDB's locality-aware partitioning and **follower reads**, which read slightly old data from a nearby copy.

Serialisable transactions across the planet aren't a free perk of "NewSQL". They cost extra network round trips.

Teams often pick CockroachDB because it speaks the PostgreSQL wire protocol and runs on their own Kubernetes. They pick Spanner because Google runs the clocks and the placement. Neither one fixes hot ranges: an always-increasing primary key creates a hotspot in both.

## What to say in a design review

If the requirement is "never read stale data, anywhere in the world, on ordinary VMs", you're signing up for retry delays when clocks drift, not for Spanner.

If the requirement is "multi-region reads of slightly old data are fine", both offer bounded-staleness or follower-read options. Use them on the paths that can tolerate it.

Don't compare single-region TPC-C benchmark numbers with a three-continent deployment; the papers' diagrams leave out your WAN. Measure p99 commit latency with clock skew deliberately injected. That experiment tells you more than a feature table claiming both are "Google-style SQL".

Read Corbett and others for commit-wait and directories, and Taft and others for ranges, Raft, and how CockroachDB maps SQL onto key-value storage. Then pick the clock story you can actually operate.
