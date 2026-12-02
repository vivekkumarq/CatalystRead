---
title: "Many Bitrates, One Watch: YouTube's Transcode and ABR Pipeline"
slug: "youtube-video-transcode-and-adaptive-bitrate"
description: "YouTube turns each upload into a ladder of encoded renditions and lets the player switch rungs as bandwidth changes, which is how video stays watchable on phones and TVs worldwide."
publishedAt: "2026-10-21"
updatedAt: "2026-10-21"
category: "YouTube"
tags:
  - Engineering at Scale
  - YouTube
  - Video
  - Infrastructure
sources:
  - title: "YouTube engineering: encoding and delivery"
    publisher: "Google / YouTube"
    url: "https://blog.youtube/"
  - title: "HTTP Live Streaming and DASH adaptive bitrate"
    publisher: "IETF / MPEG"
    url: "https://datatracker.ietf.org/doc/html/rfc8216"
---

A YouTube upload **isn't a file the player streams**.

It's a **job** that fans out into **many encoded versions**, all stored on a CDN:

- **resolutions**,
- **codecs** (H.264, VP9, AV1 over the years),
- sometimes **HDR** versus **SDR**,
- **audio tracks**.

**The player is adaptive.** The player then runs **adaptive bitrate (ABR)** logic:

- **pick a version** (a "rendition") whose bitrate fits the **current throughput** and **buffer**,
- **switch at segment boundaries** when conditions change,
- **avoid stalling**.

That pipeline is why a **4K upload** still plays on a **congested mobile link**.

It's also why **encoding cost**, not just storage, **dominates the economics** of a video site.

## The ladder is a product, and a bill

The set of renditions is called the **bitrate ladder**. Each rung is one quality level.

**Too few rungs, or too many.**

- **Too few** rungs, and users on middling networks **stall**, or see **blocky** video.
- **Too many** rungs, and you pay **encoding CPU** and **multiples of storage** for videos that will **never be watched in 1440p**.

**Codecs change the trade-off.** YouTube's ladder has evolved with codecs (like **AV1**) that are **more expensive to encode**, but **cheaper to deliver** for the same quality.

**Per-title encoding.** **Per-title** or **per-shot** encoding (Netflix popularized the terms; YouTube-scale systems do similar work):

- spends **more bits on complex scenes**,
- **fewer on static ones**,

instead of one bitrate ladder for everything.

**Encoding is a batch system with deadlines.**

- A short clip should become **playable quickly**, via a **fast preview encode**.
- The **full ladder fills in** afterwards.

**Keep a mezzanine.** Keeping a **mezzanine** (a **high-quality intermediate** copy) lets you **re-encode** when a new codec is worth the fleet CPU.

**Without a mezzanine**, you **can't economically migrate** the corpus.

## ABR: the player is a control loop

**Segments** (usually a few seconds long) are the **unit of switching**. **DASH** and **HLS** package those segments, plus a **manifest** listing them.

**The player's controller:**

- **estimates bandwidth**,
- **watches buffer health**,
- **chooses a rung**.

**The balance:**

- **too aggressive**, and you **buffer**,
- **too conservative**, and the video looks **worse than the network allowed**.

YouTube has published and iterated on these controllers, because they affect **watch time** as much as **recommendations** do.

**The CDN matters too.** **CDN placement** and **cache hit rate** interact with ABR.

- A **cache miss** on a **rare high-rung** segment can still **stall**, even on a good network, if the origin is far away.
- **Popular** videos are **warm at many bitrates**. **Long-tail** videos **aren't**.

**Prefetching** the **next segment at the current rung** is table stakes. **Prefetching every rung** is waste.

## How video encoding and ABR go wrong

**Bad manifests and misaligned keyframes.** **Clock-skewed manifests.** And **GOP structures** (groups of pictures) that **don't line up** across rungs, so a switch causes **visual artifacts**.

**Encoders must produce aligned keyframes across the ladder.**

**Audio drifting out of sync.** **Audio/video desync** after a switch.

**More streams in the same loop.** **Captions** and **multiple audio languages** are **extra streams** in the same control loop.

**Serving one encode.** A mid-size version:

- **never serve one encode**,
- serve a **small, aligned ladder**,
- **package in DASH/HLS**,
- invest in the **player's buffer logic** more than in a **custom container format**.

**Flipping every codec at once.** **Codec rollout is a fleet problem too.** You **can't** flip the corpus to AV1 on day one:

1. **Encode new uploads** first.
2. **Backfill popular titles.**
3. **Keep an H.264 rung** for old devices.

**Dishonest device capabilities.** **The player must advertise its capabilities honestly.**

A ladder that assumes **AV1** on a device that will **software-decode** it on the CPU will **drain batteries**. It looks like a "**video quality**" complaint, when it's really a **decode-cost** complaint.

## What to take away

- Encode a bitrate ladder with aligned keyframes, so the player can switch without artifacts.
- Ship a fast preview encode, then fill in the higher rungs asynchronously.
- Keep a mezzanine if you'll ever re-encode the corpus for a new codec.
- Tune ABR for buffer health, not peak quality. Stalls cost more than a lower rung.
- Size the ladder from measured networks and watch time, not from a marketing list of resolutions.
