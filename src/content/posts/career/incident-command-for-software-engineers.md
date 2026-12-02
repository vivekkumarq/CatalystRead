---
title: "Incident Command for Software Engineers Who Are Not Full-Time SRE"
slug: "incident-command-for-software-engineers"
description: "A lightweight IC / comms / ops split you can run at 2am, what to write in the first fifteen minutes, and how to hand off without dropping context."
publishedAt: "2026-09-02"
updatedAt: "2026-09-16"
category: "Career"
tags:
  - Career
  - Incidents
  - SRE
  - Engineering Culture
sources:
  - title: "Incident Command System"
    publisher: "FEMA / widely adapted in tech"
    url: "https://www.fema.gov/emergency-managers/nims/components"
  - title: "Managing Incidents"
    publisher: "Google SRE Book"
    url: "https://sre.google/sre-book/managing-incidents/"
---

Most product engineers first meet incident command on a night when checkout is down and six people are debugging in the same Slack thread.

Formal roles feel like ceremony until you've lived through what happens without them: everyone investigating, nobody talking to customers, and the one person who knows the system also trying to write the status page update.

Google's SRE book and the Incident Command System (ICS) used by emergency services agree on a simple split. You don't need a vest. You need to know who is doing what.

## Three roles, even on a four-person team

**Incident commander (IC).** Sets priorities, decides what's in and out of scope, calls in more people, and declares the incident over. The IC does **not** have to be the best debugger. In fact, the best debugger should usually stay out of this role so they can keep working on the system.

**Ops (technical) lead.** Directs the actual changes: rolling back, flipping a feature flag, adding capacity. One person, or a close pair, with their hands on the keyboard. Not five people deploying at once.

**Comms.** Writes updates for customers and for the rest of the company. Shares facts, not theories. "We are rolling back deploy 1847" is a fact. "Probably DNS" isn't, until someone has checked.

With only two people, combining IC and ops works badly. Combining IC and comms works better: the IC posts a three-line update every 15 minutes while ops stays in the terminal.

## The first fifteen minutes

1. Put the incident name and the IC's name in the channel topic.
2. Describe the user impact in one sentence, for example: "20% of checkouts return errors since 01:12 UTC."
3. Freeze risky deploys.
4. Pick the first theory and set a time limit: "If it's still broken at 01:25, we roll back."
5. Start a running document with timestamps.

Don't wait to agree on the perfect severity level. You can raise a Sev-2 to a Sev-1 later. You can't untangle a thread that already has four competing theories.

## What the first half hour looks like

- **01:12** The IC is named in the topic: `checkout-5xx | IC @sam | sev2`. The impact sentence is pinned. The deploy freeze is announced once.
- Ops takes rolling back deploy 1847 as the first, time-limited step. Two people who wanted to restart Redis are asked to wait.
- **01:15 and 01:30** Comms posts internal updates, facts only.
- **01:18** The rollback is done, but errors are still high. So theory 1 was wrong. It's recorded as wrong, not deleted.
- Next time-limited step: turn off the new payment feature flag.
- **01:27** Error rates recover. The IC keeps the channel open through a watch period, then either hands over or declares it resolved.

All those timestamps go in the running document. The Slack thread is not the document. Paste links into the document.

## Handing over

When the IC is exhausted, hand over with a five-minute briefing:

- the impact,
- what's been tried,
- what must not be tried again,
- when the next check is.

Write it down. A spoken-only handover at 4 a.m. loses details like "we already restarted that pod."

Afterwards, the IC shouldn't run the whole postmortem, because they'll naturally defend the decisions they made under pressure. A different facilitator, working from the timeline in the document, does better than anyone's memory.

This is a career skill. People who stay calm and make the room less chaotic get trusted with bigger systems. You can practise on a game day (a planned practice incident) long before you need it on a holiday.

## Common mistakes

- **Everyone acts as IC.** Two rollbacks, a scale-up and a schema migration all happen in the same five minutes. Pick one ops lead.
- **The debugger is also the IC.** The one person who can read the traces is writing the status update instead, and neither job gets done well.
- **Theories in customer updates.** Posting "probably a network routing issue" publicly means a correction later, and lost trust.
- **No deploy freeze.** A scheduled deploy lands mid-incident, and now you can't tell which change caused what.
- **Leaving too soon.** "Fixed" at 01:27, everyone logs off, and it comes back at 02:10 to an empty channel.
- **Changing things without a plan.** Someone restarts what turns out to be the only healthy replica, because no IC was there to say "stop changing the system until we've captured its state."
- **A vague handover.** "Still looking", with no timeline and no next step.

The fix is always the same: name an IC, a comms owner and investigators. Within fifteen minutes, write the first customer update and the current theory. Hand over with written facts, not a feeling.

## When you don't need the full process

- A flaky job that one engineer is looking at during office hours is a ticket, not an incident.
- Declaring a Sev-1 for a small dip in a metric teaches people to ignore the roles.
- A staging bug at a three-person company doesn't need a command structure.
- If the fix is a known feature flag rollback, a short runbook beats a command structure.
- Incident command won't fix a missing pager or a system with no metrics.

But a customer-facing outage with eight people in Slack and an unspoken "we'll just fix it" is exactly what ICS exists to prevent. Use the roles there, even if you name them casually. The rule of thumb: use an IC when coordinating is harder than debugging, such as when several teams are involved, customers are waiting, and changes could make things worse.

Game days should practise handovers and comms, not just the technical problem. What you need at 4 a.m. is a good briefing, not a new dashboard.

## Checklist

- The channel topic has the IC's name, the impact and the severity (even a rough one).
- Only one person makes changes to production.
- Theories have time limits, and failed ones stay on the timeline.
- Handovers are written down, and the postmortem facilitator isn't the IC.
