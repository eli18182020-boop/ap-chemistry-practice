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
