---
title: "CSS Scroll-Driven Animations: Progress Without IntersectionObserver Glue"
slug: "css-scroll-driven-animations"
description: "animation-timeline: scroll() and view(), ranges, and how to animate on scroll without a rAF loop that fights the compositor."
publishedAt: "2026-09-17"
category: "Web Development"
tags:
  - Web Development
  - CSS
  - Animation
  - Performance
sources:
  - title: "Scroll-driven Animations"
    publisher: "CSSWG"
    url: "https://www.w3.org/TR/scroll-animations-1/"
  - title: "Scroll-driven animations"
    publisher: "MDN / web.dev"
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_scroll-driven_animations"
---

View Transitions (covered in another article on this site) animate moving between pages. **Scroll-driven animations** are different: they link an animation's progress to how far the user has scrolled, or to how much of an element is visible (using `view()`).

Think of a reading progress bar. Normally the animation runs on a clock. Here, the scroll position is the clock: scroll halfway and the animation is halfway done.

This covers parallax effects, reading progress bars and "reveal as you scroll" effects. Because it is plain CSS, it can run on the compositor (the browser's separate drawing thread). You no longer need an `IntersectionObserver` or scroll listener writing a value on every frame, as long as the spec covers what you need.

## Timelines

```css
.progress {
  animation: grow linear;
  animation-timeline: scroll(root block);
}
@keyframes grow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
```

- `scroll()` follows a scrolling container. Here it is the whole page.
- `view()` follows one element as it enters and leaves the visible area.
- `animation-range` sets when the animation starts and stops, for example from `entry 0%` to `cover 100%`. Use it so the animation only runs while a card is on screen, not across the whole page.

Use `linear` timing in most cases. Easing against scroll can feel out of sync with the user's finger.

## Speed and accessibility

- Animate `transform` and `opacity`. Animating `top` or `box-shadow` while scrolling is still expensive.
- When the user has turned on `prefers-reduced-motion: reduce`, switch off decorative effects like parallax. A progress bar that gives useful information can stay.
- A scroll timeline on an `overflow: hidden` container won't run, because that container never scrolls.
- With nested scrolling areas, the browser may pick the wrong one. Give the right one a name with `scroll-timeline-name`.

## Browsers without support

Show a static layout. For something users truly need (not parallax), a small observer-based polyfill is fine. Never run a `requestAnimationFrame` loop and a CSS timeline on the same element, because they will fight each other.

## Getting started

Read the range diagrams in the CSSWG spec. Then find one progress bar driven by a `--scroll` CSS variable that JavaScript updates, and replace it. For a page reading-progress bar, `scroll(root)` is the whole implementation.

Know the limit: scroll-driven CSS only animates CSS properties. If you need to draw on a canvas as the user scrolls, you still need JavaScript. Staying inside that limit is what keeps it fast.
