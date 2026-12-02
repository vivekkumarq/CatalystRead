---
title: "Controlled vs Uncontrolled Forms: Picking the Right Default"
slug: "react-controlled-vs-uncontrolled-forms"
description: "Controlled inputs became the reflexive default in React, but uncontrolled forms are often simpler, faster, and closer to how the platform already works."
publishedAt: "2026-03-05"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - Forms
  - JavaScript
  - Frontend Engineering
---

Most React developers learn **controlled inputs** first: `value` and `onChange` wired up to `useState`. It then becomes the automatic choice for every form.

That habit is worth questioning. Controlled inputs give you one specific thing: React state as the single source of truth, updated on every keystroke. Many forms don't need that. Paying for it anyway means more re-renders and more code than the form actually requires.

## What "controlled" really costs

```jsx
function ControlledForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit({ name, email, address }); }}>
      <input value={name} onChange={(e) => setName(e.target.value)} />
      <input value={email} onChange={(e) => setEmail(e.target.value)} />
      <input value={address} onChange={(e) => setAddress(e.target.value)} />
    </form>
  );
}
```

Every keystroke in any field re-renders the whole form component. With three fields, that doesn't matter. With thirty fields, or a form inside a component tree that isn't built for frequent re-renders, it's the difference between a form that feels instant and one that visibly lags when you type fast.

## The uncontrolled alternative

```jsx
function UncontrolledForm() {
  const formRef = useRef(null);

  function handleSubmit(e) {
    e.preventDefault();
    const data = new FormData(formRef.current);
    submit(Object.fromEntries(data));
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit}>
      <input name="name" defaultValue="" />
      <input name="email" defaultValue="" />
      <input name="address" defaultValue="" />
    </form>
  );
}
```

With **uncontrolled inputs**, the browser's DOM holds each field's current value, exactly as in a plain HTML form with no JavaScript. React only reads the values once, when the form is submitted, using `FormData`.

Nothing re-renders on each keystroke, because there's no React state changing on each keystroke. There isn't any.

## When controlled is worth it

Use controlled inputs when the UI needs to *react* to the value while it's being typed, not just read it at the end:

- Live validation messages, like "this username is taken", which need the value on every change.
- Formatting as you type, like grouping credit card digits or masking a phone number.
- A field calculated from another, like a total that updates as the quantity changes.
- Instantly enabling or disabling the submit button based on the current values.

```jsx
function SearchBox({ onSearch }) {
  const [query, setQuery] = useState('');
  const debounced = useDeferredValue(query);

  useEffect(() => { onSearch(debounced); }, [debounced, onSearch]);

  return <input value={query} onChange={(e) => setQuery(e.target.value)} />;
}
```

Here the value really does need to live in React state, because something downstream keeps reacting to it.

## Form libraries give you both

Most production forms use a library, because it lets fields stay uncontrolled by default while still giving you validation state that updates.

React Hook Form is the clearest example. It attaches refs to uncontrolled inputs, and only re-renders for the specific pieces of state that actually changed, like errors or "dirty" fields:

```jsx
function LoginForm() {
  const { register, handleSubmit, formState: { errors } } = useForm();

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <input {...register('email', { required: 'Email is required' })} />
      {errors.email && <span>{errors.email.message}</span>}
    </form>
  );
}
```

Typing in the email field doesn't re-render `LoginForm` at all. The library watches the field outside React's render cycle, and only triggers a render when `errors.email` actually changes.

## The decision in one question

**Does anything need to read this field's value before the form is submitted?**

- **No:** go uncontrolled. Use `defaultValue`, a ref, and `FormData` on submit, and skip the state entirely.
- **Yes** (live validation, calculated values, formatting): make *that field* controlled, not the whole form by reflex.

Mixing both in one form is normal, and often the most efficient setup: uncontrolled for plain text fields, controlled only where you need live reactions.

## A real way this goes wrong

- A form starts uncontrolled. Then a parent passes in a `value` after fetching data, without an `onChange`. The input is now controlled, and ignores typing.
- A controlled field updates a global store on every keystroke, and lags.
- Someone tries to make a file input controlled. You can't set a file input's value.

The root mistake is switching modes and controlling too much. Pick one mode per field: controlled for fields that are validated or calculated, uncontrolled for simple ones. Never switch a field's mode after it mounts without resetting it.

## When each mode is wrong

- Fully controlled forms are overkill for a giant survey that doesn't need per-keystroke validation.
- Uncontrolled is wrong when the UI must mirror server data live.
- Never try to control `<input type=file>`.

Match the mode to whoever owns the source of truth: React state, or the DOM.
