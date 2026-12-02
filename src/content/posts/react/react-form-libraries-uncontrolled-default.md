---
title: "React Form Libraries: Uncontrolled Defaults, Validation, and When to Skip the Framework"
slug: "react-form-libraries-uncontrolled-default"
description: "React Hook Form, native constraint validation, and why defaultValues plus uncontrolled inputs beat a controlled 80-field form."
publishedAt: "2026-08-30"
category: "React"
tags:
  - React
  - Forms
  - Validation
  - Performance
sources:
  - title: "React Hook Form"
    publisher: "react-hook-form.com"
    url: "https://www.react-hook-form.com/"
  - title: "HTML constraint validation"
    publisher: "MDN"
    url: "https://developer.mozilla.org/en-US/docs/Web/HTML/Constraint_validation"
---

**Controlled inputs** set `value` and handle `onChange` on every keystroke. In a large form, that can mean re-rendering a big component tree dozens of times a second while someone types.

That's why **React Hook Form** and similar libraries default to **uncontrolled** inputs:

- `register()` attaches a ref to each input.
- The browser's DOM holds the value.
- You read the values on submit, or with `watch` only where you really need them live.
- `defaultValues` fill in the starting values.
- Schema validation (with Zod or Yup) runs on submit or when a field loses focus, not necessarily on every character.

There's a separate article on controlled versus uncontrolled inputs in general. This one is about form libraries, where the form itself holds the data, not a server cache.

## Uncontrolled is the fast default

```jsx
const { register, handleSubmit, formState: { errors } } = useForm({
  defaultValues: { email: '', qty: 1 },
});
<input {...register('email', { required: true })} />
```

- **`watch('email')`** subscribes to a field and re-renders when it changes. Use it for a live preview, not on every field.
- **`Controller`** exists for design-system widgets that only work as controlled components. If *every* field is wrapped in a `Controller`, you've bought a library and rebuilt controlled mode.

Native HTML validation still works: `required`, `type=email`, `min` and so on. It also helps screen readers. Don't turn native validation off and then rebuild it badly, unless you need rules that compare several fields.

## Loading defaults from the server

- **Async defaults:** call `reset(data)` after fetching, or use the `values` option in newer versions (it depends on your version).
- **Stale defaults after navigating** to a different record are a common bug.
- **Dirty fields** (the ones the user changed) matter when deciding between a PATCH, which sends only the changes, and a PUT, which sends everything.
- **File inputs** should almost always stay uncontrolled.

Don't also keep the form in React Query unless you're restoring saved drafts. Two sources of truth fighting each other is how keystrokes get lost.

## When you don't need a library

For three fields, native `FormData` and a POST request are enough. A library pays off with:

- lists of repeating fields (field arrays),
- multi-step wizards,
- translated error messages.

If you inherit an older Formik codebase, know that its classic model is closer to controlled.

## Getting started

Read React Hook Form's performance docs and MDN's page on the Constraint Validation API. Then remove `watch()` from the dozen fields that never needed live updates.

That's the whole idea: the DOM is a perfectly good place to store form values, until React really needs to see every character.
