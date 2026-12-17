// Logic tests for the Daily review (site/recall.js, App.Recall): node tests/recall.test.mjs
// The scheduler, item derivation, sessions and storage run here against small fakes of App, Store, fetch and Gen with a fixed clock;
// the views are checked in the browser (tests/browser/e2e-review.mjs).
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

let fails = 0, checks = 0
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.log('  FAIL: ' + msg) } }
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')')
const clone = x => x === null || x === undefined ? x : JSON.parse(JSON.stringify(x))

// ---------- fixtures ----------
const TOPICS = []
for (let u = 1; u <= 9; u++) for (let k = 1; k <= 10; k++) TOPICS.push({ id: u + '.' + k, unit: u, name: 'Topic ' + u + '.' + k })
const B = { units: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(u => ({ unit: u, name: 'Unit ' + u })), topics: TOPICS, topic: Object.fromEntries(TOPICS.map(t => [t.id, t])), byTopic: {}, notes: {} }
TOPICS.forEach(t => { B.byTopic[t.id] = [] })
B.byTopic['7.3'] = [{ id: 'q1', topic: '7.3' }, { id: 'q2', topic: '7.3' }, { id: 'q3', topic: '7.3', set: 's1' }, { id: 'q4', topic: '7.3' }]
B.byTopic['7.4'] = [{ id: 'q9', topic: '7.4' }]
function lesson73 () {
  return {
    topic: '7.3', unit: 7,
    summary: ['K is products over reactants.', 'Solids and liquids are left out.', 'K depends only on temperature.'],
    equations: [{ name: 'Equilibrium constant', eq: 'K = [C]/[A]', meaning: 'brackets are equilibrium molarities', why: '<p>Because rates are equal.</p>', when: 'at equilibrium', forms: ['[C] = K[A]'],
      setups: [{ situation: '<p>[A] = 0.10, [C] = 0.40. Find K.</p>', setup: 'K = 0.40/0.10', result: 'K = 4.0' }, { situation: '<p>K = 2, [A] = 1. Find [C].</p>', setup: '[C] = 2(1)', result: '2 M' }] }],
    terms: [{ term: 'equilibrium', def: 'Forward and reverse rates are equal.' }, { term: 'reaction quotient', def: 'Q, the same ratio at any moment.' }, { term: 'equilibrium', def: 'A duplicate term name.' }],
    examples: [{ title: 'Finding K', problem: '<p>Find K.</p>', steps: ['<p>Write K.</p>', '<p>Substitute.</p>'], answer: 'K = 4' }],
    mistakes: [{ wrong: 'Solids go in K.', right: 'Pure solids are left out.' }],
    details: ['K has no units on the exam.'], exam: '<p>Expect K expressions.</p>',
    checks: [{ q: '<p>Which is left out of K?</p>', choices: ['gas', 'solid', 'aqueous ion'], answer: 1, rationales: ['No.', 'Correct. Solids are constant.', 'No.'] }, { q: '<p>Broken check</p>', choices: ['only one'], answer: 0 }]
  }
}
const CARDS7 = { kind: 'recall', unit: 7, cards: [
  { id: 'r7.3-1', topic: '7.3', type: 'recall', q: '<p>Write K for A ⇌ 2B.</p>', a: '<p>K = [B]<sup>2</sup>/[A].</p>', points: ['products over reactants', 'coefficient becomes exponent'], covers: ['7.3.A.1'] },
  { id: 'r7.3-2', topic: '7.3', type: 'why', q: '<p>Why are solids left out?</p>', a: '<p>Their concentration is constant.</p>', points: ['constant concentration', 'absorbed into K'] },
  { id: 'r7.3-3', topic: '7.3', type: 'connect', q: '<p>Q and Le Châtelier?</p>', a: '<p>Q moves toward K.</p>', points: ['Q < K', 'forward shift'], links: ['7.4'] },
  { id: 'r7.3-4', topic: '7.3', type: 'mystery', q: '<p>Unknown type becomes recall.</p>', a: '<p>Yes.</p>' },
  { id: 'r7.3-5', topic: '7.3', type: 'why', q: '', a: '<p>No prompt: skipped.</p>' },
  { id: 'r7.4-1', topic: '7.4', type: 'apply', q: '<p>Set up Q.</p>', a: '<p>Q = 2.</p>', points: ['Q expression', 'compare with K'] }
] }
const LESSONS_INDEX = { units: [], lessons: [{ topic: '7.3', unit: 7, minutes: 20 }, { topic: '1.1', unit: 1, minutes: 20 }] }
const LESSON11 = { topic: '1.1', unit: 1, summary: ['The mole counts particles.'], terms: [{ term: 'mole', def: '6.022 × 10<sup>23</sup> particles' }] }

