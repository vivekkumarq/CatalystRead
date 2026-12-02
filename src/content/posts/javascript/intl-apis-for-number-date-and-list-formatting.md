---
title: "Stop Hand-Rolling Formatters: The Intl APIs You're Underusing"
slug: "intl-apis-for-number-date-and-list-formatting"
description: "Intl.NumberFormat, RelativeTimeFormat, ListFormat, and Segmenter replace most hand-rolled formatting and i18n code, here's how to actually use them."
publishedAt: "2026-02-08"
updatedAt: "2026-09-16"
category: "JavaScript"
tags:
  - Internationalization
  - JavaScript
  - Frontend Engineering
  - Formatting
---

Every codebase I've worked in has had at least one of these:

- a hand-written function for formatting currency,
- a `switch` statement that works out "2 days ago" from a timestamp,
- a `join(", ")` that produces "apples, bananas, cherries" instead of "apples, bananas, and cherries".

All of this is already built into JavaScript, through the `Intl` namespace. It understands different languages and regions (locales), and it handles the edge cases. Yet many engineers have never used anything beyond `toLocaleDateString()`.

## Numbers, currency and percentages

`Intl.NumberFormat` gets currency symbols, thousands separators and decimal points right for each locale. That's harder than it looks. Some locales use a comma for decimals and a full stop for thousands, the opposite of the US.

```javascript
const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
usd.format(1234.5); // "$1,234.50"

const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
});
compact.format(1500000); // "1.5M"

const percent = new Intl.NumberFormat("en-US", { style: "percent" });
percent.format(0.437); // "44%"
```

`notation: "compact"` is especially handy. It replaces the "turn big numbers into 1.5M or 23K" helper that gets rewritten in nearly every dashboard.

## Relative time without manual maths

"3 days ago" or "in 5 minutes" is usually built from a pile of division and remainders, plus a `switch` for plurals. `Intl.RelativeTimeFormat` does it properly, including plural rules that differ between languages. Not every language makes plurals the way English does.

```javascript
const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
rtf.format(-3, "day");  // "3 days ago"
rtf.format(1, "day");   // "tomorrow"
rtf.format(0, "hour");  // "this hour"
```

You still have to work out the number yourself. This API formats; it doesn't subtract timestamps. But paired with a `Temporal.Duration` calculation, it removes nearly all the custom code teams write for activity feeds and "last updated" labels.

## Lists and sorting

`Intl.ListFormat` joins items with the right words and commas for the language. That matters more than it seems once you support more than one language.

```javascript
const lf = new Intl.ListFormat("en", { style: "long", type: "conjunction" });
lf.format(["apples", "bananas", "cherries"]);
// "apples, bananas, and cherries"

const lfOr = new Intl.ListFormat("en", { type: "disjunction" });
lfOr.format(["red", "green", "blue"]);
// "red, green, or blue"
```

For sorting, `Intl.Collator` fixes a classic bug. A plain `.sort()` on strings compares raw character codes. That puts all uppercase letters before lowercase ones and handles accents badly. So "Zebra" comes before "apple", and "café" doesn't sit next to "cafe" the way people expect.

```javascript
const names = ["café", "apple", "Zebra", "banana"];
names.sort(new Intl.Collator("en", { sensitivity: "base" }).compare);
// ["apple", "banana", "café", "Zebra"]
```

## Splitting text correctly with Segmenter

Counting "characters" with `.length` goes wrong with emoji, accents made of combined characters, and many non-Latin scripts. JavaScript strings are made of UTF-16 code units, not the characters you see on screen.

`Intl.Segmenter` splits text into real visible characters, words or sentences, following Unicode's rules:

```javascript
const segmenter = new Intl.Segmenter("en", { granularity: "word" });
const words = [...segmenter.segment("The quick-brown fox jumps.")]
  .filter((s) => s.isWordLike)
  .map((s) => s.segment);
// ["The", "quick", "brown", "fox", "jumps"]
```

None of this needs a dependency, extra bundle size or a translation file. It uses the locale data (ICU) that already ships with the runtime. Before reaching for a formatting library, check whether `Intl` already does what you need. For common cases, it usually does.

## Quick examples

- `new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(1234.5)`, instead of gluing `"€"` onto a number.
- `Intl.DateTimeFormat` with `timeZone: 'UTC'` for logs, and the user's local zone for the UI.
- `Intl.ListFormat` with `type: 'conjunction'` for "A, B, and C".
- `Intl.RelativeTimeFormat` for "3 days ago", using a duration you calculated.

Create each formatter once per locale and reuse it. Creating them isn't free.

## Common mistakes

- **Relying on the default locale.** The server runs in `en-US` while your users are in Japan. Or prices use `toLocaleString` with no locale or currency, so a US server shows `$` to a German user, with the wrong separators.
- **Different results on server and browser**, which causes hydration mismatches when the page loads.
- **Sorting with `localeCompare`** without `{ sensitivity: 'base' }`.
- **Missing polyfills** on old engines.
- **Formatting currency without an ISO currency code.**
- **Parsing localized date strings with `Date.parse`.**
- **Defaulting to the server's time zone.**
- **Creating a new formatter for every table cell** inside a render loop.
- **Using a list formatter for legal text** that must use specific wording in each language, without tests.

The fix is a locale policy: pass the `locale` and `currency` from the user's profile, and add snapshot tests for each locale.

## When Intl is the wrong tool

- Timestamps in APIs and protocols should be ISO-8601, not `toLocaleString`.
- Don't use Intl to produce JSON.
- If you'd have to polyfill full ICU data on a tiny embedded WebView, a small custom formatter may be lighter.
- If all you need is `split(' ')`, you don't need `Intl.Segmenter`.
- If you must match an exact print standard that Intl can't produce, you may need custom code.
- For money, store integer cents and only use Intl for display. Never do money maths with floats. Intl is for showing values, not for your ledger.
