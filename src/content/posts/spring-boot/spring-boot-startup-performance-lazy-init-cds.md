---
title: "Spring Boot Startup Performance: Lazy Init, CDS, and What Actually Helps"
slug: "spring-boot-startup-performance-lazy-init-cds"
description: "A measured look at which Spring Boot startup optimizations move the needle in practice, from lazy initialization to Class Data Sharing and beyond."
publishedAt: "2026-01-12"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Performance
  - Java
  - DevOps
---

Start-up time didn't matter much when Spring Boot apps ran for months on a few dedicated servers. It matters a lot more now: autoscaling replaces instances constantly, and CI pipelines start the app again and again for integration tests.

The good news: there are real, measurable wins without going all the way to a native image. The trap is applying an optimisation that sounds right, without checking it actually helped **your** app.

## Measure before you optimise

Spring Boot logs its start-up time on every boot, split into JVM start-up and application context start-up. Read it before touching anything.

```
Started OrderServiceApplication in 4.812 seconds (process running for 5.103)
```

Actuator's `startup` endpoint goes further, with a timeline for each bean's initialisation. That's usually where the real bottleneck is. It's often one or two specific beans doing expensive work at start-up, like a connection pool opening connections eagerly, or a cache preloading from a slow source. It's rarely "Spring is just slow".

```yaml
management:
  endpoint:
    startup:
      access: unrestricted
```

## Lazy initialisation: a real win, with a real cost

`spring.main.lazy-initialization=true` creates beans only when they're first used, instead of all at start-up. For apps with lots of beans that aren't needed for the first request, this measurably cuts the time until the app is ready.

```yaml
spring:
  main:
    lazy-initialization: true
```

The cost is real, though:

- The **first** request to touch a lazy bean pays for creating it, so a fast start-up turns into a slow first request. That matters if you measure "time to first response" rather than "time until the process starts".
- A misconfigured bean that would normally fail loudly at start-up can instead fail on the first real request that needs it. That's a worse moment to discover a configuration error.

For latency-sensitive services, pair lazy init with a warm-up call to the important endpoints at start-up, so the cost is paid before real traffic arrives.

## Class Data Sharing: a free JVM speed-up

**Class Data Sharing** (CDS) lets the JVM parse class metadata once and save it in a shared archive, so later starts skip that work. Since Spring Boot 3.3, generating the archive as part of the build is straightforward.

```bash
java -Dspring.context.exit=onRefresh -XX:ArchiveClassesAtExit=app.jsa -jar app.jar
```

```bash
java -XX:SharedArchiveFile=app.jsa -jar app.jar
```

Unlike lazy init, CDS doesn't change how the app behaves. It doesn't change when beans are created, only how fast the JVM gets through class loading. That makes it close to a pure win once your build produces the archive, so adopt it before lazy init, which does change behaviour.

## What doesn't help much

Be sceptical of a few common tips until you've measured them on your own app:

- **Excluding auto-configuration classes by hand** with `@SpringBootApplication(exclude = ...)` rarely saves much, unless you exclude something genuinely heavy, like an embedded database you don't use. Most auto-configurations are cheap conditional checks.
- **Narrowing component scanning** to a tight base package helps on huge codebases with thousands of classes. On a typical service, scanning is a small slice of start-up compared with actually creating beans.
- **Simplifying logging setup** at start-up is negligible next to connection-pool warm-up or cache preloading, which are usually the real costs once you look at the Actuator timeline.

### What to try, in order

1. **CDS.** It's close to free and has no downside.
2. **The Actuator start-up timeline.** Fix whichever specific bean is slow; that's usually a bigger win than any general flag.
3. **Lazy initialisation,** only if time to first request still matters for how you deploy.
4. **Native image,** last, for workloads where start-up time is a hard requirement, not a nice-to-have. The migration cost is real, and wasted if CDS plus one fixed slow bean would have been close enough.

## A real way this goes wrong

Lazy initialisation hides a broken bean until the first production request. The CDS archive is built from a different classpath than the one that ships. The training run for the archive excludes Actuator.

The mistake is start-up tricks that change behaviour. Measure, keep critical beans eager, and build the CDS archive from exactly the same artefacts you ship.

## When it's the wrong tool

CDS or AOT isn't the first step if you create 400 beans you don't need. Lazy init is the wrong way to hide wiring errors. Trim dependencies first, then reach for CDS or native images if your start-up targets demand it.
