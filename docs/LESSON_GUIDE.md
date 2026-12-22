# Lesson guide — the full lessons of the Learn tab

The Learn tab teaches every topic of AP Chemistry (Units 1–9, 91 topics) from the ground up. A student who has never seen a
topic should be able to read its lesson, work its examples, answer its quick checks and then do AP questions on it. A student
reviewing before the exam should find every detail the exam uses, including the small ones (sigma and pi bonds, why a catalyst
does not change K, which way electrons flow in the wire, …).

A topic that has a quick lesson (`docs/QUICK_GUIDE.md`, `bank/quick/<topic>.json`) opens with that one, about 10 minutes long. The lesson
described here is then the *full lesson*, one tap away under "Go deeper" (`#learn-<topic>-full`), and it is where the quick lesson
gets its checks. Without a quick lesson, the topic opens with the full lesson (`#learn-<topic>`).

All paths are relative to the project root `/home/user/apchem-final`.

## 1. Rules that override everything else

1. **Correct chemistry, stated precisely.** Every sentence must survive an AP exam reader. State conditions with rules ("pH 7 is
   neutral at 25 °C", not "pH 7 is neutral"). Compute every number with code (`python3 -c` or `node -e`), never in your head, and
   check each worked example again from scratch.
2. **Complete coverage of the topic.** Every Essential Knowledge statement of the topic in the College Board Course and Exam
   Description (CED) must be taught, and each section lists the CED codes it teaches in `"covers"`. The validator refuses a
   lesson that leaves a code out. Your assignment says where to find the CED text of each unit (codes such as `2.7.A.3`
   precede each statement); `docs/ced-codes.json` lists the codes per topic. Teach beyond the bare statements: add what a student needs to *use* them on
   exam questions (the small facts, the reasoning patterns, the standard representations).
3. **Original wording.** Use the CED as a checklist only. Never copy or closely paraphrase its sentences, its examples or any
   textbook or College Board text. Explain in your own words, with your own examples.
4. **In scope.** Follow `docs/TOPICS.md`: teach what is assessed; where TOPICS.md says something is *not assessed*, you may say
   so in one sentence ("You will not be asked to convert between K<sub>c</sub> and K<sub>p</sub>") but do not teach it.
5. **The file must pass the validator.** `node tools/validate.mjs bank/lessons/<topic>.json` must print `PASS`.

## 2. How this student learns (shape every lesson around it)

The student told us how they learn best. Every lesson must be built this way:

- **Fundamentals first: why it works.** Start from the basics the student already has and build up. Before any rule or
  equation is used, show *why* it is true: what the particles are doing, what is being conserved or balanced, what is being
  counted. Never present a rule as something to memorize when it can be understood.
- **Equations explained and derived with logic.** For every equation of the topic, show where it comes from in plain
  logic (a short derivation, a proportional-reasoning argument, a units argument or a "what must be true" argument), what
  each symbol means and its units, why the equation can be used here, when it applies and when it does not. Equations given
  on the AP sheet still get their "why". These go in `equations` (section 4).
- **See it: images, graphs and demonstrations.** Use figures generously: graphs that show a relationship changing, particle
  diagrams before and after, energy diagrams, tables that reveal a pattern, a step-by-step "demonstration" described as a
  sequence (for example a thought experiment: "imagine doubling the volume…" with a before/after figure). Each important idea
  should have a picture where a picture is possible.
- **From the basics to the answer.** Show how you get from what you know to the result: the chain of reasoning, step by
  step, and how a graph or picture leads to the equation.
- **Many examples of how equations are set up.** The student wants to see the different ways an equation appears and how to
  set it up: different unknowns (solve for each variable), different givens (grams instead of moles, °C instead of K,
  partial pressures instead of concentrations), rearranged forms, multi-step problems that combine equations, and the
  setups the AP exam actually uses. Give these as `setups` under each equation and as worked `examples`.

## 3. How a lesson teaches

Write for a motivated high-school student: clear, direct, warm, never vague. Short paragraphs. Define each new word the first
time it appears (and put it in `terms`). Build each idea in this order: the *idea* in plain words → the *particle-level
picture* (what the atoms, ions, molecules or electrons are doing) → the *math or representation* → *how the exam uses it*.

- Open with a `hook`: a real question this topic answers (why ice floats, why a battery dies, why vinegar stings less in water).
- `goals`: what the student will be able to do, as AP task verbs (calculate, explain, identify, represent, justify, predict).
- `sections`: the teaching. Each has a heading and a body; together they cover the whole topic in a logical order. Use lists for
  steps and comparisons, `<b>` for the key sentence of a paragraph (sparingly), and figures wherever a picture teaches better
  than words (a table of geometries, an energy profile, a titration curve, a particulate diagram, a PES spectrum, a Lewis
  diagram). A section may end with one callout: `key` (the one sentence to remember), `tip` (a technique), `warning` (a classic
  trap), `exam` (how the exam phrases it).
- `equations` (required whenever the topic uses an equation or a quantitative relationship; may be omitted only for a purely
  conceptual topic): one entry per equation or relationship. Each has the equation, the meaning of every symbol with units,
  `why` — where it comes from, derived from the basics with logic (at least 50 words; add a figure that shows the idea, such
  as a graph of the relationship or a particle picture), `when` — when it applies and when it does not, optional `forms` —
  the rearranged forms (solved for each variable), and 2–8 `setups`: short situations of the kinds the student will meet,
  each with the equation set up with the actual numbers and units and the result. Vary the setups: a different unknown each
  time, different units to convert, a combination with another equation, an AP-style setup.
- `examples`: worked examples, solved step by step the way a teacher would on the board. Mix types: at least one calculation for
  any quantitative topic, and at least one explanation/justification example written the way an AP free-response answer earns
  the point (claim + evidence + reasoning). Each step is one move with its reason ("Divide by the molar mass to get moles: …").
- `mistakes`: specific point-losing errors, each as `wrong` (what students write or think) and `right` (the fix).
- `details`: the little things — short, exact facts that AP questions quietly rely on (exceptions, units, sign conventions,
  "a single bond is one σ bond", "K has no units on the AP exam", "the salt bridge's anions move toward the anode").
  These are as important as the big ideas: be thorough. The Study guide shows the first three under the topic, so put the
  most important ones first. (It also lists every `terms` entry in the unit's glossary, and each equation's `name` beside
  the matching review-card equation, with a link to its "Why it works".)
- `exam`: how this topic shows up on the AP exam — typical multiple-choice setups and free-response tasks, the task verbs used,
  and what an answer must contain to earn the point.
- `checks`: 3–6 quick multiple-choice questions that test understanding (not trivia), with instant feedback. Every choice has
  a rationale: the correct one starts with `Correct.`; each wrong one names the misconception behind it and why it fails. Use
  2–4 choices (3 is fine for "increases / decreases / stays the same").
  A quick lesson names these checks by position (0 is the first), and a student's saved answers are kept by position too. So once a
  lesson is published, do not reorder or remove its checks, and add new ones at the end; after changing one, read the quick lesson
  again, because it must teach what the check asks.
- `summary`: the 4–8 sentences a student should be able to say from memory after the lesson.

Length: the sections, equations and examples together should teach in about 1,200–3,000 words (the validator requires at least 700).
A small topic can be shorter; a big topic (e.g. 2.7, 3.1, 8.5, 9.8) can be longer. Depth beats padding.

## 4. File format

One file per topic: `bank/lessons/<topic>.json` (for example `bank/lessons/2.7.json`), plus one overview per unit:
`bank/lessons/u<unit>.json`.

```
{ "kind": "lesson",
  "topic": "2.7",
  "minutes": 20,                                  // honest reading-and-working time, 5–60
  "hook": "…inline, 1–3 sentences…",
  "goals": ["Predict …", "Explain …", "…"],        // 3–7, inline
  "builds": ["2.5", "2.6"],                       // optional: earlier topics this lesson relies on (0–5 topic codes)
  "sections": [{
      "heading": "Counting electron domains",    // label text
      "body": "<p>…</p><p>…</p><ul><li>…</li></ul>",  // block HTML, 40–520 words
      "figures": [ …figure objects, see AUTHOR_GUIDE section 6… ],   // optional, 1–3
      "callout": { "kind": "key | tip | warning | exam", "text": "…inline…" },  // optional
      "covers": ["2.7.A.1"]                       // CED codes this section teaches (may be [] for a bridging section)
  }],                                             // 3–12 sections
  "equations": [{                                 // required for quantitative topics (0–10 entries)
      "name": "Ideal gas law",                    // label text
      "eq": "PV = nRT",                           // inline
      "meaning": "P pressure (atm), V volume (L), n moles, R = 0.08206 L·atm/(mol·K), T temperature (K)",   // inline
      "why": "<p>…where it comes from, built from the basics with logic…</p>",   // block, at least 50 words
      "figures": [ … ],                           // optional, 1–3: a graph or picture that shows why
      "when": "…inline: when it applies and when it does not…",
      "forms": ["n = PV/(RT)", "T = PV/(nR)"],    // optional: rearranged forms
      "setups": [{                                // 2–8
          "situation": "<p>…a short problem situation…</p>",   // block
          "setup": "n = (0.950 atm)(2.50 L) / [(0.08206 L·atm/(mol·K))(298 K)]",   // block or a single line of text
          "result": "n = 0.0971 mol"              // inline
      }]
  }],
  "terms": [{ "term": "sigma (σ) bond", "def": "…inline…" }],   // 3–20 key words, each defined precisely
  "examples": [{
      "title": "Geometry of the sulfite ion",    // label text
      "problem": "<p>…</p>",                      // block
      "figures": [ … ],                           // optional, 1–2
      "steps": ["<p>…</p>", "<p>…</p>"],          // 2–10 block strings, one move each
      "answer": "…inline: the final answer in one line…"
  }],                                             // 1–6 (aim for 2–4)
  "mistakes": [{ "wrong": "…inline…", "right": "…inline…" }],   // 3–10
  "details": ["…inline…"],                        // 4–20 little things
  "exam": "<p>…how the AP exam tests this topic…</p>",   // block
  "checks": [{
      "q": "<p>…</p>",                            // block
      "figures": [ … ],                           // optional, 1–2
      "choices": ["…", "…", "…"],                 // 2–4, inline
      "answer": 1,                                // 0-based index of the correct choice
      "rationales": ["…", "Correct. …", "…"]      // one per choice, inline
  }],                                             // 3–8
  "summary": ["…inline…"]                         // 3–10
}
```

Unit overview (`bank/lessons/u<unit>.json`), shown at the top of the unit in the Learn tab:

```
{ "kind": "lesson-unit", "unit": 7,
  "overview": "<p>…what the unit is about, why it matters, how it connects to earlier units (60–300 words)…</p>",
  "bigIdeas": ["…inline…"],                       // 3–7 big ideas of the unit
  "path": "<p>…how the topics build on each other and a suggested order of study…</p>" }
```

Text formatting is exactly the one in `docs/AUTHOR_GUIDE.md` section 4 (block fields: `body`, `problem`, `steps`, `exam`, `q`,
`overview`, `path`, `why`, `situation`, `setup`; inline fields: everything else; label fields: `heading`, `title`, `term`, `name`). Type →, ⇌, −, ×, °, Δ, σ, π
directly. Figures use the figure types of AUTHOR_GUIDE section 6 (table, xy, profile, mb, pewell, particles, lattice, lewis,
pes, massspec, chromatogram, orbitals), each with an `alt` text.

## 5. Working method

1. Read this guide, `docs/AUTHOR_GUIDE.md` sections 4 and 6, the topic's section of `docs/TOPICS.md`, the topic's CED text
   (search the unit's CED file for the topic number), and `docs/examples/lesson-example.json` (a validated lesson for topic 7.2).
   Look at `bank/u<unit>-notes.json` (the short review card of the topic) so the lesson agrees with it and goes deeper.
2. List every CED code of the topic and decide which section teaches each one. Plan the sections in teaching order.
3. Write the lesson. Compute every number with code. Render any figures with
   `node tools/render-figs.mjs bank/lessons/<topic>.json` and look at each PNG it lists.
4. Run `node tools/validate.mjs bank/lessons/<topic>.json`; fix every ERROR and read every warning.
5. Reread the whole lesson as a skeptical AP reader and as a confused student: Is every statement true and precise? Is every
   step of every example justified? Is any little detail of the topic missing? Would the quick checks catch a student who only
   skimmed?
