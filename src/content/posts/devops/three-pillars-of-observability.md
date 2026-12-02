---
title: "The Three Pillars of Observability, and Where They Actually Overlap"
slug: "three-pillars-of-observability"
description: "Logs, metrics, and traces are usually taught as separate pillars, but the real value comes from how they connect during an actual incident investigation."
publishedAt: "2025-12-22"
updatedAt: "2026-09-16"
category: "DevOps"
tags:
  - Observability
  - DevOps
  - Monitoring
  - Infrastructure
---

"The three pillars of observability" is a tidy phrase, but it undersells how much logs, metrics and traces depend on each other. Each answers one kind of question well and the other two badly. A real incident investigation almost never stays inside one pillar: you use one to narrow down where to look in the next.

## Metrics: fast and cheap, but vague

**Metrics** are numbers over time: request rate, error count, p99 latency. They're cheap to store and query, as long as you keep the number of label combinations under control. Dashboards and alerts are built on them, because a number crossing a threshold is easy to detect automatically.

```
http_requests_total{service="checkout", status="500"} 1284
http_request_duration_seconds{service="checkout", quantile="0.99"} 2.4
```

Their weakness is detail. A metric tells you the error rate spiked at 14:32. It doesn't tell you which requests failed or why. Metrics are the "something's wrong" signal, rarely the "here's exactly what's wrong" one.

## Logs: detail, if you keep them structured

**Logs** carry the detail metrics can't: a stack trace, a request id, the exact payload that broke something. Unstructured text logs can be searched but not reliably queried. Structured (JSON) logs fix that, at the cost of some discipline:

```json
{"timestamp":"2025-12-22T14:32:11Z","level":"error","service":"checkout","trace_id":"a1b2c3","message":"payment gateway timeout","order_id":"ord_9f21"}
```

The `trace_id` field is the most important detail here, because it links to the next pillar. Without a shared correlation id passed along for each request, every service's logs are an island. Piecing together a failure across services means manually matching timestamps between systems, which is slow and error-prone in the middle of an incident.

## Traces: the pillar that shows cause and effect

A **distributed trace** follows one request through every service it touches. It shows not just that checkout failed, but that it failed because the payment gateway call inside it took 4.8 seconds and timed out, while the inventory check earlier was fine. Neither logs nor metrics show that chain of cause and effect on their own.

```
checkout-api (120ms)
  └─ inventory-service (18ms)
  └─ payment-gateway (4800ms) ← timeout here
       └─ fraud-check (40ms)
```

Traces need instrumentation discipline. Every service on the request's path has to pass the trace context along, usually in W3C Trace Context headers, and emit its own spans. That's why traces are usually the last pillar teams adopt, even though they're often the quickest route to the root cause once they're in place.

## The real value is in linking them

Having all three pillars running separately is only a partial win. The big win comes when they're **linked**:

1. A metric alert fires.
2. The on-call engineer clicks through to that exact time window and service.
3. They open a trace for a typical failing request from that window.
4. From the trace, they jump straight to the log lines tagged with its id.

That metric → trace → log workflow turns a 45-minute investigation into a five-minute one.

```yaml
# Example: exemplar linking in Prometheus/OpenTelemetry setups
# lets a metric spike carry a sample trace_id directly
http_request_duration_seconds_bucket{le="5"} 842 # trace_id="a1b2c3"
```

**Exemplars**, trace ids attached directly to metric samples, are a small feature that makes this linking nearly automatic. Without them, the engineer has to guess a time window and search for a matching trace by hand.

If your stack has all three pillars but no shared ids linking them, you don't have observability yet. You have three separate dashboards that happen to describe the same system.

## A real way this goes wrong

A platform team requires metrics, logs and traces from every service. Teams produce 10 GB of unindexed logs, there are no exemplars linking a trace to a metric spike, and traces are sampled at 0.01%, so the one request you need during an incident never has a trace. The three pillars have become three invoices.

The underlying mistake is collecting data without a question in mind. Start from a question, like "why is checkout slow?", choose the signal that answers it, and link signals with ids. And watch out for high-cardinality labels on metrics (labels with endless unique values, like user ids): they can bankrupt your metrics bill.

## When completeness isn't the goal

Having every pillar isn't the point. For a cron job that runs twice a day, traces are overkill; a log line and an exit code are enough. Metrics without SLIs behind them are just vanity charts. Buy or build the smallest setup that would have helped you debug your last kind of outage.
