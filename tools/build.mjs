#!/usr/bin/env node
// Assembles the site's data files from the verified question bank.
// Usage: node tools/build.mjs [--allow-partial]
//   bank/u<unit><letter>.json   multiple-choice packets      -> site/data/mcq.json + site/data/sets.json
//   bank/u<unit>-frq-*.json     free-response questions      -> site/data/frq.json
//   bank/u<unit>-notes.json     topic review cards           -> site/data/notes.json
//   docs/topics.json            units and topics             -> site/data/topics.json
//   bank/lessons/<topic>.json   Learn-tab lessons            -> site/data/lessons-u<unit>.json (one file per unit)
//   bank/lessons/u<unit>.json   unit overviews               -> site/data/lessons.json (index: overviews + lesson outlines)
//                                                             + site/data/guide.json (the study guide's extract: terms, details, equations)
//   bank/recall/u<unit>.json    Daily-review recall cards    -> site/data/recall-u<unit>.json + site/data/recall.json (the review index:
//                                                             cards per topic, the topics with a lesson, and every topic's review-item
//                                                             ids and kinds, derived by site/recall.js itself; see recallIndex below)
// Every bank file must pass tools/validate.mjs first. Data files hold one record per line.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import vm from 'node:vm'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BANK = path.join(ROOT, 'bank'), OUT = path.join(ROOT, 'site/data')
const partial = process.argv.includes('--allow-partial')
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'))
// --skip=u1x,u2x leaves out packets (by file name without .json), e.g. ones still being verified
const skipArg = process.argv.find(a => a.startsWith('--skip='))
const skip = new Set(skipArg ? skipArg.slice(7).split(',').map(s => s.trim()).filter(Boolean) : [])
const files = fs.readdirSync(BANK).filter(f => f.endsWith('.json') && !skip.has(f.replace(/\.json$/, ''))).sort()
if (skip.size) console.log('  skipping: ' + [...skip].join(', '))
const problems = []

for (const f of files) {
  const res = spawnSync('node', [path.join(ROOT, 'tools/validate.mjs'), path.join(BANK, f)], { encoding: 'utf8' })
  if (res.status !== 0) problems.push(`${f} does not pass the validator`)
}

// ---- lessons (bank/lessons) ----
const LES = path.join(BANK, 'lessons')
const lessonFiles = fs.existsSync(LES) ? fs.readdirSync(LES).filter(f => f.endsWith('.json')).sort() : []
for (const f of lessonFiles) {
  const res = spawnSync('node', [path.join(ROOT, 'tools/validate.mjs'), path.join(LES, f)], { encoding: 'utf8' })
  if (res.status !== 0) problems.push(`lessons/${f} does not pass the validator`)
}

// ---- recall cards (bank/recall) ----
const REC = path.join(BANK, 'recall')
const recallFiles = fs.existsSync(REC) ? fs.readdirSync(REC).filter(f => /^u\d\.json$/.test(f)).sort() : []
for (const f of recallFiles) {
  const res = spawnSync('node', [path.join(ROOT, 'tools/validate.mjs'), path.join(REC, f)], { encoding: 'utf8' })
  if (res.status !== 0) problems.push(`recall/${f} does not pass the validator`)
}

const topics = read(path.join(ROOT, 'docs/topics.json'))
// Unit 6 questions that need a unit conversion: listed by the verifiers in bank/verify/u6*.report.json ("conv": [ids]).
const convFile = path.join(BANK, 'verify/u6-conv.json')
let convIds = fs.existsSync(convFile) ? new Set(read(convFile)) : null
const VER = path.join(BANK, 'verify')
if (fs.existsSync(VER)) for (const f of fs.readdirSync(VER).filter(f => /^u6[a-z]\.report\.json$/.test(f))) {
  try { const r = read(path.join(VER, f)); if (Array.isArray(r.conv)) { convIds = convIds || new Set(); r.conv.forEach(id => convIds.add(id)) } } catch (e) { problems.push(`${f} is not readable`) }
}
const plain = s => String(s || '').replace(/<[^>]+>/g, ' ')

