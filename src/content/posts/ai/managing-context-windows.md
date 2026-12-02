---
title: "Managing Context Windows: Chunking, Summarization, and Memory"
slug: "managing-context-windows"
description: "Practical strategies for fitting long conversations and large documents into a context window without losing what actually matters."
publishedAt: "2026-06-23"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - LLMs
  - RAG
  - Context Windows
---

Large context windows solved the wrong problem.

Even with a million tokens available, dumping everything into the prompt makes quality worse:

- models pay uneven attention across long contexts,
- relevant details get **lost in the middle**,
- every extra token costs latency and money.

Managing context is still a real engineering discipline. A bigger window doesn't make it obsolete.

## Long context isn't free retrieval

It's tempting to skip building retrieval, and just pass the whole document set into a large context window. That works until it doesn't:

- **Cost** grows linearly with the tokens you send, on *every* call.
- **Latency** grows with input length.
- **Reliability** drops: models are worse at pulling out one specific fact buried in the middle of a huge context than a targeted retrieval of the three most relevant chunks would be.

Long context is best used when the model genuinely needs to reason **across** a whole document: synthesis, comparison, holistic review. It's not a substitute for retrieving the right five paragraphs.

## Conversation memory needs a policy, not just a buffer

The naive approach is to append every turn to the context, and drop the oldest turns when you hit the limit. That throws information away in an arbitrary order. It often loses the user's original goal from early in the conversation, while keeping recent small talk.

A better structure splits memory into tiers:

```python
class ConversationMemory:
    def __init__(self):
        self.pinned = []       # goal, key facts stated once, never dropped
        self.recent = []       # last N turns, verbatim
        self.summary = None    # rolling summary of everything older than `recent`

    def build_context(self):
        parts = [f"Key facts: {self.pinned}"]
        if self.summary:
            parts.append(f"Earlier in this conversation: {self.summary}")
        parts.append(f"Recent turns: {self.recent}")
        return "\n\n".join(parts)
```

- **Pinned**: the goal, and key facts stated once. Never dropped.
- **Recent**: the last few turns, word for word.
- **Summary**: a rolling summary of everything older.

When `recent` grows past a threshold, summarize its oldest part into `summary`, rather than dropping it. And keep pinned facts (stated preferences, the original request, IDs that were mentioned) out of the compaction entirely.

## Summarizing is lossy, so decide what you can afford to lose

Rolling summaries trade completeness for length. The failure is subtle: a summary written without knowing what will matter later can drop a detail the user refers to three turns after it was summarized away.

Two things help:

1. **Tell the summarizer to keep specifics** (numbers, names, IDs, decisions) over narrative flow. "The user asked about pricing" is worse than "the user asked about the $49/month Pro tier specifically".
2. **Keep the raw turns in storage**, even after they've been summarized out of the active context. Then a tool call can fetch the exact exchange if the summary turns out to have dropped something important.

## Position matters as much as content

Models pay more reliable attention to information near the **start** and **end** of the context than to content buried in the middle. This "lost in the middle" effect holds, to varying degrees, across most current model families.

When you control the order:

- put the highest-priority information (the actual user question, critical constraints) at the very start or the very end,
- put supporting material, which the model doesn't strictly need to answer correctly, in the middle.

## A rough decision guide

| Situation | Approach |
|---|---|
| Answering from a large, mostly-static corpus | RAG: retrieve, don't stuff |
| Long-running conversation with a human | Tiered memory: pinned facts + recent turns + rolling summary |
| Synthesizing or comparing across a whole document | Long context, deliberately, for that one call |
| Multi-step agent task | Structured scratchpad the agent writes to, not raw transcript replay |

The common thread: your context budget is a resource to allocate deliberately, like memory or bandwidth in any other system. It isn't a pool to fill until it overflows.

## A real way this goes wrong

A coding assistant stuffs the last 40 files into context, "so the model has everything". The relevant test is in file 41.

Then summarization memory compresses the conversation into one paragraph, and drops the constraint "do not migrate the database". The next turn proposes a migration.

A sliding window that kept the system contract and the latest tool results would have been safer than a lossy summary.

The root mistake is treating the context window as a junk drawer. Reserve tokens for:

- the policy,
- the retrieved snippets, with citations,
- the latest tool output.

Only summarize the middle of the chat, and check summaries against a checklist of things that must never be lost.

## When this machinery is the wrong tool

- If the task fits in a few thousand tokens, skip the memory machinery.
- Marketing about "infinite context" is a bad reason to stop retrieving. Attention still gets diluted, and cost still grows.
- Don't summarize legal text or numeric tables into prose.
- Don't use conversation memory instead of a proper database of user preferences that people can edit.
- Retrieval beats stuffing when the corpus is large. Stuffing beats retrieval when the input is one small spec the user just pasted.

Pick the cheapest option that still keeps the constraints whose loss would make a wrong answer expensive.
