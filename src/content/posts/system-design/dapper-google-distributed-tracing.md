---
title: "Dapper: How Google Made Distributed Tracing Cheap Enough to Leave On"
slug: "dapper-google-distributed-tracing"
description: "Sigelman et al. on Dapper: trace trees, sampling, and the production constraints that still shape OpenTelemetry and Zipkin."
publishedAt: "2026-08-29"
category: "System Design"
tags:
  - System Design
  - Observability
  - Tracing
  - Google
sources:
  - title: "Dapper, a Large-Scale Distributed Systems Tracing Infrastructure"
    author: "Benjamin H. Sigelman et al."
    publisher: "Google Technical Report, 2010"
    url: "https://research.google/pubs/pub36356/"
  - title: "OpenTelemetry Tracing specification"
    publisher: "OpenTelemetry"
    url: "https://opentelemetry.io/docs/specs/otel/trace/"
---

Long before every microservice demo showed a flame graph, Google's **Dapper** paper (Sigelman, Barroso, Burrows, Stephenson, Plakal, Beaver, Jaspan and Shanbhag) described how to trace real production requests without overloading the whole fleet. Its three rules still apply. Tracing must:

- cost very little,
- need almost no changes to application code,
- stay useful even when you only record a sample of requests.

## A tree of spans, not a pile of logs

A **trace** follows one request through every service it touches. It's a tree made of **spans**. Each span is one named step, with start and end times and a pointer to its parent.

The trace id travels along with each call (in Dapper's case, through Google's internal RPC system). So a front-end request, a few back-end calls and a Bigtable read can all be stitched back into one tree. Teams can attach notes to spans without inventing a new format each time.

The most important design choice: **collection happens on the side**. Spans are written locally and gathered later in the background. The request never waits for the tracing system. If your tracer makes a network call during the request to "send spans immediately", you've invented a new way for things to break, one Dapper deliberately avoided.

```text
trace 8f3a…
  span frontend.Handle   12ms
    span ads.Lookup      4ms
    span store.Get       7ms
      span bigtable.Read 5ms
```

## Sampling is a feature, not a compromise

Dapper recorded only a small share of requests, around 1 in 1,000 for very busy services, and later adjusted the rate automatically. Engineers worry about sampling because they picture missing the one bad request. In practice, busy services produce so many traces that rare problems still show up. You can also raise the rate for a canary release, or record only errors.

Recording 100% at Google's scale would have cost more in storage and CPU than the pictures were worth.

The paper also warns that **the median hides problems**. One trace of a slow request is worth more than a million fast ones. That's why later systems added **tail-based sampling**: decide after the request finishes, keep the slow and failed ones, and drop the boring ones. Dapper's core idea holds: be cheap by default, and spend your budget where the questions are.

## Hardly any code changes

Dapper hooked into the shared RPC and threading libraries. Context was carried in thread-local storage, so it followed a request even as work moved between thread pools. OpenTelemetry makes the same bet with its instrumentation libraries. If every team has to remember to pass `trace_id` around by hand, you won't have traces in the services that actually page you.

Tracing doesn't replace metrics, though. A trace explains one request. Metrics tell you rates, and logs hold the details. Teams that try to compute availability targets from a 0.1% trace sample find it painful.

If you're adopting tracing today, use Dapper's three tests:

1. Is context passed along automatically by your RPC framework?
2. Are spans exported in the background, dropping spans rather than slowing users when the system is under pressure?
3. Can you change the sampling rate without a redeploy?

Fail those and you have a demo, not Dapper.

Read the paper's overhead numbers once, then look at your tracing agent's CPU use. If tracing shows up on your profile next to gzip, you're sampling too late or exporting too eagerly.
