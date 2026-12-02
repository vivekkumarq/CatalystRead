---
title: "Multimodal Models in Real Products: Use Cases and Constraints"
slug: "multimodal-models-in-real-products"
description: "Where multimodal LLMs earn their cost in production products today, and the practical constraints around images, documents, and audio."
publishedAt: "2026-07-30"
updatedAt: "2026-09-16"
category: "AI"
tags:
  - AI
  - Multimodal
  - LLMs
  - Product
---

Multimodal models (ones that take images, and sometimes audio or video, as well as text) get demoed with impressive one-off examples: reading a photo of a whiteboard, explaining a meme.

Then teams try to build a product feature on it, and discover that the gap between "can technically do this" and "reliable enough to ship" is wider than the demo suggested.

The use cases that really work in production tend to be **narrower and more structured** than the demos imply.

## Where it reliably earns its cost

**Document understanding** is the strongest production use case today: pulling structured data out of invoices, forms, receipts and IDs.

The task is bounded. The model is finding and transcribing information that's actually there in the image, not reasoning about ambiguous visual content.

Combined with **structured output** (a JSON schema the extraction must match), this replaces a lot of what used to need dedicated OCR plus template-matching pipelines. It also copes with variations in document layout that brittle template systems choke on.

```python
response = client.messages.create(
    model="your-model-id",
    max_tokens=500,
    messages=[{
        "role": "user",
        "content": [
            {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": image_b64}},
            {"type": "text", "text": "Extract vendor name, invoice date, and total amount as JSON."},
        ],
    }],
)
```

**Understanding UIs and screenshots** is another solid use case: reading error states, or describing what's on screen for accessibility or support triage. It's grounded in exactly what's visible, rather than open-ended visual reasoning.

## Where it's still shaky

**Precise spatial reasoning** is still unreliable across most current multimodal models: exact counting, precise measurement, fine-grained localization ("is this exact region a defect?").

If your use case needs the model to count objects precisely, or measure something within tight tolerances, don't rely on the multimodal model alone. Use it for rough classification, and pair it with a purpose-built computer vision model for anything that needs precision.

**Reading charts and graphs** is better than it used to be, but still error-prone on dense or unusually formatted charts. Verify the outputs wherever a misread number has real consequences, like financial data or medical charts, rather than trusting the extraction wholesale.

## Cost and latency aren't the same as text-only calls

Images use a significant number of tokens, depending on resolution. A high-resolution image can cost more tokens than a fairly long paragraph of text, and that multiplies with the number of images per request.

For document-heavy workflows processing many pages, this adds up fast enough to be a real line item, not a rounding error.

| Consideration | Practical guidance |
|---|---|
| Image resolution | Downscale to the minimum resolution the task needs before sending. Most extraction tasks don't need full resolution |
| Multi-page documents | Consider splitting and processing pages separately with cheaper routing for pages unlikely to contain the target data |
| Video/audio | Check whether your provider processes these natively or requires pre-extraction to frames/transcripts. Costs and latency differ significantly |

## Design the product to fail gracefully

Multimodal extraction should never be a silent, trust-the-output pipeline for anything that matters:

- show confidence where the model can express it,
- check extracted structured data against sensible ranges, just as you would for text-based structured output,
- give users an easy way to correct extracted fields, instead of assuming perfect accuracy.

Products that succeed with multimodal features treat the model as a **fast first-pass assistant** that a person or a downstream validator checks, not as the final authority. The same pattern that works for text-based LLM features carries over here. The failures are just visual instead of textual.

## A real way this goes wrong

An expense app sends phone photos of receipts to a multimodal model, and books amounts straight from the JSON it returns.

On a dim photo, the model reads `89.00` as `39.00`, and invents a merchant that "looks similar" to a logo it knows. There's no second pass checking the digits against the image, and no confidence threshold that sends low-quality photos to a person. A user with a handwritten tip line gets a confident, wrong total.

The root mistake is trusting open-ended visual reasoning with money. Instead:

- constrain the output to a schema,
- require the model to quote bounding boxes, or raw crops, for amounts,
- reject blurry inputs,
- keep a human review queue for totals above a limit, or below a confidence score.

## When multimodal is the wrong tool

- For a fixed-layout PDF with a template, classic OCR plus field extraction may be cheaper and more stable.
- Medical imaging diagnosis, without a regulated pipeline.
- "Describe this meme" as a paid product feature.
- Don't send full-resolution video when a keyframe and a transcript will do.
- If the image only exists to extract a barcode, use a barcode library.

Reach for multimodal models when layouts vary, and you can check the extraction against business rules.
