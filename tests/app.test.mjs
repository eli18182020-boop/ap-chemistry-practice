// Logic tests for the app shell's DOM-free parts (site/app.js): saved-state repair and merging, App.recordAsked, the
// Ask Claude / Teacher format routes, and the Class-style FRQ final and Class-style MCQ final configurations, the course scope, the Full AP exam card and the unit routes. node tests/app.test.mjs
// app.js is loaded with a minimal document stand-in (its init waits for DOMContentLoaded, which never fires here).
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const document = { readyState: 'loading', addEventListener () {}, querySelectorAll () { return [] }, getElementById () { return null } }
const ctx = { console, Date, Math, JSON, Promise, setTimeout, clearTimeout, document, addEventListener () {}, location: { hash: '' } }
ctx.window = ctx; ctx.globalThis = ctx
vm.createContext(ctx)
const siteFiles = ['rich.js', 'ref.js', 'gen.js', ...fs.readdirSync(path.join(ROOT, 'site')).filter(f => /^gen-u\d[a-z]?\.js$/.test(f)).sort(), 'engine.js', 'store.js', 'cloud.js', 'ui.js', 'app.js']
for (const f of siteFiles) vm.runInContext(fs.readFileSync(path.join(ROOT, 'site', f), 'utf8'), ctx, { filename: f })
const { Engine, App, Store } = ctx
const data = Object.fromEntries(['topics', 'mcq', 'sets', 'frq', 'notes'].map(k => [k, JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data', k + '.json'), 'utf8'))]))
Engine.init(data)
App.S.B = Engine.bank()
let fails = 0, checks = 0
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.log('  FAIL: ' + msg) } }
const J = x => JSON.stringify(x)

// 1. normalizeState: old saves gain an empty asked record; damaged ones are repaired; the rest is untouched
{
  const old = App.normalizeState({ v: 1, seen: { 'u1a-01': { n: 1 } }, history: [{ id: 'a1', at: 1 }], seq: 4, prefs: { mode: 'study' } })
  ok(old.asked && !Object.keys(old.asked).length && old.seen['u1a-01'].n === 1 && old.history.length === 1 && old.seq === 4 && old.prefs.mode === 'study', 'a save from before the Ask tab gains an empty asked record and keeps everything else')
  const bad = App.normalizeState({ asked: { '6.4': { n: '2', last: 7 }, nope: { n: 1 }, '1.1': 5 } })
  ok(J(bad.asked) === J({ '6.4': { n: 2, last: 7 } }), 'a damaged asked record is repaired: ' + J(bad.asked))
  ok(J(App.normalizeState(null).asked) === '{}' && J(App.normalizeState({ asked: [1] }).asked) === '{}', 'no state or a wrong type gives an empty asked record')
  // a damaged save (e.g. an edited or cut backup that was restored) must not stop the pages from drawing
  const dmg = App.normalizeState({ seen: { a: null, b: { n: 1 } }, frqSeen: { f: 5 }, topics: { '3.1': 'x', '3.10': { a: 1 } }, history: [null, 7, { id: 'h', at: 1, units: 'x' }, { id: 'k', at: 2, units: [[3, 1, 2], null] }] })
  ok(J(Object.keys(dmg.seen)) === '["b"]' && !Object.keys(dmg.frqSeen).length && J(Object.keys(dmg.topics)) === '["3.10"]', 'damaged seen, frqSeen and topic entries are dropped, good ones kept')
  ok(dmg.history.length === 2 && J(dmg.history[0].units) === '[]' && J(dmg.history[1].units) === '[[3,1,2]]', 'damaged history entries are dropped and a damaged units list is repaired')
}
// 2. mergeDoc: the asked record merges by the larger count and the later time; other keys merge as before
{
  const stored = App.normalizeState({ asked: { '6.4': { n: 3, last: 100 }, '1.1': { n: 1, last: 5 } }, seq: 2, history: [{ id: 'h1', at: 1 }] })
  const local = App.normalizeState({ asked: { '6.4': { n: 1, last: 300 }, '3.4': { n: 2, last: 50 } }, seq: 9, history: [{ id: 'h2', at: 2 }] })
  const m = App.mergeDoc('state', stored, local)
  ok(J(m.asked) === J({ '6.4': { n: 3, last: 300 }, '1.1': { n: 1, last: 5 }, '3.4': { n: 2, last: 50 } }), 'mergeDoc combines asked records per topic: ' + J(m.asked))
  ok(m.seq === 9 && m.history.map(e => e.id).join() === 'h1,h2', 'mergeDoc still merges history and seq as before')
  const m2 = App.mergeDoc('state', { v: 1, history: [] }, { v: 1, history: [], asked: { '2.1': { n: 1, last: 1 } } })
  ok(m2.asked['2.1'].n === 1, 'a stored copy from before the Ask tab merges with a local one that has asked topics')
  ok(App.mergeDoc('session', { updated: 1 }, { updated: 2 }).updated === 2, 'other documents merge as before')
}
// 3. App.recordAsked: counts known topics, saves, tells listeners; Reset progress (normalizeState(null)) clears it
{
  App.S.state = App.normalizeState(null)
  const heard = []
  App.on('asked', ids => heard.push(ids.join()))
  const done = App.recordAsked(['6.4', '9.99', '6.4', '3.4'])
  ok(J(done) === '["6.4","3.4"]' && App.S.state.asked['6.4'].n === 1 && App.S.state.asked['3.4'].n === 1 && !App.S.state.asked['9.99'], 'App.recordAsked counts each known topic once')
  ok(heard.join('|') === '6.4,3.4', 'App.recordAsked emits "asked" with the counted ids')
  App.recordAsked('6.4')
  ok(App.S.state.asked['6.4'].n === 2 && heard.length === 2, 'a second question on the same topic adds to its count')
  ok(App.recordAsked(['x']).length === 0 && heard.length === 2, 'nothing to count: no save, no event')
  const saved = await Store.read('state')
  ok(saved && saved.asked && saved.asked['6.4'].n === 2, 'App.recordAsked saves the state through Store')
  const prefs = App.S.state.prefs; App.S.state = App.normalizeState(null); App.S.state.prefs = prefs // what Reset progress does
  ok(!Object.keys(App.S.state.asked).length, 'resetting progress clears the asked record')
}
// 4. routes for the Ask Claude and Teacher format tabs
{
  const C = App.Cloud, uid = 'u_kP2M2vA50EH4PBg58voGpQ', id = C.newId()
  const p = h => J(App.parseHash(h))
  ok(p('ask') === J({ name: 'ask', arg: {} }) && p('teacher') === J({ name: 'teacher', arg: {} }), '#ask and #teacher open their main pages')
  ok(p('ask-' + id) === J({ name: 'ask', arg: { id } }) && p('teacher-' + id) === J({ name: 'teacher', arg: { id } }), '#ask-<id> and #teacher-<id> give arg.id')
  const hsh = C.itemHash('ask', id, uid)
  ok(/^ask-[0-9a-f]+-[a-z0-9]+$/.test(hsh) && /^[A-Za-z0-9-]+$/.test(hsh), 'itemHash for someone else\'s item uses only letters, digits and hyphens: ' + hsh)
  ok(p(hsh) === J({ name: 'ask', arg: { id, uid } }), 'the owner\'s link to a friend\'s item parses back to arg.uid and arg.id')
  ok(p('teacher-' + uid + '~' + id) === J({ name: 'teacher', arg: { id, uid } }), '#teacher-<uid>~<id> is read too')
  ok(C.itemHash('teacher', id) === 'teacher-' + id && C.itemHash('teacher', id, '') === 'teacher-' + id, 'itemHash without a uid is the plain form')
  for (const bad of ['x', 'a.b', 'abc', 'a b c d', '../etc', 'zz-' + id, uid + '~', '~' + id, 'u/x~' + id, '..~' + id, 'ab-cd-ef']) {
    ok(J(App.parseHash('ask-' + bad).arg) === J({ unknown: bad }), '#ask-' + bad + ' falls back with arg.unknown')
  }
  ok(J(App.parseHash('teacher-ababab-' + id).arg) === J({ unknown: 'ababab-' + id }), 'a hex part that does not decode to a valid user id falls back with arg.unknown')
  ok(p('frq-nope') === J({ name: 'frq', arg: { unknown: 'nope' } }) && p('unit-3') === J({ name: 'topics', arg: { unit: 3 } }), 'the other routes are unchanged')
}
// 5. the Class-style FRQ final card: free response only, 8 questions chosen up front, chosen again for a new version
{
  App.S.state = App.normalizeState(null)
  const B = App.S.B, units = [1, 2, 3, 4, 5, 6]
  const ex = App.presetConfig('classfrq', 'exam'), st = App.presetConfig('classfrq', 'study')
  ok(ex.kind === 'classfrq' && ex.title === 'Class-style FRQ final' && ex.nMcq === 0 && ex.mode === 'exam' && ex.timed === true && st.mode === 'study' && st.timed === false, 'classfrq config: no multiple choice, exam mode timed, study mode untimed')
  ok(Array.isArray(ex.frqIds) && ex.frqIds.length === Math.min(8, Object.keys(B.frq).length) && ex.frqIds.every(id => B.frq[id]) && units.every(u => ex.frqIds.some(id => B.frq[id].unit === u)), 'classfrq config: 8 free-response questions covering Units 1–6: ' + (ex.frqIds || []).join(' '))
  ok(ex.frqIds.filter(id => B.frq[id].kind === 'long').length <= 3, 'classfrq config: at most 3 long questions')
  ok(App.minutes(Engine.PRESETS.classfrq.nMcq, Engine.PRESETS.classfrq.long, Engine.PRESETS.classfrq.short) === 100, 'classfrq card: about 100 minutes (2 long + 6 short)')
  const exam = Engine.buildExam(ex, App.S.state, 3)
  ok(exam.items.length === 0 && J(exam.frqs) === J(ex.frqIds), 'classfrq config builds a free-response-only exam with exactly those questions')
  const again = App.freshConfig(ex)
  ok(again !== ex && again.kind === 'classfrq' && again.mode === 'exam' && again.frqIds.length === ex.frqIds.length && J(again.frqIds) !== J(ex.frqIds), 'freshConfig chooses the questions again for a new version')
  const quick = App.presetConfig('quick', 'exam')
  ok(App.freshConfig(quick) === quick && !('frqIds' in quick), 'freshConfig leaves other tests as they are')
}
// 6. the Class-style MCQ final card: 50 multiple-choice questions with the teacher's unit mix; "Different questions" and
// "New version of this test" steer away from the papers drawn before
{
  App.S.state = App.normalizeState(null)
  const B = App.S.B, units = [1, 2, 3, 4, 5, 6], P = Engine.PRESETS.classmcq
  const perUnit = ex => units.map(u => ex.items.filter(i => i.unit === u).length).join('/')
  const ex = App.presetConfig('classmcq', 'exam'), st = App.presetConfig('classmcq', 'study')
  ok(ex.kind === 'classmcq' && ex.title === 'Class-style MCQ final' && ex.nMcq === 50 && ex.long === 0 && ex.short === 0 && ex.mode === 'exam' && ex.timed === true && st.mode === 'study' && st.timed === false && !('frqIds' in ex), 'classmcq config: 50 multiple choice, no free response, exam mode timed, study mode untimed')
  ok(App.minutes(P.nMcq, P.long, P.short) === 75, 'classmcq card: 75 minutes at exam pace')
  const paper = Engine.buildExam(ex, App.S.state, 3)
  ok(paper.kind === 'classmcq' && paper.items.length === 50 && paper.frqs.length === 0 && perUnit(paper) === units.map(u => Engine.CLASS_FINAL_MIX[u]).join('/'), 'classmcq config builds 50 questions with the unit mix: ' + perUnit(paper))
  ok(paper.items.filter(it => !it.gen && B.q[it.id].style === 'class').length >= 30, 'classmcq config: mostly class-style questions for a new student')
  // freshConfig: the bank questions of the paper being replaced are remembered (generated ones get new numbers anyway)
  const ses = App.newSession(paper, ex), bankIds = paper.items.filter(it => !it.gen).map(it => it.id)
  const again = App.freshConfig(ex, ses)
  ok(again !== ex && again.kind === 'classmcq' && again.mode === 'exam' && J(again.avoid) === J(bankIds) && !('avoid' in ex), 'freshConfig remembers the questions of the paper being replaced, in a new configuration')
  const paper2 = Engine.buildExam(again, App.S.state, 4), rep = paper2.items.filter(it => bankIds.includes(it.id)).length
  ok(paper2.items.length === 50 && perUnit(paper2) === perUnit(paper) && rep <= 3, 'a new version repeats almost nothing from the paper before (' + rep + ' of 50), with the same unit mix')
  const third = App.freshConfig(again, App.newSession(paper2, again))
  ok(third.avoid.length === bankIds.length + paper2.items.filter(it => !it.gen).length && bankIds.every(id => third.avoid.includes(id)), 'asking again remembers both papers')
  let cfg = third
  for (let i = 0; i < 4; i++) cfg = App.freshConfig(cfg, App.newSession(Engine.buildExam(cfg, App.S.state, 10 + i), cfg))
  ok(cfg.avoid.length === 150 && Engine.buildExam(cfg, App.S.state, 20).items.length === 50, 'the remembered list is capped at 150 questions and a paper still builds')
  ok(App.freshConfig(ex) === ex && App.freshConfig(ex, null) === ex, 'freshConfig without the test being replaced leaves the configuration as it is')
}
// 7. Units 1–9: the course scope saved in Practice, the Full AP exam card and the unit routes
{
  App.S.state = App.normalizeState(null)
  const B = App.S.B, all = B.units.map(u => u.unit), sem = '1,2,3,4,5,6'
  ok(App.courseScope() === 'semester' && App.courseUnits().join() === sem, 'the course scope starts as the semester, Units 1–6')
  ok(App.presetConfig('quick', 'exam').units.join() === sem && App.presetConfig('half', 'exam').units.join() === sem, 'Quick check and Half-length exam use Units 1–6 by default')
  App.pref('courseScope', 'full')
  ok(App.courseScope() === 'full' && App.S.state.prefs.courseScope === 'full' && App.courseUnits().join() === all.join(), 'choosing the full course is saved in the preferences')
  ok(App.presetConfig('quick', 'exam').units.join() === all.join() && App.presetConfig('half', 'study').units.join() === all.join(), 'with the full course, Quick check and Half-length exam use every unit')
  ok(App.presetConfig('full', 'exam').units.join() === sem && App.presetConfig('classmcq', 'exam').units.join() === sem, 'the Full practice final and the class-style finals stay Units 1–6 whatever the scope')
  App.pref('classUnit', 0)
  ok(App.presetConfig('class', 'exam').units.join() === sem && /Units 1–6/.test(App.presetConfig('class', 'exam').title), 'the class-style test on "All" is Units 1–6')
  App.pref('classUnit', 8)
  const c8 = App.presetConfig('class', 'exam')
  ok(c8.classUnit === 8 && c8.units.join() === '1,2,3,4,5,6,7,8' && c8.title === 'Unit 8 class-style test', 'the class-style test can focus on Unit 8 (review from Units 1–7)')
  App.pref('classUnit', 0)
  const ap = App.presetConfig('ap', 'exam'), apS = App.presetConfig('ap', 'study')
  ok(ap.kind === 'ap' && ap.title === 'Full AP exam' && ap.nMcq === 60 && ap.long === 3 && ap.short === 4 && ap.units.join() === all.join() && ap.timed === true && apS.timed === false, 'ap config: 60 + 7 over every unit, timed in exam mode')
  ok(App.minutes(ap.nMcq, ap.long, ap.short) === 195, 'ap card: 90 + 105 minutes')
  const exam = Engine.buildExam(ap, App.S.state, 11), ses = App.newSession(exam, ap)
  ok(exam.items.length === 60 && ses.kind === 'ap' && ses.minutes.mcq === 90 && ('fill' in ses), 'the Full AP exam builds 60 questions and its session keeps exam.fill (' + JSON.stringify(ses.fill) + ')')
  ok(App.freshConfig(ap) === ap, '"Different questions" on the Full AP exam keeps its settings')
  App.pref('courseScope', 'semester')
  ok(App.courseScope() === 'semester' && App.presetConfig('quick', 'exam').units.join() === sem, 'switching back to the semester gives Units 1–6 again')
  App.S.state.prefs.courseScope = 'bogus'
  ok(App.courseScope() === 'semester', 'an unknown saved scope counts as the semester')
  // routes for every unit in topics.json
  const p = h => J(App.parseHash(h))
  for (const u of all) {
    ok(p('unit-' + u) === J({ name: 'topics', arg: { unit: u } }) && p('adaptive-u' + u) === J({ name: 'adaptive', arg: { unit: u } }) && p('guide-u' + u) === J({ name: 'guide', arg: { unit: u } }), `#unit-${u}, #adaptive-u${u} and #guide-u${u} open Unit ${u}`)
  }
  ok(p('adaptive-u10') === J({ name: 'adaptive', arg: { unknown: 'u10' } }) && p('guide-u0') === J({ name: 'guide', arg: { unknown: 'u0' } }) && App.parseHash('unit-10').name !== 'topics', 'a unit the course does not have is not a unit route (#adaptive-u10, #guide-u0, #unit-10)')
  ok(p('adaptive-9.11') === J({ name: 'adaptive', arg: { topic: '9.11' } }) && p('guide-8.3') === J({ name: 'guide', arg: { topic: '8.3', unit: 8 } }), 'Unit 7–9 topic routes work (#adaptive-9.11, #guide-8.3)')
}
console.log(fails ? `\n${fails} of ${checks} app check(s) FAILED` : `\nAll ${checks} app checks passed.`)
process.exit(fails ? 1 : 0)
