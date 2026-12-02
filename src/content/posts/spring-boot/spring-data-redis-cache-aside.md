---
title: "Spring Data Redis Cache-Aside: TTLs, Stampede, and the Null That Was a Miss"
slug: "spring-data-redis-cache-aside"
description: "Cache-aside with RedisTemplate and @Cacheable: serialization, stampede locks, negative caching, and when the annotation hides a thundering herd."
publishedAt: "2026-09-11"
category: "Spring Boot"
tags:
  - Spring Boot
  - Redis
  - Caching
  - Spring Data
sources:
  - title: "Spring Data Redis"
    publisher: "Spring"
    url: "https://docs.spring.io/spring-data/redis/reference/"
  - title: "Caching Annotations"
    publisher: "Spring Framework"
    url: "https://docs.spring.io/spring-framework/reference/integration/cache/annotations.html"
---

**Cache-aside** is a simple pattern: look in the cache first; on a miss, load from the database and write the result into the cache. Spring's `@Cacheable` plus a Redis `CacheManager` gives you exactly that, through AOP.

It's easy to ship, and easy to **stampede**. A 5-minute TTL on a hot key that expires at the same instant on every replica isn't a cache; it's a scheduled database spike.

## Cache-aside, not write-through

`@Cacheable` loads on a miss. `@CachePut` and `@CacheEvict` are how writes keep the cache in step. If you update Postgres and forget to evict, Redis keeps serving the old value, a ghost.

Let a transactional listener (`@TransactionalEventListener(AFTER_COMMIT)`) own eviction, so a rolled-back transaction doesn't leave a new value in the cache. Think of it in two parts: the **database is the truth**, and Redis is a hint with an expiry date.

```java
@Cacheable(cacheNames = "user", key = "#id")
public User get(long id) { return repo.findById(id).orElseThrow(); }
```

**Serialisation:** Java's built-in serialisation is a trap. Prefer JSON or a typed codec, plus a **versioned key prefix** like `user:v2:`, so a new deploy doesn't try to decode data written by the old one.

**Key design:** include the tenant. `user:42` on a shared Redis is a cross-tenant bug waiting to happen.

## Misses, nulls and herds

Unless you configure it otherwise, `@Cacheable` caches **null** results (add `unless="#result == null"` to stop that).

Caching "not found" on purpose, called **negative caching**, stops repeated lookups for missing ids from hammering the database. But it also keeps saying "not found" after the item has been created. Give negative entries a shorter TTL than positive ones.

**Stampedes:** when 200 pods miss at the same moment, they all hit the database together. Your options:

- **TTL jitter:** add a little randomness to each expiry, so keys don't all expire at once.
- **Single-flight:** a per-key lock in Redis (`SET NX`, then wait), so only one caller reloads.
- **An in-process request coalescer.**

Spring doesn't do this for you. `sync=true` on `@Cacheable` only coordinates threads inside **one** JVM.

**Redis Cluster:** keys that must be handled together atomically need hash tags, like `{user42}profile`. Pipelines and `MGET` across different slots fail.

**Timeouts:** a slow Redis plus a huge Hikari pool is an outage shaped like a deadlock. Decide **on purpose** whether to fail open (fall back to the database, adding load) or fail closed (return errors).

## When not to use @Cacheable

Avoid it for huge objects, for results unique to each request, and for methods whose result depends on more than their arguments, such as the current time or the security context. It also does nothing for methods called on `this`, because AOP can't intercept those.

Use `RedisTemplate` directly when you need `SET` with NX/PX options, or when you're dealing with large collections that are awkward to scan.

Read the cache chapter of the Spring Data Redis docs, then add jitter to the TTLs of your hottest keys. Cache-aside is correct, but incomplete. The incomplete part is always the herd and the eviction.
