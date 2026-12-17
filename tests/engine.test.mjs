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

// o: { E: another Engine instance (default: the one above), singles: true for a retry (explicit ids), whose questions come one
// by one, each with its own set's stimulus, so a set need not be complete or adjacent there }
function checkExam(ex, cfg, label, o = {}) {
  const E = o.E || Engine, bank = E.bank()
  const ids = ex.items.map(i => i.id)
  ok(new Set(ids).size === ids.length, `${label}: duplicate questions`)
  if (cfg.nMcq) ok(ex.items.length === cfg.nMcq, `${label}: ${ex.items.length} questions, wanted ${cfg.nMcq}`)
  // sets complete and adjacent
  const pos = {}
  ex.items.forEach((it, i) => { if (it.set) (pos[it.set] = pos[it.set] || []).push(i) })
  for (const [s, p] of Object.entries(pos)) {
    ok(!!bank.sets[s] && p.every(i => bank.setQs[s].includes(ex.items[i].id)), `${label}: set ${s} is not the set of its questions`)
    if (o.singles) continue
    ok(p.length === bank.setQs[s].length, `${label}: set ${s} has ${p.length} of ${bank.setQs[s].length} questions`)
    ok(p[p.length - 1] - p[0] === p.length - 1, `${label}: set ${s} is not adjacent`)
  }
  ex.items.forEach(it => { const q = E.question(it); ok(!!q, `${label}: missing question ${it.id}`); ok(it.perm.slice().sort().join('') === '0123', `${label}: bad perm`); if (q && q.ordered) ok(it.perm.join('') === '0123', `${label}: ordered question was shuffled`) })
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

// 0. free-response style follows the exam: AP-format finals and "AP exam style only" leave out class style; "Like my class tests" prefers it
{
  const half = Engine.buildExam({ kind: 'half', title: 'Half', units: [1, 2, 3, 4, 5, 6], nMcq: 30, long: 1, short: 2 }, Engine.emptyState(), 5)
  ok(half.frqs.length === 3 && half.frqs.every(id => B.frq[id].style !== 'class'), 'half-length exam: AP-style free response only')
  const apOnly = Engine.buildExam({ kind: 'custom', title: 'C', units: [1, 2, 3, 4, 5, 6], nMcq: 10, long: 2, short: 2, style: 'ap' }, Engine.emptyState(), 6)
  ok(apOnly.frqs.length === 4 && apOnly.frqs.every(id => B.frq[id].style !== 'class'), 'custom "AP exam style only": no class-style free response')
  const classes = data.frq.filter(f => f.style === 'class')
  if (classes.filter(f => f.kind === 'short').length >= 2 && classes.filter(f => f.kind === 'long').length >= 2) {
    const cl = Engine.buildExam({ kind: 'custom', title: 'C', units: [1, 2, 3, 4, 5, 6], nMcq: 10, long: 2, short: 2, style: 'class' }, Engine.emptyState(), 7)
    ok(cl.frqs.length === 4 && cl.frqs.every(id => B.frq[id].style === 'class'), 'custom "Like my class tests": class-style free response')
  }
}

// 1. full exams, repeated
const full = { kind: 'full', title: 'Full practice final', units: [1, 2, 3, 4, 5, 6], nMcq: 60, long: 3, short: 3 }
let prev = null
for (let k = 1; k <= 5; k++) {
  const t0 = Date.now(), ex = Engine.buildExam(full, state, 1000 + k), ms = Date.now() - t0
  const ids = checkExam(ex, full, 'full#' + k)
  const topicsCovered = new Set(ex.items.map(i => i.topic))
  const missing = B.topics.filter(t => full.units.includes(t.unit) && !topicsCovered.has(t.id) && ((B.byTopic[t.id] || []).length || Gen.forTopic(t.id).length)).map(t => t.id)
  ok(missing.length === 0, `full#${k}: topics not covered: ${missing.join(' ')}`)
  const conv = ex.items.filter(it => it.topic === '6.4' && (it.gen ? Gen.get(it.gen).conv : B.q[it.id].conv))
  ok(conv.length >= 2, `full#${k}: only ${conv.length} specific-heat unit-conversion questions`)
  ok(conv.some(it => it.gen), `full#${k}: no generated specific-heat conversion question`)
  if (complete) { ok(ex.frqs.length === 6, `full#${k}: ${ex.frqs.length} FRQs`); ok(new Set(ex.frqs.map(id => B.frq[id].unit)).size === 6, `full#${k}: FRQs do not cover six units`); ok(ex.frqs.filter(id => B.frq[id].kind === 'long').length === 3, `full#${k}: long FRQ count`); ok(ex.frqs.every(id => B.frq[id].style !== 'class'), `full#${k}: a full AP-format final uses AP-style free response only`) }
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
    // One simulated exam is a single random draw, so judge the analysis over 20 independent students instead of this one.
    let found = 0
    for (let sd = 0; sd < 20; sd++) {
      const r2 = Engine.rng(500 + sd), st2 = Engine.emptyState(), ex1 = Engine.buildExam(full, st2, 2000 + sd)
      const s1 = answer(ex1, skill, r2), res1 = Engine.score(s1)
      Engine.record(st2, s1, res1, Date.now() + 86400000)
      if (Engine.recommend(st2, res1).analysis.weak.slice(0, 10).filter(w => weakTopics.includes(w.id)).length >= 4) found++
    }
    console.log(`  analysis finds at least 4 of the 7 simulated weak topics in its top 10 for ${found} of 20 simulated students`)
    ok(found >= 16, `analysis surfaces the simulated weak topics for only ${found} of 20 simulated students`)
    for (const qz of rec.quizzes) {
      const ex2 = Engine.buildExam(qz.config, state, 77)
      checkExam(ex2, {}, 'followup ' + qz.key, { singles: !!qz.config.ids })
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
{ // a question from a set comes back with its set, so its table or diagram is shown again; a standalone question has none
  const setIds = data.mcq.filter(q => q.set).slice(0, 2).map(q => q.id), alone = data.mcq.find(q => !q.set).id
  const rs = Engine.buildExam({ kind: 'retry', ids: [setIds[0], alone, setIds[1]] }, Engine.emptyState(), 9)
  ok(rs.items.length === 3 && rs.items[0].set === B.q[setIds[0]].set && rs.items[2].set === B.q[setIds[1]].set && !('set' in rs.items[1]), 'retry: set questions keep their set (stimulus), standalone ones have none')
}
// 4. determinism
ok(JSON.stringify(Engine.buildExam(full, Engine.emptyState(), 123)) === JSON.stringify(Engine.buildExam(full, Engine.emptyState(), 123)), 'same seed gives a different exam')
// 5. state stays small
console.log(`state size after 5 exams: ${(JSON.stringify(state).length / 1024).toFixed(1)} KB; history ${state.history.length}`)

// 6. free response only: nMcq 0 gives no multiple choice (also Build your own with "None"); frqIds picks exact questions
{
  const a = Engine.buildExam({ units: [1, 2, 3, 4, 5, 6], nMcq: 0, long: 1 }, Engine.emptyState(), 11)
  ok(a.items.length === 0 && a.frqs.length === 1, `nMcq 0 + 1 long: ${a.items.length} MC, ${a.frqs.length} FRQ`)
  const b = Engine.buildExam({ units: [5], nMcq: 0, short: 1 }, Engine.emptyState(), 12)
  ok(b.items.length === 0 && b.frqs.length === 1 && B.frq[b.frqs[0]].unit === 5, `unit 5, nMcq 0 + 1 short: ${b.items.length} MC, ${b.frqs.join()}`)
  const c = Engine.buildExam({ kind: 'custom', units: [3, 4], nMcq: 0, long: 1, short: 2, style: 'class', genShare: 0.18 }, state, 13)
  ok(c.items.length === 0 && c.frqs.length === 3, 'build-your-own with None: free response only')
  const d = Engine.buildExam({ kind: 'frq', nMcq: 0, frqIds: ['u3-frq2', 'nope', 'u3-frq2'], mode: 'exam', timed: true }, state, 14)
  ok(d.items.length === 0 && d.frqs.join() === 'u3-frq2' && d.minutes.frq === 9, 'frqIds gives exactly that question: ' + d.frqs.join())
  const e = Engine.buildExam({ units: [1, 2, 3, 4, 5, 6], nMcq: 15 }, Engine.emptyState(), 15)
  ok(e.items.length === 15, 'nMcq 15 still gives 15')
}

// 7. recordOne records exactly like a test answer, without a history entry
{
  const ex = Engine.buildExam({ units: [1, 2, 3, 4, 5, 6], nMcq: 30 }, Engine.emptyState(), 21)
  const s = answer(ex, skill, Engine.rng(5)), now = Date.UTC(2026, 11, 1, 12)
  s.mode = 'exam'
  const sa = Engine.emptyState(), sb = Engine.emptyState(), res = Engine.score(s)
  Engine.record(sa, s, res, now)
  ex.items.forEach((it, i) => { const a = s.answers[i]; Engine.recordOne(sb, it, a === undefined ? -1 : a, undefined, 30, now) }) // exam mode: a blank counts as a miss
  ok(JSON.stringify(sa.seen) === JSON.stringify(sb.seen), 'recordOne: state.seen matches a recorded test')
  ok(JSON.stringify(Object.keys(sa.topics).sort().map(t => [t, sa.topics[t].a, sa.topics[t].c, sa.topics[t].recent.join('')])) === JSON.stringify(Object.keys(sb.topics).sort().map(t => [t, sb.topics[t].a, sb.topics[t].c, sb.topics[t].recent.join('')])), 'recordOne: topic statistics match a recorded test')
  ok(sb.history.length === 0 && sa.history.length === 1, 'recordOne adds no history entry')
  ok(Engine.recordOne(sb, ex.items[0], null) === null && Engine.recordOne(sb, ex.items[0], undefined) === null, 'recordOne records nothing for an unanswered question')
  const r1 = Engine.recordOne(sb, ex.items[0], Engine.keyPos(ex.items[0]))
  ok(r1.ok === true && r1.topic === ex.items[0].topic, 'recordOne works out right or wrong from the item')
  ok(Engine.recordOne(sb, ex.items[0], -1).ok === false, 'show me the answer (-1) counts as a miss')
  { // the wrong answer chosen is kept (as an index into the question's own choices) until the question is answered right
    const it = ex.items.find(x => !x.gen), k = Engine.keyPos(it), wrong = (k + 1) % 4
    Engine.recordOne(sb, it, wrong)
    ok(sb.seen[it.id].la === it.perm[wrong] && sb.seen[it.id].lastOk === false, 'a wrong answer keeps the choice made (seen.la)')
    Engine.recordOne(sb, it, -1)
    ok(sb.seen[it.id].la === -1, 'show me the answer keeps la = -1')
    Engine.recordOne(sb, it, k)
    ok(!('la' in sb.seen[it.id]), 'a right answer clears la')
    const sc = Engine.emptyState(), ses = { id: 'x', kind: 'custom', title: 't', mode: 'exam', items: [it], frqs: [], answers: { 0: wrong }, times: {}, frqScore: {} }
    Engine.record(sc, ses, Engine.score(ses), now)
    ok(sc.seen[it.id].la === it.perm[wrong], 'a test miss keeps the choice made too')
  }
}

// 8. pickOne: one question at a time
{
  const st = Engine.emptyState()
  let seq0 = st.seq, shown = []
  for (let i = 0; i < 40; i++) {
    const it = Engine.pickOne(st, { topic: '6.4', level: 2, exclude: shown.slice(-6), seed: 100 + i })
    ok(!!it && Engine.question(it) && it.perm.length === 4, 'pickOne returns an item')
    ok(!shown.slice(-6).includes(it.id) && !(it.gen && shown.slice(-6).some(x => x.startsWith('g.' + it.gen + '.'))), `pickOne #${i} repeated a recently shown question or generator (${it.id})`)
    ok(!it.set, 'pickOne without allowSets gave a set question')
    ok((it.focus || it.topic) === '6.4' || (Engine.question(it).also || []).includes('6.4'), 'pickOne stayed on the topic')
    shown.push(it.id)
    Engine.recordOne(st, it, i % 3 ? Engine.keyPos(it) : (Engine.keyPos(it) + 1) % 4)
  }
  ok(st.seq > seq0, 'pickOne advances state.seq when it uses a generator')
  const genIds = shown.filter(x => x.startsWith('g.'))
  ok(genIds.length >= 4 && new Set(genIds).size === genIds.length, `generated questions get new numbers each time (${genIds.length} generated, ${new Set(genIds).size} distinct)`)
  // unseen first, closest difficulty
  const fresh = Engine.emptyState(), firsts = []
  for (let i = 0; i < 30; i++) { const it = Engine.pickOne(fresh, { topic: '3.1', level: 3, allowGen: false, seed: i }); firsts.push(Engine.question(it).difficulty) }
  ok(firsts.filter(d => d === 3).length >= 25, 'level 3 prefers difficulty-3 questions (' + firsts.join('') + ')')
  const st2 = Engine.emptyState(), pool = B.byTopic['3.1'].filter(q => !q.set)
  pool.slice(0, pool.length - 1).forEach(q => Engine.recordOne(st2, { id: q.id, topic: q.topic, unit: q.unit, perm: [0, 1, 2, 3] }, q.answer))
  ok(Engine.pickOne(st2, { topic: '3.1', allowGen: false, seed: 3 }).id === pool[pool.length - 1].id, 'the one unseen question comes first')
  // a thin topic with everything excluded: the oldest excluded one comes back
  const thin = B.byTopic['3.11'].filter(q => !q.set).map(q => q.id)
  const back = Engine.pickOne(Engine.emptyState(), { topic: '3.11', exclude: thin, allowGen: false, allowAlso: false, seed: 1 })
  ok(back && back.id === thin[0], `everything excluded: the one excluded longest ago (${thin[0]}) comes back, got ${back && back.id}`)
  const alsoQ = Engine.pickOne(Engine.emptyState(), { topic: '3.11', exclude: thin, allowGen: false, seed: 1 })
  ok(alsoQ && (alsoQ.focus === '3.11' || thin.includes(alsoQ.id)), 'everything excluded: a question from another topic that also tests it, marked with focus')
  // sets
  const setTopic = B.topics.find(t => B.byTopic[t.id].filter(q => q.set).length >= 3).id
  // asked at the level of one of the topic's set questions, so the check does not depend on which difficulties a new packet adds
  const setLevel = B.byTopic[setTopic].find(q => q.set).difficulty
  let gotSet = null
  for (let i = 0; i < 60 && !gotSet; i++) { const it = Engine.pickOne(Engine.emptyState(), { topic: setTopic, level: setLevel, allowSets: true, allowGen: false, seed: i }); if (it.set) gotSet = it }
  ok(gotSet && B.sets[gotSet.set] && B.setQs[gotSet.set].includes(gotSet.id), 'allowSets can return a set question with its stimulus id (' + setTopic + ')')
  for (let i = 0; i < 40; i++) ok(!Engine.pickOne(Engine.emptyState(), { topic: setTopic, allowSets: false, seed: i }).set, 'allowSets false never returns a set question')
  ok(!!Engine.pickOne(Engine.emptyState(), {}), 'pickOne without a topic picks one')
  // itemFor and pack/unpack
  const g1 = shown.find(x => x.startsWith('g.')), again = Engine.itemFor(g1, st)
  ok(again && again.id === g1 && JSON.stringify(again.q.choices) === JSON.stringify(Engine.itemFor(g1, st).q.choices), 'itemFor rebuilds a generated question with the same numbers')
  const seqBefore = st.seq, newer = Engine.itemFor('g.' + g1.split('.')[1], st)
  ok(newer && newer.id !== g1 && st.seq === seqBefore + 1, "itemFor('g.<gen>') gives new numbers and advances state.seq")
  ok(Engine.itemFor('nope', st) === null && Engine.itemFor('g.nope.5', st) === null, 'itemFor gives null for an id that no longer exists')
  const pk = Engine.packItem(Object.assign(Engine.itemFor(pool[0].id, st, { perm: [3, 2, 1, 0] }), { focus: '3.1' }))
  const un = Engine.unpackItem(JSON.parse(JSON.stringify(pk)), st)
  ok(un.id === pool[0].id && un.perm.join('') === '3210' && un.focus === '3.1', 'packItem/unpackItem round-trip')
}

// 9. topic status labels
{
  ok(Engine.statusOf(0, 0) === 'few' && Engine.statusOf(1, 1) === 'few' && Engine.statusOf(2, 2) === 'strong' && Engine.statusOf(5, 4) === 'solid' && Engine.statusOf(4, 2) === 'shaky' && Engine.statusOf(3, 1) === 'needs', 'status thresholds: 100% / 80% / 50% / below, under 2 answers not enough')
  const rows = Engine.topicLevels(state)
  ok(rows.length === B.topics.length && rows.every(r => typeof r.label === 'string' && 'pct' in r && Array.isArray(r.miss)), 'topicLevels gives one row per topic')
  ok(rows.some(r => r.status !== 'few') && rows.filter(r => r.status === 'few').every(r => r.n < 2), 'topicLevels labels topics from the latest answers')
  const lab = Engine.STATUS
  ok(lab.strong.label === 'Strong' && lab.solid.label === 'Mostly solid' && lab.shaky.label === 'Shaky' && lab.needs.label === 'Needs work' && lab.few.label === 'Not enough answers yet', 'status labels')
}

// 10. free response outside a test: frqSeen, topic statistics and the attempt log; tests log their free response too
{
  const st = Engine.emptyState(), f = B.frq['u1-frq2'], marks = {}
  f.parts.forEach((p, i) => { marks[p.label] = p.rubric.map(() => i % 2 === 0) })
  const r = Engine.recordFrq(st, 'u1-frq2', marks, Date.UTC(2026, 11, 2))
  const want = f.parts.reduce((t, p, i) => t + (i % 2 === 0 ? p.points : 0), 0)
  ok(r.entry.pts === want && r.entry.max === f.points && r.entry.perPart.length === f.parts.length, 'recordFrq logs points per part')
  ok(st.frqSeen['u1-frq2'].n === 1 && st.frqSeen['u1-frq2'].pts === want && st.frqSeen['u1-frq2'].max === f.points, 'recordFrq updates frqSeen like a test')
  ok(f.parts.every(p => st.topics[p.topic] && st.topics[p.topic].fa >= p.points && st.topics[p.topic].recent.length), 'recordFrq updates topic statistics from each part')
  ok(st.history.length === 0, 'recordFrq adds no history entry')
  for (let i = 0; i < 14; i++) Engine.recordFrq(st, 'u1-frq2', marks, Date.UTC(2026, 11, 3) + i)
  ok(st.frqLog['u1-frq2'].length === Engine.FRQ_LOG_CAP && st.frqSeen['u1-frq2'].n === 15, 'the attempt log keeps the last 10')
  ok(Engine.recordFrq(st, 'u1-frq3', null).entry === null && st.frqSeen['u1-frq3'].n === 1 && !st.frqLog['u1-frq3'], 'an unscored attempt counts as seen with no log entry')
  ok(Engine.recordFrq(st, 'nope', marks) === null, 'unknown FRQ id')
  const logged = Object.values(state.frqLog || {}).reduce((t, l) => t + l.length, 0)
  ok(logged >= 25 && Object.values(state.frqLog).every(l => l.every(e => e.att && e.perPart)), `free response scored in tests is in the log too (${logged} entries)`)
}

// 11. adaptive practice
{
  const st = Engine.emptyState(), A = st.adaptive
  ok(A && A.n === 0 && Array.isArray(A.miss), 'empty state has adaptive progress')
  // one topic, all right: mastered after three fresh questions
  let res, last = null, guard = 0
  do {
    const nx = Engine.adaptNext(st, { list: ['6.4'], prev: last && last.topic, lastId: last && last.item.id })
    if (nx.kind === 'done') break
    res = Engine.adaptRecord(st, nx.item, Engine.keyPos(nx.item))
    last = nx
  } while (!res.mastered && ++guard < 10)
  ok(res.mastered && A.tp['6.4'].streak === 3 && A.n === 3 && A.tp['6.4'].level === 3, `three right in a row masters a topic (streak ${A.tp['6.4'].streak}, n ${A.n})`)
  ok(Engine.adaptNext(st, { list: ['6.4'] }).kind === 'done', 'nothing left once every topic in the set is mastered')
  ok(Engine.adaptNext(st, { list: ['6.4'], free: true }).kind === 'fresh', 'keep practising brings mastered topics back')
  // a miss: streak resets, the question returns 3 answers later, and the topic needs it right to be mastered
  const st2 = Engine.emptyState(), list = ['1.1', '2.1', '3.1', '4.2']
  let prev = null, lastId = null, missedId = null, missedAt = 0, cameBack = 0
  for (let i = 0; i < 40; i++) {
    const nx = Engine.adaptNext(st2, { list, prev, lastId })
    if (nx.kind === 'done') break
    const wrong = i === 0
    const r2 = Engine.adaptRecord(st2, nx.item, wrong ? (Engine.keyPos(nx.item) + 1) % 4 : Engine.keyPos(nx.item), { list })
    if (wrong) { missedId = nx.item.id; missedAt = st2.adaptive.n; ok(r2.streak === 0 && !r2.ok && st2.adaptive.miss.length === 1 && st2.adaptive.miss[0].dueAt === missedAt + 3, 'a miss resets the streak and queues the question 3 answers later') }
    if (nx.kind === 'repeat' && nx.entry.id === missedId) { cameBack++; ok(nx.item.repeat === missedId && st2.adaptive.n >= missedAt + 3, 'the missed question comes back once it is due') }
    prev = nx.topic; lastId = nx.item.id
  }
  ok(cameBack === 2, `a missed question comes back twice (3 later, then 8 later) before it leaves the queue (${cameBack})`)
  ok(list.every(t => st2.adaptive.tp[t].mastered), 'every topic ends mastered when the answers are right')
  ok(st2.history.length === 0 && Object.keys(st2.seen).length >= 12, 'adaptive answers count in state.seen without history entries')
  // misses from tests come into the queue and reopen the topic
  const st3 = JSON.parse(JSON.stringify(state)); st3.adaptive = Engine.emptyAdaptive()
  const t0 = Object.keys(st3.seen).find(k => st3.seen[k].lastOk === false && Engine.seenTopic(k))
  st3.adaptive.tp[Engine.seenTopic(t0)] = { streak: 3, level: 3, lastAsked: 0, mastered: true, askedIds: [], n: 3, c: 3, best: 3 }
  const added = Engine.adaptSync(st3)
  ok(added > 0 && st3.adaptive.miss.some(e => e.id === t0 && e.src === 't' && e.stage === 1) && !st3.adaptive.tp[Engine.seenTopic(t0)].mastered, `adaptSync queues test misses and reopens their topics (${added} added)`)
  ok(st3.adaptive.miss.length <= Engine.ADAPT.missCap, 'the miss queue is capped')
  st3.seen[t0].lastOk = true; Engine.adaptSync(st3)
  ok(!st3.adaptive.miss.some(e => e.id === t0), 'a queued test miss answered right elsewhere drops off')
  const wl = Engine.adaptList(st3, 'weak')
  ok(wl.list.length > 0 && wl.note === '', 'weak scope lists topics with a wrong latest answer')
  ok(Engine.adaptList(Engine.emptyState(), 'weak').note === 'no-results' && Engine.adaptList(st3, 'u3').list.every(t => t.startsWith('3.')) && Engine.adaptList(st3, '5.4').list.join() === '5.4', 'scopes: no results yet, one unit, one topic')
  // normalizing old or damaged saves
  const bad = Engine.normalizeAdaptive({ n: '7', ok: 99, tp: { '1.1': { streak: -2, level: 9, askedIds: 'x' }, '1.2': null }, miss: [{ id: 'u1a-01', topic: '1.1', stage: 4 }, { nope: 1 }], scope: 5 })
  ok(bad.n === 7 && bad.ok === 7 && bad.tp['1.1'].level === 3 && bad.tp['1.1'].streak === 0 && Array.isArray(bad.tp['1.1'].askedIds) && !bad.tp['1.2'] && bad.miss.length === 1 && bad.miss[0].stage === 1 && bad.scope === 'all', 'normalizeAdaptive repairs a damaged record')
  ok(JSON.stringify(Engine.normalizeAdaptive(null)) === JSON.stringify(Engine.emptyAdaptive()), 'normalizeAdaptive(null) is empty')
  // size of a realistic adaptive record: 400 answers over every topic, about 70% right, after five full tests
  const st4 = JSON.parse(JSON.stringify(state)); st4.adaptive = Engine.emptyAdaptive(); Engine.adaptSync(st4)
  const rr = Engine.rng(77); let p4 = null, l4 = null
  for (let i = 0; i < 400; i++) {
    const nx = Engine.adaptNext(st4, { prev: p4, lastId: l4, free: true, allowSets: true })
    if (nx.kind === 'done') break
    Engine.adaptRecord(st4, nx.item, rr() < 0.7 ? Engine.keyPos(nx.item) : (Engine.keyPos(nx.item) + 2) % 4)
    p4 = nx.topic; l4 = nx.item.id
  }
  const kb = JSON.stringify(st4.adaptive).length / 1024
  console.log(`adaptive record after ${st4.adaptive.n} answers on ${Object.keys(st4.adaptive.tp).length} topics: ${kb.toFixed(1)} KB (queue ${st4.adaptive.miss.length}); whole state ${(JSON.stringify(st4).length / 1024).toFixed(1)} KB`)
  ok(kb < 16, 'adaptive record stays small')
}
// 12. state.asked: topics the student asked Claude about (the Ask Claude tab targets practice on them)
{
  const st = Engine.emptyState()
  ok(st.asked && typeof st.asked === 'object' && !Object.keys(st.asked).length, 'emptyState has an empty asked record')
  const done = Engine.noteAsked(st, ['6.4', '6.4', '9.99', 'x', '3.4'], 1000)
  ok(done.join() === '6.4,3.4' && st.asked['6.4'].n === 1 && st.asked['3.4'].last === 1000 && !st.asked['9.99'] && !st.asked.x, 'noteAsked counts each known topic once and skips ids the bank does not have')
  ok(Engine.noteAsked(st, '6.4', 2000).join() === '6.4' && st.asked['6.4'].n === 2 && st.asked['6.4'].last === 2000, 'noteAsked takes one id too and keeps the latest time')
  ok(Engine.noteAsked(st, [], 3000).length === 0 && Engine.noteAsked(st, null, 3000).length === 0 && st.asked['6.4'].n === 2, 'nothing to count changes nothing')
  ok(Engine.noteAsked(Engine.emptyState(), B.topics.slice(0, 12).map(t => t.id)).length === 8, 'one question counts toward at most 8 topics')
  const old = { v: 1 }; Engine.noteAsked(old, ['1.1'])
  ok(old.asked['1.1'].n === 1, 'noteAsked works on a state saved before the record existed')
  const norm = Engine.normalizeAsked({ '6.4': { n: '3', last: 5 }, bad: { n: 1 }, '1.1': null, '2.3': { n: -4, last: 'x' }, '5.10': { n: 2.7, last: 9 } })
  ok(JSON.stringify(norm) === JSON.stringify({ '6.4': { n: 3, last: 5 }, '2.3': { n: 1, last: 0 }, '5.10': { n: 2, last: 9 } }), 'normalizeAsked repairs a damaged record: ' + JSON.stringify(norm))
  ok(!Object.keys(Engine.normalizeAsked(null)).length && !Object.keys(Engine.normalizeAsked([1, 2])).length && !Object.keys(Engine.normalizeAsked('x')).length, 'normalizeAsked of nothing is empty')
  const m = Engine.mergeAsked({ '6.4': { n: 2, last: 50 }, '1.1': { n: 1, last: 10 } }, { '6.4': { n: 1, last: 90 }, '3.4': { n: 4, last: 20 } })
  ok(JSON.stringify(m) === JSON.stringify({ '6.4': { n: 2, last: 90 }, '1.1': { n: 1, last: 10 }, '3.4': { n: 4, last: 20 } }), 'mergeAsked keeps the larger count and the later time per topic')
  ok(JSON.stringify(Engine.mergeAsked(undefined, { '1.2': { n: 1, last: 1 } })) === '{"1.2":{"n":1,"last":1}}' && !Object.keys(Engine.mergeAsked(null, null)).length, 'mergeAsked copes with a missing side')
}
// 13. the class-style FRQ final (preset 'classfrq'): 8 free-response questions, every unit, class style first, at most 3 long,
// least practised first, units mixed. Synthetic pools (opts.pool) keep these checks valid whatever the bank holds.
{
  const P = Engine.PRESETS.classfrq
  ok(P && P.title === 'Class-style FRQ final' && P.nMcq === 0 && P.long === 2 && P.short === 6 && /Units 1–6/.test(P.blurb) && /show all work/i.test(P.blurb), 'classfrq preset: free response only, 2 long + 6 short for the time estimate')
  const fake = (id, unit, kind, cls) => Object.assign({ id, unit, kind, points: kind === 'long' ? 10 : 4, topics: [], parts: [] }, cls ? { style: 'class' } : {})
  const perUnit = (u, apL, apS, clL, clS) => [...Array(apL)].map((_, i) => fake(`u${u}-apl${i}`, u, 'long')).concat([...Array(apS)].map((_, i) => fake(`u${u}-aps${i}`, u, 'short')),
    [...Array(clL)].map((_, i) => fake(`u${u}-cll${i}`, u, 'long', true)), [...Array(clS)].map((_, i) => fake(`u${u}-cls${i}`, u, 'short', true)))
  const units = [1, 2, 3, 4, 5, 6]
  // after the new questions: per unit 1 AP long, 2 AP short, 1 class long, 2 class short; Unit 6 has two more class long
  const full = units.flatMap(u => perUnit(u, 1, 2, u === 6 ? 3 : 1, 2))
  // today's shape: AP-style everywhere, class style only in Unit 6 (two long)
  const today = units.flatMap(u => perUnit(u, 1, 2, u === 6 ? 2 : 0, 0))
  const byId = Object.fromEntries(full.concat(today).map(f => [f.id, f]))
  const U = id => byId[id].unit, isLong = id => byId[id].kind === 'long', isClass = id => byId[id].style === 'class'
  const adjacent = ids => ids.some((id, i) => i && U(id) === U(ids[i - 1]))
  const sorted = ids => ids.every((id, i) => !i || U(id) >= U(ids[i - 1]))
  let mixedBad = 0, orders = new Set()
  for (let seed = 1; seed <= 40; seed++) {
    const a = Engine.pickClassFrqs(Engine.emptyState(), seed, { pool: full })
    ok(a.length === 8 && new Set(a).size === 8, `classfrq full pool seed ${seed}: ${a.length} distinct questions`)
    ok(units.every(u => a.some(id => U(id) === u)), `classfrq full pool seed ${seed}: a unit is missing`)
    ok(a.every(isClass), `classfrq full pool seed ${seed}: an AP-style question although class style was there`)
    ok(a.filter(isLong).length === 2, `classfrq full pool seed ${seed}: ${a.filter(isLong).length} long (want 2)`)
    const b = Engine.pickClassFrqs(Engine.emptyState(), seed, { pool: today })
    ok(b.length === 8 && units.every(u => b.some(id => U(id) === u)), `classfrq today's pool seed ${seed}: ${b.length} questions over ${new Set(b.map(U)).size} units`)
    ok(b.filter(isClass).length === 2 && b.filter(isLong).length <= 3, `classfrq today's pool seed ${seed}: both class-style questions, at most 3 long`)
    ok(units.filter(u => u < 6).every(u => b.filter(id => U(id) === u).every(id => !isLong(id))), `classfrq today's pool seed ${seed}: a unit without class style gave a long AP question instead of a short one`)
    if (adjacent(a) || adjacent(b) || sorted(a) || sorted(b)) mixedBad++
    orders.add(a.join())
  }
  ok(mixedBad === 0, `classfrq: units mixed (never two from one unit side by side, never in unit order): ${mixedBad} of 40 seeds failed`)
  ok(orders.size >= 30, `classfrq: different seeds give different papers (${orders.size} of 40)`)
  // fallback: Unit 3 has no class-style question, so its question is AP style, short first
  const noU3 = units.flatMap(u => perUnit(u, 1, 2, u === 3 ? 0 : 1, u === 3 ? 0 : 2))
  noU3.forEach(f => { byId[f.id] = f })
  for (let seed = 1; seed <= 20; seed++) {
    const c = Engine.pickClassFrqs(Engine.emptyState(), seed, { pool: noU3 }), u3 = c.filter(id => U(id) === 3)
    ok(u3.length >= 1 && u3.every(id => !isClass(id)) && !isLong(u3[0]), `classfrq fallback seed ${seed}: Unit 3 gave ${u3.join(',') || 'nothing'} (want an AP-style short)`)
    ok(c.filter(id => U(id) !== 3).every(isClass), `classfrq fallback seed ${seed}: the other units stay class style`)
  }
  // long cap: class style only in long questions; never more than 3 long, still every unit and 8 questions
  const longHeavy = units.flatMap(u => perUnit(u, 1, 1, 2, 0))
  longHeavy.forEach(f => { byId[f.id] = f })
  for (let seed = 1; seed <= 20; seed++) {
    const d = Engine.pickClassFrqs(Engine.emptyState(), seed, { pool: longHeavy })
    ok(d.length === 8 && d.filter(isLong).length <= 3 && units.every(u => d.some(id => U(id) === u)), `classfrq long cap seed ${seed}: ${d.filter(isLong).length} long of ${d.length}, ${new Set(d.map(U)).size} units`)
  }
  ok(Engine.pickClassFrqs(Engine.emptyState(), 3, { pool: longHeavy, maxLong: 1 }).filter(isLong).length === 1, 'classfrq: maxLong is respected')
  // deterministic for a seed and a state
  const st0 = Engine.emptyState(); st0.frqSeen['u2-cls0'] = { n: 2, last: 5 }
  ok(Engine.pickClassFrqs(st0, 99, { pool: full }).join() === Engine.pickClassFrqs(JSON.parse(JSON.stringify(st0)), 99, { pool: full }).join(), 'classfrq: same seed and state give the same paper')
  // rotation: unseen questions first, then the ones seen longest ago
  const rot = Engine.emptyState(), seen = (ids, day) => ids.forEach(id => { const s = rot.frqSeen[id] || (rot.frqSeen[id] = { n: 0 }); s.n++; s.last = day })
  const p1 = Engine.pickClassFrqs(rot, 7, { pool: full }); seen(p1, 100)
  const p2 = Engine.pickClassFrqs(rot, 8, { pool: full }); seen(p2, 101)
  ok(p2.every(id => !p1.includes(id)), `classfrq rotation: the second paper has only unseen questions (repeats: ${p2.filter(id => p1.includes(id)).join(',') || 'none'})`)
  const p3 = Engine.pickClassFrqs(rot, 9, { pool: full })
  ok(p3.filter(isLong).every(id => !rot.frqSeen[id]), 'classfrq rotation: long questions never seen come before seen ones')
  ok(p3.filter(id => !isLong(id)).every(id => p1.includes(id)), 'classfrq rotation: among questions seen once, the ones seen longest ago come back first')
  const av = Engine.pickClassFrqs(Engine.emptyState(), 7, { pool: full, avoid: p1 })
  ok(av.every(id => !p1.includes(id)), 'classfrq: avoid (Different questions) draws another set when there is one')
  // the real bank, before or after more class-style questions are added
  const classN = data.frq.filter(f => f.style === 'class').length, unitsWith = units.filter(u => data.frq.some(f => f.unit === u))
  for (let seed = 1; seed <= 10; seed++) {
    const ids = Engine.pickClassFrqs(Engine.emptyState(), seed)
    ok(ids.length === Math.min(8, data.frq.length) && new Set(ids).size === ids.length && ids.every(id => B.frq[id]), `classfrq bank seed ${seed}: ${ids.length} questions`)
    ok(unitsWith.every(u => ids.some(id => B.frq[id].unit === u)), `classfrq bank seed ${seed}: a unit is missing`)
    ok(ids.filter(id => B.frq[id].kind === 'long').length <= 3, `classfrq bank seed ${seed}: more than 3 long`)
    ok(ids.filter(id => B.frq[id].style === 'class').length === Math.min(8, classN), `classfrq bank seed ${seed}: ${ids.filter(id => B.frq[id].style === 'class').length} class-style (bank has ${classN})`)
    ok(units.every(u => !data.frq.some(f => f.unit === u && f.style === 'class') || ids.some(id => B.frq[id].unit === u && B.frq[id].style === 'class')), `classfrq bank seed ${seed}: a unit with class style gave an AP-style question`)
    if (seed === 1) console.log(`classfrq: ${ids.map(id => id + (B.frq[id].style === 'class' ? '*' : '')).join(' ')}  (* class style; bank has ${classN})`)
  }
  // the exam: no multiple choice, exactly those questions in that order; scoring, recording and analysis cope with no multiple choice
  const ids = Engine.pickClassFrqs(Engine.emptyState(), 5)
  const ex = Engine.buildExam({ kind: 'classfrq', title: P.title, nMcq: 0, long: P.long, short: P.short, units, frqIds: ids, mode: 'exam', timed: true }, Engine.emptyState(), 5)
  ok(ex.items.length === 0 && ex.frqs.join() === ids.join() && ex.minutes.mcq === 0 && ex.minutes.frq === ids.reduce((t, id) => t + (B.frq[id].kind === 'long' ? 23 : 9), 0), 'classfrq exam: free response only, the chosen questions in order, time from their lengths')
  const sv = Engine.emptyState(), ses = { ...ex, id: 'cf1', answers: {}, times: {}, frqScore: {} }
  const blank = Engine.score(ses)
  ok(blank.mcq.n === 0 && blank.mcq.pct === null && blank.pct === null && blank.ap === null && blank.frq.n === ids.length && blank.frq.scored === 0, 'classfrq: an unscored paper has no percentages (no 0 of 0, no NaN)')
  ids.slice(0, 5).forEach(id => { const f = B.frq[id]; ses.frqScore[id] = {}; f.parts.forEach((p, i) => { ses.frqScore[id][p.label] = p.rubric.map((_, k) => (i + k) % 2 === 0) }) })
  const res = Engine.score(ses), entry = Engine.record(sv, ses, res, Date.UTC(2026, 11, 11, 12))
  ok(res.frq.scored === 5 && Number.isFinite(res.pct) && res.pct === res.frq.pct && Object.keys(res.byUnit).length === 0, 'classfrq: the score is the free-response share')
  ok(entry.n === 0 && entry.c === 0 && entry.fn === ids.length && entry.fm === res.frq.scoredMax && Number.isFinite(entry.pct) && entry.units.length === 0 && Number.isFinite(entry.secs), 'classfrq: the history entry has no multiple choice and finite numbers')
  ok(sv.history.length === 1 && ids.every(id => sv.frqSeen[id] && sv.frqSeen[id].n === 1) && ids.slice(0, 5).every(id => sv.frqLog[id] && sv.frqLog[id].length === 1), 'classfrq: every question counts as seen, scored ones go into the attempt log')
  const rc = Engine.recommend(sv, res)
  ok(Array.isArray(rc.quizzes) && rc.quizzes.length >= 1 && Engine.adaptSync(sv) === 0, 'classfrq: follow-up quizzes and adaptive sync work after a free-response-only test')
  ok(Engine.pickClassFrqs(sv, 6).filter(id => ids.includes(id)).length < Math.max(1, ids.length - 2) || data.frq.length < 12, 'classfrq: the next paper rotates away from the questions just done')
}
// 14. the class-style MCQ final (preset 'classmcq'): 50 questions, a set number from each unit (Engine.CLASS_FINAL_MIX), class-style
// questions before AP-style ones, sets whole and adjacent, units mixed. It must hold for the bank as it is and after more class-style
// packets are built. Shared-answer-list sets (one list of choices for three questions) are checked with SYNTHETIC questions in a
// second Engine instance, because the bank may not have any yet.
{
  const P = Engine.PRESETS.classmcq, MIX = Engine.CLASS_FINAL_MIX, units = [1, 2, 3, 4, 5, 6], WANT = '9/9/8/4/6/14'
  ok(P && P.title === 'Class-style MCQ final' && P.nMcq === 50 && P.long === 0 && P.short === 0 && /Units 1–6/.test(P.blurb) && /EXCEPT/.test(P.blurb) && /one list of choices/.test(P.blurb), 'classmcq preset: 50 multiple-choice questions, no free response, a blurb about the teacher\'s review')
  ok(units.map(u => MIX[u]).join('/') === WANT && units.reduce((t, u) => t + MIX[u], 0) === P.nMcq, 'the unit mix is 9/9/8/4/6/14 and adds up to the 50 questions')
  const cfg = { kind: 'classmcq', title: P.title, nMcq: P.nMcq, long: 0, short: 0, units, difficulty: 'standard', order: 'mixed', mode: 'exam', timed: true }
  const perUnit = ex => units.map(u => ex.items.filter(i => i.unit === u).length).join('/')
  const classIn = (ex, bank = B) => ex.items.filter(it => !it.gen && bank.q[it.id].style === 'class').length
  // "class style first": an AP-style bank question is in the paper only where its topic has no class-style standalone question
  // left to give. Not counted: a member of a set (a set comes as a whole) and the bank's specific-heat conversion question (6.4).
  const strays = (ex, bank = B) => { const inPaper = new Set(ex.items.map(i => i.id)); return ex.items.filter(it => !it.gen && bank.q[it.id].style !== 'class' && !it.set && !(bank.q[it.id].conv && it.topic === '6.4') && bank.byTopic[it.topic].some(q => q.style === 'class' && !q.set && !inPaper.has(q.id))) }
  let minClass = 99, maxGen = 0, inUnitOrder = 0, t0 = Date.now()
  const papers = new Set()
  for (let seed = 1; seed <= 60; seed++) {
    const ex = Engine.buildExam(cfg, Engine.emptyState(), seed)
    checkExam(ex, cfg, 'classmcq seed ' + seed) // 50 questions, no duplicates, sets complete and adjacent, ordered choices not shuffled
    ok(perUnit(ex) === WANT, `classmcq seed ${seed}: units ${perUnit(ex)}, wanted ${WANT}`)
    ok(ex.kind === 'classmcq' && ex.frqs.length === 0 && ex.minutes.mcq === 75 && ex.minutes.frq === 0, `classmcq seed ${seed}: multiple choice only, 75 minutes`)
    const st = strays(ex)
    ok(st.length === 0, `classmcq seed ${seed}: AP-style ${st.map(i => i.id).join(' ')} drawn although the topic still had a class-style question`)
    minClass = Math.min(minClass, classIn(ex)); maxGen = Math.max(maxGen, ex.items.filter(i => i.gen).length)
    if (ex.items.every((it, i) => !i || it.unit >= ex.items[i - 1].unit)) inUnitOrder++
    papers.add(ex.items.map(i => i.id).join())
    if (seed === 1) console.log(`classmcq: ${ex.items.length} q, units ${perUnit(ex)}, ${classIn(ex)} class-style, ${ex.items.filter(i => i.gen).length} generated, ${new Set(ex.items.filter(i => i.set).map(i => i.set)).size} sets, ${new Set(ex.items.map(i => i.topic)).size} topics`)
  }
  console.log(`classmcq over 60 new students: at least ${minClass} class-style and at most ${maxGen} generated of 50 (bank has ${data.mcq.filter(q => q.style === 'class').length} class-style); ${((Date.now() - t0) / 60).toFixed(1)} ms per paper`)
  ok(minClass >= 30, `classmcq: class-style questions are most of the paper for a new student (fewest: ${minClass} of 50)`)
  ok(maxGen <= 10, `classmcq: generated questions stay a small share (most: ${maxGen} of 50)`)
  ok(inUnitOrder === 0, 'classmcq: the units are mixed in the order of the paper, not grouped')
  ok(papers.size === 60, `classmcq: different seeds give different papers (${papers.size} of 60)`)
  // every topic of a unit comes up before any topic gets a third question (Unit 4 has 4 questions for 9 topics: four different topics)
  { const ex = Engine.buildExam(cfg, Engine.emptyState(), 5), n = {}; ex.items.forEach(it => { n[it.topic] = (n[it.topic] || 0) + 1 })
    ok(new Set(ex.items.filter(i => i.unit === 4).map(i => i.topic)).size === 4 && Math.max(...Object.values(n)) <= 4 && Object.keys(n).length >= 38, `classmcq: spread over the topics (${Object.keys(n).length} topics, at most ${Math.max(...Object.values(n))} on one)`) }
  // deterministic for a seed and a state, with or without history; the state is not changed by building
  const before = JSON.stringify(state)
  ok(JSON.stringify(Engine.buildExam(cfg, Engine.emptyState(), 77)) === JSON.stringify(Engine.buildExam(cfg, Engine.emptyState(), 77)), 'classmcq: same seed and state give the same paper')
  ok(JSON.stringify(Engine.buildExam(cfg, state, 78)) === JSON.stringify(Engine.buildExam(cfg, JSON.parse(before), 78)) && JSON.stringify(state) === before, 'classmcq: the same holds with recorded history, and building leaves the state alone')
  ok(JSON.stringify(Engine.buildExam({ kind: 'classmcq' }, Engine.emptyState(), 77).items) === JSON.stringify(Engine.buildExam(cfg, Engine.emptyState(), 77).items), 'classmcq: the kind alone gives the mix, the class style and the length')
  // retakes: with the answers recorded, the next paper changes most questions and keeps the mix
  const sv = Engine.emptyState(), rr = Engine.rng(9)
  let last = null
  for (let k = 1; k <= 4; k++) {
    const ex = Engine.buildExam(cfg, sv, 300 + k), ids = checkExam(ex, cfg, 'classmcq retake ' + k)
    ok(perUnit(ex) === WANT, `classmcq retake ${k}: units ${perUnit(ex)}`)
    ok(strays(ex).filter(it => !sv.seen[it.id]).every(it => B.byTopic[it.topic].filter(q => q.style === 'class' && !q.set && !ids.includes(q.id)).every(q => sv.seen[q.id])), `classmcq retake ${k}: a new AP-style question only where the topic's class-style ones are used up`)
    const again = last ? ids.filter(id => last.has(id)).length : 0
    if (last) ok(again <= 10, `classmcq retake ${k}: ${again} of 50 questions repeated from the paper just before`)
    console.log(`classmcq paper ${k} of one student: ${classIn(ex)} class-style, ${ex.items.filter(i => i.gen).length} generated, repeats from the paper before: ${again}`)
    last = new Set(ids)
    const s = answer(ex, skill, rr), res = Engine.score(s), entry = Engine.record(sv, s, res, Date.UTC(2026, 11, 14 + k, 12))
    ok(entry.kind === 'classmcq' && entry.n === 50 && entry.units.length === 6 && entry.units.map(u => u[2]).join('/') === WANT && Number.isFinite(entry.pct), `classmcq retake ${k}: the history entry has the 50 questions unit by unit`)
  }
  // "Different questions": config.avoid keeps the questions of the paper drawn before out of the next one, although none was answered
  const d1 = Engine.buildExam(cfg, Engine.emptyState(), 41), drawn = d1.items.filter(i => !i.gen).map(i => i.id)
  const d2 = Engine.buildExam({ ...cfg, avoid: drawn }, Engine.emptyState(), 42), d3 = Engine.buildExam(cfg, Engine.emptyState(), 42)
  const rep = ex => ex.items.filter(it => drawn.includes(it.id)).length
  ok(perUnit(d2) === WANT && rep(d2) <= 3 && rep(d3) > rep(d2), `classmcq avoid: ${rep(d2)} questions repeated with avoid, ${rep(d3)} without`)
  checkExam(d2, cfg, 'classmcq avoid')
  // config.unitMix overrides the mix (units with no number are left out; the constant is not changed)
  const small = Engine.buildExam({ kind: 'classmcq', unitMix: { 5: 10, 6: 5 } }, Engine.emptyState(), 3)
  ok(small.items.length === 15 && perUnit(small) === '0/0/0/0/10/5' && strays(small).length === 0, `classmcq unitMix override: ${small.items.length} questions, units ${perUnit(small)}`)
  checkExam(small, { nMcq: 15, units: [5, 6] }, 'classmcq unitMix override')
  const other = Engine.buildExam({ kind: 'custom', unitMix: { 1: 3, 2: 3, 3: 0, 12: 4 }, nMcq: 99 }, Engine.emptyState(), 3)
  ok(other.items.length === 6 && perUnit(other) === '3/3/0/0/0/0', `unitMix on another kind of test: ${other.items.length} questions, units ${perUnit(other)}`)
  ok(units.map(u => Engine.CLASS_FINAL_MIX[u]).join('/') === WANT, 'an override leaves Engine.CLASS_FINAL_MIX as it is')
  ok(Engine.buildExam({ kind: 'custom', units, nMcq: 20 }, Engine.emptyState(), 3).items.length === 20, 'tests without a unit mix are built as before')

  // ---- SYNTHETIC shared-answer-list sets: one in every unit, in a second Engine instance ----
  const LIST = ['H<sub>2</sub>O', 'NH<sub>3</sub>', 'CH<sub>4</sub>', 'CO<sub>2</sub>']
  const fakeQ = (id, unit, topic, set, answer, extra = {}) => ({ id, topic, skill: 'concept', difficulty: 1, set, stem: '<p>Has a property that only one of the four has (synthetic ' + id + ')</p>', choices: LIST.slice(), ordered: true, answer,
    solution: '<p>Synthetic.</p>', rationales: LIST.map((c, k) => (k === answer ? 'Correct. ' : 'Not this one. ') + c), takeaway: 'Synthetic question.', unit, packet: 'syn' + unit, style: 'class', ...extra })
  const syn = { mcq: [], sets: [] }, synSets = {}
  units.forEach(u => {
    const tp = data.topics.topics.filter(t => t.unit === u).map(t => t.id), sid = `syn${u}:s1`
    // Unit 1: two of the three on one topic; Unit 6: two on 6.4, the topic with the unit-conversion guarantee
    const three = u === 6 ? ['6.4', '6.4', '6.6'] : u === 1 ? [tp[0], tp[0], tp[1]] : [tp[0], tp[1], tp[2]]
    syn.sets.push({ id: sid, intro: '<p>The next three questions use the same four answer choices. A choice may be the answer to one, more than one or none of them.</p>' })
    synSets[u] = three.map((t, i) => { const q = fakeQ(`syn${u}-0${i + 1}`, u, t, sid, i === 2 ? 0 : i); syn.mcq.push(q); return q.id })
  })
  // two look-alikes that are NOT shared answer lists: the same choices in another order, and one question without "ordered"
  syn.sets.push({ id: 'synx:s1', intro: '<p>Synthetic set with the list in two orders.</p>' }, { id: 'synx:s2', intro: '<p>Synthetic set with one question that may be shuffled.</p>' })
  syn.mcq.push(fakeQ('synx-01', 2, '2.1', 'synx:s1', 0), fakeQ('synx-02', 2, '2.1', 'synx:s1', 1, { choices: LIST.slice().reverse() }),
    fakeQ('synx-03', 2, '2.2', 'synx:s2', 0), Object.assign(fakeQ('synx-04', 2, '2.2', 'synx:s2', 1), { ordered: undefined }))
  const c2 = { console, Date, Math }
  c2.globalThis = c2
  vm.createContext(c2)
  for (const f of siteFiles) vm.runInContext(fs.readFileSync(path.join(ROOT, 'site', f), 'utf8'), c2, { filename: f })
  const E2 = c2.Engine, B2 = E2.init({ ...data, mcq: data.mcq.concat(syn.mcq), sets: data.sets.concat(syn.sets) })
  ok(units.every(u => E2.sharedList(`syn${u}:s1`)), 'sharedList: three questions with the same four choices in the same order, each "ordered"')
  ok(!E2.sharedList('synx:s1') && !E2.sharedList('synx:s2') && !E2.sharedList('nope') && data.sets.filter(s => E2.sharedList(s.id)).length === data.sets.filter(s => Engine.sharedList(s.id)).length, 'sharedList: not for another order, a question that may be shuffled, or an unknown set')
  const sharedOf = ex => [...new Set(ex.items.filter(i => i.set && E2.sharedList(i.set)).map(i => i.set))]
  const shown = it => it.perm.map(k => E2.question(it).choices[k]).join(' | ')
  const allShared = Object.keys(B2.setQs).filter(s => E2.sharedList(s)), unitOfSet = s => B2.q[B2.setQs[s][0]].unit // the synthetic ones, and the bank's own once it has some
  // every question of a shared answer list in the paper: all three, side by side, in the set's order, choices in the list's order
  const sharedOk = (ex, label) => sharedOf(ex).forEach(s => {
    const at = ex.items.map((it, i) => it.set === s ? i : -1).filter(i => i >= 0), its = at.map(i => ex.items[i])
    ok(its.map(i => i.id).join() === B2.setQs[s].join() && at[at.length - 1] - at[0] === at.length - 1, `${label}: the questions of ${s} are all there, side by side and in order (${its.map(i => i.id).join(' ')} at ${at.join(',')})`)
    ok(its.every(it => it.perm.join('') === '0123' && shown(it) === E2.question(its[0]).choices.join(' | ')), `${label}: the choices of ${s} are in the same order in every question`)
  })
  let both = 0
  for (let seed = 1; seed <= 40; seed++) {
    const ex = E2.buildExam(cfg, E2.emptyState(), seed), sh = sharedOf(ex)
    checkExam(ex, cfg, 'classmcq + shared lists seed ' + seed, { E: E2 })
    ok(perUnit(ex) === WANT, `classmcq + shared lists seed ${seed}: units ${perUnit(ex)}`)
    ok(sh.length === Engine.CLASS_FINAL_SHARED && new Set(sh.map(unitOfSet)).size === sh.length, `classmcq + shared lists seed ${seed}: ${sh.length} shared answer lists (${sh.join(' ')}), each in another unit`)
    ok(sh.some(s => unitOfSet(s) === 6), `classmcq + shared lists seed ${seed}: among sets not seen yet, the unit with the most questions comes first (${sh.join(' ')})`)
    ok(strays(ex, B2).length === 0, `classmcq + shared lists seed ${seed}: class style first still holds`)
    // the synthetic Unit 6 list has two questions on 6.4: the paper still gets its generated specific-heat conversion question
    ok(ex.items.some(it => it.gen && it.topic === '6.4' && c2.Gen.get(it.gen).conv), `classmcq + shared lists seed ${seed}: the generated specific-heat conversion question is still there`)
    sharedOk(ex, 'classmcq + shared lists seed ' + seed)
    if (sh.length === 2) both++
  }
  ok(both === 40, 'classmcq: every paper has its two shared answer lists when the bank has them')
  ok(sharedOf(E2.buildExam({ ...cfg, sharedSets: 0 }, E2.emptyState(), 4)).length === 0 && sharedOf(E2.buildExam({ ...cfg, sharedSets: 1 }, E2.emptyState(), 4)).length === 1, 'config.sharedSets sets how many shared answer lists a paper has')
  { // the real bank, before or after it has shared answer lists: as many as it can give, up to two
    const real = data.sets.filter(s => Engine.sharedList(s.id)), unitsWith = new Set(real.map(s => B.q[B.setQs[s.id][0]].unit)).size
    const ex = Engine.buildExam(cfg, Engine.emptyState(), 4), got = new Set(ex.items.filter(i => i.set && Engine.sharedList(i.set)).map(i => i.set)).size
    ok(got === Math.min(Engine.CLASS_FINAL_SHARED, unitsWith), `the real bank has ${real.length} shared answer lists in ${unitsWith} units: ${got} in a paper`)
    console.log(`classmcq: the bank has ${real.length} shared answer lists; a paper takes ${got}`)
  }
  // rotation: sets not answered yet come first (one per unit in a paper), then the ones answered longest ago; a seen question
  // keeps its choice order. Enough papers for every set to come up and for the first ones to come back.
  const sr = E2.emptyState(), r3 = E2.rng(11)
  const lastDay = s => Math.max(...B2.setQs[s].map(id => (sr.seen[id] && sr.seen[id].last) || 0)) // 0: not answered yet
  let cameBack = 0
  for (let k = 1; k <= allShared.length + 2; k++) {
    const newUnits = new Set(allShared.filter(s => !lastDay(s)).map(unitOfSet)).size, oldest = Math.min(...allShared.map(lastDay))
    const ex = E2.buildExam(cfg, sr, 500 + k), sh = sharedOf(ex)
    checkExam(ex, cfg, 'shared lists paper ' + k, { E: E2 }); sharedOk(ex, 'shared lists paper ' + k)
    ok(sh.length === 2 && sh.filter(s => !lastDay(s)).length === Math.min(2, newUnits), `shared lists paper ${k}: ${sh.filter(s => !lastDay(s)).length} sets not answered before (${sh.join(' ')}), with ${newUnits} units that still had one`)
    if (!newUnits) { cameBack++; ok(sh.some(s => lastDay(s) === oldest), `shared lists paper ${k}: the set answered longest ago comes back (${sh.join(' ')})`) }
    const s = { ...ex, id: 'sh' + k, answers: {}, times: {}, frqScore: {} }
    ex.items.forEach((it, i) => { s.answers[i] = r3() < 0.6 ? E2.keyPos(it) : (E2.keyPos(it) + 1) % 4 })
    E2.record(sr, s, E2.score(s), Date.UTC(2026, 11, 14 + k, 12))
  }
  ok(allShared.every(s => lastDay(s) > 0) && cameBack >= 1, `shared lists: every one of the ${allShared.length} sets comes up, then the first ones come back`)
  // "Different questions" moves on to other shared answer lists too
  const a1 = E2.buildExam(cfg, E2.emptyState(), 61), a2 = E2.buildExam({ ...cfg, avoid: a1.items.filter(i => !i.gen).map(i => i.id) }, E2.emptyState(), 62)
  ok(sharedOf(a2).length === 2 && sharedOf(a2).every(s => !sharedOf(a1).includes(s)), `shared lists: "Different questions" draws other sets (${sharedOf(a1).join(' ')} then ${sharedOf(a2).join(' ')})`)
  // nothing else reorders the list once the questions have been answered: a retry (Second chance), a repeat in adaptive
  // practice (itemFor with shuffle), one question at a time (pickOne), a saved question (packItem / unpackItem)
  const ids6 = synSets[6], miss = E2.buildExam({ kind: 'retry', ids: [ids6[1], data.mcq.find(q => !q.set && !q.ordered).id, ids6[0], ids6[2]] }, sr, 7)
  ok(miss.items.filter(it => it.set === 'syn6:s1').length === 3 && miss.items.filter(it => it.set === 'syn6:s1').every(it => it.perm.join('') === '0123' && shown(it) === LIST.join(' | ')), 'shared lists: a retry keeps the set and the order of the list')
  checkExam(miss, {}, 'shared lists retry', { E: E2, singles: true })
  ok(sr.seen[ids6[0]].n >= 1 && [1, 2, 3, 4, 5].every(() => E2.itemFor(ids6[0], sr, { shuffle: true }).perm.join('') === '0123') && E2.itemFor(ids6[0], sr, {}).set === 'syn6:s1', 'shared lists: a repeat in adaptive practice keeps the order of the list and its set')
  let one = null
  for (let i = 0; i < 80 && !one; i++) { const it = E2.pickOne(sr, { topic: '6.6', level: 1, allowSets: true, allowGen: false, preferUnseen: false, seed: i }); if (it && it.set === 'syn6:s1') one = it }
  ok(one && one.perm.join('') === '0123' && E2.unpackItem(JSON.parse(JSON.stringify(E2.packItem(one))), sr).perm.join('') === '0123' && E2.unpackItem(E2.packItem(one), sr).set === 'syn6:s1', 'shared lists: one question at a time keeps the order of the list and its set, also after saving')
  // a follow-up quiz takes a set whole or not at all (also a shared answer list)
  for (let seed = 1; seed <= 30; seed++) { const fq = E2.buildExam({ kind: 'followup', focus: { '6.4': 3, '6.6': 2, '6.5': 1 }, mode: 'study', timed: false }, E2.emptyState(), seed); checkExam(fq, {}, 'follow-up with shared lists seed ' + seed, { E: E2 }); sharedOk(fq, 'follow-up seed ' + seed) }

  // ---- after review, on the real bank and its own shared answer lists ----
  const realLists = data.sets.filter(s => Engine.sharedList(s.id)).map(s => s.id), listsOf = ex => [...new Set(ex.items.filter(i => i.set && Engine.sharedList(i.set)).map(i => i.set))]
  // the AP-format finals take no shared answer list (the AP exam has no such form); the class-style papers do
  { let inAp = 0, inClass = 0
    for (let seed = 1; seed <= 40; seed++) {
      inAp += listsOf(Engine.buildExam(full, Engine.emptyState(), seed)).length + listsOf(Engine.buildExam({ kind: 'half', units, nMcq: 30, long: 1, short: 2 }, Engine.emptyState(), seed)).length
      inClass += listsOf(Engine.buildExam(cfg, Engine.emptyState(), seed)).length
    }
    ok(inAp === 0 && (!realLists.length || inClass > 0), `shared answer lists stay out of the full and half AP-format finals (${inAp} in 80 papers; ${inClass} in 40 class-style MCQ finals)`) }
  if (realLists.length >= 6) {
    // three papers on ONE day (answers are dated by the day), every question answered: all six lists answered once
    const sh = Engine.emptyState(), r4 = Engine.rng(21), day = Date.UTC(2026, 11, 10, 12)
    let prev = null
    const take = seed => { prev = Engine.buildExam(cfg, sh, seed); const s = answer(prev, skill, r4); Engine.record(sh, s, Engine.score(s), day); return prev }
    for (let k = 1; k <= 3; k++) take(700 + k)
    ok(realLists.every(s => B.setQs[s].every(id => sh.seen[id] && sh.seen[id].n === 1)), 'three class-style MCQ finals answer each of the six shared answer lists once')
    // "Different questions" with history: the lists and the answered questions of the paper being replaced are passed over
    const idsOf = ex => ex.items.filter(i => !i.gen).map(i => i.id)
    let listAgain = 0
    for (let seed = 1; seed <= 20; seed++) {
      const withAvoid = Engine.buildExam({ ...cfg, avoid: idsOf(prev) }, sh, 800 + seed)
      checkExam(withAvoid, cfg, 'classmcq avoid with history seed ' + seed)
      ok(perUnit(withAvoid) === WANT && listsOf(withAvoid).length === 2, `classmcq avoid with history seed ${seed}: units ${perUnit(withAvoid)}, ${listsOf(withAvoid).length} shared answer lists`)
      if (listsOf(withAvoid).some(s => listsOf(prev).includes(s))) listAgain++
    }
    ok(listAgain === 0, `"Different questions" after three finished papers never brings back a shared answer list of the paper it replaces (${listAgain} of 20)`)
    // a fourth and a fifth paper on the same day: the lists answered fewer times come first, so the fifth does not repeat the fourth's
    const four = listsOf(take(704)), five = listsOf(Engine.buildExam(cfg, sh, 705))
    ok(four.length === 2 && five.length === 2 && !five.some(s => four.includes(s)), `papers on one day: the fifth takes other shared answer lists than the fourth (${four.join(' ')} then ${five.join(' ')})`)
    // after six papers on that day questions must come back: with the list of the paper being replaced, fewer of ITS questions do
    take(705); take(706)
    const drawnIds = idsOf(prev), rp = ex => ex.items.filter(it => drawnIds.includes(it.id)).length
    let repWith = 0, repWithout = 0
    for (let seed = 1; seed <= 20; seed++) {
      const withAvoid = Engine.buildExam({ ...cfg, avoid: drawnIds }, sh, 850 + seed)
      checkExam(withAvoid, cfg, 'classmcq avoid after six papers seed ' + seed)
      repWith += rp(withAvoid); repWithout += rp(Engine.buildExam(cfg, sh, 850 + seed))
    }
    ok(repWith < repWithout, `"Different questions" after six finished papers repeats fewer questions of the paper it replaces than a plain new paper does (${repWith} against ${repWithout} over 20 papers)`)
    // pressed again and again with nothing answered: each press moves on, and after every list has been drawn the one drawn longest ago returns
    const press = []
    let avoid = []
    for (let k = 1; k <= 5; k++) { const ex = Engine.buildExam({ ...cfg, avoid }, Engine.emptyState(), 900 + k); press.push(listsOf(ex)); avoid = avoid.concat(ex.items.filter(i => !i.gen).map(i => i.id)).slice(-150) }
    ok(press.slice(1).every((l, i) => !l.some(s => press[i].includes(s))), `"Different questions" pressed five times with nothing answered: no press repeats a shared answer list of the paper before (${press.map(l => l.join('+')).join(', ')})`)
  }
  { // a set whose "choices" are figures (four empty texts) is not a shared answer list, even when every question is "ordered"
    const c3 = { console, Date, Math }
    c3.globalThis = c3
    vm.createContext(c3)
    for (const f of siteFiles) vm.runInContext(fs.readFileSync(path.join(ROOT, 'site', f), 'utf8'), c3, { filename: f })
    const figs = [fakeQ('synf-01', 2, '2.1', 'synf:s1', 0, { choices: ['', '', '', ''] }), fakeQ('synf-02', 2, '2.2', 'synf:s1', 1, { choices: ['', '', '', ''] })]
    c3.Engine.init({ ...data, mcq: data.mcq.concat(figs), sets: data.sets.concat([{ id: 'synf:s1', intro: '<p>Synthetic set with figures as choices.</p>' }]) })
    ok(!c3.Engine.sharedList('synf:s1') && realLists.every(s => c3.Engine.sharedList(s)), 'sharedList: a set with figures as the choices is not a shared answer list')
  }
}
// 15. Units 1–9: the course scope, the Full AP exam (preset 'ap') and the most-tested Unit 7–9 topics
{
  const all = B.units.map(u => u.unit)
  ok(all.length === 9 && B.topics.length === 91 && all.join() === '1,2,3,4,5,6,7,8,9', 'topics.json has Units 1–9 and 91 topics (' + all.join() + ', ' + B.topics.length + ')')
  ok(Engine.allUnits().join() === all.join() && Engine.SEMESTER_UNITS.join() === '1,2,3,4,5,6', 'allUnits comes from the data; the semester is Units 1–6')
  // course scope: 'semester' (Units 1–6) unless 'full' is saved; old saves and unknown values are the semester
  const st = Engine.emptyState()
  ok(Engine.courseScope(st) === 'semester' && Engine.courseUnits(st).join() === '1,2,3,4,5,6' && Engine.courseScope(null) === 'semester' && Engine.courseScope({ prefs: { courseScope: 'nope' } }) === 'semester', 'the default course scope is the semester, Units 1–6 (also for old saves and unknown values)')
  st.prefs.courseScope = 'full'
  ok(Engine.courseScope(st) === 'full' && Engine.courseUnits(st).join() === all.join(), 'the full course scope is every unit')
  ok(Engine.scopeLabel('semester') === 'Semester · Units 1–6' && Engine.scopeLabel('full') === 'Full course · Units 1–9', 'scope labels: ' + Engine.scopeLabel('semester') + ' / ' + Engine.scopeLabel('full'))
  ok(Engine.unitsText([3]) === 'Unit 3' && Engine.unitsText([6, 1, 2, 3, 4, 5]) === 'Units 1–6' && Engine.unitsText([1, 3, 5]) === 'Units 1, 3 and 5' && Engine.unitsText([]) === '', 'unitsText: one unit, a run, gaps, none')
  // without units, a test follows the course scope
  const qSem = Engine.buildExam({ kind: 'quick', nMcq: 15 }, Engine.emptyState(), 3), qFull = Engine.buildExam({ kind: 'quick', nMcq: 15 }, st, 3)
  ok(qSem.items.length === 15 && qSem.items.every(it => it.unit <= 6), 'a quick check without units stays in Units 1–6 by default')
  const fullHas = all.filter(u => Engine.unitCount(u) > 0)
  ok(qFull.items.length === 15 && qFull.items.every(it => fullHas.includes(it.unit)), 'a quick check in the full course draws only from units that have questions (' + [...new Set(qFull.items.map(i => i.unit))].sort().join() + ')')
  { // over many draws the full course reaches beyond Unit 6 as soon as Units 7–9 have questions
    const later = all.filter(u => u > 6 && Engine.unitCount(u) > 0), seen = new Set()
    for (let sd = 1; sd <= 30; sd++) Engine.buildExam({ kind: 'quick', nMcq: 15 }, st, 100 + sd).items.forEach(it => seen.add(it.unit))
    ok(!later.length || later.some(u => seen.has(u)), 'quick checks in the full course include Unit 7–9 questions when there are some (' + [...seen].sort().join() + ')')
  }
  // Adaptive's "all topics" follows the scope; a single unit is always offered
  ok(Engine.adaptList(Engine.emptyState(), 'all').list.length === B.topics.filter(t => t.unit <= 6).length && Engine.adaptList(st, 'all').list.length === 91, 'adaptList("all") follows the course scope')
  ok(Engine.adaptList(Engine.emptyState(), 'u8').list.every(t => B.topic[t].unit === 8) && Engine.adaptList(Engine.emptyState(), 'u8').list.length === B.topics.filter(t => t.unit === 8).length, 'adaptList("u8") gives Unit 8 whatever the scope')
  for (let sd = 1; sd <= 10; sd++) { const one = Engine.pickOne(Engine.emptyState(), { seed: sd }); ok(!!one && Engine.hasContent(one.focus || one.topic), 'pickOne without a topic never chooses one that has no questions yet') }
  // HIGH_YIELD: the most-tested Unit 7–9 topics
  ok(['7.4', '7.7', '7.9', '7.11', '8.3', '8.5', '8.9', '9.3', '9.5', '9.9', '9.11'].every(t => Engine.HIGH_YIELD.includes(t) && B.topic[t]), 'HIGH_YIELD lists 7.4, 7.7, 7.9, 7.11, 8.3, 8.5, 8.9, 9.3, 9.5, 9.9 and 9.11')

  // the Full AP exam: 60 multiple choice by the AP unit weights, 7 free response (3 long, 4 short), AP style only, no shared lists
  const P = Engine.PRESETS.ap
  ok(P && P.title === 'Full AP exam' && P.nMcq === 60 && P.long === 3 && P.short === 4 && /all nine units/.test(P.blurb) && /90 minutes/.test(P.blurb) && /105 minutes/.test(P.blurb), 'ap preset: 60 multiple choice, 3 long + 4 short, a blurb with the times')
  ok(['full', 'classmcq', 'classfrq'].every(k => /Units 1–6/.test(Engine.PRESETS[k].blurb)), 'the semester finals say Units 1–6 in their blurbs')
  const mix = Engine.apUnitMix(60), w = Engine.apWeights()
  ok(Object.values(mix).reduce((a, b) => a + b, 0) === 60 && all.every(u => mix[u] >= Math.floor(60 * w[u]) && mix[u] <= Math.ceil(60 * w[u])), 'apUnitMix: 60 in all, each unit its share rounded down or up: ' + all.map(u => 'U' + u + ' ' + mix[u]).join(' '))
  ok(all.map(u => mix[u]).join('/') === '6/6/14/5/5/5/5/9/5', 'apUnitMix from the CED midpoints (8, 8, 20, 8, 8, 8, 8, 13, 8 %), largest remainders: ' + all.map(u => mix[u]).join('/'))
  ok(Math.abs(Object.values(w).reduce((a, b) => a + b, 0) - 1) < 1e-9 && Math.abs(w[3] - 20 / 89) < 1e-9 && Math.abs(w[8] - 13 / 89) < 1e-9, 'apWeights: midpoints normalised')
  const apCfg = { kind: 'ap', title: P.title, nMcq: 60, long: 3, short: 4, units: all, mode: 'exam', timed: true }
  const apAvail = u => { let n = 0; B.topics.filter(t => t.unit === u).forEach(t => { n += (B.byTopic[t.id] || []).filter(q => q.style !== 'class').length + Gen.forTopic(t.id).length }); return n }
  for (let sd = 1; sd <= 8; sd++) {
    const ex = Engine.buildExam(apCfg, Engine.emptyState(), 300 + sd), per = {}
    ex.items.forEach(it => { per[it.unit] = (per[it.unit] || 0) + 1 })
    checkExam(ex, { units: all }, 'ap seed ' + sd)
    const total = all.reduce((t, u) => t + Math.min(apAvail(u), 99), 0)
    ok(ex.kind === 'ap' && ex.items.length === Math.min(60, total), `ap seed ${sd}: ${ex.items.length} multiple-choice questions`)
    ok(ex.items.every(it => it.gen || B.q[it.id].style !== 'class'), `ap seed ${sd}: AP-style questions only`)
    ok(!ex.items.some(it => it.set && Engine.sharedList(it.set)), `ap seed ${sd}: no shared-answer-list set`)
    const short = (ex.fill && ex.fill.short || []).map(x => x.unit)
    ok(all.every(u => short.includes(u) ? (per[u] || 0) >= ex.fill.short.find(x => x.unit === u).got : (per[u] || 0) >= mix[u]), `ap seed ${sd}: every unit with enough questions has at least its AP share: ` + all.map(u => 'U' + u + ' ' + (per[u] || 0) + '/' + mix[u]).join(' '))
    ok(all.filter(u => apAvail(u) < mix[u]).every(u => short.includes(u)), `ap seed ${sd}: a unit without enough questions is reported in exam.fill (${short.join(',') || 'none'})`)
    if (ex.fill) ok(ex.fill.filled === ex.items.length - ex.fill.short.reduce((t, x) => t + x.got, 0) - all.filter(u => !short.includes(u)).reduce((t, u) => t + mix[u], 0), `ap seed ${sd}: exam.fill.filled counts the places given to other units (${ex.fill.filled})`)
    ok(ex.minutes.mcq === 90 || ex.items.length < 60, `ap seed ${sd}: 90 minutes for Section I`)
    if (complete) {
      const longs = ex.frqs.filter(id => B.frq[id].kind === 'long').length, units = new Set(ex.frqs.map(id => B.frq[id].unit))
      ok(ex.frqs.length === 7 && longs === 3 && ex.minutes.frq === 105, `ap seed ${sd}: 7 free-response questions, 3 long, 105 minutes (${ex.frqs.length}, ${longs}, ${ex.minutes.frq})`)
      ok(ex.frqs.every(id => B.frq[id].style !== 'class'), `ap seed ${sd}: AP-style free response only`)
      const frqUnits = all.filter(u => data.frq.some(f => f.unit === u && f.style !== 'class'))
      ok(units.size === Math.min(7, frqUnits.length), `ap seed ${sd}: free response from ${units.size} different units`)
    }
    const res = Engine.score(answer(ex, skill, Engine.rng(sd))), resOk = res.ap >= 1 && res.ap <= 5
    ok(resOk, `ap seed ${sd}: the score has an AP estimate (${res.ap})`)
  }
  { // least-practised first: units whose free response has been practised come after the others
    const st2 = Engine.emptyState()
    data.frq.filter(f => f.unit === 3).forEach(f => { st2.frqSeen[f.id] = { n: 3, last: 1 } })
    const ex = Engine.buildExam(apCfg, st2, 77)
    const us = ex.frqs.map(id => B.frq[id].unit), frqUnits = all.filter(u => data.frq.some(f => f.unit === u && f.style !== 'class'))
    if (complete) ok(!us.includes(3) || frqUnits.every(u => us.includes(u)), 'ap: a unit whose free response was practised three times comes in only after every other unit (' + us.join() + ')')
  }
  { // graceful fill: a unit with only two questions gives its other places to the other units, and the exam says so
    const c4 = { console, Date, Math }
    c4.globalThis = c4
    vm.createContext(c4)
    for (const f of siteFiles.filter(f => !/^gen-u4/.test(f))) vm.runInContext(fs.readFileSync(path.join(ROOT, 'site', f), 'utf8'), c4, { filename: f })
    const keep4 = data.mcq.filter(q => q.unit === 4 && !q.set && q.style !== 'class').slice(0, 2).map(q => q.id)
    const E4 = c4.Engine, B4 = E4.init({ ...data, mcq: data.mcq.filter(q => q.unit !== 4 || keep4.includes(q.id)) })
    const ex = E4.buildExam({ ...apCfg }, E4.emptyState(), 5), per4 = ex.items.filter(it => it.unit === 4).length
    const s4 = ex.fill && ex.fill.short.find(x => x.unit === 4)
    ok(per4 === 2 && s4 && s4.want === mix[4] && s4.got === 2, `fill: Unit 4 gives the 2 questions it has (${per4}) and is reported short (${JSON.stringify(ex.fill && ex.fill.short)})`)
    ok(ex.items.length === Math.min(60, B4.units.reduce((t, u) => t + E4.unitCount(u.unit, 'ap'), 0)) && ex.fill.filled >= mix[4] - 2, `fill: the paper still has ${ex.items.length} questions, ${ex.fill && ex.fill.filled} places given to other units`)
    checkExam(ex, { units: all }, 'ap with a short unit', { E: E4 })
  }
  { // a unit with no questions at all (Units 7–9 while they are written): unit counts, hasContent and quotas cope
    ok(all.every(u => Engine.unitCount(u) >= 0) && all.filter(u => u <= 6).every(u => Engine.unitCount(u) > 20), 'unitCount is a number for every unit, and Units 1–6 have their questions')
    const empty = all.filter(u => !Engine.unitCount(u))
    for (const u of empty) {
      const ex = Engine.buildExam({ kind: 'unit', units: [u], nMcq: 15, short: 1 }, Engine.emptyState(), 9)
      ok(ex.items.length === 0, `a quiz on Unit ${u}, which has no questions yet, comes back empty (the app says so) rather than failing`)
    }
    const cls = Engine.buildExam({ kind: 'class', style: 'class', classUnit: 9, units: all, nMcq: 23 }, Engine.emptyState(), 4)
    ok(cls.items.length === 23 && cls.items.every(it => it.unit <= 9), 'a class-style test focused on Unit 9 still builds 23 questions (review from earlier units fills in while Unit 9 is written)')
  }
}
const an = Engine.analyze(state, null)
console.log('unit mastery: ' + an.units.map(u => `U${u.unit} ${u.mastery === null ? '-' : (u.mastery * 100).toFixed(0) + '%'}`).join('  '))
console.log(fails ? `\n${fails} check(s) FAILED` : '\nAll engine checks passed.')
process.exit(fails ? 1 : 0)
