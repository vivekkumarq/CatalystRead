---
title: "ReAct: Interleave Thought, Tool Calls, and Observations in One Loop"
slug: "react-reasoning-and-acting"
description: "Yao et al. prompted language models to emit reasoning traces and actions together so agents could query APIs and update their plan. The loop, the eval traps, and why unbounded ReAct is not a control plane."
publishedAt: "2026-10-12"
category: "AI"
tags:
  - AI
  - Agents
  - Tool Use
  - Research
sources:
  - title: "ReAct: Synergizing Reasoning and Acting in Language Models"
    author: "Shunyu Yao, Jeffrey Zhao, Dian Yu, Nan Du, Izhak Shafran, Karthik Narasimhan, Yuan Cao"
    publisher: "ICLR 2023"
    url: "https://arxiv.org/abs/2210.03629"
---

Chain-of-thought stays inside the model's head. But tool-using agents need to *do* things: search, look things up, run code.

**ReAct** ("Reasoning and Acting"), from Yao and colleagues, interleaves three kinds of line:

- a **thought**,
- an **action**, with arguments,
- an **observation**, returned by the environment.

They showed that this interleaved prompt beat both "reason only" and "act only" baselines, on question answering that needed retrieval, and on interactive decision tasks.

The part worth stealing is the **shape of the loop**, not the particular few-shot scripts in the appendix:

- The thought can be short.
- The action is typed.
- The observation is **not written by the model**.

If your "agent" generates its own observations, you have roleplay, not ReAct.

## Grounding is the whole point of the observation

The paper's HotpotQA-style setting works because Wikipedia returns text the model didn't invent in that step. That's also why tool calling works in production: the next thought is based on a real payload.

When a tool fails, the observation should say so, in a form the model can parse. Silent timeouts are how agents start spinning.

Few-shot ReAct prompts are long and brittle. Later systems moved the same loop into **JSON tool calling** plus a **state machine on the host side**. That's still ReAct's control flow, with a stricter parser.

Don't keep free-form text like "Action: Search[...]" in production if you can use a schema. *Do* keep the thought, action, observation discipline.

## Evaluation is easy to fool

- If the environment is a simulator with a small set of actions, a model can memorize the few-shot trajectory.
- If the search API is live, your evaluation shifts every week.

The paper is a method paper. Your product needs **frozen tools, or recorded HTTP responses**, for regression testing.

Also count **steps and cost**. ReAct can wander. A step limit and a retry policy are part of the design, even though the original figures focus on accuracy.

## An example: an internal docs agent

1. **Thought:** "I need the refund window from the policy."
2. **Action:** `search_docs("refund window")`.
3. **Observation:** a chunk of text.
4. **Thought:** "This chunk is about shipping, not refunds."
5. **Action:** `search_docs("refund days customer")`.
6. **Observation:** a better chunk.
7. **Final answer**, citing only text from the observations.

One host-side rule: **if the model answers without any retrieval observation, reject the answer.** That rule is how you stop ReAct collapsing into chain-of-thought with fake citations.

## Common mistakes

- **Unconstrained thoughts that leak** the model's reasoning to the user, when you meant to show only the answer.
- **Action strings the parser can't read.** Use one format, one parser, and tests.
- **Truncated observations** that drop the very sentence the next step needed.
- **Infinite loops** bouncing between two tools. Cap the steps, detect repeats and abort.
- **Thoughts that plan six tool calls, then never make them.** Require an action or a "finish" token on every turn.

## Make the loop observable

For each step, log:

- the thought (redacted),
- the action name and arguments,
- a hash of the observation,
- the latency.

Without that, "the agent is flaky" can't be debugged. Sample traces every week, the way you'd sample production chat logs.

ReAct failures cluster in three places: the **parser**, the **tool**, or the **planner**. If you only log the final answer, you'll end up fine-tuning the model when you should have fixed the search index.

The paper's interleaved format doubles as a tracing format. Keep it.

## What to take away

- Structure agent turns as thought, typed action and environment observation. Never let the model write the observations.
- Put the step budget and the parser in the host code, not in the prompt.
- Freeze or record tools for evaluation. Live search isn't a unit test.
- Prefer schema-based tool calls in production, and keep ReAct as the mental model.
- Don't use ReAct for a task that's one retrieval plus a template. A RAG pipeline is simpler.
