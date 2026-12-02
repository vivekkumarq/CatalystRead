---
title: "TypeScript Project References in Monorepos: Composite Builds That Mean It"
slug: "typescript-project-references-monorepos"
description: "composite, references, and solution-style tsconfig: incremental tsc, no more root skipLibCheck lie, and how path aliases fight references."
publishedAt: "2026-09-09"
category: "TypeScript"
tags:
  - TypeScript
  - Monorepo
  - Tooling
  - Build
sources:
  - title: "Project References"
    publisher: "TypeScript Handbook"
    url: "https://www.typescriptlang.org/docs/handbook/project-references.html"
  - title: "Project references example"
    publisher: "TypeScript wiki"
    url: "https://github.com/microsoft/TypeScript/wiki/Node-Target-Mapping"
---

A monorepo that uses `"paths": { "@app/*": ["packages/*"] }` *without* project references is asking `tsc` to check everything as one giant imaginary project, every time.

**Project references** split it up properly:

- Each package becomes a **composite** project (`"composite": true` and `declaration: true`).
- Packages list the other packages they depend on under `references`.
- `tsc -b` ("build mode") then builds them in the right order, reuses its saved `.tsbuildinfo` files, and reads the `.d.ts` output of each dependency, instead of re-parsing every sibling package's source.

## The graph is the build

```json
{
  "files": [],
  "references": [
    { "path": "./packages/ui" },
    { "path": "./packages/app" }
  ]
}
```

This root config is a **solution** config: it has no files of its own, only references.

Each package's own `tsconfig` lists `references` to the workspace packages it depends on. If `app` references `ui`, then `tsc -b packages/app` builds `ui` first.

If you forget a reference, you get stale types. Or a path alias that sees the source while CI sees an old `dist` folder.

The old `prepend` option is obsolete. Don't use it.

## Paths versus references

If `app` imports `@acme/ui`, you can keep `paths` pointing at `packages/ui/src` for a nice editor experience. But `tsc -b` should resolve the import through the referenced project's **built output**.

Mixing the two approaches is how you get "works in VS Code, fails in CI." A cleaner setup:

- `nodenext` resolution,
- an `exports` map in each package,
- references to set the build order.

Tools like Nx and Turborepo can run `tsc -b`, or `tsc` filtered to certain packages, for you.

The `disableSourceOfProjectReferenceRedirect` option controls whether the editor uses a dependency's source files or its `.d.ts` output. Know which one you want.

## Keep incremental builds working

- Don't delete `dist` on every CI run unless you also throw away the `.tsbuildinfo` caches on purpose. Cache both together.
- Circular references aren't supported. If two packages need each other, that's a sign the package boundary is in the wrong place.

## Getting started

Read the TypeScript handbook page on project references. It's short. Then replace one huge `tsconfig` with a solution config plus two packages, and run `tsc -b --pretty`.

If the second build isn't faster (incremental), `composite` or `tsBuildInfoFile` is set wrong.

Slow type checking in a monorepo is a dependency graph problem. Project references are TypeScript's way of admitting that, and handling it.
