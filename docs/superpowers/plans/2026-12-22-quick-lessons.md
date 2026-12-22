# Quick lessons implementation plan

**Goal:** every topic opens a ~10-minute quick lesson first, with the full lesson behind "Go deeper".

**Architecture:** `bank/quick/<topic>.json` (docs/QUICK_GUIDE.md) → `tools/build.mjs` → `site/data/quick-u<unit>.json`, plus a `quick`
outline per lesson in `site/data/lessons.json`. `site/learn.js` draws the quick lesson at `#learn-<topic>`; the full one moves to
`#learn-<topic>-full`. Topics without a quick lesson open the full one, so units ship one at a time.

**Tech stack:** ES5 browser code in site/, Node ESM in tools/ and tests/, Playwright browser suites.

**Spec:** docs/superpowers/specs/2026-12-22-quick-lessons-design.md

## Global constraints
- Full lessons, recall cards, questions and Daily-review item ids do not change.
- The saved "learn" document keeps its shape (`checks[topic].a/r` indexed by the full lesson's checks); older saves keep working.
- site/ is ES5, no new dependencies, light and dark themes, keyboard and screen-reader access as in the rest of the tab.

## Review focus
1. A student who did half of a topic's checks in the full lesson before this release: those answers show, and nothing they had learned becomes unlearned.
2. A link into a specific place in the full lesson (study guide "Why it works") still lands on that place.
3. quick-u<unit>.json fails to load: the full lesson opens, with no dead end.
4. A saved link or bookmark with an unknown suffix (`#learn-3.4-zzz`, `#learn-3.4-p9`) opens the topic, not an error.
5. Figures on a 390 px phone: no text under 10 px, no labels running into each other or off the edge.

## Tasks
1. **Format (done here):** validator kind `quick`, render-figs, build, guide, model lesson 3.4, particle boxes with `size` and `speed`.
2. **Learn tab:** routes, quick view, parts, "Go deeper"/"Quick lesson" links, shared checks, minutes, continue card, tracker counts,
   link labels elsewhere; unit tests in tests/learn.test.mjs, tests/track.test.mjs; browser tests in tests/browser/e2e-quick.mjs.
3. **Phone figures:** site/fig.js draws figures for the width they get; tests/browser/e2e-figs-phone.mjs measures every figure in the bank at 390 px.
4. **Unit 1 content:** 8 quick lessons, checked by a separate reviewer; publish.
5. **Units 2–9 content:** the same, one unit at a time; publish each.

Interface between 1 and 2 (written by tools/build.mjs):
- `lessons.json`: `lessons[].quick = { minutes, parts: [{ title?, minutes, checks: [position in the full lesson's checks] }] }`, absent without a quick lesson.
- `quick-u<unit>.json`: `[{ topic, minutes, builds?, big, parts: [{ title?, minutes, look, steps, together, setups, watch, little,
  checks: [{ i: position, q, figures?, choices, answer, rationales }] }] }]`.
