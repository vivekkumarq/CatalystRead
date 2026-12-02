---
title: "Firecracker: The microVM Behind Lambda's Isolation Model"
slug: "amazon-firecracker-microvms-lambda-isolation"
description: "How AWS built Firecracker, a minimal virtual machine monitor, to give Lambda functions strong isolation without paying the cost of a full VM."
publishedAt: "2025-09-02"
updatedAt: "2026-09-16"
category: "Amazon"
tags:
  - Engineering at Scale
  - Amazon
  - Serverless
  - Virtualization
sources:
  - title: "Firecracker: Lightweight Virtualization for Serverless Applications"
    author: "Alexandru Agache et al."
    publisher: "NSDI 2020"
---

Running serverless functions from thousands of different customers on shared hardware creates a hard isolation problem.

**Containers** share the host's kernel. So a kernel exploit in one customer's function could, in principle, reach another customer's data running on the same machine. At Lambda's scale and level of multi-tenancy, that's an unacceptable risk.

**Full virtual machines** solve isolation convincingly. Each runs its own kernel, behind a boundary enforced by the hardware. But traditional VMs were built for long-running, general-purpose workloads:

- they take seconds to boot,
- each one carries a lot of memory overhead,
- they emulate a wide range of legacy hardware a serverless function will never touch.

Lambda needed **VM-grade isolation at container-grade speed and density**, and nothing on the market did both.

## A virtual machine monitor with almost nothing in it

AWS's answer, described in a 2020 NSDI paper, was **Firecracker**: a new virtual machine monitor (VMM), written in Rust, built specifically to run lightweight **microVMs** instead of general-purpose VMs.

Its design strategy was almost entirely **subtractive**.

A conventional VMM like QEMU emulates a large amount of legacy PC hardware (BIOS, various disk controllers, sound cards, USB). It has to, because it supports any guest operating system, and decades of software that expects that hardware to exist.

Firecracker throws nearly all of that out. It exposes only what a cloud workload actually needs:

- a virtio network device,
- a virtio block device,
- a serial console,
- a small handful of others.

No BIOS, and no legacy emulation at all.

That minimalism is what makes both the security and the performance work:

- **Security:** a smaller device model means a much smaller attack surface. Fewer emulated components means fewer places for a guest to find a bug in the VMM and escape through it.
- **Performance:** far less code has to start up before a guest can run. Firecracker's paper reports boot times of a few hundred milliseconds, and roughly five megabytes of memory overhead per microVM.

That's light enough to run thousands on a single host, a density conventional VMs simply couldn't reach.

## KVM underneath, not a hypervisor from scratch

Firecracker doesn't reimplement virtualization itself. It runs on top of Linux's **KVM**, using the kernel's existing hardware virtualization for CPU and memory isolation.

Firecracker's own code focuses only on the VMM layer:

- the minimal device model,
- the API for creating and configuring microVMs,
- the guest lifecycle.

That scoping was deliberate. It let the team build a small, auditable, memory-safe (thanks to Rust) VMM, without also owning and securing the much bigger problem of hardware virtualization from scratch.

## From Lambda's need to an open-source project

Firecracker was built first to solve Lambda's isolation and density problem. AWS later used it for **AWS Fargate** too, giving both services a hardware-enforced boundary between customer workloads, instead of relying on container isolation alone.

AWS open-sourced Firecracker in 2018. It's since been adopted well beyond AWS, by other companies building multi-tenant sandboxed compute, because the underlying problem (strong isolation without full-VM overhead) isn't unique to Lambda.

## What broke as they scaled

Lambda's density problem wasn't only boot time. It was also:

- noisy neighbours,
- leftover state,
- the **cold-start** cost when a microVM had to be created for a burst of traffic to a rarely used function.

Firecracker's paper describes a VMM small enough to start quickly. But production still needs a **control plane** that snapshots warmed-up VMs, provisions block devices, and attaches network identities, without turning the host into a fork bomb.

A minimal device model also means guests can't assume a normal PC. Operators supply a tightly specified kernel and root filesystem. That's a feature for Lambda, and a migration cost for anyone who wanted "a tiny EC2".

**Security work never stops.** A smaller surface than QEMU doesn't remove KVM or virtio bugs. AWS still patches hosts and reasons about side channels, and density makes those events more frequent, just in smaller units.

That's why Firecracker includes a **jailer**, seccomp filters, and dropping privileges after boot. A Rust VMM running as root isn't the isolation customers think they're buying.

## The same idea for a smaller team

- If you run untrusted plugins, CI jobs or customer code, use a **real isolation boundary** (a VM, gVisor, or a separate account), not "containers on a shared kernel", once other customers' data is within the blast radius.
- You don't need to write a VMM. Firecracker is open source, and so are simpler sandboxing tools.
- Shrink what you emulate.
- Measure cold start as a product metric.

If all the code is your own and trusted, a process or container is enough. Don't pay the VM tax for theatre.

## What to take away

- When an existing tool does far more than you need, a purpose-built, minimal replacement might beat it on both security and performance, not just one.
- A smaller exposed surface is a security property in itself. Every component you don't implement is one that can't be exploited.
- Build on a well-tested lower layer (Firecracker uses KVM), instead of reimplementing foundational, security-critical pieces yourself.
- Solve your own internal scaling problem first. The tool you build may turn out to be useful, and worth open-sourcing, far beyond its original purpose.