// ---------- the sandbox ----------
function makeSandbox (opts = {}) {
  const files = Object.assign({
    'data/lessons.json': LESSONS_INDEX, 'data/lessons-u7.json': [lesson73()], 'data/lessons-u1.json': [LESSON11],
    'data/recall.json': { units: [7], topics: { '7.3': 4, '7.4': 1 } }, 'data/recall-u7.json': CARDS7
  }, opts.files || {})
  const store = { docs: opts.docs || {}, saves: [], loads: [], fail: opts.fail || {} }
  const Store = {
    mode: () => 'local',
    load: name => { store.loads.push(name); if (store.fail[name]) return Promise.resolve({ value: null, sure: false }); return Promise.resolve({ value: clone(store.docs[name] === undefined ? null : store.docs[name]), sure: true }) },
    save: (name, value) => { store.saves.push(name); if (value === null) delete store.docs[name]; else store.docs[name] = clone(value) },
    flushAll: () => {}
  }
  const ctx = { console, Date, Math, JSON, Promise, setTimeout, clearTimeout, Object, Array, String, Number, isFinite, parseInt, parseFloat, RegExp, Error }
  ctx.globalThis = ctx
  const fetched = []
  ctx.fetch = url => { fetched.push(url); return files[url] === undefined ? Promise.resolve({ ok: false, status: 404, json: () => Promise.reject(new Error('404')) }) : Promise.resolve({ ok: true, json: () => Promise.resolve(clone(files[url])) }) }
  ctx.Store = Store
  ctx.Gen = { forTopic: t => (opts.gens || { '7.3': [{ id: 'eq-k' }, { id: 'eq-q' }] })[t] || [] }
  const emitted = []
  ctx.App = { S: { B: opts.B || B, state: { seen: { q2: { n: 1, c: 1, last: 20000 } } }, ready: true }, views: {}, emit: (e, d) => emitted.push([e, d]), on: () => {} }
  const shared = []
  if (opts.lessonUnit) { // the app's shared lesson-file cache (app.js App.lessonUnit), with the calls it gets
    const memo = {}
    ctx.App.lessonUnit = u => { shared.push(u); return memo[u] || (memo[u] = ctx.fetch('data/lessons-u' + u + '.json').then(r => { if (!r.ok) { delete memo[u]; throw new Error('404') } return r.json() })) }
  }
  vm.createContext(ctx)
  for (const f of ['rich.js', 'recall.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'site', f), 'utf8'), ctx, { filename: f })
  const Rc = ctx.App.Recall
  let now = opts.now || new Date(2026, 11, 17, 10, 0).getTime()
  Rc._setClock(() => now)
  return { ctx, Rc, C: Rc.core, store, emitted, fetched, shared, setNow: t => { now = t }, getNow: () => now }
}
const { Rc, C, ctx } = makeSandbox()
const I = C.IDX
const T0 = C.dayOf(new Date(2026, 11, 17, 10, 0).getTime())

// 1. days start at 4:00 local time
{
  const d16noon = C.dayOf(new Date(2026, 11, 16, 12, 0).getTime()), d17at1 = C.dayOf(new Date(2026, 11, 17, 1, 0).getTime()), d17at359 = C.dayOf(new Date(2026, 11, 17, 3, 59).getTime()), d17at4 = C.dayOf(new Date(2026, 11, 17, 4, 0).getTime())
  ok(d17at1 === d16noon && d17at359 === d16noon, 'a review at 1 am or 3:59 counts for the previous day')
  ok(d17at4 === d16noon + 1 && d17at4 === T0, 'the day changes at 4:00')
  eq(new Date(C.dayStart(T0)).getHours(), 4, 'dayStart is 4:00 local time')
  ok(C.dayOf(C.dayStart(T0)) === T0 && C.dayOf(C.dayStart(T0) - 1) === T0 - 1, 'dayStart and dayOf agree at the boundary')
  eq(C.dayFromISO(C.isoOfDay(T0)), T0, 'ISO dates round-trip to day numbers')
  ok(C.dayFromISO('2026-13-40') === null || typeof C.dayFromISO('2026-13-40') === 'number', 'a malformed date does not throw')
  ok(C.dayFromISO('') === null && C.dayFromISO('soon') === null, 'empty or non-date strings give null')
}

// 2. new items and learning
{
  const o = { id: 'L:7.3:term:abc', unit: 7 }
  const a = C.schedule(null, 1, T0, o)
  ok(a[I.PHASE] === 1 && a[I.DUE] === T0 && a[I.FAILS] === 1 && a[I.IVL] === 0, 'Again on a new item: learning, due again today, one fail')
  const a2 = C.schedule(a, 1, T0, o)
  ok(a2[I.FAILS] === 1, 'a second Again the same day does not count as another fail')
  const h = C.schedule(null, 2, T0, o), gd = C.schedule(null, 3, T0, o), ez = C.schedule(null, 4, T0, o)
  ok(h[I.DUE] === T0 + 1 && gd[I.DUE] === T0 + 1 && ez[I.DUE] === T0 + 4, 'new: Hard and Good → 1 day, Easy → 4 days')
  ok(gd[I.PHASE] === 2 && gd[I.EASE] === 250 && gd[I.REPS] === 1 && gd[I.LAST] === T0, 'a graduated item is in review with ease 2.5')
  const g2 = C.schedule(a, 3, T0, o)
  ok(g2[I.DUE] === T0 + 1 && g2[I.PHASE] === 2, 'after Again, a Good answer in the same session gives 1 day')
  eq(C.preview(null, T0, o), [0, 1, 1, 4], 'previews of a new item: a few cards, 1, 1, 4 days')
  eq(C.fmtIvl(0) + '|' + C.fmtIvl(1) + '|' + C.fmtIvl(12) + '|' + C.fmtIvl(90) + '|' + C.fmtIvl(365), 'In a few cards|1 day|12 days|about 3 months|about 1 year', 'interval labels')
}

// 3. repeated Good from new gives roughly 1, 3, 8, 20, 50
{
  const o = { id: 'L:7.3:eq:seq', unit: 7, maxIvl: 3650 }
  let s = null, d = T0
  const ivls = []
  for (let k = 0; k < 6; k++) { s = C.schedule(s, 3, d, o); ivls.push(s[I.IVL]); d = s[I.DUE] }
  ok(ivls[0] === 1 && ivls[1] === 3, 'Good, Good: 1 then 3 days (' + ivls.join(', ') + ')')
  ok(ivls[2] >= 7 && ivls[2] <= 8 && ivls[3] >= 17 && ivls[3] <= 21 && ivls[4] >= 40 && ivls[4] <= 55, 'then about 8, 19, 45 days (' + ivls.join(', ') + ')')
  ok(ivls.every((v, i) => !i || v > ivls[i - 1]), 'each Good grows the interval')
}

// 4. review grades, lapses and relearning, ease bounds
{
  const o = { id: 'R:r7.3-1', unit: 7, maxIvl: 3650 }, rev = (ivl, ease, last) => [T0, ivl, ease, 4, 0, last === undefined ? T0 - ivl : last, 2, 0]
  const hard = C.schedule(rev(10, 250), 2, T0, o), good = C.schedule(rev(10, 250), 3, T0, o), easy = C.schedule(rev(10, 250), 4, T0, o)
  ok(hard[I.EASE] === 235 && Math.abs(hard[I.IVL] - 12) <= 1, 'Hard: ease − 0.15, about 1.2 × I (' + hard[I.IVL] + ')')
  ok(good[I.EASE] === 250 && Math.abs(good[I.IVL] - 25) <= 2, 'Good: ease unchanged, about E × I (' + good[I.IVL] + ')')
  ok(easy[I.EASE] === 265 && Math.abs(easy[I.IVL] - 32.5) <= 2, 'Easy: ease + 0.15, about 1.3 × E × I with the old ease (' + easy[I.IVL] + ')')
  const small = C.schedule(rev(1, 130), 2, T0, o)
  ok(small[I.IVL] === 2, 'Hard never gives less than I + 1')
  const lapse = C.schedule(rev(10, 250), 1, T0, o)
  ok(lapse[I.LAPSES] === 1 && lapse[I.EASE] === 230 && lapse[I.PHASE] === 1 && lapse[I.DUE] === T0 && lapse[I.FAILS] === 1, 'Again in review: a lapse, ease − 0.2, relearning, due today')
  const re = C.schedule(lapse, 3, T0, o)
  ok(re[I.IVL] === 1 && re[I.PHASE] === 2 && re[I.EASE] === 230, 'relearned with Good: 1 day, back in review, the lower ease kept')
  const reEasy = C.schedule(lapse, 4, T0, o)
  ok(reEasy[I.IVL] === 4, 'relearned with Easy: 4 days')
  let s = rev(10, 140)
  for (let k = 0; k < 6; k++) s = C.schedule(Object.assign(s.slice(), { 6: 2 }), 1, T0 + k, o)
  ok(s[I.EASE] === 130, 'ease never falls below 1.3')
  s = rev(10, 290)
  for (let k = 0; k < 4; k++) s = C.schedule(s, 4, s[I.DUE], o)
  ok(s[I.EASE] === 300, 'ease never rises above 3.0')
  const st = C.normState([1, 2, 999, 1, 0, 1, 2, 0])
  ok(st[I.EASE] === 300 && C.normState([1, 2]) === null && C.normState('x') === null, 'damaged saved states are repaired or dropped')
}

// 5. early reviews ("Review this topic now")
{
  const o = { id: 'L:7.3:term:early', unit: 7, maxIvl: 3650 }
  const s = [T0 + 15, 20, 250, 3, 0, T0 - 5, 2, 0]
  const g = C.schedule(s, 3, T0, o)
  ok(g[I.IVL] === 20, 'reviewed 5 days into a 20-day interval: Good keeps the interval (never shrinks it) (' + g[I.IVL] + ')')
  const s2 = [T0 + 5, 20, 250, 3, 0, T0 - 15, 2, 0], g2 = C.schedule(s2, 3, T0, o)
  ok(g2[I.IVL] >= 36 && g2[I.IVL] <= 40, 'reviewed after 15 of 20 days: growth from the 15 days actually elapsed (' + g2[I.IVL] + ')')
  const s3 = [T0 + 9, 10, 250, 3, 0, T0 - 1, 2, 0], h3 = C.schedule(s3, 2, T0, o)
  ok(h3[I.IVL] === 10, 'Hard early: still never shorter than before')
  const pv = C.preview([T0 + 1, 2, 250, 3, 0, T0 - 1, 2, 0], T0, o)
  ok(pv[3] > pv[2] && pv[2] >= pv[1], 'early: Easy still waits longer than Good, Good at least as long as Hard (' + pv.join(', ') + ')')
  const a3 = C.schedule(s3, 1, T0, o)
  ok(a3[I.PHASE] === 1 && a3[I.DUE] === T0, 'Again early: a lapse as usual')
}

// 6. rounding and the deterministic spread
{
  ok(C.spread(2.5, 'x', 1) === 3 && C.spread(2.4, 'x', 1) === 2, 'below 3 days: plain rounding, no spread')
  const vals = []
  for (let k = 0; k < 200; k++) { const v = C.spread(100, 'id' + k, 3); vals.push(v); ok(v >= 95 && v <= 105, 'spread stays within ±5%') }
  ok(new Set(vals).size > 5, 'different items spread differently (' + new Set(vals).size + ' values)')
  ok(C.spread(100, 'same', 4) === C.spread(100, 'same', 4) && Number.isInteger(C.spread(37.3, 'a', 2)), 'the spread is the same for the same id and repetition, whole days')
  const o = { id: 'det', unit: 7, maxIvl: 3650 }, s = [T0, 10, 250, 4, 0, T0 - 10, 2, 0]
  eq(C.schedule(s, 3, T0, o), C.schedule(s, 3, T0, o), 'the same answer always gives the same schedule')
}

// 7. maximum interval
{
  const s = [T0, 25, 250, 4, 0, T0 - 25, 2, 0]
  ok(C.schedule(s, 3, T0, { id: 'm', unit: 7, maxIvl: 30 })[I.IVL] === 30, 'capped at the maximum interval (30)')
  ok(C.schedule(s, 4, T0, { id: 'm', unit: 7 })[I.IVL] <= 180, 'default cap 180 days')
  ok(C.schedule(null, 4, T0, { id: 'm', unit: 7, maxIvl: 2 })[I.IVL] === 2, 'even a new Easy answer respects the cap')
}

// 8. exam dates
{
  const exams = C.examList({ exams: { semester: C.isoOfDay(T0 + 20), ap: C.isoOfDay(T0 + 60) } })
  eq(exams.map(e => [e.key, e.day - T0, e.units.length]), [['semester', 20, 6], ['ap', 60, 9]], 'examList reads both exams')
  const s = [T0, 10, 250, 4, 0, T0 - 10, 2, 0]
  const u3 = C.schedule(s, 3, T0, { id: 'e', unit: 3, maxIvl: 3650, exams })
  ok(u3[I.DUE] === T0 + 19 && u3[I.IVL] === 19, 'a Unit 3 item due after the semester final comes back the day before it (' + (u3[I.DUE] - T0) + ')')
  const u8s = [T0, 40, 250, 4, 0, T0 - 40, 2, 0], u8 = C.schedule(u8s, 3, T0, { id: 'e', unit: 8, maxIvl: 3650, exams })
  ok(u8[I.DUE] === T0 + 59, 'a Unit 8 item ignores the semester final but comes back before the AP exam (' + (u8[I.DUE] - T0) + ')')
  const u8b = C.schedule(s, 3, T0, { id: 'e', unit: 8, maxIvl: 3650, exams })
  ok(u8b[I.DUE] - T0 >= 24, 'a Unit 8 item due before the AP exam is not moved (' + (u8b[I.DUE] - T0) + ')')
  const near = C.examList({ exams: { semester: C.isoOfDay(T0 + 3), ap: '' } })
  ok(C.schedule(s, 3, T0, { id: 'e', unit: 3, maxIvl: 3650, exams: near })[I.DUE] - T0 > 3, 'an exam 3 days away or less does not cap anything')
  ok(C.examCap(T0 + 30, T0, 2, [{ day: T0 + 4, units: [2] }]) === T0 + 3, 'an exam 4 days away still caps (to the day before)')
  ok(C.schedule(null, 3, T0, { id: 'e', unit: 3, exams })[I.DUE] === T0 + 1, 'short intervals are not touched')
}

// 9. item derivation: stable ids, optional parts, removed items
{
  const items = C.deriveLesson('7.3', lesson73())
  const kinds = items.map(i => i.kind)
  eq(kinds, ['summary', 'eq', 'setup', 'setup', 'term', 'term', 'term', 'example', 'mistake', 'check'], 'every part of a lesson gives its items (the broken check is skipped)')
  ok(items[0].id === 'L:7.3:summary' && /^L:7\.3:term:[0-9a-z]{6}$/.test(items[4].id), 'ids: source, topic, kind and a six-character hash')
  ok(new Set(items.map(i => i.id)).size === items.length && /-2$/.test(items[6].id), 'two terms with the same name get unique ids (-2)')
  const edited = lesson73()
  edited.terms[0].def = 'Rewritten definition.'; edited.terms.unshift({ term: 'new term', def: 'Added first.' }); edited.summary.push('Another idea.'); edited.sections = [{ heading: 'x', body: '<p>y</p>' }]
  const ids2 = C.deriveLesson('7.3', edited).map(i => i.id)
  ok(items.every(i => ids2.indexOf(i.id) >= 0), 'editing a definition, adding a term or changing other parts keeps every existing id')
  const renamed = lesson73(); renamed.terms[1].term = 'quotient, renamed'
  ok(C.deriveLesson('7.3', renamed).map(i => i.id).indexOf(items[5].id) < 0, 'renaming a term gives a new id')
  eq(C.keyHash('<b>Equilibrium</b>  constant'), C.keyHash('equilibrium constant'), 'the hash ignores markup, case and spacing')
  eq(C.deriveLesson('1.1', { topic: '1.1', terms: [{ term: 'mole' }], equations: [{ name: 'no eq' }], examples: [{ title: 'x' }] }).length, 0, 'missing optional fields are tolerated (incomplete parts skipped)')
  eq(C.deriveLesson('1.1', null).length, 0, 'no lesson: no lesson items')
  const cards = C.deriveCards(CARDS7.cards)
  eq(cards.map(c => c.id + ':' + c.kind), ['R:r7.3-1:recall', 'R:r7.3-2:why', 'R:r7.3-3:connect', 'R:r7.3-4:recall', 'R:r7.4-1:apply'], 'recall cards: id R:<card id>, unknown types read as recall, incomplete cards skipped')
  const all = C.deriveTopic('7.3', lesson73(), CARDS7.cards, true)
  eq(all.slice(0, 4).map(i => i.kind), ['summary', 'eq', 'why', 'recall'], 'a topic introduces the summary, equations and why cards first')
  ok(all[all.length - 1].id === 'Q:7.3' && all.every(i => i.topic === '7.3'), 'one practice-question item per topic, last; only the topic\'s own cards')
  ok(all.filter(i => i.auto).map(i => i.kind).join() === 'check,question', 'quick checks and the practice question are graded automatically')
  eq(C.unitOfId('R:r7.3-1') + C.unitOfId('L:12.4:term:x') * 0 + C.unitOfId('Q:9.2'), 7 + 9, 'the unit of an id comes from its topic code')
}

// 10. strength, tricky items, grade suggestions
{
  ok(Math.abs(C.retention([T0, 10, 250, 1, 0, T0 - 10, 2, 0], T0) - 0.9) < 1e-9, 'retention is 0.9 when an item is exactly due')
  ok(Math.abs(C.retention([T0, 10, 250, 1, 0, T0 - 20, 2, 0], T0) - 0.81) < 1e-9, 'and 0.81 one interval overdue')
  ok(C.retention([T0, 0, 250, 1, 0, T0, 1, 1], T0) === 0.5, 'an item being relearned counts half')
  eq([C.strengthLabel(0.9), C.strengthLabel(0.85), C.strengthLabel(0.75), C.strengthLabel(0.7), C.strengthLabel(0.69), C.strengthLabel(null)], ['Strong', 'Strong', 'Okay', 'Okay', 'Fading', null], 'labels: Strong ≥ 85%, Okay 70–85%, Fading below')
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }], st = { a: [T0, 10, 250, 1, 0, T0 - 10, 2, 0], b: [T0, 0, 250, 1, 0, T0, 1, 1] }
  const sg = C.strength(items, st, T0)
  ok(Math.abs(sg.value - 0.7) < 1e-9 && sg.introduced === 2 && sg.label === 'Okay', 'a topic averages its introduced items only')
  eq(C.strength(items, {}, T0), { value: null, label: null, introduced: 0 }, 'a topic with nothing introduced has no strength')
  let s = null
  for (let k = 0; k < 4; k++) { s = C.schedule(s, 1, T0 + k, { id: 't', unit: 7 }); s = C.schedule(s, 1, T0 + k, { id: 't', unit: 7 }) }
  ok(s[I.FAILS] === 4 && C.isTricky(s) && !C.isTricky([T0, 1, 250, 1, 0, T0, 2, 3]), 'forgotten on 4 days → tricky (repeats on one day count once)')
  eq([C.suggestGrade(3, 3), C.suggestGrade(2, 4), C.suggestGrade(1, 3), C.suggestGrade(0, 2), C.suggestGrade(0, 0)], [3, 2, 1, 1, null], 'ticked points suggest Good, Hard or Again')
  eq([C.autoGrade(true, false), C.autoGrade(true, true), C.autoGrade(false, false), C.autoGrade(false, true)], [3, 2, 1, 1], 'auto grades: right Good, guessed Hard, wrong Again')
}

