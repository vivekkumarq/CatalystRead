---
title: "Angular Material Theming on M3: Tokens, Not Rewriting palettes.css"
slug: "angular-material-theming-m3"
description: "Material 3 color roles, density, and mixins: how to theme Angular Material without fighting a leftover M2 palette map."
publishedAt: "2026-09-03"
category: "Angular"
tags:
  - Angular
  - Angular Material
  - CSS
  - Design Systems
sources:
  - title: "Theming Angular Material"
    publisher: "Angular Material"
    url: "https://material.angular.dev/guide/theming"
  - title: "Material Design 3"
    publisher: "Google"
    url: "https://m3.material.io/"
---

Angular Material's **M3** theming (based on Material Design 3) is built on **design tokens**: named roles like primary, secondary, tertiary, error and surface, plus a set of "on" roles for the text and icons that sit on top of each colour.

You generate a theme with Sass mixins, from a seed colour or a full colour scheme, then include the component mixins. (The mixin names have changed over versions: `mat.theme`, or the newer `define-theme` family.)

Copying an old M2 `$mat-indigo` map into an M3 app is how you end up with a half-migrated visual bug.

## Colour roles, not one brand hex

M3 wants a full **scheme**, not one brand colour slapped on every button.

- **Surfaces and containers** tell cards, navigation and high-emphasis buttons apart.
- **Dark theme** is a second scheme, not `filter: invert`.
- **Density and type scale** are built in. For compact tables, use density tokens instead of shrinking every `font-size` by hand.

```scss
@use '@angular/material' as mat;
html {
  @include mat.theme((
    color: ( theme-type: light, primary: mat.$azure-palette ),
    typography: Roboto,
    density: 0,
  ));
}
```

Check the docs for your exact Material version, because the shape of this mixin changed during the M3 rollout. Use the CSS `color-scheme` property and `prefers-color-scheme` to decide which theme class goes on `body`.

## Overriding styles

- **Use the override mixins and CSS variables Material exposes**, like the `--mat-sys-*` system variables in newer versions.
- **Don't pierce into component internals with `::ng-deep`.** Internals change between versions. Tokens are the stable bet.
- **One-offs:** if a designer gives you one special hex colour for a single button, a local class is fine. If they give you 40 one-offs, you don't have a theme.
- **Don't mix M2 and M3.** M2 components left in the app look wrong next to M3 ones. Migrate component by component.

## Accessibility

Text contrast on `on-primary` is a token problem, so fix it at the token level. Don't put low-contrast grey text on `surface-container`. Test both the light and dark schemes.

## Getting started

Read the current Angular Material theming guide and the M3 colour roles. Then delete any custom CSS that sets a `mat-button` background to a hex value. If the mixin can't express your brand, extend the tokens. Don't fight the component internals.

A theme is a map of roles. Setting colours hex by hex is how M2 stylesheets became impossible to maintain.
