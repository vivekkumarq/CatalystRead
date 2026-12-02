---
title: "Wardley Mapping for Platform Bets: Evolution, Not a SWOT with Arrows"
slug: "wardley-mapping-for-platform-bets"
description: "Simon Wardley's value chain plus evolution axis: genesis to commodity, and why you should not custom-build a commodity CI."
publishedAt: "2026-09-04"
category: "Software Engineering"
tags:
  - Software Engineering
  - Strategy
  - Wardley Maps
  - Platform
sources:
  - title: "Wardley Maps"
    author: "Simon Wardley"
    publisher: "medium.com/wardleymaps"
    url: "https://medium.com/wardleymaps"
  - title: "Wardley Mapping"
    publisher: "Learn Wardley Mapping"
    url: "https://learnwardleymapping.com/"
---

A strategy deck that lists "AI" and "Kubernetes" as strengths isn't a map.

A **Wardley Map**, created by Simon Wardley, has three parts:

- **User need** at the top.
- A **value chain** of components below it, showing what depends on what.
- An **evolution** axis running left to right: genesis (brand new), then custom-built, then product, then commodity.

Components move to the right over time, as the market matures.

The point of a **platform bet** is to notice when you're *custom-building* something the market already treats as a product or commodity. Or the reverse: treating a genuinely new advantage as if you could just buy it.

## How to draw one in an afternoon

1. **Anchor on a user.** Who is it: an internal developer, or an end customer?
2. **Name the need.** For example: "ship a service with observability".
3. **List the components** that need depends on: CI, clusters, golden images, secrets and the actual product code.
4. **Place each component on the evolution axis.**

For example, if GitHub Actions does the job, your CI is **product or commodity**. If you run a unique, regulated pipeline, it may sit further left, and that's a **cost** you're carrying.

Invisible components, like electricity or AWS itself, sit near commodity.

```text
Need: Deploy service
  App  (custom)
  Golden path (custom → product if you productize it)
  Kubernetes (product)
  Compute (commodity)
```

Two ideas from Wardley help when reading a map:

- **Climatic patterns** are things that happen whatever you do. Everything evolves, and inertia (old contracts, existing skills) slows you down.
- **Doctrine** is good practice. For example: use standard components wherever they're already commodity.

## Making platform bets

- **Build a paved road** when many teams keep duplicating the same custom work.
- **Don't build a private cloud** that clones EC2, unless you have a reason that survives the map, like an air-gapped environment, or cost at truly enormous scale.
- **Buy observability** if it's already a product. **Build the glue** to your own domain if that glue is still custom.

Maps are wrong, but they're *less wrong* than a SWOT analysis. Redraw them every quarter.

Arguing about where something sits ("is our feature store genesis or product?") isn't a distraction. That argument *is* the strategy conversation.

## Common pitfalls

- Putting everything in the middle of the axis.
- Mapping your org chart instead of your components.
- Treating the map as a wall poster nobody ever updates.

## Getting started

Read Wardley's introductory chapters (his book is free to read on Medium). Then map "how a feature gets to production" together with three engineers.

If your CI sits at genesis while the rest of the industry treats it as commodity, you've found a bet: migrate, or justify the custom build with a constraint that's still true.

The evolution axis is where the insight comes from. Boxes without that axis are just a whiteboard doodle.
