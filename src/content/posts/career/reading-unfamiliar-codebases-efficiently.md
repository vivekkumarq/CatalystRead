---
title: "Reading Unfamiliar Codebases Efficiently"
slug: "reading-unfamiliar-codebases-efficiently"
description: "Reading someone else's large codebase top to bottom doesn't work. A more targeted approach gets you productive in days instead of weeks."
publishedAt: "2024-10-31"
updatedAt: "2026-09-16"
category: "Career"
tags:
  - Career
  - Software Engineering
  - Onboarding
  - Productivity
---

Every engineer eventually inherits code they didn't write, usually with a deadline and nobody around to explain it. The instinct is to open the entry point and read forward, file by file. It feels thorough, but it's almost always the slowest way to get productive.

A codebase of any real size doesn't reveal its shape when you read it front to back. It reveals it when you go in with specific questions.

## Start with what it does, not how it's organized

Before reading any code, find out what the system does from the outside. What requests does it serve? What jobs does it run? What does a user, or another service, see when they use it?

This sounds obvious, but people skip it all the time, because reading code feels like progress and using the running system feels like a detour. It isn't a detour.

Once you've clicked through the app, or sent a real request to its API, you have a mental frame to hang the code on. Every file you open after that either clearly fits ("this is part of checkout") or doesn't yet ("I don't know what this belongs to"). Spend your reading time on the second kind, not on the parts you can already place.

## Follow one request from start to finish

Don't try to map the whole system before you touch anything. Pick one real request or job, and follow it from the entry point through every function it calls, until you reach the response or the side effect (like a database write or an email sent).

This is slower per file than skimming. But it gives you something skimming can't: a true picture of how the pieces connect. That's often different from what the folder structure suggests, especially in code that has grown over many years.

Do this for two or three quite different flows, such as:

- a read and a write, or
- the normal path and an error path.

One trace shows you one slice of the system. Comparing two traces shows you which habits the codebase really follows everywhere, and which ones only apply in one corner.

## Let git history answer what the code can't

Code tells you what the system does now. It rarely tells you *why*. And "why" is often exactly what stops you from changing something with confidence.

- **Use `git blame` on a confusing function.** It often leads to a commit message or ticket explaining the bug that code was written to prevent. Working that out from the code alone would take far longer, and it changes how safe the code is to touch.
- **Look at how often a file changes.** Code that changes all the time is probably central, and well understood by the team even if it looks messy. Code that hasn't been touched in two years but sits on a critical path deserves extra care. Nobody on the team now may remember its edge cases.

## Write down what you learn as you go

What you learn about a new codebase fades fast if you don't record it. Keep a short running document. It doesn't need to be polished. Just note:

- what you've figured out,
- what confused you, and how you resolved it,
- what's still unclear.

This helps in two ways. Writing things down forces you to be precise, which exposes gaps that a vague mental picture would hide. And it becomes useful onboarding material for the next person, who will hit the same confusing spots you just spent an afternoon untangling.

Codebases rarely come with good docs. But everyone who reads one seriously has a chance to leave it a little better documented than they found it.

## A real way this goes wrong

One engineer searches for `TODO` and reads files in alphabetical order for two days. They still can't answer "What happens when a user clicks Pay?"

Another pastes the whole repo into an AI model and accepts the architecture story it gives back. That story misses the scheduled job that actually moves the money.

The faster approach follows what really runs in production:

1. Find the entry point.
2. Find the one place that writes to the ledger.
3. Find the tests that describe the rules that must always hold.
4. Read the most recent incident write-up.
5. Draw a rough three-box sketch.
6. *Then* read the code.

Treat reading as hunting for the production path, not as consuming files. Set a time limit for each pass. Post your questions in the team channel. Unread code plus silence is slow.

## When to slow down instead

- If you're changing safety-critical code, skimming isn't enough. You still need careful reading and tests.
- Don't skip the domain expert who could save you a week.
- Automatically generated maps of the code aren't a reliable source of truth.
- If the task is a one-line config change, you don't need to tour the whole system.

Match how deeply you read to how much damage a mistake could do.
