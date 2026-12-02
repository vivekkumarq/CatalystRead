---
title: "Observability in Spring Boot with Micrometer and OpenTelemetry"
slug: "observability-micrometer-opentelemetry-spring-boot"
description: "How Micrometer and OpenTelemetry fit together in a Spring Boot service, and which metrics and traces are worth instrumenting by hand versus for free."
publishedAt: "2025-10-14"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Observability
  - Micrometer
  - OpenTelemetry
---

Spring Boot gives you a surprising amount of observability for free, through Actuator and Micrometer, and it's tempting to stop there.

But free metrics describe your app's HTTP and JVM behaviour. They don't tell you whether a particular **business** operation is healthy. Filling that gap, with your own Micrometer metrics plus distributed tracing through OpenTelemetry, is where the effort pays off.

## What you get without writing any code

Add Actuator and `micrometer-registry-prometheus` (or another registry), and you automatically get metrics for:

- JVM memory and garbage collection;
- HTTP request latency and count, per endpoint;
- database connection pool usage;
- thread pools.

```yaml
management:
  endpoints:
    web:
      exposure:
        include: health,metrics,prometheus
  metrics:
    tags:
      application: order-service
    distribution:
      percentiles-histogram:
        http.server.requests: true
```

`percentiles-histogram` matters more than it looks. Without it you only get averages, and an average latency can look perfectly healthy while p99 is terrible for a real slice of your traffic. Histogram buckets let your dashboards and alerts calculate real percentiles, instead of hiding slow requests behind a mean.

## Custom metrics for things nobody else can see

HTTP metrics can't tell you whether checkout is succeeding at a healthy rate, or how many orders are stuck in a particular status. For that you need your own metrics, recorded through a `MeterRegistry` that you inject like any other bean.

```java
@Service
public class CheckoutService {

    private final Counter checkoutSuccessCounter;
    private final Counter checkoutFailureCounter;
    private final Timer checkoutTimer;

    public CheckoutService(MeterRegistry registry) {
        this.checkoutSuccessCounter = Counter.builder("checkout.completed")
                .tag("outcome", "success").register(registry);
        this.checkoutFailureCounter = Counter.builder("checkout.completed")
                .tag("outcome", "failure").register(registry);
        this.checkoutTimer = Timer.builder("checkout.duration").register(registry);
    }

    public CheckoutResult checkout(Cart cart) {
        return checkoutTimer.record(() -> {
            try {
                CheckoutResult result = processCheckout(cart);
                checkoutSuccessCounter.increment();
                return result;
            } catch (CheckoutException ex) {
                checkoutFailureCounter.increment();
                throw ex;
            }
        });
    }
}
```

Notice there's one metric name, `checkout.completed`, with an `outcome` tag, rather than two separately named counters. That keeps them easy to query together: the success rate becomes one simple ratio, not a join across two different series. It's a Micrometer habit worth adopting everywhere: **prefer tags over more metric names**.

## Tracing: following one request across services

Metrics tell you **that** checkout got slower. Distributed tracing tells you **where**: which of the five downstream calls in a single checkout request took the time.

Spring Boot 3's Micrometer Tracing, with the OpenTelemetry bridge, passes the trace context along automatically on `RestClient` and `WebClient` calls, and through messaging.

```yaml
management:
  tracing:
    sampling:
      probability: 0.1
  otlp:
    tracing:
      endpoint: http://otel-collector:4318/v1/traces
```

`sampling.probability: 0.1` is a deliberate trade-off, not a default to forget about. Tracing every request is expensive to store, and mostly redundant once metrics show the overall picture. But sample too little, and the one trace you need during an incident was never captured.

A common pattern is a low base sample rate, plus **always** keeping traces for errors, so failures are never the ones that get dropped.

```java
@Bean
Sampler otelSampler() {
    return Sampler.parentBased(Sampler.traceIdRatioBased(0.1));
}
```

## Instrument for questions you'll actually ask

The usual failure isn't too little instrumentation. It's instrumenting everything, until the dashboards are too noisy to read during an incident.

Before adding a metric or a custom span, you should be able to say what question it answers. "What's our checkout success rate by payment provider?" is a question. "Let's time every method, just in case" is not. Metrics and traces tied to real operational or business questions stay useful for years; ones added by reflex get ignored until someone deletes them.

## A real way this goes wrong

Every method is timed. The `uri` tag includes raw ids like `/users/123`, so the number of distinct series (the **cardinality**) explodes and Prometheus runs out of memory, while the SLO you care about stays unmeasured. Traces are sampled at 0.1%, so the incident has none. Logs don't include the `traceId`, so you can't link them to traces.

The mistake is instrumenting without a budget. The fixes:

- tag by route template, not raw URI;
- keep tags low-cardinality;
- use exemplars to link metrics to traces;
- pass trace ids into your logs;
- keep one RED dashboard (rate, errors, duration) per user journey.

If you can't find a trace for a failed checkout, either sampling is too low or ids aren't being passed along. Fix that before adding more timers.

## When it's the wrong tool

A full OpenTelemetry stack is overkill for a batch job that logs one line. And a Micrometer setup that explodes cardinality is worse than having no metrics. Instrument your SLIs, the few numbers that define "working", first.
