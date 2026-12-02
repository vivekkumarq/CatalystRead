---
title: "Rowhammer: When DRAM Integrity Is Not a Software Invariant"
slug: "rowhammer-hardware-fault-attacks"
description: "Kim et al. and the follow-on literature: adjacent-row bit flips, TRR's incomplete story, and why 'userspace cannot flip bits' stopped being true."
publishedAt: "2026-08-25"
category: "Security"
tags:
  - Security
  - Hardware
  - Memory Safety
  - Side Channels
sources:
  - title: "Flipping Bits in Memory Without Accessing Them: An Experimental Study of DRAM Disturbance Errors"
    author: "Yoongu Kim, Ross Daly, Jeremie Kim, Chris Fallin, Ji Hye Lee, Donghyuk Lee, Chris Wilkerson, Konrad Lai, Onur Mutlu"
    publisher: "ISCA 2014"
    url: "https://users.ece.cmu.edu/~yoonguk/papers/kim-isca14.pdf"
  - title: "TRRespass: Exploiting the Many Sides of Target Row Refresh"
    author: "Pietro Frigo et al."
    publisher: "IEEE S&P 2020"
    url: "https://comsec.ethz.ch/wp-content/files/trrespass_sp20.pdf"
---

DRAM stores each bit as a tiny electrical charge. In modern chips the cells are packed so tightly that opening one row over and over can disturb the charge in neighbouring rows. Kim and others (ISCA 2014) showed that ordinary user programs can do this on purpose, "hammering" one row until bits flip in the row next to it. This is **Rowhammer**.

It means memory integrity is no longer just the compiler's and the MMU's job. If an attacker can get something valuable, like page tables, cryptographic keys or Java object headers, placed next to a row they hammer, a single flipped bit can become extra privilege.

## How it really works

Memory controllers map physical addresses to banks, ranks and rows in chip-specific ways. Hammering isn't simply `memset`. It's an access pattern that keeps activating rows next to the victim without letting the victim refresh cleanly.

Attackers have found several patterns:

- **double-sided** hammering, which attacks a victim row from both sides;
- **many-sided** patterns (TRRespass);
- **non-temporal stores** that skip the CPU cache.

The cache-skipping matters because otherwise the cache would absorb the repeated accesses before they ever reach the DRAM.

The vendors' answer was **Target Row Refresh** (TRR): spot rows being accessed heavily and refresh their neighbours. Frigo and others, and later work, showed that TRR on many chips was a simple heuristic, not a guarantee. New access patterns still flipped bits on "protected" memory sticks.

**ECC memory** turns some flips into detectable errors, but misses others, especially when several bits flip at once. ECC alone isn't a Rowhammer strategy.

```text
aggressor row  A  A  A  A  A  (many activations)
victim row     bit unexpectedly 1→0 or 0→1
```

## What software can still do

You can't patch physics from a JAR file. What you can do:

- Keep firmware and microcode up to date.
- Prefer platforms with documented refresh mitigations.
- Isolate memory, so untrusted code doesn't share a bank neighbourhood with page tables. That's hard on general-purpose clouds.
- Don't run workloads that distrust each other on the same machine, if your threat model includes these physical attacks.

When JavaScript-based hammering was in the news, browsers restricted `clflush` and the precise timing available through `SharedArrayBuffer`. That reduced harm; it didn't close the problem.

For high-assurance systems, treat DRAM as something that can occasionally lie. Remote Rowhammer from the cloud is harder than local attacks, but research keeps narrowing the gap. Don't write "we use Java, so memory is safe" in a threat model that includes bit flips in the JVM heap. Memory-safe languages still trust the hardware underneath.

## What to do in a design review

If the attacker can only reach you over HTTP, fix the boring bugs first. If the attacker can run native code on the same host (CI runners, multi-tenant cloud machines, browsers running WebAssembly), mention Rowhammer in the same breath as speculative execution. Both are hardware faults that break the isolation your language promises. And if you have ECC, monitor corrected errors: a sudden spike is a signal.

Read Kim and others for the original measurements, and TRRespass for why "the memory has TRR" doesn't close the ticket. Then keep your threat model honest about shared DRAM.
