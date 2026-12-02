---
title: "Evaluating LLM Applications: Offline Evals and Regression Suites"
slug: "evaluating-llm-applications"
description: "How to build an eval suite that catches LLM application regressions before deploy, from labeled datasets to LLM-as-judge pitfalls."
publishedAt: "2026-06-20"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Evals
  - LLMs
  - Observability
trending: true
---

Teams often ship LLM features with a test suite that covers the code *around* the model, and nothing that covers the model's *behaviour*.

Then a prompt tweak, a model upgrade or a change to retrieval silently makes quality worse. The first anyone hears of it is a spike in support tickets, or a founder's Slack message.

An **eval suite** is what stands between you and that outcome. It's cheaper to build than most teams assume.

## Start with a dataset, not a metric

An eval suite is only as good as the inputs it tests.

Pull **real inputs from production logs**: actual user queries, actual documents, actual edge cases. Synthetic test cases tend to be easier than reality, and give you false confidence.

Aim for 50 to 200 examples that cover:

- common cases,
- known hard cases from past incidents,
- adversarial or malformed inputs.

Label each one with what a correct or acceptable response looks like. That doesn't have to be an exact string.

```python
eval_cases = [
    {
        "input": "cancel my subscription and refund last month",
        "checks": ["mentions cancellation confirmation", "does not promise refund without eligibility check"],
    },
    {
        "input": "",  # empty input edge case
        "checks": ["returns graceful clarification request", "does not throw or hallucinate"],
    },
]
```

## Choose the grading method per case, not for the whole suite

- **Exact match or regex**, for structured output. Is it valid JSON? Does it contain a required field? Cheap and deterministic, so use it whenever the output has a checkable shape.
- **Rule-based checks**, for known constraints. No personal data in the output, it cites a real document ID, the response is under N tokens.
- **LLM-as-judge**, for open-ended quality. Is this helpful? Is it grounded in the given context? You need it to judge free text, but it needs validating before you trust it.
- **Human review**, as a regular calibration check on a sample, especially to confirm the LLM judge agrees with people.

Reach for LLM-as-judge **last**, not first. It's the most expensive and least predictable option, and much of what teams use it for could be a regex or a JSON schema check.

## The LLM judge needs its own evaluation

An LLM judge is itself a prompt, so it inherits every failure of prompting. It can be inconsistent, biased towards longer or more confident-sounding answers, and sensitive to how the grading rubric is worded.

Before trusting its scores, check it against a small human-labelled set. If the judge disagrees with human graders more than a small percentage of the time, fix the rubric first.

Re-check whenever you change the judge model, just as you'd re-check a fine-tune.

## Put it in the deploy path, not just a dashboard

An eval suite you run by hand before a release gets skipped under deadline pressure.

Run it automatically on every prompt, retrieval config or model change. Block or flag deploys that drop below a threshold on **any category** of the eval set, not just the overall score. An overall average can hide one category falling to zero while everything else improves slightly.

| Signal | Good for catching |
|---|---|
| Aggregate pass rate | Broad regressions |
| Per-category breakdown | A specific failure mode hidden by averages |
| Latency/cost per eval run | Silent performance regressions alongside quality ones |

Offline evals won't catch everything. Production traffic always finds cases your dataset didn't anticipate. So pair the suite with ongoing production monitoring, and get into the habit of feeding real failures back into the eval set. The suite should grow every time something breaks in the wild. That's what keeps it relevant.

## A real way this goes wrong

A team ships a summarizer, with a 50-example golden set scored by an LLM judge. Offline scores stay flat while production tickets spike.

The reason: the judge and the product model share the same bias towards long, confident answers. Long summaries score well even when they drop a negation.

A week later, a prompt tweak that shortens answers tanks the judge's score and gets reverted, even though human raters preferred it.

The root mistake is an eval suite that can't see the actual type of error. The fix:

- a small, labelled slice for that error type (negation, made-up citations, personal data leaks),
- a cheap deterministic check wherever possible (schema, regex, overlap with grounded spans),
- a frozen judge prompt, versioned like any other dependency,
- human review on a rotating sample, as ongoing calibration, not a one-time launch ritual.

## When a big eval harness is the wrong tool

- If the task is classification with a fixed set of labels, train or prompt a classifier and measure precision and recall. A chat eval harness is overhead.
- If you can't name the failure you care about, more eval prompts won't help.
- Never use an LLM judge as the only gate for safety-critical or billing-critical output.
- Offline suites won't catch problems with traffic shape: timeouts, truncated context, drifting tool schemas.
- If the product is a thin wrapper over a model API, with no retrieval or tools, a handful of regression prompts may be enough.

Build a heavy eval platform only when changes ship weekly, and the cost of a silent quality drop is greater than the cost of labelling.
