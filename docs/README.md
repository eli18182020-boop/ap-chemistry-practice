# Format of this practice test (use it for every future quiz)

This folder is the written specification of the quiz format. Any future AP Chemistry quiz or test for this student
should be built to these files, so that it looks and behaves the same way.

| File | What it fixes |
|---|---|
| `TOPICS.md`, `topics.json` | The 91 topics of Units 1–9, what is assessed in each, what is out of scope, and which topics depend on which (used to "branch out" from a weak topic). |
| `AUTHOR_GUIDE.md` | How a question is written: AP style, four choices, one named mistake behind every wrong choice, a worked solution, a one-line takeaway, figures, free-response parts with point-by-point scoring guidelines, review cards. |
| `QUICK_GUIDE.md` | How a quick lesson is written: the 10-minute lesson a topic opens with in the Learn tab (one big idea, a picture, numbered steps, the equation set up, what to watch out for, quick checks taken from the full lesson); one file per topic in `bank/quick/`. |
| `LESSON_GUIDE.md`, `ced-codes.json` | How the full lesson behind “Go deeper” is written: one detailed lesson per topic (explanation sections, figures, worked examples step by step, common mistakes, the little details, quick checks with every choice explained) and one overview per unit; every College Board Essential Knowledge code of the topic must be taught (`ced-codes.json` lists the codes, not the text). |
| `RECALL_GUIDE.md` | How a Daily-review recall card is written: 6–10 short prompts per topic that make the student produce an idea from memory (why, apply with an equation setup, picture, connect, recall), each with a model answer and a self-check list of key points; one file per unit in `bank/recall/`. |
| `GEN_GUIDE.md` | How "fresh numbers" questions are written: a generator makes a new version of a calculation question every time. |
| `CLASS_STYLE.md` | The student's teacher's format (from a class test and worksheets): question forms, packet mix, the class-style test in the app, and the rule not to target the supplied questions. |
| `examples/` | One complete multiple-choice packet and one free-response question in the exact file format, plus format-only summaries of the class examples (`class-test-unit5.md`, `class-worksheets-unit6.md`, `class-frq-final.md`, `class-mcq-final.md`). |
| `INTAKE.md` | How Claude applies the photos and notes friends send in the app's Teacher format tab, once the student has approved them and asks: format notes only, then new questions through the normal checks. |

## The Learn tab: a quick lesson first, the full lesson behind it

| Address | Opens |
|---|---|
| `#learn-<topic>` | the topic's quick lesson, part 1; its full lesson when it has no quick one yet (or the quick one cannot be read) |
| `#learn-<topic>-p<n>` | part n of the quick lesson (a big topic has two or three) |
| `#learn-<topic>-full` | the full lesson |

- Links that offer a topic's lesson ("Learn it", "Lesson") use the short address. Links to a place *inside* the full lesson (the study
  guide's "Why it works") use `-full`.
- **Progress is shared.** A quick lesson's checks are checks of the full lesson, saved by their position there, so an answer given on
  one page shows on the other. Answering every check of the quick lesson (all parts) marks the lesson as done; so does answering
  every check of the full lesson.
- **What the course tracker counts** for a topic with a quick lesson: the quick lesson's checks, plus any other check the student has
  answered. So 3 of 3 right on the quick lesson is all of them.
- Minutes shown on the course map, a unit page and the "Continue" card are those of the lesson that opens.
- "Continue" goes to the part last opened, or to the next part once that one's checks are all answered. "Quick lesson" on the full
  lesson's page goes back to the part it was opened from.
- With the app open twice (two browser tabs, or a phone and a laptop), a page that comes back to the front first takes in the lesson
  progress saved in the other one, so neither overwrites it.

## Remembering it long term

The app's **Daily review** (`#review`) schedules short reviews of every topic the student has added (a finished lesson joins by
itself) so each idea comes back just before it would be forgotten; its items come from the lessons, the recall cards above and the
question bank, so new lessons and cards feed it with no extra format. Each topic's printable two-minute **Recap** (`#recap-<topic>`)
is for coming back to a topic later, and the Progress tab's **Back up my progress** keeps a copy of all saved progress, the review
history included.

## The two shared tabs in the app

