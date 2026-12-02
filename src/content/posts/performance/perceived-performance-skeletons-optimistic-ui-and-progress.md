---
title: "Perceived Performance: Skeletons, Optimistic UI, and Progress"
slug: "perceived-performance-skeletons-optimistic-ui-and-progress"
description: "Why the fastest-feeling apps aren't always the fastest apps, and how skeletons, optimistic updates, and honest progress bars change user perception."
publishedAt: "2025-08-14"
updatedAt: "2026-09-16"
category: "Performance"
tags:
  - Performance
  - Frontend Engineering
  - UX
  - Web Development
---

Users don't experience milliseconds; they experience **waiting**. Two apps with identical server response times can feel completely different, depending on what happens on screen between the click and the result.

That gap is **perceived performance**, and it's often cheaper to improve than the real latency.

## Skeleton screens beat spinners

A spinner says "something is happening", and nothing more. A **skeleton screen**, grey placeholder shapes in the layout of the real content, shows what's about to appear and roughly where. That lets your brain start building the page before the data arrives.

The trick is matching the skeleton to the real content closely, so the swap doesn't make things jump around. A card-list skeleton with three lines and a round avatar should turn into a card list with three lines and a round avatar, not a wall of grey rectangles that looks nothing like what loads.

The failure mode is overdoing it. Skeletons for content that arrives in under 100 ms just add flicker. A common pattern is to wait 150 to 300 ms before showing the skeleton, so fast responses appear directly and only slow ones get a placeholder.

```javascript
function useDelayedLoading(isLoading, delay = 200) {
  const [showSkeleton, setShowSkeleton] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      setShowSkeleton(false);
      return;
    }
    const timer = setTimeout(() => setShowSkeleton(true), delay);
    return () => clearTimeout(timer);
  }, [isLoading, delay]);

  return showSkeleton;
}
```

## Optimistic UI, with an honest way back

**Optimistic updates** assume an action will succeed and update the screen straight away, checking with the server afterwards. Examples:

- a like button that toggles instantly;
- a comment that appears before the network round trip finishes;
- a drag-and-drop reorder that moves visually before the server confirms.

These make an app feel instant, because the user's action and the visible result are no longer separated by a network hop.

The part teams skip is **rollback**. If the action fails, the screen has to revert cleanly **and** tell the user what happened. It shouldn't just silently snap back, leaving them unsure whether their action counted. Keep the previous state around long enough to restore it, and show a toast or an inline error. Optimistic UI without a rollback plan is a bug generator, not a performance win.

## Progress indicators that don't lie

A progress bar showing a percentage is only honest when you actually know the total. A fake bar that crawls to 90% and stalls teaches users not to trust it. If you don't have real progress data, like bytes transferred or steps completed, use an indeterminate indicator instead of inventing numbers.

For genuinely long operations, show which **stage** is running: "Uploading", then "Processing", then "Finalising". Stage labels give users a sense of what's happening even without a percentage. They also make it obvious when something has stalled, rather than just being in a naturally slow stage.

What ties all three techniques together is **reducing uncertainty**. People tolerate waiting far better when they know something is happening, roughly how long it will take, and what to expect at the end. That's often a better return on effort than shaving another 50 ms off a database query.

## A worked example

- **Article page:** a skeleton with the image's height reserved, so nothing shifts (no CLS), then the real content.
- **Like button:** an optimistic increment, rolled back if the server returns 409.
- **Upload:** a real percentage from `xhr.upload` progress events.

Never show a looping skeleton for a 200 ms API call; it just flickers. Prefer showing a cached, slightly old copy (stale-while-revalidate) over a blank screen. When testing changes, compare time to the first useful content against task completion rate, not just LCP.

## Common mistakes

- Optimistic UI for something that can't be rolled back, like stock levels.
- Skeletons that don't match the real layout, causing layout shift.
- Spinners on every keystroke, or for 50 ms operations, which makes the app **feel** slower.
- Fake progress that jumps to 99% and sits there.
- Disabling the whole page while one thing loads.
- Forgetting accessibility: not setting `aria-busy`.
- Optimistic state still cached after the user logs out.
- Showing a payment as successful optimistically, then never reconciling when the API fails. The user leaves thinking they paid.

## When these tricks are the wrong tool

A bank transfer confirmation should wait for the server. Never fake success on money. A skeleton can't hide a 10-second query forever; users need a message. Don't optimistically delete a record with heavy side effects. Games and video have their own loading patterns. If the problem is JavaScript parse time, split the bundle; a skeleton on a blank page with no JavaScript does nothing. And never use fake progress for legal operations. Use these techniques to make unavoidable waits feel better, while still measuring them honestly.
