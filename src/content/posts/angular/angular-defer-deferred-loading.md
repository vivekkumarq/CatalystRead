---
title: "@defer: Lazy-Loading Angular Templates Without the Boilerplate"
slug: "angular-defer-deferred-loading"
description: "The @defer block turns lazy loading from a routing-level decision into a template-level one, with triggers that fit real UI patterns."
publishedAt: "2026-01-27"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - Performance
  - Lazy Loading
  - Frontend Engineering
---

Lazy loading in Angular used to stop at the route level. You could split a feature off into its own chunk of JavaScript, and that was as far as your control went. Everything inside a route, however heavy, shipped with that page's first load.

**`@defer`** moves that decision down to individual parts of a template, with a syntax that reads like the trigger you actually want.

## The basic shape

```typescript
@Component({
  selector: 'app-product-page',
  template: `
    <product-summary [product]="product()" />

    @defer (on viewport) {
      <product-reviews [productId]="product().id" />
    } @placeholder {
      <div class="reviews-skeleton"></div>
    } @loading (minimum 200ms) {
      <spinner />
    } @error {
      <p>Couldn't load reviews. <button (click)="retry()">Retry</button></p>
    }
  `,
})
export class ProductPage {
  product = input.required<Product>();
}
```

At build time, the component inside a `@defer` block, and everything it imports, is split into a separate chunk. None of `ProductReviews` reaches the browser until the trigger fires.

That's what makes `@defer` more than syntactic sugar. It's a real code-splitting boundary, not just a delay before rendering.

## Triggers that match real UI patterns

The triggers cover the cases that actually come up:

- **`on idle`**: when the browser is idle. This is the default if you don't name a trigger.
- **`on viewport`**: when the block scrolls into view. Ideal for content further down the page, like reviews or related products.
- **`on interaction`**: on a click or key press. Perfect for a comments section nobody reads until they click "show comments".
- **`on hover`**: start loading when the user shows intent, for things like a preview card.
- **`on timer(2s)`**: after a fixed delay.
- **`when someCondition()`**: your own boolean expression, which can be a signal.

You can combine triggers. You can also set a separate **`prefetch`** trigger. Then the chunk downloads on hover, but only renders on interaction, hiding the download time behind the user's intent:

```typescript
@defer (on interaction; prefetch on hover) {
  <heavy-chart [data]="data()" />
} @placeholder {
  <button>Show chart</button>
}
```

## Placeholder, loading and error aren't optional extras

Each sub-block matches a real state that used to need manual signal juggling:

- **`@placeholder`** shows before the trigger fires.
- **`@loading`** covers the download. Its `minimum` and `after` timing options stop a spinner flashing on fast connections.
- **`@error`** handles a chunk that fails to load. Before, that meant wrapping a dynamic import in try/catch by hand.

```typescript
@defer (on viewport; prefetch on idle) {
  <analytics-widget />
} @placeholder (minimum 500ms) {
  <widget-skeleton />
}
```

The `minimum` on `@placeholder` stops a skeleton flickering in and out when the real content arrives almost instantly. Most hand-written lazy loading skips that detail.

## Where it makes a real difference

The obvious win is a smaller first download on content-heavy pages:

- dashboards with widgets nobody scrolls down to,
- product pages with reviews and Q&A further down,
- admin panels with rarely-used advanced settings.

A less obvious win: it also helps Largest Contentful Paint, because the main thread isn't busy parsing JavaScript for components that aren't visible yet.

The mistake to avoid is deferring something at the top of the page, or something the user needs straight away. Putting `@defer (on interaction)` around a form's submit button, for example, adds a download delay to the very action the user is trying to complete. Use `@defer` for content that really is optional on first paint, not as a wrapper for anything that feels big.

## An example: comments further down the page

```html
@defer (on viewport) {
  <comments [postId]="id()" />
} @placeholder {
  <comments-skeleton />
} @error {
  <p>Comments failed to load.</p>
}
```

The comments chunk isn't in the first bundle, and Lighthouse shows a smaller JavaScript payload. For a widget the user will probably need, add `prefetch on idle`. In tests, use the defer testing APIs to trigger the block without scrolling.

## Common mistakes

- Deferring something on the LCP path (the main content that loads first).
- A placeholder that causes layout shift because it doesn't reserve the right height.
- An error block with no way to retry.
- Using `on interaction` for content that must be visible to search engines.
- Nested `@defer` blocks loading one after another, in a waterfall.
- Prefetching so eagerly that you undo the savings.
- Assuming `@defer` splits out services provided in root. The chunk may still pull in a large shared vendor library.

## When not to use @defer

- Tiny pipes and icons don't need it.
- Don't defer legal text that must be in the HTML for search engines, unless you server-render it.
- Splitting at the route level comes first. `@defer` is for splitting *within* a route.
- If a component is always at the top of the screen on mobile, `on viewport` may not behave the way you expect.
- For a kill switch, a feature flag plus `@if` is simpler than `@defer`.
