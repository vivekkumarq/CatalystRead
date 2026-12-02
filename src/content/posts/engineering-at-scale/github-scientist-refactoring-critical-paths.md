---
title: "Scientist: How GitHub Refactors Code It Can't Afford to Break"
slug: "github-scientist-refactoring-critical-paths"
description: "How GitHub built the Scientist library to run new and old code paths side by side in production before ever trusting the new one."
publishedAt: "2025-06-03"
updatedAt: "2026-09-16"
category: "GitHub"
tags:
  - Engineering at Scale
  - GitHub
  - Refactoring
  - Ruby
  - Observability
sources:
  - title: "Scientist: A Ruby library for carefully refactoring critical paths"
    publisher: "GitHub"
    url: "https://github.blog/engineering"
  - title: "scientist"
    publisher: "GitHub Open Source"
    url: "https://github.com"
---

Every large codebase collects **critical paths nobody wants to touch**: authorization checks, permission calculations, billing logic.

The code works. It's been running for years. And it's load-bearing in ways that aren't fully documented anywhere.

GitHub hit this problem repeatedly as its permissions system grew more complex.

The usual refactoring playbook (write tests, make the change, ship it, watch for fires) felt too risky when the blast radius was **"who can see this private repository?"**

The team's answer was **Scientist**: a small Ruby library that lets engineers:

1. run a **new** code path alongside the **old** one, in production,
2. **compare** the results,
3. only ever **trust the old path's return value**, while quietly measuring whether the new one agrees.

## Experiments, not deploys

Scientist wraps a risky change in an **experiment** with two branches:

- a **`use`** block, holding the existing, trusted behaviour (the **control**),
- a **`try`** block, holding the candidate replacement.

Both run on real production traffic, and real production data.

**The control's result is what's returned to the caller.** So if the experimental branch is wrong, slow, or throws an exception, users never see it. Scientist swallows the difference, records it, and moves on.

```ruby
require "scientist"

class MyWidget
  def allows?(user)
    experiment = Scientist::Default.new "widget-permissions"
    experiment.use { model.check_user(user).valid? }   # old way
    experiment.try { model.user_allowed?(user) }        # new way
    experiment.run
  end
end
```

Under the hood, Scientist:

- **randomizes the order** of the two blocks,
- **times** each one,
- **catches exceptions** from each independently,
- **publishes** the comparison to whatever instrumentation the team wires up, usually a dashboard engineers watch over days or weeks.

## Why this mattered at GitHub's scale

Permissions logic at GitHub touches **every request**, across millions of repositories, with wildly varied combinations of:

- teams,
- outside collaborators,
- organization roles,
- visibility settings.

No test suite can realistically cover that combinatorial space.

Scientist sidesteps the problem by using **production traffic as the test suite**. Instead of guessing which edge cases matter, the experiment surfaces every mismatch that real usage actually produces.

**It also changes the psychology of a rewrite.**

- **Instead of** a single high-stakes cutover (deploy, hold your breath, watch the error rate),
- **the team ships the new code in an observation-only state**, and lets confidence build up.

A migration that might have been a tense afternoon becomes a calm couple of weeks, with a dashboard showing the mismatch rate trending towards zero before anyone flips the switch.

## Handling the awkward parts

A few things had to be designed carefully for this to be safe:

- **Side effects.** Running two code paths means running side effects twice. So Scientist is meant for **read paths**, or the `try` branch must be made idempotent, or a no-op, for writes.
- **Performance overhead.** Every experiment costs at least the time of the slower branch. GitHub handled this with **sampling** (running the experiment on only a percentage of requests), and by making it trivial to switch an experiment off instantly.
- **Known noise.** Some mismatches are expected and irrelevant: the ordering of an unordered collection, floating-point rounding. Scientist supports **`ignore` blocks**, so teams can filter out known-noisy differences without losing sensitivity to real ones.

Scientist was open-sourced, and ports appeared in Python, Java, .NET and other languages. That shows how universal the underlying problem is: "I need to replace code I don't fully trust myself to reason about."

## What broke as they scaled

**On these paths, a mismatch is an incident.** GitHub's permission and routing code sits on paths where a mismatch is a security incident, or a 404. Unit tests can't enumerate every repo, every team, every ghost user.

**Comparison costs CPU.** At scale, you can't double the CPU of every request forever. So sampling, asynchronous comparison, and ignoring known-benign differences (ordering, timestamps) become part of how the library is really used.

**Mismatches need triage.** Some are "correct new behaviour", others are bugs. Without an owner, someone drowns in Scientist alerts, and people disable the experiment.

**Timing can mislead.** A new path that looks slower during the experiment might be fine once it's the only path. Or it might not. You still need load tests.

**Scientist doesn't fit everything.** It doesn't help if the two paths have different side effects (charges, emails). It's for functions whose results can be compared directly.

## The same idea for a smaller team

- Wrap a pure function.
- Log both outputs on 1% of traffic, while still serving the old one.
- Raise an alert when the results' hashes differ.
- Do this before switching a billing calculator, or an access-control check.
- Don't run Scientist on a method that sends email.

Graduate to the gem or library once you have several migrations like this.

## What to take away

- For any change to logic you can't fully unit-test (permissions, pricing, ranking), run the old and new implementations side by side in production, and only trust the new output once mismatches drop to near zero.
- Keep the control path authoritative during the experiment. User-facing behaviour must never depend on code you're still validating.
- Sample experiments rather than running them on all traffic, if comparison is expensive. A representative slice is usually enough to build confidence.
- Build a way to filter out expected, harmless mismatches, so the signal doesn't drown in noise you already understand.
- Treat a risky refactor as a measurement problem first, and a deployment problem second. The deploy becomes trivial once you have days of evidence that both paths agree.
