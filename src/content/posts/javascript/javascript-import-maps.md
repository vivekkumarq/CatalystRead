---
title: "Import Maps: Browser-Native Bare Specifiers Without a Bundler (Until You Need One)"
slug: "javascript-import-maps"
description: "importmap JSON, bare specifiers in the browser, integrity, and the production limits that keep Vite in the toolchain."
publishedAt: "2026-09-13"
category: "JavaScript"
tags:
  - JavaScript
  - Modules
  - Browsers
  - ESM
sources:
  - title: "Import maps"
    publisher: "WICG / HTML"
    url: "https://html.spec.whatwg.org/multipage/webappapis.html#import-maps"
  - title: "Import maps"
    publisher: "MDN"
    url: "https://developer.mozilla.org/en-US/docs/Web/HTML/Element/script/type/importmap"
---

Browsers can't understand `import 'lodash'` on their own. A plain package name like that, called a **bare specifier**, is a Node and bundler convention. The browser needs a real URL.

An **import map** fixes this. It's a JSON script (`type="importmap"`) that tells the browser which URL each package name points to:

```html
<script type="importmap">
{
  "imports": {
    "preact": "/vendor/preact.js",
    "preact/": "/vendor/preact/"
  }
}
</script>
```

Once the map is on the page, `import { h } from 'preact'` works in any `type="module"` script **on that page**. The second line, ending in `/`, maps everything under `preact/` too. Deno and some other runtimes have similar maps.

This lets you build a demo without a bundler, or lets a large organization serve a shared set of modules from its own CDN.

## Scopes and integrity

- **Scopes** let one part of the site resolve a name differently. For example, pages under `/admin/` can map `lib` to a different file.
- **Integrity** metadata, where supported, pins each file to a known hash so a tampered file won't load.
- **One map only.** You can't drop three maps on a page and hope they merge. The map must also appear before any module script that needs it.
- **Relative URLs** in the map are resolved against the page's base URL. One typo in a CDN prefix and the whole module graph fails with 404s.
- **CORS** still applies to modules loaded from another origin.

## What import maps don't replace

Import maps only solve name resolution. They don't give you:

- tree-shaking (removing unused code),
- TypeScript or JSX compilation,
- a CSS pipeline,
- a code-splitting strategy.

Production apps still bundle, because even HTTP/2 isn't fast enough for 400 tiny modules (though 10 is often fine).

Import maps work best for:

- loading polyfills from a CDN,
- multi-page sites that share a few ESM files,
- gradual migrations, where some pages stay unbundled.

Node's own experimental import-map and policy features are a separate topic. This article is about the HTML version. If you use a bundler too, some setups (Vite in special cases) can generate import maps. Just don't let the map and the bundler fight over the same package name.

## Caching

The URLs in your map should point to files with a content hash in the name. If you change the map without hashed file names, browsers may keep using old cached files. An inline map is updated whenever the HTML is.

## Getting started

Read the import maps section of the HTML spec and the MDN page. Then load two modules with a map on a static page.

A simple rule: if you need 50 npm packages, you need a bundler. If you just want `import 'shared/logger'` to work across a few static HTML pages, you need an import map.
