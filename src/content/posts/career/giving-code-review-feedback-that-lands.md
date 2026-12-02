---
title: "Giving Code Review Feedback That Lands"
slug: "giving-code-review-feedback-that-lands"
description: "How to write code review comments that engineers actually act on, without triggering defensiveness or turning review into a status contest."
publishedAt: "2025-08-05"
updatedAt: "2026-09-16"
category: "Career"
tags:
  - Career
  - Communication
  - Engineering Culture
  - Code Review
---

The mechanics of code review are easy to learn: read the diff, spot a missing null check, flag a slow loop. That's the easy part. What makes people actually want your reviews is how you word the comment. The same technical point can come across as helpful or as a put-down, depending only on how it's phrased.

## Describe the problem, don't judge the person

"This is wrong" and "This will throw if `items` is empty. Want to add a guard?" point at the same bug. But only the second one explains what goes wrong instead of passing a verdict on the author.

The first puts the reviewer above the author. The second puts both of them side by side, looking at the same problem. Over hundreds of reviews, that difference adds up. Either people bring you their hardest problems, or they find ways to avoid you.

This isn't about lowering your standards. A serious bug should be flagged clearly and blocked from merging. Being clear about the problem and being kind to the person don't conflict. You can be direct about the bug without implying anything about the author.

## Separate blockers from preferences

Not every comment matters equally. If you treat a style preference with the same urgency as a security bug, authors learn one of two bad habits: they fuss over trivial things, or they start ignoring all your comments because they can't tell which ones matter.

Many teams use simple prefixes so the author can sort a review in seconds:

- **blocking:** must be fixed before merging.
- **nit:** a small preference, optional.
- **question:** you genuinely want to understand something.

Don't disguise a request as a question. "Why not use a Set here?", read literally by someone under deadline pressure, often gets a literal answer instead of being taken as the suggestion you meant. If you want a change, say so. If you're actually curious, make sure it doesn't read like a hidden instruction.

## Praise specific things

"LGTM" and "nice work" cost nothing and teach nothing. Pointing out a specific choice, like "the early return here makes the happy path much easier to follow", does two things:

- it encourages a pattern worth repeating, and
- it shows you read the code closely enough to notice.

Reviewers who only ever point out problems teach people to dread seeing their name in the review list. Reviewers who also say what's working build the trust that makes their criticism land better.

## Timing and volume matter too

Forty comments arriving six hours after submission feel very different from the same forty comments split into two rounds, with the big structural issues first.

- Raise architectural concerns first, the ones that might mean redoing the approach. Only then nitpick names. Otherwise the author polishes code that's about to be rewritten.
- When a review has a lot of feedback, a short call often settles in ten minutes what would take three days of comment threads.

Code review feedback is a form of writing. It's read by someone short on time and a little emotionally invested, so it needs more care than an email to a colleague. Getting the technical content right is necessary. But the wording, the order and visible respect for the author decide whether the feedback actually changes the code.

## A real way this goes wrong

A reviewer leaves 40 comments about naming and buries one comment saying the approach isn't safe in production. The author spends a day renaming things, merges, and the race condition ships.

Another reviewer writes "this is wrong" on a design the author can't change because of a deadline nobody told the reviewer about. The author stops sending them reviews.

The mistake in both cases: mixing blockers with taste, and skipping a summary. Instead:

1. Start with the one or two things that block the merge.
2. List optional nits separately.
3. Explain the risk with a concrete scenario.
4. Offer to pair on the hard part.
5. Praise one specific good thing, like a good test, so the feedback isn't all negative.

## When a review isn't the right place

- If the design was never reviewed, a giant code review is too late. You're now arguing about an architecture that's already been decided.
- Review comments are the wrong place for career feedback.
- Don't approve something on a security-sensitive path just to be nice.
- If you lack context, say so and ask for a walkthrough. Don't invent requirements.

Code review is for improving the change in front of you. Long-term style rules belong in linters and docs.
