---
title: "Streaming LLM Responses: UX and Backend Plumbing"
slug: "streaming-llm-responses"
description: "How to implement LLM response streaming end to end, from server-sent events to handling structured output and mid-stream tool calls."
publishedAt: "2026-08-03"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Streaming
  - LLMs
  - Backend
---

Streaming isn't optional polish for an LLM product. It's the difference between a response that feels instant and one that feels broken.

Generation really does take seconds for anything beyond a short answer, and a blank loading spinner for five seconds reads as a hang.

But streaming touches more of the stack than people expect. The model call, the backend transport and the frontend rendering all have to cooperate.

## Server-sent events are the default transport, and that's fine

WebSockets get suggested for streaming more often than they're needed.

In the common case, the server pushes tokens to the client, and the client doesn't need to send anything back mid-stream. For that, **server-sent events (SSE)** are the better fit:

- simpler to implement,
- work through standard HTTP infrastructure, with no special proxy setup,
- reconnect automatically in most client libraries.

Reach for WebSockets only when you really need two-way communication mid-stream, like a voice interface, or collaborative editing alongside the LLM output.

```python
from fastapi import FastAPI
from fastapi.responses import StreamingResponse

app = FastAPI()

@app.post("/chat")
async def chat(request: ChatRequest):
    async def event_stream():
        async for chunk in llm_client.stream(request.messages):
            yield f"data: {json.dumps({'delta': chunk.text})}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
```

## Buffer sensibly, not token by token

Sending every single token to the client the instant it arrives sounds ideal. In practice it adds network overhead, and on the frontend, rendering looks choppy when tokens arrive at uneven intervals.

A small server-side buffer smooths this out: flush every N milliseconds, or at each complete word or sentence, rather than every token. The buffering window is well under what a person notices as delay, so it adds no meaningful latency.

## Structured output and streaming pull against each other

A JSON object can't be parsed until it's complete. So naively streaming structured output either shows the user raw, half-formed JSON, or forces you to wait for the full response, which throws away the point of streaming.

Two practical approaches:

- **Stream a plain-language explanation first**, and attach the structured data at the end, once it's complete.
- **Use a streaming JSON parser on the client**, which renders the parts that are already complete and valid. For example, show list items as each one finishes, instead of waiting for the whole array.

```typescript
// Partial JSON parsing pattern: render what's complete, ignore what isn't
function renderPartialResults(partialJson: string) {
  const completeItems = extractCompleteArrayItems(partialJson, "results");
  completeItems.forEach(renderResultCard);
}
```

## Tool calls mid-stream break the simple model

Sometimes a response includes a tool call partway through: the model streams some text, pauses to call a tool, then continues.

Your frontend then needs **separate event types** for:

- text deltas,
- a tool call starting,
- a tool call's result,
- the text continuing.

Don't treat it all as one undifferentiated text stream. Design the event schema up front with a `type` field, not just raw text chunks, so the frontend can show tool activity ("looking up your order...") differently from the model's prose.

```json
{"type": "text_delta", "text": "Let me check that for you."}
{"type": "tool_call_start", "tool": "lookup_order", "args": {"order_id": "48213"}}
{"type": "tool_call_result", "tool": "lookup_order", "result": {"status": "shipped"}}
{"type": "text_delta", "text": " Your order shipped yesterday."}
```

## Handle disconnects and cancellation explicitly

Users close tabs and click stop buttons mid-generation. If the backend doesn't handle that, you keep generating (and paying for) tokens nobody will ever see.

Wire both the client disconnecting (the SSE connection closing) and an explicit stop button to **actually cancel the upstream model call**, not just stop forwarding data to a client that's gone. Otherwise your costs grow with abandoned requests, which on a chat-heavy product are a bigger share of traffic than you'd think.

## A real way this goes wrong

A UI streams tokens into a markdown renderer.

- Mid-stream, the model starts a table, and the renderer flashes a broken layout.
- Then the connection drops, and the UI is left with a half-sentence that looks like a final answer.
- The client retries and starts a second stream, so the user sees two overlapping drafts.
- The backend is billed for both, because cancellation was never wired to the provider request.

The root mistake is treating a stream as a pretty-printed version of a complete string. Instead:

- buffer in display units (sentences, code fences),
- mark incomplete state clearly in the UI,
- pass the abort through to the provider,
- save the message only when the stream completes, or when the user explicitly saves a partial one.

## When streaming is the wrong tool

- JSON that must parse.
- Batch jobs.
- Answers shorter than a round trip you wouldn't even notice.

Streaming also complicates caching, moderation (you may need to hold back output until a sentence passes a filter) and billing transparency.

Don't stream into a form field that users then submit as if it had been validated. If you must moderate, a short wait before the first token, plus a check on the complete message, can be safer than token-by-token injection into HTML.

Use streaming where perceived latency matters, and the contract is "draft in progress".
