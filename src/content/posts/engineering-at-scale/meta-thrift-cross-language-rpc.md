---
title: "Thrift: Cross-Language RPC Before gRPC Existed"
slug: "meta-thrift-cross-language-rpc"
description: "How Facebook's Thrift let services written in different languages call each other efficiently, years before gRPC popularized the same idea."
publishedAt: "2025-10-05"
updatedAt: "2026-09-16"
category: "Meta"
tags:
  - Engineering at Scale
  - Meta
  - Distributed Systems
  - Infrastructure
sources:
  - title: "Thrift: Scalable Cross-Language Services Implementation"
    author: "Mark Slee, Aditya Agarwal, and Marc Kwiatkowski"
    publisher: "Facebook, 2007"
    url: "https://research.facebook.com"
---

By the mid-2000s, Facebook's backend was no longer a single codebase in a single language.

Different teams used different languages for different jobs:

- **PHP** on the web-facing side,
- **C++** where raw performance mattered,
- **Java** and **Python** elsewhere.

And those services needed to **call each other constantly**.

The problem wasn't any one language. It was that **none of the existing options** made cross-language calls both **efficient** and **easy to maintain**, as the number of services and languages multiplied.

Hand-writing a client and server stub for **every pair of languages** that needed to talk simply didn't scale past a handful of services.

## One interface definition, many generated languages

Thrift's core idea: **describe a service's interface once**, in a small **interface definition language (IDL)**, and **generate** client and server code for many languages from that one definition.

1. An engineer writes a **`.thrift` file**, describing the data structures and available remote calls.
2. Thrift's **code generator** produces matching, **type-safe bindings** in C++, Java, Python, PHP and others.

So a service's interface is defined and maintained in **one place**.

Every language that needs to call it gets an **automatically generated, consistent client**. That removes a whole category of hand-written glue code between services, which used to drift out of sync.

```thrift
struct User {
  1: i64 id,
  2: string name,
}

service UserService {
  User getUser(1: i64 id),
}
```

## A binary protocol, built for efficiency over readability

Text formats like XML or JSON were common for RPC at the time. Thrift defaulted instead to a **compact binary wire protocol**.

It traded **human readability** for:

- **smaller payloads**,
- **faster** serialization and deserialization.

Both mattered directly at Facebook's request volume. The cost of encoding and moving data across the network was a real, measurable expense, multiplied across an enormous number of internal calls.

**Protocol and transport were separate.** Thrift also **separated the wire protocol from the transport layer**.

The same generated interface code could run over **different transports** (sockets, framed buffers), depending on what each service needed, **without** regenerating client code.

## An idea that later defined a whole category

Facebook **open-sourced** Thrift in 2007, and donated it to the **Apache Software Foundation**, where it continued to develop independently of Facebook's own internal fork.

The core idea later became the **standard shape** of the whole cross-language RPC category:

- a **language-neutral interface definition**,
- **generated stubs**,
- an **efficient binary protocol**.

The most visible example is Google's **gRPC**, which combined a similar IDL-and-codegen approach with HTTP/2.

Thrift's early bet turned out to be exactly right: services at scale would routinely be written in **different languages**, and **generating interfaces** was the only sane way to keep them talking reliably.

## How polyglot RPC stacks go wrong

Thrift solved Facebook's mix of C++, Java, Python and PHP talking to each other, **without ad hoc JSON**.

**Paying the polyglot tax three times.** The failure today is ending up with **two IDL ecosystems** (Thrift **and** protobuf), **plus** hand-rolled REST. You've paid the polyglot tax three times.

A mid-size version:

- **one** IDL,
- **generated** stubs,
- a **ban** on editing generated code.

gRPC is fine. The lesson is the **contract**, not the Facebook logo.

**Breaking struct compatibility.** Backwards compatibility of structs breaks in predictable ways:

- adding a **required** field,
- **reusing** field IDs,
- **changing a type** in place.

Each of these breaks old binaries, which **stay on hosts for weeks**.

Borrow **additive, optional** fields, and a **compatibility test** in CI that deserializes **golden payloads** from the last two versions.

**Bindings that behave differently.** **Timeouts and connection pooling differ by language binding.** Python clients will behave unlike C++ clients under the same IDL, so **load tests must include every caller**.

**RPC used as a message bus.** Fanning out to twenty Thrift services within one user request creates a **latency lottery**.

**No tracing by default.** Thrift doesn't include **distributed tracing** by default. Without it, you can't see which downstream service ate the latency budget.

**Pick once, and standardize.** Mid-size teams should standardize **deadlines**, **error codes** and **authentication** on the **first** RPC framework they pick.

Replacing Thrift later is a multi-year tax Facebook could absorb. You should **pick once, then be boring**.

## What to take away

- Define each service's interface once, in a language-neutral schema, and generate client and server bindings from it. Hand-maintaining parallel clients in several languages costs more with every new language and every interface change.
- A binary wire protocol trades debuggability for real gains in payload size and serialization speed. Worth it once RPC volume is high enough for the difference to show up in your infrastructure bill.
- Separating the interface definition, the wire protocol and the transport lets you change one without forcing changes to the others. That decoupling pays off as transport needs diversify.
- Betting on multi-language interoperability early, even before it's your biggest pain, tends to be cheaper than retrofitting it after dozens of services and language choices have set in.
