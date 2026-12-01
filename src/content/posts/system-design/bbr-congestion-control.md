---
title: "BBR: Congestion Control That Tries to Model the Pipe, Not the Drops"
slug: "bbr-congestion-control"
description: "Cardwell et al. in ACM Queue: bottleneck bandwidth and RTT, why bufferbloat broke loss-based control, and what BBRv2 still argues about."
publishedAt: "2026-08-26"
category: "System Design"
tags:
  - System Design
  - Networking
  - Congestion Control
  - Latency
sources:
  - title: "BBR: Congestion-Based Congestion Control"
    author: "Neal Cardwell, Yuchung Cheng, C. Stephen Gunn, Soheil Hassas Yeganeh, Van Jacobson"
    publisher: "ACM Queue, 2016"
    url: "https://queue.acm.org/detail.cfm?id=3022184"
  - title: "BBRv2: A Model-Based Congestion Control"
    publisher: "IETF / Google"
    url: "https://datatracker.ietf.org/meeting/104/materials/slides-104-iccrg-an-update-on-bbr-00"
---

**Congestion control** is how a sender decides how fast to push data so it doesn't overwhelm the network. The traditional algorithms, Reno and CUBIC, treat a lost packet as the sign that the path is full. That worked when network buffers were small.

Today many routers and modems have huge buffers, a problem called **bufferbloat**. Packets wait in a growing queue for hundreds of milliseconds before any are dropped. So CUBIC keeps filling the buffer, delay shoots up, and a speed test still looks fine. A video call on that connection feels laggy even though "the internet is fast".

Cardwell, Cheng, Gunn, Yeganeh and Jacobson described **BBR** (Bottleneck Bandwidth and Round-trip propagation time) in ACM Queue. Instead of waiting for losses, BBR estimates the two numbers that describe the pipe and sends at a matching pace.

## The model

BBR measures two things:

- **Bottleneck bandwidth** (`BtlBw`): how fast data is actually being delivered.
- **Minimum round-trip time** (`RTprop`): the smallest delay seen recently, which is the delay with no queue.

Multiply them and you get the **bandwidth-delay product**: how much data should be in flight to use the full pipe without building a queue.

Every so often BBR sends a little faster to check whether more bandwidth has appeared, then backs off to re-measure the minimum delay, so a queue that never drains doesn't get mistaken for the "normal" delay.

```text
in_flight ≈ BtlBw × RTprop
too little: underfill the path
too much:  build a queue, inflate RTT, hurt everyone
```

**Pacing**, spreading packets out evenly instead of firing them in bursts, is essential. Dump a big burst onto the network card and you recreate the very queues BBR was trying to avoid. Both the Linux kernel version and QUIC's version put a lot of work into pacing, and into not starving connections that use CUBIC. Sharing fairly is the political side of congestion control.

## What deployment taught us, including the bad parts

At Google, BBR cut latency for YouTube and search on bloated connections while keeping throughput competitive. But independent tests later showed that the first version, **BBRv1**, could be **unfair** to CUBIC traffic sharing the same link, and could cause packet loss on links with small buffers or when many BBR connections competed. **BBRv2** started reacting to loss and ECN signals and probes more cautiously.

So if you switch a whole fleet with `net.ipv4.tcp_congestion_control=bbr` because a blog said it's faster, you might be pushing queueing pain onto everyone else sharing your bottleneck.

BBR also isn't a magic WAN accelerator. It can't create bandwidth. What it does is stop your stack from mistaking buffer delay for unused capacity. Inside data centres that already use DCTCP or ECN-based control, the right algorithm may already be in place; putting BBR on internal service-to-service traffic is an experiment, not a default.

## How to evaluate it properly

- Compare **application latency** in an A/B test, not just iperf numbers.
- Watch round-trip time histograms and retransmission rates.
- Consider what else is on the path, such as mobile carriers and home cable modems.
- Test many connections in parallel, and test the reverse direction.
- QUIC's user-space BBR may behave differently from the kernel's, so measure the stack you actually run.

Read the Queue article for the bufferbloat diagnosis and the two-number model, and treat the differences between BBRv1 and BBRv2 as a live compatibility issue. The network is shared: your speed-up can become someone else's queue. That's why "model the pipe" is such a strong idea, and why flipping one setting isn't a complete plan.
