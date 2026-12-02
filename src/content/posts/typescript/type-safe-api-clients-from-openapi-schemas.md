---
title: "Building Type-Safe API Clients From OpenAPI Schemas"
slug: "type-safe-api-clients-from-openapi-schemas"
description: "Stop hand-maintaining API interfaces that drift from the backend, generate them from OpenAPI and turn breaking changes into compile errors."
publishedAt: "2026-02-22"
updatedAt: "2026-09-16"
category: "TypeScript"
tags:
  - TypeScript
  - API Design
  - OpenAPI
  - Type Safety
---

Every team that hand-writes TypeScript interfaces for a backend API eventually hits the same problem. The backend adds a field, renames one or makes one nullable, and the frontend interface quietly goes out of date. Nothing breaks at compile time, because nothing connects the two.

Better discipline won't fix this. Removing the manual step will. Generate the types straight from the API's own description.

## Generate types from the source of truth

**OpenAPI** is a standard format for describing an HTTP API: every path, method, request and response. If your backend publishes an OpenAPI spec, a tool like `openapi-typescript` can turn it into a single `.d.ts` file. That file describes every path, request body and response shape, keyed by the exact route strings from the spec:

```typescript
// generated: schema.d.ts (excerpt)
export interface paths {
  "/users/{id}": {
    get: {
      parameters: { path: { id: string } };
      responses: {
        200: { content: { "application/json": components["schemas"]["User"] } };
        404: { content: { "application/json": { message: string } } };
      };
    };
  };
}
```

Run the generator in CI whenever the spec changes. Commit the generated file, or fetch it at build time. Then your types are never more than one regeneration behind reality. That's very different from hand-written interfaces, because there's no human step where things can quietly drift.

## Generated types and runtime validation solve different problems

Generated types tell TypeScript what a response *should* look like according to the contract. They don't check what actually arrives over the network. A backend bug, an old version still deployed, or a third-party API can still send something that doesn't match, and generated types won't catch it at runtime.

Clients built on runtime validation, with something like `zod`, solve a different problem. They parse and check the real response, and infer the TypeScript type from the validation schema, so you get both. The cost: you maintain the schema yourself (or generate a zod schema from OpenAPI too, which is more fragile), and you pay a parsing cost on every response.

A practical mix:

- Use OpenAPI-generated types for internal, well-controlled services where you trust the contract.
- Add runtime validation at the boundaries where a mismatch would be dangerous: payment data, anything users see directly, and third-party APIs whose deploys you don't control.

## A typed fetch wrapper built on the generated types

The generated `paths` type is a map you can build a wrapper function around. Callers then get autocomplete on valid routes, and correct types for both request and response, without anyone writing a function per endpoint:

```typescript
import type { paths } from "./schema";

type GetPaths = { [K in keyof paths]: paths[K] extends { get: unknown } ? K : never }[keyof paths];

async function apiGet<Path extends GetPaths>(
  path: Path,
  params: paths[Path]["get"]["parameters"]["path"]
): Promise<paths[Path]["get"]["responses"][200]["content"]["application/json"]> {
  const resolved = path.replace(/\{(\w+)\}/g, (_, key) => String((params as Record<string, string>)[key]));
  const res = await fetch(resolved);
  if (!res.ok) throw new Error(`Request to ${path} failed: ${res.status}`);
  return res.json();
}

const user = await apiGet("/users/{id}", { id: "42" });
// user is typed as components["schemas"]["User"] — no manual interface written
```

## Breaking changes become compile errors

The real payoff comes months later, when the backend team renames a field or removes an endpoint. Regenerate the types and run `tsc`. Every place that depends on the old shape now fails to compile, in your editor, before a pull request, not in production after a customer reports it.

That's the whole point: a whole category of integration bugs moves from runtime, where they're expensive and embarrassing, to compile time, where they're a five-minute fix with an error pointing exactly at the problem.

## A real way this goes wrong

- A client is generated once and committed. Then the server adds a required field, but CI never regenerates, so the client still compiles and the requests fail with 400 errors at runtime.
- `any` sneaks in through a loosely typed `additionalProperties` in the spec.

The root mistake is having types without a pipeline. Generate in CI, fail the build when the spec and the generated file disagree, and treat `additionalProperties` as `unknown`, not `any`.

## When not to bother

- For a single internal endpoint, this is overkill.
- It won't make an untyped backend typed. You need a real spec first.
- Never edit generated files by hand.

Use it when the spec is the contract and CI owns generating the client.
