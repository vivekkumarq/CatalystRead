---
title: "The API Mandate: How One Internal Memo Forced Amazon Into Services"
slug: "amazon-api-mandate-service-oriented-architecture"
description: "How an internal Bezos mandate requiring all Amazon teams to expose functionality only through service interfaces set up the conditions for AWS."
publishedAt: "2025-08-05"
updatedAt: "2026-09-16"
category: "Amazon"
tags:
  - Engineering at Scale
  - Amazon
  - Microservices
  - Architecture
---

Most of what's publicly known about Amazon's famous internal **API mandate** comes from one source.

In 2011, Steve Yegge, then a Google engineer and a former Amazon employee, wrote an internal Google memo. It was accidentally made public, and spread quickly through engineering circles.

Yegge described rules that Jeff Bezos reportedly imposed on Amazon engineering teams in the early 2000s.

The memo is one person's recollection, not an official Amazon document. But its description of the mandate is widely cited, because the architectural outcome is well documented independently: Amazon's shift to **service-oriented architecture**, and eventually AWS itself.

## The rules, as Yegge described them

The mandate came down to a few blunt requirements:

1. **All teams expose their data and functionality through service interfaces.**
2. **Teams talk to each other only through those interfaces.**
3. **No other form of communication between processes is allowed.** No direct linking, no reading another team's datastore, no back-door shared memory. None of the shortcuts that make monoliths easy to build and hard to untangle later.
4. **Every interface must be designed to be externalizable**, as if it might one day be offered to developers outside the company, whether or not there was any plan to.

In Yegge's telling, the consequence of not complying was equally blunt: you'd be fired.

Whatever the exact truth of that detail, the wider point stands on its own. Treating internal APIs with the same design rigour as external ones is an unusual level of discipline to impose on a whole company. Amazon's later history suggests it was enforced seriously enough to actually change how teams built software.

## Forcing interfaces mattered more than forcing microservices

Today the mandate is often retold as "Amazon invented microservices". That overstates the technology, and understates the real principle.

The mandate didn't force a particular deployment topology. It forced **strict interface discipline**:

- Teams could change their internal implementation however they liked.
- But what other teams depended on had to be a well-defined, **versioned** service interface, not an implicit dependency on internal details.

That's what let Amazon's engineering organization grow to many independent teams working in parallel, without a few shared codebases becoming a tightening bottleneck that everyone had to coordinate through.

## The AWS payoff nobody planned

The mandate's biggest side effect showed up years later.

Because every team had already been forced to build genuinely externalizable interfaces, Amazon had, almost by accident, laid the groundwork that made launching **AWS** as an external product far more feasible.

For a company whose internal systems were tightly coupled, and never designed to be exposed, that would have been much harder.

AWS grew out of infrastructure services (compute and storage among the earliest) that existed first to serve Amazon's own service-oriented architecture.

## What broke as they scaled

**A mandate doesn't automatically produce good APIs.** Teams exposed their internals as RPC: chatty, unversioned, and leaking their storage schemas.

The "externalizable" rule was meant to prevent that. But without API review and a compatibility policy, breaking changes still ripple through hundreds of callers.

Amazon's later AWS world (versioned APIs, IAM, endpoints per service) is the mature form of the mandate. The early internal version was messier, as Yegge's memo itself complained: poor discoverability, inconsistent authentication.

**Latency and failures multiply.** A page that used to be a function call becomes a graph of services. Timeouts, retries and passing identity along have to be standardized, or every team invents a worse version.

The mandate created the *need* for a company-wide RPC stack, service discovery and distributed tracing. It didn't deliver them for free.

**The AWS origin story is easy to over-learn.** Externalizing compute and storage worked because those services already had hard boundaries between tenants. Not every internal HR tool became a public AWS product. The mandate created options. Product sense and isolation still decided what left the building.

## The same idea for a smaller team

- **Forbid silent reads of another module's database.** If team B needs team A's data, they get a versioned HTTP or gRPC contract, with a compatibility window.
- **Document authentication.**
- **Don't turn every class into a microservice.** A package boundary with tests is enough until deploy contention is real.
- **Design each contract as if a second customer might appear.** You may never sell it, but you'll avoid coupling to foreign keys in someone else's schema.

## What to take away

- Require well-defined, versioned interfaces between teams, even when everyone shares a codebase or company. Implicit coupling is technical debt that compounds.
- Design internal interfaces as if they might be exposed externally one day. The discipline is worth it even if that day never comes.
- Let the implementation change freely behind a stable interface. That's what actually lets many teams move independently without stepping on each other.
- A strict architectural rule imposed early can create options years later that nobody planned for at the time.
