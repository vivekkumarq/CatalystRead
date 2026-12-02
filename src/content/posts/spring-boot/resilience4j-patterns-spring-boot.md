---
title: "Circuit Breakers, Bulkheads, and Retries: Resilience4j in Spring Boot"
slug: "resilience4j-patterns-spring-boot"
description: "How to combine Resilience4j's circuit breaker, bulkhead, and retry modules in Spring Boot without letting them fight each other."
publishedAt: "2025-06-17"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Java
  - Microservices
  - Backend Engineering
---

Retries and circuit breakers look like opposites, but they answer the same question at different time scales: what do you do when a call to another service fails?

Used together without care, they can make each other worse. Retries quietly soak up failures, so the circuit breaker never sees enough of them to trip. Then, when the retries finally can't keep up, the collapse is much bigger. Resilience4j gives you all the pieces; wiring them in the right order takes judgement.

```flow
{
 "title": "A circuit breaker opens and closes",
 "metrics": [
  "Breaker"
 ],
 "nodes": {
  "svc": "⚙️ Order service@0,50",
  "cb": "🛡️ Circuit breaker@45,50",
  "pay": "💳 Payment service@95,50"
 },
 "steps": [
  {
   "t": "Closed: calls pass",
   "s": "Normally every call goes through and the breaker counts failures.",
   "go": [
    [
     "svc>cb"
    ],
    [
     "cb>pay: charge"
    ],
    [
     "pay>svc: ok"
    ]
   ],
   "m": {
    "Breaker": "+closed"
   }
  },
  {
   "t": "Failures pile up",
   "tag": "problem",
   "s": "Payments starts timing out. Each call ties up a thread for 5 seconds.",
   "go": [
    [
     "cb>pay!: timeout"
    ]
   ],
   "note": {
    "pay": "!slow"
   }
  },
  {
   "t": "Open: fail fast",
   "tag": "fix",
   "s": "Past 50% failures the breaker **opens**. Calls fail immediately with a fallback, so threads aren't wasted.",
   "go": [
    [
     "svc>cb"
    ],
    [
     "cb>svc!: fallback: pay later"
    ]
   ],
   "m": {
    "Breaker": "!open"
   }
  },
  {
   "t": "Half-open: test",
   "s": "After a wait, it lets a few calls through to see if Payments recovered.",
   "go": [
    [
     "cb>pay: trial call"
    ],
    [
     "pay>cb: ok"
    ]
   ],
   "m": {
    "Breaker": "half-open"
   }
  },
  {
   "t": "Closed again",
   "tag": "result",
   "s": "Trials succeed, so it closes and normal traffic resumes.",
   "m": {
    "Breaker": "+closed"
   },
   "k": "A breaker protects your service from a sick dependency, and gives the dependency room to recover."
  }
 ]
}
```

## Circuit breaker: stop calling a service that's down

A **circuit breaker** tracks how often calls to a dependency fail. Once the failure rate crosses a threshold, it stops making calls altogether for a cool-down period, failing fast instead of piling up slow requests that are doomed anyway. It works like the trip switch in your home's fuse box.

```yaml
resilience4j:
  circuitbreaker:
    instances:
      inventoryService:
        sliding-window-size: 20
        minimum-number-of-calls: 10
        failure-rate-threshold: 50
        wait-duration-in-open-state: 15s
        permitted-number-of-calls-in-half-open-state: 5
```

```java
@CircuitBreaker(name = "inventoryService", fallbackMethod = "fallbackStock")
public StockLevel checkStock(String sku) {
    return inventoryClient.getStock(sku);
}

private StockLevel fallbackStock(String sku, Throwable ex) {
    return StockLevel.unknown(sku);
}
```

The **fallback** method is what makes a circuit breaker safe to ship. Without one, an open circuit just turns every call into an exception, so the failure moves instead of being contained.

Design the fallback around what your callers can actually accept:

- a cached last-known value;
- a cautious default;
- or a clear "temporarily unavailable" response the UI can handle gracefully.

## Retries go inside the circuit breaker

Retries should sit **inside** the circuit breaker's protection. While the circuit is closed, retry a few times per call. Once the breaker opens, stop retrying and go straight to the fallback.

Get the annotation order wrong, or wire the decorators wrongly in code, and retries keep hammering a service the breaker has already decided is unhealthy.

```java
@Retry(name = "inventoryService")
@CircuitBreaker(name = "inventoryService", fallbackMethod = "fallbackStock")
public StockLevel checkStock(String sku) {
    return inventoryClient.getStock(sku);
}
```

```yaml
resilience4j:
  retry:
    instances:
      inventoryService:
        max-attempts: 3
        wait-duration: 100ms
        retry-exceptions:
          - java.io.IOException
        ignore-exceptions:
          - com.example.NotFoundException
```

Order matters because Resilience4j applies its decorators from the innermost (closest to your method) outwards. With `@Retry` above `@CircuitBreaker`, every retry attempt is something the circuit breaker sees and counts towards its failure rate. That's almost always what you want.

## Bulkhead: contain the damage

A **bulkhead** limits how many calls to one dependency can be in progress at once. That stops a slow service from using up every thread in your app and starving unrelated requests. The name comes from the walls that divide a ship's hull, so one leak doesn't sink the whole ship.

It's the difference between "the inventory service is slow" and "the inventory service is slow, and now checkout is down too, because there are no threads left".

```yaml
resilience4j:
  bulkhead:
    instances:
      inventoryService:
        max-concurrent-calls: 25
        max-wait-duration: 500ms
```

```java
@Bulkhead(name = "inventoryService")
@Retry(name = "inventoryService")
@CircuitBreaker(name = "inventoryService", fallbackMethod = "fallbackStock")
public StockLevel checkStock(String sku) {
    return inventoryClient.getStock(sku);
}
```

## Watch the metrics, not just the config

None of this is set-and-forget. A `failure-rate-threshold` and `sliding-window-size` chosen without real traffic data are guesses.

Resilience4j publishes detailed metrics through Micrometer: state changes, call outcomes, wait times. Put them on your dashboards, and revisit the thresholds after a few weeks of real behaviour. A circuit breaker that never trips might be configured correctly, or so loosely that it protects nothing. Without the data you can't tell which.

## A real way this goes wrong

A circuit breaker wraps a database call. When it opens, the fallback returns empty carts with a 200 status, so users see their carts vanish instead of an error. Retries with no random delay hammer a dependency that's trying to recover. A bulkhead allows 1,000 concurrent calls in front of a 10-connection pool.

The mistake is resilience that hides errors and retries too much. Fail loudly on checkout, retry only GET requests that are safe to repeat, and size bulkheads to match the pool behind them.

## When Resilience4j is the wrong tool

Don't wrap a simple in-process call with it. A circuit breaker on the database isn't the first fix for slow queries either. Sometimes timeouts plus a bounded pool are all you need. Use breakers on remote dependencies you can actually fail over from. And if a staging run at production-like volume doesn't show the benefit, ship a smaller version you can revert in one deploy.
