---
title: "YOLO: Detection as One Regression Over a Grid, Not a Multi-Stage Pipeline"
slug: "yolo-you-only-look-once"
description: "Redmon et al. framed object detection as a single CNN pass that predicts boxes and class probabilities on a spatial grid. Speed as a product constraint, and the localization trade that later YOLO versions kept renegotiating."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Computer Vision
  - Object Detection
  - Research
sources:
  - title: "You Only Look Once: Unified, Real-Time Object Detection"
    author: "Joseph Redmon, Santosh Divvala, Ross Girshick, Ali Farhadi"
    publisher: "CVPR 2016"
    url: "https://arxiv.org/abs/1506.02640"
---

Detectors in the R-CNN family worked in two steps: first propose regions that might hold objects, then classify each region.

**YOLO** ("You Only Look Once"), from Redmon and colleagues, did it in one step:

1. Divide the image into an S×S **grid**.
2. Let each grid cell predict bounding boxes and class scores, all in **one forward pass**.
3. Train with a multi-part loss covering box coordinates, "objectness" (is there an object here?) and classification.

It was built for real-time speed (45 frames per second in the original paper's setting). The price: a coarse grid struggles with **small objects** and unusual shapes.

That trade-off *is* the paper.

- If you need to catch every distant pedestrian, a two-stage detector, or a later multi-scale YOLO, may win.
- If you need a camera loop on an embedded GPU, single-shot grid detection is still the shape of the solution, even though the 2016 backbone is long gone.

## The loss is a pile of carefully tuned heuristics

The loss combines several parts: box coordinates, a square-root trick for widths and heights, objectness versus class, and λ weights balancing box cells against empty cells.

It's deliberately unbalanced, because **most cells are empty**. If you reimplement YOLO and "simplify" it to plain cross-entropy, you'll train a classifier that ignores boxes. Read the loss section as carefully as production code.

**Non-maximum suppression (NMS)** is part of the system. The network outputs many overlapping boxes for the same object. That's expected, not a bug. NMS keeps the best one.

- Skip NMS, and you'll count three people where there's one.
- Apply it too aggressively, and you'll merge two people into one.

The thresholds belong in your evaluation, not just in a demo GIF.

## What didn't survive 2016

The specific GoogLeNet-like backbone, the 7×7 grid and two boxes per cell were choices of their era. Anchor-based and anchor-free descendants, FPN necks, and better assignment methods (like OTA) came later.

Citing Redmon to justify how you train a 2026 YOLOv8 is history, not a recipe. Citing it to justify **single-pass detection as your product architecture** is fair.

## An example: missing small objects

Picture warehouse SKUs on a distant shelf. Each grid cell is huge compared with the boxes, and recall collapses.

The fixes: raise the input resolution, add a finer grid or an FPN, or use a two-stage detector for the small objects.

The problem is the 2016 design assumption, not that "CNNs can't detect". Measure **AP on small objects** (AP_small), not just overall mAP.

## Common mistakes

- **Training on box coordinates that aren't normalized** to the right cell's frame of reference.
- **Class imbalance**, with empty cells dominating the loss.
- **Evaluating with different NMS settings** from production.
- **Ignoring letterboxing** (padding a non-square image to a square), so the boxes shift.

## Assignment in later YOLO versions

2016 YOLO's assignment rule (an object belongs to the cell its centre falls in, with two boxes per cell) isn't how YOLOv5 or v8 assign objects. If you debug a modern YOLO with the 2016 loss in your head, you'll misread objectness.

Use the 2016 paper to explain single-shot detection to a new teammate, then read the actual head you compiled.

Input letterboxing, stride and the list of class names must all match between training and the exported ONNX model. Most "YOLO is bad in production" tickets turn out to be a 4-pixel shift from preprocessing.

**Changing the classes means retraining the head**, not editing a prompt. If you add a class in a production YAML file but not in the weights, IDs will silently be dropped or remapped. Version the class-names file together with the ONNX model, the same way you'd version a tokenizer.

## What to take away

- When latency is the requirement, do detection in one network that predicts geometry and class together.
- Weight the loss so empty space can't dominate.
- Keep NMS (or a learned replacement) in both the shipped pipeline and the evaluation.
- Watch small-object AP when the grid is coarse.
- Use two-stage or multi-scale methods when recall on tiny objects is the business metric.
