---
title: "Zoom on the Wire: WebRTC, Custom Codecs, and Why a Browser Is Never the Only Client"
slug: "zoom-webrtc-and-custom-codecs"
description: "How Zoom balanced WebRTC in the browser against native clients with aggressive codec and transport choices that a web stack alone would not allow."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Zoom"
tags:
  - Engineering at Scale
  - Zoom
  - WebRTC
  - Real-Time Systems
sources:
  - title: "Zoom Developer Platform"
    publisher: "Zoom"
    url: "https://developers.zoom.us"
  - title: "WebRTC"
    publisher: "W3C / IETF"
    url: "https://webrtc.org"
---

Zoom **didn't win by waiting** for browsers to become a complete video operating system.

**Native clients** could:

- **pick codecs**,
- **tune congestion control**,
- **fall back** across UDP, TCP, and proprietary tricks a browser tab **can't always match**.

**The browser still matters.** A join link that requires a **200 MB download** loses the meeting that **starts in ninety seconds**.

So Zoom's engineering story is a **dual stack**:

- **WebRTC**, where the web is the right container,
- a **native media engine**, where **packet loss**, **CPU** and **screen sharing** demand more.

## WebRTC is a contract, not a quality ceiling

**What WebRTC gives you.** WebRTC gives you:

- **ICE** (for NAT traversal),
- **DTLS-SRTP** (for encrypted media),
- a **peer connection** model NAT-traversal people already understand.

**A Zoom meeting isn't peer-to-peer.** For Zoom, a meeting is **rarely** a connection to **another person**. It's a connection to a **media server**, doing **SFU-style forwarding** or **mixing**, depending on the era and meeting type.

**Simulcast and layering.** **Simulcast** and **layered coding** let the server **forward a quality each receiver can handle**, without **decoding every sender at full rate** in the cloud.

**Browsers vary.** Browsers have **improved** at this. They **still vary** by **OS**, **GPU**, and **which hardware encoder** is actually exposed.

**Why custom codecs.** **Custom or highly tuned codecs** on native clients exist because video is a **CPU and bandwidth budget**.

A codec that looks great **in a lab at 2 Mbps** may **melt a 2018 laptop** when there are **twenty tiles**.

Zoom's native stack invested in:

- its own optimizations around **H.264**, and later **more efficient codecs**,
- **screen-share modes** that treat **text slides** differently from **camera noise**.

The **browser path** has to pick from the codec menu that **WebRTC and CDNs** will **actually interoperate** with.

## Congestion, recovery, and ugly networks

**The real Zoom network is:**

- **hotel Wi-Fi**,
- a **corporate proxy** that **blocks UDP**,
- a **mobile handoff**.

**Native clients react faster.** **Native clients** can implement custom **retransmission**, **forward error correction** and **bandwidth estimation** that react in **tens of milliseconds**.

**WebRTC's congestion control** has improved (**GCC** and successors). But **product-level decisions** live in **Zoom's media engine and SFU**, not in the W3C spec:

- **which participant's video to drop first**,
- **when to freeze a tile** instead of **scrambling it**.

**Audio is unforgiving.** **Opus** in WebRTC is **excellent**. Zoom still has to keep these **coherent across mixed clients**:

- **echo cancellation (AEC)**,
- **noise suppression**,
- **jitter buffers**.

A meeting where the **browser user sounds like a tunnel** and the **native user is fine** becomes a support ticket that looks like "**Zoom is broken**", not "**two different audio pipelines**".

## How dual media stacks go wrong

**Silent degradation in the browser.** A feature that **works on desktop**, and **silently degrades in WebRTC**, **without the UI saying so**:

- **virtual backgrounds**,
- certain **stereo layouts**,
- a **codec**.

**Users compare screenshots.**

A mid-size version:

- a **capability matrix per client**,
- **tests** that join a meeting with **one browser** and **one native client** on a **lossy link**.

**Forcing TCP fallback.** **Forcing TCP or WebSocket fallback** for everyone behind a firewall "**to make it work**" makes it work **poorly**.

**Keep UDP as the primary path**, and **instrument the fallback rate**.

**Buggy hardware encoders.** **Hardware encoder bugs.** A GPU that **advertises H.264** and produces **artifacts** looks like a **Zoom defect**.

Offer a **software fallback**, and a way to **disable hardware encoding**.

**4K screen share to phones.** **Screen sharing at 4K** to a dozen **mobile viewers** is a **denial-of-service you inflict on yourself**. **Cap it, and layer it.**

**Peer-to-peer at webinar scale.** If you build a meeting product, **don't assume WebRTC peer-to-peer scales** to a webinar. **Put an SFU in the middle early.**

**Version skew during codec rollout.** **Version skew** during a **codec rollout** is **split brain**: some participants **can't decode**.

**Gate the codec on a meeting-wide minimum**, not **per-sender optimism**.

## What to take away

- Use WebRTC for reach, and keep a native media engine for the networks and CPU budgets browsers can't fully control.
- Put an SFU in the middle before you need webinar scale. A peer-to-peer mesh dies at modest group sizes.
- Instrument UDP versus TCP fallback, and treat a high fallback rate as an incident, not a success.
- Roll out codecs meeting-wide, with a minimum client version, not sender by sender.