Two tabs share data between the student (the artifact's owner) and friends they invite. Their database rules are in the
project's `tools/capabilities.json`; `INTAKE.md` has the full data model, who can see what, and what the rules do not stop.

- **Teacher format** (`#teacher`, `site/teacher.js`). Friends with edit access send photos and notes of their teacher's
  worksheets, quizzes, homework, notes or grading, as examples of the teacher's question *format*. Only the sender and
  the owner see them. The owner approves each one or marks it "Not used". The page never makes questions from them;
  when the owner asks in a chat, Claude applies the approved ones by following `INTAKE.md` (format notes in
  `CLASS_STYLE.md`, then new questions through the normal checks).
- **Ask Claude** (`#ask`, `site/ask.js`). A friend types or photographs a question they are stuck on. Claude, running as
  that friend, explains it step by step; the app finds its topics among the 91 in `topics.json` and targets that friend's
  practice on them (Adaptive "Topics I asked about", review cards, the study guide). Saved questions are seen by the
  asker and the owner only. These answers are not checked like the bank's questions and never go into `bank/`.

## The format in short

1. **Structure of a test.** Section I is multiple choice (four choices, about 90 seconds each, some questions in sets
   that share a stimulus). Section II is free response: long questions worth 10 points and short questions worth
   4 points, each split into lettered parts. A full practice final is 60 multiple-choice questions plus 6 free-response
   questions (one per unit), weighted 50/50 like the AP exam. The Full AP exam has the real exam's shape over Units 1–9:
   60 multiple-choice questions, as many from each unit as the AP unit weights give it, then 7 free-response questions
   (3 long, 4 short), AP-style questions only.
2. **Every answer is explained.** Each choice has its own rationale: why the right one is right, and for each wrong one
   the specific mistake that leads to it. Each question also has a full worked solution and a one-sentence takeaway.
3. **Free response is scored against a guideline.** Each part lists what earns each point, a model answer and the
   common errors. The student ticks the points earned.
4. **Unit 6 always includes specific-heat questions with unit conversions** (kg ↔ g, J ↔ kJ, cal ↔ J, per gram ↔ per
   mole, °C and K temperature changes).
5. **Regenerating.** A new test draws questions the student has not seen first, reshuffles the choices, and gives
   calculation questions new numbers.
6. **After each test** the results name the weakest topics, and follow-up quizzes are built from them plus the related
   topics they depend on.
7. **Checking.** Every question is solved blind by an independent checker before it is used; a key that two blind
   solves do not confirm is fixed or removed.
8. **Original questions only.** Questions are written in the AP style; released College Board questions are never
   copied or closely paraphrased.

## Calibrating with the student's own examples

When the student supplies tests or quizzes from class, use them to adjust: which topics the teacher stresses, the
wording and difficulty of the teacher's questions, how much work must be shown, and which reference data are given.
Record what was learned at the end of this file so that the next quiz uses it. Do not copy the supplied questions
into the bank; write new questions in the same style.

### Notes from examples

The student's standing rule, in their words: "you shouldn't target those specific questions, just ceep the format of
this teacher in mind". So the examples set the *format*, applied evenly to every topic; they never decide which
questions are written or practised. Full details are in `CLASS_STYLE.md`.

- **Unit 5 class test (Canvas).** 23 multiple-choice questions, 1 point each, choices shuffled. Mostly short
  one-sentence concept questions, several questions linked to one data table, a few quick calculations with easy
  numbers, and one each of: **false**-statement, does **not**, "how many of I–IV", combination answer, choose the
  diagram, read the diagram. About two thirds on the current unit and one third review. Recorded as form counts only
  in `examples/class-test-unit5.md`.
- **Unit 6 worksheets (topics 6.1–6.9).** Several parts chained on one equation or one set of data; points on a diagram
  labelled by letter or number; heating curves with lettered segments; +/− and EXO/ENDO classification tables;
  dissolving as three steps; specific heat ↔ molar heat capacity conversions; L → mL → g, J ↔ kJ and g ↔ mol
  conversions with an unneeded value sometimes given; Hess's law with the target ΔH printed in parentheses; formation
  equations. Data conventions: J/g°C, water's c as 4.2, 4.18 or 4.184, trailing decimal points ("100."), kJ/mol_rxn.
  Recorded in `examples/class-worksheets-unit6.md`.
- **What changed in the app.** A "Class-style test" (23 MC, pick a unit or all six), a "Question style" choice in
  Build your own (Mixed / Like my class tests / AP exam style only), twelve class-style questions per unit, a Unit 6
  worksheet-style packet, and two worksheet-style Unit 6 free-response questions.
- **When more examples arrive**, add their forms and conventions to `CLASS_STYLE.md` (format only), and add a
  worksheet-style packet `u<unit>y` for that unit if they are worksheets.
- **Examples sent through the app.** Friends can send photos and notes in the Teacher format tab (`#teacher`). The
  student approves them there, and Claude applies the approved ones only when the student asks, following `INTAKE.md`.
