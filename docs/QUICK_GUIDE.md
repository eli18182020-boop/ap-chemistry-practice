# Quick lesson guide — the first thing a topic opens

A quick lesson teaches one topic in about 10 minutes. The reader is a high-school student who has never seen the topic, is a bit
tired, and wants to *get it*. They said: "easy to learn quickly", "not extremely long", "get the point across", "help explain
exactly how it works", and "I enjoy that it builds off the foundations and helps you visualize, so keep it". The long lesson
(`bank/lessons/<topic>.json`) stays behind a "Go deeper" button, so **you do not need to say everything well — you need to say the
right things clearly**.

The model is `bank/quick/3.4.json` (Ideal Gas Law, two parts). Read it first and match its voice.

## 1. How to write one

1. **Find the one idea.** What single picture in the student's head makes the rest of the topic obvious? (Gas pressure = particles
   hitting walls.) That is `big`, one sentence, everyday words.
2. **Show it.** `look` is one figure (two at most) that shows that idea, with 1–3 sentences telling the student what to notice.
   Prefer a comparison: before/after, small/large, few/many, cold/hot.
3. **Build it up.** `steps` are 3–8 numbered steps. Start from something the student already knows. Each step is one small move
   that follows from the one before, in 1–3 short sentences: cause → effect. Never drop a rule from the sky: the step says *why*.
   Give a step its own figure when a picture explains it faster than words.
4. **Put it together.** `together.say` turns the steps into the rule or the equation, so the student sees where it came from.
   `eqs` shows each equation the student must use, with what every symbol means. `forms` are other ways to use it, one line each
   ("Find moles: n = PV/(RT)").
5. **Set it up.** `setups` are 1–3 short worked problems with real numbers (or, for a topic without math, a real "explain why"
   question answered the way it earns the point on the AP exam). Different kinds: another unknown, another given, a combination.
   Each step is one line.
6. **Watch out.** The 1–3 mistakes that cost the most points, each with the fix.
7. **Little things.** Every other fact of the topic that AP can ask, one line each (2–10 lines).
8. **Checks.** Pick 3 or 4 checks per topic (up to 6 with parts) from the full lesson's `checks`, by position (0 is the first).
   Read each one: the quick lesson alone must teach what it takes to answer it. Prefer the short, clear ones. If a check needs a
   fact you left out, add the fact or pick another check.

