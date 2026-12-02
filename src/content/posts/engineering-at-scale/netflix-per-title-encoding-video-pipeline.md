---
title: "Per-Title Encoding: Why Netflix Stopped Using One Bitrate Ladder for Everything"
slug: "netflix-per-title-encoding-video-pipeline"
description: "How Netflix rebuilt its video encoding pipeline around per-title complexity analysis and the VMAF quality metric to cut bandwidth without hurting quality."
publishedAt: "2025-11-18"
updatedAt: "2026-09-16"
category: "Netflix"
tags:
  - Engineering at Scale
  - Netflix
  - Video Encoding
  - Streaming
sources:
  - title: "Netflix Technology Blog"
    publisher: "Netflix"
    url: "https://netflixtechblog.com"
  - title: "Toward A Practical Perceptual Video Quality Metric"
    author: "Zhi Li et al."
    publisher: "Netflix Technology Blog"
    url: "https://netflixtechblog.com"
---

For years, Netflix encoded every piece of video into **the same fixed set** of resolution-and-bitrate pairs: the same **"bitrate ladder"** for everything.

It didn't matter whether the source was:

- a **dialogue-heavy drama**, with mostly static shots, or
- a **fast-cutting action movie**, full of motion and detail.

That was simple to operate. But it treated a **cartoon** with flat colours and simple motion exactly like a **grain-heavy, high-motion** film, even though the cartoon needs a **fraction of the bits** to look just as good.

Around 2015, Netflix's encoding team set out to fix that with **per-title encoding**.

## Complexity varies more than the ladder assumed

The core insight: **different content has wildly different encoding complexity**.

A single fixed ladder is either:

- **wasteful** for simple content, or
- **insufficient** for complex content.

It **can't be right for both**.

**Per-title encoding:**

1. runs a **complexity analysis** on each title, individually,
2. **tests** several resolution-and-bitrate combinations,
3. **measures** the resulting quality,
4. builds a **custom bitrate ladder** for that specific title.

A simple animated show might top out its best-quality tier at a **meaningfully lower** bitrate than a live-action blockbuster. That frees bits that would otherwise be wasted encoding detail nobody could perceive.

**Automation was essential.** At Netflix's catalogue scale, the analysis itself had to be **automated**, and cheap to run repeatedly.

Encoding decisions that make sense for a hand-tuned boutique encode don't scale to **thousands of titles**, each with several encode profiles for different devices and network conditions.

## VMAF: measuring quality the way people perceive it

None of this works without a **reliable way to measure "does this actually look good?"**.

Traditional objective metrics, like **PSNR**, don't correlate well with **human perception**.

Netflix, working with researchers including a team at the **University of Southern California**, developed **VMAF** (Video Multi-Method Assessment Fusion):

- a **perceptual** video-quality metric,
- combining **several** quality-assessment approaches,
- **calibrated against real human ratings**.

VMAF became the **yardstick** Netflix's encoding pipeline optimizes against.

Netflix **open-sourced** it, and it became a broadly adopted **industry benchmark**, far beyond Netflix.

**Measurement made optimization possible.** A **trustworthy, automatable** quality metric is what made per-title (and later per-shot) optimization tractable at all.

Without it, "did this encode actually look better?" would have stayed a **subjective, manual** judgement that couldn't scale.

## From per-title to per-shot

Per-title encoding was itself a **stepping stone**.

Netflix later pushed the same idea to a **finer grain**: **per-shot** (or per-chunk) encoding.

Even within one title, **different scenes** get their own optimized encoding parameters. A quiet dialogue scene and an explosive action sequence in the same film can have very different complexity.

That granularity squeezed out **further bitrate savings** that a title-level average couldn't capture. The cost was a **much more complex** encoding pipeline to manage and orchestrate, across a catalogue at Netflix's scale.

**The broader pattern** is one Netflix repeated elsewhere: **replace a one-size-fits-all default with a data-driven, per-instance decision**, once you have both the **analysis tooling** and the **measurement framework** to justify the added complexity.

## What a mid-size team can borrow

Per-title encoding spends **more bits on complex scenes**, and **fewer on easy ones**, instead of one ladder for every movie.

A lighter version for mid-size teams:

- a **few content classes** (animation, talking heads, sports), each with its **own ladder**,
- a quality metric, such as **VMAF**, on a **sample of frames**,
- **no** full shot-level optimizer.

The win is **bandwidth**, and a **better picture at the same bitrate**, which also reduces **CDN bills**.

If you only have **one encoder preset** today, classifying titles into **two ladders** is most of the Netflix idea, at a price a media team can operate.

## How encoding pipelines go wrong

**An encode farm that can't keep up.** An encode farm that **can't keep up** with a catalogue dump.

- New titles publish with a **temporary** ladder.
- Clients **cache the ugly version**.

The fix:

- **immutable, versioned** encodes,
- a **manifest** that can retarget to a better ladder later.

**Silently overwriting object keys** is how you **poison caches**.

**Device compatibility.** A fancy codec saves money **in theory**, and fails on **older TVs** in practice. Always keep a **compatibility rung** on the ladder.

**Automatic QC misses things.** **Per-title complicates quality control.** Automatic quality scores can pass a **dark scene** that humans reject. Borrow a **sampling review** for premium titles.

**Storage multiplies.** **Parallel ladders multiply storage.** Delete superseded encodes, using **reference counts** from the packager.

## What to take away

- Question fixed, one-size-fits-all configuration defaults. They're usually calibrated for an average case that doesn't exist in your real data.
- Invest in a measurement framework you trust before investing in optimization. Without it, you can't tell whether a change actually helped.
- Prefer perceptual, or outcome-based, metrics over easy-to-compute proxies that don't match what users actually experience.
- Start optimizing at a coarse grain you can manage operationally, then push towards finer granularity once the coarse version proves its value.
