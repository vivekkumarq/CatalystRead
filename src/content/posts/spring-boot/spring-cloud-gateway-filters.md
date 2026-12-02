---
title: "Spring Cloud Gateway Filters: Where Routing Stops Being a Reverse Proxy"
slug: "spring-cloud-gateway-filters"
description: "Global versus GatewayFilter, ordered chains, request mutation, and the failure modes of putting business logic in the gateway."
publishedAt: "2026-09-06"
category: "Spring Boot"
tags:
  - Spring Boot
  - Spring Cloud Gateway
  - API Gateway
  - Reactive
sources:
  - title: "Spring Cloud Gateway reference"
    publisher: "VMware / Broadcom"
    url: "https://docs.spring.io/spring-cloud-gateway/reference/"
  - title: "GatewayFilter factories"
    publisher: "Spring Cloud Gateway docs"
    url: "https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway/gatewayfilter-factories.html"
---

Spring Cloud Gateway is a WebFlux application that routes HTTP requests and runs a **filter chain** for each route:

- **predicates** pick the route, using things like `Path`, `Host` or `Header`;
- **filters** rewrite the request, call the downstream service, then rewrite the response.

If you treat it as "nginx in Java", you'll end up putting too much business logic on the event loop, and discover that one blocking JDBC call in a filter stalls everybody.

## Global filters versus per-route filters

- **`GlobalFilter`s** run for every request: security headers, access logs, correlation ids.
- **`GatewayFilter` factories** are attached to individual routes, in YAML or the Java DSL: `AddRequestHeader`, `Retry`, `CircuitBreaker`, `RequestRateLimiter`.

The order is explicit, set through `Ordered` and the chain's `filter(exchange, chain)` continuation. Getting authentication and routing in the wrong order is how unauthenticated requests reach a backend, or how CORS preflight requests die.

```yaml
spring:
  cloud:
    gateway:
      routes:
        - id: orders
          uri: lb://orders-service
          predicates: [ Path=/orders/** ]
          filters:
            - StripPrefix=1
            - name: Retry
              args:
                retries: 3
                statuses: BAD_GATEWAY
```

Watch for these:

- **`StripPrefix`** is the filter you forget, and then the backend returns 404.
- **`Retry` on a POST** is how you charge someone twice. Retries need methods that are safe to repeat, or idempotency keys.
- **`RequestRateLimiter`** needs a `KeyResolver` (by IP or by user) and Redis. A badly chosen key either limits nothing, or blocks a whole office behind one NAT address.

## Changes are copy-on-write

The `ServerWebExchange` is mostly immutable. To change the path, headers or principal, you call `mutate()` and get a new copy.

Filters that read the request body, like `ReadBodyPredicate` or caching request filters, have to buffer it in memory. Buffering unbounded JSON is a memory incident waiting to happen, so set limits. For streaming uploads, don't install any filter that needs the whole body.

Downstream timeouts, Netty's connect and response timeouts, belong in the HTTP client configuration; don't leave them to hope. Circuit breakers wrap the proxied call, but they won't fix a slow app.

## What not to put in the gateway

- **Full OAuth token introspection** that calls a slow identity provider on every request, with no cache.
- **Business validation** that duplicates what the service already does.
- **Combining three backends into one response** (a backend-for-frontend). It's possible, but now you own a composition layer with all the failure modes of fanning out.

Keep the gateway a **policy and routing** layer: TLS, authentication and authorisation, rate limits, path rewriting, and canary routing.

Custom reactive filters must never block. Using `publishOn` or `subscribeOn` with a bounded elastic pool is an escape hatch, not an architecture.

Read the list of filter factories. Then turn on `DEBUG` logging and trace the route id and filter order for one request. If you can't explain the chain, you don't have a gateway design; you have a YAML file.
