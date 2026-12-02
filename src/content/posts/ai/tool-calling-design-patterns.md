---
title: "Tool Calling Design Patterns for LLM Applications"
slug: "tool-calling-design-patterns"
description: "Practical patterns for designing tool schemas and interfaces that models call reliably, from naming conventions to error surface design."
publishedAt: "2026-07-26"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Agents
  - Tool Calling
  - LLMs
---

How reliably a model calls tools is mostly a question of **schema and interface design**, not model capability.

Two tools can expose exactly the same functionality, and still get very different call accuracy, just because of their naming, argument structure and error handling.

The model isn't reading your code. It's reasoning from each tool's **name, description and parameter schema**. Those deserve the same design care you'd give a public API.

## Name and describe tools as documentation for a stranger

A tool named `process`, described as "processes the request", gives the model nothing to tell it apart from other tools.

- **Name tools with verbs** that say exactly what they do.
- **Write descriptions that state preconditions and side effects.** Not just what the tool returns, but when it should, and shouldn't, be called.

```json
{
  "name": "cancel_subscription",
  "description": "Cancels an active subscription immediately. Does not issue a refund — call issue_refund separately if a refund is owed. Fails if the subscription is already canceled or in a trial period without payment method.",
  "input_schema": {
    "type": "object",
    "properties": {
      "subscription_id": {"type": "string", "description": "The subscription ID, formatted like sub_XXXXXXXX"},
      "reason": {"type": "string", "enum": ["user_requested", "non_payment", "fraud"]}
    },
    "required": ["subscription_id", "reason"]
  }
}
```

The phrase "does not issue a refund" does real work here. It stops a whole class of mistakes where the model assumes a side effect that doesn't exist.

## Keep the set of tools small, with no overlap

Every extra tool raises the chance that the model picks the wrong one, when two tools have similar purposes.

A `search_users` and a `find_users` that do nearly the same thing with slightly different arguments is a **design bug**, not a harmless redundancy. It forces the model to guess which one is the real one.

Merge overlapping tools. When you genuinely need similar but distinct operations, make the difference **sharp** in both the name and the description, not subtle.

## Ask for arguments the model can actually fill in

A tool that needs an internal database ID the model was never given forces it to either fail, or invent a plausible-looking ID.

Arguments should be things the model can get from:

- the conversation,
- earlier tool results,
- values you've explicitly provided.

Not internal implementation details. If a tool really needs an internal ID, have an earlier tool call (like a lookup) return it. Then the model is passing real values forward, instead of inventing them.

## Error responses are part of the interface

A generic error string forces the model to guess how to recover. Structure tool errors so they carry enough information for the model to decide what to do next, without blindly guessing on another round trip.

```python
def cancel_subscription(subscription_id: str, reason: str) -> dict:
    sub = get_subscription(subscription_id)
    if sub is None:
        return {"ok": False, "error": "not_found", "message": f"No subscription with id {subscription_id}"}
    if sub.status == "canceled":
        return {"ok": False, "error": "already_canceled", "canceled_at": sub.canceled_at}
    return {"ok": True, "canceled_at": cancel(sub)}
```

An `already_canceled` error, with a timestamp, lets the model tell the user the accurate status, instead of retrying or apologizing vaguely.

## Handle parallel and sequential calls explicitly

Models that can call several tools in one turn will sometimes fire off calls that actually depend on each other's results, if your descriptions don't make that dependency clear.

If tool B needs tool A's output, say so in the description. Better still, design the interface so B **can't** be called without a value that only A produces. That makes the dependency part of the structure, instead of something the model has to infer from prose.

## Measure tool-selection accuracy on its own

Apart from whether the final answer was right, log and regularly review whether the model **chose the right tool** for each request, separately from whether it filled in the arguments correctly.

These are different failures, with different fixes:

- **Wrong tool chosen** usually means the names or descriptions are ambiguous.
- **Right tool, wrong arguments** usually means the schema is the problem, or the model can't get at the values it needs.

## A real way this goes wrong

An assistant gets a `delete_user(id)` tool, described as "remove a user".

- The model infers IDs from names, and calls delete on someone with the same name.
- It reports success, because the API returned 200 even for a missing ID.
- There's no confirmation step and no dry run, and the schema accepts `id` as any free string.

A safer design:

- A search tool returns candidates.
- Delete requires an exact ID taken from that list.
- Dry run is the default.
- The API returns a structured not-found error, which the model must pass on to the user.

The root mistake is a tool surface that reads like a natural-language wish list, instead of a typed, least-privilege API.

## When tool calling is the wrong tool

- If the user can click a button that calls your API, don't route it through a model.
- Tool calling is the wrong abstraction for a linear form with validation.
- Don't expose raw SQL or shell tools to an LLM in production.
- If you only need structured extraction, constrained decoding to JSON may be enough, with no tool loop.

Tools shine when the model has to choose among real side effects, backed by schemas and policy. They're overhead when there's a single function you should just call in code.
