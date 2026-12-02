---
title: "eBPF in Production Observability: Maps, Probes, and the Cost of Seeing Everything"
slug: "ebpf-production-observability"
description: "bpftrace, BCC, and production agents: kprobes versus tracepoints, map memory, and why CO-RE beat copying kernel headers into the cluster."
publishedAt: "2026-09-18"
category: "DevOps"
tags:
  - DevOps
  - eBPF
  - Observability
  - Linux
sources:
  - title: "BPF Documentation"
    publisher: "kernel.org"
    url: "https://docs.kernel.org/bpf/"
  - title: "BPF Performance Tools"
    author: "Brendan Gregg"
    publisher: "Addison-Wesley"
    url: "https://www.brendangregg.com/bpf-performance-tools-book.html"
---

**eBPF** lets you run small programs inside the Linux kernel, after the kernel has checked (**verified**) them for safety. It powers packet filters, system-call tracing, latency histograms, and the internals of Cilium, Falco and a whole generation of monitoring agents.

It gives you deep visibility without writing a kernel module, and without running `strace` on every process. It also gives you a new way to take a machine down: a map that grows without limit, a probe on a very hot code path, or an agent that doesn't match the running kernel.

## Prefer tracepoints to kprobes

- **Tracepoints** are fairly stable instrumentation points built into the kernel.
- **kprobes** attach to internal kernel functions, which can disappear or change between kernel versions.

Production agents should prefer tracepoints, raw tracepoints, or **CO-RE** ("compile once, run everywhere"), which uses BTF type information so one compiled program can adjust itself to different kernel versions.

Shipping `bcc` tools that compile C on each machine against its kernel headers is a 2018 demo, not a 2026 fleet strategy.

```text
tracepoint:syscalls:sys_enter_connect → map[pid] = ts
tracepoint:syscalls:sys_exit_connect  → histogram(now - ts)
```

`bpftrace` one-liners are great during an incident. For permanent collection, use a reviewed program with fixed map sizes, sampling and a CPU budget. Histogram maps are cheap; storing every stack trace for every system call is not.

## The verifier keeps you safe, up to a point

The verifier rejects programs with unbounded loops or invalid memory access. It does **not** reject "this probe fires a million times a second on `tcp_sendmsg`".

**Privileges.** On modern kernels, loading eBPF programs needs specific capabilities (`CAP_BPF`, `CAP_PERFMON`) rather than full root, but still treat these agents as highly privileged. On shared machines, a customer's workload should never be able to load eBPF programs on the host.

**Overhead.** The cost shows up as extra time in CPU profiles, under `ksoftirqd` or the agent itself. If your p99 latency jumped after the agent rolled out, turn probes off one at a time to find the culprit. Privileged sidecars that mount `/sys/kernel/btf/vmlinux` need a security review.

## What it's good for

eBPF is good for:

- latency heat maps of system calls;
- spotting dropped packets;
- measuring how long processes wait to get a CPU (run-queue latency);
- seeing TLS traffic without decrypting it in your app, which needs a careful policy;
- enforcing network policy, if your team can debug the packets it drops.

Don't replace structured application logs with kernel traces of `write` calls.

Brendan Gregg's book catalogues the tools, and the kernel documentation covers maps and helpers. Then set a memory limit on your agent and a sampling rate on its busiest probe. Observability that can lock up a machine isn't observability; it's a kernel extension with a dashboard.
