---
title: "Building Reliable LLM Agents: Planning, Tools, and Recovery"
slug: "building-reliable-llm-agents"
description: "Why most agent failures are engineering problems, not model problems, and the planning, tool design, and recovery patterns that fix them."
publishedAt: "2026-06-11"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Agents
  - LLMs
  - Tool Calling
trending: true
---

An **agent** is an LLM that plans and calls tools in a loop until a task is done. An agent that works in a demo and one that survives a week of production traffic are built differently.

The demo optimizes for the happy path: the model plans correctly, tools return clean data, nothing times out.

Production agents spend most of their engineering budget on the unhappy path:

- a tool call fails,
- the plan was wrong,
- the model gets stuck in a loop, calling the same tool with slightly different arguments and hoping for a different result.

## Make the plan explicit and inspectable

The biggest reliability win in agent design isn't a smarter model. It's making the **plan a real artifact**, instead of something hidden in the model's stream of tokens.

Have the agent output a structured plan *before* it does anything: a list of steps, the tool it means to call for each, and why. Log that plan separately from the execution. This does two things:

- you can catch bad plans before they cause side effects,
- you get a debugging trail when something goes wrong three tool calls later.

```json
{
  "goal": "Refund order #48213 and notify customer",
  "steps": [
    {"tool": "lookup_order", "args": {"order_id": "48213"}, "why": "confirm order exists and is refundable"},
    {"tool": "issue_refund", "args": {"order_id": "48213"}, "why": "execute refund per policy"},
    {"tool": "send_email", "args": {"template": "refund_confirmation"}, "why": "notify customer"}
  ]
}
```

## Tools should fail loudly and specifically

A tool that returns a vague error ("something went wrong") gives the model nothing to reason with. So it either gives up, or invents a retry strategy.

Design tool responses so failures are structured and informative: **what** failed, **why**, and **whether retrying makes sense**.

```python
def issue_refund(order_id: str) -> dict:
    order = get_order(order_id)
    if order is None:
        return {"ok": False, "error": "order_not_found", "retryable": False}
    if order.status == "already_refunded":
        return {"ok": False, "error": "already_refunded", "retryable": False}
    if not payment_gateway.is_available():
        return {"ok": False, "error": "gateway_unavailable", "retryable": True}
    return {"ok": True, "refund_id": process_refund(order)}
```

The `retryable` flag alone removes a huge class of agent loops, where the model keeps hammering a call that has permanently failed.

## Put a hard limit on the loop

Don't just hope the agent finishes. Every agent needs hard ceilings:

- a maximum number of tool calls,
- a maximum wall-clock time,
- a maximum cost per task.

Without them, a model that gets into an uncertain state will happily spend unlimited turns "double-checking" itself.

When a ceiling is hit, don't kill the task silently. Return the progress so far and a clear reason, so the caller (a person, or an upstream system) can decide whether to retry with a narrower goal.

## Recovery is a design decision

Three recovery strategies cover most failures:

- **Retry with backoff**, for temporary tool failures like network errors or rate limits. Cheap, and usually enough.
- **Replan**, when a step's result contradicts an assumption the plan was built on. Feed the new information back, and let the model regenerate the remaining steps, rather than forcing it to continue a plan based on stale facts.
- **Escalate to a person**, when the agent has run out of retries and replans, or when the action can't be undone and confidence is low: refunds, deletions, messages to the outside world. Cheap actions can be fully automatic. Irreversible ones need a checkpoint.

## Separate what the agent decides from what it's allowed to do

The model should never be the only thing standing between a bad decision and an irreversible side effect.

Enforce hard rules **outside the model**, in code it can't talk its way around:

- which tool arguments are allowed,
- spending limits,
- rate limits per user.

Reliable agents aren't reliable because the model rarely makes mistakes. They're reliable because the system around the model is built assuming it *will*.

## A real way this goes wrong

A support agent has three tools: `lookup_order`, `issue_refund` and `send_email`.

`lookup_order` returns a 504 error. The agent replans, treats an earlier chat message as proof the order is refundable, and calls `issue_refund` twice, because the first call timed out *after* the payment provider had already succeeded.

The traces look healthy: the loop is under its 40-call ceiling, tokens are cheap, and the model is "trying". The money isn't fine.

What was missing:

- Refunds must be keyed by `order_id`, with an **idempotency store**, so a repeat does nothing.
- Irreversible tools must require a fresh `lookup_order` result *in the same turn*, showing `refundable: true`.
- A human checkpoint on refunds above a small amount would have stopped the second one.

The model didn't invent a new kind of bug. It automated a missing distributed-systems control.

## When an agent is the wrong tool

- If the workflow is a known series of payment steps, a workflow engine with retries and a state machine is cheaper, auditable and easier to test.
- If the job is one function with a JSON schema, use plain tool calling, without a planner.
- Don't put an open-ended agent on a path that must be legally exact: tax filing, medical dosing, court filings.
- Don't let an agent "browse until it finds a cheaper vendor" without a spending cap.
- Don't run agents if your organization can't staff on-call for tool outages.

Start with retrieval plus a single tool. Move to an agent only when the plan really does branch at runtime.
