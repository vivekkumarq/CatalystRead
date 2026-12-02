---
title: "Angular's Vite Application Builder: Faster Serves, Different Footguns"
slug: "angular-vite-application-builder"
description: "esbuild/Vite application builder versus webpack: HMR shape, file replacements, and the migration checks that still fail in CI."
publishedAt: "2026-09-02"
category: "Angular"
tags:
  - Angular
  - Vite
  - Tooling
  - Build
sources:
  - title: "Building with the Vite-based application builder"
    publisher: "Angular docs"
    url: "https://angular.dev/tools/cli/build-system-migration"
  - title: "Vite"
    publisher: "vitejs.dev"
    url: "https://vite.dev/guide/"
---

Angular's **application builder** uses Vite for `ng serve`, and esbuild for production bundles, with the Angular CLI coordinating both. Webpack-based builders still exist for some libraries and custom setups.

The benefit is faster cold starts and less memory use. It isn't a promise that every plugin from your `webpack.config.js` will carry over. File replacements, extra CommonJS packages and unusual loaders are where the migration work is.

## What changes day to day

`ng serve` is now a Vite dev server. It pre-bundles `node_modules` and serves native ES modules.

- **Webpack "magic" doesn't carry over.** Packages that relied on things like `require.context`, or certain `raw-loader` patterns, need asset imports, or explicit Vite plugins through `customViteConfig` where that's allowed.
- **Environment file replacements** still work through the CLI's `fileReplacements`. Check that they apply in *both* serve and build. A mismatch is a classic "only works in production" bug.

```json
"architect": {
  "build": { "builder": "@angular/build:application" }
}
```

In current CLI versions, server-side rendering and prerendering use the same builder. Old webpack-specific `server.ts` hooks need rewriting in the new middleware form. Tailwind and PostCSS are supported. Check the guide for your version.

## CommonJS and optimizeDeps

- **A CommonJS-only library** may need adding to Vite's dependency include or exclude lists.
- **If hot module reloading breaks on a file**, you've probably imported a module with side effects that the pre-bundler grouped wrongly. Restarting isn't a fix. Isolate the import.
- **Production source maps** still cost size.
- **Hashing:** output file hashing works differently, so keep cache headers on `index.html` short.

## Libraries

`ng-packagr` is still how you build libraries. Don't assume Vite bundles your publishable package. The application builder is not the library builder.

## Getting started

Read the official migration checklist, and run the `ng update` schematic. Then run `ng serve` with a lazy route, and with a file replacement for `environment.prod`.

If production API URLs show up during `ng serve`, your replacements are wired to the wrong target. Speed is the headline feature. Correct `fileReplacements` is the ticket you actually want to close.
