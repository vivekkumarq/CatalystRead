---
title: "Indexing Blockchains at Coinbase: Pipelines That Must Not Miss a Reorg"
slug: "coinbase-onchain-indexing-pipelines"
description: "How Coinbase-style onchain indexers ingest blocks, handle reorgs, and serve balances without treating a node RPC as a database."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Coinbase"
tags:
  - Engineering at Scale
  - Coinbase
  - Data Engineering
  - Cryptocurrency
sources:
  - title: "Coinbase Engineering"
    publisher: "Coinbase"
    url: "https://www.coinbase.com/blog/engineering"
  - title: "Bitcoin and Ethereum JSON-RPC"
    publisher: "Bitcoin / Ethereum"
    url: "https://ethereum.org/en/developers/docs/apis/json-rpc/"
---

A crypto exchange can't ask a full blockchain node (over JSON-RPC) for a balance on every page view.

- Nodes don't scale horizontally that way.
- Chain data is a firehose of blocks, traces, internal transactions and token transfers, which looks nothing like your user table.

So Coinbase and similar firms run **indexing pipelines**:

1. **Ingest** blocks, both canonical and not-yet-final.
2. **Decode** smart-contract activity.
3. **Update projections** of accounts and tokens.
4. **Serve** those projections from stores they control.

The hard part: **the chain can reorganize** (a "reorg"). A block you indexed can stop being part of the canonical chain. If your pipeline can't unwind it, you'll credit a deposit that the network later erased.

## Ingestion is a cursor with a conscience

The indexer tracks a **block height**, pulls block bodies, and writes a log of the transactions it saw.

**Idempotent writes**, keyed by chain, height and transaction hash, are mandatory, because you *will* replay.

**Decoding layers** turn raw contract logs into ERC-20 transfers and NFT mints. Each new token standard is a parser you didn't want to write. Missing an event type means silently under-crediting users.

**Throughput means parallelism, but order matters** for some projections. It's easier to parallelize across addresses than to parallelize one account's sequence of nonces.

Pipelines often:

- land **raw blocks** in object storage or a log,
- then compute **derived tables** from them.

That split lets you re-run a decoder without re-fetching the chain from the very first block every time.

## Reorgs, finality, and when to credit

Bitcoin and Ethereum have different finality stories. Either way, exchanges usually wait for **N confirmations** before crediting a deposit.

The indexer still ingests unconfirmed and low-confirmation data, to detect deposits quickly, and marks it **pending**.

When a reorg happens:

1. **Unwind** the derived rows for the orphaned blocks.
2. **Apply** the new fork.

If you only ever insert, your "balance" is fan fiction.

**Use more than one kind of node.** A single RPC vendor means their outage is your outage. Several node implementations reduce the chance that a client bug hides a chain split from you, or that you follow a split the bug invented.

Track **peer counts** and **how far behind the chain head you are** as service-level metrics.

## How on-chain pipelines go wrong

**Crediting too early.** Crediting at 1 confirmation for a nicer UX, then being unable to reverse a reorg because the user already withdrew elsewhere.

The fix: set confirmation policy by the asset's risk, keep holds that match what you can actually unwind, and alert on reorg depth.

**Decoder bugs.** A decoder that misses a proxy-contract pattern, so a popular token's transfers vanish until someone complains loudly online. Version your catalogue of contract ABIs, and replay when it changes.

**Backfills that get you banned.** A backfill that hammers public RPC endpoints, and gets you rate-limited in the middle of an incident. Keep dedicated nodes.

**Checkpoints that move too early.** If the height checkpoint is saved before the write is durable, a crash skips blocks. Where you can, save the checkpoint in the same transaction as the projection.

**Skipping traces.** Address clustering and internal transactions (Ethereum traces) are easy to skip, and expensive to add later. Decide whether your product needs them.

**The indexer isn't the source of truth.** Don't use the indexer's database as the wallet's source of truth for hot keys. Indexers hold derived data.

**Mempool isn't money.** If you show "pending" transactions from the mempool, label them. A mempool transaction isn't a deposit.

**Test reorgs.** Load tests should include a synthetic reorg, not just a happy sequence of heights.

## What to take away

- Treat chain data as an append-only log with an explicit way to unwind reorgs, not as inserts into a balance table.
- Separate raw block storage from decoded projections, so you can replay the parsers.
- Only credit users at a confirmation depth you can actually reverse.
- Run more than one node implementation, and alert on lag behind the chain head and on reorgs.
