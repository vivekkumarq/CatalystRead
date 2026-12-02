---
title: "Liquid: Designing a Template Language Safe Enough for Untrusted Themes"
slug: "shopify-liquid-template-language-safe-untrusted-themes"
description: "How Shopify built the Liquid templating language to safely run code written by outside theme developers on shared production servers."
publishedAt: "2026-04-30"
updatedAt: "2026-09-16"
category: "Shopify"
tags:
  - Engineering at Scale
  - Shopify
  - Security
  - Language Design
sources:
  - title: "Shopify Engineering Blog"
    publisher: "Shopify"
    url: "https://shopify.engineering"
---

Every Shopify storefront is rendered from a **theme**.

Themes are written by **tens of thousands of independent developers**, most of whom Shopify has never vetted, and never will review line by line.

Those templates **run directly on Shopify's servers**, rendering live storefronts for real merchants.

That's an unusual security posture. The platform must let **arbitrary outsiders** write logic that executes on **shared production infrastructure**, without any single theme being able to:

- **read another merchant's data**,
- **exhaust shared resources**,
- **execute arbitrary server-side code**.

Shopify's answer, from the platform's earliest days, was to design its **own template language**, **Liquid**, instead of exposing **Ruby** itself to theme authors.

## The threat model: untrusted templates, at scale

Handing theme developers a **general-purpose scripting language** would have handed them the ability to:

- **open sockets**,
- **read the filesystem**,
- **query arbitrary parts of the database**.

A template that just needs to render "Hello, {{ customer.name }}" should **never** be able to do any of that.

**Liquid has a strict boundary.**

- Templates can only read data **deliberately exposed** to them by the application, through objects Shopify calls **"drops"**.
- There's **no path** to arbitrary code execution, file I/O, or network access.

**The language simply has no syntax for those operations.**

**Safety isn't a runtime check** bolted on afterwards. It's a property of **what the grammar can even express**.

```liquid
{% if product.available %}
  <button>Add to cart — {{ product.price | money }}</button>
{% else %}
  <button disabled>Sold out</button>
{% endif %}
```

## A deliberately restricted surface

Liquid gives theme authors:

- **variables**,
- **filters** (like `money` or `upcase`),
- **conditionals**,
- **loops**.

That's enough expressiveness to build a genuinely sophisticated storefront.

But **every data access** goes through **drop objects**, which the core application **controls explicitly**.

A theme **can't** reach into an ActiveRecord model and pull an arbitrary column. It can only see what the surrounding Rails code **chose to expose** in that specific context.

**The restriction protects performance too.** Liquid **can't** make its own database calls, or open its own connections.

So a **runaway**, or badly written, theme **can't easily take down shared infrastructure**, the way an unrestricted scripting language could.

## Liquid outgrowing Shopify

Shopify **open-sourced** Liquid.

Its design (**safe, embeddable, restricted by construction**) made it a natural fit anywhere a system needs to let **untrusted authors** write templates.

It's used well beyond Shopify's storefronts, including in **static site generators**, and other publishing tools that render **user-authored** content on the server.

That afterlife strongly endorses the original constraint. A language built to be safe for **one** untrusted-input problem **generalizes well** to other problems of the same shape.

## How "safe" templating goes wrong

Liquid's lesson: **a language whose grammar can't express the dangerous operations**, used for untrusted themes on shared servers.

Mid-size platforms (marketplaces, email builders, report designers) **still** hand users **JavaScript**, or full **ERB**, and then try to **sandbox** it.

Borrow instead:

- a **template language**, or a **strict subset**,
- data access **mediated through drops**,
- **caps** on loop iterations, and on render time.

**Safe but expensive.** A theme that's **"safe"**, but still **expensive**:

- nested loops over **all products**,
- **recursive** snippets,
- filters that allocate **huge strings**,

starving **neighbouring shops**. **Safety is also noisy-neighbour control.**

**"Just a little" escape hatch.** Adding one **"just a little"** escape hatch, like a filter that **fetches over HTTP**, or a way to **eval**, **undoes the grammar bet**.

Treat the surface as an **API**, with a **changelog**.

**Removing data breaks old themes.** **Theme upgrades** that assume new drop fields will **break old themes**, if you remove data. **Deprecate slowly.**

**XSS is still possible.** **XSS is still possible** in a safe language, if you mark strings as HTML **too eagerly**. **Auto-escape by default.**

**A homemade parser.** Shopify could staff Liquid **as a product**. If you can't, prefer an **existing sandboxed templating library**, rather than a homemade parser that will have **one security hole**.

**Audit every new filter** like a new public API. For attackers, **it is one**.

## What to take away

- When a system must run code written by parties you don't trust, prefer a purpose-built restricted language over sandboxing a general-purpose one. It's far easier to reason about what a grammar can't express than to police what a full interpreter can do.
- Mediate all data access through explicit, application-controlled objects, instead of exposing your data layer directly to untrusted code.
- Treat "can't make its own I/O calls" as both a security property and a stability property. It protects shared infrastructure from any one badly written client.
- A well-designed restricted-purpose tool can live well beyond its original use. Don't assume safety-first design trades away generality.
