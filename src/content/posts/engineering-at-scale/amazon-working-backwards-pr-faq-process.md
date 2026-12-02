---
title: "Working Backwards: How Amazon Writes the Press Release Before the Product"
slug: "amazon-working-backwards-pr-faq-process"
description: "Inside Amazon's PR/FAQ process, where teams write a mock press release and FAQ before writing code, and why engineers treat it as a real design tool."
publishedAt: "2025-12-18"
updatedAt: "2026-09-16"
category: "Amazon"
tags:
  - Engineering at Scale
  - Amazon
  - Product Development
  - Engineering Culture
sources:
  - title: "Working Backwards: Insights, Stories, and Secrets from Inside Amazon"
    author: "Colin Bryar and Bill Carr"
    publisher: "St. Martin's Press, 2021"
---

Most product development starts from what a team already knows how to build, and works forward towards a launch.

Amazon's **PR/FAQ** process deliberately runs that sequence in reverse. It's documented in detail by former Amazon executives Colin Bryar and Bill Carr, in their book *Working Backwards*.

Before a team writes any code, sometimes before a project is even formally approved, they write:

1. **A mock press release**, announcing the finished product as if it had already shipped.
2. **An FAQ**, anticipating the hard questions a customer, a journalist or a sceptical internal reviewer would ask.

Only once that document survives scrutiny does the team move towards building anything.

## The customer benefit has to exist on paper first

The press release is deliberately **short**, in **plain language**, with a strict internal rule against jargon and internal acronyms. The imaginary customer reading it doesn't work at Amazon, and doesn't care about the team's architecture.

That constraint is the point. If a feature doesn't really solve a customer problem in a way you can describe simply, it's much harder to write a compelling, concrete press release for it than to build it.

A team that struggles to write a clear, honest press release has usually discovered that problem early, on paper, instead of months later, after engineering work went into something nobody asked for.

## The FAQ forces the hard trade-offs into the open

The FAQ is where the process earns its engineering credibility. It's split into two halves:

- **Questions a customer would ask.**
- **Questions internal stakeholders would ask.**

The internal half is expected to include the uncomfortable questions, directly:

- What does this cost?
- What's the technical risk?
- What happens at ten times the expected launch volume?
- Why wouldn't a competitor's existing product already meet this need?

Reviewers, often including senior leaders, are expected to push hard on these. The document gets rewritten, sometimes many times, until it can withstand the scrutiny.

It's a way to find the weakest part of a plan while a rewrite still costs an afternoon, not a rewrite of shipped software.

## Six-page narratives instead of slide decks

PR/FAQs are part of a wider Amazon norm **against PowerPoint** for significant decisions.

Meetings that would elsewhere begin with a slide presentation instead begin with everyone **silently reading** a written narrative (often up to six pages), before any discussion starts.

The reasoning:

- Slides let a presenter paper over gaps in logic with bullet points and good delivery.
- Full sentences and paragraphs force the author to actually resolve the weak points in their argument before anyone else sees it.
- Every reader engages with the same level of detail, not just whatever the presenter chose to say out loud.

## Working backwards as an engineering discipline

What makes this matter for engineering, not just product management, is that a PR/FAQ **commits the team to specific customer-facing outcomes before implementation choices are made**. That changes what "done" means.

A team building towards a document that already promises "results in under a second" or "works offline" has a concrete target to design against from day one.

Otherwise, acceptable performance and reliability bars get discovered late, after architecture decisions have already ruled out some options.

## What broke as they scaled

**The document becomes a ritual.** Teams pad the FAQ with questions leadership always asks, leave the customer section vague, and treat the six-pager as a gate for getting headcount, instead of a design tool.

**Dependencies don't fit in a press release.** At Amazon's size, a press release promising a one-second experience can paper over the fact that three other two-pizza teams must change their APIs. The written document can't encode a real project plan. So "working backwards" without a map of dependencies ships fiction.

**Metric theatre.** A press release claiming "customers save time", without an operational definition of time (median, 90th percentile, which customer, which device), lets engineering optimize the wrong thing.

Bryar and Carr describe the process as forcing clarity. They don't claim every Amazon launch followed it faithfully. Engineers inheriting a PR/FAQ from a previous owner often find that the FAQ's "what happens at 10× volume" answer was never turned into a load test, or a capacity plan.

**The silent-reading meeting scales badly** when the room has twenty people and the document has twelve pages of appendix. The format works when the author is accountable and the readers have the power to decide. It turns into a performance when attendance is political.

## The same idea for a smaller team

Before a build of several weeks, write a one-page announcement and ten FAQs:

- who it's for,
- what they'll be able to do that they couldn't before,
- what you *won't* build,
- what "good" means, as a number you can measure in your logs.

Have one sceptic, who doesn't own the feature, attack the FAQ. If you can't answer the cost, the failure modes, and "why not just a spreadsheet?", you're not ready to write tickets.

Skip the theatrical silent meeting. A shared doc with comments is enough, until you have a room that actually makes decisions.

## What to take away

- Write a feature's announcement before building it. If you can't make the customer benefit clear and concrete in a few sentences, take that signal seriously, early.
- Force the hard questions (cost, risk, scale, "why not just use X?") into a written document that's reviewed before real work starts, not after.
- Prefer full written narratives to bullet-point decks for decisions that matter. Prose exposes unresolved logic that slides can hide.
- Set concrete customer-facing targets before implementation, so architecture decisions are made against a real bar, instead of discovering it afterwards.
