---
title: "Java Structured Concurrency: Threads as a Tree, Not a Bag of Futures"
slug: "java-structured-concurrency-explained"
description: "What structured concurrency adds on top of virtual threads: scopes, cancellation that actually propagates, and how it compares to CompletableFuture spaghetti."
publishedAt: "2026-09-01"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - Concurrency
  - Virtual Threads
  - Project Loom
sources:
  - title: "JEP 505: Structured Concurrency (Fifth Preview)"
    publisher: "OpenJDK"
    url: "https://openjdk.org/jeps/505"
  - title: "Structured Concurrency"
    author: "Martin Sústrik / Nathaniel J. Smith lineage, adopted in JDK"
    publisher: "OpenJDK documentation"
    url: "https://openjdk.org/jeps/428"
---

`CompletableFuture` made composing async work possible, but it made **ownership** optional. You can `supplyAsync` a task, lose the handle, and still have work running long after the HTTP request that started it has finished.

**Structured concurrency**, the family of JEPs around 428, 499 and 505, flips that default. Concurrent tasks are children of a **scope**. When the scope exits, its children are either joined or cancelled, and a failure in one sibling can shut down the rest. It's the same instinct as a `try` block, applied to threads.

Virtual threads made blocking cheap enough that "just start a thread per task" is reasonable again. Structured concurrency stops that from turning into an unbounded thread leak with no way to cancel anything.

## A scope is a lifetime

```java
try (var scope = StructuredTaskScope.open()) {
    var user = scope.fork(() -> userClient.fetch(id));
    var orders = scope.fork(() -> orderClient.list(id));
    scope.join();
    return new Page(user.get(), orders.get());
}
```

If `fetch` throws, the scope's policy can cancel `list`, instead of leaving it to keep hammering a downstream service. If the calling thread is interrupted, the scope can interrupt its children.

Compare that with two independent futures and an `allOf`, where you have to remember to `cancel(true)` everything in a `finally`. Think of a manager who sends a team out on a job: when the job is called off, everyone comes home, instead of some still working on a cancelled task.

**Shutdown policies** matter. You can wait for all tasks, race for the first success, or cancel everything on the first failure. Pick one per use case: "first non-empty search result" is a race; "debit the account and send a receipt" is not.

## What it doesn't do

- It doesn't replace reactive streams for millions of in-flight events.
- It doesn't add timeouts by magic. You still combine it with `joinUntil` or the deadline APIs, as they stabilise in the JDK you actually run.
- It doesn't fix thread-locals leaking across virtual threads. Use **scoped values**, the companion JEP, when you need request context.

These are preview APIs, and they move. Pin your language level, and read the JEP for the JDK you ship, not a blog post from two previews ago. The core idea has been stable, though: treat threads like stack frames that can run in parallel, with the same discipline you already use for sockets in try-with-resources.

If a code review shows `new Thread`, or a fire-and-forget executor `submit`, inside a request path, ask where cancellation happens. If the answer is "we hope it finishes", that's exactly the bug structured concurrency is for.

## A worked example

A product page handler has to fetch inventory and recommendations. It uses a scope that cancels the rest on failure:

```java
try (var scope = new StructuredTaskScope.ShutdownOnFailure()) {
    Subtask<Inventory> inv = scope.fork(() -> inventory.get(sku));
    Subtask<List<Rec>> recs = scope.fork(() -> recsClient.forSku(sku));
    scope.join().throwIfFailed();
    return render(inv.get(), recs.get());
}
```

If inventory throws, the recommendations call is cancelled, instead of finishing a 200 ms request nobody will use. A test uses a fake client with a latch to prove the second call didn't finish after the first one failed.

For a search race, `ShutdownOnSuccess` returns the first engine that succeeds.

## Common mistakes

- **Forking in a loop with no limit,** creating a million virtual threads and a denial of service.
- **Ignoring interrupts** in child tasks, so cancellation is only decorative.
- **Mixing in `CompletableFuture`s that outlive the scope,** bringing unstructured leftovers back.
- **Relying on thread-locals** set in the parent. They may not be copied, so request ids vanish in the children. Pass them as arguments, or use scoped values.
- **Starting a raw thread inside the scope** that's never joined, so it outlives the scope and writes to an HTTP client that's already closed. That's structure in name only.
- **Copy-pasted snippets** that break across JDKs as the preview API changes, like `open()` versus constructors.

## When it's the wrong tool

A single blocking JDBC call doesn't need a scope. Reactive pipelines with backpressure over event streams are a different model. Structured concurrency can't time out a stuck native call that ignores interrupts. Don't wrap an entire application start-up in one scope, and don't use it for a background daemon that should outlive the request. If you already have a well-tested `CompletableFuture` graph with explicit cancellation in `finally`, migrating just for fashion is optional. Batch jobs that must run every child to completion need a policy that doesn't cancel siblings on the first failure. And it's not a magic speed-up. Use it for concurrent, request-scoped work with clear cancellation.

## Checklist

- Every fork lives in a scope whose exit cancels or joins its children.
- The shutdown policy matches the use case: all, first success, or first failure.
- Deadlines are explicit, and children don't swallow interrupts.
- Request context uses scoped values or arguments, not leftover thread-locals.
