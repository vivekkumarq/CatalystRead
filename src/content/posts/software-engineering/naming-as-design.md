---
title: "Naming as Design, Not Decoration"
slug: "naming-as-design"
description: "A name is a promise about behavior, cost, and side effects, bad names mislead quietly, and that cost compounds across every reader."
publishedAt: "2025-10-20"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Software Engineering
  - Clean Code
  - Code Quality
  - Software Architecture
---

A name is the smallest piece of API design in a codebase, and it's the one every single caller has to read.

Bad names don't just look untidy. They actively mislead. And misleading names probably cost more debugging time overall than almost any other code smell, because the cost is paid quietly, one confused reader at a time. It never shows up as a single incident you can trace.

## A name is a promise

`getUser(id)` promises a lookup: cheap, with no side effects, safe to call again and again. If it actually *creates* a user when one doesn't exist, every caller who trusted the name has inherited a bug they couldn't see coming from the call site.

```java
// The name lies about what happens
public User getUser(String id) {
    User user = repository.findById(id);
    if (user == null) {
        user = createDefaultUser(id);  // surprise: this is a write
    }
    return user;
}
```

The fix isn't a comment explaining the surprise. It's a name that doesn't need one: `getOrCreateUser(id)`.

The rule underneath: **a name should make a function's side effects, cost and failure behaviour predictable without reading its code.** If a reader has to open the function to know whether it's safe to call in a loop, the name has already failed.

## Matching pairs signal intent

Operations that come in pairs should *read* as pairs:

- `open` / `close`
- `add` / `remove`
- `lock` / `unlock`

Not `open` / `terminate`, or `add` / `discard`. Mismatched names force every reader to check whether `discard` really undoes `add`, or does something subtly different.

That sounds pedantic, until a codebase has both `deleteUser` (a hard delete) and `removeUser` (a soft delete that just sets a flag), and nobody except the original author can tell which is which without opening both.

## Precise beats short, and short beats clever

Words like `data`, `info`, `manager`, `helper` and `handler` mean everything, and so they mean nothing.

A `UserManager` could do anything from validation to saving to sending emails, and the name gives no clue which. The fix is usually mechanical: replace the vague noun with what the thing actually *does*. `UserManager` becomes `UserRegistrationService` or `UserRepository`, depending on what's inside. Often the split reveals that the class was doing two unrelated jobs, which the vague name had been hiding.

At the other extreme, `numberOfActiveUsersInCurrentBillingPeriod` is precise but hard to read at a glance. Aim for **the shortest name that's still unambiguous in its scope**. A loop variable called `i` is fine in a five-line loop, and a liability in a fifty-line one. The size of the scope decides how much a name needs to say.

## Renaming is cheap. Living with a bad name isn't.

Modern IDEs make renaming a safe, mechanical refactor. The real cost of a bad name isn't fixing it. It's the interest paid by everyone who reads it before someone finally does.

Treat "this name doesn't say what it does" as worth a PR comment, just like a bug. That's the cultural shift that keeps names honest. A naming convention document nobody rereads after onboarding won't do it. A team willing to say "this promise doesn't match what's inside" will.

## Examples

- `chargeCard`, `processPayment` and `handleData` tell you very different amounts about what happens.
- Name modules after the domain (`invoice`), not the pattern (`manager`).
- Do a rename-only PR once the domain model has settled.
- Keep a glossary in the README for domain terms like `Leg` versus `Slice`.
- Avoid `Util`, `Helper` and `Manager` unless you can say exactly what it manages.
- A name that encodes a lie, like a `TemporaryCache` that's really the source of truth, deserves a ticket.

## Common mistakes

- Hungarian notation in 2026.
- Names that repeat types TypeScript already knows.
- Joke names in production code.
- Mixing synonyms: `user`, `account` and `customer` for the same thing.
- Renaming something without updating the logs and metrics that use the old name.
- Abbreviations nobody else understands.
- `data2`.
- Names like `data2` and `ManagerImpl` that hide the fact the method charges a card.
- Bikeshedding a rename PR while the actual rule the code enforces has no name at all.

The root mistake is names that don't describe the contract. Name things after the domain event and how they can fail, and code reviews get shorter.

## When not to bother

- A 20-minute spike.
- A throwaway script.
- Mass renames that break `git blame` for no gain in meaning can wait.
- If the domain is still unsettled, a slightly wrong name plus a comment beats renaming every week.
- Generated code should keep its generated names.
- Skip poetry.
- Renaming won't fix a wrong abstraction.
- Don't spend a week debating synonyms.

Rename when the wrong word has actually caused a bug, or clearly will.
