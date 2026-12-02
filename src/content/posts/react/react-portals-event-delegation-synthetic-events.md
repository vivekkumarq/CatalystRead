---
title: "Portals, Event Delegation, and the Synthetic Event System in React"
slug: "react-portals-event-delegation-synthetic-events"
description: "How React portals render outside the DOM tree while events still bubble through React's component hierarchy, and what that means for event handling."
publishedAt: "2026-06-02"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - Portals
  - Events
  - Frontend Engineering
---

Portals are one of the few places where React's component tree and the real DOM tree really differ, and that difference catches people out, especially with events.

A **portal** renders its children into a different DOM node, usually one attached directly under `<body>`. But React events from those children still bubble up through the *React* component tree, not through the DOM tree they physically sit in. To see why, you need to know how React handles events in the first place.

## Why portals exist

Some CSS makes it impossible to visually escape a container from inside it. If an ancestor has `overflow: hidden`, or creates a low `z-index` stacking context, a tooltip inside it gets clipped, whatever `z-index` you give the tooltip.

Portals avoid this by rendering somewhere else in the DOM entirely, usually a dedicated node appended to `<body>`:

```jsx
import { createPortal } from 'react-dom';

function Tooltip({ children, targetRect }) {
  return createPortal(
    <div className="tooltip" style={{ top: targetRect.bottom, left: targetRect.left }}>
      {children}
    </div>,
    document.getElementById('tooltip-root'),
  );
}
```

You can render `Tooltip` anywhere, even deep inside a clipped card, and its output still escapes to `#tooltip-root` in the real DOM.

## Events still follow the React tree

React doesn't add a listener to every DOM element. Since React 17, it adds **one** listener per event type to the root container your app was rendered into. When an event fires, React works out which handlers to call by walking its *own* component tree, not the raw DOM. This is called **event delegation**.

That's why a click inside a portal still bubbles up to an `onClick` on a React ancestor, even though the portal's DOM node lives somewhere else:

```jsx
function Modal() {
  return createPortal(
    <div className="modal-backdrop">
      <div className="modal-content">Content</div>
    </div>,
    document.body,
  );
}

function App() {
  // this still fires for clicks inside the portal's content,
  // because React bubbling follows component nesting, not DOM nesting
  return (
    <div onClick={() => console.log('App click handler')}>
      <Modal />
    </div>
  );
}
```

Usually that's exactly what you want. A dropdown rendered in a portal still respects a "close when clicking outside" handler written in React.

But it also means `event.stopPropagation()` inside the portal stops the event reaching *React* ancestors. If you looked at the raw DOM event in DevTools, though, it would still appear to have bubbled up to `<body>`, because that's its real parent in the DOM.

## The synthetic event wrapper

React wraps native browser events in a **`SyntheticEvent`** object, which gives you one consistent API across browsers.

Older React versions reused ("pooled") these objects for performance, so you couldn't use them asynchronously. Pooling was removed in React 17, so it's now safe to use the event object later, for example after an `await`.

When you need something React doesn't normalize, like exact pointer coordinates from a niche API, use `event.nativeEvent` to reach the underlying browser event.

## In practice: detecting clicks outside

A simple "click outside" handler made with `document.addEventListener('click', ...)` is a *native* listener. It bypasses React's delegation system completely.

So it must check against the real rendered DOM node, with `ref.current.contains(event.target)`, rather than relying on React's bubbling rules.

Mixing native listeners and React's synthetic events works fine. You just have to be clear about which bubbling model you're thinking in at each point.

## An example

- A modal renders through `createPortal(..., document.body)`, so `overflow: hidden` on a parent doesn't clip it.
- "Click outside to close" uses a native listener that checks `event.target` against the portal's DOM node.
- Since React 17, events are delegated to the root container, not `document`. A portal still belongs to React's tree, so it still receives context.
- `stopPropagation` on an inner button won't stop a native listener you added to `document` yourself. Know which system you're in.
- A tooltip in a portal still needs `aria-describedby` on the trigger, pointing at it.

## Common mistakes

- Assuming a parent `onClick` won't fire for portal children. In React, it does, because bubbling follows the React tree.
- `z-index` battles between several portals.
- Forgetting to trap focus inside a modal.
- Server rendering, where `document.body` doesn't exist yet.
- Portaling a controlled input, and losing focus when the parent re-renders.
- A native listener on `document` and React's root listener both handling the same click.

## When not to use a portal

- Don't portal a table row just to change its stacking order. Fix the CSS.
- Portals aren't for "render this later". Use state for that.
- If you need a true top layer, native `popover` or `<dialog>` may be enough.
- Avoid portals for content that must stay in the article flow for SEO and server rendering.
- If event delegation confuses you, follow the bubbling model in the React docs. Don't copy React's source code.
