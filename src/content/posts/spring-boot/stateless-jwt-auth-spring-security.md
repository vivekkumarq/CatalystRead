---
title: "Building Stateless JWT Authentication with Spring Security"
slug: "stateless-jwt-auth-spring-security"
description: "A working approach to stateless JWT authentication in Spring Security, covering filter placement, claims, and the token revocation problem it doesn't solve."
publishedAt: "2025-03-28"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Spring Security
  - Java
  - REST APIs
---

Stateless JWT authentication is popular because it removes server-side session storage. That makes it easy to add servers, and you no longer need sticky sessions.

It also creates problems session-based auth never had, the biggest being **revocation**: how do you cancel a token before it expires? So build the mechanics carefully, and be honest about that trade-off from the start.

## Wiring the filter

The core idea is a custom filter that runs before Spring Security's built-in authentication filters. It pulls out the bearer token, validates it, and fills in the `SecurityContext` if it checks out.

```java
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtDecoder jwtDecoder;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                     FilterChain chain) throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.startsWith("Bearer ")) {
            try {
                Jwt jwt = jwtDecoder.decode(header.substring(7));
                var authorities = jwt.getClaimAsStringList("roles").stream()
                        .map(SimpleGrantedAuthority::new)
                        .toList();
                var auth = new JwtAuthenticationToken(jwt, authorities);
                SecurityContextHolder.getContext().setAuthentication(auth);
            } catch (JwtException ex) {
                // Leave the context empty; downstream authorization will reject the request.
            }
        }
        chain.doFilter(request, response);
    }
}
```

Registering it correctly matters as much as writing it. It has to run before `UsernamePasswordAuthenticationFilter`, and the configuration must switch off session creation completely, so nothing quietly falls back to a session.

```java
@Bean
SecurityFilterChain filterChain(HttpSecurity http, JwtAuthenticationFilter jwtFilter) throws Exception {
    return http
        .csrf(CsrfConfigurer::disable)
        .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/api/auth/**").permitAll()
            .anyRequest().authenticated())
        .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class)
        .build();
}
```

If it fits your setup, Spring's own resource-server support, `spring-boot-starter-oauth2-resource-server` with `.oauth2ResourceServer(oauth2 -> oauth2.jwt(...))`, does most of this for you. Prefer it over a hand-written filter unless you have a specific reason.

## Keep the claims small

Resist the urge to stuff a whole user profile into the token. Include only what authorisation decisions need: subject, roles, tenant id and expiry. Fetch anything else from a database or another service, using the subject as the lookup key.

Every byte in the JWT travels in the header of every request. And a bloated token is a habit that's hard to undo once clients depend on its shape.

```java
String token = Jwts.builder()
        .subject(user.getId().toString())
        .claim("roles", user.getRoles())
        .claim("tenant", user.getTenantId())
        .issuedAt(new Date())
        .expiration(Date.from(Instant.now().plus(15, ChronoUnit.MINUTES)))
        .signWith(signingKey)
        .compact();
```

## You still have to solve revocation

Being stateless cuts both ways: the server can't cancel a token it never kept a record of. If an account is compromised or a user is deactivated, a JWT issued five minutes ago stays valid until it expires, whatever the database says.

Three practical defences, usually combined:

- **Short-lived access tokens**, 5 to 15 minutes, paired with a refresh token, so a leaked access token can't do much damage for long.
- **A deny-list** for the rare token that must die immediately. Store revoked token ids (the `jti` claim) in Redis, expiring when the token would, and check the list in the filter.
- **A `tokenVersion` claim** tied to the user record. Increase it on a password change or deactivation, and reject any token whose version doesn't match.

None of these makes you truly stateless again. But they limit the damage without bringing back a full session store, which is usually why you chose JWTs in the first place.

## A worked example

- Use the resource server: `oauth2ResourceServer().jwt()`.
- Fetch signing keys (JWKs) from the issuer.
- Use `sub` as the principal, and convert a `roles` claim into authorities.
- Create no session.
- In tests, use the `jwt()` post-processor.
- For key rotation, keep two keys in the JWK set.

An expired `exp` gives a 401; a missing role gives a 403.

## Common mistakes

- HS256 with one shared secret copied into every microservice.
- Accepting `alg: none`, or trusting whatever algorithm the token claims.
- Keeping the secret in the repo.
- Storing JWTs in `localStorage` in an app open to XSS, without thinking about it.
- Fat tokens full of personal data.
- No audience (`aud`) or issuer (`iss`) check.
- Long-lived access tokens with no refresh.
- Using the JWT as a database: state that needs revoking, but can't be.
- Clock differences between servers causing `nbf` (not-before) failures.
- "Logout" that only deletes the token on the client, while it stays valid for 24 hours.

## When JWTs are the wrong tool

Browser apps you build yourself are often better served by a backend-for-frontend and a cookie session. Service-to-service calls may suit mutual TLS. If you need instant revocation, a session store or token introspection beats a 12-hour JWT; opaque tokens checked at the gateway can be simpler. Don't encode a shopping cart in a JWT. For human login, use OIDC rather than hand-rolling a password grant. And a simple server-rendered app should just use normal sessions.
