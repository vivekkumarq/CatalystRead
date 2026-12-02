---
title: "Branded Types: Nominal Identity in a Structural Type System"
slug: "branded-types-nominal-typing-in-typescript"
description: "How to stop mixing user IDs and order IDs, when brands beat extra classes, and the limits of compile-time branding at runtime."
publishedAt: "2026-08-14"
updatedAt: "2026-09-16"
category: "TypeScript"
tags:
  - TypeScript
  - Type System
  - API Design
  - Safety
---

TypeScript compares types by their **shape**, not their **name**. If two type aliases are both `string`, TypeScript sees them as the same type. So a function that expects a user ID will happily accept an order ID. That's convenient, right up until it causes a production incident.

**Branded types** (also called opaque types or nominal wrappers) bring back a difference the compiler can check, without creating a class instance at runtime. Think of a brand as an invisible label stuck on a string: at runtime it's still just a string, but the compiler can read the label.

## A brand that is still a string after compiling

The usual pattern combines a primitive with a unique tag:

```typescript
declare const UserIdBrand: unique symbol;
export type UserId = string & { readonly [UserIdBrand]: "UserId" };

declare const OrderIdBrand: unique symbol;
export type OrderId = string & { readonly [OrderIdBrand]: "OrderId" };

export function asUserId(raw: string): UserId {
  if (!raw) throw new Error("empty user id");
  return raw as UserId;
}

function fetchUser(id: UserId) { /* ... */ }

const order = "ord_123" as OrderId;
// fetchUser(order) // error: OrderId is not assignable to UserId
```

The `unique symbol` matters. If you use a shared string tag like `{ __brand: "id" }`, two brands with the same property type become compatible again and start mixing.

Put the validation in the constructor function (`asUserId`), not at every place the ID is used. The type is a promise that *someone* already checked the format. If you just cast at the edge of a JSON parse without checking anything, the brand is only for show.

## Where brands are worth it

- IDs for different kinds of things, like users and orders.
- Secrets that must never be logged (`SecretString`).
- Units, like `Cents` versus `Dollars`, where mixing them up is a billing bug.
- Sanitized HTML versus raw strings.

Where they aren't: wrapping every field of every data object. You'll fight every library that expects a plain `string`, and end up casting your way back to unsafety.

## At runtime, it's still just a string

After compiling, `UserId` is a plain string. `JSON.stringify`, Redis and Postgres won't keep the brand. So:

- **At the boundaries** (HTTP handlers, queue consumers), parse the raw value and brand it.
- **Inside**, functions can trust that the check already happened.

Libraries like `zod` can produce branded types straight from a schema, so the parse function is the only place a cast happens. A schema plus a brand is stronger than a brand alone, because invalid strings never get into the typed parts of your code.

If a junior engineer can't tell why there are two string aliases, the brand is doing real work. It captures a difference in your domain that code reviews used to catch only by luck.

## Example

`transfer(from: AccountId, to: AccountId, amount: Cents)` should never accept a user ID or a dollar amount with decimals. Define `Cents` as a branded whole number and parse it at the HTTP boundary:

```typescript
function asCents(n: number): Cents {
  if (!Number.isInteger(n) || n < 0) throw new Error("cents");
  return n as Cents;
}
```

The payoff is a test showing that `transfer(userId, accountId, 10.5)` doesn't compile. At runtime, a Fastify `preValidation` hook runs `asAccountId` on the route parameters, so the ledger code inside never sees raw strings.

For secrets, you can define `type Redacted = string & { readonly [SecretBrand]: "redacted" }` plus a `toLog(): string` helper that returns `***`. That stops accidental leaks in `console.log`, as long as you only log through that helper. The brand itself won't stop someone calling `String(secret)`.

## Common mistakes

- **Casting unparsed data.** Writing `as UserId` on a string straight from JSON or a URL brings the bug right back.
- **Shared cast helpers.** Two packages each define their own `UserId` with their own `unique symbol`. They're incompatible, which is good, until someone adds a shared helper that uses `as any`.
- **Generics that erase the brand.** A generic `id: T` where `T extends string` accepts both brands, losing the difference.
- **Trusting brands after a round trip.** `structuredClone` and `JSON.parse` return plain strings. The brand is gone, but the code still trusts it.
- **Branding everything.** Separate `FirstName` and `LastName` brands turn every mapping function into a pile of casts, and people stop trusting the compiler.

The root mistake is a brand with no real constructor. Parse at the edge. Don't just assert.

## When not to use brands

- If the values already have different types (`number` versus `string`), you don't need a brand.
- If you need runtime methods or to check identity with `instanceof`, use a class or a wrapper with a private constructor.
- To validate nested payloads, use a schema library, optionally one that outputs brands.
- Don't brand IDs in a codebase that builds SQL by gluing strings together. Fix the query layer first.
- If a third-party SDK needs a plain `string`, keep the brand inside your own module and unwrap it once, at the SDK call, with a comment marking it as a boundary.
- If your whole app only has one kind of ID, there's nothing to mix up.

Use brands to stop mixing up identifiers that people actually mix up, especially where a mix-up could cost money or expose someone else's data.

## Checklist

- Brands use `unique symbol`, not a shared `{ __brand: string }`.
- Values are parsed and branded at HTTP and queue boundaries. No `as Brand` on raw JSON.
- Runtime checks live in the constructor function. Code inside trusts the type.
- Brands are kept for mix-ups that cost money or safety, not every data field.
