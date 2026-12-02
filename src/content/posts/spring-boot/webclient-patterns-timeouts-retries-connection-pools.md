---
title: "WebClient in Production: Timeouts, Retries, and Connection Pools"
slug: "webclient-patterns-timeouts-retries-connection-pools"
description: "The WebClient configuration that RestTemplate never forced you to think about, and why the defaults are wrong for most production traffic."
publishedAt: "2025-05-30"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Java
  - Reactive
  - Backend Engineering
---

`WebClient.create()` works fine in a demo and is a liability in production. Out of the box it has no timeout, no retry policy, and a connection pool sized for convenience rather than for your real traffic.

Each of those defaults needs a deliberate decision before the client talks to a real service.

## Timeouts on every layer that can hang

One "timeout" setting isn't enough, because a slow call can get stuck at several points:

- opening the TCP connection;
- waiting for the response;
- waiting in the connection pool for a free connection.

```java
HttpClient httpClient = HttpClient.create()
        .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, 2000)
        .responseTimeout(Duration.ofSeconds(5))
        .doOnConnected(conn -> conn
                .addHandlerLast(new ReadTimeoutHandler(5))
                .addHandlerLast(new WriteTimeoutHandler(5)));

WebClient client = WebClient.builder()
        .clientConnector(new ReactorClientHttpConnector(httpClient))
        .baseUrl("https://payments.internal.example.com")
        .build();
```

Without a `responseTimeout`, a service that accepts the connection and then never replies holds your request open forever. Enough of those pile up and exhaust your event-loop threads, or your own callers' time budget.

Set timeouts a few seconds tighter than the SLA you've promised **your** callers. But don't go below the downstream's documented worst case: a timeout shorter than the operation can legitimately take just turns a slow success into a guaranteed failure.

## Retries need limits, or they make things worse

Retrying blindly on every error is how a struggling service gets pushed into a full outage. The retries themselves become the load that tips it over. Retry only on errors that are genuinely temporary, and back off between attempts.

```java
webClient.get()
        .uri("/accounts/{id}", accountId)
        .retrieve()
        .bodyToMono(AccountDto.class)
        .retryWhen(Retry.backoff(3, Duration.ofMillis(200))
                .filter(ex -> ex instanceof WebClientRequestException
                        || (ex instanceof WebClientResponseException wcre
                            && wcre.getStatusCode().is5xxServerError()))
                .jitter(0.5));
```

- **Never retry a 4xx.** The server is telling you the request itself is wrong. Sending it again changes nothing except the size of your logs.
- **Never retry a write that isn't safe to repeat,** like a `POST`, unless it carries an idempotency key. Otherwise a network blip on the first attempt can make the operation happen twice.

## Connection pools sized for reality, not guesswork

The default pool size was chosen without any knowledge of your traffic:

- **Too small,** and requests queue for a free connection, so your timeouts fire under normal load.
- **Too big,** and you can exhaust the downstream service's own connection limits, or your memory.

```java
ConnectionProvider provider = ConnectionProvider.builder("payments-pool")
        .maxConnections(50)
        .pendingAcquireMaxCount(500)
        .pendingAcquireTimeout(Duration.ofSeconds(2))
        .maxIdleTime(Duration.ofSeconds(30))
        .build();

HttpClient httpClient = HttpClient.create(provider);
```

Work out `maxConnections` from real numbers: the expected calls per second to this service, times how long each call usually takes, plus headroom for spikes. Don't pick a round number because it looks reasonable.

`pendingAcquireTimeout` matters as much as the pool size. Without it, a request waiting for a connection can wait far longer than your other timeouts suggest, because it never even reaches the point where they start counting.

## One client per downstream, not one for everything

With one shared `WebClient` for every outgoing call, a single slow, unreliable service can use up the connection pool that a healthy, unrelated service also needs.

Give each important downstream its own `WebClient` bean, with its own pool, timeouts and retry policy tuned to how that service really behaves. It's more configuration up front. But it turns "one dependency is having a bad day" into a contained problem instead of a cascading one.

## A real way this goes wrong

A WebClient is created for every request, leaking resources. Timeouts are infinite, and retries fire on POSTs. A flood of parallel `.block()` calls blocks the event loop. The pool allows 500 connections against a backend that can take 50.

The mistake is a client without a planned lifecycle. Share the client, set timeouts, retry only safe methods, and never block the event loop at volume.

## When it's the wrong tool

If plain `RestClient`, or blocking calls on virtual threads, is simpler for your stack, use that instead. Don't mix blocking and reactive code at random. Use WebClient when you're already on Reactor, and you'll set the timeouts.
