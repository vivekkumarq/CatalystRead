---
title: "Responsive Images: srcset, sizes, and Modern Formats"
slug: "responsive-images-srcset-sizes-formats"
description: "How srcset and sizes let the browser pick the right image resolution automatically, and how to layer AVIF and WebP on top with picture and source."
publishedAt: "2026-08-11"
updatedAt: "2026-09-16"
category: "Web Development"
tags:
  - Web Performance
  - Images
  - HTML
  - Web Development
---

If you serve one image file to every device, you have to pick a bad option. Either phones on slow, metered connections download a huge desktop image, or everyone gets a lower-quality image so phones stay fast.

`srcset` and `sizes` let the browser choose instead. The browser knows things you can't know when you build the site: the real screen width, the pixel density, and on some browsers even the connection speed. You give it a list of options and describe your layout, and it picks the best file for each device.

## srcset with width descriptors

The most common pattern lists several versions of the image with their real pixel widths, using `w`:

```html
<img
  src="hero-800.jpg"
  srcset="
    hero-480.jpg 480w,
    hero-800.jpg 800w,
    hero-1200.jpg 1200w,
    hero-1600.jpg 1600w
  "
  sizes="(max-width: 600px) 100vw, (max-width: 1200px) 50vw, 800px"
  alt="Product overview"
/>
```

People often skip `sizes`, and that breaks the whole thing. Without it, the browser assumes the image fills the full window width. That's wrong for anything narrower, such as a half-width column on desktop, so the browser downloads a file that's too big.

The `sizes` value above tells the browser:

- When the window is under 600px wide, the image fills the full width.
- When it's under 1200px, the image takes half the width.
- Otherwise, it's a fixed 800px.

The browser combines this with the screen's pixel density and picks the best match from `srcset`. You aren't choosing the image. You're describing the layout so the browser can choose correctly.

## Density descriptors for fixed-size images

Some images are always the same size on screen, like an avatar or a logo. For these, density descriptors (`1x`, `2x`, `3x`) are simpler, because there's no layout to describe. `2x` is for screens with twice as many pixels per inch, like most modern phones:

```html
<img
  src="avatar-40.png"
  srcset="avatar-40.png 1x, avatar-80.png 2x, avatar-120.png 3x"
  alt="User avatar"
  width="40"
  height="40"
/>
```

## Modern formats with a fallback

A `<picture>` element with several `<source>` tags lets the browser use the first format it supports. Older browsers fall back to the plain `<img>` at the end:

```html
<picture>
  <source type="image/avif" srcset="hero.avif" />
  <source type="image/webp" srcset="hero.webp" />
  <img src="hero.jpg" alt="Product overview" width="1200" height="675" />
</picture>
```

AVIF files are usually smaller than WebP at the same visual quality, and WebP is smaller than JPEG. So this order tries the best option first and falls back gracefully. You can also put `srcset` and `sizes` inside each `<source>` to choose both the format and the size.

## Set width and height to stop layout jumps

Always set `width` and `height` attributes (or `aspect-ratio` in CSS), even with `srcset`. The browser needs to save space for the image before it downloads. Without that, the content below jumps down when the image arrives. This is called layout shift, and it hurts your CLS score.

```css
img {
  height: auto; /* combined with width+height attributes, preserves aspect ratio while staying responsive */
}
```

## Lazy loading: the last easy win

```html
<img src="below-fold.jpg" loading="lazy" alt="Supplementary chart" width="600" height="400" />
```

`loading="lazy"` waits to download an image until the user scrolls near it. It's built into the browser, so no library is needed.

Only use it for images that start off screen. If you put it on the hero image, or anything visible when the page opens, you delay an image that should load straight away. That directly hurts Largest Contentful Paint.

## An example

```html
<img
  alt=""
  width="1200" height="800"
  src="/hero-800.jpg"
  srcset="/hero-400.jpg 400w, /hero-800.jpg 800w, /hero-1200.jpg 1200w"
  sizes="(max-width: 600px) 100vw, 600px"
/>
```

Notice that `sizes` matches the real layout. The image sits in a 600px column, so `sizes` says 600px, not `100vw`. Serve AVIF or WebP through `<picture>` with a JPEG fallback. The width and height attributes prevent layout shift.

To check it works, load the page at a narrow width in the lab and confirm the browser downloads the 400w file, not the 1200w one.

## Common mistakes

- A wrong `sizes` value, so the browser picks a file three times too big. The classic case: `srcset` lists the widths, but `sizes` says `100vw` for an image in a 200px column, and phones download a 2000px image.
- Only including a 1x version in `srcset`.
- Using `100vw` for a sidebar image.
- A hero image set as a CSS background without `image-set`, so none of this applies.
- Only resizing the image when you needed art direction. On a small screen, a cropped face can become unrecognizable, so you need a different crop, not just a smaller file.
- A CDN or image service that strips out `srcset`.
- Serving WebP with no JPEG fallback to an old in-app browser.
- Leaving out `width` and `height`.

## When you don't need all this

- Small icons should be SVG or a sprite, not five raster versions.
- Don't make five versions of a 20 KB logo, or 20 versions of a tiny thumbnail.
- If users upload images and you have no image processing pipeline, you can't create `srcset` versions out of thin air.
- Background videos are a separate problem.
- If the image is purely decorative and set in CSS, `image-set` may fit better than `<img>`.
- Skip AVIF if encoding time on upload is your real bottleneck and WebP is good enough.

Use responsive images when large photos make up most of the bytes behind your LCP.
