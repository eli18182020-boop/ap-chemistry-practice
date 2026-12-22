# AP Chemistry practice bank — author guide

You are writing content for an interactive AP Chemistry practice exam (Units 1–9) used by a high-school student preparing for
a cumulative final and for the AP exam. The student answers a question, then reads why the right answer is right and why the
choice they picked is wrong. Explanations are the product: every one must teach.

All paths below are relative to the project root `/home/user/apchem-final`.

## 1. Rules that override everything else

1. **Correct chemistry.** A wrong key or a wrong explanation harms the student. Compute every number with code (`node -e` or
   `python3 -c`), never in your head. After drafting a question, solve it again from scratch as a student would.
2. **Exactly one defensible answer.** No choice other than the key may be arguably correct, and the key must be fully correct,
   including its reasoning clause.
3. **Original questions.** Write new questions in the style, rigor and format of College Board AP Chemistry exam questions.
   Never reproduce or closely paraphrase a released exam question.
4. **In scope.** Test only what `docs/TOPICS.md` lists as assessed; never require anything it lists as not assessed. Give every
   value the student would not have on the exam (see the end of `docs/TOPICS.md`).
5. **The file must pass the validator.** `node tools/validate.mjs bank/<file>.json` must print `PASS`.

## 2. What AP multiple-choice questions look like

- Four choices, one best answer. Never "all of the above", "none of the above", "both … and …", or choices that refer to
  other choices.
- The stem states a complete problem: a short scenario, data, a balanced equation, or a figure, then one clear question.
  Balanced equations include state symbols. Avoid negative stems (NOT, EXCEPT).
- Choices are parallel in grammar and similar in length. The correct choice must not be recognizable by being longest, most
  detailed, or the only one with a qualifier. Numeric choices are listed in ascending or descending order.
- Distractors are built from real student errors: a specific misconception or a specific slip (did not convert °C to K, used
  the coefficient as the order, swapped products and reactants, forgot a mole ratio, added J to kJ, compared molar masses
  instead of intermolecular forces, …). A distractor nobody would choose is a wasted choice.
- Mix the formats the AP exam uses:
  - **calc**: a calculation with realistic numbers (calculators are allowed, but keep arithmetic clean; 2–4 significant figures).
  - **concept**: applying a principle to a new situation.
  - **justify**: each choice is a claim plus its reason ("Increases, because …"). Wrong choices can pair a right claim with a
    wrong reason.
  - **data**: reading a table or graph, then reasoning from it.
  - **model**: particulate diagrams, Lewis diagrams, PES spectra, energy profiles — interpret or choose the right representation.
  - **lab**: procedure, apparatus choice, measurements, sources of error and their effect on the calculated result.
- Difficulty: 1 = one-step application; 2 = multi-step or requires linking two ideas (most questions); 3 = demanding synthesis
  comparable to the hardest AP items (not trickier wording — harder thinking).
- Question sets: 2–3 consecutive questions may share one stimulus (an experiment description, a data table, a graph). Each
  question in a set must be answerable independently of the others' answers.
- Do not test trivia, memorized constants, or significant-figure rules in multiple choice.

## 3. Explanations (the most important part)

Each multiple-choice question has three explanation fields.

- `solution` (HTML, 40–160 words): the full path to the answer, written so that a student who missed the question can follow
  it. For calculations show the setup with units, the substituted numbers and the result, one step per `<p>`. For conceptual
  questions state the governing principle, then apply it to this situation.
- `rationales` (4 entries, same order as `choices`):
  - for the correct choice: starts with `Correct.` followed by one sentence saying why;
  - for each wrong choice (15–45 words): name the specific error or misconception that produces that choice, and say why it is
    wrong. If the distractor is a number, show the wrong calculation that gives it (and make sure it really gives it).
    "This is incorrect because it is not the right answer" style text is unacceptable.
- `takeaway` (one sentence, at most 30 words): the reusable rule or habit that would prevent the mistake next time.

Never refer to choices by letter or position ("choice A", "the first option"): choices may be shuffled. Describe a choice by
its content instead.

## 4. Text formatting

Text fields are strings containing a small HTML subset. Nothing else renders.

- Block fields (`stem`, `ask`, `solution`, `intro`, `prompt`, `model`, `errors`): `<p> <br> <sub> <sup> <i> <b> <em> <strong> <ul> <ol> <li>`.
  Wrap paragraphs in `<p>…</p>`.
