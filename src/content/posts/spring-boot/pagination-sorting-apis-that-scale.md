---
title: "Pagination and Sorting APIs That Actually Scale"
slug: "pagination-sorting-apis-that-scale"
description: "Why offset pagination falls apart under real data volume, and how to design keyset-based pagination and sorting APIs that stay fast at scale."
publishedAt: "2025-09-09"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - REST APIs
  - SQL
  - Performance
---

Spring Data's `Pageable` makes offset pagination so easy that hardly anyone questions it. Then a customer with a large dataset reaches page 400, and the request takes eleven seconds.

It's worth understanding why, because the fix isn't a bigger connection pool. It's a different way of paginating.

## Why offset pagination gets slower with every page

`PageRequest.of(400, 20)` turns into `LIMIT 20 OFFSET 8000`. The database still has to read and throw away the first 8,000 rows before it can return the 20 you asked for. OFFSET doesn't skip the work; it does the work and discards the result.

The deeper a client pages, the more rows the database walks past on every request, even though the response is always the same size. It's like finding page 400 of a book by counting every page from the start.

```java
Page<Order> orders = orderRepository.findByStatus(
        OrderStatus.SHIPPED, PageRequest.of(400, 20, Sort.by("createdAt").descending()));
```

For small tables, or shallow paging (say pages 1 to 20), this is perfectly fine. The cost is tiny, the API is easy to understand, and clients can build "jump to page 12" UIs. The problem is specifically **deep** paging over **large** tables.

## Keyset pagination: the same cost on every page

**Keyset** pagination, also called cursor pagination, replaces "skip this many rows" with "give me the rows after this point". It's written as a `WHERE` condition on the sort columns instead of an offset. It's like using a bookmark instead of counting pages.

```sql
SELECT id, status, created_at
FROM orders
WHERE status = 'SHIPPED'
  AND (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

```java
public interface OrderRepository extends JpaRepository<Order, Long> {

    @Query("""
        SELECT o FROM Order o
        WHERE o.status = :status
          AND (o.createdAt < :cursorTime
               OR (o.createdAt = :cursorTime AND o.id < :cursorId))
        ORDER BY o.createdAt DESC, o.id DESC
        """)
    List<Order> findPageAfter(OrderStatus status, Instant cursorTime, Long cursorId, Pageable pageable);
}
```

Why compare `(created_at, id)` together, instead of just `created_at`? To break ties reliably. Without a unique column in the sort, two rows with exactly the same timestamp can be skipped or repeated across a page boundary. That subtle bug only shows up under real write traffic.

With the right composite index, here `(status, created_at, id)`, this query costs about the same on page 1 as on page 4,000. The database jumps straight to the cursor position through the index, instead of scanning everything before it.

## The trade-off clients must accept

Keyset pagination gives up two things offset pagination gets for free:

- jumping straight to any page number;
- a reliable total count, without a separate (and also expensive) `COUNT(*)` query.

Most APIs handle this by being honest: they expose a cursor-based contract, rather than pretending it's still page numbers.

```json
{
  "data": [ { "id": 4821, "status": "SHIPPED" } ],
  "nextCursor": "eyJjcmVhdGVkQXQiOiIyMDI1LTA5LTA5VDEyOjAwOjAwWiIsImlkIjo0ODIxfQ==",
  "hasMore": true
}
```

That's a real constraint for UIs built around numbered page links, so talk to your API's consumers early, before the contract ships.

In practice, a mix works well. Offer offset pagination for the first few pages, where it's cheap and numbered pages are useful. Steer clients towards a cursor once they page deep enough for offset to hurt. Feeds and export-style endpoints benefit most from using keyset from day one.

## A worked example

`GET /orders?cursor=eyJpZCI6MTIzfQ&limit=20` uses keyset pagination on `(created_at, id)`, backed by an index on `(created_at, id)`.

- A sort like `sort=random_sql` is rejected.
- Offset paging as deep as `page=50000` is documented as admin-only.
- The total count is optional, sent as `X-Total-Count` on the first page only, because `COUNT(*)` over filtered rows is the expensive part.

## Common mistakes

- `OFFSET 10e6`, timing out.
- Client-chosen sort columns pasted into SQL without an allow-list, which is an injection risk.
- Cursors that leak personal data.
- Unstable ordering when `created_at` ties and there's no `id` tie-breaker.
- Filters that change between cursor pages.
- A bug that returns empty pages forever.
- Calculating the total count on every request against a huge table.
- Loading every page on the server to "simplify" things.

## When it's the wrong tool

Keyset is awkward for "jump to page 50" in a UI; capped offset paging may be fine there. Search engines like OpenSearch have their own `search_after`. If the data set is tiny, `findAll` is fine. Real-time feeds may want a `since_id`. Don't paginate an export; stream it, or build the file asynchronously. GraphQL has its own connection spec, so don't invent a third cursor format in the same app. And never return unbounded lists.
