---
title: "Faster R-CNN: Make Region Proposals a Network, Not an External Search"
slug: "faster-rcnn-real-time-object-detection"
description: "Ren et al. added a Region Proposal Network that shares features with Fast R-CNN so two-stage detection could run in near real time. Anchors, RoI pooling, and when two stages still beat one shot."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Computer Vision
  - Object Detection
  - Research
sources:
  - title: "Faster R-CNN: Towards Real-Time Object Detection with Region Proposal Networks"
    author: "Shaoqing Ren, Kaiming He, Ross Girshick, Jian Sun"
    publisher: "NeurIPS 2015"
    url: "https://arxiv.org/abs/1506.01497"
---

An object detector has to do two things: guess *where* objects might be (**proposals**), then decide *what* each one is and draw a tight box around it.

The earlier Fast R-CNN still relied on **Selective Search** for its proposals. That was a CPU algorithm, and it took up most of the running time.

**Faster R-CNN**, by Ren and colleagues, replaced it with a **Region Proposal Network (RPN)** that runs on the same convolutional backbone as the detector:

1. Slide a set of **anchors** (template boxes of several sizes and shapes) over every position of the feature map.
2. For each anchor, predict whether it contains an object (**objectness**), and how to adjust the box.
3. Feed the best proposals into the Fast R-CNN head, which pools each region (RoI pooling), classifies it and refines the box.

Because proposals and detection share features, the whole thing is one trained system.

Two-stage detection is still the accuracy default in many scientific and industrial systems, even after YOLO-style models got good. The idea worth stealing from the RPN is this: **if a search step is slow, replace it with a learned head.**

## Anchors are a built-in assumption

You place the same set of anchors at every position. If your objects look nothing like those shapes (long cables, tiny screws), matching anchors to objects suffers. Later "anchor-free" papers exist because this assumption leaks.

For a first two-stage detector, start with the paper's anchor sizes, then look at a histogram of your actual box shapes. Re-fitting anchors is cheaper than switching backbones.

**RoI pooling** (and later **RoIAlign**) mustn't round away the object. The Mask R-CNN paper introduced RoIAlign for exactly this, and it's what you'll run into when boxes are small. If you're still using coarse pooling in 2026, know why.

## Training in stages, or all together

The original paper describes a careful training sequence, so the RPN and the detector don't wreck each other. Later implementations train both together, adding up their losses.

If training diverges, try the staged recipe before inventing a new network neck.

Two-stage detectors have more losses: the RPN's classification and box losses, plus the head's classification and box losses. Log them separately. If the loss weights are wrong, one term will dominate.

## An example: starving the detector of proposals

In a crowded scene, the RPN's recall at 300 proposals is low. The detector never even sees many of the objects.

The fixes are on the RPN side: loosen the RPN's non-maximum suppression, add more anchors, or add a feature pyramid (FPN). Tweaking only the classifier head won't help.

Two stages means two places to fail. Track **RPN recall** as its own metric.

## Common mistakes

- **Different image scaling in training and serving**, which breaks the anchor sizes.
- **Sharing backbone weights** after training the RPN and detector at different strides.
- **Evaluating with perfect ("oracle") proposals**, then shipping with the RPN's real proposals.
- **Too few proposals** for dense scenes.

## Feature pyramids came later

The 2015 Faster R-CNN uses a single feature map at one stride. **Feature Pyramid Networks** (FPN, by Lin and colleagues) became the usual 2017 add-on for small objects.

If your "Faster R-CNN" is really Detectron2's defaults, you already have a pyramid, better pooling and a different learning rate schedule. Cite the 2015 paper for the RPN idea, but cite the stack you actually trained when you report mAP. Mixing those up is how a team ends up debugging the wrong decade's hyperparameters.

**Labelling policy matters as much as the RPN.** If annotators skipped boxes in crowded areas, the RPN learns to skip them too. Before raising the proposal count, check the recall of the *labels* themselves on a gold-standard set. Extra proposals can't fix missing supervision, and extra anchors won't invent boxes nobody drew.

## What to take away

- When you need two-stage accuracy, replace external proposal generators with a learned RPN on shared features.
- Fit your anchors to your actual box shapes.
- Track RPN recall separately from final mAP.
- Use RoIAlign-style pooling for small or precisely aligned objects.
- Choose a single-stage detector when your latency budget can't afford a second stage, and its accuracy on small objects is acceptable.
