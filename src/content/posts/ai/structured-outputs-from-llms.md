---
title: "Structured Outputs from LLMs: JSON Schemas and Validation"
slug: "structured-outputs-from-llms"
description: "How to reliably get valid, typed JSON out of an LLM in production, from schema-constrained decoding to validation and repair strategies."
publishedAt: "2026-06-29"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - LLMs
  - JSON Schema
  - Prompt Engineering
trending: true
---

Getting an LLM to produce valid JSON used to mean begging in the prompt ("respond only with valid JSON, no other text"), plus a regex to strip markdown fences off the response.

That approach still fails often enough in production to need a fallback path.

The better answer has three layers:

1. **Constrain** generation where you can.
2. **Validate** whatever comes out.
3. Have a defined **repair** strategy for the rest.

## Constrained decoding beats prompting alone

Most model providers now support **schema-constrained generation**. The model's output is restricted, token by token, so it can only produce sequences that match a JSON schema.

This isn't the model "trying harder" to follow instructions. The decoding process itself rules out invalid tokens.

When it's available, use it. It wipes out the whole class of "almost valid JSON" failures that prompt-only approaches still produce.

```python
from pydantic import BaseModel

class TicketClassification(BaseModel):
    category: str
    priority: int  # 1-5
    requires_human_review: bool

response = client.messages.create(
    model="your-model-id",
    max_tokens=200,
    tools=[{
        "name": "classify_ticket",
        "input_schema": TicketClassification.model_json_schema(),
    }],
    tool_choice={"type": "tool", "name": "classify_ticket"},
    messages=[{"role": "user", "content": ticket_text}],
)
```

Routing structured extraction through a **tool call**, rather than free-text generation, is the most reliable pattern available today. The model is generating a function call, not prose it hopes looks like JSON.

## Schema design affects reliability, not just correctness

A schema can be technically valid, and still be hard for a model to fill in reliably.

- **Prefer enums to free text** when the set of valid values is known. The model picks from a closed set, instead of generating a string that has to match exactly.
- **Keep required fields to a minimum.** Every required field is a chance for the model to have nothing sensible to put there, and either fail or make up a value.
- **Shape nested structures the way a person would naturally describe the data.** A schema that fights the model's natural way of organizing an answer gets filled in worse than one that goes with the grain.

```json
{
  "type": "object",
  "properties": {
    "category": {"type": "string", "enum": ["billing", "bug", "feature_request", "other"]},
    "priority": {"type": "integer", "minimum": 1, "maximum": 5},
    "requires_human_review": {"type": "boolean"}
  },
  "required": ["category", "priority", "requires_human_review"]
}
```

## Validate even when generation is constrained

Constrained decoding guarantees output with the right **shape**, not output with the right **meaning**.

A `priority` field can be a valid integer between 1 and 5, and still be the wrong priority for the ticket.

Run the output through your normal application-level validation (range checks, consistency between fields, business rules), just as you would for any external input. Because that's exactly what it is.

## Have a repair path, not just a retry

When validation fails, escalate through three strategies:

1. **Reprompt with the error.** Send the invalid output and the specific validation error back to the model, and ask it to fix just that field. It's cheap, and usually works for minor issues.
2. **Retry with a lower temperature, or a stronger model.** If reprompting keeps failing, the task may be genuinely hard for the current setup.
3. **Fall back to a safe default, and flag it for review.** When retries aren't worth the latency, degrade gracefully. A low-confidence default plus a human-review flag beats a hung request or a crash.

**Log every validation failure**, with the input and the malformed output. These logs are your best source for improving the schema and the prompt.

A field that fails validation again and again usually means the schema is asking for something the model doesn't have enough information to produce reliably. That's a design problem, not a model problem.

## A real way this goes wrong

A pipeline asks for JSON in the prompt, and runs `json.loads` on the reply.

- About one response in 40 wraps the object in markdown fences, or drops a comma after a long string.
- The job then retries the whole 8k-token prompt, doubling the cost.
- A "repair" prompt sometimes invents a field that was never in the source.

Schema-constrained decoding would have made the fence impossible. Validation should fail closed: when a required field is missing, retry with only the schema error, not a free-form rewrite.

The root mistake is treating JSON as a vibe. Constrain generation, validate against the same schema, and repair only by filling missing keys from the source text, never by letting the model invent values.

## When structured output is the wrong tool

- When you need unconstrained prose.
- A JSON schema won't make facts true. It only makes the types parse.
- Don't wrap a single enum classification in an elaborate schema.
- If the provider has no constrained API, a grammar-based parser with a small retry budget beats an unbounded chat.
- Avoid schemas nested so deeply that the model collapses into empty arrays.

Structured output is for the boundaries between models and code. It isn't for replacing your database types with whatever keys the model felt like today.
