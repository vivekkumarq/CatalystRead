---
title: "HTTP 103 Early Hints: Warming the Cache Before the Final Status"
slug: "http-103-early-hints"
description: "RFC 8297: 103 with Link preloads while the origin still computes 200, CDN support, and why a slow TTFB still benefits from hinted CSS."
publishedAt: "2026-09-19"
category: "Web Development"
tags:
  - Web Development
  - HTTP
  - Performance
  - CDN
sources:
  - title: "RFC 8297: An HTTP Status Code for Indicating Hints"
    author: "Kazuho Oku"
    publisher: "IETF"
    url: "https://www.rfc-editor.org/rfc/rfc8297"
  - title: "Early Hints"
    publisher: "web.dev / Chrome"
    url: "https://developer.chrome.com/docs/web-platform/early-hints"
---

When a request comes in, the server often already knows which CSS and JavaScript files the page will need, long before it has finished building the HTML. Normally the browser only finds out about those files after the full `200` response arrives and it reads the `<link rel=preload>` tags. All the time the server spent thinking is wasted for the browser.

**HTTP 103 Early Hints** (defined in RFC 8297) fixes this. While the real response is still being prepared, the server sends a quick early message with `Link` headers, such as `rel=preload` or `rel=preconnect`. The browser can start downloading those files right away, on a connection that would otherwise sit idle.

It is like a restaurant bringing your drinks and bread while the kitchen is still cooking your main course. CDNs that support it (Cloudflare, some Google stacks and others) pass the 103 through to the browser.

## What the exchange looks like

```text
client GET /product/42
103 Early Hints
Link: </app.css>; rel=preload; as=style
(time passes, DB)
200 OK
content-type: text/html
...
```

A 103 is only a hint. The browser can't assume what the final response will be. If the final page doesn't actually use `app.css`, the download was wasted. So only hint things the HTML will definitely need:

- the main stylesheet,
- one critical font,
- a preconnect to your image CDN.

Early Hints is **not** HTTP/2 server push. Push sent the files themselves, and very few sites ended up using it. A 103 only says "please ask for these", and the browser fetches them normally, with normal caching.

## Practical catches

- **Your server has to send headers early.** Many app servers hold back the whole response until it's complete. You need to flush the 103 headers explicitly. (nginx `http2_push` is a different feature.)
- **CDNs can do it for you.** Some CDNs remember which files a URL pattern needs and send the 103 themselves while waiting for a slow origin. That's how Cloudflare's version works.
- **It helps most when the server is slow.** If your origin responds quickly, there is little waiting time to fill.
- **Don't hint private URLs** that might leak information about the user.
- **Don't hint 50 images.** Keep the list short.
- **Measure LCP.** "We turned on Early Hints" is a checkbox, not a result.

## Browser support

Support varies across browsers and across the proxies in between. A client that ignores 103 still gets the normal page. That's exactly the right fallback.

## Getting started

Read RFC 8297 (it's short) and your CDN's Early Hints docs. Then take an HTML page with a slow time to first byte and compare it with and without a 103 for the main CSS.

If LCP doesn't improve, either the stylesheet wasn't the bottleneck, or the 103 never made it past the CDN edge. It only helps if every hop in between understands it. Check with `chrome://net-export` or your CDN logs instead of assuming.