- Inline fields (`choices`, `rationales`, `takeaway`, table cells, rubric criteria, notes): `<sub> <sup> <i> <b> <em> <strong> <br>`.
- Label fields (axis labels, figure labels, titles): `<sub> <sup> <i> <b>`.
- No attributes, no other tags, no Markdown, no LaTeX, no `^` or `_`.
- Type these characters directly: `→` (reaction arrow), `⇌` (equilibrium), `−` (minus sign U+2212, for negative numbers,
  subtraction, exponents and charges — not a hyphen), `×`, `·`, `°`, `Δ`, `λ`, `ν`, `ε`, `δ`, `π`, `σ`, `½`, `≈`, `≤`, `≥`, `∝`.
  Write less-than and greater-than as `&lt;` and `&gt;`.
- Formulas: `H<sub>2</sub>O`, `SO<sub>4</sub><sup>2−</sup>`, `Fe<sup>3+</sup>`, `1s<sup>2</sup>2s<sup>2</sup>2p<sup>6</sup>`.
- Scientific notation: `6.02 × 10<sup>23</sup>`, `1.4 × 10<sup>−3</sup> s<sup>−1</sup>`.
- Units: `J/(g·°C)`, `kJ/mol`, `L·atm/(mol·K)`, `M` for mol/L, `g/mol`. A space between number and unit (`25.0 mL`), none
  before `°C` or `%`.
- State symbols: `(s)`, `(l)`, `(g)`, `(aq)` directly after the formula.
- Brackets for concentration: `[NO<sub>2</sub>]`.

## 5. Multiple-choice file format

One file per packet: `bank/<packet>.json`. A complete, validated example is `docs/examples/mcq-example.json` — read it.

```
{
  "kind": "mcq",
  "packet": "u3b",                 // packet id
  "unit": 3,
  "sets": {                        // optional: shared stimuli
    "s1": { "intro": "<p>…</p>", "figures": [ … ] }
  },
  "questions": [
    {
      "id": "u3b-01",              // packet id + two-digit position, in order
      "topic": "3.4",              // primary topic code (must belong to this unit)
      "also": ["1.1"],             // optional: up to 3 other topic codes the question also exercises (any unit 1–9)
      "skill": "calc",             // calc | concept | data | model | lab | justify
      "difficulty": 2,             // 1 | 2 | 3
      "set": "s1",                 // optional: key of a shared stimulus in "sets" (members must be consecutive)
      "stem": "<p>…</p>",          // the question (or the lead-in when a figure follows)
      "figures": [ … ],            // optional: 1–2 figures, drawn directly BELOW the stem
      "ask": "<p>…</p>",           // optional: text that comes after the figures (usually the question sentence)
      "choices": ["…", "…", "…", "…"],
      "choiceFigures": [ …4 figures… ],   // optional: one figure per choice (then choice text may be "")
      "ordered": true,             // optional: set true when the choice order is meaningful (numeric order) and must be kept
      "answer": 2,                 // 0-based index of the correct choice
      "solution": "<p>…</p>",
      "rationales": ["…", "…", "Correct. …", "…"],
      "takeaway": "…"
    }
  ]
}
```

Layout on screen: set intro and set figures (if any) → stem → figures → ask → choices. Because figures come after the stem,
write "shown below", "in the table" or "in the graph" — never "above".

Spread the correct answers evenly over the four positions within a packet (the validator rejects a packet where one position
holds more than 40% of the answers or none).

## 6. Figures

A figure is a JSON object; the app draws it. Every figure needs `"type"` and `"alt"` (a plain-text sentence describing what
the figure shows, including the key values — it is read by students who cannot see the figure). Use only the keys listed.
Label strings accept `<sub> <sup> <i> <b>`.

Phones: on screens up to 480 px wide the app lays out every figure again for the width of its card (fewer tick labels, wrapped legends
and titles, panels on more rows), so you write one figure for all screens. Keep labels, legend names and box titles to a few words
and tables to six columns; long ones wrap. Look at both versions: `node tools/render-figs.mjs <bank-file.json>` and the same with
`--phone` (images end in `-phone.png`; add `--dark` for dark mode). `tests/browser/e2e-figs-phone.mjs` checks every figure at 390 px.

### table
```
{ "type": "table", "alt": "…", "headers": ["Trial", "[NO] (M)", "Initial rate (M/s)"],
  "rows": [["1", "0.010", "2.5 × 10<sup>−5</sup>"], ["2", "0.020", "1.0 × 10<sup>−4</sup>"]], "caption": "optional" }
```

