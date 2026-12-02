---
title: "Side Projects That Actually Teach You Something"
slug: "side-projects-that-actually-teach-you-something"
description: "Most side projects stall at the same 'CRUD app with auth' stage that taught you everything it's going to, how to pick one that keeps teaching you."
publishedAt: "2025-06-11"
updatedAt: "2026-09-16"
category: "Career"
tags:
  - Career
  - Side Projects
  - Professional Growth
  - Software Engineering
---

Most engineers have built the same side project at least once: a basic app with user login, a database behind it, deployed somewhere. The first time, it's a useful exercise.

The trouble is how often it gets rebuilt in a new framework and called "a new project". The second or third time, it teaches almost nothing new, because the hard parts, the ones that would actually teach you something, were never part of it.

## Pick a constraint you don't know how to solve yet

A side project teaches you something to the extent that it forces you to solve a problem you don't already have a comfortable answer to.

"Build a todo app" doesn't do that for anyone with a few years of experience. Every decision in it is one you've made before. That's what makes it a good beginner project, and a poor one later on.

Constraints that do teach you something:

- handling a really large amount of data,
- working correctly when two users edit the same thing at the same time,
- a hard real-time requirement.

You don't need an exotic idea. A recipe-sharing app is a dull concept, but it can still be an excellent learning project if you design it around a constraint you want to learn. For example, make it work offline, and sort out the conflicts when the connection comes back. That teaches you something real about keeping data in sync across devices, however unoriginal the app idea is. The constraint does the teaching, not the idea.

## Build something you'll actually keep using

Most of the real learning happens after the first build, while you're using the thing. Regular, honest use brings out the problems you'd never find otherwise:

- the edge case you didn't think of,
- the workflow that technically works but annoys you every time,
- the slowdown that only appears once there's real data in it instead of three test rows.

A project you stop touching after the first build never gets far enough to teach you any of that.

That's why a project that fixes a real annoyance in your own life usually beats one picked because it would look impressive on a CV. You'll actually open it again in three weeks, hit a rough edge, and want to fix it properly, because it's bothering you right now.

## Finish the boring parts too

The unglamorous half of a project teaches different skills, and for most day jobs, more useful ones:

- deploying it,
- monitoring it,
- handling errors that only show up in production,
- dealing with a dependency update that breaks something.

This half gets skipped all the time, because building the exciting core is more fun than running a boring service. But a project that's never deployed never teaches you what breaks once real traffic, real users and real time hit it. And that's exactly the kind of problem that's hardest to learn about any other way.

The projects that help most on a CV or in an interview usually aren't the most ambitious. They're the ones you can describe in specific, first-hand detail: what broke, what you changed, what you'd do differently next time. You only get that detail from a project that ran long enough, and was real enough, to actually go wrong at least once.

## A real way this goes wrong

A developer rebuilds a todo app in every new framework and calls it growth. In interviews, they can't talk about data loss, login security or an outage.

A better side project is a small tool with a real user, paid or volunteer, that includes a database migration, a backup, and at least one mistake you had to repair.

The mistake is optimizing for README screenshots. Instead, pick one constraint you don't get at work, like a queue, a compiler, accessibility or a mobile app. Take it all the way through to running it, not just the happy path. When it goes down, write yourself a postmortem. That one document teaches more than a seventh copy of the same UI.

## When a side project isn't the answer

- If you're already burned out, rest. Resting is not a moral failure.
- If your company only rewards internal impact, side projects won't get you promoted.
- Never put your employer's code or ideas into a public repo.
- If you need a job, one focused portfolio piece plus networking may beat a year spent on an unfinished giant project.

Use side projects to practise constraints you can't get at work, not to look busy.
