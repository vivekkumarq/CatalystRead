---
title: "LSTM: Gated Memory So Gradients Can Survive Long Sequences"
slug: "lstm-long-short-term-memory"
description: "Hochreiter and Schmidhuber introduced constant-error carousels and multiplicative gates so recurrent nets could learn lags far beyond vanilla RNN horizons. What still applies after transformers, and how to not implement a broken gate."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Sequence Models
  - Deep Learning
  - Research
sources:
  - title: "Long Short-Term Memory"
    author: "Sepp Hochreiter, Jürgen Schmidhuber"
    publisher: "Neural Computation, 1997"
    url: "https://www.bioinf.jku.at/publications/older/2604.pdf"
---

A basic **recurrent neural network (RNN)** multiplies its hidden state by the same matrix at every time step. If that matrix's scale is even slightly off, gradients either **explode** or **vanish** as they travel back through many steps. Then the network can't learn connections that are tens or hundreds of steps apart.

**LSTM** (long short-term memory) fixes this with two ideas:

- A **cell state**, designed to carry information forward almost unchanged from step to step (a near-identity path).
- **Learned gates** that *multiply* to control the flow: what to write into the cell, what to erase, and what to read out. These are the input, forget and output gates. (The forget gate came from a later refinement.)

Hochreiter and Schmidhuber's 1997 paper is the analysis of vanishing errors, plus this "constant error carousel". It isn't the exact `nn.LSTM` you import from a 2026 framework.

The forget gate everyone uses today was popularized later, by Gers and colleagues. If you implement "LSTM from the 1997 equations" and compare it with PyTorch, the two won't match. Read a modern reference implementation for production code. Read 1997 for *why gates exist*.

## Why transformers didn't kill the idea

Attention mixes information across the whole sequence at once, without one long path through time. LSTMs still appear in small on-device models, some speech systems, and as a teaching baseline.

More importantly, the **gated identity path** is the same instinct behind residual networks and the transformer's residual stream: by default, carry the state forward, and learn only the change.

If you design a custom recurrent block without such a highway, you'll rediscover 1997 the hard way.

Training still needs gradient clipping, good initialization, and sometimes truncated backpropagation through time. LSTM didn't solve vanishing gradients forever. It delayed them long enough to learn useful time lags on the tasks of its day.

## Peepholes, bidirectional LSTMs and stacking

Peephole connections, bidirectional LSTMs and multi-layer stacks are later standard tools.

Be careful with **bidirectional** LSTMs: they read the sequence backwards too, so they see the future. That's wrong for true real-time decoding. People still paste `bidirectional=True` into streaming taggers. That isn't Hochreiter's fault.

## An example: initializing the forget gate

Initializing the forget gate's bias to a positive value, so it starts out "remembering", helps training over long sequences. A zero bias can make the cell start out useless.

If your LSTM can't learn a simple task like "copy this input 50 steps later", check the forget bias, and check that you aren't feeding the target in as input (teacher forcing can leak it). That copy task is still a good unit test for any recurrent core.

## Common mistakes

- **Backpropagating through 10,000 steps** with no truncation or checkpointing, running out of memory, then declaring "LSTM is dead".
- **Using an LSTM for bag-of-words problems**, where word order doesn't matter.
- **Deep stacks of LSTMs without residual connections.**
- **Comparing an untuned LSTM against a tuned transformer** on a huge corpus, and calling it science.

## The framework LSTM is a bundle

`nn.LSTM` includes the later gates, optional projections and support for packed sequences. **Packed padded sequences** are how you stop the recurrence from running over padding.

If you hand-write a cell to reproduce a paper, test it on a known delay task, and against finite-difference gradients on a tiny example.

Most reports of "LSTM is unstable" are really exploding gradients from unbounded inputs, or a learning rate copied from an Adam-plus-transformer recipe. Clip gradients, lower the learning rate, and check that the cell state isn't NaN after 100 steps of random noise.

Layer-normalized LSTMs (from later work) are often easier to train than the 1997 cell in deep stacks. If you need a recurrent core in 2026, consider an LN-LSTM, or a small state-space model, before spending a week debugging raw LSTM initialization. Keep 1997 as the explanation of why gates exist.

## What to take away

- When you need long time lags with step-by-step computation, put a multiplicative gate on a near-identity state.
- Initialize forget-style gates to remember, and test on a synthetic delay task.
- Keep the core one-directional for streaming.
- Prefer transformers when you have parallel hardware and the budget for long-range mixing.
- Don't drop residual, highway-style thinking just because you've left RNNs behind.
