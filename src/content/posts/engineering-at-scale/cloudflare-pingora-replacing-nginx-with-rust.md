---
title: "Pingora: Retiring NGINX for a Rust Proxy Framework"
slug: "cloudflare-pingora-replacing-nginx-with-rust"
description: "How Cloudflare replaced its NGINX-based proxy layer with Pingora, a Rust framework built for memory safety and lower resource use at edge scale."
publishedAt: "2025-07-22"
updatedAt: "2026-09-16"
category: "Cloudflare"
tags:
  - Engineering at Scale
  - Cloudflare
  - Rust
  - Networking
  - Proxy
sources:
  - title: "Pingora: A New Proxy That Connects Cloudflare's Users to the Internet"
    publisher: "Cloudflare Blog"
    url: "https://blog.cloudflare.com"
---

For most of its life, Cloudflare's edge ran on **NGINX**, patched and extended with a large body of internal Lua and C modules.

NGINX served the company well for a decade. But at Cloudflare's scale (tens of millions of requests per second, across a fleet handling a meaningful share of the world's HTTP traffic), the weight of all that customization started to show:

- NGINX's **phase-based** request processing made some kinds of connection reuse and error handling awkward.
- Its **C codebase** carried C's usual memory-safety risks.
- Years of **internal patches** made every upgrade a bigger job than it should have been.

## Why not just keep patching?

The team's internal accounting found that a **large share of production incidents** came from memory-safety bugs: the kind C makes easy to write and hard to catch before deploy. Use-after-free, buffer overruns, null pointer dereferences.

NGINX's architecture also made something Cloudflare increasingly needed expensive: **holding a connection to an origin open and reusing it** across many different client requests, rather than the traditional connection-per-request model.

Patching around these limits forever was possible. But every patch added more surface area to an already sprawling fork of someone else's codebase.

## Building Pingora

Cloudflare's answer was **Pingora**: a proxy framework written from scratch in **Rust**, and open-sourced after years of internal production use.

**Rust's ownership model** removes whole categories of memory-safety bugs at compile time, without needing a garbage collector. That matters for software sitting directly in the hot path of every request.

Pingora was designed with **connection pooling** as a first-class feature. Cloudflare can multiplex many client requests over a smaller number of long-lived, reused connections to origin servers, cutting TCP and TLS handshake overhead across billions of daily requests.

Pingora **isn't a drop-in NGINX replacement** in the config-file sense. It's a Rust framework, or library, that Cloudflare and others use to *build* proxies. Engineers get programmatic control over request handling, instead of expressing everything through NGINX's directives and modules.

That let Cloudflare write complex routing and failover logic as ordinary Rust code, checked by the compiler, instead of composing Lua scripts around NGINX's phases.

## The migration

Replacing the software that sits between the internet and a huge share of Cloudflare's customer traffic needed extreme caution.

The team moved **service by service**, comparing Pingora's behaviour with the existing NGINX layer under real production load before cutting traffic over. They watched for subtle differences in:

- header handling,
- timeout behaviour,
- edge-case error responses,

any of which could break customer configurations built up over years around NGINX's quirks.

Cloudflare has reported that, once most production HTTP traffic had moved over, the migration delivered **lower CPU and memory use per request**, and eliminated the memory-safety bug class entirely.

## What broke as they scaled

**NGINX plus years of modules becomes a private fork.** Upstream upgrades merge like archaeology. A CVE in a module you barely remember is still sitting in the request path.

Cloudflare's public Pingora posts cited memory-safety incidents as a large share of production pain. At tens of millions of requests per second, even a rare use-after-free happens somewhere in the fleet every week.

**Connection semantics fought the old process model.** Cloudflare needed to reuse origin connections across many clients (HTTP/2, keepalive, coalescing) in ways NGINX's phase machine made clumsy. At this scale, every extra handshake is real origin load and real latency.

Pingora treats pooling as a first-class loop, not a module bolted onto a server that assumed short requests.

**The migration risk was protocol fidelity.** Customers had come to depend on NGINX's header canonicalization, timeout defaults and error pages. A "faster proxy" that changes how `Transfer-Encoding` is handled is an incident.

Cloudflare's cutover compared behaviour under live traffic, service by service. That was the only way to retire a proxy that had become, in effect, the HTTP spec for a chunk of the web.

## The same idea for a smaller team

- If your edge is stock NGINX with a few Lua scripts, and no multi-tenant nightmare, **keep it**.
- Add keepalive and an upstream connection pool before you even think about a rewrite.
- If you're writing a lot of C in the request path, or can't upgrade because of a fork, consider a memory-safe proxy for *new* paths first. Pingora is open source, and Envoy is another mature option.
- Shadow real traffic, and diff status codes plus a sample of headers.

Don't rewrite just because Rust is fashionable.

## What to take away

- A rewrite is justified when incident data points to a specific, structural class of bug (here, memory safety) that patching the old system can only ever partly address.
- Connection reuse and pooling are cheap wins at scale that are easy to underinvest in when you're working inside an existing framework's limits.
- A memory-safe systems language in the request path prevents a whole category of incidents before they happen, not just after.
- Stage a foundational rewrite behind careful, service-by-service comparison with the system it replaces. Don't cut over on trust.
- Open-sourcing infrastructure built for your own scale tests its design against far more use cases than your own traffic alone.
