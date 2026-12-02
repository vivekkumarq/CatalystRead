---
title: "U-Net: Skip Connections That Keep Segmentation Spatial"
slug: "unet-biomedical-segmentation"
description: "Ronneberger et al. built an encoder-decoder with cropped skips so biomedical images could be segmented from few annotated slides. Why the U-shape still shows up in diffusion and medical stacks."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Computer Vision
  - Segmentation
  - Research
sources:
  - title: "U-Net: Convolutional Networks for Biomedical Image Segmentation"
    author: "Olaf Ronneberger, Philipp Fischer, Thomas Brox"
    publisher: "MICCAI 2015"
    url: "https://arxiv.org/abs/1505.04597"
---

**Segmentation** means labelling every pixel of an image, for example marking exactly which pixels belong to a cell. It needs two things at once:

- **context**: understanding the bigger picture, and
- **localization**: knowing precisely *where* each boundary is.

A CNN that keeps shrinking its feature maps gains context but throws away the map. An expanding path can restore the resolution, but forgets fine edges, unless you copy the encoder's feature maps across.

**U-Net**, from Ronneberger, Fischer and Brox, does exactly that. It copies encoder feature maps across to the decoder and joins (concatenates) them, cropping where needed to line them up, and trains the whole thing end to end.

They were working on microscopy, where labelled images are scarce, so they relied heavily on **elastic deformation** as data augmentation.

The U shape spread far beyond cells: diffusion model backbones, many medical products, and any pixel-to-pixel task that mustn't lose its boundaries. If you upsample from a 4×4 bottleneck with no skip connections, you'll blur the cell nuclei, then reach for CRF folklore to patch it up.

## Valid convolutions, tiling and the original constraints

The 2015 U-Net used **unpadded** convolutions, so feature maps shrink at each layer, and the skips need cropping to fit. Many modern U-Nets use same-padding, with interpolation or transposed convolutions instead. That's a descendant, not a pixel-identical reimplementation.

**Overlap-tile inference** for large slides *is* in the original spirit: the network sees a halo of context around each tile.

- Tile **without** overlap, and you get visible seams.
- Train on 256-pixel crops, then serve on 4,096 pixels with a different padding policy, and normalization statistics and boundary behaviour shift.

**Augmentation carries a lot of the weight** in the paper: elastic deformation, flips and noise. A U-Net trained without them on 30 labelled images will simply memorize. Architecture can't create data.

## The loss has to care about rare pixels

Cells are small. Cross-entropy on images that are mostly background looks great while completely missing the cell membrane.

That's why weighted losses, and later Dice and Tversky losses, exist. The U shape doesn't choose your loss for you. In biomedical work, class imbalance is the default.

## An example: a skip-connection bug

You concatenate an encoder map of size 64 with a decoder map of size 62 (after an unpadded convolution), forget to crop, and the framework broadcasts the shapes wrongly. Or you *add* the maps instead of concatenating them, and starve the decoder of channels.

Test the shapes with a dummy forward pass at every scale.

Diffusion U-Nets added attention at the coarse scales. That's an extra, not a reason to delete the skips.

## Common mistakes

- **No halo or overlap** at tile edges.
- **Checkerboard artifacts** from transposed convolutions that nobody looked at.
- **Running a 2D U-Net on 3D volumes** slice by slice, so context along the z-axis is lost.
- **Skipping features from an ImageNet-pretrained encoder** with mismatched normalization.

## 3D and uneven medical volumes

A 2D U-Net on individual axial slices can't use z-axis context. A full 3D U-Net uses a lot of VRAM. Patch-based 3D, with overlapping patches, is the usual compromise.

**Anisotropic spacing** (thick slices, so voxels aren't cubes) means a cube-shaped kernel is the wrong physical assumption. Resample the volume, or use non-cubic kernels.

Ronneberger and colleagues assumed fairly even 2D microscopy. If you ignore spacing, the Dice score can look fine while real clinical distances are wrong. Store the voxel size in the dataset class, not in a comment.

**Put class weights next to the Dice term.** If a rare lesion is 0.1% of pixels, plain cross-entropy will look excellent. Report Dice per class on a held-out *site* (a different scanner), not just on a random split of slices from one hospital.

## What to take away

- When the output is a dense map, concatenate encoder features into the decoder at matching scales.
- Keep a context halo at inference, and tile gigapixel images with overlap.
- Augment aggressively when labels are scarce. The paper's deformations are a hint, not a museum piece.
- Choose a loss that cares about the rare foreground.
- Don't use a U-Net for a 20-way image *label*, where a classifier is enough. It's a tool for dense, per-pixel prediction.
