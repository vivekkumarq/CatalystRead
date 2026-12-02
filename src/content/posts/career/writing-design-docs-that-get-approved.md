---
title: "Writing Design Docs That Get Approved"
slug: "writing-design-docs-that-get-approved"
description: "Design docs stall for predictable reasons (missing context, buried trade-offs, no clear ask) and each one has a specific, fixable cause."
publishedAt: "2025-05-07"
updatedAt: "2026-09-16"
category: "Career"
tags:
  - Career
  - Technical Writing
  - Engineering Culture
  - Software Engineering
---

When a design doc goes through three rounds of confused comments and stalls for a month, the idea is rarely the problem. Usually the document answers questions the reader didn't ask, in an order that doesn't match how they're trying to judge it.

Getting a doc approved quickly is mostly a writing problem, not a technical one. And it has specific, learnable fixes.

## Lead with the decision, not the journey

First drafts are often written in the order the thinking happened:

1. Here's the problem.
2. Here's what I tried first, and why it didn't work.
3. Here's what I tried next...
4. ...and finally, several paragraphs in, here's what I'm proposing.

That's satisfying to write and frustrating to review. The reader has to hold several rejected ideas in their head before finding out what they're being asked to approve.

Put the recommendation near the top instead:

1. State the problem in a sentence or two.
2. State your proposed solution in a sentence or two.
3. *Then* walk through the alternatives and why you didn't pick them.

A reader who agrees straight away can skim the rest to check your reasoning. A reader who disagrees knows immediately what they're pushing back on, instead of discovering it on page three.

## Make the trade-offs impossible to miss

Every real design decision gives something up. The most common reason a reviewer approves a doc and is later surprised by a consequence is that the trade-off was buried in a paragraph. It was disclosed, but not visible enough to register on a normal read.

Put the trade-offs in a short, separate list:

- what you're giving up,
- what you're getting in return.

Setting it apart from the surrounding text forces the reviewer to actually think about it instead of skimming past.

This also protects you later. Six months on, "this trade-off was clearly flagged and the reviewer approved it" is a very different conversation from "it was technically mentioned in passing."

## Answer the objection before it's raised

Experienced reviewers each have a few concerns they raise automatically:

- a database person asks about migration safety,
- a security-minded reviewer asks about access boundaries,
- a cost-conscious reviewer asks about resource use at scale.

If you know your audience, you know roughly what these will be. A doc that answers the two or three predictable objections up front, in a short "risks and open questions" section, gets through review much faster than one that waits for them to come up in the comments.

This isn't about winning every argument in advance. Sometimes the honest answer is: "This is a real risk, I don't have a full fix yet, and here's my current thinking." Naming it yourself, even without a full answer, is more credible than staying silent about something the reviewer was always going to ask.

## End with a clear ask

Many docs trail off without saying what kind of response they want. Is it:

- approval to start building,
- feedback on the general direction, or
- just letting people know about a decision that's already made?

Say it directly. "I'm looking for approval to start implementation" reads completely differently from "I'd like feedback on the approach before I go further." A doc that doesn't say which one it wants usually gets a vaguer, slower version of both.

## A real way this goes wrong

A design doc opens with history and tooling, and hides the actual decision on page six. Reviewers argue about the diagramming tool. The real open question, whether to have a single writer or write in multiple regions, is never presented as a choice with consequences.

Later, during an incident, someone rereads the "approved" doc, and it doesn't match production. A dissenting comment was marked "resolved" without anything actually changing.

The mistake is a document that never forces a decision. Instead:

1. Start with the context, the decision, the alternatives, the risks and how you'd roll back.
2. Name the people who can say yes.
3. Update the doc whenever the decision changes.

## When a design doc is the wrong tool

- For a small change to one file that's easy to undo, a ticket is enough.
- If the decision was already made politically in a hallway, a doc won't change it. Say so, and stop writing fiction.
- Don't write a design doc for a vendor choice you aren't allowed to reverse.

Write a design doc when being wrong would cost more than writing it, and when several groups will have to live with the result.
