// Logic tests for the course tracker (site/track.js, App.Track): node tests/track.test.mjs
// Topic statuses from synthetic practice and lessons (new, studied, practising, learned by practice and by the lesson route),
// the latest-8 window, blanks left out, Adaptive answers, free-response parts, retries, saves from before the tracker,
// unit statuses, unit quizzes and practice-test accuracy, gains after an attempt, the empty state and the speed for 91 topics.
// track.js is loaded after app.js and learn.js with a minimal document stand-in, like tests/learn.test.mjs.
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const document = { readyState: 'loading', addEventListener () {}, querySelectorAll () { return [] }, getElementById () { return null } }
const ctx = { console, Date, Math, JSON, Promise, setTimeout, clearTimeout, document, addEventListener () {}, location: { hash: '' } }
ctx.window = ctx; ctx.globalThis = ctx
vm.createContext(ctx)
const siteFiles = ['rich.js', 'ref.js', 'gen.js', ...fs.readdirSync(path.join(ROOT, 'site')).filter(f => /^gen-u\d[a-z]?\.js$/.test(f)).sort(), 'engine.js', 'store.js', 'cloud.js', 'ui.js', 'app.js', 'learn.js', 'track.js']
for (const f of siteFiles) vm.runInContext(fs.readFileSync(path.join(ROOT, 'site', f), 'utf8'), ctx, { filename: f })
const { Engine, App } = ctx
const T = App.Track
const data = Object.fromEntries(['topics', 'mcq', 'sets', 'frq', 'notes'].map(k => [k, JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data', k + '.json'), 'utf8'))]))
Engine.init(data)
const B = App.S.B = Engine.bank()
let fails = 0, checks = 0
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.log('  FAIL: ' + msg) } }
const J = x => JSON.stringify(x)
const DAY = 86400000

// helpers: a bank item for a topic (any single question not in a set), answered right or wrong
const pool = {}
data.mcq.forEach(q => { if (!q.set) (pool[q.topic] = pool[q.topic] || []).push(q) })
let k = 0
function item (topic) { const list = pool[topic]; const q = list[k++ % list.length]; return { id: q.id, topic: q.topic, unit: q.unit, perm: [0, 1, 2, 3] } }
function answer (st, topic, right, now) { const it = item(topic), q = Engine.question(it); return Engine.recordOne(st, it, right ? q.answer : (q.answer + 1) % 4, undefined, 0, now) }
function fresh () { return App.normalizeState(null) }
function track (st, lessons) { return T.compute(st, B, lessons || {}) }
const topicsOf = u => B.topics.filter(t => t.unit === u).map(t => t.id)

ok(T && typeof T.topic === 'function' && typeof T.unit === 'function' && typeof T.course === 'function', 'App.Track has topic, unit and course')
ok(J(T.LABELS) === J({ new: 'Not started', studied: 'Lesson read', practising: 'Practising', started: 'In progress', learned: 'Learned' }), 'labels for every status')

// 1. the empty state
{
  const c = track(fresh())
  ok(c.units.length === B.units.length && c.totalTopics === B.topics.length && c.learnedTopics === 0 && c.learnedUnits.length === 0, 'nothing done: no unit or topic learned')
  ok(c.units.every(u => u.status === 'new' && u.why === 'Nothing done in this unit yet' && u.quizzes.taken === 0 && u.quizzes.best === null && u.testAccuracy === null), 'every unit is not started, with no quizzes and no test accuracy')
  ok(Object.values(c.byTopic).every(t => t.status === 'new' && t.answered === 0 && t.recent === null && t.lastSeen === null && t.checks === null && t.why === 'No lesson or practice yet'), 'every topic is not started')
  ok(c.text === 'You have learned 0 of ' + B.units.length + ' units and 0 of ' + B.topics.length + ' topics.', 'summary line: ' + c.text)
  ok(T.compute({}, B, null).totalTopics === B.topics.length && T.compute(null, B, null).learnedTopics === 0, 'a missing or empty state does not break it')
}

// 2. practice alone: at least 4 answers and 80% of the latest (up to 8) right
{
  const st = fresh(), now = Date.UTC(2026, 11, 1)
  for (let i = 0; i < 3; i++) answer(st, '1.2', true, now + i)
  let t = track(st).byTopic['1.2']
  ok(t.status === 'practising' && t.answered === 3 && t.correct === 3 && t.recent === 1 && t.why === '3 of 3 right · 1 more answer needed', '3 right of 3 is practising: ' + t.why)
  ok(t.lastSeen === now + 2, 'lastSeen is the time of the latest answer')
  answer(st, '1.2', true, now + 3)
  t = track(st).byTopic['1.2']
  ok(t.status === 'learned' && t.why === '4 of 4 right', '4 right of 4 is learned: ' + t.why)
  const st2 = fresh()
  for (let i = 0; i < 8; i++) answer(st2, '1.5', i < 6)
  t = track(st2).byTopic['1.5']
  ok(t.status === 'practising' && Math.abs(t.recent - 0.75) < 1e-9 && /needs 80% of the latest right/.test(t.why), '6 of 8 (75%) is still practising: ' + t.why)
  // the window: 4 wrong, then 6 right → the latest 8 hold 2 wrong; two more right → all 8 right
  const st3 = fresh()
  for (let i = 0; i < 4; i++) answer(st3, '1.7', false)
  for (let i = 0; i < 6; i++) answer(st3, '1.7', true)
  t = track(st3).byTopic['1.7']
  ok(t.answered === 10 && t.correct === 6 && t.recentN === 8 && Math.abs(t.recent - 0.75) < 1e-9 && t.status === 'practising' && t.why.indexOf('6 of the last 8 right') === 0, 'only the latest 8 count: ' + t.why)
  answer(st3, '1.7', true); answer(st3, '1.7', true)
  t = track(st3).byTopic['1.7']
  ok(t.status === 'learned' && t.recent === 1 && t.why === '8 of the last 8 right', 'old misses fade out of the window: ' + t.why)
  // a learned topic that starts going wrong drops back to practising
  for (let i = 0; i < 3; i++) answer(st3, '1.7', false)
  ok(track(st3).byTopic['1.7'].status === 'practising', 'three new misses (5 of 8) take it back to practising')
}

// 3. blanks in a timed test are left out (they still count as misses for "What to work on")
{
  const st = fresh(), items = [item('1.3'), item('1.3'), item('1.3'), item('1.3'), item('1.3'), item('1.3')]
  const answers = {}
  items.forEach((it, i) => { if (i < 4) answers[i] = Engine.question(it).answer }) // 4 right, 2 left blank
  const s = { id: 'x1', kind: 'quick', title: 'Quick check', mode: 'exam', items, frqs: [], answers, times: {}, frqScore: {} }
  const res = Engine.score(s)
  Engine.record(st, s, res, Date.UTC(2026, 11, 2))
  const t = track(st).byTopic['1.3']
  ok(st.topics['1.3'].a === 6 && st.topics['1.3'].recent.join('') === '111100', 'the weak-topic statistics still count the blanks as misses')
  ok(t.answered === 4 && t.correct === 4 && t.recent === 1 && t.status === 'learned', 'the tracker leaves the 2 blanks out: 4 of 4 right, learned')
  ok(J(st.history[0].units) === J([[1, 4, 6, 2]]), 'the history entry keeps the blanks per unit: ' + J(st.history[0].units))
  const u1 = track(st).units[0]
  ok(Math.abs(u1.testAccuracy - 1) < 1e-9 && u1.testAnswered === 4, 'practice-test accuracy leaves blanks out too')
  // a study-mode blank is not recorded at all (as before)
  const st2 = fresh(), s2 = Object.assign({}, s, { id: 'x2', mode: 'study' })
  Engine.record(st2, s2, Engine.score(s2), 5)
  ok(st2.topics['1.3'].a === 4 && track(st2).byTopic['1.3'].answered === 4, 'study mode: blanks are not attempts either way')
}

// 4. the Adaptive tab, free response, and the other practice tabs all count
{
  const st = fresh()
  for (let i = 0; i < 4; i++) { const it = item('2.1'); it.focus = '2.1'; Engine.adaptRecord(st, it, Engine.question(it).answer) }
  ok(st.adaptive.tp['2.1'].n === 4 && track(st).byTopic['2.1'].status === 'learned', 'four right answers in the Adaptive tab make the topic learned')
  // free response: every part right counts as a right answer; part credit counts half in the recent accuracy
  const f = B.frq[Object.keys(B.frq)[0]]
  const all = {}; f.parts.forEach(p => { all[p.label] = p.rubric.map(() => true) })
  Engine.recordFrq(st, f.id, all)
  const tops = [...new Set(f.parts.map(p => p.topic))]
  const c = track(st)
  ok(tops.every(id => c.byTopic[id].answered >= 1 && c.byTopic[id].recent === 1), 'a scored free-response question counts each part as an answer on its topic')
  const st2 = fresh(), two = f.parts.find(p => p.rubric.length >= 2)
  if (two) {
    const marks = {}; marks[two.label] = two.rubric.map((r, i) => i === 0)
    Engine.recordFrq(st2, f.id, marks)
    const t = track(st2).byTopic[two.topic]
    ok(t.answered >= 1 && t.recent > 0 && t.recent < 1, 'a part with some of its points counts half: recent ' + t.recent)
  }
  const st3 = fresh(); Engine.recordFrq(st3, f.id, null)
  ok(Object.values(track(st3).byTopic).every(t => t.answered === 0), 'an unscored free-response attempt is not evidence')
}

// 5. retries count like any other answer
{
  const st = fresh(), it = item('3.4'), q = Engine.question(it)
  for (let i = 0; i < 4; i++) Engine.recordOne(st, it, (q.answer + 1) % 4) // the same question missed four times
  ok(track(st).byTopic['3.4'].status === 'practising', 'four misses: practising')
  const s = { id: 'r1', kind: 'retry', title: 'Second chance', mode: 'study', items: [it, it, it, it, it, it, it, it].map(x => Object.assign({}, x)), frqs: [], answers: { 0: q.answer, 1: q.answer, 2: q.answer, 3: q.answer, 4: q.answer, 5: q.answer, 6: q.answer, 7: q.answer }, times: {}, frqScore: {} }
  Engine.record(st, s, Engine.score(s), 9)
  const t = track(st).byTopic['3.4']
  ok(t.answered === 12 && t.correct === 8 && t.recent === 1 && t.status === 'learned', 'retried right 8 times, the latest 8 decide: learned (12 answers, 8 right)')
  ok(track(st).units.find(u => u.unit === 3).quizzes.taken === 0 && track(st).units.find(u => u.unit === 3).testAccuracy === null, 'a retry is neither a unit quiz nor a practice test')
  // "show me the answer" is a miss
  const st2 = fresh(); Engine.recordOne(st2, item('3.5'), -1)
  ok(track(st2).byTopic['3.5'].answered === 1 && track(st2).byTopic['3.5'].correct === 0, '"show me the answer" counts as a wrong answer')
}

// 6. lessons
{
  const st = fresh()
  const L = (done, right, total, answered, opened) => ({ opened: opened !== false, done, hasLesson: true, checks: { right, total, answered } })
  let c = track(st, { '4.1': L(true, 4, 5, 5), '4.2': L(false, 3, 3, 3), '4.3': L(false, 0, 4, 0), '4.4': L(false, 1, 4, 2) })
  ok(c.byTopic['4.1'].status === 'studied' && c.byTopic['4.1'].lessonDone && J(c.byTopic['4.1'].checks) === J({ right: 4, total: 5, answered: 5 }) && c.byTopic['4.1'].why === 'Lesson done, quick checks 4 of 5 · no practice yet', 'a finished lesson with no practice is "Lesson read": ' + c.byTopic['4.1'].why)
  ok(c.byTopic['4.2'].status === 'studied' && c.byTopic['4.2'].why === 'Quick checks 3 of 3 · no practice yet', 'every quick check answered counts as read: ' + c.byTopic['4.2'].why)
  ok(c.byTopic['4.3'].status === 'new' && c.byTopic['4.3'].lessonOpened && c.byTopic['4.3'].checks === null && c.byTopic['4.3'].why === 'Lesson opened, not finished', 'an opened lesson alone is not started')
  ok(c.byTopic['4.4'].status === 'new' && J(c.byTopic['4.4'].checks) === J({ right: 1, total: 4, answered: 2 }), 'some quick checks answered: not started, checks reported')
  ok(c.units.find(u => u.unit === 4).status === 'started' && c.units.find(u => u.unit === 4).lessonsDone === 1 && c.units.find(u => u.unit === 4).lessonsOpened === 4, 'lessons start a unit')
  // the lesson route: lesson done, 80%+ checks, 2+ answers with 75%+ right
  answer(st, '4.1', true); answer(st, '4.1', true)
  c = track(st, { '4.1': L(true, 4, 5, 5) })
  ok(c.byTopic['4.1'].status === 'learned' && c.byTopic['4.1'].why === 'Lesson done, quick checks 4 of 5 · 2 of 2 right', 'lesson done + checks 80% + 2 of 2 right: learned (' + c.byTopic['4.1'].why + ')')
  c = track(st, {})
  ok(c.byTopic['4.1'].status === 'practising' && /2 more answers needed/.test(c.byTopic['4.1'].why), 'the same practice without the lesson is practising: ' + c.byTopic['4.1'].why)
  c = track(st, { '4.1': L(true, 3, 5, 5) })
  ok(c.byTopic['4.1'].status === 'practising', 'quick checks under 80% do not open the lesson route')
  c = track(st, { '4.1': L(false, 5, 5, 4) })
  ok(c.byTopic['4.1'].status === 'practising', 'an unfinished lesson does not open the lesson route')
  c = track(st, { '4.1': L(true, 0, 0, 0) })
  ok(c.byTopic['4.1'].status === 'learned', 'a finished lesson without quick checks needs only the practice part')
  answer(st, '4.1', false); answer(st, '4.1', false)
  c = track(st, { '4.1': L(true, 5, 5, 5) })
  ok(c.byTopic['4.1'].status === 'practising' && /needs 75% of the latest right/.test(c.byTopic['4.1'].why), '2 of 4 right is under 75% even with the lesson: ' + c.byTopic['4.1'].why)
  const st2 = fresh(); answer(st2, '4.5', true)
  c = track(st2, { '4.5': L(true, 5, 5, 5) })
  ok(c.byTopic['4.5'].status === 'practising' && /1 more answer needed/.test(c.byTopic['4.5'].why), 'with the lesson ready, 1 answer needs 1 more: ' + c.byTopic['4.5'].why)
}

// 7. units: learned at 80% of topics; quizzes; practice-test accuracy
{
  const st = fresh(), u1 = topicsOf(1), need = Math.ceil(u1.length * 0.8)
  u1.slice(0, need - 1).forEach(id => { for (let i = 0; i < 4; i++) answer(st, id, true) })
  let u = track(st).units.find(x => x.unit === 1)
  ok(u.status === 'started' && u.learned === need - 1 && u.toLearn === 1 && /1 more to learn the unit/.test(u.why), 'one topic short of 80%: in progress (' + u.why + ')')
  for (let i = 0; i < 4; i++) answer(st, u1[need - 1], true)
  let c = track(st)
  u = c.units.find(x => x.unit === 1)
  ok(u.status === 'learned' && u.learned === need && J(c.learnedUnits) === '[1]' && c.learnedTopics === need, '80% of the topics learned: the unit is learned (' + u.why + ')')
  ok(c.text === 'You have learned 1 of ' + B.units.length + ' units and ' + need + ' of ' + B.topics.length + ' topics.', c.text)
  st.history.push({ id: 'h1', at: 1, kind: 'unit', title: 'Unit 2 quiz', n: 15, c: 9, pct: 0.6, units: [[2, 9, 15, 0]] })
  st.history.push({ id: 'h2', at: 2, kind: 'class', title: 'Unit 2 class-style test', n: 23, c: 20, pct: 20 / 23, units: [[1, 5, 6], [2, 15, 17]] })
  st.history.push({ id: 'h3', at: 3, kind: 'custom', title: 'Unit 2 test', n: 10, c: 7, pct: 0.7, units: [[2, 7, 10, 0]] })
  st.history.push({ id: 'h4', at: 4, kind: 'full', title: 'Full practice final', n: 60, c: 40, pct: 0.66, units: [[2, 6, 10, 2], [3, 5, 10, 0]] })
  st.history.push({ id: 'h5', at: 5, kind: 'half', title: 'Half-length exam', n: 30, c: 20, pct: 0.66, units: [[2, 3, 5]] }) // an entry from before the blank count
  st.history.push({ id: 'h6', at: 6, kind: 'retry', title: 'Retry: Unit 2 quiz', n: 6, c: 6, pct: 1, units: [[2, 6, 6, 0]] })
  st.history.push({ id: 'h7', at: 7, kind: 'class', title: 'Class-style test, Units 1–6', n: 23, c: 23, pct: 1, units: [[2, 4, 4, 0]] })
  c = track(st)
  const u2 = c.units.find(x => x.unit === 2)
  ok(J(u2.quizzes) === J({ taken: 3, best: 87, last: 70 }), 'unit quizzes: unit quiz, class-style test on the unit and a one-unit Build your own (' + J(u2.quizzes) + ')')
  ok(Math.abs(u2.testAccuracy - 9 / 13) < 1e-9 && u2.testAnswered === 13, 'practice-test accuracy: full and half exams, blanks left out (' + u2.testAccuracy + ')')
  ok(u2.status === 'started' && /best unit quiz 87%/.test(u2.why), 'a quiz starts the unit: ' + u2.why)
  ok(c.units.find(x => x.unit === 3).status === 'started' && c.units.find(x => x.unit === 3).testAnswered === 10, 'answers inside a practice test start a unit')
  ok(T.focusUnit({ kind: 'unit', title: 'Unit 9 quiz' }) === 9 && T.focusUnit({ kind: 'custom', title: 'Custom test' }) === 0 && T.focusUnit({ kind: 'followup', title: 'Unit 2 deep dive' }) === 0 && T.focusUnit({ kind: 'unit', title: 'x', units: [[7, 1, 2]] }) === 7, 'focusUnit')
}

// 8. a save from before the tracker's counts (no tk): a, c and recent are used
{
  const st = fresh()
  st.topics['5.1'] = { a: 5, c: 5, recent: [1, 1, 1, 1, 1], last: 20400 }
  st.topics['5.2'] = { a: 0, c: 0, recent: [1, 0.5], fa: 6, fc: 5, last: 20401 }
  const c = track(st)
  ok(c.byTopic['5.1'].status === 'learned' && c.byTopic['5.1'].answered === 5 && c.byTopic['5.1'].lastSeen === 20400 * DAY, 'an older record still counts (learned, lastSeen from its day)')
  ok(c.byTopic['5.2'].status === 'practising' && c.byTopic['5.2'].answered === 2 && c.byTopic['5.2'].correct === 1 && /75% right over 2 answers/.test(c.byTopic['5.2'].why), 'an older record with free-response parts only: ' + c.byTopic['5.2'].why)
  // the next answer starts the tracker's counts from the old record
  answer(st, '5.1', false)
  ok(st.topics['5.1'].tn === 6 && st.topics['5.1'].tc === 5 && st.topics['5.1'].tk.join('') === '111110', 'the first new answer carries the old counts over: ' + J(st.topics['5.1']))
  ok(track(st).byTopic['5.1'].status === 'learned', '5 of 6 right is still learned')
}

// 9. a unit with no questions or lessons yet, and an unknown topic
{
  App.S.state = fresh()
  const last = B.units[B.units.length - 1].unit, u = T.unit(last)
  ok(u && u.status === 'new' && u.topics === topicsOf(last).length && u.topicList.length === u.topics, 'the last unit works with no practice (' + u.topics + ' topics)')
  ok(T.topic('9.99') === null && T.unit(12) === null, 'an unknown topic or unit gives null')
  const t = T.topic('1.1')
  ok(t && t.id === '1.1' && t.unit === 1 && t.status === 'new' && 'lessonOpened' in t && 'lessonDone' in t && 'checks' in t && 'answered' in t && 'correct' in t && 'recent' in t && 'lastSeen' in t && typeof t.why === 'string', 'App.Track.topic has the agreed fields')
  const cu = T.course()
  ok(cu.units.length === B.units.length && Array.isArray(cu.learnedUnits) && cu.totalTopics === B.topics.length && typeof cu.learnedTopics === 'number', 'App.Track.course has the agreed fields')
  const un = T.unit(1)
  ok(['unit', 'status', 'topics', 'learned', 'practising', 'studied', 'lessonsDone', 'quizzes', 'testAccuracy', 'why'].every(key => key in un), 'App.Track.unit has the agreed fields')
}

// 10. gains: what an attempt made learned (the results page's tracker note)
{
  App.S.state = fresh()
  const u6 = topicsOf(6), need = Math.ceil(u6.length * 0.8)
  u6.slice(0, need - 1).forEach(id => { for (let i = 0; i < 4; i++) answer(App.S.state, id, true) })
  for (let i = 0; i < 3; i++) answer(App.S.state, u6[need - 1], true)
  const before = T.snapshot()
  ok(Object.keys(before.topics).length === need - 1 && !before.units[6], 'snapshot: the learned topics, no learned unit yet')
  answer(App.S.state, u6[need - 1], true)
  const g = T.gains(before)
  ok(J(g.topics) === J([u6[need - 1]]) && J(g.units) === '[6]', 'gains: the one topic that became learned, and its unit (' + J(g) + ')')
  ok(J(T.gains(T.snapshot())) === J({ topics: [], units: [] }), 'no change, no gains')
}

// 11. the Reset event clears it (it reads only saved progress)
{
  App.S.state = fresh()
  ok(T.course().learnedTopics === 0, 'after a reset (a fresh state) nothing is learned')
}

// 11b. answers to lesson quick checks given in the Daily review (App.Recall.answers()) count as practice, placed by time
{
  const t = B.topics.find(x => pool[x.id]).id, other = B.topics.filter(x => pool[x.id])[1].id, now = Date.now()
  const rv = (n, ok, t0) => Array.from({ length: n }, (_, i) => [Math.round((t0 + i * 1000) / 1000), ok ? 1 : 0, 20])
  let c = T.compute(fresh(), B, null, { [t]: rv(4, true, now) })
  ok(c.byTopic[t].status === 'learned' && c.byTopic[t].answered === 4 && c.byTopic[t].review === 4, 'four right review answers alone make a topic learned (' + c.byTopic[t].why + ')')
  ok(/Daily review/.test(c.byTopic[t].why), 'the reason says Daily review answers count')
  ok(c.byTopic[other].status === 'new' && c.byTopic[other].review === 0, 'other topics are not touched')
  c = T.compute(fresh(), B, null, { [t]: rv(3, true, now) })
  ok(c.byTopic[t].status === 'practising', 'three review answers are not enough on their own')
  // older review answers come before the practice answers, later ones after: the latest 8 decide
  const st = fresh()
  for (let i = 0; i < 8; i++) answer(st, t, true)
  const last = st.topics[t].at
  c = T.compute(st, B, null, { [t]: rv(8, false, last + 60000) })
  ok(c.byTopic[t].status === 'practising' && c.byTopic[t].recent === 0 && c.byTopic[t].answered === 16, 'eight later misses in the review outweigh eight earlier right answers (' + c.byTopic[t].why + ')')
  c = T.compute(st, B, null, { [t]: rv(8, false, last - 3600000) })
  ok(c.byTopic[t].status === 'learned' && c.byTopic[t].recent === 1, 'eight earlier review misses fade behind eight later right answers')
  ok(T.compute(fresh(), B, null, { [t]: [['x'], null, [0, 1, 0]] }).byTopic[t].answered === 0, 'malformed review answers are ignored')
  App.S.state = fresh()
}

// 12. fast enough for every page view: 91 topics, a long history
{
  const st = fresh()
  B.topics.forEach((t, i) => { for (let j = 0; j < 6; j++) st.topics[t.id] = st.topics[t.id] || { a: 0, c: 0, recent: [] } })
  B.topics.forEach((t, i) => { if (pool[t.id]) for (let j = 0; j < 6; j++) answer(st, t.id, (i + j) % 3 > 0) })
  for (let i = 0; i < 150; i++) st.history.push({ id: 'p' + i, at: i, kind: i % 2 ? 'unit' : 'full', title: 'Unit ' + (1 + i % 9) + ' quiz', n: 10, c: 7, pct: 0.7, units: [[1 + i % 9, 7, 10, 1]] })
  App.S.state = st
  const t0 = Date.now()
  for (let i = 0; i < 50; i++) T.course()
  const per = (Date.now() - t0) / 50
  ok(per < 15, 'course() for 91 topics and 150 tests takes ' + per.toFixed(2) + ' ms')
}

// a topic with a quick lesson (App.Learn.stateOf decides what counts): 3 of 3 right there is enough, and earlier answers in the full
// lesson keep what they earned
{
  const LE = App.Learn, idx = LE.normIndex({ lessons: [{ topic: '4.1', minutes: 35, checks: 7, quick: { minutes: 10, parts: [{ minutes: 10, checks: [0, 2, 5] }] } }] }), o = LE.lessonMap(idx)['4.1'], N = null
  const run = (a, r, done, practice) => { const st = fresh(); for (let i = 0; i < practice; i++) answer(st, '4.1', true); const p = LE.normalize({ done: done ? { '4.1': 1 } : {}, opened: { '4.1': 1 }, checks: { '4.1': { a, r, at: 1 } } }); return track(st, { '4.1': LE.stateOf(p, '4.1', o, null) }).byTopic['4.1'] }
  let t = run([1, N, 0, N, N, 2, N], [true, N, true, N, N, true, N], true, 2)
  ok(t.status === 'learned' && t.why === 'Lesson done, quick checks 3 of 3 · 2 of 2 right', 'quick lesson done, 3 of 3 right and 2 of 2 in practice: learned (' + t.why + ')')
  t = run([1, N, 0, N, N, 2, N], [true, N, true, N, N, true, N], false, 0)
  ok(t.status === 'studied' && t.why === 'Quick checks 3 of 3 · no practice yet', 'its checks alone: lesson read (' + t.why + ')')
  t = run([1, 1, 0, 1, 1, 2, N], [true, true, true, true, true, true, N], true, 2)
  ok(t.status === 'learned' && J(t.checks) === J({ right: 6, total: 6, answered: 6 }), 'learned from 6 of the full lesson\'s 7 checks before quick lessons: still learned')
  t = run([N, 1, N, 1, N, N, N], [N, true, N, false, N, N, N], false, 0)
  ok(t.status === 'new' && J(t.checks) === J({ right: 1, total: 5, answered: 2 }), 'other checks answered count beside the quick lesson\'s own: ' + J(t.checks))
}

console.log(fails ? fails + ' of ' + checks + ' track checks FAILED' : 'All ' + checks + ' track checks passed.')
process.exit(fails ? 1 : 0)