**Voice.** Talk to the student ("you"). Short sentences, 8–12 words on average. Everyday words first. When a chemistry word is
needed, put it in `<b>` and explain it right there, the first time ("the <b>mole fraction</b>: the moles of one gas divided by the
total moles"). Concrete numbers beat adjectives. No "it is important to note", no "furthermore", no jokes that cost words, no dashes strung
through a sentence. Do not talk down; do not cheer.

**Correct, even when short.** Simple words must still be true. If the simple version is false in a case AP tests, add the few words
that make it true ("in a rigid tank, …"). Compute every number with code and check significant figures. Follow
`docs/TOPICS.md` for what is and is not assessed, and agree with the full lesson.

**Everything AP tests is in it.** Each Essential Knowledge code of the topic (`docs/ced-codes.json`; its text is in the unit's CED file named in your
assignment) must be taught by actual words in the quick lesson. `covers` quotes those words. One plain line can be enough.
Use the CED as a checklist only: never copy or closely follow its wording.

**Parts.** One part when it fits in about 750 words. A topic with two or three separate ideas gets 2–3 parts (each about
350–560 words), each with its own picture, steps, setup, little things and checks, each making sense on its own. Do not split
a small topic. Do not use parts to avoid cutting.

**Original.** Your own words and examples. Never copy from College Board, a textbook or class material. You may reuse figures
from the full lesson when they are simple enough (take them from its JSON with a script), but a simpler new figure is often better.

## 2. File format: `bank/quick/<topic>.json`

```
{ "kind": "quick", "topic": "3.4",
  "big": "…one sentence, at most 30 words…",
  "parts": [{                                   // 1–3
      "title": "One gas: PV = nRT",             // only when there are 2 or more parts
      "look": { "figures": [ … ], "say": "…what to notice…" },          // 1–2 figures
      "steps": [ "…", { "say": "…", "figures": [ … ] } ],               // 3–8, in order; numbered by the app
      "together": { "say": "…", "eqs": [{ "eq": "PV = nRT", "means": "P in atm, …" }], "forms": ["Find moles: n = PV/(RT)"] },
                                                // eqs (1–4) and forms (1–6) are left out when the topic has no equation
      "setups": [{ "q": "…", "figures": [ … ], "steps": ["…"], "answer": "P = 1.23 atm" }],   // 1–3; figures optional (1)
      "watch": ["…"],                           // 1–3
      "little": ["…"],                          // 2–10, each at most 32 words
      "checks": [0, 1, 5]                       // positions of checks in the full lesson
  }],
  "covers": { "3.4.A.1": "exact words from this lesson", "3.4.A.2": ["exact words", "exact words"] } }
```

All text is inline: `<sub> <sup> <i> <b> <em> <strong> <br>` only, no `<p>` or lists. Other text rules are those of AUTHOR_GUIDE section 4
(type →, ⇌, −, ×, °, Δ directly; no LaTeX, no Markdown). Figures are those of AUTHOR_GUIDE section 6. Two extras for `particles` boxes:

- `"size": 0.5` makes a box half as wide as a full one (0.35–1): the same gas squeezed into less space.
- `"speed": 1`, `2` or `3` puts a short, medium or long arrow on every particle: slow or fast motion (`gas` and `solution` boxes).

Keep figures simple and phone-sized: at most 3 particle boxes side by side, short axis labels and titles (a box title at most about 22
characters), at most 2–3 curves, tables of at most 4 short columns.

## 3. Limits the validator enforces

| | aim | most |
|---|---|---|
| words in a one-part topic | 750 | 850 |
| words in each part of a several-part topic | 560 | 650 |
| words in a sentence | 20 | 26 |
| average words in a sentence | 8–12 | 13 |
| reading level (grade) | 6.5 | 8 |

Chemistry words raise the reading level. Fix it with shorter sentences and plainer words around them, never by dropping the
word AP uses.

## 4. Working method

1. Read this guide, `bank/quick/3.4.json`, the topic in `docs/TOPICS.md`, its CED text, and the full lesson of the topic.
2. Write down the one idea, the steps that lead to it, and the checks you will ask. Then write.
3. Write the file with a small Python script in the scratch folder, so figures and numbers are computed and reused, not retyped.
4. `node tools/validate.mjs bank/quick/<topic>.json` until it passes with no warnings you cannot defend.
5. `node tools/render-figs.mjs bank/quick/<topic>.json` and look at every picture it lists.
6. Read it once more as the student: after each step, could you say why? Is any word used before it is explained? Is there a
   sentence you can delete without losing anything? Delete it.

## 5. What tripped the student reader in earlier units (check for these before you finish)

- **A word or symbol used before it is explained.** Also in picture labels, equations and the quick checks you picked (a check that says
  "chloride" needs "chloride" in the lesson). A symbol that meant something else in an earlier topic needs a word too.
- **The one missing link.** The reader can follow A and C but the step says "so C" without B. Say the line that connects them.
- **Printed arithmetic that does not work on a calculator.** If you print 0.160 ÷ 16.00, the next number is 0.0100. Round once,
  early, and carry the printed number, or show the extra digits. A graph's numbers must match the text's numbers.
- **Skipped algebra.** Show the line where the unknown is isolated.
- **A graph nobody introduces.** Say what is on each axis and what the line does before saying what it proves.
- **A rule for the easy case only.** If the rule fails on one of the quick checks, it is not the rule.
- **"Which number?"** When you say "read it off the table", say which number and where.
- **An exception with no reason.** Give the short reason, or at least say it is an exception to remember.
- **A name with no picture of what it is** (crucible, hydrate, orbital): four words in brackets are enough.
- **Two ideas in one step.** Split them; the numbers are free.
