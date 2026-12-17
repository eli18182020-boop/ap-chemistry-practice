# Writing recall cards for the Daily review

The Daily review tab helps the student keep what they learned for the long term, not just until the next test. It shows a
few prompts each day and brings each one back after longer and longer gaps: 1 day, then about 3, 7, 16, 35 days and so on. A prompt
comes back sooner when the student struggles with it.
Most of its prompts are generated from the lessons (terms, equations, setups, worked examples, mistakes, quick checks)
and from the question bank. **Recall cards** are the part written by hand. They are short questions that make the
student produce an idea from memory: explain *why*, set up an equation, picture a diagram, or connect two topics. The
student then checks their answer against a model answer and its list of key points.

One file per unit: `bank/recall/u<unit>.json`. `tools/validate.mjs` checks it and `tools/build.mjs` builds it into
`site/data/recall-u<unit>.json`.

## 1. Rules

1. **Correct.** Every model answer must be right, complete and consistent with `docs/TOPICS.md` (in scope only, exclusions
   respected) and with the reference data in `docs/AUTHOR_GUIDE.md` section 10.
2. **Original.** Write every card yourself. Never copy or closely paraphrase College Board material, textbooks, class
   materials, the lessons' quick checks, or the examples in this guide.
3. **Covers the topic.** Each topic has 6–10 cards. Every CED Essential Knowledge code of the topic (`docs/ced-codes.json`)
   is listed in some card's `covers`.
4. **Built for memory and use, not recognition.** The student must *produce* the answer: no multiple choice, and no
   yes/no question without a "why". One main idea per card. Ask about what matters months later and on the AP exam, not trivia.
5. **Passes the validator:** `node tools/validate.mjs bank/recall/u<unit>.json` prints PASS.

## 2. How this student learns (write every card for it)

They learn from the **fundamentals of why something works**. They want to see equations, why the equations work and when they can be used,
and how they follow from logic. They learn from **images, graphs and demonstrations**, building up from the basics. They want
**many examples of how equations are set up**. So:

- At least **2 `why` cards per topic**: the reason behind a rule, explained from particles, energy, forces or the
  definition. "Why does…", "Explain, at the particle level, why…", "What would go wrong if…".
- At least **1 `apply` card per topic**, and **at least 2 for quantitative topics** (the validator lists them). An apply card
  gives a small new situation with numbers and asks the student to **set up** the equation and get a result. The answer
  shows the setup, written the way the student should write it, before the result.
- Use `picture` cards where a diagram carries the idea, for example an energy profile, a particle view, a titration curve, a
  cell diagram or a concentration–time graph. Ask the student to sketch or describe it. Put the correct picture in
  `answerFigures`, or put a picture in `figures` and ask what it shows.
- Use `connect` cards to tie topics together, for example how equilibrium (Unit 7) explains buffers (Unit 8), or ΔG° and K
  (Unit 9). List the other topics in `links`.
- `recall` cards hold the facts and equations to know cold: definitions, an equation with what each symbol means and its
  units, rules such as which species are left out of K, and the small details such as σ and π bond counts.

## 3. Writing good prompts and answers

- **Prompt (`q`):** one clear question, 6–60 words, self-contained (give the reaction, numbers or figure it needs). Vary
  the phrasing from the lessons, so the student cannot answer from a memorised sentence.
- **Model answer (`a`):** 15–120 words (warned above 200). Start with the direct answer, then the reason. Apply answers
  show the setup with numbers and units, then the result with correct significant figures.
- **Key points (`points`):** 2–5 short phrases, the ideas a complete answer must contain. The student ticks off the ones they
  got, and the app turns that into how soon the card comes back. Make each point checkable, such as "Q &gt; K, so the reaction
  goes in reverse", not "understands Q".
- **Figures:** same JSON figures as the question bank (`docs/AUTHOR_GUIDE.md` section 6), with an `alt` that states the
  key values. At most 2 in `figures` and 2 in `answerFigures`. Render them with
  `node tools/render-figs.mjs bank/recall/u<unit>.json` (images in `bank/figs/r<topic>-<n>.png`) and look at every one.
- **Text formatting:** as in `docs/AUTHOR_GUIDE.md` section 4. `q` and `a` are block fields: wrap the text in `<p>…</p>`,
  and lists may use `<ul>`/`<ol>`. `points` are inline fields.

## 4. File format

