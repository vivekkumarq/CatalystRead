---
title: "Building Overlays and Menus with the Angular CDK"
slug: "angular-cdk-overlays-menus"
description: "How to build positioned, dismissible overlays such as menus and popovers using the Angular CDK's OverlayModule instead of ad-hoc absolute positioning."
publishedAt: "2026-05-25"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - Angular CDK
  - UI Components
  - Frontend Engineering
---

Sooner or later, every team builds a dropdown menu with `position: absolute` and a `document:click` listener to close it. Then they regret it, once the menu needs to flip when it hits the edge of the screen, close on `Escape`, or keep focus inside for keyboard users.

The Angular CDK's **Overlay** package solves this whole class of problem once, in a general way. Reach for it before writing your fifth custom popover.

## Creating an overlay attached to a trigger

The main building blocks are:

- **`Overlay`**: the service that creates floating panels.
- **`OverlayRef`**: a handle to one open panel.
- **A position strategy**: the rules for where the panel goes.

`flexibleConnectedTo` anchors the panel to a trigger element, and automatically moves it if the preferred spot would overflow the screen.

```typescript
import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { TemplatePortal } from '@angular/cdk/portal';

export class MenuTriggerDirective {
  private overlay = inject(Overlay);
  private overlayRef: OverlayRef | null = null;

  open(trigger: ElementRef, menuTemplate: TemplatePortal) {
    const positionStrategy = this.overlay
      .position()
      .flexibleConnectedTo(trigger)
      .withPositions([
        { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' },
        { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' },
      ]);

    this.overlayRef = this.overlay.create({
      positionStrategy,
      scrollStrategy: this.overlay.scrollStrategies.reposition(),
      hasBackdrop: true,
      backdropClass: 'cdk-overlay-transparent-backdrop',
    });

    this.overlayRef.attach(menuTemplate);
    this.overlayRef.backdropClick().subscribe(() => this.close());
  }

  close() {
    this.overlayRef?.dispose();
    this.overlayRef = null;
  }
}
```

The `withPositions` array is a list of fallbacks, not a single choice. The CDK tries the first position (below the trigger), and moves on to the next (above it) if the first would be cut off by the screen edge. That's the "flip" behaviour you'd otherwise have to work out by hand with `getBoundingClientRect`.

## Don't rebuild menu behaviour: use CdkMenu

For anything that behaves like a real menu, with arrow-key navigation, `Home`/`End` and type-to-search, don't build all that on top of raw overlays. Use `@angular/cdk/menu`:

```html
<button [cdkMenuTriggerFor]="fileMenu">File</button>

<ng-template #fileMenu>
  <div cdkMenu class="menu-panel">
    <button cdkMenuItem (cdkMenuItemTriggered)="newFile()">New File</button>
    <button cdkMenuItem [cdkMenuTriggerFor]="exportSubmenu">Export</button>
  </div>
</ng-template>
```

`CdkMenu` handles:

- roving `tabindex` (only one item in the Tab order at a time),
- the `role="menu"` and `role="menuitem"` attributes,
- opening nested submenus on hover or the right arrow key.

All of these are tedious, and easy to get slightly wrong by hand.

## Scroll strategies matter more than you'd think

A scroll strategy decides what the overlay does when the page scrolls:

- **`noop`** (the default) leaves the panel floating in place while the page scrolls underneath. For anything attached to a trigger, that looks broken.
- **`reposition()`** recalculates the position as you scroll.
- **`close()`** dismisses the panel once its trigger scrolls out of view. That's the right choice for a context menu, because a menu detached from its anchor is just confusing.
- **`block()`** is for modals, where you want to stop the background scrolling at all.

## Clean up after yourself

An `OverlayRef` isn't garbage collected just because the component holding it was destroyed. Dispose of it explicitly in `ngOnDestroy`.

Otherwise, every time a component with an open overlay is torn down mid-session, a detached overlay pane is left behind in the DOM. In long-running single-page apps, that's a surprisingly common source of invisible "ghost" elements that block clicks.

## An example: a row action menu

- The menu uses `CdkMenu` (or an overlay) connected to its trigger, with a flexible connected position: below and to the start, or above if there's no room below.
- The scroll strategy is `reposition`.
- Clicking outside closes it.
- With the keyboard, the down arrow opens it and focuses the first item, and Escape closes it.
- A `ScrollDispatcher` is set up, so a scrolling parent (not just the window) also triggers repositioning.

A test opens the overlay, clicks the second item, and checks that the overlay is gone and focus is back on the trigger.

## Common mistakes

- **Several overlays with no stacking order**, so a menu opened from a dialog appears behind it.
- **Not disposing the overlay ref** on destroy, which leaks the pane.
- **A position strategy that only considers the screen**, not a parent with `overflow: hidden` that clips the panel.
- **Using the `block` scroll strategy on a small dropdown**, which freezes the whole app's scrolling.
- **Missing the CDK a11y module**, so menus only work with a mouse.
- **An `OnPush` parent that isn't marked for checking** when the overlay's data changes, so the menu shows yesterday's items.
- **No scroll strategy on a long page.** The menu drifts away visually, while an invisible pane still catches clicks and blocks the form underneath.
- **Open state out of sync.** Escape closes the overlay in the CDK, but the component still thinks `isOpen=true`, so the next click does nothing.
- **Mobile Safari zooming in**, because a focusable input in the overlay had a font size under 16px.

The root mistake is treating an overlay as `position: absolute` folklore. Use CDK positioning and scroll strategies, keep your open state in sync with attaching and detaching, and test scrolling, zooming and nested overlays.

## When not to use an overlay

- Native `<select>` and `<dialog>` beat the CDK for simple cases.
- A simple inline show/hide is better as `<details>` or a toggled class.
- A tooltip may only need a native `title`, or a small popover.
- Don't host a whole routed app inside an overlay.
- If you need identical popovers across React and Angular, a shared headless spec, with each framework's own building blocks, may beat forcing the CDK into a non-Angular part of the page.
- For context menus on a WebGL canvas, position a DOM element from the pointer's coordinates. Don't attach a menu to a trigger element that doesn't exist.

Use overlays for floating UI that has to survive clipping and scrolling, not as a second layout system.
