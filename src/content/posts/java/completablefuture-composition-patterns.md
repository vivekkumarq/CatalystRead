---
title: "CompletableFuture Composition Patterns That Actually Work"
slug: "completablefuture-composition-patterns"
description: "CompletableFuture's API surface is huge and easy to misuse. These are the composition patterns that hold up in real asynchronous pipelines."
publishedAt: "2025-03-04"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - Concurrency
  - CompletableFuture
  - Async
---

`CompletableFuture` has close to fifty public methods, and most Java developers use maybe six of them correctly.

The rest exist to solve real composition problems: chaining dependent async calls, fanning out and joining results, handling failure without blocking. But picking the wrong method quietly brings back the blocking you were trying to avoid, or runs your callback on a thread you didn't expect.

## thenApply vs thenCompose: the most common mistake

- **`thenApply`** transforms a result.
- **`thenCompose`** chains an operation that **itself** returns a `CompletableFuture`.

Mix them up and you get a future of a future.

```java
CompletableFuture<User> userFuture = fetchUser(userId);

// Wrong: produces CompletableFuture<CompletableFuture<Account>>
CompletableFuture<CompletableFuture<Account>> nested =
    userFuture.thenApply(user -> fetchAccount(user.id()));

// Right: flattens into CompletableFuture<Account>
CompletableFuture<Account> account =
    userFuture.thenCompose(user -> fetchAccount(user.id()));
```

The rule is simple. If the function you pass returns `CompletableFuture<T>`, use `thenCompose`. If it returns a plain `T`, use `thenApply`.

It's the same `map` versus `flatMap` distinction you know from `Optional` and `Stream`, and it trips up the same people for the same reason.

## Fan out, then join

A common real pattern: start several independent async calls, then combine their results once they've all finished.

```java
CompletableFuture<Inventory> inventory = fetchInventory(sku);
CompletableFuture<Pricing> pricing = fetchPricing(sku);
CompletableFuture<Reviews> reviews = fetchReviews(sku);

CompletableFuture<ProductPage> page = CompletableFuture
    .allOf(inventory, pricing, reviews)
    .thenApply(v -> new ProductPage(inventory.join(), pricing.join(), reviews.join()));
```

`allOf` returns a `CompletableFuture<Void>`. It signals that everything finished, but doesn't combine the results, so you still `join()` each future inside the continuation.

Calling `join()` there is safe, precisely because `allOf` has already guaranteed all three are done. It won't block.

## Handling errors: exceptionally vs handle

- **`exceptionally`** recovers from a failure, but can't see the success path.
- **`handle`** always runs, and sees both outcomes. It's usually the better default for anything more than a trivial fallback.

```java
CompletableFuture<Pricing> pricing = fetchPricing(sku)
    .handle((result, error) -> {
        if (error != null) {
            log.warn("Pricing lookup failed for {}", sku, error);
            return Pricing.unavailable();
        }
        return result;
    });
```

Without a `handle`, `exceptionally` or `whenComplete` somewhere in the chain, an exception thrown deep inside just travels silently into the final future. It only surfaces, as an unchecked `CompletionException`, when something calls `.join()` or `.get()`. If nothing ever does, the failure is lost entirely.

## Choosing which executor runs your callback

By default, callbacks like `thenApply` run on whichever thread completed the previous stage. That might be the thread that called `complete()`, not a pool thread at all. The `...Async` versions let you choose the executor:

```java
CompletableFuture<Report> report = fetchRawData()
    .thenApplyAsync(this::buildReport, reportingExecutor);
```

| Method | Runs on |
| --- | --- |
| `thenApply` | Whichever thread completes the previous stage |
| `thenApplyAsync(fn)` | Common `ForkJoinPool` |
| `thenApplyAsync(fn, executor)` | The executor you provide |

For anything that blocks, like a JDBC call or a synchronous HTTP client, **always** pass your own executor. Blocking work on the common pool starves every other `CompletableFuture` and parallel stream in the JVM that shares it.

## A practical rule of thumb

Compose futures declaratively from start to finish, and call `.get()` or `.join()` exactly once, at the outer edge of your code: a controller method, a test, or `main`. Every `.join()` in the middle of a chain is a sign the pipeline should have used `thenCompose`.

## A worked example

- `thenCompose` flattens a `CompletableFuture<CompletableFuture<T>>`.
- `thenCombine` merges two independent calls.
- `exceptionally` falls back to a default.
- `orTimeout` (Java 9 and later) adds a timeout.
- Blocking I/O gets its own executor, never the common ForkJoinPool.
- `allOf`, then `join`.

A test uses `completeExceptionally` to prove the fallback works.

## Common mistakes

- Calling `get()` on a request thread.
- Nesting `supplyAsync` without `thenCompose`.
- Losing exceptions by using `thenAccept` where `whenComplete` was needed, or swallowing them in `whenComplete` without failing the caller's future.
- Blocking inside `thenApply`.
- Forgetting to cancel futures you no longer need.
- Expecting thread-locals to follow your callbacks across threads.
- Calling `join()` inside a stream over hundreds of futures, with no limit.
- Running blocking HTTP calls through `supplyAsync` on the common pool. Under load the pool fills up, and unrelated parallel streams freeze.

## When it's the wrong tool

A single blocking JDBC call doesn't need it. Neither does a CPU loop that should just run sequentially, or a linear blocking script. On newer JDKs, structured concurrency may be clearer for sibling tasks, and virtual threads with plain sequential code may be simplest of all; don't mix them with `CompletableFuture` at random. Reactive streams suit a firehose of data better. And if a legacy API ignores interrupts, a `CompletableFuture` timeout won't save you. Use it when you already have async APIs, and you can name the executor.
