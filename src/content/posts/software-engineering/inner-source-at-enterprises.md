---
title: "InnerSource at Enterprises: Open Source Process Inside the Firewall"
slug: "inner-source-at-enterprises"
description: "Internal contributions, trusted committers, and the product ownership that keeps InnerSource from becoming a drive-by dump of unmaintained libraries."
publishedAt: "2026-09-05"
category: "Software Engineering"
tags:
  - Software Engineering
  - InnerSource
  - Organizations
  - Open Source
sources:
  - title: "InnerSource Commons"
    publisher: "InnerSource Commons Foundation"
    url: "https://innersourcecommons.org/"
  - title: "Adopting InnerSource"
    publisher: "InnerSource Commons patterns"
    url: "https://patterns.innersourcecommons.org/"
---

**InnerSource** means applying the open-source *way of working* to code that will never leave the company: visible repositories, pull requests, a CONTRIBUTING guide and public issue trackers.

The bet: Team B can send a fix to Team A's payments library without a six-week alignment meeting, as long as Team A stays the **owner** and Team B follows the contribution process.

Without clear ownership, InnerSource is just a junk drawer of Git repos, with nobody on call for any of them.

## The roles

The InnerSource Commons community names a few roles:

- **Trusted committers** (maintainers) own quality and the roadmap.
- **Contributors** send pull requests.
- **A guiding team** helps spread the practice across the company.

Two practical points:

- **Legal:** an internal licence (or an "internal use only" note) still needs a NOTICE file for any third-party open-source code inside the repo.
- **Security:** secret scanning on internal Git is just as necessary as on GitHub.com.

```text
README, CONTRIBUTING, CODEOWNERS
issues as the backlog
CI required on PRs from other units
```

**Make it discoverable.** An InnerSource portal beats tribal knowledge in Slack. Tag repos clearly as "we accept PRs" or "read-only snapshot".

## What goes wrong

- **A mandate that "all code is InnerSource"**, with no time set aside for reviewing contributions.
- **Contributors who drop a 5,000-line PR on a Friday.**
- **Maintainers who never merge anything.**
- **Shared libraries with no versioning policy**, so every consumer just tracks `main`.
- **Using InnerSource instead of a platform team.** It isn't a substitute for a platform team with a roadmap. It's how neighbouring teams help a platform or a shared library.

**Incentives matter.** If only feature work in your own area counts towards performance reviews, nobody will review PRs from outside. Managers must value InnerSource work the same way they value product work.

## Start small

1. Pick one painful piece of duplicated code, like an auth SDK or a logging library.
2. Give it real maintainers.
3. Publish a charter.
4. Measure how long it takes to merge the first PR from another team.

If that takes months, you have theatre, not InnerSource.

## Getting started

Read the InnerSource Commons patterns, such as "trusted committer" and "30-day warranty" (the contributing team supports their change for 30 days after it's merged). Then add a `CONTRIBUTING.md` to a real repo, and accept one pull request from another team this month.

The cultural leap is letting another cost centre touch your code. The technical leap is CI that makes that safe. You need both. A portal without tests is just a wiki with Git.
