---
title: "Accessibility Beyond Alt Text: What Actually Blocks Real Users"
slug: "web-accessibility-beyond-alt-text"
description: "Alt attributes are the easy 10% of accessibility work. Focus management, semantic structure, and keyboard flow are where most sites actually fail."
publishedAt: "2026-01-30"
updatedAt: "2026-09-16"
category: "Web Development"
tags:
  - Web Development
  - Accessibility
  - HTML
  - Frontend Engineering
---

Alt text is the accessibility fix everyone has heard of. That is exactly why it is rarely the thing actually blocking screen reader or keyboard users on a modern site. The problems that hurt more, and get fixed far less often, are about where keyboard focus goes, how the page is structured, and the assumption that everyone uses a mouse.

## Focus management: where interactive UI breaks

**Focus** is the element that currently receives keyboard input. Keyboard and screen reader users follow it to know where they are.

The most common failure on sites that otherwise "pass" an automated check is this: you open a modal with JavaScript and leave focus wherever it was. The keyboard user is still tabbing through the page behind the modal. Automated tools can't spot this, because nothing in the markup is technically wrong.

```javascript
function openModal(modalEl, triggerEl) {
  const previouslyFocused = triggerEl;
  modalEl.showModal(); // native <dialog>, or manage focus manually for a div-based modal

  const firstFocusable = modalEl.querySelector('button, [href], input, [tabindex]:not([tabindex="-1"])');
  firstFocusable?.focus();

  modalEl.addEventListener('close', () => {
    previouslyFocused.focus(); // return focus on close, don't strand it
  });
}
```

The native `<dialog>` element does a lot of this for free: it keeps focus inside, closes on Escape, and sits above everything else on the page. Using it instead of a `div` with `role="dialog"` added on removes a whole set of homemade bugs.

If you do build your own overlay, the rules are the same:

1. Move focus into it when it opens.
2. Keep focus inside it while it's open.
3. Send focus back to the button that opened it when it closes.

## Page structure is how people navigate

A screen reader user doesn't read a page top to bottom the way a sighted user scans it. They jump between landmarks (header, navigation, main content) and headings, straight to the part they want. A page built only from `<div>`s, styled to look right but with no real structure, takes that away. It doesn't matter how good each `aria-label` is.

```html
<header>
  <nav aria-label="Main">…</nav>
</header>
<main>
  <h1>Order History</h1>
  <section aria-labelledby="pending-heading">
    <h2 id="pending-heading">Pending Orders</h2>
  </section>
  <section aria-labelledby="completed-heading">
    <h2 id="completed-heading">Completed Orders</h2>
  </section>
</main>
```

This costs nothing visually. Every one of these elements can be styled to look exactly like a `<div>`. But it gives assistive technology an outline of the page, just as a sighted user scans for bold section headings.

## Keyboard testing: unplug your mouse

The quickest accessibility test, with no tools at all: unplug your mouse and try a core task using only `Tab`, `Shift+Tab`, `Enter` and `Escape`. Add something to the cart, submit a form, close a notification.

Two problems show up almost immediately on most sites:

- A custom control (a `div` pretending to be a button) that you can't reach with Tab at all.
- A focus order that jumps around because CSS moved things visually away from their order in the HTML.

```html
<!-- Fails: div is not in the tab order, has no keyboard activation -->
<div class="btn" onclick="submit()">Submit</div>

<!-- Works: native button, focusable and activatable by default -->
<button class="btn" onclick="submit()">Submit</button>
```

To make a `<div onclick>` work like a button, you need `tabindex="0"`, `role="button"`, and your own `keydown` code for `Enter` and `Space`. A real `<button>` gives you all of that automatically. That is the real case for semantic HTML: less code, and fewer cases to forget.

## Contrast and motion

WCAG, the main accessibility standard, asks for a contrast ratio of at least 4.5:1 for normal text and 3:1 for large text. This helps far more people than those with color blindness. Light gray text on white also fails for anyone in bright sunlight, on a cheap screen, or just reading while tired.

Treat `prefers-reduced-motion` the same way, as something on by default:

```css
@media (prefers-reduced-motion: reduce) {
  * {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

## Automated tools find about a third of problems

Tools like axe and Lighthouse's accessibility audit reliably catch missing alt text, poor contrast and missing form labels. That's useful. But by their own documentation, they cover only around a third of WCAG's success criteria.

They can't tell whether focus order makes sense, whether a modal actually keeps focus inside, or whether an error message is read out to a screen reader. For those, you need manual keyboard testing and, ideally, a real screen reader. VoiceOver on macOS and NVDA on Windows are both free.

## A real way this goes wrong

Every image has alt text. But the custom dropdown can't be used with a keyboard, focus gets lost every time the list updates, and the dark theme fails contrast. An axe scan of the page with everything closed comes back green.

The mistake is treating alt text as the whole strategy. Check keyboard use, each control's name, role and value, focus, contrast, and test with real assistive technology in the open and interactive states too.

## What not to do

- Don't install an "accessibility overlay" widget. It doesn't fix the underlying problems.
- Don't build custom widgets when a native element already exists.
- Accessibility isn't a one-time audit. Build with native HTML elements first, and keep testing.