// 11. sessions: ordering, interleaving, new items
{
  const mkI = (id, topic) => ({ id, topic })
  const items = [mkI('a1', 'A'), mkI('a2', 'A'), mkI('a3', 'A'), mkI('b1', 'B'), mkI('c1', 'C')]
  const st = { a1: [T0, 10, 250, 1, 0, T0 - 10, 2, 0], a2: [T0 - 5, 5, 250, 1, 0, T0 - 10, 2, 0], a3: [T0 - 1, 1, 250, 1, 0, T0 - 2, 2, 0], b1: [T0 - 2, 20, 250, 1, 0, T0 - 22, 2, 0], c1: [T0 + 3, 5, 250, 1, 0, T0 - 2, 2, 0] }
  eq(C.dueItems(items, st, T0).map(i => i.id), ['a2', 'a3', 'b1', 'a1'], 'due items: most overdue relative to the interval first; future items left out')
  eq(C.interleave(C.dueItems(items, st, T0)).map(i => i.id), ['a2', 'b1', 'a3', 'a1'], 'interleaved: the same topic not twice in a row when avoidable')
  eq(C.interleave([mkI('x', 'A'), mkI('y', 'A'), mkI('z', 'B'), mkI('w', 'B')]).map(i => i.topic).join(''), 'ABAB', 'interleave alternates two topics')
  eq(C.pickNew([[mkI('n1', 'A'), mkI('n2', 'A'), mkI('n3', 'A')], [mkI('m1', 'B')]], {}, 3).map(i => i.id), ['n1', 'm1', 'n2'], 'new items are taken in turn from the topics')
  const ses = C.buildSession({ topics: [items.filter(i => i.topic === 'A'), [mkI('b1', 'B'), mkI('b2', 'B'), mkI('b3', 'B')]], states: st, today: T0, size: 5, newLeft: 10 })
  eq(ses.map(i => i.id), ['a2', 'b1', 'a3', 'a1', 'b2'], 'a session: due first (interleaved), then new items up to the session size')
  eq(C.buildSession({ topics: [[mkI('n1', 'A'), mkI('n2', 'A')]], states: {}, today: T0, size: 20, newLeft: 1 }).map(i => i.id), ['n1'], 'new items stop at what today still allows')
  eq(C.buildSession({ topics: [items.filter(i => i.topic !== 'B')], states: st, today: T0, size: 2, newLeft: 5 }).length, 2, 'never more than the session size')
  const early = C.buildSession({ topics: [[mkI('c1', 'C'), mkI('c2', 'C')]], states: st, today: T0, size: 20, newLeft: 0, early: true })
  eq(early.map(i => i.id), ['c1', 'c2'], 'early review: items not yet due, and new items, are included')
  ok([3, 4, 5].indexOf(C.againGap('x', 1)) >= 0 && C.againGap('x', 1) === C.againGap('x', 1), 'Again brings an item back after 3–5 cards')
  ok(C.estimateMinutes([{ kind: 'term' }, { kind: 'question' }, { kind: 'check' }]) === 3 && C.estimateMinutes([]) === 1, 'minutes estimate')
}

