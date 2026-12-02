---
title: "Whisper: Speech Recognition as Large-Scale Supervised Multitask Training"
slug: "whisper-robust-speech-recognition"
description: "Radford et al. trained a single encoder-decoder on 680k hours of noisy web audio and many languages. Why weakly labeled scale beat many specialized ASR stacks, and where it still fails."
publishedAt: "2026-10-07"
category: "AI"
tags:
  - AI
  - Speech
  - Transformers
  - Research
sources:
  - title: "Robust Speech Recognition via Large-Scale Weak Supervision"
    author: "Alec Radford, Jong Wook Kim, Tao Xu, Greg Brockman, Christine McLeavey, Ilya Sutskever"
    publisher: "arXiv 2022"
    url: "https://arxiv.org/abs/2212.04356"
---

For a decade, production speech recognition (ASR) was a **pipeline**: an acoustic model, a pronunciation dictionary and a language model, often with a domain-specific fine-tune on top.

**Whisper** treats transcription as **sequence-to-sequence** on log-mel spectrograms (a picture of the audio's frequencies over time). Special tokens tell it:

- which language,
- which task (transcribe, or translate),
- whether to output timestamps.

It was trained on **680,000 hours** of audio paired with transcripts collected from the web, filtered rather than hand-curated in a studio.

The result that mattered to engineers was **robustness**.

Models trained on clean, read-aloud speech fall over on YouTube, accents and background noise. Whisper's bet was that the mess *is* the training distribution.

- Zero-shot English transcription on several out-of-distribution test sets came close to, or beat, fine-tuned specialist systems.
- Multilingual transcription and translation into English came from the same checkpoint.

That's why so many products started from off-the-shelf Whisper weights, instead of a Kaldi recipe.

## Task tokens are the control panel

The decoder is a language model over a byte-level BPE vocabulary, plus the task tokens. You can ask for timestamps, translation or a language ID.

Those tokens aren't a product afterthought. They're how **one set of weights serves many endpoints**. Strip them and decode like a plain captioner, and you give up the paper's interface.

The encoder is a convolutional stem, plus a transformer over audio frames.

**Chunking long files** (the original recipe uses 30-second windows) is a production detail you'll re-learn the first time a two-hour meeting runs out of memory, or loses context at chunk boundaries. Overlapping and stitching chunks is a systems problem the paper's short evaluation clips don't fully simulate.

## Weak labels, strong filters

Web transcripts are wrong, misaligned, and sometimes machine-generated. The authors **filter** them, and that filtering is the real craft.

If you copy "train on all the audio we can download" without the filters, you'll train a model that transcribes ads, repeats itself, and hallucinates YouTube-style title case.

**Whisper hallucinating on silence and non-speech** is a known operational problem. The decoder is a language model, and it will talk if you let it.

**Language identification and code-switching** are still sharp edges. A meeting that flips between languages can get a single language token for a chunk, and then a bad transcript. Don't treat the paper's multilingual averages as a promise for your bilingual call centre, without measuring that exact mix.

## An example: a meeting pipeline

1. Split the call into speech segments with voice activity detection (VAD).
2. Run Whisper on each chunk with `transcribe`, forcing English if your product is English-only.
3. Merge the timestamps.
4. Add a rejection rule: if the audio is near silence and the decoder still emits a full sentence, drop it.
5. Measure word error rate (WER) on a private 50-hour set, not on LibriSpeech test-clean.

The paper already told you that clean, read speech is the easy number.

## Common mistakes

- **Hallucinated captions on music, silence or jingles.** Gate the input with an energy check or a speech classifier.
- **Timestamps drifting after stitching 30-second windows.** Overlap the windows, and constrain the timestamps.
- **Fine-tuning on 20 hours of in-domain audio**, and destroying the multilingual robustness you'll need next quarter.
- **Measuring only WER**, when your product needs to know who spoke, or to redact personal data. Whisper doesn't do speaker diarization.

## What to take away

- When your real audio comes from the internet, prefer large, noisy, weakly labelled training data over a small clean set.
- Put task and language control into tokens, so one model serves transcription, translation and timestamps.
- Filter web labels. Scale without filters is garbage in.
- Add silence and hallucination guards in the serving path.
- Don't use plain Whisper as a speaker-attributed archive that's safe for personal data, without extra systems.