### pes — photoelectron spectrum
```
{ "type": "pes", "alt": "…", "peaks": [{ "be": 126, "n": 2 }, { "be": 9.07, "n": 2 }, { "be": 5.31, "n": 6 }, { "be": 0.74, "n": 2 }],
  "showBE": true, "peakLabels": ["W", "X", "Y", "Z"] }
```
Drawn as on the AP exam: x-axis "Binding energy (MJ/mol)" on a logarithmic scale with the highest energy at the LEFT; y-axis
"Relative number of electrons"; peak height proportional to `n`. Each peak is labeled with its binding energy unless
`showBE` is false. `peakLabels` (optional) adds a letter to each peak, in the order the peaks are listed. A number cannot
keep trailing zeros, so when the text says "1.00 MJ/mol" give that peak `"label": "1.00"` (`{ "be": 1, "n": 4, "label": "1.00" }`).
When a question shows two spectra that the student must compare, give both the same `"range": [lowest, highest]`
(for example `[0.1, 1000]`) so that they are drawn on the same axis. Use real values:

| | 1s | 2s | 2p | 3s | 3p | 3d | 4s |
|---|---|---|---|---|---|---|---|
| H | 1.31 | | | | | | |
| He | 2.37 | | | | | | |
| Li | 6.26 | 0.52 | | | | | |
| Be | 11.5 | 0.90 | | | | | |
| B | 19.3 | 1.36 | 0.80 | | | | |
| C | 28.6 | 1.72 | 1.09 | | | | |
| N | 39.6 | 2.45 | 1.40 | | | | |
| O | 52.6 | 3.12 | 1.31 | | | | |
| F | 67.2 | 3.88 | 1.68 | | | | |
| Ne | 84.0 | 4.68 | 2.08 | | | | |
| Na | 104 | 6.84 | 3.67 | 0.50 | | | |
| Mg | 126 | 9.07 | 5.31 | 0.74 | | | |
| Al | 151 | 12.1 | 7.79 | 1.09 | 0.58 | | |
| Si | 178 | 15.1 | 10.3 | 1.46 | 0.79 | | |
| P | 208 | 18.7 | 13.5 | 1.95 | 1.01 | | |
| S | 239 | 22.7 | 16.5 | 2.05 | 1.00 | | |
| Cl | 273 | 26.8 | 20.2 | 2.44 | 1.25 | | |
| Ar | 309 | 31.5 | 24.1 | 2.82 | 1.52 | | |
| K | 347 | 37.1 | 29.1 | 3.93 | 2.38 | | 0.42 |
| Ca | 390 | 42.7 | 34.0 | 4.65 | 2.90 | | 0.59 |
| Sc | 433 | 48.5 | 39.2 | 5.44 | 3.24 | 0.77 | 0.63 |

### massspec — mass spectrum of an element
```
{ "type": "massspec", "alt": "…", "peaks": [{ "mz": 63, "pct": 69.2 }, { "mz": 65, "pct": 30.8 }], "showPct": true,
  "yLabel": "Relative abundance (%)" }
```
Bars at each mass (x-axis "Mass (amu)"), y-axis 0–100. Each bar is labeled with its percentage unless `showPct` is false
(then the student reads the value from the gridlines, which are every 10%). All labels show the same number of decimal
places; set `"decimals": 1` when the text gives values such as 79.0% that would otherwise be printed as 79%.

### xy — any line graph or scatter plot
```
{ "type": "xy", "alt": "…", "xLabel": "Time (s)", "yLabel": "[A] (M)",
  "x": { "min": 0, "max": 100, "ticks": [0, 20, 40, 60, 80, 100] },
  "y": { "min": 0, "max": 1.0, "ticks": [0, 0.2, 0.4, 0.6, 0.8, 1.0] },
  "series": [{ "name": "Experiment 1", "pts": [[0, 1.0], [20, 0.5], [40, 0.25], [60, 0.125]], "mode": "curve+points" }],
  "marks": [{ "x": 40, "y": 0.25, "text": "P" }], "grid": true }
```
`mode`: `line` (straight segments: heating curves, linear plots), `curve` (smooth curve through the points), `points`,
`line+points`, `curve+points`. `dash: true` draws a dashed line. Omit `x`/`y` to let the app choose the range; use
`"ticks": "none"` for a qualitative sketch with unnumbered axes. `name` adds a legend entry (needed when there are 2+ series).
`marks` are labeled points. Use for concentration–time data, ln[A] or 1/[A] plots, heating/cooling curves,
temperature–time calorimetry data, Beer's-law calibration lines, P–V–T relationships.

