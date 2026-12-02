---
title: "Why WhatsApp Bet on FreeBSD and Tuned the Kernel Directly"
slug: "whatsapp-freebsd-kernel-tuning-connection-density"
description: "WhatsApp's small infrastructure team pushed FreeBSD's kernel to hold enormous numbers of concurrent connections per server instead of scaling out horizontally."
publishedAt: "2025-09-02"
updatedAt: "2026-09-16"
category: "WhatsApp"
tags:
  - Engineering at Scale
  - WhatsApp
  - FreeBSD
  - Systems Programming
---

Most companies scaling a real-time messaging system **add more servers** behind a load balancer, and call it a day.

WhatsApp's infrastructure team took a **different route** for a long stretch of the company's history:

- run **FreeBSD**, an operating system most of the industry had **moved past** in favour of Linux,
- push **kernel-level tuning** as far as it would go, so **each server** could hold as many simultaneous connections as **physically possible**.

**The reasoning was pragmatic, not ideological.** With a **tiny operations team** relative to its user base, **fewer, more heavily loaded machines** meant **less infrastructure** to manage, patch and monitor.

## Squeezing more connections out of each box

Holding **millions of long-lived TCP connections** on one machine runs straight into **kernel limits** most operating systems never expect to hit:

- **file descriptor** limits,
- the size and efficiency of the **data structures tracking each socket**,
- how the **scheduler** wakes up a **huge number of mostly idle** connections when a **small fraction** have new data.

WhatsApp's engineers worked **directly in FreeBSD's kernel and networking stack**, tuning and patching things like:

- **socket buffer** sizing,
- **interrupt handling**,

instead of treating the OS as a **fixed black box** under their application.

```text
sysctl-style tuning territory:
kern.maxfiles
kern.ipc.maxsockets
net.inet.tcp.sendspace / recvspace
```

**Why FreeBSD:**

- Its **cleaner, more approachable** kernel source and networking stack made deep customization more **tractable** for a small team.
- The team **already had expertise** with it.

**That familiarity mattered.** Deep kernel tuning is a **multiplier** on whatever OS a team **already understands well**. It's not a reason to **switch platforms cold**.

## Erlang on top, tuned kernel underneath

The **connection handling** and **message routing** ran on **Erlang** and the **BEAM** virtual machine, chosen for its **lightweight process model** and **built-in fault tolerance**.

Each connected user could be a **cheap, isolated Erlang process**, without the memory and scheduling overhead of **thread-per-connection** at the same density.

**But Erlang needs the kernel's help.** Erlang's process model only **fully pays off** if the operating system underneath can actually sustain the **socket count** and **I/O throughput** those processes need.

The kernel tuning is what let the application design reach its **theoretical density**, instead of hitting an **OS ceiling** first.

## Fewer machines, less to operate

The payoff showed up less in a **single benchmark number**, and more in **operational simplicity**.

- Each server could hold a **very large** number of connections.
- So WhatsApp needed a **strikingly small fleet** relative to its user count.
- So a **strikingly small operations team** could keep it running.

**Every layer** of the stack (**kernel**, **virtual machine**, **application**) was tuned in service of that **one organizational constraint**, rather than each layer being optimized against its own **local** metric.

## How kernel tuning goes wrong

WhatsApp's FreeBSD work was about making the OS **cheap at huge numbers of idle sockets**:

- **buffers**,
- **TIME_WAIT**,
- **accept queues**,
- not treating **default sysctls** as **laws of physics**.

A mid-size version:

- a **written baseline** of kernel parameters, in **config management**,
- a **test** that **opens N connections and holds them**.

**Don't paste sysctls from a blog into production on a Friday.**

**Mismatched limits.** Raising **file descriptors** without raising the **process limit** (or vice versa), so you just **fail in a new way**.

**Hurting real mobile networks.** **Disabling SYN cookies**, or changing **TCP timeouts** in ways that **hurt real mobile networks**. **Tune against traces from your own clients.**

**Updates that reset tuning.** A **kernel or NIC driver update** that **resets tunables**. Use **immutable images**, with **explicit sysctls**.

**Copying the table, not the method.** **Linux and FreeBSD differ**, so you **can't copy WhatsApp's table verbatim**. Copy the **method**: know **which limit** you're hitting, and change **that one**:

- **RAM**,
- **file descriptors**,
- **interrupts**,
- **ephemeral ports**.

**The NAT in front.** **Connection tracking on a NAT in front of you** may be the **real cap**.

**Kubernetes surprises.** On **Kubernetes**, **kube-proxy** and **conntrack** will surprise you **before** FreeBSD folklore helps.

**Cheaper than a custom OS.** Borrow a **dashboard** of:

- **file-descriptor usage**,
- **accept drops**,
- **TCP listen-queue overflows**.

Those are **cheaper than a custom OS**.

**When a boutique kernel is justified.** Only run a **boutique kernel** if you have a **boutique density problem**, and **a person who can debug it at 3 a.m.**

## What to take away

- Don't assume your default OS choice is neutral. Kernel limits on connections, file descriptors and scheduling can become real bottlenecks at high concurrency.
- Deep systems tuning pays off most when it compounds with an application architecture (like lightweight per-connection processes) already designed to exploit it.
- Fewer, more heavily loaded machines can be a deliberate strategy to shrink your operational surface, not just a cost-cutting side effect.
- Put tuning effort into the platform your team already knows deeply, rather than chasing a platform that's merely fashionable.
