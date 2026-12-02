---
title: "Zanzibar: How Google Built One Authorization System for Everything"
slug: "google-zanzibar-global-authorization"
description: "Inside Zanzibar, the globally consistent authorization system that decides who can access what across Google Drive, Calendar, Photos, and Maps."
publishedAt: "2026-08-03"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - Security
  - Distributed Systems
sources:
  - title: "Zanzibar: Google's Consistent, Global Authorization System"
    author: "Ruoming Pang et al."
    publisher: "USENIX ATC 2019"
    url: "https://research.google"
---

Access control sounds simple, until you run it across dozens of products and billions of users, with permission relationships that get genuinely complicated.

Picture this, in Google Drive:

- a folder is shared with a **group**,
- that group contains a **subgroup**,
- one member also has an **individual share** on a single file inside that folder.

All of that has to resolve **correctly and consistently**, within **milliseconds**, on **every single access check**, globally. And it must **never** wrongly grant access, even briefly, during a permission change.

Left to grow organically, every product team at Google would have built its own authorization logic, with:

- its own bugs,
- its own consistency guarantees (or lack of them),
- its own way of representing something as basic as "is this user a member of this group?"

**Zanzibar**, described in the 2019 USENIX ATC paper *Zanzibar: Google's Consistent, Global Authorization System* (Ruoming Pang and colleagues), was built to be **the one authorization system** instead.

It serves access checks for Google Drive, Calendar, Photos, Maps, YouTube, and many other products.

## Relationship tuples: one data model for every kind of permission

Zanzibar's core abstraction is deceptively simple.

**Every permission relationship**, however complex the product's sharing model, is represented as a **relationship tuple**:

```
object#relation@user
```

In words: "this object has this relation to this user (or group)". For example:

- A **folder shared with a group** becomes a tuple.
- That **group's members** become more tuples.
- A **subfolder inheriting** its parent's permissions becomes a **rule** that refers to the parent's tuples, instead of needing its own copy.

**An access check becomes graph traversal** over these tuples. Does a path exist, connecting the requesting user to the requested permission on the requested object, perhaps through several layers of group membership and inheritance?

This **uniform representation** is what lets Zanzibar serve wildly different products' authorization models through **one** system.

- A **namespace configuration** for each product defines the relations and inheritance rules it needs.
- The tuple storage, indexing and check evaluation underneath are completely **shared**.

## "New enough" consistency, instead of always-latest

The hardest problem Zanzibar had to solve is a subtle consistency issue.

**When someone revokes access**, every later access check anywhere in the world must reflect that revocation **immediately**. There can't be a window where a stale check still says "access granted".

But requiring **every** check to read the absolute latest global state would be prohibitively slow at Zanzibar's volume.

Zanzibar's answer is a mechanism called **"zookies"**:

- A zookie is a token that lets a check say it needs to see a state **at least as recent as** some reference point.
- Callers get strong, **"new enough"** consistency exactly when the safety guarantee matters (right after a permission change).
- They don't pay that cost on every single check, globally.

## What broke as they scaled

**Per-product permission tables don't compose.** Drive shares a document with a Group that contains another Group. Calendar and Photos each reinvent "who can read". Per-product ACL tables don't compose.

Zanzibar stores relationship tuples, and answers "does user U have relation R on object O?" against a consistent-enough global snapshot, using the zookie model.

**What breaks authorization at Google's scale:**

- **graph depth** (nested groups),
- **hot objects** (a viral document),
- the **latency target** for a check that runs on every request.

**"New enough" is a product decision.** A check can be slightly stale, so the system stays fast.

But a caller who **just wrote** an ACL can pass a zookie, so their check isn't evaluated against a snapshot from before their own write.

Teams that demand linearizable checks on every read pay for it in **tail latency**.

**Namespace configuration is a programming language.** The object types, relations and rewrite rules are a programming language. A bad rewrite can make checks explode into millions of edges.

**OpenFGA** and **SpiceDB** are public implementations of the idea. They aren't Zanzibar's fleet.

## The same idea for a smaller team

- Build a central **`can(user, relation, object)`** service, with tuples in Postgres, and a cache.
- Represent **groups as tuples** too.
- Return a **token** after ACL writes, for read-your-writes.
- Only flatten nested groups to a depth you can bound.

Once you have three products, stop putting authorization logic in every microservice's `if` statements.

## What to take away

- Centralizing authorization in one shared system, instead of letting each product or service implement its own, eliminates a whole class of inconsistent-permission bugs and security gaps.
- A uniform relationship-graph model (object, relation, subject) can represent surprisingly varied permission schemes (direct sharing, group membership, inheritance) through one mechanism.
- Distinguish checks that need strict, just-happened consistency (right after a revocation) from checks that can tolerate slightly stale reads. Treating every check as needing the strictest guarantee is usually unnecessary, and expensive.
- Make your authorization data model extensible per product (Zanzibar's namespace configs), instead of hard-coding one product's sharing semantics into the core.
- Treat authorization as shared infrastructure early, even at moderate scale. Retrofitting consistent access control after every team has built its own is far more painful than starting centralized.
