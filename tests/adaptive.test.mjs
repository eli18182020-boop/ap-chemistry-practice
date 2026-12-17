// Logic tests for the Adaptive tab's DOM-free helpers (site/adaptive.js, App.Adaptive): node tests/adaptive.test.mjs
// The helpers sit on top of the Engine's adaptive functions (tested in engine.test.mjs §11); these checks follow a student through the tab.
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ctx = { console, Date, Math }
ctx.globalThis = ctx
vm.createContext(ctx)
const siteFiles = ['ref.js', 'gen.js', ...fs.readdirSync(path.join(ROOT, 'site')).filter(f => /^gen-u\d[a-z]?\.js$/.test(f)).sort(), 'engine.js', 'adaptive.js']
for (const f of siteFiles) vm.runInContext(fs.readFileSync(path.join(ROOT, 'site', f), 'utf8'), ctx, { filename: f })
const { Engine, Gen, App } = ctx
const Ad = App.Adaptive
const data = Object.fromEntries(['topics', 'mcq', 'sets', 'frq', 'notes'].map(k => [k, JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data', k + '.json'), 'utf8'))]))
const B = Engine.init(data)
let fails = 0, checks = 0
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.log('  FAIL: ' + msg) } }
const wrong = it => (Engine.keyPos(it) + 1) % 4
let seed = 1
/** One step in the tab: pick the next question (as the view does) and answer it right or wrong. */
function step (st, list, right) {
  const r = Ad.next(st, list, { seed: seed++ })
  if (r.kind === 'done') return { r }
  const it = Ad.setCur(st, r)
  const reuse = st.adaptive.cur.reuse
  const out = Ad.answer(st, it, right ? Engine.keyPos(it) : wrong(it), { list })
  return { r, it, out, reuse }
}
function fresh () { const st = Engine.emptyState(); st.kept = []; return st }

// 1. scopes and addresses
ok(Ad.scopeFor({ topic: '6.4' }, 'all') === '6.4' && Ad.scopeFor({ unit: 3 }, '6.4') === 'u3', 'the address chooses the scope (#adaptive-6.4, #adaptive-u3)')
ok(Ad.scopeFor({}, 'weak') === 'weak' && Ad.scopeFor({ unknown: 'zz' }, 'u2') === 'u2' && Ad.scopeFor({}, '9.99') === 'all' && Ad.scopeFor({}, undefined) === 'all', 'without one, the saved scope is used when it still exists')
ok(Ad.hashFor('all') === 'adaptive' && Ad.hashFor('weak') === 'adaptive' && Ad.hashFor('u4') === 'adaptive-u4' && Ad.hashFor('5.3') === 'adaptive-5.3', 'each scope has an address')
ok(Ad.guideFor('u2') === 'guide-u2' && Ad.guideFor('6.4') === 'guide-6.4' && Ad.guideFor('all') === 'guide', 'the completion card links to the matching study-guide page')
// Units 7–9 may still be partly written: Units 1–6 must be complete; a later topic without questions just has none yet
ok(B.topics.filter(t => t.unit <= 6).every(t => Ad.hasQuestions(t.id)) && !Ad.hasQuestions('9.99'), 'every Units 1–6 topic has something to ask')
ok(B.topics.every(t => Ad.hasQuestions(t.id) === Engine.hasContent(t.id)), 'hasQuestions agrees with Engine.hasContent for every topic of Units 1–9')

// 2. feedback wording, one case each
const fb = (res, o) => Ad.feedback(Object.assign({ topic: '6.4', need: 3, repeat: false, cleared: false, justMastered: false, mastered: false, owed: false }, res), o).text
ok(/^Incorrect\. This topic goes back to zero in a row, and this question will come back after three more questions\./.test(fb({ ok: false, streak: 0 })), 'wrong: back to zero, comes back after three more')
ok(/with new numbers/.test(fb({ ok: false, streak: 0 }, { gen: true })) && /^You asked to see the answer/.test(fb({ ok: false, streak: 0 }, { shown: true })), 'wrong on a generated question says new numbers; "show me" counts as a miss')
ok(/no longer mastered/.test(fb({ ok: false, streak: 0 }, { was: true })), 'a miss on a mastered topic says it reopens')
ok(fb({ ok: true, streak: 1 }) === 'Correct. That is 1 in a row on this topic, with 2 more to master it.', 'right: the streak and how many more')
ok(fb({ ok: true, streak: 3, justMastered: true, mastered: true }) === 'Correct. That is 3 in a row, so topic 6.4 is now mastered.', 'right: just mastered')
ok(fb({ ok: true, streak: 4, mastered: true }) === 'Correct. Topic 6.4 stays mastered.', 'right on a mastered topic (keep practising)')
ok(/To master topic 6\.4, you also need to get right the question you missed in it/.test(fb({ ok: true, streak: 3 }, { owed: 1 })), 'right with 3 in a row but a miss still owed')
ok(/^Correct\. This question is now off your repeat list\. Repeats do not count toward the 3 in a row\.$/.test(fb({ ok: true, streak: 1, repeat: true, cleared: true })), 'repeat cleared')
ok(/^Correct\. This question will come back once more later/.test(fb({ ok: true, streak: 0, repeat: true })), 'repeat right the first time: one more check later')
ok(/You already had 3 in a row, so topic 6\.4 is now mastered\.$/.test(fb({ ok: true, streak: 3, repeat: true, cleared: true, justMastered: true, mastered: true })), 'repeat right finishing the topic')

// 3. one topic: right, right, wrong, the miss comes back, mastery, completion
{
  const st = fresh(), list = ['6.4'], A = st.adaptive
  let s = step(st, list, true)
  ok(s.r.kind === 'fresh' && s.out.res.streak === 1 && A.cur.chk === Engine.keyPos(s.it) && /1 in a row/.test(A.cur.fb.text), 'a right answer starts the streak and keeps the feedback with the question')
  ok(A.last.t === '6.4' && A.n === 1 && st.history.length === 0 && Object.keys(st.seen).length === 1 && st.topics[s.it.topic].a === 1, 'the answer counts in seen questions and topic statistics, with no history entry')
  s = step(st, list, true)
  ok(s.out.res.streak === 2 && A.tp['6.4'].level === 3, 'two right: streak 2, level up')
  // a wrong answer: force a generated question so the new-numbers rule is exercised
  const gq = Engine.pickOne(st, { topic: '6.4', exclude: A.tp['6.4'].askedIds, genShare: 1, seed: 99 })
  ok(!!gq.gen, 'topic 6.4 has generated questions')
  A.cur = { it: Engine.packItem(gq), qn: A.n + 1, pick: null, x: {} }
  const w = Ad.answer(st, gq, wrong(gq), { list })
  ok(!w.res.ok && w.res.streak === 0 && /new numbers/.test(w.fb.text), 'a miss resets the streak; the feedback says a question like it comes back with new numbers')
  ok(A.miss.length === 1 && A.miss[0].id === 'g.' + gq.gen && A.miss[0].dueAt === A.n + 3 && A.last.id === 'g.' + gq.gen, 'the missed generated question is queued as its generator (new numbers), 3 answers later')
  let back = null, k = 0
  while (!back && k++ < 6) { s = step(st, list, true); if (s.r.kind === 'repeat') back = s }
  ok(back && back.it.repeat === 'g.' + gq.gen && back.it.gen === gq.gen && back.it.seed !== gq.seed, 'the miss comes back as a repeat of the same generator with new numbers')
  ok(back && back.out.res.repeat && (back.out.res.cleared ? back.out.res.justMastered && !A.miss.length : A.miss[0].stage === 1),
    'right the first time back: one more check later (stage 1), or cleared when it was the last thing owed and the topic is now mastered')
  let guard = 0
  while (!A.tp['6.4'].mastered && guard++ < 20) step(st, list, true)
  ok(A.tp['6.4'].mastered, 'three right in a row with nothing owed masters the topic')
  guard = 0
  let r
  while ((r = step(st, list, true)).r.kind !== 'done' && guard++ < 20) {}
  ok(r.r.kind === 'done' && !A.miss.length && r.r.emptyTopics.length === 0, 'once mastered and every repeat is cleared, the set is done')
  ok(Ad.masteredIn(st, list) === 1, 'the stats count the mastered topic')
  A.free = true
  s = step(st, list, false)
  ok(s.r.kind === 'fresh' && !A.tp['6.4'].mastered && /no longer mastered/.test(s.out.fb.text), 'keep practising: a miss reopens a mastered topic')
}

// 4. a question missed in a test comes back once and one right answer clears it
{
  const st = fresh(), q = B.byTopic['3.4'].find(x => !x.set)
  st.seen[q.id] = { n: 1, c: 0, last: 20000, lastOk: false }
  Engine.adaptSync(st)
  const list = ['3.4']
  ok(st.adaptive.miss.some(e => e.id === q.id && e.src === 't' && e.stage === 1), 'a test miss joins the repeat list')
  let back = null, k = 0
  while (!back && k++ < 4) { const s = step(st, list, true); if (s.r.kind === 'repeat') back = s }
  ok(back && back.it.id === q.id && back.out.res.cleared && !st.adaptive.miss.some(e => e.id === q.id), 'it comes back and one right answer clears it')
  ok(/off your repeat list/.test(back.out.fb.text), 'the feedback says it is off the repeat list')
}

// 5. a missed generated question when its generator is already queued from a test: one entry, not two
{
  const st = fresh(), d = Gen.forTopic('6.4')[0]
  st.seen['g.' + d.id] = { n: 1, c: 0, last: 20000, lastOk: false }
  Engine.adaptSync(st)
  const it = Engine.itemFor('g.' + d.id + '.12345', st)
  st.adaptive.cur = { it: Engine.packItem(it), qn: 1 }
  Ad.answer(st, it, wrong(it), { list: ['6.4'] })
  const es = st.adaptive.miss.filter(e => e.id === 'g.' + d.id || e.id === it.id)
  ok(es.length === 1 && es[0].id === 'g.' + d.id && es[0].stage === 0 && !es[0].src, 'the generator stays queued once, now as a miss made here')
}

// 6. restoring the question on screen after a reload
{
  const st = fresh(), list = ['5.2']
  const r = Ad.next(st, list, { seed: 7 }), it = Ad.setCur(st, r)
  ok(Ad.restore(st, list).id === it.id, 'an unanswered question in scope comes back after a reload')
  ok(Ad.restore(st, ['1.1']) === null && !st.adaptive.cur, 'an unanswered question outside a new scope is dropped')
  Ad.setCur(st, r); Ad.answer(st, it, Engine.keyPos(it), { list })
  const back = Ad.restore(st, ['1.1'])
  ok(back && back.id === it.id && st.adaptive.cur.chk === Engine.keyPos(it), 'a checked question stays (with its feedback) until Next')
  const q = B.byTopic['5.2'].find(x => !x.set && !st.seen[x.id])
  st.adaptive.cur = { it: Engine.packItem(Engine.itemFor(q.id, st)), qn: 3 }
  st.seen[q.id] = { n: 1, c: 0, last: 20000, lastOk: false }; Engine.adaptSync(st)
  const rp = Ad.restore(st, list)
  ok(rp && rp.repeat === q.id && st.adaptive.cur.it.repeat === q.id, 'a question missed in a test while it was on screen becomes a repeat')
  st.seen[q.id].lastOk = true; Engine.adaptSync(st)
  ok(Ad.restore(st, list) === null, 'a repeat that was answered right elsewhere in the meantime is dropped')
  st.adaptive.cur = { it: { id: 'nope-01', perm: [0, 1, 2, 3] }, qn: 1 }
  ok(Ad.restore(st, list) === null, 'a question that left the bank is dropped')
}

// 7. a topic with no questions is never counted as mastered
{
  const st = fresh()
  const r = Ad.next(st, ['9.99'])
  ok(r.kind === 'done' && r.emptyTopics.join() === '9.99' && Ad.masteredIn(st, ['9.99']) === 0, 'an empty topic gives the completion state without mastery')
  const r2 = Ad.next(st, ['9.99', '1.1'], { seed: 3 })
  ok(r2.kind !== 'done' && (r2.item.focus || r2.item.topic) === '1.1', 'the other topics in the set are still asked')
}

// 8. topics with no generator reuse the questions seen longest ago, and say so
{
  const st = fresh(), list = ['3.6'], t = '3.6'
  ok(Gen.forTopic(t).length === 0, '3.6 has no generator')
  let reused = 0, n = 0, firstReuse = 0
  st.adaptive.free = true // keep practising, so the topic never runs out of turns
  for (let i = 0; i < 16; i++) {
    const s = step(st, list, i % 5 !== 1)
    if (s.r.kind === 'done') break
    n++
    if (s.reuse === 2) { reused++; firstReuse = firstReuse || n; ok(s.r.kind === 'fresh' && st.seen[s.it.id].n >= 2, 'a reused question is one answered before') }
  }
  ok(reused > 0, `a topic with few questions reuses questions and marks them (${reused} of ${n}, first at ${firstReuse})`)
  const own = B.byTopic[t].length
  ok(firstReuse > own, `nothing is reused while the topic still has unseen questions (${own} of its own)`)
  let more = 0
  while (!st.adaptive.tp[t].mastered && more++ < 12) step(st, list, true)
  ok(st.adaptive.tp[t].mastered && st.adaptive.tp[t].streak >= 3, `mastery still needs three in a row, and comes (${more} more answers)`)
}

// 9. the board and the weak count
{
  const st = fresh()
  ok(Ad.weakCount(st) === 0, 'no weak topics before any answers')
  const q = B.byTopic['2.1'].find(x => !x.set)
  st.seen[q.id] = { n: 1, c: 0, last: 20000, lastOk: false }
  Engine.adaptSync(st)
  ok(Ad.weakCount(st) === 1, 'a wrong latest answer makes a weak topic')
  const rows = Ad.board(st, Engine.adaptList(st, 'u2').list)
  ok(rows.length === 1 && rows[0].unit === 2 && rows[0].rows.length === B.topics.filter(t => t.unit === 2).length, 'the board groups the topics in scope by unit')
  const r21 = rows[0].rows.find(r => r.id === '2.1')
  ok(r21.wait === 1 && r21.owed === 1 && r21.streak === 0 && !r21.mastered && r21.n === 0, 'a board row shows the missed question waiting')
  ok(Ad.board(st, ['6.4', '1.1']).map(u => u.unit).join() === '1,6', 'units come in course order')
}

// 10. a realistic run over every topic: the saved record stays small and consistent
{
  const st = fresh(), list = B.topics.map(t => t.id), rr = Engine.rng(5)
  for (let i = 0; i < 300; i++) { const s = step(st, list, rr() < 0.75); if (s.r.kind === 'done') break }
  const A = st.adaptive
  ok(A.n === 300 && st.history.length === 0, '300 answers recorded with no history entries')
  ok(A.miss.every(e => typeof e.id === 'string' && Engine.seenTopic(Engine.seenKey(e.id))), 'every queued question still exists')
  ok(!A.miss.some(e => /^g\.[^.]+\.\d+$/.test(e.id)), 'missed generated questions are queued by generator (new numbers each time)')
  ok(new Set(A.miss.map(e => e.id)).size === A.miss.length, 'no question is queued twice')
  const kb = JSON.stringify(A).length / 1024
  console.log(`adaptive record after 300 answers: ${kb.toFixed(1)} KB, ${A.miss.length} queued, ${Ad.masteredIn(st, list)} topics mastered`)
  ok(kb < 16, 'the adaptive record stays small')
}

// 11. the Engine queues at most 40 misses: a topic is still never mastered while a question missed in it is wrong
{
  const st = fresh(), cap = Engine.ADAPT.missCap
  const others = Object.keys(B.q).filter(id => B.q[id].topic !== '6.4' && B.q[id].topic !== '3.4').slice(0, cap + 5)
  const miss64 = B.byTopic['6.4'].find(x => !x.set).id, miss34 = B.byTopic['3.4'].find(x => !x.set).id
  others.concat([miss64, miss34]).forEach(id => { st.seen[id] = { n: 1, c: 0, last: 20000, lastOk: false } })
  Engine.adaptSync(st)
  ok(st.adaptive.miss.length === cap && !st.adaptive.miss.some(e => e.id === miss64), 'with more misses than the cap, some test misses are not queued by the Engine')
  ok(Ad.unqueued(st, '6.4').join() === miss64, 'unqueued lists the missed 6.4 question that is not in the repeat list')
  // without the top-up (as before the fix), three right answers would master 6.4 while miss64 is still wrong: the guard stops that
  const list = ['6.4']
  let s, k = 0
  do { s = step(st, list, true) } while (s.r.kind === 'fresh' && s.out.res.streak < 3 && k++ < 6)
  ok(s.out && s.out.res.streak >= 3 && !s.out.res.mastered && !st.adaptive.tp['6.4'].mastered, 'three right in a row do not master a topic with an unqueued test miss')
  ok(/you also need to get right the question you missed in it/.test(s.out.fb.text), 'the feedback says the missed question still has to be answered right')
  ok(st.adaptive.miss.some(e => e.id === miss64 && e.src === 't' && e.stage === 1), 'that missed question is now in the repeat list')
  ok(st.adaptive.miss.length <= cap, 'room was made by dropping a test miss of another topic (' + st.adaptive.miss.length + ' queued)')
  const back = step(st, list, true)
  ok(back.r.kind === 'repeat' && back.it.id === miss64 && back.out.res.justMastered && /now mastered/.test(back.out.fb.text), 'it comes next; one right answer clears it and masters the topic')
  // enter(): opening the tab on a scope puts that scope's missed questions in the repeat list, making room from other topics
  const st2 = fresh()
  others.concat([miss34]).forEach(id => { st2.seen[id] = { n: 1, c: 0, last: 20000, lastOk: false } })
  st2.adaptive.tp['3.4'] = { streak: 3, level: 3, lastAsked: 2, mastered: true, askedIds: [], n: 3, c: 3, best: 3 } // mastered before the test miss could be queued
  const r = Ad.enter(st2, '3.4')
  ok(r.list.join() === '3.4' && st2.adaptive.miss.some(e => e.id === miss34) && st2.adaptive.miss.length <= cap, 'opening the tab on topic 3.4 queues its test miss within the cap')
  ok(!st2.adaptive.tp['3.4'].mastered && st2.adaptive.tp['3.4'].streak === 3, 'and the topic is no longer mastered (its streak is kept)')
  const g = fresh()
  g.seen[miss64] = { n: 1, c: 0, last: 20000, lastOk: false }
  g.adaptive.tp['6.4'] = { streak: 3, level: 2, lastAsked: 1, mastered: true, askedIds: [], n: 3, c: 3, best: 3 }
  ok(Ad.guard(g, ['6.4']).join() === '6.4' && !g.adaptive.tp['6.4'].mastered && g.adaptive.miss.length === 1, 'guard un-masters a topic whose missed question is not queued, and queues it')
  ok(Ad.guard(g, ['6.4']).length === 0, 'guard changes nothing once the question is queued')
}

// 12. a damaged saved question is repaired or dropped, never shown with an answer that was not recorded
{
  const st = fresh(), list = ['1.1'], id = B.byTopic['1.1'].find(x => !x.set).id
  st.adaptive.cur = { it: { id, perm: '0123' }, qn: 1 }
  let it = Ad.restore(st, list)
  ok(it && it.perm.join() === '0,1,2,3' && st.adaptive.cur.it.perm.join() === '0,1,2,3', 'an order that is not a list falls back to the plain order (no crash)')
  st.adaptive.cur = { it: { id, perm: [0, 1, 2, 3] }, qn: 1, chk: 7, fb: { tone: 'good', text: 'x' }, pick: 9, x: null }
  it = Ad.restore(st, list)
  ok(it && st.adaptive.cur.chk === undefined && st.adaptive.cur.fb === undefined && st.adaptive.cur.pick === null && typeof st.adaptive.cur.x === 'object', 'an impossible checked answer, choice or cross-outs are cleared')
  st.adaptive.cur = 'junk'
  ok(Ad.restore(st, list) === null && st.adaptive.cur === undefined, 'a record that is not an object is dropped')
}

// 13. the scope 'asked' (Topics I asked about): the topics of the questions asked in the Ask Claude tab (state.asked), same mastery rules
{
  const st = fresh()
  ok(!Ad.validScope('asked', st) && Ad.askedTopics(st).length === 0 && !Ad.validScope('asked'), 'with nothing asked yet, “asked” is not a scope (the select does not offer it)')
  ok(Ad.scopeFor({}, 'asked', st) === 'all', 'a saved “asked” scope with nothing asked falls back to every unit')
  const nl = Ad.listFor(st, 'asked')
  ok(nl.note === 'no-asked' && nl.list.length === B.topics.filter(t => t.unit <= 6).length, 'listFor(“asked”) with nothing asked: every topic in the course scope (Units 1–6 by default), with a note to explain')
  st.prefs.courseScope = 'full'
  ok(Ad.listFor(st, 'asked').list.length === B.topics.length && Ad.listFor(st, 'all').list.length === B.topics.length, 'with the full course chosen, the fallback and “all” hold every topic of Units 1–9')
  delete st.prefs.courseScope
  ok(JSON.stringify(Ad.listFor(st, 'u2')) === JSON.stringify(Engine.adaptList(st, 'u2')) && JSON.stringify(Ad.listFor(st, 'weak')) === JSON.stringify(Engine.adaptList(st, 'weak')), 'every other scope still comes from Engine.adaptList')
  Engine.noteAsked(st, ['6.4', '3.4'], 1000)
  Engine.noteAsked(st, ['6.4'], 2000)
  st.asked['9.99'] = { n: 2, last: 3000 } // a topic the bank does not have (an old save)
  ok(Ad.askedTopics(st).join() === '3.4,6.4', 'askedTopics: the asked topics the bank has, in course order (' + Ad.askedTopics(st).join(', ') + ')')
  ok(Ad.validScope('asked', st) && Ad.scopeFor({}, 'asked', st) === 'asked' && Ad.scopeFor({ topic: '5.1' }, 'asked', st) === '5.1' && Ad.scopeFor({ unit: 4 }, 'asked', st) === 'u4', 'once a topic is asked about, “asked” is a scope; an address still wins')
  ok(Ad.hashFor('asked') === 'adaptive' && Ad.guideFor('asked') === 'guide', '“asked” reopens from #adaptive and links to the whole study guide')
  const r = Ad.enter(st, 'asked'), list = r.list
  ok(list.join() === '3.4,6.4' && r.note === '', 'enter(“asked”): exactly the asked topics, no note')
  ok(Ad.board(st, list).map(u => u.unit + ':' + u.rows.map(x => x.id).join('|')).join() === '3:3.4,6:6.4', 'the board shows only the asked topics, unit by unit')
  // the same mastery rules: questions only from these topics, three right in a row masters each, a miss comes back
  let s = step(st, list, true), off = 0
  const t1 = s.it.focus || s.it.topic
  if (list.indexOf(t1) < 0) off++
  s = step(st, list, false)
  const missedTopic = s.it.focus || s.it.topic
  ok(!s.out.res.ok && st.adaptive.miss.length === 1, 'a miss in an asked topic joins the repeat list')
  let back = null, guard = 0
  while (guard++ < 80) {
    s = step(st, list, true)
    if (s.r.kind === 'done') break
    const t = s.it.focus || s.it.topic
    if (list.indexOf(t) < 0) off++
    if (s.r.kind === 'repeat' && !back) back = s
  }
  ok(off === 0, 'every question came from the asked topics')
  ok(back && (back.it.focus || back.it.topic) === missedTopic, 'the missed question came back in its topic')
  ok(s.r.kind === 'done' && list.every(t => st.adaptive.tp[t].mastered) && Ad.masteredIn(st, list) === 2 && !st.adaptive.miss.length, 'both asked topics end mastered (three in a row, nothing owed) and the set is done')
  ok(['3.4', '6.4'].every(t => st.adaptive.tp[t].best >= 3), 'mastery took three right in a row in each topic, as in every other scope')
  // a new question asked about another topic opens the scope again; Reset progress (asked emptied) drops the scope
  Engine.noteAsked(st, ['1.1'], 4000)
  const r2 = Ad.enter(st, 'asked')
  ok(r2.list.join() === '1.1,3.4,6.4' && Ad.next(st, r2.list, { seed: 7 }).kind !== 'done', 'asking about a new topic adds it, and there is something to practise again')
  st.asked = {}
  ok(!Ad.validScope('asked', st) && Ad.scopeFor({}, 'asked', st) === 'all', 'when the asked topics are cleared, the saved “asked” scope falls back to every unit')
}

console.log(fails ? `${fails} of ${checks} checks FAILED` : `All ${checks} adaptive checks passed.`)
process.exit(fails ? 1 : 0)
