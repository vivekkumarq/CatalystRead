---
title: "Configuration Profiles and Externalized Config, Done Right"
slug: "spring-boot-configuration-profiles-externalized-config"
description: "A pragmatic approach to Spring profiles and externalized configuration that avoids property sprawl and keeps environment differences honest."
publishedAt: "2025-04-29"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - DevOps
  - Configuration
  - Backend Engineering
---

Every Spring Boot project starts with one `application.yml`. Within a year it tends to have five profile-specific files, a handful of undocumented environment variables, and at least one property that only works because two config sources happen to load in a certain order.

None of that is inevitable. Spring's configuration model is more disciplined than most teams use it.

## Layer, don't duplicate

Copying the whole config file for each environment and editing a few lines is the biggest cause of drift. A profile-specific file should contain **only** the values that actually differ. Everything else stays in the base file and applies everywhere.

```yaml
# application.yml — shared defaults
spring:
  jpa:
    open-in-view: false
  jackson:
    default-property-inclusion: non_null

logging:
  level:
    root: INFO
```

```yaml
# application-prod.yml — only what changes
spring:
  datasource:
    url: ${DB_URL}
    hikari:
      maximum-pool-size: 20

logging:
  level:
    root: WARN
```

If a value is the same in every environment file, it belongs in the base file. That's a signal, not a coincidence.

## Precedence is a feature: use it

Spring Boot has a fixed order of property sources: command-line arguments, then environment variables, then profile-specific files, then the base file. It exists so you can override values without editing files.

The common mistake is fighting this order instead of using it, for example hard-coding an environment-specific value in a profile file when it should be an environment variable set at deploy time.

```java
@ConfigurationProperties(prefix = "app.payments")
public record PaymentsProperties(
        String providerUrl,
        Duration timeout,
        int maxRetries) {
}
```

```yaml
app:
  payments:
    provider-url: ${PAYMENTS_PROVIDER_URL}
    timeout: 5s
    max-retries: 3
```

Prefer `@ConfigurationProperties` over scattered `@Value` injections. You get type-safe configuration that's validated and autocompleted in your IDE. It also **fails at start-up** if a required property is missing, instead of throwing a null pointer three requests into production traffic.

For properties with real limits, like a positive retry count, add `@Validated` and Bean Validation annotations to the record's fields.

## Secrets don't belong in any profile file

However tidy your profiles are, real secrets (database passwords, API keys, signing keys) should never sit in a committed YAML file. That applies to profile files too, and even to secrets encrypted in the repo. Pull them from environment variables, backed by a secrets manager like Vault, AWS Secrets Manager or Kubernetes Secrets, at deploy time:

```yaml
spring:
  datasource:
    password: ${DB_PASSWORD}
```

For local development, use a `.env` file kept out of version control, or an `application-local.yml` that git ignores entirely. That keeps real credentials out of git history without adding friction.

## Name profiles for what they are

Name profiles after their **purpose** (`dev`, `staging`, `prod`, `test`), not after infrastructure (`server1`, `blue`). Infrastructure changes; what "production configuration" means doesn't.

Keep the `default` profile lean. Treat it as the safety net for local development and tests, not a dumping ground. A `spring.profiles.active` that silently falls back to values never meant for production is a subtle way to ship the wrong pool size or log level.

Configuration should be boring enough that a new engineer can work out which value wins in any environment in under a minute. If it takes longer, the layering has got away from you.

## A worked example

- `application.yml` holds the non-secret settings.
- `application-prod.yml` holds the production URLs.
- Secrets come from environment variables, or a secrets manager.
- `@ConfigurationProperties(prefix = "billing")` binds to a record that's validated at start-up.
- A `local` profile exists for developers.
- `prod` is never activated by a string in code.

A start-up test proves the app refuses to boot when `BILLING_API_KEY` is missing.

## Common mistakes

- Profile files that override each other in confusing ways, where the last one loaded wins.
- Secrets committed to git, for example in `application-prod.yml`.
- `@Value` annotations scattered everywhere.
- Surprises from relaxed binding between env vars and YAML, such as `BILLING_API_URL` versus `billing.api-url`, mapping the wrong property.
- Too many profiles, like `prod-eu-canary-3`.
- The `dev` profile active in production because of a typo in an environment variable.
- Changing config without a restart, when the app wasn't built for that.
- `spring.profiles.active` baked into the container image.

Fail fast on missing properties, and print the effective config at boot, with secrets redacted.

## When profiles are the wrong tool

Feature flags are not Spring profiles. Don't use profiles for per-tenant customisation at runtime. A 200-key YAML file is a smell; split it into modules. Pick one source of truth, either Kubernetes ConfigMaps or Spring Cloud Config, not both. If the app must reconfigure itself while running, you need a watcher, not a profile. And skip the old XML `applicationContext` for new apps.
