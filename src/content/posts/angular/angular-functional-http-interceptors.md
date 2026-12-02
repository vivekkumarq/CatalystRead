---
title: "Functional HTTP Interceptors: A Pipeline You Can Test Without a Module"
slug: "angular-functional-http-interceptors"
description: "How interceptors chain, where to attach auth headers and correlation IDs, and how to write a retry interceptor that does not duplicate POSTs."
publishedAt: "2026-09-05"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - HTTP
  - RxJS
  - Security
---

An **HTTP interceptor** is code that sees every request on the way out, and every response on the way back. It's a good place for things that apply to all requests, like adding headers.

Class-based interceptors worked, but they tangled Angular DI into a setup where it was easy to get the order wrong. **Functional interceptors** are just functions with this shape: `(req, next) => Observable<HttpEvent<unknown>>`.

You register them with `withInterceptors([...])` on `provideHttpClient`. The order is the array order, like middleware: the first interceptor sees the request first, and the last one sees the response first on the way back.

## A header interceptor that stays boring

```typescript
export const correlationInterceptor: HttpInterceptorFn = (req, next) => {
  const id = req.context.get(CORR_ID) ?? crypto.randomUUID();
  return next(req.clone({ setHeaders: { 'X-Request-Id': id } }));
};
```

This adds a correlation ID to every request, so you can trace it through your logs.

Read auth tokens inside the interceptor from a signal or a small `AuthStore`, not from a giant service that imports half the app.

If refreshing the token itself uses `HttpClient`, give the refresh call `HttpBackend` or a separate client with no interceptors. Otherwise the refresh goes back through the auth interceptor and loops until the tab dies.

## Retries are where people charge customers twice

- Retry GET and HEAD requests on 502 and 503 errors, with a delay between tries.
- **Don't retry POST** unless the API is idempotent (safe to repeat) and you send an idempotency key.

An interceptor that does `retry(3)` on every method is a billing incident with extra steps.

```typescript
export const retryGets: HttpInterceptorFn = (req, next) => {
  if (req.method !== 'GET') return next(req);
  return next(req).pipe(
    retry({ count: 2, delay: 400 }),
  );
};
```

## Testing without TestBed gymnastics

Functional interceptors are just functions. Pass in a fake `next` that returns `of(new HttpResponse({ body: {} }))`, and check the cloned request.

You still want one integration test with `HttpTestingController` for the combination of interceptors, like auth plus retry. Ordering bugs only show up when two interceptors both clone the request.

To opt a single call out of retries or logging, use **context tokens** (`HttpContext`). Don't check for a substring in the URL. That breaks as soon as a gateway prefix changes.

Think of interceptors as a **network policy layer**: correlation IDs, auth, caching headers and error mapping. Business decisions ("if this SKU, use that backend") belong in a data-access service. Mixing the two produces interceptors nobody dares touch.

## A retry interceptor that won't charge twice

Reads that are safe to repeat can retry. Writes need a key the server honours, not three identical POSTs.

```typescript
export const IDEMPOTENT = new HttpContextToken(() => false);

export const retrySafe: HttpInterceptorFn = (req, next) => {
  const canRetry =
    req.method === "GET" || req.context.get(IDEMPOTENT);
  if (!canRetry) return next(req);
  return next(req).pipe(retry({ count: 2, delay: 400 }));
};
```

The code that *knows* the payment API checks an `Idempotency-Key` header sets the context token and the header together. The interceptor must not guess from a URL prefix. Prefixes go stale when a backend-for-frontend remaps `/pay` to `/v2/charges`.

**Error mapping goes after retries.** Turn a 401 into "refresh the token and replay the request" only if the original request wasn't itself the refresh. And clone the request with a new header. Don't change `req` in place: if two subscribers share it, that's a shared-state bug.

## Common mistakes

- **Interceptor recursion.** A token refresh through the same `HttpClient` goes back through the auth, correlation and logging interceptors. Use `HttpBackend`, or a second `provideHttpClient` without the auth interceptor, for the refresh call.
- **Ordering bugs.** Logging that reads the body before calling `next` can consume a stream. Cloning too late drops a header another interceptor needed. Keep each interceptor small: clone, set headers, call `next`, maybe `catchError`. Put body inspection in a debug-only interceptor behind a flag.
- **Retrying on progress events.** `HttpClient` emits upload and download progress events. A `retry` that doesn't filter event types can restart a large upload because of a progress tick. Retry only on an `HttpErrorResponse`, or filter for the final response.
- **Server-side rendering.** Interceptors that touch `window` or `localStorage` for tokens crash the server render. Inject a token store that works on both platforms. On the server, skip auth headers or read a cookie from the current request.
- **Caching auth failures.** Five interceptors are stacked: auth, retry, correlation ID, error toast and a cache. On a 401, retry re-subscribes, auth attaches a stale token, and the cache returns an old 401 body as if it were a user profile. Meanwhile, a unit test that only mocks `HttpClient` never runs the real interceptors at all.

The root mistake is an unordered pipeline full of side effects. Keep interceptors small, document their order, never cache auth failures, and test with the real chain running. Don't retry 4xx errors, except for one controlled refresh path.

## When an interceptor is the wrong place

- If only one service needs a header, set it there. A global interceptor will surprise the next caller.
- Per-endpoint base URLs, GraphQL operation names and "this SKU goes to warehouse B" belong in services.
- A cache interceptor that tries to be Redis for every GET will hide side effects and serve one user's data to another. If you need a cache, key it by the user's identity, and make it opt-in through `HttpContext`.
- Don't show business-rule toasts for every HTTP error from an interceptor.
- Don't use interceptors as a routing layer that rewrites URLs.
- They don't handle WebSocket authentication.
- If the app talks to two backends with different auth, prefer an explicit API client for each.

Use interceptors for cross-cutting HTTP concerns that you can test as a chain, not as a junk drawer for product logic.

## Checklist

- The order is documented: correlation, then auth, then retry, then error mapping, then logging.
- POSTs only retry with an explicit context token and an idempotency header.
- Token refresh traffic uses a client without the auth interceptor.
- Each interceptor has a unit test with a fake `next`, plus one `HttpTestingController` test for the whole chain.
