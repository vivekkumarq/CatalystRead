---
title: "Airbnb's Two-Year React Native Experiment, and Why It Ended"
slug: "airbnb-react-native-two-year-sunset"
description: "Airbnb adopted React Native to unify mobile development across iOS and Android, then spent two years learning why it decided to sunset the experiment."
publishedAt: "2025-07-18"
updatedAt: "2026-09-16"
category: "Airbnb"
tags:
  - Engineering at Scale
  - Airbnb
  - Mobile
  - React Native
sources:
  - title: "Sunsetting React Native"
    author: "Gabriel Peal"
    publisher: "Airbnb Engineering & Data Science"
    url: "https://medium.com/airbnb-engineering"
---

Maintaining separate native codebases for iOS and Android is expensive. Every feature is built twice, by two teams with different skills, and the two versions often drift apart in subtle ways.

**React Native** promised a way out:

- write the UI logic once, in JavaScript,
- render it with genuinely native components on both platforms,
- let one team ship features to both apps at once.

Airbnb adopted it seriously, and invested real engineering effort to make it work at their scale. After about two years, they made the unusual choice to explain, publicly and frankly, why they were moving away from it.

## The appeal, and the original bet

Airbnb's stated reason for adopting React Native was to **consolidate mobile development**. One set of engineers, instead of three separate platform teams, could build a feature for iOS, Android and web, with more shared logic and less duplicated work.

This wasn't a small experiment. Airbnb built significant infrastructure around React Native, including tooling to let JavaScript and native code work together cleanly inside the existing native apps. A full rewrite of large native codebases wasn't realistic.

## Where the bet stopped paying off

The friction Airbnb described fell into a few recurring groups:

- **Debugging across the bridge was harder.** A bug could come from the JavaScript layer, the native layer, or the bridge between them. That's harder than debugging a purely native or purely JavaScript stack.
- **Keeping up with upstream took dedicated experts.** React Native changed quickly, and tracking it needed platform specialists, competing for the same engineers who were meant to be shipping product features.
- **Native engineers didn't always want to write JavaScript.** People hired specifically for iOS or Android development didn't always want to spend their time in JavaScript. That caused staffing and morale friction a purely technical assessment wouldn't have predicted.

None of this was framed as React Native being fundamentally broken. It was framed as the **total cost** (including organizational and hiring costs) outweighing the productivity gains, at Airbnb's particular scale and team structure.

## A public postmortem, not a quiet reversal

What set Airbnb's exit apart was how openly it was documented.

Instead of quietly reverting and letting outsiders guess why, Airbnb engineer Gabriel Peal wrote a detailed, multi-part account. It walked through what worked, what didn't, and the reasoning behind dropping the framework in favour of native development on each platform.

That honesty made it one of the most-cited cross-platform mobile case studies in the industry. Not because Airbnb's conclusion was universally right, but because the reasoning was concrete, and specific to their situation, rather than a general verdict on the technology.

## What broke as they scaled

Airbnb's React Native screens didn't live in a fresh app. They were **nested inside mature native apps**. So every navigation event, shared element and deep link could cross the bridge.

The bridge of that era was **asynchronous**, and copied serialized data between JavaScript and native code. Long lists, maps and transition-heavy booking flows magnified that cost.

Engineers ended up writing **native modules** to escape the bridge. That brought back the dual-stack maintenance React Native was supposed to remove, now with a third language in the middle.

**Startup time and app size became product metrics**, not just engineering pride. A second JavaScript runtime, plus the native infrastructure to host it, competed with the cold-start budget, especially on Android.

Airbnb also hit the **"who owns the upgrade?"** problem. React Native's releases moved fast. Pinning an old version to keep a custom native integration working meant maintaining a private fork. For a few screens, that's survivable. Across many product surfaces, it becomes a whole platform team whose only job is rebasing.

Peal's write-up also stressed **people**:

- Native specialists measured quality in platform terms (Instruments, systrace, the subtleties of App Store review).
- JavaScript-first engineers measured iteration speed.
- Hybrid bugs needed both skill sets, so on-call and debugging rotations worked poorly.

That organizational mismatch is a scaling failure, just as real as a dropped frame.

## The same idea for a smaller team

A small team with one mobile surface and little existing native code can still get React Native's original promise: shared product logic, one hiring pool, and fast iteration.

- Keep the native surface tiny.
- Don't leave a half-migrated navigation stack.
- Assign a clear owner for upgrades.

If you already have two healthy native apps and a design system implemented natively, treat React Native as a tactical tool for one bounded feature, not a company-wide unification strategy.

Revisit the decision when bridge crossings, startup time or hiring friction start showing up on the same dashboards you use for the product.

## What to take away

- A cross-platform framework's cost isn't just the learning curve. It includes keeping up with a fast-moving upstream project, and aligning teams who didn't sign up to work across the stack.
- Give real weight to debugging across a bridge between two runtimes, not just to development speed on the happy path. That's usually where the time actually goes.
- A negative result, written up honestly with the specific reasoning, is more useful to your organization and the industry than a quiet reversal nobody can learn from.
- Re-evaluate a cross-cutting technology bet on a fixed schedule. Airbnb's own conclusion was explicitly tied to their conditions at that time, not a permanent verdict.
