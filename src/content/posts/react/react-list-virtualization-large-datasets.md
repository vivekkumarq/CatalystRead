---
title: "List Virtualization for Large Data Sets in React"
slug: "react-list-virtualization-large-datasets"
description: "How windowing libraries keep React lists fast at thousands of rows by rendering only what's visible, and where the technique breaks down."
publishedAt: "2026-05-19"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - Performance
  - Virtualization
  - UI Components
---

Rendering a few hundred DOM elements is cheap. Rendering ten thousand rows for a table that only shows twenty at a time is not. The browser still has to lay out, paint and keep track of every one of those elements, even though only a handful are ever visible.

**List virtualization** (also called **windowing**) fixes this. It only renders the rows that are on screen, or nearly on screen, and swaps their content as the user scrolls. Think of it as a small window sliding over a long list. The number of DOM elements stays roughly the same, however big the data gets.

## A list with fixed row heights

`react-window` is the usual choice for rows of a fixed height. It's small and adds little overhead. It renders a scrolling container, tracks how far you've scrolled, and only mounts the rows in the visible range, plus a small buffer ("overscan").

```jsx
import { FixedSizeList } from 'react-window';

function ContactList({ contacts }) {
  const Row = ({ index, style }) => (
    <div style={style} className="contact-row">
      {contacts[index].name}
    </div>
  );

  return (
    <FixedSizeList
      height={600}
      itemCount={contacts.length}
      itemSize={48}
      width="100%"
    >
      {Row}
    </FixedSizeList>
  );
}
```

The `style` prop passed to `Row` isn't optional decoration. It holds the absolute positioning that puts each row at the right scroll position. Drop it, and the rows stack up at the top instead of appearing where the scrollbar says they should be.

## Rows of different heights are the hard part

With fixed heights, finding a row's position is simple maths: `index * itemSize`. With variable heights, like a chat log with long messages or a feed with optional images, you need either a measuring pass, or an estimate that gets corrected as rows actually render:

```jsx
import { VariableSizeList } from 'react-window';

const getItemSize = (index) => messages[index].hasImage ? 220 : 64;

<VariableSizeList
  height={600}
  itemCount={messages.length}
  itemSize={getItemSize}
  width="100%"
>
  {Row}
</VariableSizeList>
```

If you really can't predict row heights before rendering, for example rich text that wraps unpredictably, `@tanstack/react-virtual` handles it better. It measures each row after it mounts, and adjusts the scroll position to match.

## Where virtualization makes things worse

Virtualized lists break some things the browser normally gives you for free:

- **Find in page (Ctrl+F)** can't find text in rows that aren't mounted, because that text isn't in the DOM.
- **Screen readers** that rely on document order get confused by rows appearing and disappearing.
- **Sticky headers** (`position: sticky`) inside a virtualized container often need special handling, because the library, not normal scrolling, controls what's rendered where.

For a list of a few hundred items, none of this is worth it. A few hundred plain `<div>`s aren't your bottleneck, and you'd add real complexity and lose find-in-page to solve a problem you don't have.

Measure frame times with the React Profiler first. Virtualization is a fix for a specific, proven problem, not a default way to render lists.

## Combining it with infinite scroll

Virtualization works well with loading data page by page. Render a virtualized window over the data you've loaded so far, and fetch the next page when the visible range gets close to the end. Don't fetch the whole data set up front just to virtualize it.

## An example setup

- 10,000 rows, each 36 px high, using `@tanstack/react-virtual` or `react-window`.
- The parent container has a fixed height.
- `getItemKey` returns each row's ID.
- Variable heights are measured with a ref.
- For keyboard users, keep a real focused row in the DOM, or have a plan for roving `tabindex`.
- An overscan of 5 rows reduces blank flashes when scrolling fast.
- A test with 100 rows checks that only a window of them exists in the DOM.

## Common mistakes

- Virtualizing a list of 20 (or even 50) rows.
- Variable heights without measuring, so scrolling jumps around and rows overlap.
- A parent with automatic height, so the "window" is infinitely tall and everything renders anyway.
- Using array indexes as keys.
- Virtualized tables that screen readers can't read, or offscreen rows keyboard users can't reach.
- Sticky headers that drift out of sync.
- CSS animations on every row of a windowed list.
- Measuring inside a render loop, forcing the browser to recalculate layout over and over.
- A windowed list whose rows still mount heavy child components.

## When virtualization is the wrong tool

- Pagination, or a smaller query, is better than virtualizing a million rows in the browser. Filter on the server first.
- It's wrong for print layouts.
- It's wrong for lists that must be in the HTML for SEO. Server-render the first page instead.
- If rows contain very different interactive widgets, a windowing library may fight you.
- Don't virtualize a wrapping grid of cards without a library that's proven for 2D grids.
- It makes testing more complicated.

Use virtualization when the profiler proves that the number of DOM elements is the cost.