### profile — reaction energy profile
```
{ "type": "profile", "alt": "…", "yLabel": "Potential energy (kJ/mol)", "showValues": true,
  "path": [{ "e": 50, "label": "Reactants" }, { "ts": 120 }, { "e": 70, "label": "Intermediate" }, { "ts": 95 }, { "e": 20, "label": "Products" }],
  "path2": [{ "e": 50 }, { "ts": 85 }, { "e": 20 }], "pathLabel": "Uncatalyzed", "path2Label": "Catalyzed",
  "arrows": [{ "label": "X", "from": 50, "to": 120, "at": 0.15 }] }
```
`path` alternates level, peak, level, …: levels are `{ "e": energy, "label"? }`, peaks are `{ "ts": energy }` and must be higher
than both neighbors. One peak = one elementary step. `path2` (optional) is a second pathway drawn dashed over the same
start and end. `showValues: true` numbers the energy axis; omit it for a qualitative diagram. `arrows` draws labeled vertical
double-headed arrows spanning two energies at horizontal position `at` (0 = left edge, 1 = right edge) — use them for
"which arrow represents the activation energy?" questions. The x-axis is "Reaction progress".

### mb — Maxwell–Boltzmann distribution
```
{ "type": "mb", "alt": "…", "xLabel": "Molecular speed", "yLabel": "Number of molecules",
  "curves": [{ "label": "T<sub>1</sub>", "peak": 1.0 }, { "label": "T<sub>2</sub>", "peak": 1.5 }],
  "ea": { "at": 2.4, "label": "E<sub>a</sub>", "shade": true } }
```
Each curve has the Maxwell–Boltzmann shape with its maximum at relative position `peak`; all curves enclose the same area,
so a curve with a larger `peak` (hotter, or lighter molecules) is lower and broader. `ea` (optional) draws a vertical dashed
threshold at that x position; `shade: true` shades the area to its right under each curve. Use "Kinetic energy" as `xLabel`
when `ea` is used.

### pewell — potential energy vs. internuclear distance
```
{ "type": "pewell", "alt": "…", "showValues": true,
  "curves": [{ "label": "H–H", "r0": 74, "depth": 436 }, { "label": "Cl–Cl", "r0": 199, "depth": 242 }] }
```
Each curve is a bond's potential-energy well with its minimum at distance `r0` (pm) and energy −`depth` (kJ/mol); zero energy
is the separated atoms. `showValues: true` numbers the axes; false gives a qualitative sketch.

### particles — particulate diagram
```
{ "type": "particles", "alt": "…",
  "atoms": { "H": { "label": "H", "size": 0.6, "tone": 1 }, "O": { "label": "O", "size": 1.0, "tone": 2 }, "Na": { "label": "Na<sup>+</sup>", "size": 0.8, "tone": 3 } },
  "boxes": [
    { "title": "Before", "layout": "gas", "items": [{ "mol": ["O", "O"], "n": 3 }, { "mol": ["H", "H"], "n": 6 }] },
    { "title": "After", "layout": "gas", "items": [{ "mol": ["O", "H", "H"], "n": 6, "shape": "bent" }] }
  ] }
```
`atoms` defines each kind of particle: `label` is printed inside the circle (at most 5 characters), `size` is the relative
radius (0.4–1.6), `tone` (1–6) picks the fill. Each box contains `items`: `mol` lists the atoms of one particle (1–5 keys; the
first is the central atom, the rest are attached to it) and `n` is how many copies to draw. `shape` for 3+ atoms: `linear`,
`bent` (default for 3), `trigonal` (default for 4), `tetra` (default for 5). `layout`: `gas` (far apart, random, fills the
box), `liquid` (close together, disordered, lower part of the box), `solid` (ordered rows, lower part of the box),
`solution` (dissolved particles spread through a shaded liquid; water molecules are not drawn — say so in the stem). Keep
each box at 70 atoms or fewer; counts must be exactly what the question needs, because students count them.

### lattice — ordered solids (ionic solids, metals, alloys)
```
{ "type": "lattice", "alt": "…", "atoms": { "M": { "label": "Fe", "size": 1.0, "tone": 1 }, "C": { "label": "C", "size": 0.45, "tone": 4 } },
  "rows": ["M M M M M", "M M M M M", "M M M M M"], "interstitial": [{ "r": 0.5, "c": 0.5, "a": "C" }, { "r": 1.5, "c": 2.5, "a": "C" }] }
```
`rows` are strings of space-separated atom keys on a square grid (`.` leaves a vacancy). `interstitial` places extra small
atoms between grid positions (`r`, `c` are row/column positions counted from 0; 0.5 is halfway between). `offset: true` shifts
alternate rows by half a position (close-packed look).

