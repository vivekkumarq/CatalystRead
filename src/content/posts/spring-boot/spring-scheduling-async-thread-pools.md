---
title: "@Scheduled and @Async: The Thread Pools You Can't Leave on Default"
slug: "spring-scheduling-async-thread-pools"
description: "Why the default executors behind @Scheduled and @Async are wrong for production, and how to configure thread pools that actually match your workload."
publishedAt: "2025-08-05"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Java
  - Concurrency
  - Backend Engineering
---

`@Scheduled` and `@Async` are two of the easiest Spring annotations to misuse. They work fine in development with one scheduled job or a few async calls. The defaults only show themselves as wrong once real concurrency arrives.

Both default to executors that are the wrong shape for almost any production workload.

## @Scheduled: one thread for every job, by default

Without explicit configuration, **all** `@Scheduled` methods in an app share a **single-threaded** scheduler.

That's fine with one cron job. With three, it's a quiet outage waiting to happen. If the first job runs long, every other job waits behind it, whatever its own cron expression says, because there's only one thread to run any of them. It's like a single checkout lane: one slow customer holds up the whole queue.

```java
@Configuration
@EnableScheduling
public class SchedulingConfig {

    @Bean
    TaskScheduler taskScheduler() {
        ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
        scheduler.setPoolSize(10);
        scheduler.setThreadNamePrefix("scheduled-task-");
        scheduler.setErrorHandler(throwable -> log.error("Scheduled task failed", throwable));
        return scheduler;
    }
}
```

The error handler matters more than it looks. An uncaught exception in a scheduled job can go by with almost no trace. An explicit `ErrorHandler` at least gets every failure into your logs and metrics reliably.

Better still, have it increment a counter your alerting watches. That way you catch the problem straight away, not a week later when someone asks why a report stopped being generated.

```java
@Scheduled(cron = "0 0 2 * * *")
public void reconcileNightlyLedger() {
    ledgerService.reconcile();
}
```

## @Async: the default is unbounded

`@Async` with no configured executor falls back to `SimpleAsyncTaskExecutor`, which doesn't pool threads at all. It creates a brand-new thread for **every** call, and never reuses or limits them.

Under a traffic spike, that's an unlimited thread-creation loop. It will run out of memory, or hit the OS thread limit, long before anything else in your app breaks.

```java
@Configuration
@EnableAsync
public class AsyncConfig implements AsyncConfigurer {

    @Override
    public Executor getAsyncExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(8);
        executor.setMaxPoolSize(20);
        executor.setQueueCapacity(200);
        executor.setThreadNamePrefix("async-task-");
        executor.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy());
        executor.initialize();
        return executor;
    }

    @Override
    public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
        return (ex, method, params) -> log.error("Async method {} failed", method.getName(), ex);
    }
}
```

`CallerRunsPolicy` is a deliberate choice. When the queue is full and the pool is maxed out, the task runs on the **calling** thread, instead of being silently dropped or throwing a rejection the caller may not handle. That creates **backpressure**: the caller slows down, rather than failing invisibly.

## Separate executors for separate workloads

One executor tuned for one kind of work is often wrong for another. A burst of short email-sending tasks and a few long report-generation tasks don't belong in the same pool, because the long tasks can starve the short ones of threads. Named executors solve this:

```java
@Bean("reportExecutor")
Executor reportExecutor() {
    ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
    executor.setCorePoolSize(2);
    executor.setMaxPoolSize(4);
    executor.setQueueCapacity(50);
    executor.setThreadNamePrefix("report-");
    executor.initialize();
    return executor;
}
```

```java
@Async("reportExecutor")
public CompletableFuture<Report> generateQuarterlyReport(Long accountId) { ... }
```

Sizing any pool starts with one question: is the work **CPU-bound** or **I/O-bound**?

- **I/O-bound** work, like HTTP calls and database queries, can use a bigger pool, because threads spend most of their time waiting rather than computing.
- **CPU-bound** work should stay close to the number of CPU cores. More threads than that just add context-switching overhead, not throughput.

## A real way this goes wrong

Scheduled and async work share one tiny default executor, so a stuck job blocks async work for the controllers. Elsewhere, an unbounded async pool keeps growing while a dependency is slow. There's no error handler, so failures vanish.

The mistake is trusting the default pools. Give schedulers their own pool, bound your queues, and log every failure.

## When it's the wrong tool

`@Async` is the wrong tool for a workflow that belongs on a real queue. And `@Scheduled` alone isn't a high-availability story: without a lock, the job runs on **every** pod. When work must happen exactly once, use a proper scheduler or a queue.
