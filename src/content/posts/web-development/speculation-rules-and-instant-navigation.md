---
title: "Speculation Rules: Prefetch and Prerender Without Wrecking Analytics"
slug: "speculation-rules-and-instant-navigation"
description: "How the Speculation Rules API differs from rel=prefetch, when prerender is safe, and how to avoid double pageviews and stampedes on search-as-you-type."
publishedAt: "2026-09-15"
updatedAt: "2026-09-16"
category: "Web Development"
tags:
  - Web Development
  - Performance
  - Navigation
  - Chrome
sources:
  - title: "Speculation Rules API"
    publisher: "MDN / Chrome for Developers"
    url: "https://developer.mozilla.org/en-US/docs/Web/API/Speculation_Rules_API"
---

The fastest page load is one that already happened in the background before the user clicked.

Speculation Rules let you tell the browser which pages the user is likely to visit next, so it can get them ready early. You write the rules as JSON inside a script tag (or send them in a header). Browsers that support it will then **prefetch** or **prerender** those pages.

This is better than scattering `<link rel="prefetch">` tags around, because:

- you can match many URLs at once with `where` rules, and
- you can set how eager the browser should be: `conservative`, `moderate` or `eager`.

## Prefetch or prerender?

- **Prefetch** downloads the page's HTML (and sometimes more) so it's ready.
- **Prerender** goes further. It loads the whole page in a hidden tab, JavaScript and all. When the user clicks, the page appears instantly.

Prerender is faster when you guess right, and costly when you guess wrong: it uses CPU, battery and server capacity for pages nobody looks at.

```html
<script type="speculationrules">
{
  "prerender": [{
    "where": { "href_matches": "/articles/*" },
    "eagerness": "moderate"
  }]
}
</script>
```

Never prerender URLs where a GET request does something: adds to a view counter, uses up an API quota, or opens a websocket. Once speculation is on, a GET is no longer "just looking". Prefetch is gentler, but it still hits your server.

## Analytics and ads

Hidden prerenders have a history of counting page views twice. Use the prerendering APIs (`document.prerendering` and the `prerenderingchange` event) to hold back analytics until the user actually opens the page. If your analytics vendor is old, test this, or your "performance win" will quietly inflate your traffic numbers.

## What not to speculate on

- Logged-in banking dashboards.
- Logout links.
- Add-to-cart links that use GET (these shouldn't be GETs anyway).
- Search-as-you-type endpoints. Combined with eager prefetch, these turn into a denial-of-service attack you aimed at yourself.

## A step-by-step plan for a content site

**Step 1: start with prefetch.** Use `eagerness: "moderate"` and an `href_matches` pattern that only covers your real article URLs. Leave out URLs with query strings (`?utm_`, pagination, print views), or you'll prefetch the same article ten different ways.

**Step 2: measure for a week.** Look at three numbers:

- extra bandwidth on your server,
- how often the prefetched HTML actually gets used,
- whether bounce rate or engagement changed.

If bandwidth went up and bounce rate didn't go down, your guesses are wrong. Tighten the pattern before you try prerendering.

**Step 3: prerender a short, named list.** Pick specific next pages: the next chapter, a "continue reading" link, the logged-out homepage. A named list is easier to reason about than a wildcard, especially when someone in the CMS adds `/articles/preview/*`. Keep prerender off for anything with a checkout, a paywall counter, or a personalized GET that writes a "last seen" cookie.

**Step 4: hold back third-party scripts until the page is actually opened.**

```javascript
if (document.prerendering) {
  document.addEventListener("prerenderingchange", startBeacons, { once: true });
} else {
  startBeacons();
}
```

If `startBeacons` also starts ads, the ad slots must wait too. Running an ad auction inside a hidden prerender wastes money and breaks some ad networks' rules.

## Problems that look like a speed win

**Stampede.** A list page with fifty article cards and `eager` prefetch fires fifty requests as soon as it loads. `conservative` and `moderate` exist because a hover or press is a much better hint than "every link on the page".

**Logged-in prerenders.** A prerender of `/account` can run logged-in JavaScript for a page the user never meant to open. Use prefetch only for logged-in pages, or limit speculation to public pages.

**The wrong cached version.** If your HTML varies by `Cookie` or `Accept-Language`, and the speculative request gets a different variant than a real click would, you prerender the wrong version and then swap it in. Make sure `Vary` and cache keys match what real navigations send.

**Back/forward cache.** The back-forward cache and speculation both mean "the page existed before the click". Don't assume the `pageshow` and `prerenderingchange` events behave the same. Test both.

**Prerendering everything.** If prerender covers every link, including logout and checkout, analytics count twice and a prerender can call a paid API. A rule that prerenders a page depending on earlier POST data breaks too. Use an allow-list of cheap, safe GET pages.

## Review checklist

- The URL pattern can't match logout, cart, search-as-you-type or open-ended query strings.
- Analytics and ads wait until the page is actually opened. A QA run compares page-view counts with speculation on and off.
- Prefetch is the default. Prerender is a short allow-list with a measured bandwidth budget.
- Server rate limits and firewall rules treat speculative requests as real traffic, because they are.

## When not to use it

If the next page is personalized and expensive to build, don't speculate on it. Don't prerender the whole site for users on mobile data. Use speculation for next pages that are likely, cheap and safe to load more than once.