### lewis — Lewis diagrams and structural formulas
```
{ "type": "lewis", "alt": "…", "resonance": false,
  "structures": [{ "label": "Structure 1",
     "atoms": [{ "el": "C", "x": 0, "y": 0 }, { "el": "O", "x": -1, "y": 0, "lp": 2 }, { "el": "O", "x": 1, "y": 0, "lp": 2 }],
     "bonds": [[0, 1, 2], [0, 2, 2]], "bracket": "2−" }] }
```
Atoms have an element symbol and coordinates in bond-length units (bonded atoms about 1 apart; y increases upward; use
angles that suggest the real shape). `lp` = number of lone PAIRS drawn on the atom (the app places them in the open space
around the atom), `dots` = 1 for a single unpaired electron, `charge` = formal charge label such as `"+"` or `"−"`. `bonds` are
`[atomIndex, atomIndex, order]` with order 1, 2 or 3. `bracket` (optional) encloses the structure in square brackets with that
overall charge. Several `structures` are drawn side by side; `resonance: true` puts double-headed arrows between them.
The validator counts electrons and formal charges and warns when a structure does not add up — read those warnings; they
are expected only when the question deliberately shows an invalid structure.

### chromatogram — paper or thin-layer chromatography
```
{ "type": "chromatogram", "alt": "…", "frontCm": 10.0, "ruler": true,
  "lanes": [{ "label": "Dye 1", "spotsCm": [2.5, 8.0] }, { "label": "Dye 2", "spotsCm": [5.0] }] }
```
Distances are measured from the origin line; a centimeter ruler is drawn at the side.

### orbitals — orbital (box) diagrams
```
{ "type": "orbitals", "alt": "…", "rows": [{ "label": "Diagram 1",
   "subshells": [{ "name": "1s", "boxes": ["ud"] }, { "name": "2s", "boxes": ["ud"] }, { "name": "2p", "boxes": ["u", "u", ""] }] }] }
```
Each box holds `""` (empty), `"u"` (one up arrow), `"d"` (one down arrow), `"ud"` (a pair), or `"uu"` / `"dd"` (two parallel
arrows — an invalid pairing, for Pauli-exclusion questions). s has 1 box, p 3, d 5.

### cell — electrochemical cell
```
{ "type": "cell", "alt": "…", "mode": "galvanic",
  "left": { "electrode": "Zn", "solution": "1.0 M Zn(NO<sub>3</sub>)<sub>2</sub>", "label": "Anode" },
  "right": { "electrode": "Cu", "solution": "1.0 M Cu(NO<sub>3</sub>)<sub>2</sub>", "label": "Cathode" },
  "bridge": "KNO<sub>3</sub>(aq)", "device": "voltmeter", "reading": "1.10 V", "electrons": "left-to-right",
  "ions": { "anions": "left", "cations": "right" } }
```
Use it for any Topic 9.8–9.11 question that shows a galvanic (voltaic) or electrolytic cell: identifying the anode,
electron or ion flow, what the voltmeter reads, or what forms at each electrode. Two beakers are drawn with an electrode
dipping into each; `electrode` is printed beside the electrode (omit it for an unidentified metal and give `label`
instead, e.g. `"label": "Electrode X"`), `solution` is printed in the liquid (long text wraps; keep it under 60
characters), and `label` (optional, e.g. "Anode") is printed under the beaker. `bridge` draws a U-shaped salt bridge with
that label (`true` for an unlabelled bridge; omit it to show two beakers with no bridge). `single: true` draws one
container holding both electrodes (molten-salt electrolysis or one solution): give the liquid as `left.solution` only and
no `bridge`. `device` sits on the wire between the electrodes: `voltmeter` (the default for `galvanic`), `bulb`, `none`,
or `power` (a battery symbol; required for `electrolytic`). `reading` (optional) is shown in the voltmeter or above the
bulb or battery, e.g. "1.10 V" or "6.0 V". `electrons` (`left-to-right`, `right-to-left`, `none`) draws e⁻ arrows
above the wire; with `power`, the battery's long plate faces the electrode the electrons leave (the anode). `ions`
(needs a bridge) draws arrows in the salt bridge showing the beaker each kind of ion moves toward; `anionLabel` and
`cationLabel` (e.g. `"NO<sub>3</sub><sup>−</sup>"`, `"K<sup>+</sup>"`) replace the words "anions" and "cations". The validator
warns when the ion arrows disagree with the electron arrows. Signs (+ / −) are never drawn on the electrodes; to ask which
electrode is the anode, leave out `label` and `electrons`.

