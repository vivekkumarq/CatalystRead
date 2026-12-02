---
title: "The Browser Rendering Pipeline: Layout, Paint, and Composite"
slug: "browser-rendering-pipeline-layout-paint-composite"
description: "A walkthrough of how browsers turn a style change into pixels on screen, and why some CSS properties are far cheaper to animate than others."
publishedAt: "2026-07-14"
updatedAt: "2026-09-16"
category: "Web Development"
tags:
  - Web Performance
  - Browser Internals
  - CSS
  - Rendering
---

When someone asks "why is this animation janky?", the answer is usually about how much work the browser has to redo for each frame. Every time a style changes, the browser runs some or all of its rendering steps again. Some CSS properties restart the whole process. Others only touch the last, cheapest step. Knowing which is which is what separates a smooth 60 frames per second from a visible stutter.

## The four steps, in order

1. **Style**: work out which CSS rules apply to each element and what the final values are.
2. **Layout** (also called reflow): work out where every element sits and how big it is.
3. **Paint**: draw the pixels for each layer, such as text, colors, borders and shadows.
4. **Composite**: stack the painted layers into the final picture. The GPU (the graphics chip) does this step, and it also applies transforms and opacity here.

Think of it like redecorating a room. Changing `width`, `top` or `font-size` is like moving a wall: you have to re-measure the room (layout), repaint it (paint) and re-arrange the furniture (composite). Changing `transform` or `opacity` is like sliding a picture along the wall. Nothing else needs to be measured or repainted, so the browser jumps straight to composite.

## Why transform beats top/left for animation

```css
/* triggers layout on every frame — the browser recalculates
   position and re-paints and re-composites the whole time */
.slide-in-slow {
  animation: move-left 300ms ease-out;
}
@keyframes move-left {
  from { left: 300px; }
  to { left: 0; }
}

/* composite-only — same visual result, skips layout and paint entirely */
.slide-in-fast {
  animation: move-left-transform 300ms ease-out;
}
@keyframes move-left-transform {
  from { transform: translateX(300px); }
  to { transform: translateX(0); }
}
```

Both look exactly the same on screen. The cost is very different:

- `left` makes the browser redo geometry for every affected element on every frame.
- `transform` is handled by the compositor thread, which is separate from the main thread. So the animation stays smooth even if your JavaScript is busy.

## Giving an element its own layer with will-change

You can ask the browser to put an element on its own layer before the animation starts. That way it doesn't have to create the layer in the middle of the animation:

```css
.modal-content {
  will-change: transform, opacity;
}
```

Use this only where it is needed. Every layer takes GPU memory. If you put `will-change` on lots of elements, or leave it on forever instead of adding it just around the animation, things can get slower, not faster. Low-memory phones suffer the most.

## Layout thrashing: the JavaScript trap

Some properties, like `offsetHeight` and `getBoundingClientRect()`, need up-to-date layout to answer. If you change a style and then read one of these straight away, the browser has to stop and recalculate layout on the spot. Do that in a loop and it recalculates once per element. This is called layout thrashing.

```javascript
// forces layout recalculation on every iteration — classic thrashing
elements.forEach(el => {
  el.style.width = someValue + 'px';
  console.log(el.offsetHeight); // forces synchronous layout here
});
```

The fix is to do all the reads first and all the writes after. Then the browser only calculates layout once:

```javascript
const heights = elements.map(el => el.offsetHeight); // all reads first
elements.forEach((el, i) => { el.style.width = heights[i] + 'px'; }); // then all writes
```

## Finding out which step is slow

Don't guess. Open the Performance panel in Chrome DevTools and record the slow interaction. Each step has its own color in the flame chart: purple for layout, green for paint, and a separate track for the compositor. That tells you whether the cost is layout thrashing, expensive painting (big shadows, filters) or main-thread work that is stopping the frame from finishing.

## An example

Say you have a sticky header that slides as the user scrolls.

- If you move it with `transform: translateY`, it stays on the compositor and costs almost nothing.
- If you change `top` or `height` on every scroll event, the browser runs layout on every frame.
- In DevTools you would see purple layout bars on every frame. If there is also an `offsetHeight` read inside a loop, replace it with one read before the loop.

Put `will-change: transform` on the header itself, not on `body`.

## Common mistakes

- Reading layout and then writing styles inside the same loop.
- Animating `box-shadow` on a large element. Shadows are expensive to paint.
- Creating too many layers, which uses up GPU memory.
- A `filter` on a parent element, which forces a large area to repaint.
- Intersection observer callbacks that change the layout of every item in a list.
- SVG filters on elements that move while scrolling.
- Blaming React for layout thrashing that is really caused by CSS.

## When this won't help

- The rendering pipeline won't fix a 4 MB image. Shrink the image.
- Don't promote every element to its own layer.
- Canvas and WebGL draw in a different way, so these rules don't apply the same way.
- If the slow part is JavaScript, such as parsing a huge JSON file, look at that first.
- Print stylesheets and browser zoom for accessibility can change how things behave.
- Tuning the composite step for a static article page is wasted effort.
