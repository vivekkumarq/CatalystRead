---
title: "Spring Authorization Server: An OAuth 2.1 Provider in Your JVM"
slug: "spring-authorization-server-oauth"
description: "Registered clients, authorization consent, token customization, and when to run SAS versus buying Okta, Keycloak, or Entra."
publishedAt: "2026-09-08"
category: "Spring Boot"
tags:
  - Spring Boot
  - OAuth
  - Spring Security
  - Identity
sources:
  - title: "Spring Authorization Server reference"
    publisher: "Spring"
    url: "https://docs.spring.io/spring-authorization-server/reference/"
  - title: "OAuth 2.1 draft"
    publisher: "IETF"
    url: "https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1"
---

Spring Authorization Server (SAS) is a Spring Security project for building your own **authorisation server**: the service that logs users in and hands out tokens. It covers registered clients, the authorisation code flow with PKCE, refresh tokens, OIDC userinfo and token introspection.

You probably know the other half already: the resource server (`spring-boot-starter-oauth2-resource-server`), which **checks** tokens. SAS is for when the identity provider is **your own** app, not a tenant at a vendor.

## What you must build, even though SAS is "just a starter"

- A `RegisteredClientRepository`, backed by JDBC in real deployments, listing the apps allowed to ask for tokens.
- A user store and an `AuthenticationProvider` for the login page.
- A consent screen, if third-party clients exist.
- Token settings: how long access tokens live, refresh-token rotation, and detection of reused refresh tokens.
- **Signing keys:** a `JWKSource` with key rotation. If you sign JWTs with a key sitting in `application.yml` committed to git, you have a souvenir, not a provider.

```java
RegisteredClient.withId("spa")
  .clientId("spa")
  .clientAuthenticationMethod(ClientAuthenticationMethod.NONE)
  .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
  .redirectUri("https://app.example.com/callback")
  .postLogoutRedirectUri("https://app.example.com/")
  .scope(OidcScopes.OPENID)
  .clientSettings(ClientSettings.builder().requireProofKey(true).build())
  .build();
```

**Public clients**, like browser apps that can't keep a secret, must use `requireProofKey(true)`, which turns on PKCE. **Confidential clients** need hashed secrets, never `{noop}` plain text. Use the authorisation code grant; the password grant has been removed, for good reasons.

## Customisation points

An `OAuth2TokenCustomizer` adds claims, like `tenant_id` and `roles`, that your resource servers will trust. Don't stuff personal data into JWTs, which can only be "revoked" by waiting for them to expire. If you need a kill switch, prefer opaque tokens checked by introspection, at the cost of an extra round trip.

Linking the login form to the OAuth flow relies on SAS plus Spring Security sessions. To run several instances, you need shared sessions (Spring Session) or a sticky login host. Setups with several issuers need care with the `iss` claim.

## When not to run SAS

If you need social login, passkeys, threat detection and a compliance questionnaire by tomorrow, a commercial identity provider, or Keycloak run by a team, is cheaper than a staff engineer reinventing password-recovery emails.

SAS shines for **first-party** microservices, in a company that already runs Spring, wants client registrations managed through GitOps, and can own key rotation and the uptime of the authorisation server. That server is on the critical path of everything.

Read the SAS how-to samples for JDBC and OIDC. Then sketch what happens when SAS is down: nobody can log in, and existing tokens only work until they expire. That availability story is why identity is often bought rather than built. If you do build it, treat SAS like a payments service: run it across several availability zones, back up the registered clients, and keep a runbook for a leaked signing key.
