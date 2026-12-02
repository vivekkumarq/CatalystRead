---
title: "From Peer-to-Peer to CDNs: How Spotify Actually Streams Audio"
slug: "spotify-audio-streaming-p2p-to-cdn-delivery"
description: "Why Spotify's early client-side streaming relied on peer-to-peer delivery, and why it later moved entirely to server and CDN-based delivery instead."
publishedAt: "2026-07-20"
updatedAt: "2026-09-16"
category: "Spotify"
tags:
  - Engineering at Scale
  - Spotify
  - Streaming
  - Networking
---

When Spotify launched in 2008, streaming a large on-demand music catalogue to a growing user base, with limited server infrastructure, was a genuine **bandwidth** problem.

Instead of a pure **client-server** model, where every playback request pulled directly from Spotify's servers, the early desktop client used a **peer-to-peer (P2P)** architecture: the same class of technology behind BitTorrent.

Audio came from three places:

- **other users' machines**, which took on a meaningful share of delivery bandwidth,
- **Spotify's own servers**,
- each client's **local disk cache**.

## Why peer-to-peer made sense early on

At launch, Spotify was a **small, capital-constrained** company.

- It was competing with **piracy**.
- Playback had to start **near-instantly** to feel legitimate against the alternatives.

Building all that server and bandwidth capacity **centrally** would have been expensive for a company that size.

With P2P, every extra user **already listening** to a popular track also became a small **source** of that track for other nearby listeners.

That meaningfully reduced how much bandwidth Spotify's own infrastructure had to carry, especially for the **popular tracks** that dominated listening.

## The trade-offs that eventually caught up with it

P2P brought real complexity:

- **Playback quality** depended partly on other users' machines and bandwidth, which Spotify didn't control.
- **Technical complexity**: NAT traversal, peer discovery, background networking.
- **User trust**: users were effectively **relaying data for others** through their own connection.

Meanwhile, the economics shifted:

- Server and bandwidth costs that were prohibitive for a **small startup** became far more affordable at Spotify's **later scale and revenue**.
- The operational and quality benefits of **controlling delivery entirely** became correspondingly more attractive.

## Moving fully to servers and CDNs

Spotify eventually **phased out P2P** entirely, moving to delivery from **its own servers** and **content delivery networks (CDNs)**, later further optimized after its move to Google Cloud.

That gave Spotify:

- **direct, predictable control** over playback quality and latency,
- a much **simpler client**, with no P2P networking logic,
- no more trust concerns about **relaying data through users' connections**, which had become less acceptable as user expectations about their own bandwidth shifted.

## How it goes wrong

Spotify's early P2P helper cut CDN bills when the catalogue and client base made peering worthwhile. It also brought NAT, ISP and security complexity that eventually **lost to cheap, ubiquitous HTTP CDNs**.

A mid-size version: use a **commercial CDN**, **immutable** audio segments, and **origin shields**. Don't build a peer protocol because a 2010 blog post made it look clever.

**Leftover P2P thinking.** Clients that fetch from unpredictable peers fail in **locked-down enterprise networks**, or on **cellular**, while your metrics still look fine on office Wi-Fi.

**Leaky encryption.** If peers can see segments in the clear, the **catalogue leaks**.

**URLs that defeat the cache.** Moving to a CDN with **signed URLs that expire too fast**, or **query strings that include the user ID**, means you pay the origin on **every listen**. Put identity in the **manifest or a cookie**, not the object key.

**Big launches.** Pre-announce popular **podcast drops** to the CDN, so caches are warm.

**Bad networks.** Adaptive bitrate for audio is less exciting than for video, but still needed. A single 320 kbps file will **buffer** in markets you want to win.

**Measuring the wrong thing.** Track the **rebuffer ratio**, not just the CDN hit rate.

If you still need P2P, treat it as a **cost optimization** with a **kill switch** back to pure CDN, not a core availability story.

## What to take away

- An architecture that fits your cost constraints at one stage (offloading bandwidth to P2P when central infrastructure is expensive for your size) can become the wrong trade-off once those constraints change. Revisit foundational decisions as your scale and economics shift.
- Any design that depends on infrastructure you don't control (users' machines, third-party networks) trades cost savings for predictability. Be explicit about whether that trade is still worth it as reliability expectations rise.
- Centralizing delivery on infrastructure you control often pays off in simpler operations and more predictable quality, even at higher direct cost, once you can afford it.
- Remove client complexity once the constraint that justified it is gone. Carried-along complexity keeps costing maintenance long after its reason has disappeared.
