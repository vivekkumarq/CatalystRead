---
title: "The Spring Security Filter Chain, From Request to SecurityContext"
slug: "spring-security-filter-chain-mental-model"
description: "How SecurityFilterChain is assembled, where UsernamePassword and JWT filters sit, and why 'it works in a test slice' still fails behind a gateway."
publishedAt: "2026-09-12"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Spring Security
  - Authentication
  - Java
---

At its heart, Spring Security is a chain of servlet **filters**. Each request passes through them in order, and by the end the chain has either filled in the `SecurityContext` (who this user is) or rejected the request.

Annotations like `@PreAuthorize` run much later, in method security, and they assume the context has already been set. If you don't know which filter runs when, you end up adding a second JWT parser, disabling CSRF "to make the SPA work", and still not knowing why the actuator endpoints are public.

## The chain is an ordered list

A `SecurityFilterChain` is a list of `Filter` beans plus a rule for which requests it handles. A typical API chain runs roughly in this order:

1. `DisableEncodeUrlFilter`, `WebAsyncManagerIntegrationFilter`
2. `SecurityContextHolderFilter`, which loads the security context (from the session, or nothing)
3. `HeaderWriterFilter`, `CorsFilter`, `CsrfFilter`
4. `LogoutFilter`
5. Authentication filters, such as `BearerTokenAuthenticationFilter` or form login
6. `AuthorizationFilter`, the replacement for the old `FilterSecurityInterceptor`

Each request matches exactly **one** chain. Give every chain a `securityMatcher`, so the actuator and your API don't share rules by accident.

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
  http.securityMatcher("/api/**")
      .csrf(csrf -> csrf.disable()) // APIs using Bearer, not cookie session
      .sessionManagement(s -> s.sessionCreationPolicy(STATELESS))
      .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
      .authorizeHttpRequests(a -> a
          .requestMatchers("/api/public/**").permitAll()
          .anyRequest().authenticated());
  return http.build();
}
```

Disabling CSRF is correct for an API that uses bearer tokens, and **wrong** for a cookie-session MVC app. Copying this API snippet into a Thymeleaf app with forms creates a vulnerability, not a simplification.

## Where the JWT is actually checked

The resource-server filter pulls out the bearer token. The `JwtDecoder` checks its signature and expiry, and converters turn the claims into a `JwtAuthenticationToken`.

If your gateway has already validated the token, and your service validates it again against a different set of keys (JWK set), you'll see random 401s after a key rotation. Pick one place to be the authority.

An **anonymous** user is a real `Authentication` object. `anonymous()`, `permitAll()` and `authenticated()` are not interchangeable. Health checks usually want `permitAll`; "you're not logged in" pages want anonymous.

## Debugging

In a **non-production** copy, set the logging level for `org.springframework.security` to DEBUG and watch which filter rejected the request.

If `SecurityContextHolder.getContext()` is empty inside an `@Async` method, that isn't a filter bug. The context isn't automatically copied to other threads; you have to propagate it.

If a `@WebMvcTest` passes but the real app returns 401, the test probably didn't use the same `SecurityFilterChain`, or it used `@WithMockUser` while production expects a real JWT. Tests should hit the same matcher you think production hits.

## A worked example

You expose `/api/**` with JWT and `/actuator/health` publicly, plus a second chain for a small admin UI that uses form login and CSRF. That's two beans with two `securityMatcher`s. A request to `/api/orders` never touches the form-login filters.

A `MockMvc` test that uses `httpBasic` against `/api` fails, and for the right reason: that chain doesn't enable HTTP Basic.

```java
.mockMvc.perform(get("/api/orders")
    .header("Authorization", "Bearer " + token))
    .andExpect(status().isOk());
```

Generate the test token with the same `JwtDecoder` as production, or use the `jwt()` request post-processor with the claim names your converter expects (`sub`, `roles`).

## Common mistakes

- **Blocking your CSS.** `anyRequest().authenticated()` on a chain that also matches static files blocks the CSS after a "secure by default" copy-paste.
- **CSRF disabled for a cookie-session SPA.** A classic security hole.
- **Several `SecurityFilterChain` beans without matchers.** They collide, and one wins unpredictably.
- **Async work without the context.** Inside `CompletableFuture.supplyAsync`, the `SecurityContext` is empty, so `@PreAuthorize` on that worker does nothing useful, or picks up the wrong thread's context if threads are reused.
- **A custom filter in the wrong place.** Added with `addFilterBefore` ahead of JWT parsing, it always sees an anonymous user. Added after `AuthorizationFilter`, it never sees the requests you expected.
- **Rules that never run.** `permitAll` on `/api/**` in a chain that's never reached, because an earlier chain already matched the request.

The fix for all of these: draw your chains, give each one matcher, and test with the real `HttpSecurity` setup.

## When this is the wrong tool

The filter chain is the wrong place for business rules like "can this user see order 12?", beyond simple role checks. That's domain authorisation and belongs in the service. It's also not an API gateway: rate limits, a WAF and mTLS termination belong at the edge.

A batch job with no HTTP doesn't need a filter chain; use method security or nothing. And for machine-to-machine calls, use client credentials, not a browser-style OAuth2 login. If the `oauth2Login` defaults already do what you need, don't customise the order at all.

## Checklist

- Every chain has a `securityMatcher`, and the actuator isn't accidentally on the API chain.
- CSRF matches how sessions work: on for cookies, off for bearer-only APIs.
- JWTs are validated in one place, either the gateway or the resource server's JWK set.
- Slice tests hit the same matcher, with the same kind of token, as production.
