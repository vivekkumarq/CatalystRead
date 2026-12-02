---
title: "HTTP/2 and HTTP/3: What Multiplexing Actually Changes for Real Apps"
slug: "http-2-and-http-3-what-multiplexing-changes"
description: "A practical look at how HTTP/2 and HTTP/3 multiplexing affect application design, when it helps, and where old HTTP/1.1 habits still hurt you."
publishedAt: "2025-09-22"
updatedAt: "2026-09-16"
category: "Performance"
tags:
  - Performance
  - Networking
  - Backend Engineering
  - Web Development
---

HTTP/1.1 pushed browsers into a culture of workarounds: domain sharding, image sprites, bundling everything into one giant JavaScript file, inlining small images as data URIs. All of that existed to dodge two limits. Browsers open only about six connections per host, and each connection could handle only one request at a time.

HTTP/2 removed the reason for most of those tricks, and HTTP/3 removed a different bottleneck underneath. It's worth understanding exactly what changed, because many teams still ship HTTP/1.1-era workarounds on HTTP/2 infrastructure, and that can make things worse.

## What multiplexing solves

HTTP/2 introduced binary framing and many concurrent **streams** over a single TCP connection. Instead of six parallel connections each handling one request at a time, you get one connection carrying dozens of requests and responses interleaved together. The head-of-line blocking that made HTTP/1.1 pipelining useless is gone, at least at the HTTP level.

That changes the maths on bundling. Joining every JavaScript module into one file made sense when each extra file cost a full round trip. With HTTP/2, many small, cacheable files can beat one big bundle: a one-line change no longer invalidates the cached copy of everything, and the browser only fetches what changed.

**Domain sharding actively hurts** under HTTP/2. Spreading files across `img1.example.com` and `img2.example.com` just forces extra TLS handshakes and connections, instead of reusing one multiplexed connection.

## Where HTTP/2 still gets stuck

HTTP/2 fixed head-of-line blocking at the HTTP layer, but not underneath. It still runs over **TCP**, which delivers bytes strictly in order.

If one packet is lost, **every** stream on that connection waits for the retransmission, even though the lost packet belonged to just one of them. On a lossy network (mobile data, satellite, crowded Wi-Fi), a whole page can hang over one dropped packet. It's like a single-lane road where one stalled car holds up everyone behind it.

## What HTTP/3 changes underneath

HTTP/3 replaces TCP with **QUIC**, which runs over UDP and handles reliability and multiplexing itself. Because QUIC tracks each stream separately, a lost packet only holds up the stream it belonged to, and the others keep flowing.

QUIC also merges the TLS handshake into its own connection setup. A new connection to a server you've visited before can often send data in the very first round trip (**0-RTT**). With TCP plus TLS, you usually need two round trips before any real data moves.

```
TCP + TLS 1.3:  SYN/SYN-ACK → TLS handshake → HTTP request
QUIC (0-RTT):   Combined handshake + HTTP request in one round trip
```

An underrated win is **connection migration**. QUIC identifies a connection by a connection id, not by IP address and port. So when a phone switches from Wi-Fi to mobile data, it can keep the same connection instead of starting again, which makes a real difference for mobile apps.

## What it means in practice

- **Serve from a single origin** where possible, stop sharding domains, and let HTTP/2 or HTTP/3 handle the parallelism.
- **Bundle where it removes repeated boilerplate,** but prefer several reasonably sized chunks over one monolith, so caching stays fine-grained.
- **Prioritise HTTP/3 for mobile-heavy or widely spread audiences,** where packet loss and network switching are common. The gains are much smaller on stable, fast wired connections.
- **Measure with real user data,** not lab tests. The benefits depend heavily on network conditions you can't reproduce on fast office Wi-Fi.

## A real way this goes wrong

One team keeps concatenating JavaScript out of HTTP/1.1 habit, switches to HTTP/2, and still ships a 4 MB bundle. Another opens 100 connections, thinking it helps HTTP/3, and the handshake cost dominates. A third blames HTTP/2's head-of-line blocking when the real problem is one huge, slow stream over a lossy link.

The mistake is treating the protocol as a silver bullet. Multiplexing helps many small files; it doesn't shrink the work. Measure first, then split or reduce the bytes.

## When protocols aren't the fix

If your origin server is CPU-bound and slow to send the first byte, chasing HTTP/3 won't help. Don't domain-shard on HTTP/2 the way people did in 2014. Get your payload to a sensible size first, then upgrade protocols.
