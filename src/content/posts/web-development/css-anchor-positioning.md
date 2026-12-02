---
title: "CSS Anchor Positioning: Tethering UI Without a JS Measuring Loop"
slug: "css-anchor-positioning"
description: "anchor-name, position-anchor, and fallbacks: tooltips and popovers that stay attached through scroll, plus the overflow cases JS used to own."
publishedAt: "2026-09-16"
category: "Web Development"
tags:
  - Web Development
  - CSS
  - Layout
  - UI
sources:
  - title: "CSS Anchor Positioning"
    publisher: "CSSWG"
    url: "https://www.w3.org/TR/css-anchor-position-1/"
  - title: "CSS anchor positioning"
    publisher: "MDN"
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_anchor_positioning"
---

Tooltips, dropdown menus and help callouts used to need JavaScript: you read the button's position with `getBoundingClientRect` inside a scroll listener and moved the popup by hand. **CSS Anchor Positioning** lets CSS do this for you.

It works in two parts:

- The button (the **anchor**) gets a name with `anchor-name`.
- The floating element points at that name with `position-anchor`, and places itself next to it.

The browser then keeps the two together as the page scrolls or the layout changes. You still use JavaScript to open and close the popup, but it no longer has to do the positioning.

## Naming the anchor and picking a side

```css
.btn { anchor-name: --menu; }
.menu {
  position: absolute;
  position-anchor: --menu;
  position-area: bottom span-left;
}
```

`position-area` says which side of the anchor the popup sits on. Some older drafts used other names, such as `anchor-center`, so check the syntax your target browsers actually ship.

You can also set **fallbacks** with `position-try-fallbacks` or `@position-try`. If there isn't room below the button, the menu flips to the top. That flipping is the main thing people used Popper.js for.

Some browsers also let you set the anchor in HTML with an `anchor=""` attribute when you use the Popover API. Using it together with **Popover** (`popover=`) also gives you the top layer (the popup sits above everything else) and light dismiss (clicking outside closes it).

## What still needs JavaScript

- **Clipping**: if the anchor is inside a scrolling container (`overflow: auto`) that isn't the whole page, the popup can still get cut off. You may need `overflow: visible` or a different containing block.
- **Shadow DOM**: the spec has rules about where anchor names can be found, and they may not cross shadow boundaries the way you expect.
- **Anchors that disappear**: in a virtualized list, rows are removed when they scroll out of view. If the anchor is removed, the popup has nothing to attach to.
- **Older browsers**: support is still rolling out. Either keep a JavaScript positioning fallback, or accept that older Safari shows a simpler static layout.

## Accessibility

Positioning only decides where the popup appears. It does nothing for keyboard users. You still need to handle focus trapping, `aria-expanded` and closing with Escape, or let the Popover API handle them.

Also watch the reading order. A tooltip that appears next to its button but sits somewhere else in the DOM can confuse screen reader users. Using `popover` helps here.

## Getting started

Read the examples in the CSSWG draft and check MDN for which properties your target browsers support. Then find a `resize` or scroll listener whose only job is to move a tooltip, and delete it. If things still feel janky after that, the cause is something the CSS model doesn't cover yet. The scroll listener was the real problem all along.
