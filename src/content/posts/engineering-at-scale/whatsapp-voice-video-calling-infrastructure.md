---
title: "Real-Time Voice and Video Calling on Top of a Messaging Backbone"
slug: "whatsapp-voice-video-calling-infrastructure"
description: "How WhatsApp built low-latency, end-to-end encrypted voice and video calling on infrastructure originally designed for asynchronous store-and-forward messaging."
publishedAt: "2026-01-08"
updatedAt: "2026-09-16"
category: "WhatsApp"
tags:
  - Engineering at Scale
  - WhatsApp
  - Real-Time Media
  - Networking
sources:
  - title: "WhatsApp Security Whitepaper"
    publisher: "WhatsApp"
    url: "https://www.whatsapp.com/security"
  - title: "Meta Engineering Blog"
    publisher: "Meta"
    url: "https://engineering.fb.com"
---

WhatsApp's core messaging system was built to guarantee **eventual delivery**:

- **hold** a message safely if the recipient is offline,
- **retry**,
- let it arrive **whenever** the device reconnects, however long that takes.

**Calling turns that assumption inside out.**

- A voice or video call is only useful if audio and video arrive within **tens of milliseconds** of being captured.
- A packet that arrives **late is worthless**. It should be **skipped**, not retried.
- A call that **can't set up a low-latency path** in real time has **effectively failed**, even if every network link is technically working.

Adding that requirement on top of a **store-and-forward** platform meant building what amounts to a **second, differently optimized system**, not just a new message type.

## Signalling and media are two different problems

**Signalling: setting up the call.** Setting up a call involves:

- **ringing** the other person,
- negotiating whether both sides support **video**,
- agreeing on **codecs**,
- handling someone **declining** or **missing** the call.

These are **small, latency-tolerant control messages**, which behave like any other message needing **reliable** delivery. So they're a natural fit for WhatsApp's **existing messaging infrastructure**.

**Media: the live stream.** Once a call **connects**, the actual **audio and video packets** take an **entirely different path**. They're **streamed directly and continuously** between endpoints, **not persisted** and routed through store-and-forward.

**Why separate them.** Separating **signalling** from **media** lets WhatsApp:

- **reuse** mature messaging infrastructure for call setup,
- give the live stream **its own transport**, optimized purely for **throughput and latency**, with **no expectation** that any single packet must arrive.

## Encrypting a stream instead of a stored message

Calls are **end-to-end encrypted**, using the **same Signal Protocol session** two devices already share for text.

**Encrypting a stream is different.** A call needs a **continuous stream of frames** encrypted and decrypted **in real time**, fast enough to **never add noticeable lag**.

Keys are **derived from the call session**, rather than running a **full key exchange per packet**.

**Built to tolerate loss.** Real-time media **tolerates loss, but not delay**. So the encryption scheme must cope with the fact that **some packets will never arrive**.

Unlike a text message, there's **no retry that makes sense** once a video frame's moment has passed.

## Scaling calls beyond two people

**Group calling multiplies the problem.**

Instead of one encrypted stream between two devices, every participant potentially needs a stream **to and from every other participant**. That gets **expensive fast** on mobile networks with **limited, variable bandwidth**.

WhatsApp's group call size grew over time, from **a small handful** to **far larger** numbers. That required:

- moving away from a **pure mesh** (direct connections between every pair of devices),
- towards an architecture that can **relay and mix streams** more efficiently,
- **adapting each person's outgoing quality** to their **actual network**, instead of forcing everyone to the **lowest common denominator**.

## How calling on a chat stack goes wrong

WhatsApp calling is a **different reliability world** from store-and-forward chat: **NAT traversal**, **relays**, **codecs**, **packet loss**.

**Shared servers.** Routing calls through the **same chat servers** that hold **millions of idle TCP sessions**, so a **call-setup storm hurts messaging**.

A mid-size version:

- a **separate signalling path**,
- a **TURN relay fleet** with a **budget**,
- a **fallback to audio** when video can't hold up.

**Relays in the wrong place.** A **relay in the wrong geography**, adding **400 ms**. Users say "**WhatsApp is broken**", even though chat is fine. **Measure round-trip time** and **hairpin rate**.

**Mobile OS restrictions.** **Mobile OS permissions and background rules** that **kill the call** when the chat app is optimized away. That's a **client incident**.

**Group call costs.** **Group calls multiply SFU** (selective forwarding unit) **cost**. **Cap and degrade.**

**Slow crypto setup.** **End-to-end encrypted calling** adds **key agreement** to the setup path. A **slow crypto step** looks like **ringing forever**. **Time out loudly.**

**Build or buy.** If you **can't staff WebRTC**, **buy a CPaaS** and keep chat. Understand **ICE/TURN** before you customize.

**Testing on office Wi-Fi.** **Packet-loss concealment** and **jitter buffers** **are the product** on cellular. **Test on lossy networks**, not the office LAN.

**Emergency calling rules.** **Emergency calling** and **lawful-intercept** rules **differ** from chat. **Don't assume.**

**Borrow:** isolating **real-time media** as **its own service level**.

**Avoid:** a **weekend WebRTC demo** glued onto the **message socket**.

**Problems chat dashboards never show.** Calling also fails in ways **chat dashboards never show**.

**A bad relay path.** **ICE can succeed to a relay**, while the selected candidate pair **hairpins through a far-away point of presence**, because the first pair "worked" on a **poor RTT sample**.

- **Probe quality periodically after connecting**, not just at setup.
- Be willing to **restart ICE** when loss **stays high**.

**Relay abuse.** **Symmetric NAT** and **carrier-grade NAT** still send a **large fraction** of mobile calls through **TURN**.

Treat **relay minutes** as a **cost centre**, with **per-user abuse caps**, or a **botnet** will use you as **free bandwidth**.

**Optimistic codecs.** **Codec negotiation** that prefers a **high-bitrate profile** on a **2G-class radio** looks like a **hang**: the ring completes, then the **first keyframe never arrives**.

**Start conservative**, and **step up** once the network proves it can cope.

**One-way audio.** **One-way audio** is usually a **permission**, **Bluetooth routing**, or a **mute-state mismatch**, not "**the SFU is down**".

Give on-call a **client breadcrumb** in the call ID:

- the **selected candidate**,
- the **codec**,
- **round-trip time**,
- **fraction of packets lost**.

**Recording and voicemail.** **Recording and voicemail**, if you add them, are a **second media path**, with **consent and retention** rules.

Bolting them onto the live mixer **without a separate store** is how you **leak a call into logs**.

**Soak testing.** Run a **soak test on real cellular traces**. **Office Wi-Fi** will certify a stack that **dies on trains**.

## What to take away

- Real-time and store-and-forward are different reliability models. Don't force a system built for eventual delivery to also carry live streams. Give each its own transport.
- Reuse existing reliable-delivery infrastructure for control and signalling messages, even when the stream they set up has completely different latency needs.
- Design stream encryption to tolerate loss gracefully. A scheme that assumes every unit must arrive doesn't fit real-time media.
- As groups grow, mesh topologies (every peer connected to every peer) stop scaling well before encryption or codec choices become the bottleneck. Plan the topology change earlier than seems necessary.
