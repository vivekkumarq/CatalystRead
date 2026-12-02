---
title: "Frontend Bundle Size Budgets and Enforcement"
slug: "frontend-bundle-size-budgets-and-enforcement"
description: "A bundle size budget that isn't enforced in CI is a suggestion, and suggestions don't survive contact with a deadline, here's how to make it stick."
publishedAt: "2025-04-19"
updatedAt: "2026-09-16"
category: "Performance"
tags:
  - Performance
  - Frontend
  - Bundle Size
  - CI/CD
---

Every front-end team declares at some point that bundle size matters, usually right after a Lighthouse audit or a slow-network demo made the problem obvious. Most of those declarations don't survive the next quarter.

A budget that lives on a wiki page rather than in CI is a value statement, not a control. And value statements lose to shipping deadlines every time.

## Pick a number that means something

"Keep the bundle small" isn't actionable. A useful budget is a specific number, tied to a specific measurement, tied to a specific user experience.

Start from the experience, not your current size. Say you want the main interaction ready within a few seconds on a mid-range phone over a slow connection, the kind many users in smaller Indian cities actually have. Work backwards from that network speed to how many bytes of JavaScript can arrive in time.

That gives you a smaller, more defensible number than picking "500 KB" because it sounds reasonable. It also naturally splits the budget in two:

- what must load **before** the first interaction;
- what can load **later**.

The budget for your first route's JavaScript is much tighter than the one for the whole app, including every lazily loaded route.

## Enforce it where nobody can ignore it

A budget only holds if breaking it breaks the **build**, not just a dashboard. Most bundlers support this directly:

```javascript
// webpack.config.js
module.exports = {
  performance: {
    maxAssetSize: 250000,
    maxEntrypointSize: 250000,
    hint: "error",
  },
};
```

Setting `hint` to `error` rather than `warning` is the whole point. Everyone has learned to scroll past warnings in build output.

Better still, add a CI job that measures bundle size on every pull request and comments the difference on the PR. That puts the number in front of the reviewer at the moment the decision is being made, not in a dashboard nobody opens until the quarterly review.

Tools like `bundlesize`, `size-limit` or your bundler's built-in budgets all work. Which tool you use matters less than making the check a **required** status on the PR, not an informational one people can merge past.

## How budgets get beaten without anyone meaning to

**Weight hidden behind lazy loading.** Someone adds a large dependency behind a dynamic import. The main bundle stays under budget, while the total JavaScript downloaded by users who hit that feature grows unchecked.

Code-splitting a rarely used feature is good practice. But a budget that only measures the first bundle rewards hiding weight behind a lazy boundary instead of reducing it. Track the total JavaScript shipped for your most common user journey, not just the initial chunk.

**A stale number.** A budget that was accurate on the day it was set is stale a year later if nobody revisits it as the app grows. Review it regularly; quarterly is reasonable. A budget too loose to catch real regressions is no budget at all, just with false confidence attached.

## Make the trade-offs visible

When a budget gets broken on purpose, it's usually for a good reason: a new dependency genuinely earns its weight. Enforcement isn't about preventing every increase. It's about making each increase a visible, reviewed decision, instead of growth nobody chose.

A PR that fails the size check and gets merged anyway, with a comment explaining why, is the system working. A PR that silently adds 80 KB because nothing flagged it means the system quietly stopped working months ago.

## A real way this goes wrong

A budget is set on uncompressed source code, while CI happily allows a 2 MB vendor chunk because its gzipped size "looks fine" on office Wi-Fi. The full moment.js locale pack sneaks in. And the budget check doesn't even run on pull requests from forks.

The underlying mistake is a budget that doesn't match the bytes users actually download, and isn't enforced. Measure the compressed transfer size for landing routes, fail PRs that break it, and split vendor code deliberately.

## When bundle size is the wrong fight

If your Largest Contentful Paint is a huge image you forgot to optimise, start there. Don't block a security patch over 1 KB. Budgets matter most for JavaScript on public landing pages. A dense logged-in app still needs one, just not the same number.
