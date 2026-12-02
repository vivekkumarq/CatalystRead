---
title: "Routing Millions of Voice Calls Through Discord's SFU Infrastructure"
slug: "discord-voice-infrastructure-sfu-routing"
description: "How Discord's voice chat scales using selective forwarding units, UDP-based media transport, and globally distributed voice servers close to users."
publishedAt: "2025-08-18"
updatedAt: "2026-09-16"
category: "Discord"
tags:
  - Engineering at Scale
  - Discord
  - Voice
  - Real-Time Systems
---

Voice chat is Discord's oldest core feature, and it works under constraints almost opposite to the rest of the product.

- **Messages** can tolerate a few hundred milliseconds of delay without anyone noticing.
- **Voice** audibly degrades with latency budgets measured in **tens of milliseconds**.

Add the scale (millions of concurrent voice sessions) and users with wildly varying network quality, and Discord's voice infrastructure ended up with a fundamentally different architecture from its text and presence systems.

## Why a selective forwarding unit, not a mesh or a mixer

There are two classic designs for group voice calls. Discord chose neither in its pure form.

**A full mesh**: every participant sends audio directly to every other participant.

- It doesn't scale past a handful of people, because each client's **upload bandwidth** grows with every extra participant.

**A central mixer**: a server decodes everyone's audio, mixes it into one stream, and re-encodes it for each listener.

- It scales participant count better.
- But it costs a lot of **server CPU** to decode, mix and encode every channel.
- And listeners lose the ability to make their own choices, like muting one noisy person locally.

Discord built around the **selective forwarding unit (SFU)** model instead:

1. Each participant **uploads their audio once**, to a Discord voice server.
2. The SFU **forwards** each stream, without decoding or re-encoding it, to every other participant who needs it.

That keeps **server CPU low** (forwarding packets is far cheaper than transcoding audio), and keeps each client's **upload bandwidth to about one stream**, however many people are in the call.

```
participant A --upload--> SFU --forward--> participants B, C, D
participant B --upload--> SFU --forward--> participants A, C, D
```

## UDP, not TCP, on purpose

Discord's voice runs over **UDP**, not TCP. It accepts that packets may be lost.

TCP would avoid loss by retransmitting. But that causes **head-of-line blocking**: a whole audio stream stalls, waiting for one lost packet to be resent.

That's exactly the wrong trade-off for live audio. A single dropped packet leaves a tiny gap, which is far less disruptive than the delay of waiting for a retransmission.

Most real-time media protocols (like WebRTC's media transport) make the same choice. It reflects a broader principle: **for perishable, time-sensitive data, recency beats completeness**.

## Putting voice servers near people

Voice latency is very sensitive to physical network distance. So Discord runs voice servers in **many regions** worldwide, and routes each user to a **nearby** server, minimizing the round trip between a speaker and the SFU handling their channel.

When participants are spread across regions, Discord has to decide which region should host the call's SFU. It generally tries to **minimize the worst-case latency** across everyone, rather than defaulting to wherever the call's creator happens to be.

## What broke as they scaled

**Stage channels and large rooms turn an SFU into a bandwidth amplifier.** One upload becomes N forwards.

Without subscriptions (who's actually speaking, who's in range), you waste last-mile capacity. Discord's later voice work, including speaking detection and more selective forwarding, exists because "forward everyone to everyone" dies at stage-sized audiences.

**Real networks break naive UDP.** NAT, mobile networks and corporate firewalls get in the way. You need:

- ICE-style connectivity checks,
- fallbacks,
- jitter buffers that hide packet loss without adding lag.

**Choosing a region is a social-graph problem.** A server with members on three continents has no "nearest" SFU for everyone.

Minimizing the worst-case round trip, and **pinning a call** so members don't flap between locations, matters as much as the choice of codec.

**Crashes must not sound like hang-ups.** If a voice server crashes, the channel must move to another one without sounding like the call dropped. That's orchestration on a UDP fleet, not a typical HTTP rolling deploy.

**CPU stays low only while you don't transcode.** The moment you need recording, live transcription, or a client that can't receive Opus at some bitrate, you're back to mixer-like costs. Discord keeps that off the default path.

## The same idea for a smaller team

- For five-person calls, a mesh, or a single SFU box running something like mediasoup or LiveKit, is enough.
- Use UDP and WebRTC, not TCP audio.
- Put the server in one region where your users actually are.
- Add a TURN fallback for difficult networks.
- Don't build a global voice fabric until you've measured that **latency**, not missing features, is the complaint.
- Mute locally. Don't mix on the server unless you're recording.

## What to take away

- Match your media routing to the real cost structure. Forwarding is cheap. Transcoding is expensive. An SFU-style pass-through beats a mixer whenever you don't strictly need server-side mixing.
- For real-time, perishable data, prefer "best effort, keep moving" transport (UDP) over "guaranteed but possibly delayed" delivery (TCP). A late retransmit is often worse than a dropped packet.
- When latency is the binding constraint, route users to infrastructure by physical proximity, not just by load or convenience.
- When several architectures are valid (mesh, mixer, SFU), the deciding factor is usually which cost you can least afford at your target scale (bandwidth, CPU or flexibility), not which is conceptually simplest.