Anything that is not one of these types (apparatus, glassware) is described in words.

## 7. Free-response file format

One file per FRQ packet: `bank/<name>.json`. A validated example is `docs/examples/frq-example.json` — read it.

AP free-response questions come in two sizes: **long** (10 points, usually 7–10 lettered parts) and **short** (4 points,
usually 3–4 parts). A question is built on one scenario (an experiment, a compound, a reaction) with data, and the parts climb
from retrieval to reasoning. Use the AP task verbs precisely: *calculate* (show work, units), *determine*, *identify*,
*explain* / *justify* (claim + evidence + reasoning tied to particle-level ideas), *predict*, *draw / complete a diagram*,
*write a balanced equation*, *describe* (an experimental step or observation). Parts must be independent enough that a
mistake in one does not make the rest impossible; where a later part uses an earlier answer, the rubric says "consistent
with part (x)".

```
{
  "kind": "frq", "packet": "u5frq", "unit": 5,
  "frqs": [{
    "id": "u5-frq1", "kind": "short", "points": 4, "title": "Decomposition of hydrogen peroxide",
    "topics": ["5.3", "5.5"],                 // all topics touched (at least one from this unit; earlier-unit skills are welcome)
    "intro": "<p>…scenario, equation, data…</p>", "figures": [ … ],     // up to 3 figures
    "parts": [{
      "label": "(a)",                         // "(a)" … or "(b)(i)", "(b)(ii)"
      "prompt": "<p>…</p>", "figures": [ … ],
      "points": 1,                            // 1–3; all parts must add up to 10 (long) or 4 (short)
      "topic": "5.3",
      "rubric": [{ "pts": 1, "criterion": "For the correct calculated value with units: …" }],   // one entry per point
      "model": "<p>…a full-credit response, written the way a top student would write it…</p>",
      "modelFigures": [ … ],                  // optional: when the answer is a drawing (Lewis diagram, graph, particle diagram)
      "errors": "<p>…the most common ways students lose this point and why those responses fail…</p>",
      "numeric": { "value": 495, "tol": 0.03, "unit": "s" }    // optional: final numeric answer and relative tolerance, for auto-checking
    }]
  }]
}
```

Rubric criteria follow the wording of AP scoring guidelines: "For the correct calculated value: …", "For a valid
explanation: …", "For the correct answer and a valid justification: …", with the essential content of an acceptable answer
stated, and "Accept …" notes for equivalent answers. `model` shows complete work. `errors` names real mistakes (for example
"states that the IMFs are stronger without identifying the forces in each substance").

## 8. Review-notes file format

One file per unit: `bank/u<unit>-notes.json`. One note per topic of the unit, used as the student's review card when the
topic shows up as a weakness.

```
{ "kind": "notes", "unit": 5, "notes": [{
    "topic": "5.3",
    "summary": "…2–3 sentences: what this topic is about and what the exam asks you to do with it…",
    "mustKnow": ["…", "…", "…"],        // 3–7 statements a student must be able to use, each one complete and precise
    "formulas": ["ln[A]<sub>t</sub> − ln[A]<sub>0</sub> = −kt", "t<sub>½</sub> = 0.693/k"],   // 0–6, with what the symbols mean when not obvious
    "traps": ["…", "…"],                // 2–5 mistakes that cost points, phrased so the student recognizes them
    "tip": "…one concrete exam strategy for this topic…"
}] }
```

## 9. Plan file format (planner only)

`bank/plan/u<unit>.json` — the blueprint the authors follow.

```
{ "kind": "plan", "unit": 3,
  "packets": [{ "id": "u3a", "items": [
      { "n": 1, "topic": "3.1", "angle": "…the specific idea, the scenario or substances, and what the student must do (at least 14 words)…",
        "skill": "justify", "difficulty": 2, "figure": "none", "set": null }
  ] }],
  "frqs": [{ "id": "u3-frq1", "kind": "long", "title": "…", "scenario": "…the experiment or system, the data given, the figures…",
             "topics": ["3.4", "3.5"], "parts": ["(a) Calculate …", "(b) Explain …"] }] }
```
`figure` is `none` or one of the figure types above. `set` is `null` or a key such as `"s1"` shared by 2–3 consecutive items.
Units 1–6 plan one long and two short free-response questions; Units 7–9 plan two long (`u<unit>-frq1`, `-frq2`) and two
short (`-frq3`, `-frq4`).

## 10. Reference data you may use (state in the question whatever the student needs)

