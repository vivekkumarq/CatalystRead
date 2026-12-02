---
title: "Angular i18n: Build-Time Locales versus Runtime Translation"
slug: "angular-i18n-runtime-vs-build"
description: "@angular/localize extract-i18n and per-locale builds versus runtime JSON (ngx-translate and friends): when to freeze strings at compile time."
publishedAt: "2026-09-04"
category: "Angular"
tags:
  - Angular
  - i18n
  - Localization
  - Build
sources:
  - title: "Internationalization (i18n)"
    publisher: "Angular docs"
    url: "https://angular.dev/guide/i18n"
  - title: "@angular/localize"
    publisher: "Angular"
    url: "https://angular.dev/tools/cli/localize"
---

There are two main ways to translate an Angular app (internationalization, or **i18n**).

**1. Build time, with Angular's built-in i18n.** You mark text in templates with `i18n` attributes, and in code with `$localize`. A tool **extracts** the text into XLIFF or JSON files for translators. Then each language is **compiled into its own bundle**. Each language is a separate build (or a set of files made by `localize`). Switching language means reloading the page, or loading a different deployment.

**2. Runtime, with a translation library** like `@ngx-translate/core`. There's one bundle, and it swaps in a different JSON file of translations. Mistakes are caught later (at runtime, not compile time), but it's easier to switch language on the fly to match a user's preference.

## Build time: `$localize` and extract-i18n

```html
<h1 i18n="@@home.hello">Hello</h1>
```

- **Keep IDs stable.** The `@@` part gives each message a fixed ID.
- **The pipeline:** extract in CI, send the XLIFF to translators, import their work, then run `ng build --localize`.
- **Plurals and choices:** ICU syntax for plurals and selects is built in.
- **Benefits:** you get checks for unused strings, and if the pipeline is strict, no missing keys at runtime.
- **Cost:** N languages means roughly N builds. Angular can localize many languages in one process, but you still get more output. Lazy chunks that differ by language need extra care.

**Right-to-left languages** need more than translated text. The `dir` attribute and locale data (`registerLocaleData`, used by pipes like `DatePipe`) are separate from the message files. A translated string inside a left-to-right layout is still a bug.

## Runtime translation files

Many teams start with a `TranslateService` and an `en.json` file.

- **Missing keys** show the raw key in production, unless you lint for them.
- **Changing text without redeploying** is great for marketing sites. For apps whose wording must be legally reviewed, it's a versioning mess.
- **Server rendering** must load the right translation file for each request (from `Accept-Language` or a cookie), or the page won't match when it hydrates.

A hybrid works too: `$localize` for the app's own interface, and a CMS for editorial pages.

## How to choose

- **A regulated product, few languages, strong CI:** build-time Angular i18n.
- **Many languages, translators working in a CMS, and switching language without a reload:** runtime translation, with a fallback language and a test that every key exists.
- **Never mix two translation systems in the same view.**

## Getting started

Read Angular's i18n guide for ICU syntax and extraction. Then measure how long switching language takes.

If the product needs instant switching in a huge app, runtime wins. If it needs "the German legal text is inside the signed build", compile time wins. That's the real trade-off, not which blog post used ngx-translate in 2018.
