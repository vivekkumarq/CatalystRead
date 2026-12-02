---
title: "React Server Component Payloads: The Hidden Size of the RSC Flight Stream"
slug: "react-server-component-payload-size"
description: "What the Flight protocol ships, why a fat props object becomes a fat HTML-adjacent stream, and how to keep RSC responses small."
publishedAt: "2026-08-27"
category: "React"
tags:
  - React
  - RSC
  - Performance
  - Next.js
sources:
  - title: "React Server Components"
    publisher: "React docs"
    url: "https://react.dev/reference/rsc/server-components"
  - title: "RFC: First-class Support for Server Components"
    publisher: "React RFCs"
    url: "https://github.com/reactjs/rfcs/blob/main/text/0188-server-components.md"
---

Server Components render on the server, then stream a **Flight** payload to the browser. Flight is a compact encoding of the component tree. It contains placeholders for Client Components, plus the **serialized props** those client components need.

People work hard to shrink their JavaScript bundles, and then ignore the fact that this RSC response can be megabytes of repeated JSON, if you pass a whole database row into a client component.

## Props are the payload

A Client Component boundary (`'use client'`) is a **serialization boundary**. Everything you pass from a Server Component into it must be convertible to data, and it usually gets sent to the browser.

So if you pass a `user` object with 40 unused fields, nested author objects and a 200 KB markdown string "in case the client needs it", all of it goes into the stream.

Better options:

- pass just `userId` and let the client fetch what it needs, or
- pass only the three fields the widget actually uses.

```jsx
// expensive: <Chart data={entireTimeseries} />
// cheaper:  <Chart src={`/api/series/${id}`} /> or a trimmed DTO
```

JSX children that are themselves Server Components can stay on the server. The common mistake is wrapping a huge server tree in a client provider that takes `value={big}`. Remember too that context provided from the client still needs a client component as its parent.

## Streaming isn't the same as small

Streaming gets the first bytes to the browser sooner (better time to first byte). It doesn't shrink the total.

Compression (gzip or Brotli) helps with repeated keys. It won't save you from unique blobs, like base64 images, in your props.

In the Next.js App Router, look at the RSC payload in the browser's Network panel. It has a type like `text/x-component`. Don't only look at the HTML document.

Shared layouts shouldn't resend everything on each navigation. If they do, your client boundary is too high in the tree.

Two more traps:

- **Lists.** Sending 1,000 rows to a client table "because RSC is free" is the new N+1 problem. Paginate on the server.
- **Dates.** Don't send each date as a string in three different formats.

## Secrets

Never import server-only modules into client files. A secret that leaks into the Flight stream is a security bug, not a performance bug. Treat the whole payload as something the user can read.

## Getting started

Read the serialization rules in the React Server Components RFC. Then measure one page's Flight payload in the Network tab.

If it's bigger than your JavaScript bundle, your component props *are* your bundle now. Trim your data objects the way you'd trim a REST JSON response, because that's exactly what you're shipping, just with extra brackets.
