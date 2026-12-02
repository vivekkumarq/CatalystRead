---
title: "Spring Boot on Virtual Threads: Tomcat, Pinning, and the Pool You Should Delete"
slug: "spring-boot-virtual-threads-tomcat"
description: "spring.threads.virtual.enabled, Tomcat's protocol, synchronized pinning on old JDKs, and when a platform-thread pool still belongs in the architecture."
publishedAt: "2026-09-10"
category: "Spring Boot"
tags:
  - Spring Boot
  - Virtual Threads
  - Tomcat
  - Performance
sources:
  - title: "Spring Boot Virtual Threads"
    publisher: "Spring Boot docs"
    url: "https://docs.spring.io/spring-boot/reference/features/spring-application.html#features.spring-application.virtual-threads"
  - title: "JEP 444: Virtual Threads"
    publisher: "OpenJDK"
    url: "https://openjdk.org/jeps/444"
---

Spring Boot 3.2 and later can handle requests on **virtual threads**, with `spring.threads.virtual.enabled=true`. Virtual threads are very lightweight threads managed by the JVM rather than the operating system, so you can have huge numbers of them.

With the setting on, Tomcat (or Jetty) starts a fresh virtual thread for each request, instead of borrowing one from a fixed pool of 200. Blocking JDBC and `RestClient` calls no longer tie up a scarce operating-system thread, so throughput under blocking I/O can jump.

This isn't a rewrite to WebFlux. Your code stays the same; only what it runs on changes.

## What actually switches

Boot sets up a virtual-thread `Executor` for the embedded server, and for some `TaskExecutor` beans. Check it with logs or a thread dump, which should show virtual threads with names like `tomcat-handler-*`.

Watch for pools you've added yourself. A custom `ThreadPoolTaskExecutor` of size 8 for outgoing HTTP brings the bottleneck right back. So does a `RestTemplate` using Apache HttpClient with a tiny connection pool: it will choke long before the JVM does.

```properties
spring.threads.virtual.enabled=true
```

You need JDK 21 or later. **Pinning**, where a virtual thread gets stuck to its carrier thread because blocking I/O happens inside `synchronized`, was a well-known early problem. JDK 24 reduced most of those stalls, but native code and some third-party JNI still pin. JFR's virtual-thread pinning events are how you confirm it. On older JDK 21 updates, a library doing `synchronized (this) { socket.read() }` on a hot path is still a problem.

## JDBC and connection pools

Virtual threads don't make Postgres any bigger. Hikari's `maximumPoolSize` is still the limit on how many queries run at once. A million virtual threads waiting for a pool of 10 connections is just a long queue.

Size Hikari for what the database can handle, not for "unlimited threads", and make sure your timeouts still fire.

CPU-heavy work, like cryptography or parsing huge JSON, can starve the small set of carrier threads if you start unlimited amounts of it. Limit it with a semaphore, or keep a normal platform-thread pool for that work.

## When to stay on platform threads or WebFlux

If your app is already fully reactive and non-blocking, virtual threads are optional.

If you rely on thread-locals that assume pooled threads, as some tracing and security-context code does, test carefully. Spring has updated `TaskDecorator` and its observation support, but third-party filters may not have.

Load-test with blocking I/O similar to production, and compare p99 latency and CPU:

- **No gain:** you were limited by CPU, or by the Hikari pool.
- **A big gain:** you were starved of Tomcat threads, exactly the problem virtual threads were built to solve.

Read the virtual threads section of the Boot docs, and JEP 444's notes on pinning for your JDK version. Then take a thread dump during a load test. If you still see 200 `http-nio` platform workers and no virtual threads, the setting didn't take effect, or the server was customised in a way that bypasses it.
