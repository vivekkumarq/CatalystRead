---
title: "Andromeda: Google's Network Virtualization Beneath the VPC You Think You See"
slug: "gcp-andromeda-network-virtualization"
description: "Singh et al. SIGCOMM: hoverboards, flow programming, and why GCP's VPC can be software without looking like a software switch on your VM."
publishedAt: "2026-09-13"
category: "Cloud"
tags:
  - Cloud
  - GCP
  - Networking
  - Virtualization
sources:
  - title: "Andromeda: Performance, Isolation, and Velocity at Scale in Cloud Network Virtualization"
    author: "Michael Dalton, David Schultz, Jacob Adriaens, Ahsan Arefin, Anshuman Gupta, Brian Fahs, Dima Rubinstein, Enrique Cauich Zermeno, Erik Rubow, James Alexander Docauer, Jesse Alpert, Jing Ai, Jon Olson, Kevin DeCabooter, Marc de Kruijf, Nan Hua, Nathan Lewis, Nikhil Kasinadhuni, Riccardo Crepaldi, Srinivas Krishnan, Subbaiah Venkata, Yossi Richter, Uday Naik, and Amin Vahdat"
    publisher: "NSDI 2018"
    url: "https://www.usenix.org/conference/nsdi18/presentation/dalton"
  - title: "Jupiter Rising"
    author: "Arjun Singh et al."
    publisher: "SIGCOMM 2015"
    url: "https://research.google/pubs/pub43837/"
---

Google Cloud's VPC feels like an ordinary network, with IP addresses, firewalls and load balancers. Underneath, it runs on **Andromeda**, described in a paper by Dalton and colleagues at NSDI 2018.

Andromeda is a **network virtualization** system. It programs the networking software on each physical host, so that VMs don't share one Linux bridge the way they did in early clouds. The paper has two goals:

- **Isolation:** one customer's traffic can't interfere with another's.
- **Velocity:** shipping new network features quickly, without waiting on slow hypervisor upgrades.

You never configure Andromeda yourself. But you live with its effects: packets get wrapped in extra headers (encapsulation), some network paths use the host's CPU, and your firewall rules get compiled into a distributed system running on every host.

## How a packet travels

Over its generations, Andromeda moved work from slower software paths to faster ones, including hardware offloads.

When a packet leaves a VM, it's wrapped (encapsulated) and sent across Google's physical network fabric, called Jupiter. It's switched using virtual network IDs, not the per-customer VLANs of the 1990s.

Your firewall policies become **flow rules** on each host. Changing a rule pushes an update from the control plane. It isn't someone hand-editing iptables on a shared box (unless you built that yourself inside a VM).

```text
VM NIC → Andromeda dataplane (encap, firewall, metering) → datacenter fabric
```

Performance isolation matters too. A noisy neighbour flooding the network shouldn't eat into your packets-per-second budget. The paper covers rate limiting and keeping data paths separate. As a customer, you see this as the "egress throughput" limits on each machine type. Those limits are that isolation, turned into a product.

## Why an application engineer should care

Because the network is a program, things like live migration, moving IP addresses and mapping load balancer IPs are easier for Google.

The cost is that **debugging** is harder. You can only see the virtual network through Google's tools:

- packet mirroring,
- VPC Flow Logs,
- firewall rule hit counters.

Running `tcpdump` inside your VM won't show a packet that Andromeda dropped. A connection attempt (SYN) blocked by a deny rule never reaches your process at all.

A few other things that surprise people:

- **MTU and overhead.** The extra headers from encapsulation still catch out people who set an MTU of 1500 and send large payloads.
- **Private access features.** Private Google Access and Private Service Connect are policies enforced at this layer.
- You aren't really on "the internet". You're on a programmed slice of Google's network.

## What this means in a design review

- Don't assume traffic between your own services (east-west) is free.
- Don't assume another cloud's security groups map one-to-one onto GCP.
- GCP's default deny rule and hierarchical firewall policies are compiled down into host rules, just as the paper describes.
- Networking used to cost noticeable host CPU during bursts. Offloads reduced that, but lots of small packets can still burn cycles.

## Getting started

Read the Dalton et al. paper for its argument about isolation versus speed of change. Then, the next time a packet disappears, start with VPC Flow Logs and Firewall Insights, not a kernel module inside your VM. Your VM isn't the switch.
