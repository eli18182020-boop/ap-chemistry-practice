# Quick lessons: where the work stands (2026-12-22)

- Units 1–3 (28 topics): written, read by a student-style reviewer, checked. PUBLISHED as version 1797912927-db2c (89 files).
- Unit 4 (9 topics): written, reviewed, fixes applied. Still to do: a read-through, then build, tests, publish.
- Unit 5 (11 topics): stopped part-way. Some first drafts are in `bank/quick/5.*.json`; NOT reviewed. Run the unit again with
  the drafts that exist listed in `existing`.
- Units 6–9: not started (6.1–6.9, 7.1–7.12, 8.1–8.11, 9.1–9.11).
- Lesson 3.6 (full and quick): real-gas curves now come from reference data (CoolProp), not the van der Waals model.

How to go on: `tools/workflow/quick-write.js` writes, reads and checks one unit (args: unit, batches of 3–4 topics, existing, notes).
`tools/workflow/run-suites.sh` runs the browser suites; `tools/workflow/livediff.py <dist>` lists what differs from the live app.
Release from a copy of the project that leaves out units that are not checked yet (delete their `bank/quick/<unit>.*.json`, build, test, dist).

`main` was left at the release before this one, because this branch also holds the unchecked Unit 5 drafts. Move `main` up once Units 4 and 5 are checked.
The student has not said yet whether the length of the quick lessons feels right: ask before writing Units 6–9.

## Update, 22 Dec (later)
- Unit 4: read through, tested, PUBLISHED as version 1797922877-fc5e (90 files). A reworded check question gets a new review id (review cards are identified by question text), so leave question texts alone once published; answer choices may be fixed.
- Units 5, 6 and 7: written, student-read, checked, read through, tested from a release copy, PUBLISHED (versions 1797923700-bd71, 1797924013-bc0b, then Unit 7).
- `tests/browser/tabs/frq.mjs`: the sketch-pad check failed now and then on a busy machine. After a reload the restored scroll position could leave the pad just below the window. The test now scrolls to the pad first; the app was right.
- Units 8 and 9: being written and checked (one run per unit). Not published until read through and tested from a release copy.
- Seen, not changed: lesson checks and the same checks in the Daily review always show their choices in the written order (B is right 117 times in 328 four-choice checks, D 40). Mixing the order must be display-only: saved answers are stored by position.