const mcq = [], sets = [], frq = [], notes = []
for (const f of files) {
  const d = read(path.join(BANK, f))
  if (d.kind === 'mcq') {
    for (const [k, s] of Object.entries(d.sets || {})) sets.push({ id: `${d.packet}:${k}`, ...s })
    for (const q of d.questions) {
      const rec = { ...q, unit: d.unit, packet: d.packet }
      if (d.style) rec.style = d.style
      if (q.set) rec.set = `${d.packet}:${q.set}`
      if (d.unit === 6 && ['6.4', '6.5', '6.6'].includes(q.topic)) {
        const t = plain(q.stem) + ' ' + plain(q.ask) + ' ' + plain(q.solution) + ' ' + q.choices.map(plain).join(' ')
        const mixed = (/\bkJ\b/.test(t) && /\d\s?J\b/.test(t)) || /\bkg\b/.test(t) || /\bcal\b/.test(t) || /\bmg\b/.test(t) || /J\/\(mol/.test(t) && /J\/\(g/.test(t)
        if (convIds ? convIds.has(q.id) : (q.skill === 'calc' && mixed)) rec.conv = true
      }
      mcq.push(rec)
    }
  } else if (d.kind === 'frq') for (const x of d.frqs) frq.push(d.style ? { ...x, unit: d.unit, style: d.style } : { ...x, unit: d.unit })
  else if (d.kind === 'notes') for (const n of d.notes) notes.push({ ...n, unit: d.unit })
}

// ---- completeness checks ----
const ids = new Set()
for (const q of mcq) { if (ids.has(q.id)) problems.push(`duplicate question id ${q.id}`); ids.add(q.id) }
const perTopic = Object.fromEntries(topics.topics.map(t => [t.id, 0]))
for (const q of mcq) perTopic[q.topic]++
for (const [t, n] of Object.entries(perTopic)) if (n < 2) problems.push(`topic ${t} has only ${n} multiple-choice question(s)`)
for (const u of topics.units) {
  const fs_ = frq.filter(x => x.unit === u.unit)
  if (!fs_.some(x => x.kind === 'long') || fs_.filter(x => x.kind === 'short').length < 2) problems.push(`unit ${u.unit} needs 1 long and 2 short free-response questions (has ${fs_.map(x => x.kind).join(', ') || 'none'})`)
}
const noted = new Set(notes.map(n => n.topic))
for (const t of topics.topics) if (!noted.has(t.id)) problems.push(`topic ${t.id} has no review card`)
const conv = mcq.filter(q => q.conv)
if (conv.filter(q => q.topic === '6.4').length < 4) problems.push(`only ${conv.filter(q => q.topic === '6.4').length} topic 6.4 questions are flagged as unit-conversion questions`)

const lessons = [], overviews = []
for (const f of lessonFiles) {
  let d
  try { d = read(path.join(LES, f)) } catch (e) { continue }
  if (d.kind === 'lesson') lessons.push({ ...d, unit: +d.topic.split('.')[0] })
  else if (d.kind === 'lesson-unit') overviews.push(d)
}
const order = new Map(topics.topics.map((t, i) => [t.id, i]))
lessons.sort((a, b) => order.get(a.topic) - order.get(b.topic))
const haveLesson = new Set(lessons.map(l => l.topic))
const missingLessons = topics.topics.filter(t => !haveLesson.has(t.id)).map(t => t.id)
if (missingLessons.length) problems.push(`${missingLessons.length} topic(s) have no lesson: ${missingLessons.join(' ')}`)
for (const u of topics.units) if (!overviews.some(o => o.unit === u.unit)) problems.push(`unit ${u.unit} has no lesson overview (bank/lessons/u${u.unit}.json)`)

const recall = []
for (const f of recallFiles) { try { const d = read(path.join(REC, f)); if (d.kind === 'recall') recall.push(d) } catch (e) { /* reported by the validator above */ } }
for (const u of topics.units) if (!recall.some(r => r.unit === u.unit)) problems.push(`unit ${u.unit} has no recall cards (bank/recall/u${u.unit}.json)`)

if (problems.length) {
  console.log('PROBLEMS:\n  ' + problems.join('\n  '))
  if (!partial) { console.log('Build stopped (use --allow-partial to build anyway).'); process.exit(1) }
}

fs.mkdirSync(OUT, { recursive: true })
const lines = arr => '[\n' + arr.map(r => JSON.stringify(r)).join(',\n') + '\n]\n'
fs.writeFileSync(path.join(OUT, 'mcq.json'), lines(mcq))
fs.writeFileSync(path.join(OUT, 'sets.json'), lines(sets))
fs.writeFileSync(path.join(OUT, 'frq.json'), lines(frq))
fs.writeFileSync(path.join(OUT, 'notes.json'), lines(notes))
fs.writeFileSync(path.join(OUT, 'topics.json'), JSON.stringify(topics))
// Learn tab: a small index for the course map, then one file per unit loaded when a lesson is opened
for (const f of fs.readdirSync(OUT).filter(f => /^lessons(-u\d)?\.json$/.test(f))) fs.unlinkSync(path.join(OUT, f))
const plainWords = s => (String(s || '').replace(/<[^>]+>/g, ' ').match(/\S+/g) || []).length
fs.writeFileSync(path.join(OUT, 'lessons.json'), JSON.stringify({
  units: overviews.sort((a, b) => a.unit - b.unit).map(o => ({ unit: o.unit, overview: o.overview, bigIdeas: o.bigIdeas, path: o.path })),
  lessons: lessons.map(l => ({ topic: l.topic, unit: l.unit, minutes: l.minutes, hook: l.hook, goals: l.goals, sections: l.sections.map(x => x.heading), checks: l.checks.length, words: l.sections.reduce((t, x) => t + plainWords(x.body), 0) })),
}))
for (const u of topics.units) {
  const ls = lessons.filter(l => l.unit === u.unit)
  if (ls.length) fs.writeFileSync(path.join(OUT, `lessons-u${u.unit}.json`), lines(ls.map(({ kind, ...l }) => l)))
}
// Study guide: a small extract of the lessons (per topic its key terms, its first three "little things" and the name and form of
// each equation), so the guide can show a unit's glossary and details without reading every unit's full lesson file
fs.writeFileSync(path.join(OUT, 'guide.json'), JSON.stringify({
  v: 1,
  topics: Object.fromEntries(lessons.map(l => [l.topic, {
    terms: (l.terms || []).map(x => [x.term, x.def]),
    details: (l.details || []).slice(0, 3),
    eqs: (l.equations || []).map(e => [e.name, e.eq]),
  }])),
}))
// Daily review: recall cards, one file per unit (loaded when needed) and a small index of how many each topic has
for (const f of fs.readdirSync(OUT).filter(f => /^recall(-u\d)?\.json$/.test(f))) fs.unlinkSync(path.join(OUT, f))
const recallCount = {}
for (const r of recall.sort((a, b) => a.unit - b.unit)) {
  for (const c of r.cards) recallCount[c.topic] = (recallCount[c.topic] || 0) + 1
  fs.writeFileSync(path.join(OUT, `recall-u${r.unit}.json`), lines(r.cards))
}
const rindex = recallIndex(topics.topics, lessons, recall)
fs.writeFileSync(path.join(OUT, 'recall.json'), JSON.stringify({ units: recall.map(r => r.unit), topics: recallCount, ...rindex }))
const kb = f => (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + ' KB'
console.log(`Built site/data: ${mcq.length} multiple-choice (${sets.length} sets, ${conv.length} unit-conversion, ${mcq.filter(q => q.style === 'class').length} class-style), ${frq.length} free-response, ${notes.length} review cards`)
console.log(`  mcq.json ${kb('mcq.json')}, frq.json ${kb('frq.json')}, notes.json ${kb('notes.json')}, sets.json ${kb('sets.json')}`)
console.log('  per unit: ' + topics.units.map(u => `U${u.unit} ${mcq.filter(q => q.unit === u.unit).length}`).join(', '))
console.log(`  recall.json ${kb('recall.json')} (review index: ${Object.values(rindex.items).reduce((t, l) => t + l.length, 0)} items of ${Object.keys(rindex.items).length} topics)`)
console.log(`  lessons: ${lessons.length} of ${topics.topics.length} topics, ${overviews.length} unit overviews` + (lessons.length ? `, lessons.json ${kb('lessons.json')}, guide.json ${kb('guide.json')}` : ''))

/** The Daily review's index (data/recall.json): { v, day, lessons: [topics with a lesson], items: { topic: [compact items] } }, so the
    review counts due and new items without reading the lesson files. The items are derived by site/recall.js itself (App.Recall.core,
    run here as tests/recall.test.mjs runs it), from exactly what the app reads: per topic, its lesson from lessons-u<unit>.json and
    the cards of recall-u<unit>.json. day: the review's day number of this build (an item answered since then that the index does not
    know means the index is older than the lessons, and the app reads that unit's files instead). */
function recallIndex (topicList, lessonList, recallList) {
  const ctx = { console, Date, Math, JSON, Promise, setTimeout, clearTimeout, Object, Array, String, Number, isFinite, parseInt, parseFloat, RegExp, Error }
  ctx.globalThis = ctx
  ctx.App = { views: {} }
  vm.createContext(ctx)
  for (const f of ['rich.js', 'recall.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'site', f), 'utf8'), ctx, { filename: f })
  const core = ctx.App.Recall.core
  const asRead = x => JSON.parse(JSON.stringify(x)) // what the app gets from the JSON files
  const lessonOf = new Map(lessonList.map(l => [l.topic, asRead((({ kind, ...x }) => x)(l))]))
  const cardsOf = new Map(recallList.map(r => [r.unit, asRead(r.cards)]))
  const items = {}
  for (const t of topicList) items[t.id] = Array.from(core.indexTopic(t.id, lessonOf.get(t.id) || null, cardsOf.get(core.unitOfTopic(t.id)) || []))
  return { v: 1, day: core.dayOf(Date.now()), lessons: lessonList.map(l => l.topic), items }
}
