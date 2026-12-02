---
title: "Building Accessible Components in Angular: Focus Management and ARIA"
slug: "angular-accessible-components-focus-aria"
description: "Practical patterns for managing focus and applying ARIA attributes correctly when building custom interactive components in Angular."
publishedAt: "2026-07-30"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - Accessibility
  - ARIA
  - UI Components
---

Accessibility bugs in component libraries rarely come from missing `alt` text. They come from custom widgets that badly reinvent what native HTML already does: a `div` styled to look like a button, a modal that doesn't keep focus inside it, a dropdown that only works with a mouse.

Angular doesn't make things accessible just because you used its templates. You still have to plan **focus** (which element receives keyboard input) and **semantics** (what each element *is*) on purpose.

## Move focus when the route changes

By default, the Angular router does nothing about focus when you navigate. The browser leaves focus wherever it was. In a single-page app, that's disorienting for screen reader and keyboard users.

Move focus to the new page's heading after every navigation:

```typescript
export class AppComponent {
  private router = inject(Router);

  constructor() {
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(() => {
        const heading = document.querySelector<HTMLElement>('h1[tabindex="-1"]');
        heading?.focus();
      });
  }
}
```

Give the heading `tabindex="-1"`. That lets code focus it, without adding it to the normal Tab order.

## Keep focus inside a modal

A modal that lets `Tab` wander into the page behind it is broken for keyboard users. The CDK's `cdkTrapFocus` directive handles the loop for you, and `cdkFocusInitial` marks which element gets focus when the modal opens:

```html
<div cdkTrapFocus cdkTrapFocusAutoCapture role="dialog" aria-modal="true" aria-labelledby="dialog-title">
  <h2 id="dialog-title" cdkFocusInitial tabindex="-1">Delete item</h2>
  <button (click)="close()">Cancel</button>
  <button (click)="confirm()">Delete</button>
</div>
```

Putting focus back when the modal closes matters just as much as trapping it. `cdkTrapFocusAutoCapture` remembers which element had focus before the modal opened, and returns focus there when it closes.

Without it, closing a modal drops keyboard focus onto `<body>`, and the user has to Tab through the whole page again to find where they were.

## ARIA attributes must update, not stay fixed

Bind ARIA state to the same signals that drive your component's logic. Don't hard-code it in the template.

A toggle whose `aria-expanded` never changes is worse than having no attribute at all, because it actively lies to assistive technology:

```typescript
@Component({
  selector: 'app-accordion-header',
  template: `
    <button
      [attr.aria-expanded]="expanded()"
      [attr.aria-controls]="panelId"
      (click)="toggle()">
      {{ title() }}
    </button>
  `,
})
export class AccordionHeaderComponent {
  expanded = signal(false);
  toggle() { this.expanded.update(v => !v); }
}
```

## Keyboard navigation with cdk/a11y

For custom widgets like a tab list or a toolbar, the CDK's key managers give you arrow-key navigation, type-to-search and wrapping around at the ends, without hand-writing a `keydown` switch statement:

```typescript
this.keyManager = new FocusKeyManager(this.tabItems).withWrap().withTypeAhead();

@HostListener('keydown', ['$event'])
onKeydown(event: KeyboardEvent) {
  this.keyManager.onKeydown(event);
}
```

## Test with a keyboard, not just axe-core

Automated tools like axe-core reliably catch missing attributes and poor colour contrast. But they can't tell you whether the Tab order makes sense, or whether focus visibly lands where you expect.

Unplug your mouse now and then during development. It reveals the kind of bug that only appears when you actually try to use what you built without a pointer. It's also the fastest way to start thinking in focus order, not just visual layout.

## An example: a modal

- A button opens the modal. On open, you `focus()` the first focusable control inside it.
- On close, focus goes back to the button.
- Tab stays inside the modal, using the CDK `FocusTrap` or a small handler for Tab and Shift+Tab.
- The dialog has `role="dialog"`, `aria-modal="true"`, and `aria-labelledby` pointing at its title's ID.
- A test using Testing Library's `userEvent.tab()` checks that focus never lands on the page behind.

For a custom select, `aria-expanded`, `aria-activedescendant` and arrow keys matter more than a list that only works with clicks.

## Common mistakes

- Moving focus to a dialog container that can't receive focus, because `tabindex` is missing.
- Trying to return focus to a button that was removed when the route changed.
- `*ngIf` destroying the focus trap before it gets a chance to restore focus.
- ARIA that contradicts the native element, like a `button` with `role="link"`.
- Live regions that announce every single keystroke.
- Error states shown only by colour.
- A CDK overlay attached to `body` without hiding the app root from screen readers (`aria-hidden`), so they can still wander the page behind.
- A custom dropdown that sets `aria-expanded` but never moves focus into the list. Tab lands on the page behind, and picking an option leaves focus on a button that no longer exists.
- Nesting a `<div role="button">` inside a real button, so the screen reader announces it twice.
- Running axe only on the *closed* state, so problems in the open state are never seen.

The root mistake is treating accessibility as attributes without a focus plan. Trap or restore focus on open and close, give each control one tab stop, test the open state with a keyboard and a screen reader, and prefer the CDK's a11y tools over hand-built roles.

## When not to build it yourself

- A native `<dialog>` already traps focus. Don't add another trap.
- ARIA can't make a canvas usable from the keyboard. Provide a DOM alternative.
- Don't wrap a native checkbox in a custom role.
- Accessibility "overlays" that claim to fix ARIA across the whole site don't work.
- Decorative animation just needs `aria-hidden`. Don't announce it.
- Don't add an `aria-label` that contradicts the visible text.
- If a native `<select>`, `<button>` or date picker does the job, use it.

Ship native semantics first. Add ARIA only when you're truly drawing a custom control.
