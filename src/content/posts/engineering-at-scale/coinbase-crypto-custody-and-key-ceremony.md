---
title: "Coinbase Custody: Key Ceremonies, HSMs, and the Human Protocol Around Crypto Keys"
slug: "coinbase-crypto-custody-and-key-ceremony"
description: "How Coinbase-style crypto custody treats private keys as a ceremony-backed system of HSMs, quorums, and air gaps rather than a string in a config file."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Coinbase"
tags:
  - Engineering at Scale
  - Coinbase
  - Security
  - Cryptocurrency
sources:
  - title: "Coinbase Engineering"
    publisher: "Coinbase"
    url: "https://www.coinbase.com/blog/engineering"
  - title: "Coinbase Custody"
    publisher: "Coinbase"
    url: "https://www.coinbase.com/custody"
---

In a normal app, if a secret leaks, you rotate it.

In crypto custody, **the secret is the asset**. If an attacker who has the private key broadcasts a transaction, there's no chargeback.

Coinbase's custody and cold-storage practices, described in engineering and security posts over the years, rely on:

- **hardware security modules (HSMs)**,
- key material **split across locations**,
- **quorum approvals** (several people must agree),
- **key-generation ceremonies** that look more like nuclear safety procedures than `openssl genrsa`.

The software matters. But the **human protocol is load-bearing**.

## Ceremonies are distributed systems with clipboards

A **key ceremony** is a scripted procedure that covers:

- who is in the room,
- which devices are air-gapped (never connected to a network),
- how randomness is gathered,
- how key **shares** are produced (Shamir secret sharing, or HSM-native),
- how the ceremony is filmed or logged,
- how the HSM is initialized, so no single engineer can walk out with a working key.

The point isn't theatre. It's to make an undetected substitution hard, and to produce an audit trail that a regulator, and an incident reviewer, can believe.

**Hot and cold wallets.**

- **Hot wallets** still exist, because customers withdraw. They hold a limited amount, with automated policies and alarms.
- **Cold storage** holds the bulk, with a delayed, multi-party withdrawal path.

The **bridge** between them is where people try to be clever, and where most designs fail: a "convenience" hot top-up that skips the quorum.

## HSMs aren't magic. Policies are.

An HSM can refuse to sign unless a quorum of smartcards, or a policy engine, agrees.

That **policy** (amount limits, allowed destinations, time delays) is the real product. If the policy lives in a database the same app can rewrite, you've just got a software key with extra latency.

At Coinbase's scale, custody makes **policy changes as ceremonial as key generation**:

- two-person rules,
- constraints enforced in hardware,
- monitoring that treats any new destination as a threat until proven otherwise.

**Watch-only systems stay separate from signing.** Generating addresses and detecting deposits still need online systems, but those can be **watch-only**: they can see balances, but not sign. The signing keys stay offline until a withdrawal ceremony.

Confusing the two causes trouble both ways:

- A breach of the blockchain indexer becomes a "theft" story, even though the keys were safe.
- A signing box gets connected to the network, because someone wanted richer logs.

## How custody engineering goes wrong

**Failing open.** A hot wallet has an unlimited drain path, because the policy engine timed out and the code failed open. The fix: fail closed, cap how much the hot wallet holds, and alert on withdrawal velocity.

**Ceremony leftovers.** A laptop used for air-gapped key generation later rejoins the corporate network. Or a printed share sits in a desk drawer. The last step of the ceremony is destroying or securing every intermediate.

**Fake geographic splits.** Shares stored "in different regions" of the same cloud provider still share the same insider risk. A true split is legal and physical, not just a different availability-zone ID.

**What you think you signed.** Updates to HSM firmware, or to the code that builds unsigned transactions, can change what's actually being signed. Show a hash of the payload on an independent display.

**Keys in environment variables.** If you run any crypto keys, even for a game, never put them in environment variables.

**Untested backups.** Test restoring from backup shares on a schedule. An untested cold backup is a story you tell after the fire.

**Support tools that can withdraw.** Don't let customer-support tools build withdrawals. Support tickets are a social-engineering API.

Most companies aren't Coinbase. They should still copy **inventory caps** and **two-person production access**.

## What to take away

- Treat signing keys as needing a scripted ceremony, a quorum, and a fail-closed policy, not a config value.
- Separate hot inventory from cold storage, with a delayed, reviewed bridge between them.
- Keep watch-only indexing off the machines that can sign.
- Practise recovering key shares. An untested backup isn't a backup.
