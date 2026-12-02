---
title: "Spectre and Meltdown: Speculative Execution as a Leaky Abstraction"
slug: "spectre-meltdown-speculative-execution"
description: "Kocher et al. and Lipp et al.: how mispredicted paths leave traces in caches, and what isolation still means after the 2018 papers."
publishedAt: "2026-08-26"
category: "Security"
tags:
  - Security
  - Hardware
  - Side Channels
  - Isolation
sources:
  - title: "Spectre Attacks: Exploiting Speculative Execution"
    author: "Paul Kocher et al."
    publisher: "IEEE S&P 2019"
    url: "https://spectreattack.com/spectre.pdf"
  - title: "Meltdown: Reading Kernel Memory from User Space"
    author: "Moritz Lipp et al."
    publisher: "USENIX Security 2018"
    url: "https://meltdownattack.com/meltdown.pdf"
---

Modern CPUs guess. To stay fast, they run instructions **speculatively**: down the branch they predict will be taken, or as if a permission check has already passed. If the guess was wrong, they roll back the results.

Kocher and others (Spectre) and Lipp and others (Meltdown) showed that not everything gets rolled back. Hidden **microarchitectural** state, such as which cache lines are loaded and what the branch predictor has learned, can stay changed.

So a secret value can decide which cache line becomes "warm". An attacker then measures how fast different memory locations load, and works out the secret one bit at a time. It's like working out which page of a book someone read by noticing which page is still warm from their hand.

## Meltdown versus Spectre, in practice

**Meltdown** (a "rogue data cache load") let ordinary programs on some Intel chips speculatively read kernel memory, because the permission check happened too late. The fixes were **KPTI** (kernel page-table isolation) and, later, new silicon. On unpatched 2017-era hardware it's still a live CVE. On current hardware, Meltdown-style holes are mostly in the "mitigations applied" column.

**Spectre** is a whole family:

- **Variant 1, bounds-check bypass.** The CPU speculates past `if (i < len)`, reads `arr[i]` anyway, then uses that value to index a second array whose access time the attacker measures.
- **Variant 2, branch target injection.** The attacker trains the indirect-branch predictor so the victim speculatively jumps to a useful piece of code (a "gadget").

Later variants use other predictors and buffers.

Software defences include `lfence` barriers, retpolines, restricted speculation and compiler options. They all cost CPU cycles, and cloud providers switch them on or off per CPU generation.

```text
speculative: read secret → touch probe[secret*256]
architecturally: squash
microarch: probe line still warm → attacker times
```

## What application developers still own

You can't code around every Spectre gadget, especially in a JIT. Browsers responded by isolating sites into separate processes, making timers less precise, and disabling shared memory in some contexts, because JavaScript turned out to be a practical way to launch Spectre remotely.

JITs like V8 and the JVM shipped their own mitigations, so keep runtimes up to date. And **constant-time cryptography** still matters: speculation is one more way that code depending on secret data can leak it.

**Sharing hardware between tenants** is what made these papers an existential threat for cloud computing. If two VMs share a CPU core, speculative leakage is in scope. On a single-tenant machine it matters less than, say, SQL injection. But CI runners that execute untrusted code on the same kernel as your secrets are much closer to the papers' scenario.

## Talking about it without theatre

Record CPU microcode, kernel, hypervisor and runtime versions in your security baseline. Know which mitigations are switched on (check the speculation flags in `lscpu`, or your cloud's CPU feature docs) and how much latency they cost. And never disable mitigations "for Java benchmarks" on a host shared with other tenants.

The diagrams of the "probe array" in the two original papers are still the clearest explanation around. Think of isolation as a stack: process, kernel, hypervisor and silicon, and every layer can leak. Speculative execution was supposed to be invisible. The 2018 papers are why threat models no longer say so.
