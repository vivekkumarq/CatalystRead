---
title: "How Tokenization Works and Why Engineers Should Care"
slug: "how-tokenization-works"
description: "A practical look at subword tokenization internals and the concrete ways tokenizer behavior affects cost, latency, and model quality."
publishedAt: "2026-06-26"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Tokenization
  - LLMs
  - Inference
---

Most engineers treat **tokenization** as a black box, until it explains a bug:

- a cost estimate that's wildly off,
- a model that's strangely bad at arithmetic,
- a prompt that behaves differently because of one leading space.

Understanding roughly how subword tokenizers work turns these from mysteries into predictable behaviour you can check.

## Why not just split on words or characters?

- **Character-level tokenization** keeps the vocabulary tiny, but makes sequences extremely long. Every model call has to process far more tokens for the same text, which is slower and more expensive.
- **Word-level tokenization** keeps sequences short, but the vocabulary explodes. Every inflection, typo and rare word needs its own slot, and the model can't handle words it has never seen.

**Subword tokenization**, using algorithms like **byte-pair encoding (BPE)**, splits text into a fixed vocabulary of frequently occurring chunks:

- common words stay whole,
- rare words split into pieces,
- any input, including typos and unseen words, can always be represented.

```python
# Conceptual BPE: start from characters, iteratively merge the most frequent pair
vocab = set(all_characters)
corpus = tokenize_to_chars(training_text)

for _ in range(num_merges):
    pair_counts = count_adjacent_pairs(corpus)
    most_common = max(pair_counts, key=pair_counts.get)
    corpus = merge_pair(corpus, most_common)
    vocab.add(most_common)
```

BPE starts from single characters, then repeatedly merges the most frequent pair into a new token. The result: a common word like "the" becomes a single token, while a rare or made-up word like "catalystread" might split into two or three pieces.

## Token count isn't word count

The most immediate consequence: cost and context limits are measured in **tokens**, and the ratio of tokens to words varies with language, formatting and content.

- English prose averages roughly 1.3 tokens per word.
- Code, JSON and non-English languages (especially non-Latin scripts) can run much higher.
- Some languages take two to four tokens per word, because the vocabulary was trained mostly on English text.

If you estimate cost or context budget from word counts, you'll consistently underestimate anything that isn't plain English prose.

```python
# Rough estimate only — always verify with the actual tokenizer
def estimate_tokens(text: str) -> int:
    return int(len(text.split()) * 1.3)  # breaks down badly for code/JSON/non-English
```

When cost accuracy matters, use your model's actual tokenizer library. The estimate above is fine for a rough dashboard, not for billing.

## Whitespace and formatting are part of the token

A subtle but real trap: whether a token includes a leading space depends on the tokenizer. `" hello"` and `"hello"` can be completely different tokens.

This matters when you build prompts by joining strings in code. An extra or missing space can change which tokens the model actually sees, not just how many.

## Tokenization explains a class of model weaknesses

Models have historically struggled with character-level tasks: counting the letters in a word, reversing a string, some arithmetic.

Part of the reason is that the tokenizer hands the model **subword chunks**, not individual characters. So the model never directly "sees" the letters it's being asked to manipulate.

A model asked to count the R's in "strawberry" may be working from tokens like `straw` + `berry`, not `s-t-r-a-w...`.

Training techniques have improved this, but it's still a useful mental model for why some tasks are surprisingly hard for otherwise capable models.

## Practical takeaways

- **Measure token counts with the real tokenizer** before shipping cost estimates. Don't extrapolate from word counts, especially for non-English or structured content.
- **Be consistent about whitespace** when building prompts in code. Don't assume joining strings has no effect on tokenization.
- **Suspect tokenization first** when a model fails a character-level task. The fix might be asking it to work with the text differently (for example, spacing out the letters), rather than a better model.

## A real way this goes wrong

- A billing feature charges customers per "word", while the vendor bills per token. A customer pastes a JSON blob full of braces and UUIDs. The UI shows 400 words. The invoice shows 3,200 tokens.
- Another team sets `max_tokens=256`, thinking that means 256 words, and silently truncates legal clauses.
- A third team splits text on spaces for a RAG chunker. It cuts Korean text and German compound words badly, and retrieval recall ends up worse than on the English evaluation set.

The root mistake is treating tokens as words. Count with the same tokenizer the model uses, budget prompts in tokens, and test chunking on the languages you actually serve.

Log prompt tokens, completion tokens and cached tokens separately, or your cost model will lie to you.

## When this is the wrong rabbit hole

- You don't need to lecture the team on BPE to ship a prototype. But you do need the vendor's tokenizer for anything involving money, truncation or multilingual chunking.
- Don't build a custom tokenizer to save a few tokens, unless you're training a model.
- Character-length limits are a poor stand-in for context windows.
- If you only call an embeddings model, still use *that* model's tokenizer to size your chunks.
- If the real bug is sending an entire HTML page as context, tokenization isn't the problem.

Measure first. Then worry about subword splits.
