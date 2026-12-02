---
title: "The Actuator Endpoints Worth Exposing (and How to Lock Them Down)"
slug: "spring-boot-actuator-endpoints-worth-exposing"
description: "Which Spring Boot Actuator endpoints earn their place in production, and the security configuration that keeps them from becoming an attack surface."
publishedAt: "2025-04-15"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - DevOps
  - Spring Security
  - Observability
---

Actuator ships with more than a dozen endpoints. The right answer to "which should we expose?" is neither "all of them" nor "none". It's a short, deliberate list, with an access decision for each.

Teams get this wrong in both directions. Some expose `/actuator/env` to the internet and leak configuration secrets. Others lock everything down so tightly that on-call can't see anything during an incident.

## Start from an empty allow-list

The safest default is to expose nothing over the web and opt in to each endpoint, rather than starting from `*` and trying to remember what to remove.

```yaml
management:
  endpoints:
    web:
      exposure:
        include: health,info,metrics,prometheus
  endpoint:
    health:
      show-details: when-authorized
      probes:
        enabled: true
```

- **`health`** is close to mandatory. Load balancers and orchestrators use it for liveness and readiness checks.
- **`info`** is a cheap way to show build details, like the git commit and version.
- **`metrics`** and **`prometheus`** (from `micrometer-registry-prometheus`) are what your monitoring scrapes. They're safe on an internal network, though still worth authenticating.

## The ones that need a second look

Some endpoints are genuinely useful, but leak information that unauthenticated callers should never see:

- **`env`** dumps every property source, including anything in the `Environment` that wasn't masked: database URLs, and sometimes credentials if someone skipped the secrets manager. Spring Boot hides well-known sensitive key names by default, but that's a deny-list, not a guarantee.
- **`heapdump`** hands over a full memory dump on request. It can contain session tokens, decrypted request bodies, or anything else your app was holding at the time. Treat it like a password.
- **`threaddump`** and **`loggers`**: `threaddump` leaks little, but `loggers` lets a caller change log levels at runtime. That's genuinely useful during a live incident, and genuinely dangerous if anyone can switch production logging to `TRACE` and watch request bodies scroll past.
- **`shutdown`** is disabled by default for good reason. Keep it that way, except in tightly controlled setups like an orchestrator's own lifecycle hooks.

## Securing what you do expose

Actuator endpoints should have their own authorisation rules, separate from your API's, and ideally live on a different port, so network rules can do part of the job.

```yaml
management:
  server:
    port: 9001
```

```java
@Bean
SecurityFilterChain actuatorSecurityChain(HttpSecurity http) throws Exception {
    return http
        .securityMatcher(EndpointRequest.toAnyEndpoint())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers(EndpointRequest.to("health", "info")).permitAll()
            .anyRequest().hasRole("OPS"))
        .httpBasic(Customizer.withDefaults())
        .build();
}
```

On a separate port, actuator never has to be reachable through your public load balancer at all. A security group or ingress rule can limit it to your private network, which is a stronger guarantee than any check in application code.

## A sensible default

For most services:

- **`health`**, with liveness and readiness probes for Kubernetes, and **`info`**: public or nearly public.
- **`metrics`** and **`prometheus`**: limited at the network level to your monitoring systems.
- **`env`**, **`loggers`**, **`threaddump`**, **`mappings`**, **`beans`**: authenticated operators only.
- **`heapdump`** and **`shutdown`**: never outside a locked-down operator boundary.

The goal isn't zero exposure. It's making sure every exposed endpoint was a decision, not a default nobody revisited.

## A worked example

- `health` is split into liveness and readiness.
- `info` shows the git SHA.
- `prometheus` runs on a separate management port.
- `env` and `heapdump` are off in production, or authenticated and network-restricted.

Health groups are set so liveness checks only the process, while readiness also checks the database. Kubernetes probes hit the management port, not the public 8080. A test confirms that an unauthenticated `GET /actuator/env` returns 404 or 401.

## Common mistakes

- Actuator on the public internet with everything exposed.
- `env` and `heapdump` exposed without auth on the public port.
- A liveness check that calls a slow dependency, so Kubernetes kills healthy pods.
- A readiness check that includes a downstream you can't fix, causing a death spiral of restarts.
- The `logfile` endpoint leaking secrets.
- High-cardinality metric tags exposed through actuator.

## When it's the wrong tool

Actuator isn't an APM tool. Never expose `shutdown`, or any endpoint that changes state, in production. If you already run a dedicated metrics agent, a second Prometheus scrape may just be noise. A custom "status" page for executives is not a health check. A heap dump endpoint on a 32 GB heap is useless without a plan for downloading it. Skip `beans` in production. Keep the exposed set small and authenticated.
