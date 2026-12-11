# Writing question generators

A generator is a small JavaScript function that writes one multiple-choice question with **new numbers every time**. It
computes its own answer, builds each wrong choice from one specific mistake a student could make, and explains both.
Generated questions sit beside the hand-written bank in the practice exam and feed the follow-up quizzes, so they must
meet the same standard as `docs/AUTHOR_GUIDE.md` (read sections on AP style, explanations and text formatting first).

Working examples: `site/gen-u6.js` (five generators). Framework: `site/gen.js`. Test tool: `tools/test-gen.mjs`.

## File template

```js
/* Unit 3 generators: <one line> */
(function (g) {
  'use strict'
  var Gen = g.Gen

  Gen.define({
    id: 'u3-ideal-gas',          // "u<unit>-<short-name>", lowercase and hyphens; unique
    topic: '3.4',                // topic code from docs/topics.json (must be in that unit)
    also: ['1.1'],               // optional: up to 3 other topics the question also exercises
    skill: 'calc',               // calc | concept | data | model | lab | justify
    difficulty: 2,               // 1 routine, 2 typical AP, 3 hard (a make() result may override with its own difficulty)
    conv: true,                  // optional: true when the question turns on a unit conversion
    title: 'Ideal gas law with mL and °C conversions',
    make: function (h) {
      // ...choose random data with h.*, compute, then:
      return {
        stem: '<p>…</p>',                       // block markup, same rules as the bank
        figures: [ /* optional figure specs, same types as the bank */ ],
        ask: '<p>…</p>',                        // optional, only with figures: text that follows the figure
        correct: { text: '0.450 J/(g·°C)', v: 0.45, why: '…' },   // "Correct. " is added for you
        wrong: [ { text: '…', v: 450, why: '…' }, … ],             // a POOL of 4–7 mistakes (see below)
        solution: '<p>…</p><p>…</p>',           // worked solution with the actual numbers, 40–160 words
        takeaway: '…'                           // one sentence, at most 30 words
      }
    }
  })
})(typeof window !== 'undefined' ? window : globalThis)
```

Put a unit's generators in `site/gen-u<unit>.js` (a second file for the same unit is `site/gen-u6b.js`, and so on).

## The helper object `h`

Randomness (seeded, so the same seed always gives the same question; never use `Math.random` or `Date`):

- `h.int(a, b)` integer from a to b inclusive; `h.pick(array)`; `h.chance(p)`; `h.shuffle(array)`; `h.sample(array, k)`.
- `h.step(a, b, s)` a random multiple of `s` between a and b, e.g. `h.step(0.10, 0.50, 0.05)`.

Number formatting (every number that appears in text must go through one of these):

- `h.sig(x, n)` n significant figures: `h.sig(0.0045, 3)` → `0.00450`, `h.sig(31400, 3)` → `31400`,
  `h.sig(0.0000123, 3)` → `1.23 × 10<sup>−5</sup>`. `h.sig(x, n, 'sci')` forces scientific notation.
- `h.fix(x, d)` d decimal places, with a real minus sign: `h.fix(-2.5, 1)` → `−2.5`.
- `h.roundSig(x, n)` the *number* rounded to n significant figures. Use it when a value is shown in the stem as given
  data and then used in the calculation, so the student's arithmetic with the printed value matches the key.
- `h.clean(x)` removes floating-point noise (0.30000000000000004 → 0.3).

Chemistry:

- `h.mm('Ca(NO3)2')` molar mass from the exam periodic table (`h.mm('CuSO4·5H2O')` works); `h.mass('Fe')` atomic mass.
- `h.f('Ca(NO3)2')` formula markup; `h.f('SO4', '2−')` adds a charge. `h.atoms('C2H6O')` → `{C:2, H:6, O:1}`.
- Constants: `h.R` 0.08206 L·atm/(mol·K), `h.RJ` 8.314 J/(mol·K), `h.NA` 6.022e23, `h.hP` 6.626e-34 J·s, `h.c` 2.998e8 m/s.
- Data not on the exam equation sheet (specific heats, bond enthalpies, ΔH°f, 1 cal = 4.184 J, solubility facts …)
  must be stated in the stem. Take values from section 10 of `docs/AUTHOR_GUIDE.md`.

## How choices are assembled

You return one `correct` choice and a **pool** of wrong choices. The framework removes duplicates, picks three wrong
choices, orders the four, and records the answer position.

- Give every numeric choice a `v` (its numeric value). Numeric choices are listed in ascending order, and the framework
  varies how many wrong values fall below the right one. So the pool needs **mistakes on both sides of the correct
  value** (at least two smaller and two larger whenever that is chemically reasonable); otherwise the right answer always
  lands in the same position and students learn the pattern instead of the chemistry.
- Mark a distractor `must: true` only if the question is pointless without it.
- Non-numeric choices (no `v`) are shuffled. Set `ordered: true` yourself only for choices that have a natural order.
- If fewer than three distinct wrong choices survive, the framework retries with other random data; design the pool so
  that this is rare.

## Rules

1. **One mistake per distractor.** Each wrong value is what a student gets from one named error (forgot to convert mL to
   L, used the coefficient of the wrong species, inverted a ratio, used °C in PV = nRT, dropped a sign …). Its `why` says
   what was done and why it is wrong, in at least 12 words, and uses the actual numbers where that helps. Never say a
   choice is "too big" without the reason. Never refer to choices by letter or position.
2. **The `why` must match the arithmetic.** If the text says "used the final temperature", the value must be computed
   exactly that way.
3. **Compute, never hard-code.** The correct value and every distractor come from the random data. Carry full precision
   and round only when formatting. If the stem shows rounded given data, compute from the rounded data (`h.roundSig`).
4. **Realistic data.** Real substances with correct formulas, molar masses from `h.mm`, physically sensible magnitudes
   (yields below 100%, positive kelvin temperatures, concentrations that could be made in a lab), significant figures
   like a real exam (usually three).
5. **Variety.** At least 40 clearly different questions per generator: vary the numbers, the substance, and where it
   fits, what is asked (two or three `mode`s inside one generator is good). No two generators may ask the same thing.
6. **Scope.** Only what `docs/TOPICS.md` lists as assessed for that topic. Calculations that AP excludes stay excluded.
7. **Text format** is the bank's: `<p>`, `<sub>`, `<sup>`, `<i>`, `<b>`; `×` and `<sup>` for powers of ten; the real
   minus sign `−`; units such as `J/(g·°C)` with parentheses; `25.0°C` with no space; no LaTeX, Markdown, `^` or `_`.
8. **Figures** are allowed (a `table` for initial-rate data, a `massspec` spectrum, an energy `profile` …) and are
   validated like bank figures. Say "shown below"; never "above".

## Testing (required)

```bash
node tools/test-gen.mjs u3- --show 2
```

runs every generator whose id contains `u3-` for 300 seeds, checks structure, formatting, determinism, distinct choices
and answer-position spread, runs the bank validator on 12 samples (saved to `bank/gen/gen-<id>.json`, with answer-free
copies in `bank/blind/`), and prints two samples per generator in readable form. Every generator must show `ok`.
Then **read the printed samples as a student would** and re-do the arithmetic of at least two samples per generator
independently (with Python, not with the generator's own code). A generator that passes the tool but teaches wrong
chemistry is the worst possible outcome.
