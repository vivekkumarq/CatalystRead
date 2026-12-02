---
title: "Jupiter: Rebuilding the Network Underneath Google's Datacenters"
slug: "google-jupiter-datacenter-network-fabric"
description: "How Google's Jupiter network fabric used Clos topologies and centralized control to scale datacenter bandwidth by orders of magnitude."
publishedAt: "2026-02-24"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - Networking
  - Datacenter Infrastructure
sources:
  - title: "Jupiter Rising: A Decade of Clos Topologies and Centralized Control in Google's Datacenter Network"
    author: "Arjun Singh et al."
    publisher: "SIGCOMM 2015"
    url: "https://research.google"
---

Traditional data-centre networks were built like enterprise networks: a **hierarchy**, with increasingly expensive, increasingly specialized switches and routers at the top of the tree.

Bandwidth didn't scale cheaply as you added racks.

That model breaks down at Google's scale. The total bandwidth needed **between machines** (driven by distributed computation, like MapReduce jobs shuffling data between thousands of workers) dwarfs what a conventional hierarchical design can deliver, without spending disproportionately on the most expensive tier of hardware.

The 2015 SIGCOMM paper *Jupiter Rising: A Decade of Clos Topologies and Centralized Control in Google's Datacenter Network*, by Arjun Singh and colleagues, described about **ten years** of Google evolving its data-centre network fabric to solve this, ending in the **Jupiter** design.

## Clos topology: bandwidth from many cheap switches, not a few expensive ones

The core architectural choice behind Jupiter (and its predecessors at Google, going back about a decade) is a **Clos topology**.

It achieves high **bisection bandwidth** (the capacity across the middle of the network) using **many stages of smaller, cheaper, commodity switches**, wired together in a specific pattern. Not a few large, expensive, specialized switches.

That mirrors the philosophy GFS and MapReduce applied to storage and compute:

- **Don't** rely on a few powerful, expensive components.
- **Do** build the capability from many cheap, interchangeable ones.
- **Accept** more complexity in the topology and control plane, in exchange for lower cost and better scaling.

A Clos topology also scales **incrementally**. More bandwidth, or more endpoints, doesn't mean replacing the whole fabric with bigger switches. You add more of the same commodity building blocks, in the existing pattern.

Over successive generations, Google's data-centre network bandwidth grew by roughly **two orders of magnitude**, largely because it stayed on this scalable approach, instead of a design with a hard ceiling.

## Centralizing the control plane

The second major theme is **centralized control**.

- In traditional networks, **each switch** makes independent routing decisions, computed locally by distributed routing protocols.
- Google built **central software controllers** with a **global view** of the network's topology and traffic.

Those controllers can compute more globally optimal routing and traffic engineering than distributed protocols, each converging independently, ever could.

That's the **software-defined networking (SDN)** philosophy, which later became an industry-wide trend. Google was running centralized network control in production, at data-centre scale, years before "SDN" was a common term.

**Central control also made the network easier to operate.** One logical control plane made it far easier to:

- reason about the network's global state,
- roll out changes safely,
- debug problems.

Compare that with inferring global behaviour from the emergent interactions of thousands of independently deciding routers.

## What broke as they scaled

**The old tree couldn't shuffle.** A tree of expensive core routers doesn't give enough bisection bandwidth for MapReduce-style shuffles.

Jupiter (SIGCOMM 2015, building on earlier Google fabric talks) uses:

- a Clos of **merchant silicon** (cheap, off-the-shelf switch chips),
- **central traffic engineering**,
- a **software control plane**.

What broke the old network was **oversubscription**: jobs waiting on the network, not on CPU.

**Clos fabrics fail in their own ways.**

- **Wiring mistakes.**
- **Control-plane bugs** that black-hole a slice of the cluster.
- **Incast**: many senders to one receiver can still overwhelm the last hop.

**Central control is a single brain.** When it's wrong, the blast radius is the whole data centre.

**It evolved over years.** Google's papers emphasize **evolution over years** (Firehose, then Jupiter), not one redesign.

**Topology isn't enough on its own.** Packet spraying, and congestion control (the industry's later DCTCP and Timely-style work), have to pair with the topology.

At Google's port counts, you can't "just use BGP" without an SDN-style controller.

## The same idea for a smaller team

- Buy a **leaf-spine** network (which is a Clos) from a vendor.
- Don't oversubscribe the spine if your jobs shuffle lots of data.
- Keep the control plane boring.
- If you're in the cloud, you already rent someone else's Jupiter.

Measure whether your jobs are actually **network-bound** before obsessing over topology.

## What to take away

- Bandwidth and scale often come more cheaply from many interchangeable, commodity components in a deliberate topology than from fewer, larger, specialized ones. That pattern shows up across storage, compute and networking at Google.
- Centralizing control-plane decisions (routing, traffic engineering) over a distributed data plane can give better global outcomes than fully distributed protocols, as long as the controller itself is built for availability.
- Design infrastructure to scale incrementally. Adding capacity should mean adding more of the same building block, not replacing the architecture.
- Even without Google's scale, the SDN idea (a smart, global control plane over simple, fast data-plane devices) applies broadly to internal network design.
- Revisit infrastructure that was state of the art a decade ago. Jupiter itself was the product of about ten years of iteration, not one redesign.