// 12. the practice question: generators and bank questions take turns and rotate
{
  const bank = [{ id: 'q1', last: 5 }, { id: 'q2', last: -1 }, { id: 'q4', last: 2 }]
  const p1 = C.pickQuestion({ gens: ['g1', 'g2'], bank, used: [], includeBank: true, seed: 11 })
  ok(p1.kind === 'gen' && p1.gen === 'g1' && p1.id === 'g.g1.11', 'first draw: a generator with the new seed')
  let used = C.noteUsed([], 'g.g1')
  const p2 = C.pickQuestion({ gens: ['g1', 'g2'], bank, used, includeBank: true, seed: 12 })
  ok(p2.kind === 'bank' && p2.id === 'q2', 'after a generator: a bank question, never-answered first')
  used = C.noteUsed(used, 'q2')
  const p3 = C.pickQuestion({ gens: ['g1', 'g2'], bank, used, includeBank: true, seed: 13 })
  ok(p3.kind === 'gen' && p3.gen === 'g2', 'then the other generator')
  used = C.noteUsed(used, 'g.g2')
  const p4 = C.pickQuestion({ gens: ['g1', 'g2'], bank, used, includeBank: true, seed: 14 })
  ok(p4.kind === 'bank' && p4.id === 'q4', 'then the bank question answered longest ago that was not drawn recently')
  eq(C.pickQuestion({ gens: ['g1'], bank, used: ['g.g1'], includeBank: false, seed: 3 }).kind, 'gen', 'bank questions off: generators only')
  eq(C.pickQuestion({ gens: [], bank: [], used: [] }), null, 'nothing to draw: null')
  const onlyBank = []
  let u2 = []
  for (let k = 0; k < 6; k++) { const p = C.pickQuestion({ gens: [], bank, used: u2, includeBank: true, seed: k }); onlyBank.push(p.id); u2 = C.noteUsed(u2, p.id) }
  ok(new Set(onlyBank.slice(0, 3)).size === 3, 'without generators the bank questions rotate (' + onlyBank.join(',') + ')')
  let cap = []
  for (let k = 0; k < 30; k++) cap = C.noteUsed(cap, 'x' + k)
  ok(cap.length === C.USED_CAP && cap[cap.length - 1] === 'x29', 'the used list is short and keeps the latest')
}

// 13. documents: normalising, merging, splitting, size with 3,000 items
{
  const m = C.normMain({ settings: { newPerDay: 999, sessionSize: 2, exams: { semester: 'nope', ap: '2027-05-07' } }, topics: { '7.3': { at: 5, src: 'auto', p: 1 }, junk: {} }, log: { 20000: [3, 2, 1], x: [1] }, used: { '7.3': ['a', 5, 'b'] } })
  ok(m.settings.newPerDay === 100 && m.settings.sessionSize === 5 && m.settings.exams.semester === '' && m.settings.exams.ap === '2027-05-07', 'settings are kept within bounds')
  ok(m.topics['7.3'].p === 1 && !m.topics.junk && m.log[20000][0] === 3 && !m.log.x && m.used['7.3'].join() === 'a,b' && m.v === 1, 'topics, log and used lists are repaired')
  eq(C.normMain(null).settings, { newPerDay: 15, sessionSize: 20, maxIvl: 180, auto: true, bankQs: true, exams: { semester: '', ap: '' } }, 'defaults')
  const a = { v: 1, unit: 7, s: { x: [T0 + 3, 3, 250, 2, 0, T0, 2, 0], y: [T0, 1, 250, 1, 0, T0 - 1, 2, 0] } }, b = { v: 1, unit: 7, s: { x: [T0 + 1, 1, 250, 1, 0, T0 - 2, 2, 0], y: [T0 + 2, 2, 250, 2, 0, T0, 2, 0], z: [T0, 0, 250, 0, 0, T0, 1, 1] } }
  const mg = C.mergeDocs('recall-u7', a, b)
  ok(mg.s.x[I.LAST] === T0 && mg.s.y[I.LAST] === T0 && mg.s.z, 'merging unit documents keeps the later answer of each item and items only one side has')
  const mm = C.mergeDocs('recall', { updated: 1, topics: { '1.1': { at: 1 } }, log: { 5: [1, 1, 0] } }, { updated: 2, topics: { '2.1': { at: 2 } }, log: { 5: [3, 0, 1] }, removed: {} })
  ok(mm.topics['1.1'] && mm.topics['2.1'] && mm.log[5].join() === '3,1,1', 'merging the main document joins topics and takes the larger daily counts')
  // review answers kept for the course tracker: repaired, capped at the latest ANS_CAP, merged from both sides in time order
  const an = C.normAns({ '7.3': [[300, 1, 12], [100, 0, 9999], ['x'], [200, 'yes', -4]], junk: [[1, 1, 1]], '1.1': 'no' })
  eq(an, { '7.3': [[100, 0, 3600], [200, 1, 0], [300, 1, 12]] }, 'review answers are repaired and sorted by time')
  ok(C.normMain(null).ans && Object.keys(C.normMain(null).ans).length === 0 && C.emptyMain().ans, 'a new main document has no review answers')
  ok(C.normAns({ '1.1': Array.from({ length: 20 }, (_, i) => [i + 1, 1, 5]) })['1.1'].length === C.ANS_CAP, 'only the latest ' + C.ANS_CAP + ' are kept')
  const ma = C.mergeDocs('recall', { updated: 1, ans: { '1.1': [[10, 1, 5], [30, 0, 5]] } }, { updated: 2, ans: { '1.1': [[20, 1, 5], [30, 0, 5]], '2.1': [[5, 1, 1]] } })
  eq(ma.ans, { '1.1': [[10, 1, 5], [20, 1, 5], [30, 0, 5]], '2.1': [[5, 1, 1]] }, 'merging joins the review answers of both sides, each once, in time order')
  // 3,000 items over every topic of the course
  const states = {}
  let n = 0
  TOPICS.forEach(t => { for (let k = 0; k < 34 && n < 3000; k++, n++) states['L:' + t.id + ':term:' + C.keyHash(t.id + 'item' + k)] = [T0 + 120, 180, 287, 14, 3, T0 - 60, 2, 5] })
  for (let k = 0; k < 60; k++) states['R:r3.' + (k % 10 + 1) + '-' + k] = [T0 + 1, 3, 250, 2, 0, T0, 2, 0]
  const docs = C.splitUnits(states)
  const sizes = Object.keys(docs).map(u => Buffer.byteLength(JSON.stringify({ json: JSON.stringify(docs[u]), at: Date.now() })))
  ok(Object.keys(docs).length === 9 && Math.max(...sizes) < 40000, '3,060 items split into 9 unit documents, the largest ' + Math.max(...sizes) + ' bytes (limit about 240,000)')
  const big = C.normMain({ topics: Object.fromEntries(TOPICS.map(t => [t.id, { at: T0, src: 'finished' }])), log: Object.fromEntries(Array.from({ length: 400 }, (_, k) => [T0 - k, [40, 35, 15]])), used: Object.fromEntries(TOPICS.map(t => [t.id, Array.from({ length: 10 }, (_, k) => 'u' + t.id + 'x-mc-' + k)])) })
  const bigSize = Buffer.byteLength(JSON.stringify({ json: JSON.stringify(big) }))
  ok(bigSize < 40000, 'the main document with every topic, 400 days of log and full question lists stays small (' + bigSize + ' bytes)')
}

