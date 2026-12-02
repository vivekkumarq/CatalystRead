---
title: "H3: How Uber Solved Geospatial Indexing With Hexagons"
slug: "uber-h3-hexagonal-indexing-for-dispatch"
description: "Why Uber built a hexagonal hierarchical grid system to power surge pricing, ETAs, and driver-rider matching, and open sourced it as H3."
publishedAt: "2025-07-08"
updatedAt: "2026-09-16"
category: "Uber"
tags:
  - Engineering at Scale
  - Uber
  - Geospatial
  - Algorithms
sources:
  - title: "H3: Uber's Hexagonal Hierarchical Spatial Index"
    publisher: "Uber Engineering Blog"
    url: "https://www.uber.com/blog/engineering/"
---

At the centre of Uber's business is a **marketplace problem**:

- **match** riders who want a car with **nearby** drivers,
- **price** that match fairly, given current **supply and demand**,
- do it **continuously**, in **every city** Uber operates in.

All of that depends on answering **spatial questions fast**:

- **which drivers** are near this pickup point?
- how is **demand distributed** across a neighbourhood?
- where should **surge pricing boundaries** fall?

At Uber's volume, **brute-force distance calculations** are impractical.

So Uber needed a way to **divide the map into indexable regions** that could be **queried, aggregated and compared** cheaply.

## Why squares and geohashes fell short

Early approaches at Uber, like many geospatial systems, used **square or rectangular grid cells**: **geohashes**, or **quadtree**-style indices (similar in spirit to Google's **S2** library).

They work. But square cells have an **awkward geometric property**: **not all neighbours are the same distance away**.

- A cell sharing an **edge** with its neighbour is **closer** than one sharing only a **corner**.
- That **distorts distance-based calculations**.
- Anything derived from adjacency (like a **surge pricing boundary**) looks **blocky and unnatural**, instead of reflecting the **real demand pattern**.

## Hexagons and the H3 grid

Uber's answer was **H3**: a **hierarchical hexagonal grid** system.

**Hexagons have equal neighbours.** **Every cell has six neighbours**, and all six are (very close to) **the same distance** from the centre.

That uniformity makes **distance-based aggregation**, **smoothing** and **visualization** much more natural.

A heatmap of driver density, or a surge multiplier, drawn on hexagons **follows the real geographic gradient**, not an artifact of the grid shape.

**H3 is hierarchical.**

- It defines roughly **fifteen resolutions**, from **huge cells** covering large regions down to cells **a few metres** across.
- Cells at one resolution **nest cleanly** into cells of a coarser resolution.

So Uber's systems can **trade precision for aggregation speed** depending on the task, using the **same index**:

- **fine** resolution to match a specific rider with nearby drivers,
- **coarse** resolution for **city-wide demand forecasting**,

instead of maintaining **separate systems**.

**The twelve pentagons.** One geometric wrinkle is **unavoidable on a sphere**: you **can't tile a sphere entirely with hexagons**.

H3 handles this with **exactly twelve pentagon cells** at fixed locations, placed deliberately **away from populated areas** where possible. So the vast majority of real-world queries **never touch them**.

**Where Uber uses H3:**

- **dynamic pricing**,
- **ETA estimation**,
- **driver positioning** and **heatmaps**,
- **spatial feature engineering** for ML models that need to bucket location data.

**Open source.** Uber **open-sourced H3 in 2018**. It's since been adopted far beyond ride-hailing, in **geospatial analytics**, **logistics** and **mapping** tools at other companies.

## How hexagonal indexing goes wrong

H3 tiles the earth, so dispatch can **expand in rings** from a rider, instead of fighting polar maths and geohash edge cases.

**Mixing resolutions.** **Mixing resolutions** in one index. Or using a resolution:

- **so fine** that a city becomes **millions of cells**, or
- **so coarse** that a **river-separated** neighbourhood looks **adjacent**.

A mid-size version: **one resolution per product question**, plus a **documented parent/child mapping**.

**Rings aren't circles.** **Hexagon neighbours aren't a circle.** A naive "**k-ring**" search still has **shape quirks** at city scale. **Test on rivers, airports and grid-plan cities.**

**Inconsistent storage formats.** **Storing H3 indexes inconsistently**, as **strings** in some services and **integers** in others, **breaks joins**.

**Library version drift.** **Pin the library version.** An algorithm change between versions is a **silent dispatch bug**.

**Location privacy.** **Precise hexagons at high resolution are location data.** Retention and access must follow your **GPS data policy**.

**Unbounded ring searches.** Dispatch that **keeps expanding rings** until it finds N drivers can **scan the whole city** during a supply drought. **Cap the ring**, and **fall back**.

**Hexes as legal boundaries.** **Don't use H3 as a political or legal boundary.** Hexagons **will cut a street**. Overlay **real polygons** for no-pickup zones.

**Do you need H3?** If your marketplace is **one city**, a **simple grid** may be enough.

Use H3 when you have **many cities**, and need to **share libraries** across them.

**Look at it on a map.** **Visualize the cells on a map** in staging. You'll catch an **off-by-one resolution** much faster than in a SQL review.

## What to take away

- Choose data structures that match your domain's real geometry, not just what's most familiar. A grid's shape has real effects on derived calculations like distance and smoothing.
- Hierarchical indexing lets one system serve both fine-grained and coarse-grained queries just by choosing a resolution, instead of maintaining separate systems for each.
- Accept known, documented edge cases (like H3's twelve pentagons), instead of chasing a perfect solution the underlying geometry doesn't allow.
- Open-sourcing an internal tool that solves a genuinely general problem can build goodwill, and attract outside contributions and hardening you wouldn't get keeping it private.
