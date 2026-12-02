---
title: "CORS, Without the Folklore: What the Browser Actually Checks"
slug: "cors-myths-and-actual-browser-rules"
description: "Simple vs preflighted requests, why Access-Control-Allow-Origin cannot be * with credentials, and what CORS never was (a server-side access control system)."
publishedAt: "2026-09-08"
updatedAt: "2026-09-16"
category: "Security"
tags:
  - Security
  - CORS
  - HTTP
  - Web Development
sources:
  - title: "Cross-Origin Resource Sharing (CORS)"
    publisher: "Fetch Standard / MDN"
    url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS"
---

**CORS** (cross-origin resource sharing) is a **browser** rule. It decides whether JavaScript running on one website (origin A) may read a response from another (origin B). It is not a firewall.

A mobile app, `curl`, or a malicious server can still call your URL. If you "secured" a JSON API with `Access-Control-Allow-Origin` and no login, all you've controlled is whether a page in a stranger's browser can read the response, not who can call your API.

```flow
{
 "title": "What the browser actually checks for CORS",
 "nodes": {
  "page": "🌐 app.shop.in@0,50",
  "br": "🛡️ Browser@40,50",
  "api": "🖥️ api.pay.in@92,50"
 },
 "steps": [
  {
   "t": "Cross-origin request",
   "s": "JavaScript on app.shop.in calls api.pay.in. Different origin, so the browser applies CORS.",
   "go": [
    [
     "page>br: fetch(api.pay.in)"
    ]
   ]
  },
  {
   "t": "Preflight",
   "s": "For a JSON POST with an auth header, the browser first sends an OPTIONS request asking if this is allowed.",
   "go": [
    [
     "br>api: OPTIONS, Origin: app.shop.in"
    ]
   ]
  },
  {
   "t": "Server says yes",
   "s": "The API replies with `Access-Control-Allow-Origin: https://app.shop.in` and the allowed methods and headers.",
   "go": [
    [
     "api>br: allow app.shop.in"
    ],
    [
     "br>api: POST"
    ],
    [
     "api>br: 200"
    ],
    [
     "br>page: data"
    ]
   ]
  },
  {
   "t": "Server says nothing",
   "tag": "problem",
   "s": "Without those headers the browser hides the response from the page. The request may still have reached the server.",
   "go": [
    [
     "br>page!: CORS error"
    ]
   ]
  },
  {
   "t": "What CORS isn't",
   "tag": "result",
   "s": "CORS is the browser protecting users. It doesn't stop curl or another server, so it's not access control for your API.",
   "k": "CORS decides which web pages may read a response, not who may call your API."
  }
 ]
}
```

## Simple requests versus preflight

A plain `GET` with ordinary headers goes straight to the server. If the response lacks the right `Access-Control-Allow-Origin` header, the page's JavaScript can't read the body, but the request still happened.

Anything less simple, like a `PUT`, a `POST` with `Content-Type: application/json`, or a custom header, triggers a **preflight** first. The browser sends an `OPTIONS` request to ask permission. If that fails, the real request is never sent.

That's why "it works in Postman but fails in the web app" is the most common CORS ticket: Postman doesn't apply CORS at all.

```http
Access-Control-Allow-Origin: https://app.example.com
Access-Control-Allow-Credentials: true
Vary: Origin
```

You **can't** combine `Allow-Origin: *` with credentials such as cookies. The spec forbids it, so a random website can't quietly use your user's cookies against you **and** read the result. Echoing back whatever `Origin` header arrives, with no allow-list, is the same bug with extra steps.

## What to set on the server

- Allow-list the exact origins of your front-end apps.
- Expose only the response headers the client actually needs to read. `Authorization` is something the client sends; `ETag` is something it might need to read back.
- Keep the preflight `Max-Age` sensible. Long enough that you aren't flooded with `OPTIONS` requests, but not so long that a policy change takes a day to reach browsers that cached the old answer.

**CSRF** (cross-site request forgery) is a different problem. CORS doesn't replace anti-CSRF tokens for cookie-based form posts from other sites. Apps that use cookies usually need both a tight CORS allow-list **and** CSRF defences, depending on their cookies' `SameSite` setting.

When a ticket says "add CORS", ask whether they mean "our web app can't read the JSON" or "we need to block the internet from calling us". Only the first is a CORS problem. The second is about authentication, network rules, or both.

## A preflight, step by step

The web app at `https://app.example.com` sends a JSON `POST` with `Authorization: Bearer …`.

1. The browser first sends `OPTIONS` with `Access-Control-Request-Method: POST` and `Access-Control-Request-Headers: authorization,content-type`.
2. The API must answer with those in `Allow-Methods` and `Allow-Headers`, plus an exact `Allow-Origin`.
3. Only then does the browser send the real `POST`.

A bearer token in a header usually doesn't need credentials mode, which is a separate setting.

If the app uses `fetch(url, { credentials: "include" })` for cookie sessions, you need `Allow-Credentials: true`, and `Allow-Origin` must echo one specific allowed origin.

Forget `Vary: Origin` behind a CDN, and one client's origin gets cached and served to everyone, so your second front-end app fails at random.

Another classic: the load balancer has no route for `OPTIONS`. Nginx returns 405, the browser never sends the `POST`, and the API logs look empty. Fix the gateway, not your front-end HTTP client.

## Common mistakes

- **Echoing back any `Origin`.** Reflecting whatever the request sent, with credentials allowed, means any website can read this user's responses. Allow-list exact origins. Subdomain patterns like `*.example.com` are still a policy decision, and never allow-list `null`, which comes from sandboxed iframes and some redirects.
- **Thinking CORS hides the API.** Scrapers and mobile apps ignore it completely. Protect APIs with tokens or mutual TLS, not by leaving out a header.
- **`Access-Control-Allow-Headers: *` out of habit.** Some browsers treat `*` differently when credentials are involved. List the headers you actually send. Custom `X-` headers are why you have a preflight in the first place.
- **A long cached preflight versus a policy change.** With `Max-Age: 86400`, a header you just removed stays allowed in that browser for a day. Shorten `Max-Age` before a breaking change, then lengthen it again.

## When CORS is the wrong ticket

Blocking a partner's server-to-server calls is a job for a firewall or access management. Stopping your own forms from being submitted from other sites is CSRF plus `SameSite`. Fonts and images loaded from CSS often use a different CORS mode (`crossorigin` on the tag). Don't copy your JSON API's allow-list onto a static file bucket unless you meant to.

## Checklist

- Allow-list exact front-end origins, and never use `*` with cookies.
- `OPTIONS` reaches your app, or is answered correctly at the edge, and responses that vary by origin carry `Vary: Origin`.
- Credentials mode matches how you actually authenticate (cookies or bearer tokens).
- For cookie-based apps, CSRF is handled separately from CORS.

## A real way this goes wrong

Someone tries `Access-Control-Allow-Origin: *` with credentials. It doesn't work, so they "fix" it by echoing the request's `Origin` with credentials allowed. Now any website can call the API as the logged-in user and read the results. Meanwhile another team expects CORS to block a server-side `fetch`, which it never does.

The mistake both times is treating CORS as access control. It's a browser rule. Authenticate and authorise on the server, and only echo origins from an allow-list. Tune CORS when you have a legitimate front end on another origin, not to hide an admin endpoint.