// 14b. edge cases from the review: interval 0, ease bounds, very overdue, the clock going backwards, exams, DST, labels
{
  const T = T0, o = { id: 'L:7.3:eq:abc', unit: 7, maxIvl: 180, exams: [] }
  eq(C.preview([T, 0, 250, 3, 0, T - 5, 2, 0], T, o), [0, 1, 1, 2], 'an item in review with interval 0 (damaged) still gets 1 day for Hard and Good, Easy longer')
  eq(C.schedule([T, 10, 130, 3, 0, T - 10, 2, 0], 2, T, o)[I.EASE], 130, 'Hard at the lowest ease keeps it at 1.3')
  eq(C.schedule([T, 10, 130, 3, 0, T - 10, 2, 0], 1, T, o)[I.EASE], 130, 'Again at the lowest ease keeps it at 1.3')
  eq(C.schedule([T, 10, 300, 3, 0, T - 10, 2, 0], 4, T, o)[I.EASE], 300, 'Easy at the highest ease keeps it at 3.0')
  eq(C.preview([T - 300, 10, 250, 3, 0, T - 310, 2, 0], T, o), [0, 12, 25, 32], 'a very overdue item grows from its interval (I × 1.2, I × E, I × E × 1.3), not from the 310 days')
  const back = [T + 3, 10, 250, 3, 0, T + 2, 2, 0] // last review "in the future": the clock went backwards
  const pb = C.preview(back, T, o)
  ok(pb[1] >= 10 && pb[2] >= 10 && pb[3] > pb[2] && C.retention(back, T) === 1, 'when the clock goes backwards nothing shrinks or breaks (' + pb + ')')
  const st = [T, 40, 250, 3, 0, T - 40, 2, 0], all = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  for (const [d, want] of [[0, 99], [-5, 99], [2, 99], [3, 99], [4, 3], [30, 29], [400, 99]]) {
    eq(C.preview(st, T, Object.assign({}, o, { exams: [{ day: T + d, units: all }] }))[2], want, 'Good with an exam ' + (d < 0 ? 'past' : d === 0 ? 'today' : 'in ' + d + ' days'))
  }
  eq(C.preview(st, T, Object.assign({}, o, { exams: [{ day: T + 10, units: [1, 2, 3, 4, 5, 6] }] }))[2], 99, 'an exam of other units does not cap the item')
  // the day changes at 4:00 and only then, every day of a year (daylight-saving changes included, in this machine's time zone)
  let prev = null, bad = 0
  for (let t = new Date(2026, 0, 1).getTime(); t < new Date(2027, 0, 1).getTime(); t += 30 * 60000) {
    const d = C.dayOf(t)
    if (prev !== null && d !== prev && (d !== prev + 1 || new Date(t).getHours() !== 4)) bad++
    if (prev !== d && (C.dayOf(C.dayStart(d)) !== d || C.dayOf(C.dayStart(d) - 60000) !== d - 1)) bad++
    prev = d
  }
  eq(bad, 0, 'over a whole year the day number steps by one at 4:00 local time and dayStart is the moment it does')
  eq([C.fmtIvl(364), C.fmtIvl(330), C.fmtIvl(365)], ['about 1 year', 'about 11 months', 'about 1 year'], 'just under a year reads "about 1 year", not "about 12 months"')
  // documents from a newer version of the page are never normalised (that would drop what it added)
  const future = { v: 2, unit: 7, s: { x: 'new format' }, extra: 1 }
  ok(C.isNewer(future) && !C.isNewer({ v: 1 }) && !C.isNewer({}) && !C.isNewer(null), 'isNewer: only a v above the current version')
  ok(C.mergeDocs('recall-u7', future, { v: 1, unit: 7, s: {} }) === future && C.mergeDocs('recall', { v: 1 }, future) === future, 'merging with a newer document keeps the newer one untouched')
}

// 14. parseRoute
{
  eq([Rc.parseRoute('review'), Rc.parseRoute('review-go'), Rc.parseRoute('review-go-7.3'), Rc.parseRoute('review-go-u4'), Rc.parseRoute('review-u2'), Rc.parseRoute('review-7.3'), Rc.parseRoute('recap-1.1'), Rc.parseRoute('review-9.99'), Rc.parseRoute('recap-zz'), Rc.parseRoute('learn-7.3')],
    [{ name: 'review', arg: {} }, { name: 'review', arg: { go: true } }, { name: 'review', arg: { go: true, topic: '7.3', early: true } }, { name: 'review', arg: { go: true, unit: 4 } }, { name: 'review', arg: { unit: 2 } },
      { name: 'review', arg: { topic: '7.3' } }, { name: 'recap', arg: { topic: '1.1' } }, { name: 'review', arg: { unknown: '9.99' } }, { name: 'review', arg: { unknown: 'zz' } }, null], 'parseRoute reads every review address')
  ok(typeof ctx.App.views.review === 'undefined', 'without the DOM helpers no view is registered (Node)')
}

