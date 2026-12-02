---
title: "Gradual Typing the Office Codebase: TypeScript as a Migration Strategy"
slug: "microsoft-typescript-gradual-typing-at-office-scale"
description: "Why Microsoft built TypeScript to add types to JavaScript incrementally, and how that bet scaled across Office web, VS Code, and the broader ecosystem."
publishedAt: "2026-09-25"
updatedAt: "2026-09-25"
category: "Microsoft"
tags:
  - Engineering at Scale
  - Microsoft
  - TypeScript
  - Developer Tools
sources:
  - title: "TypeScript Language Specification and handbook"
    publisher: "Microsoft"
    url: "https://www.typescriptlang.org/docs/"
  - title: "TypeScript for the Microsoft 365 platform"
    publisher: "Microsoft 365 Developer Blog"
    url: "https://devblogs.microsoft.com/microsoft365dev/"
  - title: "Anders Hejlsberg on TypeScript"
    publisher: "Microsoft Developer Blogs"
    url: "https://devblogs.microsoft.com/typescript/"
---

Office's web clients, and a generation of Microsoft properties after them, lived in **JavaScript**, because the browser demanded it.

Large JavaScript codebases fail in a specific way:

- **Refactors** a compiler would have rejected become **production incidents**.
- `this`, and implicit `any`, **drift** through callbacks.
- **API contracts** exist only on wiki pages.

A full **rewrite** in a stricter language was never going to ship Word on the web.

**TypeScript**'s original pitch, from **Anders Hejlsberg**'s team, was narrower and more operational:

- a **typed superset** that compiles to JavaScript,
- with types you can add **file by file**,
- and a type system that understands the **messy patterns already in the wild**: unions, structural typing, and later mapped and conditional types.

## Types you can adopt without stopping the world

**Gradual typing is a migration protocol.**

These exist so a **2-million-line** tree can compile **on day one**:

- `allowJs`,
- JSDoc type comments,
- `any`,
- `skipLibCheck`.

Then **strictness flags** are switched on **per package**, as each area's code becomes ready:

- `strictNullChecks`,
- `noImplicitAny`,
- `strictFunctionTypes`.

That's the same playbook **Stripe** later used with **Sorbet** for Ruby: **no flag day**.

Microsoft's own use, inside **VS Code**, **Azure portals** and **Office on the web**, proved the compiler could survive framework-sized `.d.ts` graphs, and still offer **interactive checking** in the editor, through the language service.

**Structural, not nominal.** **Structural typing**, rather than nominal classes, was the concession to JavaScript's **duck-typed** culture.

- It makes some Java-style guarantees **impossible**.
- It makes a lot of JavaScript interop **trivial**.

**Later features came from real bugs.** The language's later evolution (**discriminated unions**, **`unknown`**, **template literal types**) is Microsoft responding to bugs that Office-scale code actually hits:

- "stringly-typed" event names,
- **nullable** DOM nodes,
- JSON that isn't the type you hoped.

## The cost of a type system that must not break emitted code

TypeScript's contract with the ecosystem is that **types are erased**. At runtime, it's **still JavaScript**.

So the compiler **won't** save you from:

- `JSON.parse`,
- `as` assertions,
- a dependency whose published types **lie**.

At Office scale, those lies cluster around:

- **hand-written declaration files** for native bridges,
- **generated clients** that drift away from the service.

The fix is the same as for any large typed monorepo:

- treat **`.d.ts` quality as a product**,
- run the **compiler in CI** on every package,
- **ban `as any`**, except behind a lint allowlist that shrinks over time.

**Build performance is the other tax.**

A language service type-checking a whole Office surface on **every keystroke** needs:

- **project references**,
- **incremental builds**,
- sometimes a **split** between editor checking and full pipeline checking.

Teams that dump everything into **one `tsconfig`** learn this as "the editor froze".

Microsoft invested in those problems because TypeScript wasn't a side bet. It was **how the company intended to keep shipping** JavaScript-shaped products, with compiler-backed refactors.

## What a mid-size team can borrow

The lesson isn't "rewrite in TypeScript this quarter". It's:

1. Pick a **strictness ladder**.
2. **Measure** the percentage of files that are typed.
3. **Never** let new code enter at a **lower rung** than its package's current floor.

**Gradual systems fail** when `any` is **contagious**, and nobody owns the boundary.

## What to take away

- Adopt types incrementally, with an explicit strictness ladder. Forbid new packages from starting looser than the current default.
- Invest in declaration quality for anything that crosses a process or language boundary. Bad `.d.ts` files are production bugs.
- Types are erased, so runtime validation still belongs at trust boundaries (parsing, the network, native code).
- Split compilation units so editor latency stays human. One giant program is a process outage waiting to happen.
- Track `any` and assertion density the way you track test coverage. Gradual typing only works if the "gradual" part shrinks.
