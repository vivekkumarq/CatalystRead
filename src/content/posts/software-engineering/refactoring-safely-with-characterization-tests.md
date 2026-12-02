---
title: "Refactoring Safely With Characterization Tests"
slug: "refactoring-safely-with-characterization-tests"
description: "Characterization tests pin down what legacy code actually does, bugs included, so you can refactor safely without a real specification."
publishedAt: "2025-11-07"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Software Engineering
  - Testing
  - Clean Code
  - Code Quality
---

The standard advice is "write tests, then refactor". That assumes you know what the code is *supposed* to do.

Legacy code often breaks that assumption. The original author has left, the ticket that asked for the behaviour is five reorganizations old, and the only accurate specification left is the running code itself.

**Characterization tests** solve exactly this problem. They record what the code *actually does*, right or wrong, so you can check a refactor against reality instead of against a spec nobody can produce.

## Record behaviour, not intent

A characterization test doesn't assert what *should* happen. It asserts what *does* happen today, taken straight from the current code:

```python
def test_characterize_calculate_discount():
    # Not asserting correctness — recording actual current behavior,
    # including whatever surprises are already baked in.
    assert calculate_discount(order_total=100, coupon="SAVE10") == 90.0
    assert calculate_discount(order_total=100, coupon="EXPIRED") == 100.0
    assert calculate_discount(order_total=0, coupon="SAVE10") == 0.0
    # This one looks wrong — negative discount on a negative total —
    # but it's what production does today, so it's pinned, not fixed.
    assert calculate_discount(order_total=-50, coupon="SAVE10") == -45.0
```

That last assertion is the whole point of the technique.

If you fix a bug and refactor in the same change, a failing test can't tell you which one broke things. So:

1. **Pin** the current behaviour first, bugs included.
2. **Refactor**, with that pin as your safety net.
3. **Fix the bug** as a separate, deliberate, reviewable change, with its own test asserting the *corrected* behaviour.

## Build the tests from the outside in

For code with no tests and murky internals, start at the edges and work inwards:

- Identify every observable **input**: arguments, environment, external calls.
- Identify every observable **output**: the return value, side effects, calls to other systems.
- Run the widest range of realistic inputs you can find (samples from production logs, edge cases from bug reports, boundary values), and record what comes out.

```text
1. Find the seams: what goes in, what comes out, what gets called
2. Feed it real (or realistic) inputs across the range you can observe
3. Assert the actual output, not the expected one — you don't know "expected" yet
4. Run against untouched code first; every test should pass by construction
```

For code with large or complex output, tools that snapshot it automatically make step 3 much less tedious. That could be an approval-testing framework, or just comparing against a saved fixture file. You review and approve the recorded output once, and from then on the suite fails on any difference.

## Refactor under the safety net

With the characterization tests green, the refactor follows ordinary rules:

- take small steps,
- run the tests after each one,
- never mix "restructure" and "change behaviour" in the same commit.

After every step, the tests answer one question: did I change what this does, even by accident? And they answer it without anyone first having to understand the whole system well enough to write a real specification.

## Retire them on purpose

Characterization tests are **scaffolding**, not a permanent test suite.

Once the refactor has landed, and the code has a real specification (a design doc, a well-understood contract, proper unit tests of the *intended* behaviour), replace the characterization tests that pinned known bugs. Don't leave them forever, asserting that a bug is a feature.

Left in place, they quietly turn "this is what currently happens" into "this is intentional". That's exactly the confusion they were meant to avoid.

## An example

- A legacy tax function has no tests.
- You record its outputs for 50 production-like inputs, as "golden" files.
- You refactor the internals, and the tests still pass.
- Then you add a few tests that state the *intended* behaviour.
- Approval tests work well for HTML or PDF output.
- The characterization suite runs in CI for the module you're changing.

## Common mistakes

- Golden files that include timestamps, so they never match.
- Tests so brittle that any formatting change fails them.
- Refactoring and changing behaviour in one PR.
- No coverage of error paths.
- Generating golden files from a buggy run, and locking the bug in for good.
- Throwing golden files away because they're "ugly".
- Calling it a success when the refactor faithfully preserved a bug.
- Covering trivial getters, but not the code path that handles money.

The root mistake is characterizing, then never tightening. Pin the behaviour, refactor, then replace the pins with real specifications as you learn.

## When not to use them

- New code should get tests of its *intended* behaviour from the start.
- Characterization won't tell you the specification is wrong.
- Don't use them to freeze a UI you're planning to redesign.
- If you can extract a pure function and specify it properly, do that instead.
- Snapshot tests of whole pages are a close cousin. Use them with care.
- If the code is 20 lines and you can simply read it, skip this.
- Don't freeze garbage forever.

Use characterization tests to get a foothold in untested legacy code, then improve the specification. Where a mistake could cost a user money or access, add explicit checks in CI, and don't accept silent fallbacks that only look like success.
