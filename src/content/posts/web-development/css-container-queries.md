---
title: "CSS Container Queries: Designing Components, Not Pages"
slug: "css-container-queries"
description: "Media queries respond to the viewport. Container queries respond to the component's own box, which is what most responsive design actually needed."
publishedAt: "2026-02-13"
updatedAt: "2026-09-16"
category: "Web Development"
tags:
  - Web Development
  - CSS
  - Responsive Design
  - Frontend Engineering
---

A media query asks one question: how wide is the browser window? For page layout, that is the right question. Should the sidebar collapse? Should the menu turn into a hamburger icon?

For a reusable component, it is often the wrong question. A card doesn't care how wide the window is. It cares how much room its parent gave it. Picture the same card in a three-column grid and in a wide sidebar. The window is the same width, but the card needs a different layout in each place. Container queries let the card ask the question it actually cares about: "how much space do I have?"

## Mark the container first

A container query only works inside an element that you have marked as a container. People forget this step, and their first container query silently does nothing.

```css
.card-grid {
  container-type: inline-size;
  container-name: card-grid;
}
```

`container-type: inline-size` tells the browser to track this element's width (its "inline" size, in normal left-to-right text) so that elements inside it can ask about it. Without this line, `@container` rules have nothing to look at.

## Ask about the container, not the window

```css
.card {
  display: flex;
  flex-direction: column;
}

@container card-grid (min-width: 480px) {
  .card {
    flex-direction: row;
    gap: 1rem;
  }
}

@container card-grid (min-width: 800px) {
  .card {
    padding: 1.5rem;
  }
  .card-title {
    font-size: 1.25rem;
  }
}
```

Now the card lays itself out based on the space it really has:

- In a narrow sidebar, it stacks top to bottom.
- Once its container is wider than 480px, it switches to side by side.
- It doesn't matter whether the extra space came from a bigger window or from the grid giving it more columns.

You can drop this card into any layout and it adjusts on its own, with no changes to its CSS.

## Container query units

There are also units that size things relative to the container instead of the window: `cqw`, `cqh`, `cqi` and `cqb`. They are handy for text that should grow and shrink with the component:

```css
.card-title {
  font-size: clamp(1rem, 4cqi + 0.5rem, 1.5rem);
}
```

`cqi` means "one percent of the container's width". So this heading scales smoothly as the card gets wider or narrower, whatever the rest of the page is doing.

## You still need media queries

The two work at different levels, and most real layouts use both:

- **Media queries** decide the page structure: how many columns, and whether there is a sidebar at all.
- **Container queries** decide how each component fills the space that structure gives it.

Using them the other way round causes the exact problem container queries were made to fix. A component that depends on the window width breaks as soon as you reuse it somewhere else.

## Style queries

`@container` can also react to the value of a custom property on the container, not just its size:

```css
@container style(--theme: dark) {
  .card {
    background: #1a1a1a;
    color: #f5f5f5;
  }
}
```

This lets a component change its theme based on a setting on some parent, with no JavaScript and no theme classes. But browser support for style queries is well behind size queries. Check current support, and only use them as an extra on top of something that already works.

## Why this changes how you build components

You can now build components that truly don't care about the window. You test each one at a few container widths, instead of testing it against every page breakpoint it might end up inside. Media queries alone could never give a component library that.

## Common mistakes

- **Putting the container on a parent that is always as wide as the window.** Then your container query is just a media query in disguise.
- **Forgetting `container-type`.** The query has nothing to attach to, so none of the rules apply.
- **Nested containers.** The query uses the nearest matching container, which may not be the one you expected. Name your containers.

The fix is the same each time: put `container-type` on the box that actually changes size.

## When you don't need them

If the layout only depends on the window size, a media query is simpler. A single-column form doesn't need container queries either. Use them for reusable components that can appear in both narrow and wide spots, like a sidebar and a main column.
