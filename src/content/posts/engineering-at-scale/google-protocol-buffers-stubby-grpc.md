---
title: "Protocol Buffers, Stubby, and the Road to gRPC"
slug: "google-protocol-buffers-stubby-grpc"
description: "How Google's internal Protocol Buffers serialization format and Stubby RPC framework evolved into gRPC, the open-source RPC standard many companies now run on."
publishedAt: "2026-06-30"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - RPC
  - Developer Tools
sources:
  - title: "gRPC Documentation"
    publisher: "gRPC"
    url: "https://grpc.io"
  - title: "Protocol Buffers Documentation"
    publisher: "Google"
    url: "https://protobuf.dev"
---

Once Google's architecture became genuinely **service-oriented**, with thousands of internal services calling each other constantly, two unglamorous but foundational questions had to be answered **the same way everywhere**:

1. How do services **serialize** structured data to send to each other?
2. How do they actually **make the remote call**?

If every team chose its own serialization format and RPC mechanism, every cross-team integration would become its own small negotiation.

Google standardized both, early and company-wide:

- **Protocol Buffers** for serialization,
- an internal RPC framework called **Stubby** for the calls.

Decades later, the open-source descendant of that pairing, **gRPC**, is a widely used industry standard.

## Protocol Buffers: a schema-first alternative to JSON and XML

**Protocol Buffers** ("protobuf") is a language-neutral, **schema-first** serialization format.

1. You define a message's structure in a **`.proto` file**.
2. The protobuf compiler **generates code**, in whatever language you use, to serialize and deserialize that message efficiently.

Compared with text formats like JSON or XML, protobuf's **binary encoding** is significantly **smaller** on the wire, and **faster** to parse.

That matters enormously when services make a huge volume of internal RPCs.

```protobuf
message SearchRequest {
  string query = 1;
  int32 page_number = 2;
  int32 result_per_page = 3;
}
```

**The schema is a contract.** Just as important as performance is the **schema as a contract**. Both sides of an RPC generate code from the same `.proto` definition.

So you can add new fields in a **backward- and forward-compatible** way:

- **Old clients** ignore fields they don't recognize.
- **New clients** handle absent fields gracefully.

That let services evolve their APIs independently, without constantly breaking every caller.

## Stubby, and why gRPC exists

**Stubby** was Google's internal RPC framework, built to work directly with services defined in protobuf.

- You defined a service's methods in a `.proto` file, alongside its message types.
- Stubby handled the mechanics: making the network call, load balancing across instances, and integrating with Google's infrastructure for authentication and monitoring.

It became the default way essentially every Google service talked to every other.

**Stubby itself was never open-sourced.** It was too closely tied to Google's internal infrastructure to be useful outside.

**gRPC**, released publicly in 2015, is best understood as Google taking Stubby's proven core ideas:

- protobuf-defined services,
- efficient binary serialization,
- built-in support for streaming and many languages,

and building a **new, HTTP/2-based implementation**, designed from the start to work **outside** Google.

It's since become a common choice for service-to-service RPC well beyond Google, especially in microservice architectures that need better performance and stronger typing than REST over JSON.

## What broke as they scaled

**Schemaless formats explode at scale.** JSON or XML without a schema explodes across thousands of services:

- fields get reused for new meanings,
- optional-versus-required gets muddled,
- slow parsers sit on the hot path.

Protocol Buffers gave Google a **compact, versioned, code-generated contract**.

**What breaks protobufs:**

- **careless compatibility**: recycling field numbers, or changing a field's type,
- **mega-messages** that defeat the whole point.

**What breaks gRPC at scale:**

- **load balancing** (client-side, versus proxies),
- **deadline propagation** across calls,
- **retry storms**, without hedged requests.

**A schema needs a policy.** The API-mandate lesson applies here too. A schema is only as good as its **compatibility policy**, and its registry.

**Extra features add complexity.** Streaming RPCs, protobuf `Any`, and gRPC transcoding add complexity that a REST-and-JSON shop may not need.

**The ecosystem had to rebuild Stubby's extras.** Stubby's Google-only features (security, tracing, naming) had to be reinvented in the open, as gRPC interceptors and ecosystem tools.

## The same idea for a smaller team

- **Define a schema** (protobuf, or OpenAPI) before you have 30 services.
- Use **gRPC** when you want typed clients and streaming.
- Use **JSON** when browsers and curl matter more.
- **Never reuse field numbers.**
- Set a **timeout on every call**.

Don't build your own Stubby.

## What to take away

- Standardizing on one serialization format and one RPC framework across an organization avoids the compounding cost of every team-to-team integration being a bespoke negotiation.
- Schema-first serialization (protobuf, or alternatives like Avro or Thrift) gives you backward and forward compatibility that ad hoc JSON payloads don't, especially as APIs evolve across many independent teams.
- Binary formats are worth adopting once RPC volume and payload size make JSON's overhead a measurable cost. Not before. Don't add the complexity prematurely.
- gRPC gives smaller organizations the same patterns Google built Stubby for, without building the RPC framework in-house.
- Built-in support for streaming, deadlines and cancellation in your RPC layer (which gRPC provides) prevents a lot of ad hoc, inconsistent timeout handling across services.
