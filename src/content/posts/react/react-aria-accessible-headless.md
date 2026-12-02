---
title: "React Aria: Accessible Headless Components Without Restyling a Monster Theme"
slug: "react-aria-accessible-headless"
description: "Adobe React Aria: behavior and ARIA, your CSS, and why headless is more than 'unstyled buttons' when keyboard and screen readers matter."
publishedAt: "2026-08-28"
category: "React"
tags:
  - React
  - Accessibility
  - Design Systems
  - UI
sources:
  - title: "React Aria"
    publisher: "Adobe"
    url: "https://react-spectrum.adobe.com/react-aria/"
  - title: "WAI-ARIA Authoring Practices"
    publisher: "W3C"
    url: "https://www.w3.org/WAI/ARIA/apg/"
---

A `<div onClick>` is not a button. A custom dropdown that ignores `aria-activedescendant` is not a real select.

**React Aria**, from Adobe, is a set of **headless** hooks and components. "Headless" means they handle the behaviour (keyboard interaction, focus management and the right ARIA attributes, following the W3C's ARIA Authoring Practices Guide, or APG), while you provide all the markup and CSS. React Spectrum is its fully styled sibling.

If you've ever fought a huge CSS-in-JS theme just to change a border, that's exactly the problem headless solves.

## What you still have to do

- **Put the hooks on the right element.** Use `useButton` on a real `<button>` whenever you can.
- **Don't break focus**, for example by wrapping things in a div that swallows clicks.
- **Test with a keyboard and a screen reader.** The library makes it less likely you'll forget a `role` or `tabIndex`. It doesn't certify your layout.

```jsx
const ref = useRef(null);
const { buttonProps } = useButton({ onPress: submit }, ref);
return <button {...buttonProps} ref={ref} className={css.primary} />;
```

Comboboxes, date pickers, grid lists and overlays are where homemade versions fail. Typical problems are focus traps, type-to-search and disabled items. Use React Aria's versions instead of gambling on outdated accessibility helpers from npm.

## Headless libraries compared

Headless UI (from Tailwind), Radix, Ark and React Aria all overlap.

- **React Aria's strengths** are complete support for collections (lists, grids, trees) and internationalization, including Adobe's localized date and number handling.
- **Radix's strengths** are often composition, and good docs on styling.

Pick **one** set of focus-handling building blocks per app. Mixing two different modal systems is how focus ends up returning to the wrong place when a dialog closes.

**Styling:** components expose data attributes like `data-focused` and `data-pressed` for you to style. Don't restyle by targeting `[role=button]` across the whole page.

## Testing

- Use Testing Library with `userEvent.keyboard` to test keyboard behaviour.
- Run axe-core in CI.
- A screenshot of a pretty dropdown doesn't test that Escape closes it.
- React Aria's docs include notes on how each component should behave. Treat them as the spec.

## Is it worth it?

If your design system is basically "Bootstrap with extra steps", you may not need a headless library. If it's custom, and your legal team cares about WCAG compliance, React Aria is cheaper than another year of accessibility bugs.

## Getting started

Read React Aria's getting started guide, and the APG pattern for the widget you're building. Then unplug your mouse and try it.

Headless means you own the pixels, and the library owns the contract with assistive technology. That split is what your design system is built on.
