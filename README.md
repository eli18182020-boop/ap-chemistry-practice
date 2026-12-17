# AP Chemistry final practice (Units 1–9)

An interactive AP Chemistry practice exam app, published as a private claude.ai artifact
(slug `661289cd-b7b0-4dfc-9c36-3c5cc2125618`). Original questions in the AP style and in the student's
teacher's format, with every answer explained, regenerating calculation questions, free-response questions with
scoring guides, results that find weak topics, and follow-up quizzes.

The app covers all 91 topics of Units 1–9. A saved course-scope choice on the Practice page ("Semester · Units 1–6", the
default, or "Full course · Units 1–9") sets the units of the Quick check, the Half-length exam, Build your own's defaults
and Adaptive practice; the Full practice final and the class-style finals stay on the semester's Units 1–6, and the
**Full AP exam** card has the real exam's shape over every unit (60 multiple-choice questions by the AP unit weights in
90 minutes, then 7 free-response questions in 105 minutes).

To remember it long term, the **Daily review** (`#review`, in the header with the number of reviews due) brings back each idea of
the topics the student has learned just before it would be forgotten: key terms, equations and why they work, equation setups,
worked examples, common mistakes, quick checks, recall cards and fresh practice questions, spaced out over days to months. A
finished lesson (or a topic the course tracker counts as learned) joins it automatically, and a missed practice question brings
its topic back sooner. Every topic also has a printable two-minute **Recap** (`#recap-<topic>`) for coming back to it later.
**Back up my progress** on the Progress tab copies every saved document (tests, answers, free-response work, lessons, Daily review)
as a backup code or file, and **Restore from a backup** puts it back; Reset progress keeps the Daily review unless asked to erase it.

## Where things are

| Folder | What it holds |
|---|---|
| `docs/` | The format specification for every quiz: `README.md` (start here), `AUTHOR_GUIDE.md`, `CLASS_STYLE.md` (the teacher's format), `GEN_GUIDE.md`, `TOPICS.md`, `topics.json`, `examples/`, `INTAKE.md` (how Claude applies approved Teacher format photos). |
| `bank/` | The question bank: `u<unit><packet>.json` multiple choice, `u<unit>-frq-*.json` free response, `u<unit>-notes.json` review cards. `verify/` holds the independent check reports, `blind/` the answer-free copies used for blind solving, `gen/` generator samples, `plan/` writing plans. |
| `site/` | The app (plain HTML, CSS and JavaScript). `gen-u*.js` are the "fresh numbers" question generators. `site/data/` is built from `bank/`. `cloud.js` wraps the platform's database, uploads, user and Claude calls for the two shared tabs, `ask.js` is the Ask Claude tab (`#ask`), `teacher.js` the Teacher format tab (`#teacher`), `learn.js` the Learn tab (`#learn`, a lesson per topic from `bank/lessons/`), `track.js` the course tracker (`#tracker`, opened from Progress: which units and topics are learned, worked out from every practice answer, test, quiz, lesson and Daily review quick check; its rules are in the file's header and on the page), `recall.js` the Daily review and recaps (`#review`, `#recap-<topic>`; scheduling, storage and wiring in its header) and `backup.js` the progress backups. |
| `tools/` | `validate.mjs` (one bank file), `build.mjs` (bank → site/data), `test-gen.mjs` (all generators), `stems.mjs` (list a unit's stems), `dist.mjs` (site → dist/ for publishing), `capabilities.json` (the artifact's declared capabilities and database rules, exactly as live; change them only with the owner, through `declare_capabilities`). |
| `tests/` | `engine.test.mjs` (exam logic), `store.test.mjs` (saving), `adaptive.test.mjs` (Adaptive practice), `app.test.mjs` (saved-state records and routes), `cloud.test.mjs` (`site/cloud.js` against a fake platform), `learn.test.mjs` (the Learn tab's helpers), `track.test.mjs` (the course tracker's rules), `recall.test.mjs` (the Daily review's scheduler and storage), `backup.test.mjs` (checking backups) and `browser/` (Playwright suites plus `serve.mjs`, a static server). `browser/mock-claude.js` stands in for `window.claude` (it enforces the rules in `tools/capabilities.json` and fakes uploads, user and Claude); `browser/cloud/helpers.mjs` opens the page as owner, Editor, Contributor, Viewer, signed out, or with no `window.claude`. |

## Everyday commands

```bash
node tools/validate.mjs bank/u6y.json        # check one bank file
node tools/build.mjs                         # rebuild site/data (add --skip=u1x,u2x to leave packets out)
node tools/test-gen.mjs                      # check every generator
for t in tests/*.test.mjs; do node "$t" || break; done   # engine, store, adaptive, app and cloud checks
node tools/dist.mjs                          # package site/ into dist/
node tests/browser/serve.mjs "$PWD/dist" 8766 &   # serve dist/ locally (or "$PWD/site" while working); stop it when done
E2E_URL=http://127.0.0.1:8766/ node tests/browser/e2e.mjs   # also e2e2, e2e3, e2e-class, e2e-classmcq (Class-style MCQ final and shared answer lists), e2e-classfrq (Class-style FRQ final), e2e-tabs (header and the tabs; per-tab checks in tests/browser/tabs/), e2e-learn (the Learn tab, with its own lesson fixture), e2e-track (the course tracker), e2e-review (the Daily review, recaps, its wiring into the other tabs, reset and backups)
E2E_URL=http://127.0.0.1:8766/ node tests/browser/e2e-cloud.mjs   # Ask Claude, Teacher format and the shared data, for every role, with the mock platform (about 2 minutes)
```

`e2e`, `e2e2` and `e2e3` read the address only from `E2E_URL`; the others also take it as the first argument. Set `SHOTS=<folder>`
to keep the screenshots. The browser suites never reach the real platform: `e2e-cloud` (with `tests/browser/cloud/ask.mjs`,
`teacher.mjs` and `security.mjs`) runs every page with `tests/browser/mock-claude.js`, so real Claude answers, uploads and the
live rules are checked on the published artifact.

Publish by sending the changed files in `dist/` to the artifact above (patch mode). Publishing pages does not change the
artifact's capabilities or database rules: those are declared separately and are already live, exactly as in
`tools/capabilities.json`.

## Privacy of the Ask Claude and Teacher format tabs (for the owner)

The page tells visitors that Teacher format photos and notes are seen only by the sender and the owner, and Ask Claude
questions only by the asker and the owner. The database rules (`tools/capabilities.json`) enforce that for documents,
review statuses included (`review/<uid>/items/<itemId>`: read by that person and the owner, written by the owner only),
and the page stores ids only, never names. Some limits come from the platform, not the page (details in
`docs/INTAKE.md`, "What the rules do not stop"):

- Anyone invited as an **Editor**, a friend from outside the organization included, can list and open every uploaded
  photo through the platform's assets API, and can publish new page code or looser rules that read everything. Invite
  as Editors only friends you trust with that; others can be Viewers (they can still ask Claude, and send photos to you).
- Anyone who can read a document can see when it was written, so with few visitors timing can point to a person.

## Rules that always apply

- Questions are original. Never copy or closely paraphrase released College Board questions or the student's own
  class tests and worksheets. The page is not affiliated with College Board.
- The student's examples set the format only: "you shouldn't target those specific questions, just keep the format
  of this teacher in mind" (see `docs/CLASS_STYLE.md`).
- Every new question is solved blind by an independent checker before it ships.
