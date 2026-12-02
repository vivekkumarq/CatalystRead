---
title: "Reconciliation, Keys, and Why Your List Animates the Wrong Row"
slug: "react-reconciliation-keys-and-identity"
description: "How React matches lists between renders, what keys actually identify, and the local-state bugs that index keys create."
publishedAt: "2026-09-06"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - Reconciliation
  - Performance
  - Frontend Engineering
---

React doesn't compare your UI like two screenshots. It walks through two trees of elements, old and new, and decides what to create (mount), reuse or remove (unmount). This process is called **reconciliation**.

For lists, **keys** are how React matches an old child with a new one. They're the child's identity. Get identity wrong and strange things happen:

- text you typed jumps to a different row,
- a CSS transition plays on the wrong card,
- `useState` inside a row follows the row's *position* instead of its record.

## Matching isn't "whatever looks similar"

Say you render `items.map((item, i) => <Row key={i} item={item} />)`, and then sort the list or add an item at the top.

React sees key `0` again and reuses that component instance, but now it holds a *different* `item`. The instance's internal state (open or closed, cursor position) stays with the instance. So the new record inherits someone else's half-finished edit.

```jsx
// identity = business id
{todos.map((t) => (
  <TodoRow key={t.id} todo={t} />
))}
```

Rules for good keys:

- **Stable** for as long as that row exists. `key={Math.random()}` creates a new key every render, so every row is destroyed and recreated: animations reset, focus is lost and effects run again.
- **Unique.** `key={item.name}` breaks as soon as two rows share a name.

## Keys are about correctness first, not speed

People add keys to "help the diff". Without keys, React already compares by position (and warns you).

Keys are mainly a **correctness** feature. As a bonus, they also let React *move* an element instead of destroying and recreating it. If a list is static and never reorders, index keys happen to be stable, right up until the day they aren't.

Fragments need keys too, when you return a list of fragments from a `map`.

## When the component is the wrong place for state

If a row's state matters, lift it up to the parent, or into a store keyed by ID. Then re-creating the row's view doesn't lose data.

If you *want* to reset state when an ID changes, putting `key={id}` on the form is the supported way to do it. Changing the key deliberately throws away the old subtree and builds a fresh one.

React 19 didn't change any of this, and the compiler's memoization doesn't invent identity. If two siblings swap keys, you've told React they swapped.

In code review, ask: "If this array gets shuffled, does each component keep the state that belongs to *its* record?" If not, the key is just decoration.

## An example

A to-do list gives each row its own text field, with the draft held in `useState` inside `TodoRow`. The keys are array indexes.

The user filters to "active", which adds a new item at the top. The first row's input still shows the old draft, because React reused the component at index 0.

The fix is `key={todo.id}`. Then add a test: type into item A, reorder the array, and check the same text stays with A's ID.

If you need to reset a form when switching between records, put `key={record.id}` on the form component. That's an intentional remount, not a list bug:

```jsx
<CustomerForm key={customer.id} customer={customer} />
```

## Common mistakes

- **Keys that look stable but collide**, like using `email` when two guests both have a blank email.
- **Using an object as a key** with `key={item}`. It turns into the string `"[object Object]"`, so every key is the same.
- **Animation libraries** that track identity separately will fight React if their `layoutId` doesn't match the key.
- **Different keys on server and client**, like random UUIDs generated twice. Hydration fails to match and components get re-created.
- **Virtualized lists keyed by window position.** Key by the record ID instead, or the shuffle bug comes back as you scroll.
- **Two siblings with the same key.**

The root mistake is using a loop index as identity. Use stable IDs from your data, and never `Math.random()` during render.

## What keys won't do

- Keys won't make a slow list fast. Virtualization will.
- They won't keep state after a component unmounts. Lift the state up, or use a store.
- Don't use `key={Date.now()}` to "force a refresh" on every render. It wrecks accessibility and performance.
- Don't make forced remounts your default pattern. A `key={id}` on one wizard step is fine. On every row, it isn't.
- For a static footer with three links, index keys are fine.
- If you need to reset state, put the `key` on the specific subtree, not the whole page.

## Checklist

- List keys are stable IDs from your data, not indexes, unless the list can never reorder.
- No `Math.random()` keys, and no objects as keys.
- State that must survive a remount lives in a parent or a store keyed by ID.
- Any row with internal state has a shuffle test.