- First ionization energies (kJ/mol): H 1312, He 2372, Li 520, Be 900, B 801, C 1086, N 1402, O 1314, F 1681, Ne 2081, Na 496,
  Mg 738, Al 578, Si 786, P 1012, S 1000, Cl 1251, Ar 1521, K 419, Ca 590.
- Electronegativity (Pauling): H 2.20, Li 0.98, Be 1.57, B 2.04, C 2.55, N 3.04, O 3.44, F 3.98, Na 0.93, Mg 1.31, Al 1.61,
  Si 1.90, P 2.19, S 2.58, Cl 3.16, K 0.82, Ca 1.00, Br 2.96, I 2.66.
- Bond enthalpies (kJ/mol): H–H 436, C–H 413, C–C 347, C=C 614, C≡C 839, C–O 358, C=O 745 (799 in CO<sub>2</sub>), O–H 463,
  O=O 495, N≡N 941, N–H 391, N=O 607, Cl–Cl 242, H–Cl 431, H–F 567, F–F 155, Br–Br 193, H–Br 366, C–Cl 339, H–I 299, I–I 151.
- ΔH°f (kJ/mol): H<sub>2</sub>O(l) −285.8, H<sub>2</sub>O(g) −241.8, CO<sub>2</sub>(g) −393.5, CO(g) −110.5, CH<sub>4</sub>(g) −74.8,
  C<sub>2</sub>H<sub>6</sub>(g) −84.7, C<sub>3</sub>H<sub>8</sub>(g) −103.8, C<sub>2</sub>H<sub>4</sub>(g) +52.3, C<sub>2</sub>H<sub>2</sub>(g) +226.7,
  CH<sub>3</sub>OH(l) −238.7, C<sub>2</sub>H<sub>5</sub>OH(l) −277.7, NH<sub>3</sub>(g) −45.9, NO(g) +90.3, NO<sub>2</sub>(g) +33.2, SO<sub>2</sub>(g) −296.8,
  SO<sub>3</sub>(g) −395.7, HCl(g) −92.3, CaCO<sub>3</sub>(s) −1206.9, CaO(s) −635.1, Fe<sub>2</sub>O<sub>3</sub>(s) −824.2, Al<sub>2</sub>O<sub>3</sub>(s) −1675.7,
  MgO(s) −601.6, H<sub>2</sub>O<sub>2</sub>(l) −187.8.
- Specific heat capacities, J/(g·°C): water 4.18, ice 2.03, steam 2.01, ethanol 2.44, Al 0.897, Fe 0.449, Cu 0.385, Ag 0.235,
  Au 0.129, Pb 0.128. Water: ΔH<sub>fus</sub> = 6.01 kJ/mol, ΔH<sub>vap</sub> = 40.7 kJ/mol. 1 cal = 4.184 J.
