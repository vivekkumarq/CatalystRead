---
title: "Go, Java, and the Monorepos Holding Uber's Fleet Together"
slug: "uber-go-java-polyglot-monorepo"
description: "How Uber ended up running a polyglot backend split mainly between Go and Java, and why it consolidated each language's services into monorepos."
publishedAt: "2025-11-11"
updatedAt: "2026-09-16"
category: "Uber"
tags:
  - Engineering at Scale
  - Uber
  - Programming Languages
  - Developer Productivity
sources:
  - title: "Uber Engineering Blog"
    publisher: "Uber"
    url: "https://www.uber.com/blog/engineering/"
---

Uber has **thousands of backend microservices**, built over **more than a decade** by many different teams.

So its fleet ended up **polyglot almost by default**:

- **early** services in **Python** and **Node.js**,
- a period of **heavy Go adoption** for new infrastructure and performance-sensitive services,
- a large and growing body of **Java**, especially as acquisitions and data/infrastructure platforms leaned on the **JVM ecosystem's maturity**.

Instead of forcing the whole company onto **one language**, Uber's engineering leadership made a more **pragmatic** call:

- **converge** on a **small number** of primary languages,
- **invest heavily** in the tooling (especially **monorepos**) needed to make each one productive at scale.

## Why Go, and why Java, rather than one winner

**Go's appeal** for infrastructure and high-throughput services was the usual set of reasons that drove its industry-wide adoption:

- **fast compilation**,
- a **small, easy-to-learn** language,
- strong built-in **concurrency** primitives, well suited to the **network-heavy** service code Uber writes constantly,
- a **smaller memory footprint** than JVM alternatives at comparable throughput.

**Java had a different pull:**

- an **enormous ecosystem** of mature libraries for **data processing**,
- the JVM's long track record in **large-scale, long-running** backend services,
- a large pool of engineers **already fluent** in it, especially as Uber grew through hiring and acquisition.

**No language war.** Uber **didn't** treat it as a language war to be settled.

- **Different domains** have **genuinely different needs**, so **Go and Java** both stayed **first-class**.
- Languages used for **narrower** purposes (like **Python** for data science and some tooling) carried on alongside, **without competing** for "primary backend language" status.

## Monorepos: the tooling answer to polyglot sprawl

Supporting several primary languages **well** is much harder than supporting one.

Uber's response: a **monorepo for each major language**, instead of thousands of services scattered across independent repositories.

**What a monorepo per language gave Uber:**

- **consistent tooling** for building, testing and dependency management across every service in that language,
- **large-scale refactors** and **shared-library upgrades** become manageable, because tooling can **see and update every affected service in one place**,
- **one consistent way** to check out and build code, whichever team wrote it.

That mattered enormously given the sheer number of services.

Coordinating a shared-library change across **thousands of independently versioned repositories**, each with its own build quirks, would be **far more brittle** than coordinating it inside **one well-tooled monorepo**.

## Build tooling is a prerequisite

**None of this works** without heavy investment in build systems that can handle a monorepo at that scale:

- **incremental builds**, so a small change doesn't rebuild the whole repository,
- **dependency-graph analysis**, to work out what a change **actually affects**,
- **CI** that tests **only the affected subset** of thousands of services, not everything on every commit.

Without that tooling layer, a monorepo **degrades into a slow, unusable shared workspace**, instead of the productivity win it's meant to be.

## How a polyglot monorepo goes wrong

Uber's Go/Java (and more) monorepos promised **atomic changes** and **unified tooling** across languages.

**A monorepo that grinds to a halt.** A repo that takes **40 minutes to clone**, CI that **rebuilds the world**, and a **Bazel file nobody dares touch**.

A mid-size version:

- a monorepo **when the coupling is real**,
- **remote build cache**,
- **path-based tests**.

**Skip it** if teams ship **independently**, and only meet at **API contracts**.

**Atomic commits that can't roll back.** An **atomic commit** that updates a **proto** and **twenty services**, then a rollback that **can't happen**, because the **mobile app is already out**. **Version the contract anyway.**

**Toolchains fighting.** **Language toolchains fighting** in one image: **Go modules** versus **vendored Java** versus **merge conflicts in generated code**. **Generate code in CI**, not in random PRs.

**CODEOWNERS bottlenecks.** **CODEOWNERS** becomes a **bottleneck** if every `common/` directory **pages a platform person**.

**Slow IDEs.** **IDE performance.** When it's bad, developers **work on copies** outside the repo. That's how you **lose the only advantage**.

**Right-size it.** Uber could staff a build team. You can use a **small monorepo** for **tightly coupled backends**, and keep the **mobile app separate**.

**Don't go polyglot in one repo** without **generated RPC code** and a **single CI orchestrator**.

**The number to watch.** **Measure the mean time to green** for a **one-line change**.

If that's **hours**, the monorepo is an **incident in slow motion**. **Fix the target graph** before adding another language.

## What to take away

- Standardizing on a small number of primary languages, matched to distinct domains, is usually more realistic than either one company-wide language or unconstrained polyglot sprawl.
- A monorepo's benefits (consistent tooling, manageable cross-cutting refactors) depend entirely on investment in incremental build and test infrastructure. Without it, a monorepo just gets slow.
- Let language choice follow the ecosystem strengths that matter for each domain (concurrency-heavy services versus data-processing-heavy services), not a single company-wide mandate.
- Acquisitions and growth will import language diversity whether you plan for it or not. Decide deliberately which languages get long-term tooling investment.
