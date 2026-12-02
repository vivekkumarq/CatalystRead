---
title: "Segment Anything: A Promptable Foundation Model for Image Masks"
slug: "segment-anything-foundation-vision"
description: "Kirillov et al. built a ViT image encoder, a prompt encoder, and a mask decoder trained on a billion masks. Why promptable segmentation is a product interface, not just a COCO score."
publishedAt: "2026-10-08"
category: "AI"
tags:
  - AI
  - Computer Vision
  - Foundation Models
  - Research
sources:
  - title: "Segment Anything"
    author: "Alexander Kirillov et al."
    publisher: "ICCV 2023"
    url: "https://arxiv.org/abs/2304.02643"
---

Classic segmentation models output a **fixed** set of class labels for each pixel. **Segment Anything (SAM)**, from Kirillov and colleagues, outputs masks for *whatever you point at*.

It has three parts:

- a **heavyweight image encoder**, run once per image,
- a cheap **prompt encoder**,
- a cheap **mask decoder**.

You give it **prompts**: points, boxes or rough masks. It returns valid object masks, including several possible masks when the prompt is ambiguous.

The **data engine** is the other half of the paper. A model-in-the-loop annotation process produced the **SA-1B** dataset, at a scale that made "foundation model" more than a slide title.

The engineering interface is **interactive and composable**:

- A user clicks.
- A detector's box becomes a prompt.
- A text-to-box model can feed SAM.

When the product manager adds "also segment the cable", you don't retrain a 150-class head. You prompt a masker.

## Ambiguity is part of the spec

A click on a person might mean the person, their shirt or their hand. SAM predicts **several masks**, with a confidence-like score for each, so your application can choose.

If you take only the first mask and call the model wrong, you've ignored the paper.

- **Interactive tools** should show the alternatives.
- **Batch pipelines** should define a policy for choosing: the largest mask, the highest score, or a class from another model.

**The image encoder is where the cost is.** Spread that cost: encode the image once, then decode many prompts. That's why demo UIs feel instant after the first pass, and why naive per-click runs of the full model feel broken.

If you serve SAM behind a detector that proposes 300 boxes, you still want just one image embedding.

## A data engine, not just an architecture

They cycled between three stages: assisted manual annotation, semi-automatic annotation, and fully automatic mask generation.

The **diversity** of the resulting masks is why SAM transfers zero-shot to new kinds of images as well as it does.

If you fine-tune SAM on 200 in-domain images with sloppy polygons, you can destroy that generality. Measure performance on the kinds of images you *didn't* train on.

**SAM doesn't know classes.** It will happily mask a stain, a shadow or a reflection. Downstream, you still need a classifier, a tracker or a person. Treating SAM as a panoptic segmenter that names things is a category error.

## An example: a detector plus SAM

A warehouse camera:

1. A YOLO-style detector finds "pallet".
2. Its boxes are fed to SAM, which returns cleaner masks than the detector's rough output.
3. Area and overlap features from those masks feed a stacking heuristic.

The failures you'll see: the detector misses a pallet, SAM snaps to the floor instead of the pallet, or overlapping pallets come back as one merged mask.

You keep the detector's **class** and SAM's **geometry**, and log masks with unusual areas. That composition is how the paper intends SAM to be used, not as a replacement for a 1,000-class ADE20K model.

## Common mistakes

- **Tiny objects and thin structures.** Foundation masks aren't magic on one-pixel cables, without zooming in or a specialized model.
- **Video identity.** SAM works frame by frame. Tracking objects over time is extra.
- **Mismatched prompt types.** A point in a heavily textured region and a tight box are different problems.
- **Exporting only the ViT encoder**, and forgetting that the prompt encoder and decoder pair is the real product surface.

## What to take away

- Design segmentation as a promptable decoder on a cached image embedding, not as a fixed list of classes.
- Return several masks when the prompt is ambiguous, and define how to choose.
- Invest in a data engine if you need SAM-like coverage. 200 polygons won't do it.
- Combine SAM with detectors and trackers, instead of asking it to name objects.
- Don't fine-tune away its generality on a tiny, biased set of masks, unless that domain is your only product.
