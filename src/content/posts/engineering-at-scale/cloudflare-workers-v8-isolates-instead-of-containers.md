---
title: "Workers and the Bet Against Containers"
slug: "cloudflare-workers-v8-isolates-instead-of-containers"
description: "Why Cloudflare built its serverless platform on V8 isolates rather than containers or VMs, and what that architectural choice buys in cold-start latency."
publishedAt: "2025-06-03"
updatedAt: "2026-09-16"
category: "Cloudflare"
tags:
  - Engineering at Scale
  - Cloudflare
  - Workers
  - V8
  - Serverless
sources:
  - title: "Cloudflare Workers: A Polyglot Runtime for Web-scale Serverless Computing"
    publisher: "Cloudflare Blog"
    url: "https://blog.cloudflare.com"
  - title: "How Cloudflare's Architecture Allows Us to Scale to Stop Huge Attacks"
    publisher: "Cloudflare Blog"
    url: "https://blog.cloudflare.com"
---

When Cloudflare set out to let customers run their own code at the edge, the obvious playbook already existed: a **container** per customer, or a lightweight **VM**, as most serverless platforms did in the mid-2010s.

The problem was **cost and speed**:

- Containers take tens to hundreds of milliseconds to start.
- A VM is heavier still.

Cloudflare's edge needed to run arbitrary customer code in hundreds of cities, for potentially millions of tenants, with code starting so fast that the isolation overhead never showed up in the request path.

That ruled out the standard toolkit.

## Isolates, not containers

**Workers** runs each piece of customer code as a **V8 isolate**: the same lightweight sandbox Chrome uses to stop browser tabs touching each other's memory.

An isolate **isn't an operating-system process**. It has:

- no separate kernel,
- no virtualized network stack,
- no filesystem of its own.

It's a JavaScript execution context, with its own heap and global object, created directly inside a single running process.

With no OS to boot and no container image to unpack:

- an isolate can be created in **a few milliseconds**,
- a single edge server can hold **thousands** of them in memory at once.

That's several orders of magnitude more density than a process- or VM-based model allows.

**It changes the platform's economics.** Instead of pre-warming instances, and paying for idle capacity to hide cold starts, Cloudflare can create isolates on demand, close to the request, and still fit inside the latency budget of a normal HTTP round trip.

Workers deliberately gave up some things to get there: no running arbitrary binaries, no shelling out to the OS. In exchange, it got a runtime that starts fast enough to be invisible.

## The V8 platform underneath

Isolates share one V8 engine and one OS process. So Cloudflare had to build strict boundaries around **memory, CPU time and API surface**. One tenant's Worker must never see another's heap, or starve the machine of CPU.

The runtime exposes a **constrained set of Web-standard APIs** (fetch, streams, crypto), not Node's full standard library. That keeps the attack surface small, and behaviour predictable across the fleet.

Workers also runs **WebAssembly** through the same isolate model. So languages that compile to Wasm, like Rust, get the same startup characteristics as JavaScript.

The trade-off shows most clearly in what Workers **doesn't** do well:

- long-running background jobs,
- heavy in-memory state,
- workloads that genuinely need a full OS.

Cloudflare's newer container offering exists to *complement* Workers for those problems, not replace it. Isolates stay the default, because most edge logic (auth checks, redirects, A/B routing, small transformations) is short-lived and latency-sensitive: exactly what isolates were built for.

## Why this mattered beyond Cloudflare

The isolate approach also reframed the industry's debate about serverless **cold starts**.

AWS Lambda and similar platforms were built on container or micro-VM isolation (Firecracker). That's a reasonable choice for longer-running, more privileged functions, but it structurally can't match isolate-level startup times.

Workers showed that a **shared-process, memory-safe sandbox** could run untrusted multi-tenant code safely, at a density and speed container systems couldn't reach. That's part of why isolate-style runtimes later appeared elsewhere in the industry.

## What broke as they scaled

**One bug can be a host problem.** With shared-process multi-tenancy, one V8 bug, or one runaway isolate, affects the whole host.

The isolate bet depends on V8's security record, tight CPU accounting, and an API that can't `mmap` a neighbour's heap.

**Every new capability is a new attack surface.** As Workers gained Durable Objects, streams and more I/O, the runtime had to grow without turning into Node.

**CPU and I/O wait are different resources.** A Worker that's "idle" waiting on a fetch can still hold event-loop capacity.

**Cold starts only stay small if the script is small.** V8 snapshots help. But giant bundles, huge WASM modules, or JIT compilation on the first request can push isolate creation outside the "invisible" budget. Features like preloading and isolate reuse exist because naively spawning an isolate per request doesn't survive a stampede.

**Isolates didn't "win" outright.** The comparison with Lambda and Firecracker isn't "Workers won". Long-running jobs, native add-ons and arbitrary binaries still want a VM or container. That's why Cloudflare later added containers alongside Workers, instead of stretching isolates into a general OS.

## The same idea for a smaller team

- For request-scoped logic at the edge (auth, redirects, header rewrites), a Worker-like isolate, or a simple proxy script, beats a container per tenant.
- Constrain the API.
- Time-box CPU.
- If you need a compiler or a GPU, don't fake it with V8.

On a single-tenant backend, ordinary processes are fine. Isolates shine when you're packing untrusted code from many tenants onto one machine, and care about milliseconds of startup.

## What to take away

- Match the isolation mechanism to the workload. VM or container isolation is the right default for long-running or privileged code, but short, stateless request handlers rarely need it.
- Cold-start latency is often the real limit on a platform's usefulness, not raw throughput. Measure and design for the tail, not just the average.
- A constrained API (standard Web APIs instead of a full OS-level runtime) is a legitimate way to shrink both attack surface and cold-start cost at once.
- Don't force one runtime to do everything. A fast, restricted runtime paired with a separate, heavier option for edge cases beats compromising the fast path.
