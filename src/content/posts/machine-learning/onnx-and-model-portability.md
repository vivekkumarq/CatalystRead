---
title: "ONNX and the Case for Model Portability"
slug: "onnx-and-model-portability"
description: "Why exporting models to ONNX solves real deployment problems, plus the conversion pitfalls that catch teams off guard the first time they try it."
publishedAt: "2026-06-10"
updatedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - MLOps
  - Model Portability
  - Python
---

A common and annoying problem: you trained a model in PyTorch, but you need to serve it from a C++ application, a mobile app, or a serving stack that standardized on TensorFlow years before your team existed.

**ONNX** (Open Neural Network Exchange) exists to make the framework you trained in irrelevant to the framework, or language, you deploy in.

## What ONNX is

ONNX defines a standard format for a model's **computational graph**:

- **nodes** are operations, like convolution, matrix multiplication or activation functions,
- **edges** are the tensors flowing between them.

Any framework that can export to this format, and any runtime that can run it, can work together.

You train in PyTorch, export to ONNX, and run inference with **ONNX Runtime** from Python, C++, C#, Java or JavaScript. PyTorch doesn't need to be installed anywhere near your serving environment.

```python
import torch

model.eval()
dummy_input = torch.randn(1, 3, 224, 224)

torch.onnx.export(
    model,
    dummy_input,
    "model.onnx",
    input_names=["input"],
    output_names=["output"],
    dynamic_axes={"input": {0: "batch_size"}, "output": {0: "batch_size"}},
    opset_version=17,
)
```

The `dynamic_axes` argument matters more than it looks. Without it, the exported graph locks in a fixed batch size. You'll get a confusing shape-mismatch error the first time you run inference with any batch size other than the one you happened to export with.

## Running the exported model

```python
import onnxruntime as ort
import numpy as np

session = ort.InferenceSession("model.onnx", providers=["CPUExecutionProvider"])
input_name = session.get_inputs()[0].name
result = session.run(None, {input_name: np.random.randn(1, 3, 224, 224).astype(np.float32)})
```

ONNX Runtime usually runs noticeably faster than the training framework's normal ("eager") inference. It applies graph-level optimizations, like fusing operators, pre-computing constants and removing redundant nodes. A training framework doesn't bother with these, because training cares more about flexibility than inference speed.

## Where conversion breaks

**Custom layers or operations** with no direct ONNX equivalent are the most common failure. A new attention variant, or a custom layer built into the forward pass, often fails to export cleanly, or exports as an operator the target runtime can't run.

**Control flow** is another common source of subtly wrong exports: `if` statements or loops that depend on tensor values, not decisions made at trace time. By default, `torch.onnx.export` *traces* the model: it records the exact path taken for the dummy input you gave it, not the general logic.

```python
# This branches on a Python bool, not a tensor value — traces fine but
# silently bakes in whichever branch the dummy input happened to take
if some_config_flag:
    x = layer_a(x)
else:
    x = layer_b(x)
```

**Always check the numbers after converting**, not just whether it exported. A model can export with no errors and still produce different outputs from the original:

```python
torch_output = model(dummy_input).detach().numpy()
onnx_output = session.run(None, {input_name: dummy_input.numpy()})[0]
np.testing.assert_allclose(torch_output, onnx_output, rtol=1e-3, atol=1e-5)
```

## When portability is worth the effort

| Situation | ONNX worth it? |
|---|---|
| Serving stack is a different language than training (C++, Java, mobile) | Yes, often the only practical bridge |
| Need faster CPU inference without a GPU in the serving path | Yes: graph optimizations often help meaningfully |
| Same framework end-to-end, GPU available, latency already fine | Usually not: added conversion step for limited benefit |
| Model uses heavy custom ops with no ONNX equivalent | Only after confirming export actually works cleanly |

The honest summary: ONNX gives you deployment flexibility, and often real speed, at the cost of an extra validation step in your release process. You're now shipping two artifacts, the training checkpoint and the exported graph, and you must confirm they agree before either one reaches production.

## A real way this goes wrong

- A PyTorch model is exported to ONNX without pinning the opset version, or testing numeric tolerance.
- A custom layer silently falls back. Scores on the GPU differ from ONNX Runtime on CPU, by just enough to flip a fraud threshold.
- The dynamic axes are wrong, so a batch of 1 works and a batch of 8 crashes in the sidecar.

The root mistake is treating export as a checkbox. Use golden tests on fixed inputs, pin the runtime versions, and document a difference that's small enough not to change any decision.

## When ONNX is the wrong tool

- If you can serve with the same runtime you trained in, you may not need it.
- It can't save a model that uses operations the converter can't express.
- Don't export every week without tests.

Use ONNX when you must mix training and serving ecosystems, and you're ready to police the numbers.
