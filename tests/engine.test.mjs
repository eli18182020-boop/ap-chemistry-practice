// Logic tests for the exam engine: node tests/engine.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ctx = { console, Date, Math }
ctx.globalThis = ctx
vm.createContext(ctx)
const siteFiles = ['ref.js', 'gen.js', ...fs.readdirSync(path.join(ROOT, 'site')).filter(f => /^gen-u\d[a-z]?\.js$/.test(f)).sort(), 'engine.js']
for (const f of siteFiles) vm.runInContext(fs.readFileSync(path.join(ROOT, 'site', f), 'utf8'), ctx, { filename: f })
const { Engine, Gen } = ctx
const data = Object.fromEntries(['topics', 'mcq', 'sets', 'frq', 'notes'].map(k => [k, JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data', k + '.json'), 'utf8'))]))
const B = Engine.init(data)
let fails = 0
const ok = (cond, msg) => { if (!cond) { fails++; console.log('  FAIL: ' + msg) } }
const complete = data.frq.length >= 18
console.log(`bank: ${data.mcq.length} mcq, ${data.frq.length} frq, ${Gen.list().length} generators${complete ? '' : '  (free-response bank incomplete: FRQ counts not enforced)'}`)

function checkExam(ex, cfg, label) {
  const ids = ex.items.map(i => i.id)
  ok(new Set(ids).size === ids.length, `${label}: duplicate questions`)
  if (cfg.nMcq) ok(ex.items.length === cfg.nMcq, `${label}: ${ex.items.length} questions, wanted ${cfg.nMcq}`)
  // sets complete and adjacent
  const pos = {}
  ex.items.forEach((it, i) => { if (it.set) (pos[it.set] = pos[it.set] || []).push(i) })
  for (const [s, p] of Object.entries(pos)) {
    ok(p.length === B.setQs[s].length, `${label}: set ${s} has ${p.length} of ${B.setQs[s].length} questions`)
    ok(p[p.length - 1] - p[0] === p.length - 1, `${label}: set ${s} is not adjacent`)
  }
  ex.items.forEach(it => { const q = Engine.question(it); ok(!!q, `${label}: missing question ${it.id}`); ok(it.perm.slice().sort().join('') === '0123', `${label}: bad perm`); if (q && q.ordered) ok(it.perm.join('') === '0123', `${label}: ordered question was shuffled`) })
  if (cfg.units) ok(ex.items.every(it => cfg.units.includes(it.unit)), `${label}: question outside the chosen units`)
  return ids
}
// A simulated student: strong in some units, weak in a few topics.
function answer(ex, skill, r) {
  const s = { ...ex, id: 'a' + Math.floor(r() * 1e9), answers: {}, times: {}, frqScore: {} }
  ex.items.forEach((it, i) => { const p = skill(it.topic); if (r() < 0.03) return; s.answers[i] = r() < p ? Engine.keyPos(it) : (Engine.keyPos(it) + 1 + Math.floor(r() * 3)) % 4; s.times[i] = 40 + Math.floor(r() * 90) })
  ex.frqs.forEach(id => { const f = B.frq[id]; s.frqScore[id] = {}; f.parts.forEach(p => { s.frqScore[id][p.label] = p.rubric.map(() => r() < skill(p.topic)) }) })
  return s
}
const weakTopics = ['5.2', '5.3', '5.8', '6.4', '6.6', '3.4', '2.7']
const skill = t => weakTopics.includes(t) ? 0.25 : 0.85
const r = Engine.rng(42)
const state = Engine.emptyState()

// 1. full exams, repeated
const full = { kind: 'full', title: 'Full practice final', units: [1, 2, 3, 4, 5, 6], nMcq: 60, long: 3, short: 3 }
let prev = null
for (let k = 1; k <= 5; k++) {
  const t0 = Date.now(), ex = Engine.buildExam(full, state, 1000 + k), ms = Date.now() - t0
  const ids = checkExam(ex, full, 'full#' + k)
  const topicsCovered = new Set(ex.items.map(i => i.topic))
  const missing = B.topics.filter(t => !topicsCovered.has(t.id) && (B.byTopic[t.id].length || Gen.forTopic(t.id).length)).map(t => t.id)
  ok(missing.length === 0, `full#${k}: topics not covered: ${missing.join(' ')}`)
  const conv = ex.items.filter(it => it.topic === '6.4' && (it.gen ? Gen.get(it.gen).conv : B.q[it.id].conv))
  ok(conv.length >= 2, `full#${k}: only ${conv.length} specific-heat unit-conversion questions`)
  ok(conv.some(it => it.gen), `full#${k}: no generated specific-heat conversion question`)
  if (complete) { ok(ex.frqs.length === 6, `full#${k}: ${ex.frqs.length} FRQs`); ok(new Set(ex.frqs.map(id => B.frq[id].unit)).size === 6, `full#${k}: FRQs do not cover six units`); ok(ex.frqs.filter(id => B.frq[id].kind === 'long').length === 3, `full#${k}: long FRQ count`) }
  const overlap = prev ? ids.filter(id => prev.has(id)).length : 0
  const gen = ex.items.filter(i => i.gen).length, sets = new Set(ex.items.filter(i => i.set).map(i => i.set)).size
  const perUnit = [1, 2, 3, 4, 5, 6].map(u => ex.items.filter(i => i.unit === u).length).join('/')
  const pos = [0, 0, 0, 0]; ex.items.forEach(it => pos[Engine.keyPos(it)]++)
  console.log(`full#${k}: ${ex.items.length} q (${gen} generated, ${sets} sets) units ${perUnit}  answer positions ${pos.join('/')}  repeats from previous exam: ${overlap}  frq ${ex.frqs.join(',') || '-'}  ${ms} ms`)
  if (prev) ok(overlap <= (k === 2 ? 2 : 12), `full#${k}: ${overlap} questions repeated from the exam just before`)
  prev = new Set(ids)
  const s = answer(ex, skill, r), res = Engine.score(s)
  ok(res.mcq.n === ex.items.length && res.per.length === ex.items.length, 'score shape')
  Engine.record(state, s, res, Date.now() + k * 86400000)
  if (k === 1) {
    const rec = Engine.recommend(state, res)
    console.log(`  after exam 1: ${(res.pct * 100).toFixed(0)}% (AP ~${res.ap}); weak topics: ${rec.analysis.weak.slice(0, 8).map(w => w.id).join(' ')}`)
    ok(rec.analysis.weak.slice(0, 10).filter(w => weakTopics.includes(w.id)).length >= 4, 'analysis does not surface the simulated weak topics')
    for (const qz of rec.quizzes) {
      const ex2 = Engine.buildExam(qz.config, state, 77)
      checkExam(ex2, {}, 'followup ' + qz.key)
      ok(ex2.items.length >= 3, `followup ${qz.key}: only ${ex2.items.length} questions`)
      if (qz.config.focus) { const want = Object.keys(qz.config.focus); ok(want.filter(t => ex2.items.some(i => i.topic === t)).length >= want.length - 1, `followup ${qz.key}: focus topics missing`); ok(ex2.items.every(i => want.includes(i.topic) || (Engine.question(i).also || []).some(t => want.includes(t)) || i.set), `followup ${qz.key}: off-focus question`) }
      if (qz.key === 'conv') ok(ex2.items.every(it => it.gen ? Gen.get(it.gen).conv : B.q[it.id].conv), 'conv drill has a non-conversion question')
      console.log(`  follow-up "${qz.title}" [${qz.detail}]: ${ex2.items.length} q, ${ex2.items.filter(i => i.gen).length} generated, frq ${ex2.frqs.join(',') || '-'}${qz.config.branch ? ', branches into ' + qz.config.branch.join(' ') : ''}`)
    }
  }
}
// 2. other sizes
for (const cfg of [{ kind: 'half', units: [1, 2, 3, 4, 5, 6], nMcq: 30, long: 1, short: 2 }, { kind: 'quick', units: [1, 2, 3, 4, 5, 6], nMcq: 15 }, { kind: 'unit', units: [6], nMcq: 12, short: 1 }, { kind: 'unit', units: [2], nMcq: 10 },
  { kind: 'custom', units: [3, 5], nMcq: 25, difficulty: 'harder', order: 'unit' }, { kind: 'custom', units: [1], nMcq: 40 }, { kind: 'custom', units: [1, 2, 3, 4, 5, 6], nMcq: 100 }]) {
  const ex = Engine.buildExam(cfg, state, 5)
  checkExam(ex, cfg, `${cfg.kind} ${cfg.units.join('')} n${cfg.nMcq}`)
  if (cfg.order === 'unit') ok(ex.items.every((it, i) => !i || it.unit >= ex.items[i - 1].unit), 'unit order not sorted')
  if (cfg.kind === 'unit' && cfg.units[0] === 6) ok(ex.items.filter(it => it.topic === '6.4').length >= 2, 'unit 6 quiz lacks two 6.4 questions')
  console.log(`${cfg.kind} units ${cfg.units.join('')}: ${ex.items.length} q, ${ex.items.filter(i => i.gen).length} generated, difficulty ${[1, 2, 3].map(d => ex.items.filter(i => Engine.question(i).difficulty === d).length).join('/')}, frq ${ex.frqs.length}`)
}
// 2b. class-style tests: two thirds on the chosen unit, the rest review from earlier units; no free response
for (const cu of [1, 3, 5, 6]) {
  for (let seed = 1; seed <= 40; seed++) {
    const cfg = { kind: 'class', style: 'class', classUnit: cu, units: [1, 2, 3, 4, 5, 6].filter(u => u <= cu), nMcq: 23, long: 0, short: 0, genShare: 0.08 }
    const ex = Engine.buildExam(cfg, state, seed)
    ok(ex.items.length === 23, `class u${cu} seed ${seed}: ${ex.items.length} questions`)
    ok(ex.frqs.length === 0, `class u${cu}: has free response`)
    const onUnit = ex.items.filter(it => it.unit === cu).length
    ok(cu === 1 ? onUnit === 23 : onUnit >= 13 && onUnit <= 17, `class u${cu} seed ${seed}: ${onUnit} of 23 on the unit`)
    ok(ex.items.every(it => it.unit <= cu), `class u${cu}: a question from a later unit`)
    ok(new Set(ex.items.filter(it => !it.gen).map(it => it.id)).size === ex.items.filter(it => !it.gen).length, `class u${cu}: repeated question`)
    if (seed === 1) console.log(`class u${cu}: ${onUnit} on unit, ${23 - onUnit} review, ${ex.items.filter(it => !it.gen && B.q[it.id].style === 'class').length} class-style, ${ex.items.filter(i => i.gen).length} generated`)
  }
}
{ const ex = Engine.buildExam({ kind: 'class', style: 'class', units: [1, 2, 3, 4, 5, 6], nMcq: 23 }, state, 3); ok(ex.items.length === 23 && new Set(ex.items.map(i => i.unit)).size === 6, 'class final does not span the six units') }
{ const ex = Engine.buildExam({ kind: 'custom', style: 'ap', units: [1, 2, 3, 4, 5, 6], nMcq: 60 }, state, 4); ok(ex.items.every(it => it.gen || B.q[it.id].style !== 'class'), 'AP-only test drew a class-style question') }
// 3. retry keeps the same questions
const missed = Object.keys(state.seen).filter(id => state.seen[id].lastOk === false).slice(0, 12)
const re = Engine.buildExam({ kind: 'retry', ids: missed }, state, 9)
ok(re.items.length === missed.length, `retry: ${re.items.length} of ${missed.length}`)
ok(re.items.every((it, i) => it.gen ? missed[i].startsWith('g.' + it.gen) : it.id === missed[i]), 'retry changed the questions')
// 4. determinism
ok(JSON.stringify(Engine.buildExam(full, Engine.emptyState(), 123)) === JSON.stringify(Engine.buildExam(full, Engine.emptyState(), 123)), 'same seed gives a different exam')
// 5. state stays small
console.log(`state size after 5 exams: ${(JSON.stringify(state).length / 1024).toFixed(1)} KB; history ${state.history.length}`)
const an = Engine.analyze(state, null)
console.log('unit mastery: ' + an.units.map(u => `U${u.unit} ${u.mastery === null ? '-' : (u.mastery * 100).toFixed(0) + '%'}`).join('  '))
console.log(fails ? `\n${fails} check(s) FAILED` : '\nAll engine checks passed.')
process.exit(fails ? 1 : 0)
