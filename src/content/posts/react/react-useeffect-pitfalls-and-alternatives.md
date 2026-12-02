---
title: "useEffect Pitfalls and What to Reach for Instead"
slug: "react-useeffect-pitfalls-and-alternatives"
description: "Most useEffect bugs come from using it as a general-purpose lifecycle hook. Here's how to tell when you actually need it, and when you don't."
publishedAt: "2026-01-22"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - Hooks
  - JavaScript
  - Frontend Engineering
---

`useEffect` is the hook people reach for by default, and the one most often misused. Part of the reason is that early React tutorials described it as "the place for code that isn't rendering". That's far too broad.

`useEffect` has one specific job: **keeping your component in sync with a system outside React**, such as the DOM, a subscription, a network connection or browser storage. Most of the pitfalls come from using it for things that aren't syncing at all.

## Pitfall 1: storing a value you can just calculate

```jsx
// Wrong: an extra render, an extra state variable, a sync bug waiting to happen
function ProductList({ products, filter }) {
  const [filtered, setFiltered] = useState([]);
  useEffect(() => {
    setFiltered(products.filter(p => p.category === filter));
  }, [products, filter]);
  return <ul>{filtered.map(p => <li key={p.id}>{p.name}</li>)}</ul>;
}
```

```jsx
// Right: no effect, no extra state, no lag between props and derived value
function ProductList({ products, filter }) {
  const filtered = products.filter(p => p.category === filter);
  return <ul>{filtered.map(p => <li key={p.id}>{p.name}</li>)}</ul>;
}
```

The first version renders with an *old* `filtered` list every time the props change, then renders again a moment later with the right data. On anything but trivial work, that's a visible flash. It also invites bugs where `filtered` drifts out of sync with `products` and `filter`, if some code path updates one but not the other.

Just calculate it during render. If the calculation really is expensive, wrap the *value* in `useMemo`, not an effect.

## Pitfall 2: resetting state when a prop changes

```jsx
// Wrong: effect fires after the old UI already rendered once
function Comments({ postId }) {
  const [comments, setComments] = useState([]);
  useEffect(() => {
    setComments([]); // reset
    fetchComments(postId).then(setComments);
  }, [postId]);
}
```

```jsx
// Right: key forces a full remount, resetting state as a side effect of identity
<Comments postId={postId} key={postId} />
```

Changing the `key` tells React this is a *different* component instance, so all its state resets automatically. No flash of the old comments, and no reset call to remember.

## Pitfall 3: no cleanup, and the race condition it causes

```jsx
// Wrong: a fast postId change can let an old response overwrite a newer one
useEffect(() => {
  fetchComments(postId).then(setComments);
}, [postId]);
```

```jsx
// Right: ignore stale responses
useEffect(() => {
  let ignore = false;
  fetchComments(postId).then(data => {
    if (!ignore) setComments(data);
  });
  return () => { ignore = true; };
}, [postId]);
```

If `postId` changes quickly, two requests are in flight at once, and they can finish in the wrong order. Without cleanup, the older response can arrive last and overwrite the newer one.

This race is easy to miss in development, where network delay is almost zero, and common in production.

## Pitfall 4: running code "because a value changed"

```jsx
// Wrong: reaching for an effect to respond to a state change
useEffect(() => {
  if (isSubmitted) {
    showToast('Order placed!');
  }
}, [isSubmitted]);
```

```jsx
// Right: call it where the state change originates
function handleSubmit() {
  setIsSubmitted(true);
  showToast('Order placed!');
}
```

If you know exactly which event caused the state change, respond to *that event* directly. Save effects for when you're reacting to a render, not an action, like syncing a value from an outside source into React state.

## When useEffect really is the right tool

Use it when the side effect happens outside React's world, where render output alone can't express it:

- subscribing to an external store,
- opening a WebSocket connection,
- changing a DOM node that React doesn't manage, like a `<canvas>` or a third-party map widget,
- keeping `document.title` in sync with component state.

```typescript
useEffect(() => {
  const socket = new WebSocket(url);
  socket.onmessage = (event) => setMessages(prev => [...prev, event.data]);
  return () => socket.close();
}, [url]);
```

Before writing any effect, ask: **"Am I syncing with something outside React, or just responding to a render?"** The first is what `useEffect` is for. The second almost always has a more direct answer with no effect at all.

## A real way this goes wrong

- An effect fetches whenever `[user]` changes, but also writes state that changes `user`, so it loops forever.
- Another effect copies props into state, and ends up fighting the parent.
- A subscription has no cleanup, so it leaks.

The root mistake is using effects as a catch-all for "lifecycle stuff". Fetch with a query library or from an event handler. Calculate values instead of syncing them. Always clean up.

## Quick rules

- Don't use `useEffect` to compute a filtered list. Compute it during render.
- Business logic that belongs to a user action goes in the event handler.
- Use effects for outside systems, not for thinking.
