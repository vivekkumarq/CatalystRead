---
title: "Bitcoin: A Peer-to-Peer Electronic Cash System, Read as a Distributed Log"
slug: "bitcoin-peer-to-peer-electronic-cash"
description: "Nakamoto 2008: proof-of-work as Sybil-resistant leader election, UTXOs, and the longest-chain rule without the hype cycle."
publishedAt: "2026-08-09"
category: "System Design"
tags:
  - System Design
  - Bitcoin
  - Consensus
  - Cryptography
sources:
  - title: "Bitcoin: A Peer-to-Peer Electronic Cash System"
    author: "Satoshi Nakamoto"
    publisher: "2008"
    url: "https://bitcoin.org/bitcoin.pdf"
  - title: "Majority is not Enough: Bitcoin Mining is Vulnerable"
    author: "Ittay Eyal and Emin Gün Sirer"
    publisher: "FC 2014"
    url: "https://arxiv.org/abs/1311.0243"
---

Satoshi Nakamoto's 2008 paper is really a distributed systems paper that happens to be about money. The question it answers isn't "how do we build a database?" It's this: how can complete strangers agree on **one shared history of payments**, when anyone can join, anyone can lie, and there's no trusted clock or bank to settle disputes?

The answer has three parts: a chain of linked blocks, an expensive lottery to decide who adds the next block (**proof of work**), and a rule that honest participants follow the **longest valid chain**.

## Paying twice is a consensus problem

Digital cash without a bank has to stop someone spending the same coin twice. Bitcoin represents coins as **unspent transaction outputs** (UTXOs). A transaction uses up some UTXOs and creates new ones, with signatures proving you're allowed to spend them. A node accepts a payment only if its inputs are still unspent in the chain that node currently believes in.

Two conflicting payments can each look valid on their own. Consensus is about picking which history wins.

Proof of work makes proposing a block expensive. Miners keep trying random numbers (a **nonce**) until `SHA-256(header)` falls below a target. The difficulty adjusts so a block appears roughly every ten minutes.

That cost is what stops someone flooding the network with fake identities, a **Sybil attack**: creating identities is free, but electricity isn't. It's far from energy-neutral, and later systems tried other defences. The paper is clear about its core assumption: **most of the computing power is honest**.

```text
genesis → block1 → block2 → block3
                    ↘ block2' → block3'   (fork)
nodes extend the valid chain with most work
```

## What the paper left open, and operators learned

The paper outlines light-weight payment checking (SPV) using Merkle proofs. It doesn't settle **selfish mining** (where miners hold back blocks, shown by Eyal and Sirer), attacks that isolate a node from honest peers, or the politics of block size.

In practice, "longest chain" means **the chain with the most total work**, not the most blocks. Chains do get reorganised. Exchanges wait for several confirmations because the chance of a deep reorganisation shrinks as more honest work piles on top, not because confirmations are a legal settlement.

There's no fixed voting group as in PBFT, so finality is a matter of probability. That's a product choice: wait longer, or accept a small chance of reversal. Comparing Bitcoin to Raft is comparing different kinds of thing. Raft assumes known members that can only crash. Bitcoin assumes anyone can join, and uses economic cost to keep them honest.

## What to take away if you're not launching a coin

The reusable ideas are narrower than conference keynotes suggest:

- **Append-only, hash-linked logs** with application-level checks show up in certificate transparency logs and some audit stores.
- **Work or stake as an entry fee** is how you stop cheap fake identities from taking over an open network.
- **UTXO-style state**, where you consume old entries and create new ones, handles concurrent updates better than one constantly edited balance row, at the cost of managing the set of unspent outputs.

If you need a ledger inside a company, a crash-tolerant or Byzantine-tolerant log with named members will be cheaper and more final than proof of work. If you need an open system where you don't know who runs node 7, Nakamoto's threat model is the one to think about, not Paxos.

Read the paper's sections on incentives and the timestamp server. Then ask whether your "blockchain" is solving consensus among strangers or just decorating a database. Those are very different problems.
