---
title: "Graviton in Production JVMs: ARM64 Is Not a Flag Day, It Is a GC and JNI Audit"
slug: "graviton-arm-in-production-jvms"
description: "AWS Graviton, multi-arch containers, AArch64 JDK builds, and the native libraries that fail first when you leave x86."
publishedAt: "2026-09-16"
category: "Cloud"
tags:
  - Cloud
  - AWS
  - Graviton
  - Java
sources:
  - title: "AWS Graviton"
    publisher: "Amazon Web Services"
    url: "https://aws.amazon.com/ec2/graviton/"
  - title: "Porting to linux-aarch64"
    publisher: "OpenJDK wiki"
    url: "https://wiki.openjdk.org/display/AArch64Port/Main"
---

AWS Graviton instances use ARM processors, and for many server workloads they give more throughput per dollar. A JVM on ARM (`aarch64`) is a fully supported OpenJDK build, not an emulator. Your Java code itself will run fine.

Migrations fail on **JNI**: native code that Java calls into. Typical culprits are compression libraries, crypto accelerators, brotli, native protobuf, old `libsigar`, and that one vendor `.so` file from 2017.

And if your Docker image is built for `amd64` but runs on an ARM node, it's being emulated through qemu. You'll pay for the emulation and never see the promised price/performance.

## Building for both architectures is the real project

1. **Build two images** in CI: `linux/amd64` and `linux/arm64`.
2. **Use a JDK that publishes ARM builds**, such as Temurin or Corretto.
3. **Test the things that differ by CPU:** the C2 JIT compiler, garbage collection (G1 and ZGC on ARM), and vector and crypto **intrinsics** (special CPU instructions the JVM uses). Some AES paths are different.
4. **Benchmark on the real hardware.** JMH results from x86 aren't Graviton results. Run your canary on an `m7g` instance with your production GC settings.

```text
FROM eclipse-temurin:21-jre-jammy
# image must be built for TARGETARCH, not copied from amd64
```

Watch for these too:

- **Netty's native parts** (epoll, tcnative/BoringSSL) must match the architecture.
- **Alpine (musl) versus glibc** differences show up on ARM as well.
- **Java agents** for coverage or APM monitoring need ARM builds. An x86 agent will make the container fail.

## How performance changes

- You usually get more cores and better performance per watt.
- Single-thread speed compared with x86 depends on which generations you compare.
- Slowest-request (tail) latency can get better or worse, depending on cache behaviour and memory layout (Graviton chips have their own topology).
- Set CPU requests honestly, and don't rely on old `UseContainerCpuShares` advice.
- Huge pages and transparent huge page settings still matter.

**Watch for silent fallbacks.** When a native library fails to load, some code quietly falls back to pure Java, which is slower. Look for `UnsatisfiedLinkError` at startup, not just a sample of happy logs. A debug endpoint that shows `os.arch` will save you hours.

## Rolling it out

1. Start with a stateless service as a canary.
2. Move databases and anything with C++ extensions later.
3. In a cluster mixing spot and Graviton nodes, use node selectors so workloads land on the right architecture. Don't leave it to luck.
4. Check licences. Some commercial software is still x86-only.

## The real risk

Moving to Graviton isn't about "the JVM being slower on ARM". The risk is your native code. Plan a week for digging through dependencies, not an afternoon for changing an instance type.

## Getting started

Read AWS's Graviton getting-started guide and your JDK vendor's release notes for AArch64. Then run `file` on every `.so` file in your image. The first one that says x86 is where your migration work begins.
