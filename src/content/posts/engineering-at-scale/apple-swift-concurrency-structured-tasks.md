---
title: "Swift Concurrency: Structured Tasks Instead of Callback Pyramids"
slug: "apple-swift-concurrency-structured-tasks"
description: "Swift's async/await, Task, and actors gave Apple's platforms a structured concurrency model so cancellation and isolation could be compiler-visible instead of GCD folklore."
publishedAt: "2026-10-26"
updatedAt: "2026-10-26"
category: "Apple"
tags:
  - Engineering at Scale
  - Apple
  - Swift
  - Concurrency
sources:
  - title: "SE-0304 Structured Concurrency"
    publisher: "Swift Evolution"
    url: "https://github.com/apple/swift-evolution/blob/main/proposals/0304-structured-concurrency.md"
  - title: "The Swift Programming Language: Concurrency"
    publisher: "Swift.org"
    url: "https://docs.swift.org/swift-book/documentation/the-swift-programming-language/concurrency/"
---

**Grand Central Dispatch (GCD)** made it easy to queue up work, and hard to see who owned it.

- Callbacks captured `self`.
- Completion handlers forgot to fire on cancellation.
- Race conditions on UIKit were covered by tribal knowledge: "don't touch the UI off the main thread".

**Swift Concurrency** (SE-0304 and related proposals: async/await, task groups, actors, `Sendable`) introduced **structured** tasks:

- a child task is scoped to its parent,
- cancellation flows down the tree,
- the compiler can check that values crossing between isolation domains are safe.

Apple pushed this through its whole SDK (`URLSession`, SwiftUI's `.task`, and `@MainActor`), so the model is the platform, not a library you might choose to adopt.

## Trees of work, not fire-and-forget queues

`async let` and `TaskGroup` make fan-out **visible**. When the parent scope ends, its children are cancelled.

That's how you stop a view's network requests when the user navigates away, provided you used `.task` correctly.

Unstructured `Task { }` at the edges is still available, and still the way to leak work if you ignore the handle it returns. The proposal's point is that unstructured tasks should be **the exception you can grep for**.

**Actors** serialize access to their own state. It's the language-level version of "one mailbox".

- `@MainActor` is an actor for the UI.
- Moving from a background actor to the main actor is an `await`: a suspension point the runtime can use to keep the main thread responsive.

**`Sendable`** is the type-system hammer. Shared mutable classes can't cross isolation boundaries without a fight. Teams that mark everything `@unchecked Sendable` have rebuilt the GCD race condition, with extra syntax.

## Cancellation, executors, and the gotchas

**Cancellation is cooperative.** A tight loop that never `await`s, or never checks `Task.isCancelled`, runs to completion anyway. File I/O and some Apple APIs still need explicit cooperation.

**Don't block in async code.** Priority inheritance and executors (including custom ones) affect latency. Starving the cooperative thread pool with a blocking `sleep`, or mutexes inside async functions, is how servers written in Swift stall.

Apple's guidance is blunt: don't block in an async context. Use the bridging APIs for locks and I/O.

**Swift 6 made it stricter.** Its data-race checking turned many warnings into errors. Migration is the real engineering programme for large apps:

- annotate isolation,
- shrink shared mutable state,
- stop using `DispatchQueue.main.async` as a general way to hop threads.

Mixing GCD and Swift Concurrency in one feature is legal, and confusing. Pick a boundary.

The idea to borrow in any language is **structured lifetimes for concurrent work**. Erlang had processes and links. Swift put a friendlier tree into a mainstream UI language.

If your mobile app still starts anonymous queues from `viewDidLoad` with no cancellation, you already know what to fix.

**Testing is where unstructured tasks hide.** A unit test that returns before a `Task` finishes will flake or leak.

Prefer `await`ing an API that uses structured concurrency, or `await fulfillment` of an explicit task in tests. Swift Testing and XCTest both need the same rule: if something can outlive the test function, you haven't tested the cancellation path production will hit.

## What to take away

- Scope background work to the UI's lifetime, so cancellation is the default, not a forgotten `invalidate`.
- Prefer structured fan-out (task groups) over unstructured tasks you never await.
- Isolate mutable state (with actors, or an equivalent). Don't paper over races with unchecked `Sendable`.
- Make cancellation cooperative at blocking boundaries, and check the flag inside CPU-heavy loops.
- Don't block the cooperative thread pool. Blocking calls need a dedicated executor or API.
