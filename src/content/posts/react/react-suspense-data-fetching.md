---
title: "Suspense for Data Fetching: The Part That Isn't Just Loading Spinners"
slug: "react-suspense-data-fetching"
description: "Suspense is a coordination mechanism for async UI, not a spinner component. Understanding what it actually catches changes how you structure data fetching."
publishedAt: "2026-02-05"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - Suspense
  - Data Fetching
  - Frontend Engineering
---

`<Suspense fallback={<Spinner />}>` looks like a wrapper for showing a loading state. That isn't wrong, but it undersells it.

Suspense is a way for a component to tell React: "I'm not ready yet. Try again once this promise resolves." React then coordinates everything: showing a fallback, retrying, and finally displaying the result. It works across as many nested async components as you like, and none of them has to manage its own `isLoading` flag.

## What "suspending" means

A component **suspends** by *throwing a promise* during render. Not an error, a promise.

1. React catches it.
2. It walks up to the nearest `<Suspense>` boundary and shows that boundary's fallback.
3. It waits for the promise to resolve.
4. It renders the component again. If it doesn't throw this time, the real content appears.

In normal use, you don't write the `throw` yourself. A data-fetching library or framework does it for you. Here's the basic "resource" pattern:

```jsx
function ProductDetails({ resource }) {
  const product = resource.product.read(); // throws while pending, returns data once resolved
  return <h1>{product.name}</h1>;
}

function ProductPage({ id }) {
  const resource = useMemo(() => fetchProduct(id), [id]);
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductDetails resource={resource} />
    </Suspense>
  );
}
```

Compare that with the manual version every React developer has written dozens of times: a `useState` for the data, one for loading, one for errors, a `useEffect` to start the fetch, and conditional rendering for all three, repeated in every component that fetches anything.

Suspense moves the "is it loading?" branching out of the component and into the boundary.

## Nested boundaries give you separate loading states for free

With several `<Suspense>` boundaries at different levels, independent parts of the page can finish on their own schedule, instead of all waiting for the slowest:

```jsx
function Dashboard() {
  return (
    <>
      <Suspense fallback={<HeaderSkeleton />}>
        <UserHeader />
      </Suspense>
      <Suspense fallback={<ChartSkeleton />}>
        <RevenueChart />
      </Suspense>
      <Suspense fallback={<TableSkeleton />}>
        <RecentOrders />
      </Suspense>
    </>
  );
}
```

If `RevenueChart` is slow and the other two are fast, the header and orders table appear straight away, and only the chart shows its skeleton. You get that without juggling three loading flags by hand.

## Waterfalls are still your job

Suspense coordinates what's *shown*, not *when things are fetched*.

If `ProductDetails` fetches during its own render, and its child then fetches something that depends on the parent's result, you still get a **waterfall**: one request after another. Suspense only hides the ugliest symptoms (layout shift, flickering spinners). It doesn't remove the delay.

Start independent fetches in parallel, *before* rendering, not inside nested components that suspend:

```jsx
function ProductPage({ id }) {
  // both start immediately, not one-after-the-other
  const productResource = useMemo(() => fetchProduct(id), [id]);
  const reviewsResource = useMemo(() => fetchReviews(id), [id]);

  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProductDetails resource={productResource} />
      <Reviews resource={reviewsResource} />
    </Suspense>
  );
}
```

## Error boundaries are the other half

Suspense handles "not ready yet". It says nothing about "it failed". A rejected promise still needs an `ErrorBoundary` around the `Suspense` boundary, because a rejection is thrown like any other render error:

```jsx
<ErrorBoundary fallback={<ProductError />}>
  <Suspense fallback={<ProductSkeleton />}>
    <ProductDetails resource={resource} />
  </Suspense>
</ErrorBoundary>
```

## Don't build your own resource cache

The `resource.read()` pattern above is just for illustration. Writing a correct suspending cache by hand is genuinely hard. It has to de-duplicate reads that happen at the same time, handle cache invalidation, and not leak memory.

In practice, use something built for it: React Query's Suspense mode, SWR with `suspense: true`, or your framework's own data layer (like Next.js's `fetch` integration). Don't write throw-a-promise plumbing in your app code.

## An example

- A Server Component awaits a cached `fetch`.
- A client child calls `use(promise)`, which suspends up to the nearest fallback.
- The comments section has its own boundary, so the article appears first.
- Don't fetch in an effect and then throw a promise without a cache. That loops forever.

For client-only apps, a query library with `suspense: true` can do the throwing for you, but you still need a boundary for each widget.

## Common mistakes

- One giant boundary around the whole app.
- Fetching during render without de-duplication.
- Waterfalls: the parent awaits, then the child awaits, when both could have run in parallel.
- Showing the fallback on every keystroke.
- Mixing Suspense with your own `isLoading` flags, so the two fight.
- Using one spinner for "error", "empty" and "loading", which are three different states.
- Server rendering that waits for the slowest child anyway, which cancels out the benefit of streaming.

## When Suspense is the wrong tool

- It isn't error handling.
- It doesn't debounce inputs.
- A page with one simple fetch can use an effect and local state.
- Don't wrap every button in Suspense.
- For dashboards that poll, a query library's refetch interval may be clearer.
- If your host can't stream responses, Suspense still helps in the browser, but you won't get the benefits of streaming HTML.
