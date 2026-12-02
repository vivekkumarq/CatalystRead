---
title: "XSS Prevention in Modern Frameworks"
slug: "xss-prevention-modern-frameworks"
description: "React, Vue, and Angular auto-escape by default, but every one of them has an escape hatch that reintroduces XSS, here's where those hatches hide."
publishedAt: "2024-09-09"
updatedAt: "2026-09-16"
category: "Security"
tags:
  - Security
  - XSS
  - Web Security
  - Frontend
---

**Cross-site scripting** (XSS) means getting someone else's browser to run your JavaScript on a site they trust. Many teams have quietly stopped worrying about it because their framework escapes template output by default.

That confidence is mostly earned. React, Vue and Angular all treat values you put into a template as plain text, not HTML, unless you explicitly tell them otherwise. The remaining risk isn't the framework failing; it's the handful of APIs that exist specifically to switch that protection off, used without anyone stopping to ask why.

## Where the escape hatches are

Every major framework has an API for rendering raw HTML, and each is named to sound alarming. That helps less than you'd think once it's three components deep in a shared library:

- React: `dangerouslySetInnerHTML`
- Vue: `v-html`
- Angular: `[innerHTML]` together with `bypassSecurityTrustHtml`

They all do the same thing: take a string and put it into the page without escaping.

```jsx
// This renders whatever is in `comment.body` as live HTML,
// including <script> tags and event handler attributes.
<div dangerouslySetInnerHTML={{ __html: comment.body }} />
```

Using these for HTML your own developers wrote isn't the problem. The trouble starts when someone reaches for them because a CMS or Markdown renderer returns HTML and this is the quickest way to show it. As soon as that HTML includes anything that came from a user (a blog comment, a profile bio, a support ticket) you have **stored XSS**.

Clean the string with a dedicated library like **DOMPurify** right before it reaches the raw-HTML API. Don't do it somewhere earlier, where a later refactor can quietly drop the step.

## What auto-escaping doesn't cover

Text inside a template is protected. **URLs and attributes** are a different story. An `href` or `src` bound directly to user input can contain a `javascript:` URL, and depending on the framework and browser, that can run when clicked, without ever touching `innerHTML`.

```jsx
// A user-controlled href can be javascript:alert(document.cookie)
<a href={user.website}>{user.website}</a>
```

Check that URLs from users start with `http://` or `https://` before rendering them as links, or run them through a URL parser that rejects every other scheme.

**Server-side rendering** has its own gap. The state you embed in the first HTML response, so the page can hydrate, is a string inside a `<script>` tag. If it's built by gluing strings together instead of with a proper JSON-safe serialiser, a user value containing `</script>` can break out and inject its own script.

## Content Security Policy as the safety net

Escaping and sanitising are the main defence, but they depend on every developer getting it right, every time, forever. A **Content Security Policy** (CSP) header is worth adding because it fails safe when someone doesn't. Even if an unsanitised string reaches the page, a policy that blocks inline scripts and only allows scripts from your own domains stops most attacks cold.

```
Content-Security-Policy: script-src 'self'; object-src 'none'; base-uri 'self';
```

Start in **report-only** mode. A real app will have violations you didn't expect, such as inline event handlers, third-party widgets and analytics snippets, and you want to see those before you start blocking. Once the reports go quiet, switch to enforcing.

CSP won't catch everything and doesn't replace sanitising input. But it's the layer that survives the next time someone new reaches for the raw-HTML escape hatch without knowing why it's dangerous.

## A real way this goes wrong

A team uses React, so XSS is "impossible", until someone renders CMS HTML with `dangerouslySetInnerHTML`. Another copies an Angular `bypassSecurityTrustHtml` snippet from Stack Overflow. A third uses a Markdown renderer that allows raw HTML through.

In each case, the framework's guarantee was there and someone opted out of it. Sanitise with a maintained, tested policy, or don't render HTML at all.

## When a sanitiser is the wrong tool

If plain text would do, use plain text and skip the sanitiser. Using a framework is no excuse to skip CSP. And don't build HTML by concatenating strings in 2026. Stay with the framework's default escaping, and sanitise only with a policy you actually test.