- Atomic masses: use the two-decimal values of the AP periodic table.
- Units 7–9 (state these in the question; they are not on the exam sheet). K<sub>a</sub> at 25 °C: HF 6.8 × 10<sup>−4</sup>,
  HNO<sub>2</sub> 4.5 × 10<sup>−4</sup>, HCOOH 1.8 × 10<sup>−4</sup>, C<sub>6</sub>H<sub>5</sub>COOH 6.3 × 10<sup>−5</sup>,
  CH<sub>3</sub>COOH 1.8 × 10<sup>−5</sup>, HOCl 3.0 × 10<sup>−8</sup>, HCN 6.2 × 10<sup>−10</sup>, NH<sub>4</sub><sup>+</sup> 5.6 × 10<sup>−10</sup>,
  H<sub>2</sub>CO<sub>3</sub> 4.3 × 10<sup>−7</sup> and 4.8 × 10<sup>−11</sup>, H<sub>3</sub>PO<sub>4</sub> 7.5 × 10<sup>−3</sup>, 6.2 × 10<sup>−8</sup>,
  4.2 × 10<sup>−13</sup>. K<sub>b</sub>: NH<sub>3</sub> 1.8 × 10<sup>−5</sup>, CH<sub>3</sub>NH<sub>2</sub> 4.4 × 10<sup>−4</sup>,
  C<sub>5</sub>H<sub>5</sub>N 1.7 × 10<sup>−9</sup>. K<sub>sp</sub> at 25 °C: AgCl 1.8 × 10<sup>−10</sup>, AgBr 5.0 × 10<sup>−13</sup>,
  AgI 8.3 × 10<sup>−17</sup>, Ag<sub>2</sub>CrO<sub>4</sub> 1.1 × 10<sup>−12</sup>, BaSO<sub>4</sub> 1.1 × 10<sup>−10</sup>,
  CaCO<sub>3</sub> 3.4 × 10<sup>−9</sup>, CaF<sub>2</sub> 3.9 × 10<sup>−11</sup>, PbCl<sub>2</sub> 1.7 × 10<sup>−5</sup>,
  PbI<sub>2</sub> 9.8 × 10<sup>−9</sup>, Mg(OH)<sub>2</sub> 5.6 × 10<sup>−12</sup>, Ca(OH)<sub>2</sub> 5.0 × 10<sup>−6</sup>.
  S° (J/(mol·K)): H<sub>2</sub>(g) 130.7, O<sub>2</sub>(g) 205.2, N<sub>2</sub>(g) 191.6, H<sub>2</sub>O(l) 70.0, H<sub>2</sub>O(g) 188.8,
  CO<sub>2</sub>(g) 213.8, CO(g) 197.7, CH<sub>4</sub>(g) 186.3, NH<sub>3</sub>(g) 192.8, NO(g) 210.8, NO<sub>2</sub>(g) 240.1,
  N<sub>2</sub>O<sub>4</sub>(g) 304.4, C(graphite) 5.7, CaCO<sub>3</sub>(s) 91.7, CaO(s) 38.1, NaCl(s) 72.1, SO<sub>2</sub>(g) 248.2,
  SO<sub>3</sub>(g) 256.8, C<sub>2</sub>H<sub>5</sub>OH(l) 160.7, Fe(s) 27.3, Fe<sub>2</sub>O<sub>3</sub>(s) 87.4.
  ΔG°<sub>f</sub> (kJ/mol): H<sub>2</sub>O(l) −237.1, H<sub>2</sub>O(g) −228.6, CO<sub>2</sub>(g) −394.4, CO(g) −137.2, CH<sub>4</sub>(g) −50.5,
  NH<sub>3</sub>(g) −16.4, NO(g) +86.6, NO<sub>2</sub>(g) +51.3, N<sub>2</sub>O<sub>4</sub>(g) +99.8, CaCO<sub>3</sub>(s) −1128.8, CaO(s) −603.3.
  Standard reduction potentials (V): F<sub>2</sub>/F<sup>−</sup> +2.87, Au<sup>3+</sup>/Au +1.50, Cl<sub>2</sub>/Cl<sup>−</sup> +1.36,
  O<sub>2</sub> + 4 H<sup>+</sup>/H<sub>2</sub>O +1.23, Br<sub>2</sub>/Br<sup>−</sup> +1.07, Ag<sup>+</sup>/Ag +0.80, Fe<sup>3+</sup>/Fe<sup>2+</sup> +0.77,
  I<sub>2</sub>/I<sup>−</sup> +0.54, Cu<sup>2+</sup>/Cu +0.34, 2 H<sup>+</sup>/H<sub>2</sub> 0.00, Pb<sup>2+</sup>/Pb −0.13, Sn<sup>2+</sup>/Sn −0.14,
  Ni<sup>2+</sup>/Ni −0.25, Co<sup>2+</sup>/Co −0.28, Cd<sup>2+</sup>/Cd −0.40, Fe<sup>2+</sup>/Fe −0.44, Cr<sup>3+</sup>/Cr −0.74,
  Zn<sup>2+</sup>/Zn −0.76, 2 H<sub>2</sub>O/H<sub>2</sub> + 2 OH<sup>−</sup> −0.83, Al<sup>3+</sup>/Al −1.66, Mg<sup>2+</sup>/Mg −2.37,
  Na<sup>+</sup>/Na −2.71, Li<sup>+</sup>/Li −3.05. Indicators (pK<sub>a</sub>, color change): methyl orange 3.7 (red → yellow, pH 3.1–4.4),
  bromothymol blue 7.1 (yellow → blue, pH 6.0–7.6), phenolphthalein 9.4 (colorless → pink, pH 8.2–10.0).
  The exam sheet gives K<sub>w</sub>, F = 96,485 C/mol e<sup>−</sup>, R and the equations listed at the end of docs/TOPICS.md.

## 11. Working method

1. Read your assignment, this guide, and the Unit section of `docs/TOPICS.md`.
2. Draft each question. Then solve it yourself without looking at your key, using code for arithmetic. Check that every
   distractor value really is produced by the error you describe, and that no distractor could be defended as correct.
3. Write the file, run `node tools/validate.mjs <file> --summary`, fix every ERROR, and read every warning (fix it unless
   there is a real reason not to).
4. Before finishing, reread each question once more as a skeptical AP reader: Is the chemistry right? Is anything needed but
   not given? Is anything outside the assessed scope? Would a strong student find exactly one best answer?
