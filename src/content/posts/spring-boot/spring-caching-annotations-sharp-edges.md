---
title: "Spring's Caching Annotations: Where They Bite"
slug: "spring-caching-annotations-sharp-edges"
description: "The gap between what @Cacheable looks like it does and what it actually does, including key collisions, exception handling, and self-invocation."
publishedAt: "2025-03-11"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Java
  - Caching
  - Performance
---

`@Cacheable` looks like a solved problem: annotate a method and get caching for free. It mostly works that way, until a subtle default catches you out:

- a shared cache key across overloaded methods;
- an unexpected cached value;
- a cache write that silently never happens, because of the same proxy limitation that trips up `@Transactional`.

## The proxy problem, again

Like `@Transactional`, Spring's caching works through a **proxy** wrapped around your bean. If one method on a bean calls a `@Cacheable` method on the **same** bean, the call skips the proxy, and the cache, entirely.

```java
@Service
public class ProductService {

    public ProductDto lookupForDisplay(Long id) {
        return getProduct(id); // bypasses the cache proxy
    }

    @Cacheable("products")
    public ProductDto getProduct(Long id) {
        return productRepository.findById(id)
                .map(ProductMapper::toDto)
                .orElseThrow();
    }
}
```

If your cache hit rate is far lower than expected, look for exactly this pattern before assuming the cache configuration is broken. The same goes for `@Cacheable` on a private method: it does nothing. Call through the proxy, by injecting the bean into itself or moving the method to another bean.

## Keys aren't as obvious as they look

By default, `SimpleKeyGenerator` builds the cache key from the method's arguments. That's fine for one argument. It gets dangerous with overloaded methods, or several parameters, because two different methods sharing a cache name, with the same argument types, can collide.

```java
@Cacheable(value = "products", key = "#id + '-' + #currency")
public ProductDto getProduct(Long id, String currency) {
    return pricingClient.priceFor(id, currency);
}
```

Write an explicit `key` (or `keyGenerator`) once a method takes more than one meaningful parameter. Never rely on the default when one cache name is shared by methods with overlapping signatures. It's an easy way to show the wrong currency's price to the wrong customer. In multi-tenant apps, the tenant must be part of the key too.

## Exceptions and nulls don't behave as you'd guess

By default, `@Cacheable` does **not** cache thrown exceptions. A failed lookup runs the method again on every call. That's usually what you want, but it can hammer a struggling service during an outage.

It **does** cache `null` return values by default, which usually isn't what you want. A lookup that legitimately found nothing is remembered for the whole TTL.

```java
@Cacheable(value = "products", unless = "#result == null")
public ProductDto getProduct(Long id) {
    return productRepository.findById(id)
            .map(ProductMapper::toDto)
            .orElse(null);
}
```

- `unless` runs **after** the method, and can look at the result.
- `condition` runs **before** the method, and can only look at the arguments.

Mixing them up is a common cause of "why is this still being cached?"

## Eviction is a design decision, not an afterthought

Every `@Cacheable` needs a matching way to remove stale entries. Otherwise it's a memory leak, with a TTL as its only rescue. `@CacheEvict` on the matching write path is the direct approach:

```java
@CacheEvict(value = "products", key = "#product.id")
public void updateProduct(Product product) {
    productRepository.save(product);
}
```

For caches in Redis or another external store, also set a TTL on the cache manager, rather than relying on `@CacheEvict` alone. Writes from other services, batch jobs or direct database changes never go through your evicting method, and would leave stale entries behind forever.

```yaml
spring:
  cache:
    redis:
      time-to-live: 10m
      cache-null-values: false
```

Caching pays off fastest on data that's read a lot and changes slowly: reference tables, computed totals, third-party lookups. Slapping `@Cacheable` on anything that "feels slow", without thinking about key uniqueness, nulls and eviction, is how caches become the thing on-call engineers trust least.

## A worked example

- `@Cacheable("orders")` on `find(id)`, with key `#id`.
- `@CacheEvict` on update.
- A Redis cache manager with JSON values and a TTL.
- Tests use a `SimpleCacheManager`.

Remember that `this.find(...)` from inside the class skips the cache. And unless you set `sync=true`, two threads that miss at the same moment will both run the method.

## Common mistakes

- Mutable cached objects shared between threads.
- Caching `null` forever.
- An unbounded Caffeine cache.
- Keys that leave out the tenant.
- Confusing `@CachePut` with eviction.
- Serialising JPA proxies into the cache.
- A TTL longer than the data can safely be out of date, like a price cached forever.

## When it's the wrong tool

`@Cacheable` is awkward for lists with many filter parameters, because the number of keys explodes. A dedicated cache service is clearer when invalidation is complex. Don't cache security decisions without a plan. A local cache on 20 pods is 20 separate copies of the truth; use Redis, or no cache. If the query takes 1 ms, skip caching. For public GETs, HTTP caching may be the better layer. And caching can't solve a consistency problem that needs a database. Use it for hot reads that are safe to be slightly stale.
