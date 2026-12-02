---
title: "Why DoorDash Rewrote Its Monolith in Kotlin, Not Go or Java"
slug: "doordash-python-monolith-kotlin-microservices-migration"
description: "As DoorDash broke apart its Python monolith, it picked Kotlin over Go and plain Java for the new microservices, and ran the cutover service by service."
publishedAt: "2025-05-20"
updatedAt: "2026-09-16"
category: "DoorDash"
tags:
  - Engineering at Scale
  - DoorDash
  - Kotlin
  - Microservices
  - Python
sources:
  - title: "DoorDash Engineering Blog"
    publisher: "DoorDash"
    url: "https://careers.doordash.com/blog"
---

DoorDash's original backend was a **Python monolith** built on Django. It served the company well while a small team owned most of the code.

As the engineering organization grew, and the platform split into independently owned services, DoorDash faced a question every company in that position eventually hits: **which language should the new services use?**

The answer wasn't Python again. It also wasn't the more obvious defaults, Go or plain Java. DoorDash chose **Kotlin**.

The reasoning says as much about migrating a large engineering organization as it does about language features.

## Why not just keep writing Python?

Python had carried DoorDash a long way. But a dynamically typed language that's forgiving during fast prototyping becomes a **liability** once hundreds of engineers are shipping changes to services other services depend on.

- **Type errors** that a statically typed language would catch at compile time instead show up at runtime, often in production.
- **Refactoring** a large dynamically typed codebase safely is harder without a compiler backing you up.

Moving to statically typed services was less about raw performance, and more about giving a much bigger engineering organization the **safety net** a larger, more distributed system needs.

## Why Kotlin, not Go or Java?

- **Java** was the obvious statically typed, JVM-native choice, with a mature ecosystem of libraries and tools.
- **Go** was the trendier choice for infrastructure-heavy backends elsewhere in the industry.

DoorDash picked Kotlin largely because it **runs on the same JVM as Java, and interoperates with it directly**. Existing Java libraries and internal tools didn't have to be thrown away or rewritten.

On top of that interoperability, Kotlin offered:

- **null-safety** built into its type system,
- more **concise syntax** than Java,
- **coroutines** for concurrent, asynchronous work.

Coroutines felt closer to the async patterns Python engineers already knew. That lowered the learning curve for a team jumping from a dynamically typed scripting language to a statically typed, JVM-based one.

```text
Old:  Python (Django) monolith
             |
New:  Kotlin microservices on the JVM
      - interoperates with existing Java libraries
      - null-safety at compile time
      - coroutines for async I/O
```

## Cutting over service by service

DoorDash didn't rewrite the monolith wholesale.

- **New** services were written in Kotlin from the start.
- **Existing** monolith functionality was peeled off incrementally, as it was extracted.

That's the same phased, service-by-service approach DoorDash used for its broader microservices migration.

It let teams **learn Kotlin on smaller, lower-risk services first**, instead of being handed the platform's core logic on day one.

And JVM interoperability wasn't just a nice property on paper. It was used in practice, because some extracted services called into shared Java libraries from earlier work.

### The organizational payoff

Standardizing on **one language for new backend services**, instead of letting each team pick its own, also paid off in ways unrelated to Kotlin's features:

- shared tooling,
- shared code-review norms,
- engineers who could move between teams without also switching language on top of learning a new service.

## What broke as they scaled

**Python's runtime became a real constraint.** CPython's global interpreter lock (GIL) and runtime characteristics constrained DoorDash's request-heavy logistics paths as traffic grew. That's not a moral failing of Python, which still runs a lot of the company.

DoorDash's posts on moving services to Kotlin cite:

- JVM performance,
- coroutine-friendly concurrency,
- null-safety,

compared with Go's different error-handling and concurrency model, and with Java's verbosity. Kotlin also fitted well with the JVM hiring market and with existing Java libraries.

**You pay a cutover tax: dual stacks.** Django still owns some areas while a Kotlin service owns dispatch. Network boundaries appear where there used to be function calls, so you need idempotency, timeouts and tracing the monolith never required.

**A "rewrite everything" mandate would have stalled the product.** A mandate to rewrite everything in Kotlin would have stalled product work. So they extracted service by service, often starting with the paths that were CPU-bound or concurrency-bound.

**Kotlin on the JVM still has a garbage collector.** It's a different GC from CPython's, not "no pauses". Tail latency still needs load tests shaped like the dinner peak.

## The same idea for a smaller team

- Profile the monolith.
- Extract the one hot module as a service, in a language your team can hire for, behind a strangler facade.
- Don't pick Kotlin just because DoorDash did, if you're a Go shop.
- Keep Python for glue code and ML.
- Measure 99th-percentile latency before and after. Language migrations fail when they're cultural, and the graphs don't move.

## What to take away

- Choose a language for a migration based on how well it interoperates with what you already have, not just on its own merits in isolation.
- Weigh how close a new language's idioms are to what your team already knows. A smaller learning curve speeds up a large migration.
- Extract and rewrite incrementally, service by service, instead of committing to a big-bang rewrite of the monolith.
- Standardizing on one language for new services pays organizational dividends (shared tooling, shared review norms) beyond the language's technical features.
