---
title: "Date/Time Handling With the Temporal API"
slug: "date-time-handling-with-the-temporal-api"
description: "Why the legacy Date object keeps causing bugs, what Temporal's PlainDate, ZonedDateTime, and Instant types fix, and how to plan a real migration."
publishedAt: "2026-01-11"
updatedAt: "2026-09-16"
category: "JavaScript"
tags:
  - Temporal API
  - JavaScript
  - Date and Time
  - Node.js
---

JavaScript's `Date` object has been broken in ways that matter for as long as the language has existed. Anyone who has built scheduling, billing cycles or anything involving several time zones has a horror story.

- Months start at zero, so January is month 0.
- Parsing accepts wildly different formats depending on the browser and locale.
- There's no built-in way to say "a date in a time zone" without tying it to one exact moment.
- `Date` objects can be changed in place. If you pass one into a function that calls `.setMonth()`, it can silently corrupt data somewhere else in your program.

Temporal isn't a nicer wrapper around these problems. It's a different model that removes most of them by design.

## The real problem: different ideas squeezed into one type

The old `Date` represents exactly one thing: an exact moment in time, stored as milliseconds since 1 January 1970 (the Unix epoch), and shown in your computer's local time zone.

But most real date and time needs aren't about one exact moment:

- "This invoice is due on 15 March" is a calendar date. It has no time and no time zone.
- "The meeting starts at 3 p.m. Tokyo time" is a wall-clock time in a specific time zone.

Forcing all of these into one `Date` type is why date code piles up time zone bugs. You keep converting between ideas that were never separate types to begin with.

Temporal gives each idea its own type:

```javascript
// A calendar date with no time or timezone — an invoice due date
const dueDate = Temporal.PlainDate.from("2026-03-15");

// A wall-clock date and time, still no timezone — "3pm on the 15th"
const localTime = Temporal.PlainDateTime.from("2026-03-15T15:00:00");

// A specific, unambiguous instant tied to a real timezone
const meeting = Temporal.ZonedDateTime.from(
  "2026-03-15T15:00:00[Asia/Tokyo]"
);

// A raw point on the timeline, no calendar or timezone attached
const now = Temporal.Now.instant();
```

Each type only offers operations that make sense for it. You can't accidentally do time-zone-dependent maths on a `PlainDate`, because it doesn't have a time zone.

## Values that can't change remove a whole class of bugs

Every Temporal object is immutable: it can never be changed. Methods like `add` return a new object and leave the original alone. So passing a `Temporal.PlainDate` into a function is safe. Nothing the function does can change your original value.

```javascript
const start = Temporal.PlainDate.from("2026-01-11");
const later = start.add({ months: 1, days: 15 });

console.log(start.toString());  // "2026-01-11" — unchanged
console.log(later.toString());  // "2026-02-26"
```

Date maths is also clear about calendar time versus exact time. Adding "1 month" to 31 January deals sensibly with the shorter month that follows. The old `setMonth` would silently spill over into a different month.

## Can you use it yet?

Temporal shipped in Firefox, and is available without a flag in recent Node LTS releases. Support in Safari and Chrome has been arriving step by step. As of early 2026, check real support against the browsers you need, rather than assuming it's everywhere.

- **Server-side Node code:** generally safe to use today.
- **Browser code:** close, but check first.
- **Older browsers now:** the `@js-temporal/polyfill` package implements the full proposal. Treat it as a bridge you plan to remove once your minimum browser versions catch up, not as a permanent dependency.

For new code, model dates and times as what they really are, a calendar date, a wall-clock time or an exact moment, instead of reaching for `Date` out of habit. That removes a whole category of "which time zone did I mean here?" bugs before they can happen.

## A real way this goes wrong

- A booking app uses `Temporal.PlainDate`, but converts it using the system time zone, which is UTC on the server and local time in the browser. A user in UTC-12 loses a day.
- Another app mixes `Date` and Temporal in the same calculation.
- Daylight saving time is ignored when combining a `PlainTime` with a time zone.

The root problem is having the types without a time zone policy. Decide on purpose whether you store an exact instant or a date and time in a named zone. Convert only at the edges of your system. And test a daylight-saving "spring forward" day.

## When you don't need Temporal

- If you only need Unix milliseconds for log timestamps, `Date.now()` is fine.
- For a tiny page, the polyfill may be too large.
- Don't rewrite a working pipeline that only uses UTC just to be fashionable.

Adopt Temporal when calendar dates and time zones are central to your product.
