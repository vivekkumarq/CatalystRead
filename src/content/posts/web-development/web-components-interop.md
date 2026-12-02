---
title: "Web Components Interop: Making Custom Elements Play Nice With Frameworks"
slug: "web-components-interop"
description: "Web Components promise framework-agnostic UI, but the interop details (props vs attributes, events, and Shadow DOM styling) are where real integration breaks."
publishedAt: "2026-03-13"
updatedAt: "2026-09-16"
category: "Web Development"
tags:
  - Web Development
  - Web Components
  - JavaScript
  - Frontend Engineering
---

Web Components are custom HTML elements you define yourself, like `<product-card>`. The promise has always been portability: build it once, and use it in React, Vue, Angular or plain HTML, with no lock-in to one framework.

That promise is mostly true. What it leaves out is that each framework talks to the DOM in a slightly different way, and Web Components sit right where those differences show. Three things need deliberate handling before a custom element works smoothly inside a framework:

- passing data in (attributes versus properties),
- sending events out,
- styling through the Shadow DOM.

## Attributes versus properties

This is the first wall everyone hits.

- **Attributes** are what you write in HTML, like `title="Shoes"`. They are always strings.
- **Properties** are values set from JavaScript, like `el.product = {...}`. They can be any type: objects, arrays, numbers.

If your element only reads attributes (through `attributeChangedCallback`), complex data like an array or object arrives as a string that has to be parsed. That's the opposite of how most frameworks want to pass data.

```javascript
class ProductCard extends HTMLElement {
  static get observedAttributes() {
    return ['data-title'];
  }

  set product(value) {
    this._product = value; // property setter, accepts a real object
    this.render();
  }

  get product() {
    return this._product;
  }
}
customElements.define('product-card', ProductCard);
```

A well-behaved custom element supports both:

- attributes for simple strings and numbers, so it works straight from HTML,
- property setters and getters for complex data passed from JavaScript.

How the framework binds matters here. Older versions of React set everything as an HTML attribute, not a property. Objects passed to a custom element were silently turned into strings unless you set the property yourself through a ref. Check which way your framework actually does it before you assume a complex value will arrive intact.

## Modern React sets properties, but check

Newer React versions notice when an element is a custom element and set properties instead of attributes for values that aren't strings. That fixed most of the old pain:

```jsx
function ProductPage({ product }) {
  return <product-card product={product} onAddToCart={handleAdd} />;
}
```

With older React, or with other tools in your build that haven't caught up, you may still need to set the property yourself through a ref:

```jsx
function ProductCardWrapper({ product }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.product = product;
  }, [product]);
  return <product-card ref={ref} />;
}
```

## Sending events out with CustomEvent

Custom elements don't have callback props the way framework components do. They tell the outside world something happened by dispatching DOM events. So a framework's `onSomething` naming habit doesn't automatically hook up to an event your component sends:

```javascript
class ProductCard extends HTMLElement {
  addToCart() {
    this.dispatchEvent(new CustomEvent('add-to-cart', {
      detail: { productId: this.product.id },
      bubbles: true,
      composed: true, // required to cross a Shadow DOM boundary
    }));
  }
}
```

`composed: true` is easy to forget, and the bug it causes is confusing: the event fires, but nothing outside the component ever hears it. By default, custom events don't leave the Shadow DOM at all.

To listen from a framework, you usually need an explicit `addEventListener` through a ref. Most frameworks' event systems don't pick up arbitrary custom event names on their own.

## Styling through the Shadow DOM

The Shadow DOM keeps a component's styles sealed off from the page. That's what makes Web Components portable between apps whose global CSS would otherwise clash. But the same seal stops the page's styles from reaching in, which surprises teams who expect their design tokens to just apply.

```css
:host {
  display: block;
  --card-radius: 8px;
}

:host([disabled]) {
  opacity: 0.5;
  pointer-events: none;
}

::slotted(img) {
  border-radius: var(--card-radius);
}
```

- **CSS custom properties** (variables like `--card-radius`) are the official way through. They pass into the Shadow DOM by design. So the page can set `--card-radius` on the element, or on any parent, and it reaches inside without breaking the seal.
- **`::slotted()`** lets the component style content that the page passed in through a `<slot>`, within limits.
- **`:host`** styles the custom element itself, and `:host([disabled])` styles it when it has a given attribute.

## Checklist before you share a custom element

- Every input works as both an attribute and a property.
- Every output is a `CustomEvent` with `composed: true`.
- Styling hooks are exposed through custom properties and `::part()`. Don't assume the page's styles will reach in.

Skipping any of these won't break the component when you test it alone. It breaks silently, the first time someone uses it from a framework you didn't test.

## A real way this goes wrong

- A component inside the Shadow DOM swallows events that React never sees.
- A custom input's value isn't included when the form submits, because the element isn't form-associated.
- Server-rendered HTML doesn't match what the browser renders.
- Styles either leak out or don't apply.

The root problem is a component fighting its host page. The fixes: use `ElementInternals` to make custom inputs take part in forms, re-dispatch events where needed, and test inside the real framework.

## When not to use them

- If your app is 100% one framework and will stay that way, a normal framework component is simpler.
- If you need to server-render a large, rich tree of them, have a plan first.

Web Components earn their keep at boundaries: between teams, or between apps built with different frameworks.
