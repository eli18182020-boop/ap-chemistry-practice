# Class-test style (how this student's teacher writes tests)

Learned from a Unit 5 (Kinetics) class test (supplied as screenshots) and the Unit 6 topic worksheets (supplied as
photos). Use this file together with `AUTHOR_GUIDE.md` whenever a quiz should feel like a test from class rather than
like the AP exam. The format of each is summarized in `examples/class-test-unit5.md` and
`examples/class-worksheets-unit6.md`.

**The rule the student set: keep the teacher's format in mind, but do not target the specific questions supplied.**
Apply the forms and conventions below to every topic of every unit, spread evenly. Do not rebuild a supplied question
with new numbers, do not cluster questions on the topics of the supplied questions, and do not weight practice
toward the questions the student missed on a class test (the app's own results decide what to practise).

## How a class test is put together

- **23 multiple-choice questions, 1 point each.** Four choices, one best answer. No free response.
- **About two thirds on the unit just taught, about one third review from earlier units** (the Unit 5 test had 15
  kinetics questions and 8 review questions from Units 1–4), mixed in at random positions.
- **The choices appear in a shuffled order** and carry no letters. Numeric choices are therefore not sorted on the
  class test (this bank still lists numbers in order).
- **Stems are short**: usually one or two sentences, then the choices. A small table or a diagram where needed.
- **Arithmetic is by inspection**: concentrations that double, rates that go ×2 or ×4, volumes that halve. No
  calculator-heavy numbers.
- **Several questions reuse one small data table** (the table is repeated in each question): order in A, order in B,
  the rate law, the value of k, the rate of disappearance of one substance from the rate of formation of another.

## Question forms the teacher uses

| Form | What it looks like | AP-style guide says | Class style |
|---|---|---|---|
| False statement | "Which of the following statements is false?" with four full-sentence statements | avoid | **use** |
| Does not | "Which of the following choices **does not** address the question …?" | avoid | **use**, with the negative word in bold |
| How many | A list I–IV, then "… changes how many of the following?" with number choices | not used | **use** |
| Combination | A short list (I–IV or bullets), then "I and II", "I, II and IV", "All of these" | not used | **use** |
| Linked table | 2–5 questions on the same initial-rate or concentration table | sets of 2–3 | **use** (a set of 3) |
| Choose the diagram | Four particulate diagrams as the choices (alloys, with atomic radii given in the stem) | used | use |
| Read the diagram | An energy profile: how many transition states and intermediates | used | use |
| Quick calculation | One or two steps, plain numbers with units as the choices | used | use, with easy numbers |
| One-sentence concept | "Which is the correct explanation for why …?" with full-sentence choices | used | use |

The wrong choices are the classic misconceptions of each topic (for kinetics: a catalyst changes the amount of
product or the enthalpy change; raising the temperature lowers the activation energy; the mole ratio upside down;
an order read as the coefficient).

## Writing class-style questions

Everything in `AUTHOR_GUIDE.md` still holds (correct chemistry, exactly one defensible answer, in scope, the file
format, a solution, a rationale for every choice that names the mistake behind it, a takeaway), **except** these
points of section 2, which the class style overrides:

1. **Negative stems are allowed.** Put the negative word in bold: `is <b>false</b>`, `does <b>not</b>`. In a
   false-statement question the three true statements must be unarguably true and the false one unarguably false.
   The rationale of each true statement says why it is true.
2. **Roman-numeral questions are allowed.** Write the statements in the stem as an ordered list, then ask either
   "How many of the statements are correct?" (number choices, in order, `"ordered": true`) or for the right
   combination ("I and II only", "I, II and IV"). The solution goes through every statement and says whether it holds
   and why. Each wrong-choice rationale names the statement a student misjudges to arrive there.
3. **"All of these" and "None of these" are allowed, at most once per packet.** Never write "all of the above":
   choices are shuffled, so nothing is reliably "above".
4. **Keep stems short and numbers easy.** One or two sentences. Numbers a student can handle without a calculator.
5. **Original questions only, no targeting.** Never copy, closely paraphrase or rebuild a question from the student's
   class tests or worksheets. Use the teacher's forms on the whole range of topics, with your own scenarios.

A class-style packet is a normal multiple-choice file with `"style": "class"` at file level and the packet id
`u<unit>x` (for example `u5x`). It has 12 questions:

- at least 2 negative-stem questions (one "false statement", one "does not" or "is not");
- exactly 2 roman-numeral questions (one "how many", one combination);
- exactly 1 set of 3 consecutive questions that share one small data table or diagram (a worksheet packet
  `u<unit>y` has 2 such sets, one chained on an equation and one on a graph or diagram, and needs no negative-stem
  or roman-numeral questions beyond those its plan asks for);
- at least 3 quick calculations;
- the rest one-sentence concept questions; at most one choose-the-diagram question;
- difficulty mostly 1 and 2, at most two questions at 3.

## Worksheets (topic practice sheets)

Learned from the Unit 6 topic worksheets, described in `examples/class-worksheets-unit6.md`. The teacher's practice
sheets are open response. They build long chains on one stimulus (one thermochemical equation, one heating curve,
one energy diagram) and label the parts of a diagram with letters or numbers. They put unit conversions inside
every calculation: L → mL → g with a density, J ↔ kJ, g ↔ mol, and specific heat J/(g·°C) ↔ molar heat
capacity J/(mol·°C). They also give data that is not needed (a heat of vaporization in a melting problem).

Worksheet-style questions in this bank:

- **Multiple choice** (`u6y`, `"style": "class"`): four-choice questions in the worksheet manner over all Unit 6
  topics: diagram points named by number or letter, sets that chain on one stimulus, conversions inside the
  calculations and the distractors that the conversion slips produce (J not converted to kJ, molar mass applied
  upside down, an unneeded value used, a volume of water taken as grams without the density step).
- **Free response** (`u6-frq4`, `u6-frq5` in `bank/u6-frq-class.json`, `"style": "class"`): a chain of 10 one-point
  parts on one stimulus, scored against a rubric like the other free-response questions.

When the worksheets of another unit arrive, describe them in `examples/` and add a `u<unit>y` packet the same way.

## More examples from the Teacher format tab

Friends can send photos and notes of the teacher's pages in the app's Teacher format tab (`#teacher`). The student
approves each one there. When the student asks, Claude reads the approved ones and records what they show here, format
only, then writes new class-style questions through the normal checks. The steps, and who can see what, are in
`INTAKE.md`. The rule above still holds: never copy, closely paraphrase or rebuild a photographed question, and record
no names.

## Building a class-style test in the app

`kind: "class"` in the engine: 23 multiple-choice questions, one focus unit (about two thirds) plus review questions
from the earlier units (about one third), class-style questions preferred, no free response, one point each. With no
focus unit it is a class-style final over Units 1–6.
