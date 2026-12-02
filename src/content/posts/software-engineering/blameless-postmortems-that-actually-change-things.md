---
title: "Blameless Postmortems That Actually Change Things"
slug: "blameless-postmortems-that-actually-change-things"
description: "Why most postmortems produce a document nobody acts on, and what separates a blameless postmortem process that genuinely prevents repeat incidents."
publishedAt: "2025-08-28"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Software Engineering
  - Incident Management
  - Engineering Culture
  - Reliability
---

Most teams have a postmortem template. Far fewer have a postmortem process that reliably changes what happens next time.

The gap isn't the document format. It's whether the process finds the real cause in the system, and whether the organization follows through on what it finds.

## Blameless means analysing the system, not the person

People often read "blameless" as "nobody should feel bad". The real point is analytical, not emotional.

One person's mistake is almost never a full explanation for an incident. If a single engineer's single action could take down production, the system had already accepted that risk long before they showed up. The postmortem's job is to find out why the system let that action have that effect:

- Why was there no review to catch it?
- Why was there no automated check to prevent it?
- Why was there no rollback fast enough to limit the damage?

This isn't about dodging accountability. It's about putting accountability where a fix is actually possible.

- "The engineer should have been more careful" isn't actionable. Carefulness doesn't scale as a safeguard.
- "The deploy pipeline let an unreviewed config change reach production" *is* actionable, because you can build a control for it.

## Find the real cause, not the first plausible one

In a postmortem, the instinct is to stop at the first explanation that sounds good enough ("a bad config was deployed") and move on to action items. That's usually just the **immediate** cause.

Keep asking "why was that possible?", about five times as a rule of thumb. You'll usually find a chain:

1. The config was deployed without review, because the change looked trivial.
2. It looked trivial because the tooling doesn't tell trivial changes apart from risky ones.
3. The tooling can't tell them apart because nobody built that classification when the pipeline was set up.

The fix from the *fifth* "why" prevents a whole category of future incidents. The fix from the first one only prevents this exact repeat.

**Rebuild the timeline carefully.** Most teams under-invest here. A precise, minute-by-minute account of what was seen, what was assumed and what was done at each point shows where the *response* lost time: a slow alert, a confusing dashboard, an unclear escalation path. Those are often just as fixable as the original trigger, and just as likely to matter next time.

## Action items need owners, deadlines and follow-through

A postmortem that ends with a list of action items and no tracking has produced a document, not a change.

Every action item needs:

- a named owner,
- a real deadline,
- a place in the same system the team already uses for committed work.

A separate "postmortem actions" backlog that nobody looks at is where good intentions quietly expire.

Track the **completion rate** across postmortems as its own metric. A team that closes 90% of its action items is building a system that gets measurably safer. A team that closes 20% is running the same postmortem for the same kind of incident again and again, just with different dates on the document.

## Keep the practice sustainable

- **Match the depth to the incident.** Running a minor incident with the same ceremony as a major outage burns goodwill fast, and teaches people to dread the process. A well-understood failure that's already been fixed once doesn't need the same five-whys treatment as something brand new.
- **Share postmortems widely**, not just inside the team that owned the incident. The most valuable ones are read by people on completely different teams, who realise they have the same hidden risk in their own system, and fix it before it becomes *their* incident.

## A real way this goes wrong

- A postmortem is blameless in tone and empty of action items. "Be more careful" is assigned to everyone, and the same incident happens again.
- Another postmortem quietly blames a named intern in a private channel.

The root mistake is having no mechanism for change. Actions need owners, due dates and a review, and contributing factors should be about the system.

## When a full postmortem is too much

- A trivial, well-understood flaky test you've already fixed doesn't need one.
- A box-ticking document is worse than none at all.
- But never skip one when customers were affected.

Write a postmortem when the organization needs to change something. And before rolling out a fix widely, write down the symptom users would see, the rule that must hold and how you'd undo the fix, then rehearse that failure in staging with realistic data.
