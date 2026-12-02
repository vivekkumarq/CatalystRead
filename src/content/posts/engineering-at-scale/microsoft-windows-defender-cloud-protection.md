---
title: "Cloud Verdicts: Windows Defender's MAPS Loop Against Fresh Malware"
slug: "microsoft-windows-defender-cloud-protection"
description: "How Microsoft Defender uses local sensors plus cloud-side reputation and ML verdicts so a newly seen binary can be blocked without waiting for a monthly signature drop."
publishedAt: "2026-10-01"
updatedAt: "2026-10-01"
category: "Microsoft"
tags:
  - Engineering at Scale
  - Microsoft
  - Security
  - Windows
sources:
  - title: "Microsoft Defender Antivirus cloud protection"
    publisher: "Microsoft Learn"
    url: "https://learn.microsoft.com/en-us/defender-endpoint/cloud-protection-microsoft-defender-antivirus"
  - title: "Microsoft Active Protection Service (MAPS)"
    publisher: "Microsoft Learn"
    url: "https://learn.microsoft.com/en-us/windows/security/threat-protection/microsoft-defender-antivirus/configure-microsoft-active-protection-service-windows"
---

Signature files shipped on a schedule are **always late** to a brand-new binary.

Attackers mutate faster than DVD-era antivirus catalogues.

**Windows Defender's cloud protection** (historically **MAPS**, the Microsoft Active Protection Service) changes the control loop:

1. The endpoint still runs a **local engine**.
2. When it sees an **unknown**, or **low-reputation**, file, it can **query Microsoft's cloud** with metadata, and, depending on policy, a **sample**.
3. It applies the **verdict** before the process finishes launching.

The cloud sees the **first appearance** of a hash across **hundreds of millions** of machines. That's a sensor network no local engine can match.

## What actually leaves the machine

**Privacy** and **enterprise policy** dominate this design.

**Default cloud protection sends metadata**, not every byte of every executable:

- **hashes**,
- **signer**,
- **size**,
- **first-seen behaviour**.

**Automatic sample submission is configurable.** A line-of-business binary that looks statistically weird is **still confidential**.

**The engineering problem:** make the metadata rich enough to classify **packed malware**, without shipping the payload every time.

**Cloud detonation** (running the sample in a **sandbox**) handles ambiguous cases. It takes **minutes**:

- too slow for a **blocking**, synchronous verdict,
- useful for **follow-up**, and for **updating the reputation store**.

**Synchronous blocking needs a tight timeout.**

If the cloud is unreachable, the endpoint must **fail open** or **fail closed**, according to policy.

- **Consumer defaults** tend to **fail open**, for availability.
- **Some enterprise "block at first sight" modes** wait longer, or **deny unknowns** by default.

That policy fork **is** the product. There's no globally correct answer, only an **explicit** one.

## Reputation, models, and poisoning

**The fast path is a hash reputation table**: seen-bad, seen-good, or unknown.

**Unknowns go to models.** They look at:

- **static features** of the file,
- the **graph** of who signed what,
- which **URLs** delivered the file,
- how many machines **ran it** without a later complaint.

**The graph is also an attack surface.** **Poisoning** means getting a benign-looking sample into the "good" set, or flooding the cloud with junk.

That's why Microsoft **doesn't** treat first-seen prevalence as **proof of safety**.

**"Signed by a known vendor"** is a **strong** feature, and a **weak** guarantee: stolen certificates exist. The cloud pipeline has to be able to **revoke**.

**Endpoint performance is a shipping constraint.**

- Scanning on **every file open** already fights Windows I/O.
- Adding a **network round trip** for every unknown executable would **freeze logon**.

So Defender:

- **caches** verdicts,
- **batches** requests,
- **excludes** paths enterprises mark as trusted.

**False positives at cloud scale are incidents.** A bad classification of a **popular installer** bricks help desks worldwide. So:

- new models are **rolled out in stages**,
- a **kill switch** reverts to signatures-only.

## A pattern broader than antivirus

The architecture applies well beyond antivirus:

- a **local, conservative** engine,
- a **cloud aggregator** with a global view,
- a **timeout**,
- a **policy for disconnection**.

Browser **Safe Browsing** lists and mobile **app stores** use the same shape.

The Microsoft-specific lesson is operational: **the sensor network is the product**. Every extra bit you upload must **survive privacy review**, and still arrive **in time to block execution**.

## What to take away

- Pair a local detector with a cloud reputation store. First-seen global context beats a monthly file on disk.
- Bound the cloud call with a timeout, and an explicit fail-open or fail-closed policy for each environment.
- Send metadata first. Uploading samples is a separate, policy-gated path.
- Stage model and list rollouts, with a revert that doesn't require patching every endpoint within the same hour.
- Cache verdicts and exclude known-good paths, so the protection loop doesn't become a login-time outage.
