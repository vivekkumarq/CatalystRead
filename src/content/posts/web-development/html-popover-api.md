---
title: "The HTML Popover API: Top Layer, Light Dismiss, and Less Modal JS"
slug: "html-popover-api"
description: "popover, popovertarget, and ::backdrop: native light-dismiss menus and tooltips, plus when a dialog is still the right element."
publishedAt: "2026-09-18"
category: "Web Development"
tags:
  - Web Development
  - HTML
  - Accessibility
  - UI
sources:
  - title: "Popover API"
    publisher: "HTML living standard / MDN"
    url: "https://developer.mozilla.org/en-US/docs/Web/API/Popover_API"
  - title: "Invokers / popovertarget"
    publisher: "Open UI"
    url: "https://open-ui.org/"
---

The **Popover API** lets you turn any element into a popup by adding the `popover` attribute. The browser then does the fiddly parts for you:

- It puts the popup on the **top layer**, a special layer above everything else on the page. No more `z-index` battles.
- It handles **light dismiss**: clicking outside or pressing Escape closes the popup.
- By default, only one popup of this kind is open at a time. Opening a new one closes the last.

A button with `popovertarget="menu"` opens it without any `addEventListener`. You still style the popup yourself, but you no longer write your own "click outside to close" code.

## auto, manual or dialog?

```html
<button popovertarget="m">Menu</button>
<div id="m" popover>
  <button>Item</button>
</div>
```

- **`popover=auto`** (the default): closes on outside click or Escape, and closes other auto popovers. Good for menus.
- **`popover=manual`**: stays open until your code closes it with `hidePopover()`. Good for tips or onboarding hints that shouldn't vanish on a stray click.
- **`<dialog>`** with `showModal()`: for a **modal**, where a backdrop blocks the rest of the page until the user is done.

The difference matters. A popover does not block the rest of the page. If you need to lock focus inside and stop the user touching the app behind, use `dialog`. For a menu, a popover plus keyboard handling (or a component library built on it) is the new starting point.

Browsers that support it also give popovers a `::backdrop` you can style.

## Accessibility

A popover is not automatically an accessible menu. You still need to:

- Set the right role, such as `menu` or `listbox`, and handle arrow-key movement between items (roving tabindex). Or use a library that does this.
- Move focus into the popup when it opens, and back to the button when it closes.

The link between the button and its popover helps some screen readers. Test with a real keyboard and screen reader. The built-in behavior is better than homemade code, but it isn't a complete accessible widget on its own.

To place the popup next to its button, pair it with CSS anchor positioning.

## Forms and buttons inside popovers

A popover inside a `<form>` can trigger form submission when you didn't mean it to. The newer `command` and `commandfor` attributes are still changing, so check the current HTML spec for `popovertargetaction`. Polyfills exist for older browsers.

## Getting started

Read MDN's page on the Popover API and its comparison with `dialog`. Then take a dropdown that uses a `mousedown` listener on the whole document to close itself, and replace it.

Remember the one-line rule: **popover means top layer plus easy closing; dialog means modal.** If you needed to lock the whole page, you picked the wrong one. Mixing them up is how you end up with a menu that traps the entire app.
