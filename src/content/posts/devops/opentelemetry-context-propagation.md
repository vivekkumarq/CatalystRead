---
title: "OpenTelemetry Context Propagation: The W3C Header Is the Distributed Trace"
slug: "opentelemetry-context-propagation"
description: "traceparent, baggage, SDK propagators, and the one missing middleware that turns a mesh into a pile of orphan spans."
publishedAt: "2026-08-02"
category: "DevOps"
tags:
  - DevOps
  - OpenTelemetry
  - Tracing
  - Observability
sources:
  - title: "W3C Trace Context"
    publisher: "W3C"
    url: "https://www.w3.org/TR/trace-context/"
  - title: "OpenTelemetry Context propagation"
    publisher: "OpenTelemetry"
    url: "https://opentelemetry.io/docs/concepts/context-propagation/"
---

A distributed trace only forms a proper tree if every hop **passes the context along**. If any service in the chain forgets, the trace breaks into disconnected pieces.

OpenTelemetry keeps the current span's identity in a `Context`. **Propagators** copy it into HTTP headers, gRPC metadata or message headers. For HTTP, the default is W3C **Trace Context**:

- `traceparent`, which looks like `00-<trace-id>-<parent-id>-<flags>`;
- `tracestate`, which is optional.

If one Spring filter, one nginx or one Lambda forgets to forward `traceparent`, the next service starts a brand-new trace, and your tracing UI becomes useless.

## Extract, inject, don't invent

Every service does two things:

- **On an incoming request:** `extract` the headers into a context, start a child span, and make that context current.
- **On an outgoing request:** `inject` the current context into the headers.

SDKs do this automatically when you use their instrumented HTTP clients. The usual gaps are clients that aren't instrumented:

- a `RestTemplate` without the interceptor;
- a raw `java.net.http.HttpClient`;
- a hand-written JavaScript `fetch` wrapper;
- a Kafka producer without the propagator.

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
```

**Baggage** is a separate W3C header for key-value pairs you choose to pass along, such as a tenant or an experiment name. It isn't a secret channel: any hop may log it, so never put personal data in it.

The sampling flag in `traceparent` must stay consistent. Otherwise a child span may be recorded while its parent was dropped, and backends differ in how they stitch that together.

## Async code and messaging

When work moves to a thread pool, the context has to move with it. Wrap the task with `Context.current()` and a `Scope` in Java, or `context.with()` in Python. Virtual threads need the same wrapping if work hops off its carrier thread the wrong way.

For Kafka, inject the context into record headers, and have consumers extract it before processing. Losing context at a queue is the second most common break, after HTTP.

**Service meshes** like Istio and Linkerd may forward trace headers for you, **and** create their own spans. Make sure everyone agrees on the header format. Mixing B3 and W3C formats without a composite propagator is a coin flip at every service.

## Testing it

- **Contract test:** send a request with a `traceparent`, and check that the service's outgoing call kept the same trace id.
- **Chaos test:** drop the header, and check the service **starts** a new trace instead of crashing.
- **Sampling:** decide once at the edge, say 1%, not 1% independently at each service. With five services, that would record 1% of 1% of 1%... almost nothing.

The W3C spec's field definitions are short and worth reading, as are OpenTelemetry's docs on propagation. Then search your codebase for HTTP clients that aren't the instrumented ones. The missing middleware is the missing trace.