```json
{
  "kind": "recall",
  "unit": 7,
  "cards": [
    {
      "id": "r7.3-1",
      "topic": "7.3",
      "type": "recall",
      "q": "<p>Write the equilibrium expression K<sub>c</sub> for 2 SO<sub>2</sub>(g) + O<sub>2</sub>(g) ⇌ 2 SO<sub>3</sub>(g) and say what each bracket stands for.</p>",
      "a": "<p>K<sub>c</sub> = [SO<sub>3</sub>]<sup>2</sup> / ([SO<sub>2</sub>]<sup>2</sup>[O<sub>2</sub>]). Each bracket is an equilibrium concentration in mol/L. Products go on top and reactants on the bottom, each raised to the power of its coefficient.</p>",
      "points": ["products over reactants", "coefficients become exponents", "equilibrium concentrations in M"],
      "covers": ["7.3.A.1"]
    },
    {
      "id": "r7.3-2",
      "topic": "7.3",
      "type": "why",
      "q": "<p>For CaCO<sub>3</sub>(s) ⇌ CaO(s) + CO<sub>2</sub>(g), why do the two solids not appear in K<sub>p</sub>?</p>",
      "a": "<p>A pure solid's “concentration” is fixed: it depends only on its density and molar mass, not on how much solid is present. Adding more solid does not change it, so it cannot shift the balance. It is a constant, absorbed into K. The expression is just K<sub>p</sub> = P<sub>CO<sub>2</sub></sub>.</p>",
      "points": ["amount of a pure solid does not change its concentration", "constant terms are left out of Q and K", "K<sub>p</sub> = P<sub>CO<sub>2</sub></sub>"],
      "covers": ["7.3.A.2"]
    },
    {
      "id": "r7.9-4",
      "topic": "7.9",
      "type": "picture",
      "q": "<p>A + B ⇌ C is at equilibrium. At time t<sub>1</sub> extra A is injected. Sketch [A] and [C] against time, before and after t<sub>1</sub>.</p>",
      "a": "<p>[A] jumps straight up at t<sub>1</sub>, then falls gradually as some of it reacts. [C] rises gradually from t<sub>1</sub>. Both level off at new constant values: [A] above its old value but below the spike, [C] above its old value.</p>",
      "answerFigures": [{ "type": "xy", "alt": "Concentration against time. Before t1 both lines are flat. At t1 the A line jumps up and then curves down to a new flat level that is higher than the original; the C line curves up from t1 to a new, higher flat level.", "xLabel": "Time", "yLabel": "Concentration", "x": { "min": 0, "max": 10, "ticks": "none" }, "y": { "min": 0, "max": 1, "ticks": "none" }, "series": [{ "name": "[A]", "pts": [[0, 0.3], [4, 0.3], [4, 0.8], [5, 0.62], [6, 0.52], [7, 0.47], [10, 0.45]], "mode": "line" }, { "name": "[C]", "pts": [[0, 0.4], [4, 0.4], [5, 0.52], [6, 0.58], [7, 0.61], [10, 0.62]], "mode": "curve" }], "marks": [{ "x": 4, "y": 0.8, "text": "t<sub>1</sub>" }] }],
      "points": ["[A] spikes at t<sub>1</sub>, then decreases", "[C] increases gradually", "new plateaus: [A] above the original, [C] higher"],
      "covers": ["7.9.A.1"]
    },
    {
      "id": "r7.9-5",
      "topic": "7.9",
      "type": "connect",
      "q": "<p>How does the reaction quotient explain Le Châtelier's principle when a product is removed?</p>",
      "a": "<p>Removing a product lowers the numerator of Q, so Q &lt; K. The forward reaction then runs faster than the reverse until Q rises back to K. That forward shift is what Le Châtelier's principle predicts, but Q shows why it happens and that K itself does not change at constant temperature.</p>",
      "points": ["Q drops below K", "net forward reaction until Q = K", "K unchanged at constant T"],
      "links": ["7.10"],
      "covers": ["7.9.A.1"]
    }
  ]
}
```

| Key | Rules |
|---|---|
| `id` | `r<topic>-<n>`, numbered from 1 within the topic; unique; never reuse a number for a different idea (the app stores progress by id). |
| `topic` | a topic of this unit. |
| `type` | `recall`, `why`, `apply`, `picture` or `connect` (see section 2). |
| `q`, `a` | block text; `a` is the model answer. |
| `figures`, `answerFigures` | optional, up to 2 each; a `picture` card needs at least one. |
| `points` | 2–5 inline phrases: the self-check list. |
| `links` | optional (required for `connect`): up to 4 other topic codes. |
| `covers` | the topic's Essential Knowledge codes the card practises. |

## 5. Working method

1. Read `docs/TOPICS.md` (the unit's section), `docs/ced-codes.json`, `docs/AUTHOR_GUIDE.md` sections 4, 6 and 10, and the
   unit's lessons in `bank/lessons/` and review notes in `bank/u<unit>-notes.json` when they exist. Use their terms and notation, but ask in new words.
2. For each topic, list what the student must still know and be able to do in six months: the key reasons, equations and
   setups, pictures, links and traps. Then write 6–10 cards that cover all of it and every CED code.
3. Check each card: is the answer correct and complete? Can it be answered from the prompt alone? Would a student who
   understands the topic say the same key points? Do the numbers work out, with correct significant figures?
4. Validate, render the figures and look at them, and fix until PASS.