// ---------- the runtime, with the fakes ----------
async function runtime () {
  // 15. loading, adding topics, first session, daily limit across sessions
  {
    const { Rc, store, setNow, getNow, emitted } = makeSandbox()
    const s0 = Rc.summary()
    ok(s0.loaded === false && store.loads.length === 0, 'nothing is read until the review is asked for (lazy)')
    const r = await Rc.ready()
    ok(r.ok && store.loads.length === 10 && store.saves.length === 0, 'ready() reads the main document and the nine unit documents, and saves nothing')
    ok(Rc.addTopic('7.3', 'manual') && !Rc.addTopic('9.99') && Rc.addTopic('7.3'), 'addTopic accepts bank topics only (adding twice is harmless)')
    await Rc.loadTopic('7.3')
    const items = Rc.itemsOf('7.3')
    ok(items.length === 15 && items.some(i => i.id === 'Q:7.3') && items.some(i => i.id === 'R:r7.3-2'), 'the topic has its lesson items, its cards and a practice question (' + items.length + ')')
    Rc.setSetting('newPerDay', 6)
    let sm = Rc.summary()
    ok(sm.due === 0 && sm.newToday === 6 && sm.addedTopics === 1, 'summary: nothing due, 6 new items available today')
    ok(sm.notStarted === 15, 'summary counts the items not started yet, for the pace line (' + sm.notStarted + ')')
    const ti = Rc.topicInfo('7.3')
    eq([ti.added, ti.paused, ti.items, ti.introduced, ti.due, ti.strength, ti.label, ti.nextDue], [true, false, 15, 0, 0, null, null, null], 'topicInfo of a just-added topic')
    let ses = Rc._newSession({})
    ok(ses.items.length === 6 && ses.items[0] === 'L:7.3:summary', 'the first session brings 6 new items, the summary first (' + ses.items.slice(0, 3).join(', ') + ')')
    ses.items.slice(0, 4).forEach(id => Rc._grade(id, 3))
    sm = Rc.summary()
    ok(sm.newToday === 2, 'after 4 new items, 2 more are allowed today (' + sm.newToday + ')')
    ses = Rc._newSession({})
    ok(ses.items.length === 2, 'a second session that day gets only the 2 left (' + ses.items.length + ')')
    ses.items.forEach(id => Rc._grade(id, 1))
    ses = Rc._newSession({})
    ok(ses.items.length === 2 && ses.items.every(id => Rc._state().states[id][6] === 1), 'items answered Again are due again today; no new items beyond the limit')
    ok(store.docs['recall-u7'] && Object.keys(store.docs['recall-u7'].s).length === 6 && store.docs.recall.log[Rc.core.dayOf(getNow())].join() === '6,4,6', 'grades are saved: unit 7 holds 6 states, today\'s log counts 6 answers, 4 remembered, 6 new')
    ok(emitted.some(e => e[0] === 'recall'), 'changes are announced (App.emit("recall"))')
    // the next day
    setNow(getNow() + 86400000)
    sm = Rc.summary()
    ok(sm.due === 6 && sm.newToday === 6 && sm.streak === 1, 'the next day: 6 due, 6 new allowed again, a 1-day streak (' + JSON.stringify(sm) + ')')
    const info = Rc.topicInfo('7.3')
    ok(info.introduced === 6 && info.due === 6 && info.label !== null && info.nextDue !== null, 'topicInfo counts introduced and due items with a strength label (' + info.label + ')')
    eq(Rc.unitInfo(7).added, 1, 'unitInfo counts added topics')
    // pause, remove
    Rc.pauseTopic('7.3', true)
    ok(Rc.summary().due === 0 && Rc.topicInfo('7.3').paused, 'a paused topic has nothing due')
    Rc.pauseTopic('7.3', false)
    ok(Rc.summary().due === 6, 'resumed')
  }

  // 16. storage round trip, unknown ids kept, practice-question rotation, noteAnswer, autoAdd
  {
    const unknown = 'L:7.3:term:zzzzzz'
    const docs = { 'recall': { v: 1, topics: { '7.3': { at: T0 - 3, src: 'auto' } }, log: {}, used: {} }, 'recall-u7': { v: 1, unit: 7, s: { [unknown]: [T0 - 1, 3, 250, 2, 0, T0 - 4, 2, 0] } }, 'recall-u2': { v: 1, unit: 2, s: { 'L:2.1:term:abc123': [T0 + 5, 5, 250, 2, 0, T0, 2, 0] } } }
    const { Rc, store } = makeSandbox({ docs })
    await Rc.ready()
    ok(Rc.summary().due === 0, 'a saved id that matches no item is ignored in the counts')
    const id = Rc.itemsOf('7.3')[0].id
    Rc._grade(id, 3)
    ok(store.docs['recall-u7'].s[unknown] && store.docs['recall-u7'].s[id], 'saving a unit keeps the unknown id next to the new state')
    ok(!store.saves.includes('recall-u2'), 'a unit that did not change is not rewritten')
    // a fresh visit reads the same states back
    const second = makeSandbox({ docs: store.docs })
    await second.Rc.ready()
    eq(second.Rc._state().states[id], Rc._state().states[id], 'round trip: a new visit reads the saved state back')
    ok(second.Rc._state().states['L:2.1:term:abc123'], 'states of a unit without added topics are kept as well')
    // practice question rotation through the main document
    const R2 = second.Rc._state()
    R2.main.used['7.3'] = second.Rc.core.noteUsed([], 'g.eq-k')
    const pool = { gens: ['eq-k', 'eq-q'], bank: [{ id: 'q1', last: -1 }, { id: 'q2', last: 20000 }, { id: 'q4', last: -1 }] }
    const pk = second.Rc.core.pickQuestion({ gens: pool.gens, bank: pool.bank, used: R2.main.used['7.3'], includeBank: true, seed: 5 })
    ok(pk.kind === 'bank' && pk.id !== 'q2' && pk.id !== 'q3', 'after a generator the next draw is a bank question not in a shared set and not answered recently (' + pk.id + ')')
    // noteAnswer pulls the practice question forward
    second.Rc._grade('Q:7.3', 3)
    const st = second.Rc._state().states['Q:7.3']
    st[0] = T0 + 10; st[1] = 10
    ok(await second.Rc.noteAnswer('7.3', false) && st[0] === T0 + 1, 'a missed question elsewhere brings the topic\'s practice question back by tomorrow')
    ok(!(await second.Rc.noteAnswer('7.3', true)) && !(await second.Rc.noteAnswer('5.5', false)), 'a right answer, or a topic not added, changes nothing')
    // autoAdd
    const added = await second.Rc.autoAdd(['1.1', '7.3', '9.99'])
    eq(added, ['1.1'], 'autoAdd adds new bank topics only')
    second.Rc.removeTopic('1.1')
    eq(await second.Rc.autoAdd(['1.1']), [], 'a topic removed by hand is not added back automatically')
    ok(second.Rc.addTopic('1.1') && second.Rc._state().main.topics['1.1'], 'adding it by hand works')
    second.Rc.setSetting('auto', false)
    eq(await second.Rc.autoAdd(['2.2']), [], 'with automatic adding off, autoAdd adds nothing')
    // removing deletes that topic's progress
    second.Rc.removeTopic('7.3')
    ok(!Object.keys(second.Rc._state().states).some(k => k.indexOf(':7.3:') > 0 || k === 'Q:7.3'), 'removing a topic deletes its item states')
  }

  // 17. a failed read never overwrites saved data
  {
    const docs = { 'recall': { v: 1, topics: { '7.3': { at: T0, src: 'auto' } } }, 'recall-u7': { v: 1, unit: 7, s: { 'L:7.3:summary': [T0, 1, 250, 1, 0, T0 - 1, 2, 0] } } }
    const sb = makeSandbox({ docs: clone(docs), fail: { 'recall-u4': true } })
    const r = await sb.Rc.ready()
    ok(!r.ok && sb.Rc.summary().failed && !sb.Rc.addTopic('1.1'), 'when one document cannot be read, the review reports it and refuses changes')
    sb.Rc._grade('L:7.3:summary', 3)
    sb.Rc.resetAll()
    ok(sb.store.saves.length === 0 && JSON.stringify(sb.store.docs) === JSON.stringify(docs), 'nothing at all is saved, so the stored progress is untouched')
    delete sb.store.fail['recall-u4']
    const r2 = await sb.Rc.ready()
    ok(r2.ok && sb.Rc.summary().due === 1, 'trying again once the read works loads the real progress')
  }

  // 18. no lessons and no recall files at all
  {
    const sb = makeSandbox({ files: { 'data/lessons.json': undefined, 'data/recall.json': undefined, 'data/lessons-u7.json': undefined, 'data/recall-u7.json': undefined }, gens: {} })
    const r = await sb.Rc.ready()
    sb.Rc.addTopic('7.3'); sb.Rc.addTopic('2.2')
    await sb.Rc.loadTopic('7.3')
    eq([r.ok, sb.Rc.itemsOf('7.3').map(i => i.id), sb.Rc.itemsOf('2.2').length], [true, ['Q:7.3'], 0], 'without lessons or cards a topic still has its bank practice question; a topic with nothing has no items')
    sb.Rc.setSetting('bankQs', false)
    eq(sb.Rc.itemsOf('7.3').length, 0, 'with bank questions off and no generator, no practice-question item')
  }

  // 19b. a document saved by a newer version of the page: nothing is read or saved, a reload is asked for
  {
    const docs = { 'recall': { v: 2, topics: { '7.3': { at: T0 } }, future: true }, 'recall-u7': { v: 1, unit: 7, s: { 'L:7.3:summary': [T0, 1, 250, 1, 0, T0 - 1, 2, 0] } } }
    const sb = makeSandbox({ docs: clone(docs) })
    const r = await sb.Rc.ready()
    ok(!r.ok && sb.Rc.summary().failed === 'newer' && !sb.Rc.addTopic('1.1'), 'a newer document stops the review (failed: "newer") and refuses changes')
    sb.Rc.setSetting('newPerDay', 3); sb.Rc.resetAll()
    ok(sb.store.saves.length === 0 && JSON.stringify(sb.store.docs) === JSON.stringify(docs), 'and nothing is saved over it')
  }

  // 19c. "Keep going" in an early review of a topic larger than the session brings the items not reviewed yet
  {
    const sb = makeSandbox()
    await sb.Rc.ready()
    sb.Rc.addTopic('7.3'); await sb.Rc.loadTopic('7.3')
    sb.Rc.setSetting('sessionSize', 5)
    const total = sb.Rc.itemsOf('7.3').length, seen = new Set()
    let ses = sb.Rc._newSession({ topic: '7.3', early: true }), rounds = 0
    while (ses.items.length && rounds < 10) {
      ses.items.forEach(id => { sb.Rc._grade(id, 3); seen.add(id); ses.reviewed.push(id) })
      ses = sb.Rc._newSession({ topic: '7.3', early: true }, ses); rounds++
    }
    ok(seen.size === total && rounds === Math.ceil(total / 5), 'Keep going walks through every item of the topic, 5 at a time (' + seen.size + ' of ' + total + ' in ' + rounds + ' rounds)')
  }

  // 19. reset
  {
    const sb = makeSandbox()
    await sb.Rc.ready()
    sb.Rc.addTopic('7.3'); await sb.Rc.loadTopic('7.3')
    sb.Rc._grade('L:7.3:summary', 3)
    sb.Rc.setSetting('newPerDay', 9)
    sb.Rc.resetAll()
    ok(!sb.store.docs['recall-u7'] && Object.keys(sb.store.docs.recall.topics).length === 0 && sb.store.docs.recall.settings.newPerDay === 9, 'reset deletes the unit documents and the topics but keeps the settings')
  }
}

