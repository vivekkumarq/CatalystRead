---
title: "Zoom Video Mesh: Keeping Media Close When the Meeting Is Not in One Region"
slug: "zoom-video-mesh-and-media-routing"
description: "How Zoom's Video Mesh and cloud media routing try to keep RTP local to an enterprise while still reaching the global meeting fabric."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Zoom"
tags:
  - Engineering at Scale
  - Zoom
  - Networking
  - Real-Time Systems
sources:
  - title: "Zoom Video Mesh"
    publisher: "Zoom"
    url: "https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0063925"
  - title: "Zoom Engineering"
    publisher: "Zoom"
    url: "https://developers.zoom.us"
---

A Zoom meeting is a **distributed media problem**, wearing a **calendar invite**.

**Audio and video can't wait** for a leisurely trip through a generic HTTP CDN.

Packets have to meet in a **mixing or forwarding node**, and **where that node is** decides whether the call sounds like **a conversation**, or like a **satellite delay**.

- **Zoom's public cloud media network** is the default answer for **millions** of meetings.
- **Video Mesh** is the **enterprise** variant: Zoom-managed software nodes placed **on the customer's own network**.

So **meetings inside an office** don't **hairpin** out to the nearest public region and back.

## Mix, forward, and the cost of a hairpin

**The naive design.**

1. Every client sends media to a **cloud mixer**.
2. The mixer **composites or selects** streams.
3. It **sends them back**.

That's **operationally simple**, and **brutal on the WAN** when **fifty people in one building** call each other through a region **a continent away**.

**Local media with Video Mesh.** **Video Mesh nodes terminate media locally**, when all (or enough) participants are on the **same side of the firewall**.

When a **remote participant joins**, the local node **cascades** to Zoom's cloud.

**The cascade is the hard part.** You've invented a meeting that's **partly on-prem** and **partly on Zoom's backbone**. Its **bandwidth**, **encryption** and **failure domains** are **no longer one box**.

**Routing is also about capacity.** **Routing isn't only geography.** It's also **capacity**.

A node that's **CPU-bound on transcoding** will ruin a meeting **faster** than a **slightly longer network path**.

**A media plane with a cloud brain.** Zoom's **control plane** still handles **meeting metadata**, **authentication** and **signalling**.

**Video Mesh isn't a private Zoom.** It's a **media-plane optimization**, with a **cloud brain**.

## Why enterprises buy a media plane

There are three pitches, and they **conflict**:

**Data residency.** Keeping media **on-site** can satisfy a policy that **video shouldn't leave the building**, until a **home worker joins**, and the cascade **sends it out anyway**.

**WAN cost.** WAN cost **only drops** if the node is **actually used**. **Mis-zoned** clients will still go to the cloud.

**Quality.** Quality **only improves** if the local node is **healthy**. A mesh node running as a **VM on an overloaded host** is a **worse mixer** than Zoom's region.

**NAT still applies.** **Client connectivity** still involves **UDP**, **TCP fallback**, and sometimes **proxies**.

The mesh has to cope with the **same NAT reality** as the cloud. If the office firewall **can't reach the node** on the ports it expects, "**we deployed Video Mesh**" is just **a sticker on a rack**.

## How hybrid media routing goes wrong

**Flapping cascades.** A **cascade that flaps** as people join and leave, **renegotiating paths mid-sentence**.

**Certificate and clock failures.** An **on-prem node** with a **certificate** or **time-sync** problem that either:

- **fails open** to the cloud (a **policy surprise**), or
- **fails closed** (the **meeting dies**).

A mid-size version: treat media nodes as **production**, with:

- **capacity headroom**,
- **NTP**,
- a **tested overflow to the cloud** that matches the **legal policy you actually have**.

**Transcoding cliffs.** **Transcoding on the mesh** for **mixed codecs and resolutions** is a **CPU cliff**.

A single **large webinar-style meeting** can saturate a node **sized for huddle rooms**. **Pin large events** to the cloud, or to **dedicated nodes**.

**Split-horizon DNS.** **Split-horizon DNS** that **sometimes** resolves the mesh and **sometimes doesn't** sends **half the office to the cloud** and **half local**, then **cascades anyway**. **The worst of both.**

**Health checks that skip media.** **Health checks must include media**, not just **HTTP on the management port**.

**Building it yourself.** If you run this pattern **yourself** (a **local SFU** plus a **global SFU**):

- **define when a call may hairpin**,
- **measure round-trip time on audio**, not on the landing page.

**ICE and TURN** remain. **The mesh doesn't abolish NAT.**

**Document the overflow.** **Document the overflow.** A **dark node** shouldn't **black-hole Monday's all-hands**.

## What to take away

- Put the media plane near participants when they share a LAN. Keep signalling and identity in a control plane you can actually staff.
- Treat overflow to a global network as a designed path, with a policy that matches reality (remote users exist).
- Size mixers for transcoding cliffs, not for average huddle rooms.
- Monitor path round-trip time and cascade rate. A mesh that always cascades is just a new failure domain.
