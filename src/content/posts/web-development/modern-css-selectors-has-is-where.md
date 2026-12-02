---
title: "Modern CSS Selectors: :has(), :is(), and :where()"
slug: "modern-css-selectors-has-is-where"
description: "How :has(), :is(), and :where() let CSS express parent-based and grouped selectors that used to require JavaScript or repetitive rules."
publishedAt: "2026-08-04"
updatedAt: "2026-09-16"
category: "Web Development"
tags:
  - CSS
  - Web Development
  - Frontend Engineering
---

For years, "style a parent based on what's inside it" was the classic example of something CSS couldn't do. Every time, you wrote JavaScript to add a class to the parent. `:has()` finally fixed that. It arrived together with two other selectors, `:is()` and `:where()`, which fix a more everyday problem: long, repetitive selector lists that are hard to maintain.

## :has(): the parent selector, at last

`:has()` matches an element if something inside it matches the selector you pass in. With combinators like `+`, it can also look at siblings.

```css
/* style a form group differently when it contains an invalid input,
   without JavaScript toggling a class on the parent */
.form-group:has(input:invalid) {
  border-left: 3px solid var(--color-error);
}

/* style a card differently depending on whether it has an image,
   for layouts where that changes the grid */
.card:has(img) {
  grid-template-rows: auto 1fr;
}

/* a genuinely new capability: style a label based on a sibling checkbox's state */
.toggle-row:has(input:checked) {
  background: var(--color-selected);
}
```

The last example always needed JavaScript before. CSS had no way to select upwards to an ancestor. With `:has()` and `:checked` together, a checkbox can change how its whole row looks, with no script at all.

## :is(): shorter selector lists

Before `:is()`, applying one rule in several places meant writing out every combination:

```css
/* the old way */
article h2, article h3, article h4,
section h2, section h3, section h4 {
  font-weight: 600;
}

/* with :is() */
:is(article, section) :is(h2, h3, h4) {
  font-weight: 600;
}
```

`:is()` takes a list and matches if *any* item in it matches. Think of it as shorthand for "any of these".

It is also more forgiving. In an old-style comma list, one invalid selector can make the browser throw away the whole rule. Inside `:is()`, one bad entry doesn't break the rest.

## :where(): the same thing, with zero specificity

Specificity is the score CSS uses to decide which rule wins. `:is()` takes the score of the most specific item in its list. `:where()` matches in exactly the same way, but always scores zero. That makes it ideal for base styles that anyone should be able to override easily:

```css
/* :where() so any component-level class can override this without !important
   or a specificity fight */
:where(article, section, aside) :where(h2, h3, h4) {
  margin-block: 0.5em;
}

/* a real component override — this wins cleanly regardless of
   :where()'s selector complexity, because :where() contributes nothing */
.pricing-card h3 {
  margin-block: 1.5em;
}
```

This is why library and design-system authors use `:where()` so much. People using the library can override its base styles with one ordinary class, without having to out-score a selector they didn't write.

## Using all three together

```css
/* highlight any card-like container that has an unread badge inside it,
   across whichever component variant is present, without raising specificity */
:where(.card, .list-item, .notification-row):has(.badge--unread) {
  outline: 2px solid var(--color-accent);
}
```

## A note on :has() performance

`:has()` costs more than a simple selector, because the browser may have to look through an element's children to decide whether it matches. Modern browsers handle normal uses well. But avoid very broad ones. `body:has(.some-rare-class)`, checked on every change to the page, costs far more than a scoped `.form-group:has(input:invalid)`.

## A quick example

- `.card:has(input:invalid) { border-color: red }` styles the card when a field inside is invalid. No JavaScript.
- `:is(h1, h2, h3) a` styles links in any heading without repeating yourself.
- `:where(.nav a)` keeps specificity at zero so it's easy to override.
- `:has(+ .tooltip)` styles an element when a tooltip comes right after it.

You can check it with a Playwright test: type an invalid email, then assert the card's computed border color.

## Common mistakes

- A `:has()` that is far too broad, like `:has(*)`, which is slow.
- Being surprised that `:is()` takes the specificity of the strongest item in its list.
- Nesting plus `:has()` until nobody can read the selector.
- Using `:has()` on a 10,000-row table where adding a class from JavaScript would be cheaper.
- Forgetting fallbacks for old browsers you still support.
- Using `:where()` everywhere, then losing an override you actually needed against a third-party widget.

## Where these selectors stop

- `:has()` doesn't replace accessibility state. `aria-invalid` still matters for screen readers.
- Don't treat selectors like a database query over the whole page on every frame.
- If two elements aren't related in the DOM (for example, one is rendered in a portal), CSS can't see the link between them.
- The actual form validation still needs JavaScript or HTML validation. CSS only styles the result.
- `:has()` doesn't cross into Shadow DOM the way you might hope.