// ---------- counting from the item index (data/recall.json "items") with the real data ----------
// The same saved states are loaded twice: with the index (nothing but the documents and recall.json may be read) and without it
// (every unit file read, as before the index). Every count must be the same.
const DATA = path.join(ROOT, 'site/data')
const readData = f => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'))
function realFiles (indexDay) {
  const files = { 'data/lessons.json': readData('lessons.json') }
  for (let u = 1; u <= 9; u++) for (const k of ['lessons', 'recall']) { const f = k + '-u' + u + '.json'; if (fs.existsSync(path.join(DATA, f))) files['data/' + f] = readData(f) }
  const ri = readData('recall.json')
  if (indexDay !== undefined) ri.day = indexDay
  files['data/recall.json'] = ri
  return files
}
function withoutIndex (files) { const f = Object.assign({}, files), ri = f['data/recall.json']; f['data/recall.json'] = { units: ri.units, topics: ri.topics }; return f }
function realB () {
  const tp = readData('topics.json'), mcq = readData('mcq.json')
  const b = { units: tp.units, topics: tp.topics, topic: Object.fromEntries(tp.topics.map(t => [t.id, t])), byTopic: {}, notes: {} }
  tp.topics.forEach(t => { b.byTopic[t.id] = [] })
  mcq.forEach(q => { if (b.byTopic[q.topic]) b.byTopic[q.topic].push({ id: q.id, topic: q.topic, set: q.set }) })
  return b
}
const RB = realB(), RFILES = realFiles(T0 - 30), ALL = RB.topics.map(t => t.id)
const REAL_GENS = Object.fromEntries(ALL.filter((t, i) => i % 2 === 0).map(t => [t, [{ id: 'g-' + t }]]))
const UNIT_FILES = /data\/(lessons|recall)-u\d+\.json$/
/** The real items of a topic, as the app derives them from the files (with its practice question). */
function realItems (t) {
  const u = C.unitOfTopic(t), lessons = RFILES['data/lessons-u' + u + '.json'] || [], cards = RFILES['data/recall-u' + u + '.json'] || []
  return C.deriveTopic(t, lessons.find(l => l.topic === t) || null, Array.isArray(cards) ? cards : cards.cards, true)
}
/** Saved documents: the topics added, and states for some items of each (due today, overdue, later, relearning, tricky). */
function savedDocs ({ topics, paused = [], settings = {}, newToday = 0, every = 3, orphans = [], none = false }) {
  const main = { v: 1, settings, topics: {}, removed: {}, log: {}, used: {}, ans: {}, gseq: 1, updated: 1 }
  const docs = { recall: main }
  topics.forEach((t, i) => { main.topics[t] = { at: T0 - 100 + (i % 7), src: 'manual' }; if (paused.includes(t)) main.topics[t].p = 1 })
  if (newToday) main.log[T0] = [newToday, newToday, newToday]
  main.log[T0 - 1] = [12, 10, 3]
  const put = (id, st) => { const u = C.unitOfId(id), d = docs['recall-u' + u] || (docs['recall-u' + u] = { v: 1, unit: u, s: {}, updated: 1 }); d.s[id] = st }
  topics.forEach((t, ti) => realItems(t).forEach((it, j) => {
    if (none || (j + ti) % every) return
    const k = (j + ti) % 5
    put(it.id, k === 0 ? [T0, 5, 250, 3, 0, T0 - 5, 2, 0] : k === 1 ? [T0 - 7, 10, 230, 4, 1, T0 - 17, 2, 1] : k === 2 ? [T0 + 3 + j % 20, 12, 260, 5, 0, T0 - 9, 2, 0] : k === 3 ? [T0, 0, 230, 2, 1, T0, 1, 2] : [T0 + 20 + j % 50, 30, 200, 6, 3, T0 - 10, 2, 5])
  }))
  orphans.forEach(([id, last]) => put(id, [T0 - 2, 5, 250, 3, 0, last, 2, 0]))
  return docs
}
/** Everything the counts show: summary, every unit and topic, the 14-day forecast and the first session. */
function counts (Rc) {
  const R = Rc._state(), act = Object.keys(R.main.topics).filter(t => !R.main.topics[t].p)
  const items = [].concat(...act.map(t => Rc.itemsOf(t)))
  // every topic of a unit with an added topic (without the index, the other units' files are never read, so their totals are unknown)
  const units = new Set(Object.keys(R.main.topics).map(t => C.unitOfTopic(t)))
  return { summary: Rc.summary(), units: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(u => Rc.unitInfo(u)), topics: ALL.filter(t => units.has(C.unitOfTopic(t))).map(t => [t, Rc.topicInfo(t)]),
    forecast: C.forecast(items, R.states, Rc.core.dayOf(Date.now()) * 0 + T0, 14), session: Rc._newSession({}).items, unitSession: Rc._newSession({ unit: 3 }).items }
}
async function twoWays (label, docs, opts = {}) {
  const ix = makeSandbox({ files: opts.files || RFILES, B: RB, gens: REAL_GENS, docs: clone(docs), lessonUnit: true })
  const full = makeSandbox({ files: withoutIndex(RFILES), B: RB, gens: REAL_GENS, docs: clone(docs) })
  const r1 = await ix.Rc.ready(), r2 = await full.Rc.ready()
  ok(r1.ok && r2.ok, label + ': both load')
  const unitReads = ix.fetched.filter(u => UNIT_FILES.test(u) || /lessons\.json$/.test(u))
  if (!opts.expectReads) eq(unitReads, [], label + ': with the index, no lesson or card file is read to count')
  else eq(unitReads.sort(), opts.expectReads.sort(), label + ': only the files of the units the index cannot account for are read')
  const a = counts(ix.Rc), b = counts(full.Rc)
  eq(a.summary, b.summary, label + ': summary() is the same from the index as from the files')
  eq(a.units, b.units, label + ': unitInfo() of every unit is the same')
  ok(J(a.topics) === J(b.topics), label + ': topicInfo() of every topic is the same' + (J(a.topics) === J(b.topics) ? '' : ' (first difference: ' + J(a.topics.find((x, i) => J(x) !== J(b.topics[i]))) + ' vs ' + J(b.topics.find((x, i) => J(x) !== J(a.topics[i]))) + ')'))
  eq(a.forecast, b.forecast, label + ': the 14-day forecast is the same')
  eq([a.session, a.unitSession], [b.session, b.unitSession], label + ': the session built from the index holds the same items in the same order')
  return { ix, full, a, b }
}
const J = JSON.stringify

