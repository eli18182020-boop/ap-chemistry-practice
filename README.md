# AP Chemistry final practice (Units 1–6)

An interactive AP Chemistry practice exam app, published as a private claude.ai artifact
(slug `661289cd-b7b0-4dfc-9c36-3c5cc2125618`). Original questions in the AP style and in the student's
teacher's format, with every answer explained, regenerating calculation questions, free-response questions with
scoring guides, results that find weak topics, and follow-up quizzes.

## Where things are

| Folder | What it holds |
|---|---|
| `docs/` | The format specification for every quiz: `README.md` (start here), `AUTHOR_GUIDE.md`, `CLASS_STYLE.md` (the teacher's format), `GEN_GUIDE.md`, `TOPICS.md`, `topics.json`, `examples/`, `INTAKE.md` (how Claude applies approved Teacher format photos). |
| `bank/` | The question bank: `u<unit><packet>.json` multiple choice, `u<unit>-frq-*.json` free response, `u<unit>-notes.json` review cards. `verify/` holds the independent check reports, `blind/` the answer-free copies used for blind solving, `gen/` generator samples, `plan/` writing plans. |
| `site/` | The app (plain HTML, CSS and JavaScript). `gen-u*.js` are the "fresh numbers" question generators. `site/data/` is built from `bank/`. |
| `tools/` | `validate.mjs` (one bank file), `build.mjs` (bank → site/data), `test-gen.mjs` (all generators), `stems.mjs` (list a unit's stems), `dist.mjs` (site → dist/ for publishing). |
| `tests/` | `engine.test.mjs` (exam logic), `store.test.mjs` (saving) and `browser/` (Playwright suites plus `serve.mjs`, a static server). |

## Everyday commands

```bash
node tools/validate.mjs bank/u6y.json        # check one bank file
node tools/build.mjs                         # rebuild site/data (add --skip=u1x,u2x to leave packets out)
node tools/test-gen.mjs                      # check every generator
node tests/engine.test.mjs                   # exam-engine logic
node tools/dist.mjs                          # package site/ into dist/
node tests/browser/serve.mjs "$PWD/dist" 8766 &   # serve dist/ locally
E2E_URL=http://127.0.0.1:8766/ node tests/browser/e2e.mjs   # also e2e2, e2e3, e2e-class, e2e-tabs (header and the four added tabs; per-tab checks in tests/browser/tabs/)
```

Publish by sending the changed files in `dist/` to the artifact above (patch mode).

## Rules that always apply

- Questions are original. Never copy or closely paraphrase released College Board questions or the student's own
  class tests and worksheets. The page is not affiliated with College Board.
- The student's examples set the format only: "you shouldn't target those specific questions, just keep the format
  of this teacher in mind" (see `docs/CLASS_STYLE.md`).
- Every new question is solved blind by an independent checker before it ships.
