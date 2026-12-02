---
title: "React Server Components, Explained Without the Hype"
slug: "react-server-components-explained"
description: "RSCs are not server-side rendering with a new name. They change where component code runs at all, and that changes what you can safely do in a component."
publishedAt: "2026-01-08"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - React Server Components
  - Performance
  - Frontend Engineering
trending: true
---

**Server-side rendering (SSR)** has always meant the same thing:

1. Run your component tree once on the server to produce HTML.
2. Send that HTML to the browser.
3. **Hydrate** it: run the same components in the browser to make the page interactive.

With SSR, your component code still ships to the browser and runs there.

**React Server Components (RSC)** are something different. A Server Component's code **never** goes to the browser. It runs only on the server, on every request. The browser receives a serialized description of what to show. That isn't JavaScript, and it isn't exactly HTML either. It's a special payload that React in the browser turns into UI.

## Two kinds of component, one tree

In an app that uses RSC, every component is one of two kinds:

- a **Server Component**, which is the default, or
- a **Client Component**, which you opt into with `'use client'`.

They can be nested, but cleanly only in one direction. A Server Component can render a Client Component. A Client Component can't import and render a Server Component directly. It can only receive one, already rendered, as `children` or another prop.

```jsx
// ProductPage.jsx — Server Component (no directive needed, this is the default)
import { db } from './db';
import AddToCartButton from './AddToCartButton';

export default async function ProductPage({ id }) {
  const product = await db.products.findById(id); // runs on the server, period
  return (
    <article>
      <h1>{product.name}</h1>
      <p>{product.description}</p>
      <AddToCartButton productId={product.id} price={product.price} />
    </article>
  );
}
```

```jsx
// AddToCartButton.jsx — Client Component
'use client';
import { useState } from 'react';

export default function AddToCartButton({ productId, price }) {
  const [pending, setPending] = useState(false);
  return (
    <button disabled={pending} onClick={() => setPending(true)}>
      Add to cart — ${price}
    </button>
  );
}
```

`ProductPage` can `await` a database call right in its body. No `useEffect`, no loading state in the browser, no API route in between. The database driver, and any secrets it needs, never end up in the browser bundle, because the component's code never crosses the network.

## What you get from this

**No bundle cost for server-only code.** If a Server Component uses a markdown parser, a syntax highlighter or a heavy formatting library, the browser downloads none of it. That code runs once on the server, and only its output is sent.

**Direct backend access without an API layer.** For many apps, you no longer need to hand-write a REST or GraphQL endpoint just to move data from the database to a component that immediately displays it.

**Automatic code splitting.** Every `'use client'` boundary is a natural place to split the code. The browser bundle only contains the interactive leaves of the tree, not the data-fetching and layout code around them.

## The rules that catch people out

**Server Components can't use `useState`, `useEffect`, `useContext` or any browser API.** They don't run in a browser, so there's no state to keep between renders, and no DOM to run effects on.

**`'use client'` doesn't mean "this only runs in the browser".** It means "this component, *and everything it imports*, goes into the browser bundle". That's why you usually put it as low in the tree as you can, not at the top of every interactive page.

**Props passed from Server to Client Components must be serializable**, meaning they can be turned into data. Functions, class instances and Dates need special handling. You can't hand a Client Component a live database connection, or a callback function from the server.

## Where this fits today

RSC is a framework-level feature. Most teams meet it through the Next.js App Router, although the RSC convention is part of React's own architecture, not something specific to Next.js.

Adopting RSC is a decision about routing and data fetching as much as about writing components. That's why existing apps usually migrate one route at a time, not in one big rewrite.

The most important mental shift: stop asking "should this be a hook?", and start asking "does this code need to run in the browser at all?"

## A real way this goes wrong

- A Server Component fetches inside a loop of child components with no caching. One page hits the database 200 times.
- A secret environment variable is passed into a Client Component by accident, and ends up in the browser.
- A client "island" grows so large that the benefits of server rendering disappear.

The root mistake is making RSC the default without a clear data layer and a clear secret boundary. Cache your fetches, move them up the tree, and keep client components small and deliberate.

## When RSC is the wrong tool

- A highly interactive canvas app.
- An app that's already a single-page app behind a login, with no SEO needs and little server data. Migrating it brings little benefit.
- Don't fetch data in every leaf component.

Use RSC for data-heavy public pages with thin client parts. And where a mistake could expose someone else's data, add checks in CI instead of trusting defaults.