async function indexRuntime () {
  const nine = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  // 20a. the compact form round-trips: the same ids, kinds, sources and order as deriveTopic
  {
    const enc = C.indexTopic('7.3', lesson73(), CARDS7.cards)
    ok(enc[0] === 'summary' && enc.includes('why:r7.3-2') && enc.every(e => !/^[LRQ]:/.test(e)), 'the index form: "summary", "<kind>:<hash>", "<card type>:<card id>" (' + enc.slice(0, 3).join(' ') + ')')
    const pick = i => [i.id, i.kind, i.src, i.topic, i.unit, i.auto, i.pri]
    eq(C.itemsFromIndex('7.3', enc, true).map(pick), C.deriveTopic('7.3', lesson73(), CARDS7.cards, true).map(pick), 'items from the index equal the derived items, practice question last')
    eq(C.itemsFromIndex('7.3', ['summary', 'hologram:abc', 7, null, 'why:', 'eq:x1'], false).map(i => i.id), ['L:7.3:summary', 'L:7.3:eq:x1'], 'entries of an unknown kind or damaged ones are skipped')
  }
  // 20. every topic of all nine units added, reviews due today and overdue, the default 15 new items a day
  {
    const docs = savedDocs({ topics: ALL, settings: { newPerDay: 15 } })
    const { ix, full, a } = await twoWays('all nine units', docs)
    console.log('  all nine units, from the index: ' + J(a.summary))
    ok(a.summary.due > 100 && a.summary.newToday === 15 && a.summary.notStarted > 1000 && a.summary.addedTopics === ALL.length, 'all nine units: hundreds due, 15 new allowed, the rest not started (' + J(a.summary) + ')')
    ok(a.units.every(u => u.added === u.topics && u.due > 0 && u.label), 'every unit has its topics added, items due and a strength')
    // starting the session reads only the units of the items in it, each file once, through the app's shared lesson cache
    const before = ix.fetched.length
    const ses = await ix.Rc.prepareSession({})
    const units = [...new Set(ses.items.map(id => C.unitOfId(id)))].sort()
    const reads = ix.fetched.slice(before).filter(u => UNIT_FILES.test(u)).sort()
    eq(reads, units.map(u => 'data/lessons-u' + u + '.json').concat(units.map(u => 'data/recall-u' + u + '.json')).sort(), 'a session reads the lesson and card files of the units in it, once each (units ' + units.join(', ') + ')')
    ok(units.length < 9 || ses.items.length >= 9, 'and not every unit when the session does not need it')
    eq(ix.shared.sort(), units, 'lesson files come through App.lessonUnit, the cache every tab shares')
    eq(ses.items, full.Rc._newSession({}).items, 'the session is the one the files give')
    ok(ses.items.every(id => { const it = ix.Rc.itemsOf(C.unitOfId(id) && /^[LQ]:(\d+\.\d+)/.exec(id) ? /^[LQ]:(\d+\.\d+)/.exec(id)[1] : (/^R:r?(\d+\.\d+)-/.exec(id) || [])[1]).find(x => x.id === id); return it && !it.stub }), 'every item of the session has its content')
    // grading an item counted from the index schedules it exactly like the real item, and the unit document keeps everything
    const ids = ses.items.slice(0, 4)
    ids.forEach((id, k) => { ix.Rc._grade(id, [3, 4, 2, 1][k]); full.Rc._grade(id, [3, 4, 2, 1][k]) })
    eq(ids.map(id => ix.Rc._state().states[id]), ids.map(id => full.Rc._state().states[id]), 'grades give the same schedules')
    eq(counts(ix.Rc).summary, counts(full.Rc).summary, 'and the same counts afterwards')
    // a recap reads only its unit's lesson file; a topic page reads that unit's files; neither twice
    const sb = makeSandbox({ files: RFILES, B: RB, gens: REAL_GENS, docs: clone(docs), lessonUnit: true })
    await sb.Rc.ready()
    await sb.Rc.loadTopic('8.3'); await sb.Rc.loadTopic('8.3'); await sb.Rc.loadTopic('8.5')
    eq(sb.fetched.filter(u => UNIT_FILES.test(u)).sort(), ['data/lessons-u8.json', 'data/recall-u8.json'], 'opening topics of one unit reads that unit\'s two files once')
    ok(sb.Rc.itemsOf('8.3').every(i => !i.stub) && sb.Rc.itemsOf('7.3').every(i => i.stub || i.kind === 'question'), 'its items have their content; other units stay counted from the index')
  }
  // 21. two topics per unit, some paused, a high daily limit partly used; and a limit of 0
  {
    const topics = nine.map(u => [u + '.1', u + '.2']).flat()
    await twoWays('two topics per unit, paused topics, 60 new left', savedDocs({ topics, paused: ['2.1', '7.2'], settings: { newPerDay: 100 }, newToday: 40, every: 4 }))
    const r = await twoWays('new items per day 0', savedDocs({ topics, settings: { newPerDay: 0 }, every: 2 }))
    ok(r.a.summary.newToday === 0 && r.a.summary.due > 0, 'a limit of 0 allows no new items (' + r.a.summary.newToday + ')')
    const fresh = await twoWays('topics added, nothing started yet', savedDocs({ topics: ['3.4', '8.3', '9.1'], none: true }))
    ok(fresh.a.summary.due === 0 && fresh.a.summary.newToday === 15 && fresh.a.topics.find(x => x[0] === "8.3")[1].items === realItems("8.3").length, 'nothing started: 15 new items, and a topic\'s total is its real item count (' + fresh.a.topics.find(x => x[0] === '8.3')[1].items + ')')
  }
  // 22. exam dates cap the schedule the same way for items counted from the index
  {
    const settings = { newPerDay: 20, maxIvl: 365, exams: { semester: C.isoOfDay(T0 + 20), ap: C.isoOfDay(T0 + 60) } }
    const { ix, full } = await twoWays('exam dates set', savedDocs({ topics: ['1.3', '5.2', '8.4', '9.6'], settings, every: 2 }))
    const ids = ix.Rc._newSession({}).items.slice(0, 8)
    ids.forEach(id => { ix.Rc._grade(id, 4); full.Rc._grade(id, 4) })
    const st = ids.map(id => ix.Rc._state().states[id])
    eq(st, ids.map(id => full.Rc._state().states[id]), 'Easy answers under exam dates: the same schedules from the index as from the files')
    ok(ids.every((id, k) => st[k][0] <= T0 + (C.unitOfId(id) <= 6 ? 19 : 59)), 'each capped before its exam (' + st.map(x => x[0] - T0).join(', ') + ')')
  }
  // 23. a stale or missing index: never a saved entry lost, the counts corrected from the files
  {
    const topics = ['2.3', '4.2', '6.1', '7.3']
    // a saved item the index does not know, answered since the index was built (T0 - 30): unit 4 is read and counted from its files
    const late = savedDocs({ topics, every: 3, orphans: [['L:4.2:term:newone', T0 - 2], ['L:6.1:term:retired', T0 - 90]] })
    const r = await twoWays('an unknown item answered after the index was built', late, { expectReads: ['data/lessons-u4.json', 'data/recall-u4.json'] })
    ok(r.ix.Rc._state().states['L:4.2:term:newone'] && r.ix.Rc._state().states['L:6.1:term:retired'], 'unknown saved items are kept')
    r.ix.Rc._grade(r.ix.Rc.itemsOf('4.2')[0].id, 3); r.ix.Rc._grade(r.ix.Rc.itemsOf('6.1')[0].id, 3)
    ok(r.ix.store.docs['recall-u4'].s['L:4.2:term:newone'] && r.ix.store.docs['recall-u6'].s['L:6.1:term:retired'], 'and saved again with the units they belong to')
    // a topic the index does not list (a topic added to the course after the build): its unit is read
    const files = realFiles(T0 - 30)
    delete files['data/recall.json'].items['6.1']
    await twoWays('a topic missing from the index', savedDocs({ topics, every: 3 }), { files, expectReads: ['data/lessons-u6.json', 'data/recall-u6.json'] })
    // a lesson changed since the index was built (an item it lists is gone, a new one is not listed): counted from the index until the
    // unit is read, then from the real items; nothing saved changes
    const changed = realFiles(T0 - 30), list = changed['data/recall.json'].items['7.3']
    const gone = list[3]
    list.splice(3, 1, 'term:zzzzzz')
    const docs = savedDocs({ topics: ['7.3'], every: 2 })
    const sb = makeSandbox({ files: changed, B: RB, gens: REAL_GENS, docs: clone(docs) })
    await sb.Rc.ready()
    const before = J(sb.Rc._state().states)
    ok(sb.Rc.itemsOf('7.3').some(i => i.id === 'L:7.3:term:zzzzzz') && sb.fetched.every(u => !UNIT_FILES.test(u)), 'until the unit is read the index is used as it is')
    await sb.Rc.loadTopic('7.3')
    const fullSb = makeSandbox({ files: withoutIndex(RFILES), B: RB, gens: REAL_GENS, docs: clone(docs) })
    await fullSb.Rc.ready()
    eq([sb.Rc.summary(), sb.Rc.topicInfo('7.3')], [fullSb.Rc.summary(), fullSb.Rc.topicInfo('7.3')], 'once the unit is read the counts are the real ones')
    ok(!sb.Rc.itemsOf('7.3').some(i => i.id === 'L:7.3:term:zzzzzz') && sb.Rc.itemsOf('7.3').some(i => i.id === 'L:' + '7.3:' + gone || i.id === 'R:' + gone.slice(gone.indexOf(':') + 1)), 'with the real items')
    eq(J(sb.Rc._state().states), before, 'and no saved state was changed or dropped')
    // no index at all (an older recall.json, or it could not be read): every unit with an added topic is read, as before
    const noIdx = makeSandbox({ files: Object.assign(withoutIndex(RFILES), { 'data/recall.json': undefined }), B: RB, gens: REAL_GENS, docs: clone(savedDocs({ topics, every: 3 })) })
    await noIdx.Rc.ready()
    eq(noIdx.fetched.filter(u => /lessons-u|recall-u/.test(u)).sort(), ['data/lessons-u2.json', 'data/lessons-u4.json', 'data/lessons-u6.json', 'data/lessons-u7.json'], 'without recall.json the lessons of every added unit are read (no card files: none are known)')
    ok(noIdx.Rc.topicInfo('4.2').items === realItems('4.2').filter(i => i.src !== 'R').length, 'and the counts come from them')
  }
  // 24. a failed read of a unit file in a session: its items come from what is loaded, as before the index (nothing loops)
  {
    const files = Object.assign({}, RFILES, { 'data/lessons-u5.json': undefined })
    const sb = makeSandbox({ files, B: RB, gens: REAL_GENS, docs: clone(savedDocs({ topics: ['5.1', '5.2'], every: 2 })) })
    await sb.Rc.ready()
    const ses = await sb.Rc.prepareSession({})
    ok(ses.items.length > 0 && ses.items.every(id => !/^L:/.test(id)), 'the session holds the cards and questions it can show (' + ses.items.length + ')')
    ok(sb.fetched.filter(u => u === 'data/lessons-u5.json').length <= 2, 'and the missing file is not read in a loop')
    ok(Object.keys(sb.Rc._state().states).some(id => /^L:5\./.test(id)), 'the saved states of its lesson items are kept')
  }
  // 25. a read that fails only for a while (a dropped connection): the next ready() reads it again, and the counts are right again
  {
    const docs = savedDocs({ topics: ['1.2', '5.1', '5.2', '9.3'], every: 2 })
    const ref = makeSandbox({ files: withoutIndex(RFILES), B: RB, gens: REAL_GENS, docs: clone(docs) })
    await ref.Rc.ready()
    const want = counts(ref.Rc)
    // a unit file fails during a session, then works: the unit is read again by the next ready() (as before the index)
    const sb = makeSandbox({ files: RFILES, B: RB, gens: REAL_GENS, docs: clone(docs), lessonUnit: true })
    const real = sb.ctx.fetch
    let down = /lessons-u5\.json$/
    sb.ctx.fetch = url => down && down.test(url) ? Promise.resolve({ ok: false, status: 503, json: () => Promise.reject(new Error('503')) }) : real(url)
    await sb.Rc.ready()
    await sb.Rc.prepareSession({ unit: 5 })
    ok(sb.Rc._state().data.lfail[5], 'a unit file that cannot be read is marked as failed')
    down = null
    await sb.Rc.ready()
    ok(!sb.Rc._state().data.lfail[5] && sb.fetched.filter(u => /lessons-u5\.json$/.test(u)).length === 1, 'the next ready() reads it again once it can be read')
    eq(counts(sb.Rc).summary, want.summary, 'and the counts are the real ones again')
    eq(counts(sb.Rc).units, want.units, 'for every unit')
    // data/recall.json cannot be read at first: the card files are not taken to be empty for the rest of the visit
    const sb2 = makeSandbox({ files: RFILES, B: RB, gens: REAL_GENS, docs: clone(docs), lessonUnit: true })
    const real2 = sb2.ctx.fetch
    let down2 = /recall\.json$/
    sb2.ctx.fetch = url => down2 && down2.test(url) ? Promise.resolve({ ok: false, status: 503, json: () => Promise.reject(new Error('503')) }) : real2(url)
    await sb2.Rc.ready()
    ok(!sb2.fetched.some(u => /recall-u\d/.test(u)), 'without recall.json no card file is read')
    down2 = null
    await sb2.Rc.ready()
    eq(counts(sb2.Rc).summary, want.summary, 'once recall.json can be read, the next ready() gives the real counts (the cards were not taken to be empty)')
    eq(counts(sb2.Rc).units, want.units, 'for every unit')
    ok(J(sb2.store.docs) === J(docs) && J(sb.store.docs) === J(docs), 'nothing saved changed')
  }
}

await runtime()
await indexRuntime()
console.log(fails ? fails + ' of ' + checks + ' checks FAILED' : 'recall: all ' + checks + ' checks passed')
process.exit(fails ? 1 : 0)
