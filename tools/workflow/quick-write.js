export const meta = {
  name: 'quick-lessons-write',
  description: 'Write the quick lessons of one unit, read them as a student, then check the chemistry and coverage',
  phases: [{ title: 'Write' }, { title: 'Student read' }, { title: 'Check' }],
}
const S = '/tmp/claude-0/s/014333590286/scratchpad'
const RULES = `Project: /home/user/apchem-final. Read first: docs/QUICK_GUIDE.md (follow it exactly) and the model bank/quick/3.4.json (\`node tools/quick-text.mjs 3.4\` prints it as a student reads it).
Only touch bank/quick/<topic>.json for your topics. Do not change any other project file, do not run tools/build.mjs, and do not run git commands that change anything. Work in ${S}/quick/<your topics>/ : write each lesson there first as <topic>.json, validate it there (\`node tools/validate.mjs <path>/<topic>.json\`), and copy it into bank/quick/ only when it passes. Compute every number with code. No College Board, textbook or class wording; no personal data or model names.`
const LIST = { type: 'object', required: ['topics', 'notes'], properties: {
  topics: { type: 'array', items: { type: 'object', required: ['topic', 'parts', 'words', 'grade', 'passes'], properties: { topic: { type: 'string' }, parts: { type: 'number' }, words: { type: 'number' }, grade: { type: 'number' }, passes: { type: 'boolean' } } } },
  notes: { type: 'array', items: { type: 'string' } } } }
const READ = { type: 'object', required: ['findings', 'verdicts'], properties: {
  findings: { type: 'array', items: { type: 'object', required: ['topic', 'where', 'problem', 'suggestion'], properties: { topic: { type: 'string' }, where: { type: 'string' }, problem: { type: 'string' }, suggestion: { type: 'string' } } } },
  verdicts: { type: 'array', items: { type: 'object', required: ['topic', 'easy', 'checksAnswered'], properties: { topic: { type: 'string' }, easy: { type: 'string', description: 'one honest sentence: could a new student learn this from the page alone?' }, checksAnswered: { type: 'string', description: 'for each quick check: your answer and the line of the lesson that gives it, or "not taught"' } } } } } }
const FIX = { type: 'object', required: ['topics', 'fixed', 'open'], properties: {
  topics: LIST.properties.topics,
  fixed: { type: 'array', items: { type: 'object', required: ['topic', 'problem', 'fix'], properties: { topic: { type: 'string' }, problem: { type: 'string' }, fix: { type: 'string' } } } },
  open: { type: 'array', items: { type: 'string' } } } }
const u = args.unit
const out = await pipeline(args.batches,
  b0 => { const b = b0.filter(t => !(args.existing || []).includes(t)); return !b.length ? { topics: [], notes: ['already written'] } : agent(`${RULES}
Write the quick lessons for topics ${b.join(', ')} of Unit ${u}. CED text (checklist only): ${S}/ced/ced-u${u}.txt. For each topic also read its full lesson bank/lessons/<topic>.json, its part of docs/TOPICS.md and its codes in docs/ced-codes.json.
The student's own words about what they want: "easy to learn quickly and efficiently", "summarized enough to get the point across and help explain exactly how it works", "I enjoy that it builds off the foundations though and helps you visualize so keep it". They learn best from why an equation works, from pictures and graphs, and from seeing how equations are set up.
Finish one topic completely (validated, every picture rendered and looked at with tools/render-figs.mjs) before the next. Split a topic into parts only when it really holds separate ideas.${args.notes ? '\n' + args.notes : ''}
Return the structured list.`, { label: `write ${b[0]}-${b[b.length - 1]}`, phase: 'Write', schema: LIST }) },
  (w, b) => agent(`You are a 16-year-old who has not studied these chemistry topics yet (you know the earlier units' basics, nothing else). Run \`cd /home/user/apchem-final && node tools/quick-text.mjs ${b.join(' ')}\` and read ONLY that output. Do not open any other project file: the point is to find out what the page alone teaches. Change nothing.
For each topic: (1) Flag every word or symbol used before it is explained, every step whose "why" is missing or does not follow, every sentence you had to read twice, everything that feels long or repeated, and every place where the picture and the text do not match. (2) Try each quick check using only what the lesson says; give your answer and the exact line that let you answer, or say it is not taught. (3) Say honestly whether you could now explain the topic to a friend. Be picky but fair: report real problems, each with a concrete better wording. Return the structured result.`, { label: `student ${b[0]}-${b[b.length - 1]}`, phase: 'Student read', schema: READ }),
  (r, b) => agent(`${RULES}
You are the independent checker (you did not write these) of the quick lessons bank/quick/<topic>.json for topics ${b.join(', ')} of Unit ${u}. A reader playing a new student reported:
${JSON.stringify(r)}
For each topic:
1. Chemistry: read every sentence as an AP exam reader. Is it true as written, including simplified ones? Recompute every number from scratch with code, with units and significant figures. Compare with the full lesson bank/lessons/<topic>.json and docs/TOPICS.md (scope).
2. Coverage: for each Essential Knowledge code of the topic, read its text in ${S}/ced/ced-u${u}.txt and confirm the quoted words in "covers" really teach it; also confirm that nothing the AP exam often asks on this topic (see the full lesson's details, mistakes and exam parts) is missing: a missing point becomes one short line. Confirm no wording is copied or closely follows the CED.
3. Clarity and length: act on the student's findings that are right. Shorten where you can: this must be quick to read. Keep the voice of docs/QUICK_GUIDE.md.
4. Checks: each chosen check can be answered from the quick lesson alone (check it against the check's real answer in the full lesson).
5. Figures: render them (node tools/render-figs.mjs bank/quick/<topic>.json) and look at each image: correct, simple, matching the text, counts right.
Fix every problem directly in bank/quick/<topic>.json (validate after each change; keep within the limits). Return the structured result: the topics' final state, what you fixed, and anything still open.`, { label: `check ${b[0]}-${b[b.length - 1]}`, phase: 'Check', schema: FIX }).then(f => ({ batch: b, student: r, check: f })))
return out