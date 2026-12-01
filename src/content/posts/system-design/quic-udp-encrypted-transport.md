---
title: "QUIC: Encrypted Transport on UDP, and Why TCP's Handshake Became the Enemy"
slug: "quic-udp-encrypted-transport"
description: "Langley et al. and the IETF QUIC RFCs: TLS 1.3 in the handshake, streams over UDP, and the middlebox tax HTTP/2 never escaped."
publishedAt: "2026-08-21"
category: "System Design"
tags:
  - System Design
  - Networking
  - QUIC
  - HTTP/3
sources:
  - title: "The QUIC Transport Protocol: Design and Internet-Scale Deployment"
    author: "Adam Langley et al."
    publisher: "SIGCOMM 2017"
    url: "https://dl.acm.org/doi/10.1145/3098822.3098842"
  - title: "RFC 9000: QUIC: A UDP-Based Multiplexed and Secure Transport"
    publisher: "IETF"
    url: "https://www.rfc-editor.org/rfc/rfc9000"
---

A normal HTTPS page load stacks three protocols: TCP, then TLS for encryption, then HTTP/2. Each adds handshake round trips before any data flows. On top of that, network boxes along the way (firewalls, NATs, "accelerators") got so used to TCP's exact shape that TCP became almost impossible to change.

There's another problem. HTTP/2 lets many requests share one connection, but TCP delivers everything in one strict sequence. One lost packet stalls **every** request behind it until it's re-sent. That's called **head-of-line blocking**.

**QUIC** (designed by Langley and others at Google, now the IETF standard RFC 9000) fixes this. It runs its own independent streams on top of **UDP**, builds **TLS 1.3** into its own handshake, and encrypts almost everything, including packet numbers. Since middleboxes can't see inside, they can't "optimise" the protocol into a corner.

## One round trip is the goal

On a first connection, the encryption setup and connection settings travel together in the same packets, so the client can send real data sooner. A returning client can even send data immediately (**0-RTT**), with the same replay risks TLS already documents.

A connection is identified by a **connection ID**, not just the IP-and-port combination. So when your phone moves from Wi-Fi to mobile data and gets a new IP address, the connection can carry on instead of starting over.

```text
TCP:  SYN → SYN-ACK → ACK, then TLS, then HTTP
QUIC: ClientHello + transport params in UDP, server replies, app data sooner
```

QUIC handles lost packets itself, with its own acknowledgements. And streams really are independent: losing a packet for stream 4 doesn't hold up stream 7, unlike HTTP/2 over TCP. That's the head-of-line fix people actually wanted from HTTP/2.

## UDP is a practical and political choice

Many corporate networks throttle or block UDP except for DNS, so HTTP/3, which runs over QUIC, always needs a fallback to HTTP/2 over TCP.

On the server side, things that used to live in the operating system's TCP stack, like pacing, congestion control (often CUBIC or BBR) and buffering, now live in a library. Implementations such as cronet, quiche, msquic and nginx's become part of your reliability story: a bug in that library is a transport outage.

Google's SIGCOMM 2017 paper reports lower latency, especially on mobile, and the ability to improve congestion control without waiting for operating system updates. That speed of change is the hidden point. TCP's congestion control ships with the OS; QUIC's ships with your app or a library you control.

## What to measure before turning it on

- How long handshakes take, and how often 0-RTT is accepted.
- How many of your users have UDP blocked.
- CPU used per gigabyte sent, since encryption and the user-space stack cost more.
- Slowest-request latency when packets are being lost.

At high volume, network card features that batch packets (packet coalescing, GSO/GRO) matter. And if layer-4 load balancers sit in front of QUIC, they must route by connection ID. Otherwise, when a client changes IP or connection ID, its packets reach the wrong machine.

QUIC isn't "UDP is faster"; UDP has no magic. QUIC matters because, being encrypted and running in user space, it can keep evolving. If your traffic is long-lived, stays inside the data centre and already runs on well-tuned TCP, the gain may be small. If your users are on patchy mobile networks and you still spend three round trips before the first byte of HTML, the paper is describing your dashboard.

Read RFC 9000's core rules and Google's deployment paper. Then check whether your edge already speaks HTTP/3, and whether your health checks assume TCP behaviour, like connection resets, that QUIC doesn't have.
