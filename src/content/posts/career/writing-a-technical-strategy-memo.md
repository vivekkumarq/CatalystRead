---
title: "Writing a Technical Strategy Memo That Can Be Disagreed With"
slug: "writing-a-technical-strategy-memo"
description: "Context, options, decision, and risks: a memo that beats a 40-slide deck because it has a thesis and a date it should be wrong by."
publishedAt: "2026-09-07"
category: "Career"
tags:
  - Career
  - Writing
  - Strategy
  - Staff Engineer
sources:
  - title: "Staff Engineer: Writing"
    author: "Will Larson"
    url: "https://staffeng.com/"
  - title: "Amazon six-pagers (culture of writing)"
    publisher: "various public descriptions of Amazon working backwards"
    url: "https://www.allthingsdistributed.com/"
---

A technical strategy memo is a **document that makes a recommendation**. It isn't a brainstorm. It covers:

- the problem, described in terms of how things actually run,
- the constraints, such as compliance, budget and available people,
- the **options** you considered,
- the **decision**,
- the **risks**, and the early signs that would warn you it's going wrong.

People can comment on a paragraph. They can't comment on a slide that says "synergy" over a hexagon.

## A structure that works

1. **Context** (one page): what's true today, the key numbers, and who is hurting.
2. **Thesis** (a few sentences): "We will do X in the next 12 months because of Y."
3. **Options**, including "do nothing": what each costs, how soon it pays off, and what we give up.
4. **Plan**: milestones, owners, and what's explicitly *not* part of this.
5. **Risks and checks**: what result in six months would prove this wrong.

```text
Decision: retire Datacenter ZooKeeper to etcd-on-EKS by Q3
Non-goal: rewrite Kafka
Falsify if: p99 metadata exceeds 50ms after canary
```

That small block does a lot. It states the decision, rules out a tempting side project, and names a measurable result that would tell you to stop.

Link to architecture decision records (ADRs) for the smaller, local decisions. The memo is the overall picture. Keep it under about six pages, and put big tables in an appendix. Amazon's "six-pager" habit is a useful extreme to learn from: write the story first, and make slides later, if at all.

## Tone

- Skip empty jargon. Name the actual teams and systems.
- Make the strongest possible case for the main objection, usually cost or risk to this quarter's goals, and answer it.
- If you can't state the objection well, you haven't talked to the people who will shoot this down in a meeting.

A memo with no owner is just a blog post. A memo with no date to revisit it becomes dogma.

## Sharing it

1. Send it first to the smallest group that can say yes, then widen the circle.
2. Collect comments in the document itself, not in side chats.
3. If a VP will only read the thesis and the cost table, put those first.

## Getting started

Find out how your organization actually makes decisions. Some want a slide deck. Even then, write the memo first and turn it into slides afterwards.

Then pick a real fork in the road your team is facing, and write two pages this week. Strategy that lives only in your head is just a one-on-one conversation. Strategy that can be forwarded is leverage. The quality bar: a smart sceptic should be able to disagree with it **specifically**.
