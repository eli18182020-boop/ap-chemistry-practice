// Logic tests for the Learn tab's DOM-free helpers (site/learn.js, App.Learn): node tests/learn.test.mjs
// Progress records (repair and merging), the lesson index, unit counts, "Continue where you left off", previous / next lessons,
// quick-check scores, the state other tabs read (lessonState), and the symbol list of an equation card.
// learn.js is loaded after app.js with a minimal document stand-in, like tests/app.test.mjs.
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const document = { readyState: 'loading', addEventListener () {}, querySelectorAll () { return [] }, getElementById () { return null } }
const ctx = { console, Date, Math, JSON, Promise, setTimeout, clearTimeout, document, addEventListener () {}, location: { hash: '' } }
ctx.window = ctx; ctx.globalThis = ctx
vm.createContext(ctx)
const siteFiles = ['rich.js', 'ref.js', 'gen.js', ...fs.readdirSync(path.join(ROOT, 'site')).filter(f => /^gen-u\d[a-z]?\.js$/.test(f)).sort(), 'engine.js', 'store.js', 'cloud.js', 'ui.js', 'app.js', 'learn.js']
for (const f of siteFiles) vm.runInContext(fs.readFileSync(path.join(ROOT, 'site', f), 'utf8'), ctx, { filename: f })
const { Engine, App } = ctx
const L = App.Learn
const data = Object.fromEntries(['topics', 'mcq', 'sets', 'frq', 'notes'].map(k => [k, JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data', k + '.json'), 'utf8'))]))
Engine.init(data)
App.S.B = Engine.bank()
const topics = App.S.B.topics
let fails = 0, checks = 0
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.log('  FAIL: ' + msg) } }
const J = x => JSON.stringify(x)

// A small index of our own, so the checks never depend on how many lessons are written: lessons for 1.1, 1.3 and 2.1.
const idx = L.normIndex({ units: [{ unit: 1, overview: '<p>o</p>', bigIdeas: ['a'], path: '<p>p</p>' }, { nope: 1 }],
  lessons: [{ topic: '1.1', unit: 1, minutes: 20, hook: 'h', goals: ['g'], sections: ['s'], checks: 3 }, { topic: '1.3', minutes: 15, checks: 2 }, { topic: '2.1', unit: 2, minutes: 30, checks: 0 }, { bad: 1 }] })

// 1. the index is made safe to read
ok(idx.units.length === 1 && idx.lessons.length === 3, 'normIndex drops entries without a unit or topic')
ok(idx.lessons[1].unit === 1 && J(idx.lessons[1].goals) === '[]' && J(idx.lessons[1].sections) === '[]', 'a lesson missing its unit, goals or sections gets them')
ok(J(L.normIndex(null)) === J({ units: [], lessons: [] }) && J(L.normIndex({ units: 5, lessons: 'x' })) === J({ units: [], lessons: [] }), 'no index or a damaged one is empty')
ok(L.overviewOf(idx, 1).path === '<p>p</p>' && L.overviewOf(idx, 7) === null, 'overviewOf finds a unit overview, null for a unit without one')
ok(Object.keys(L.lessonMap(idx)).join() === '1.1,1.3,2.1', 'lessonMap lists the lessons by topic')

// 2. progress records: repair and merge
{
  const e = L.empty()
  ok(J(Object.keys(e)) === J(['v', 'opened', 'done', 'last', 'checks', 'updated']), 'an empty record has opened, done, last, checks')
  const bad = L.normalize({ done: { '1.1': 5, '1.2': 0, '1.3': 'x' }, opened: [1], last: { topic: '' }, checks: { '1.1': { a: [0, 'b', -1, 2.5, 1], r: [true, true, 1, 1, false], at: 3 }, '1.2': 7, '1.3': { a: 'x' } } })
  ok(J(bad.done) === J({ '1.1': 5 }) && J(bad.opened) === '{}' && bad.last === null, 'normalize keeps valid learned times only, repairs opened and a damaged last')
  ok(J(bad.checks) === J({ '1.1': { a: [0, null, null, null, 1], r: [true, null, null, null, false], at: 3 } }), 'normalize repairs quick-check answers and their right flags: ' + J(bad.checks))
  const old = L.normalize({ v: 1, done: {}, last: null, checks: { '1.1': { a: [1, null], at: 2 } } })
  ok(J(old.checks['1.1'].r) === J([null, null]) && J(old.opened) === '{}', 'a record from before the right flags gains empty ones and an opened map')
  const a = { done: { '1.1': 10 }, opened: { '1.1': 10, '1.3': 4 }, last: { topic: '1.1', at: 10 }, checks: { '1.1': { a: [0], r: [true], at: 10 } } }
  const b = { done: { '1.3': 20, '1.1': 5 }, opened: { '1.3': 20 }, last: { topic: '1.3', at: 20 }, checks: { '1.1': { a: [1], r: [false], at: 5 }, '1.3': { a: [0, 0], r: [true, false], at: 20 } } }
  const m = L.merge('learn', a, b)
  ok(J(m.done) === J({ '1.1': 10, '1.3': 20 }) && J(m.opened) === J({ '1.1': 10, '1.3': 20 }), 'merge joins learned and opened lessons, keeping the later times')
  ok(m.last.topic === '1.3' && m.checks['1.1'].a[0] === 0 && m.checks['1.3'].a.length === 2, 'merge keeps the later last-opened lesson and the later answers per lesson')
  ok(J(L.merge('learn', null, null)) === J(L.empty()), 'merging nothing gives an empty record')
}

// 3. unit counts
{
  const prog = L.normalize({ done: { '1.1': 1, '1.2': 1 } })
  const p1 = L.unitProgress(topics, idx, prog, 1), u1 = topics.filter(t => t.unit === 1).length
  ok(p1.topics === u1 && p1.lessons === 2 && p1.done === 2 && p1.minutes === 35, 'unitProgress counts topics, written lessons, learned topics and minutes: ' + J(p1))
  const p9 = L.unitProgress(topics, idx, prog, 9)
  ok(p9.lessons === 0 && p9.done === 0 && p9.topics === topics.filter(t => t.unit === 9).length, 'a unit with no lesson yet counts its topics and nothing else')
}

// 4. continue where you left off
{
  const P = o => L.normalize(o)
  ok(L.nextLesson(topics, idx, P({})) === '1.1', 'with nothing opened, continue starts at the first lesson')
  ok(L.nextLesson(topics, idx, P({ last: { topic: '1.3', at: 1 } })) === '1.3', 'the last lesson opened, while not learned, is where to continue')
  ok(L.nextLesson(topics, idx, P({ last: { topic: '1.3', at: 1 }, done: { '1.3': 1 } })) === '2.1', 'once it is learned, the next unlearned lesson after it')
  ok(L.nextLesson(topics, idx, P({ last: { topic: '2.1', at: 1 }, done: { '2.1': 1 } })) === '1.1', 'after the last lesson of the course it wraps round to the first unlearned one')
  ok(L.nextLesson(topics, idx, P({ last: { topic: '1.2', at: 1 } })) === '1.3', 'a last topic without a lesson continues with the next written lesson after it')
  ok(L.nextLesson(topics, idx, P({ done: { '1.1': 1, '1.3': 1, '2.1': 1 } })) === null, 'null when every written lesson is learned')
  ok(L.nextLesson(topics, L.normIndex({}), P({})) === null, 'null when no lesson is written')
}

// 5. previous and next lessons
ok(J(L.neighbours(topics, idx, '1.3')) === J({ prev: '1.1', next: '2.1' }), 'neighbours skips topics without a lesson')
ok(J(L.neighbours(topics, idx, '1.1')) === J({ prev: null, next: '1.3' }) && J(L.neighbours(topics, idx, '2.1')).includes('"next":null'), 'the first lesson has no previous, the last no next')
ok(J(L.neighbours(topics, idx, '1.2')) === J({ prev: '1.1', next: '1.3' }), 'a topic without a lesson still gets the lessons around it')
ok(J(L.neighbours(topics, idx, '9.99')) === J({ prev: null, next: null }), 'an unknown topic has none')

// 6. quick-check answers and scores
{
  const lesson = { topic: '1.1', checks: [{ choices: ['a', 'b'], answer: 1 }, { choices: ['a', 'b', 'c'], answer: 0 }, { choices: ['a', 'b'], answer: 0 }] }
  const prog = L.normalize({ checks: { '1.1': { a: [1, 2, null], r: [true, false, null], at: 1 } } })
  ok(J(L.answersFor(lesson, prog)) === J([1, 2, null]), 'answersFor returns the saved answers')
  ok(J(L.answersFor(lesson, L.normalize({ checks: { '1.1': { a: [1, 2], at: 1 } } }))) === J([null, null, null]), 'answers saved for a different number of checks are ignored')
  ok(J(L.answersFor(lesson, L.normalize({ checks: { '1.1': { a: [5, null, null], at: 1 } } }))) === J([null, null, null]), 'an answer outside the choices is ignored')
  const s = L.checkScore(lesson, [1, 2, null])
  ok(J(s) === J({ total: 3, answered: 2, correct: 1 }), 'checkScore counts answered and correct')
  ok(L.scoreText(s) === '1 of 3 correct · 1 still to answer' && L.scoreText({ total: 4, answered: 4, correct: 2 }) === '2 of 4 correct', 'the score line reads "2 of 4 correct"')
  ok(L.scoreText({ total: 3, answered: 0, correct: 0 }) === 'Answer the 3 quick checks to finish the lesson.' && L.scoreText({ total: 0 }) === '', 'before any answer it invites the checks; no checks, no line')

  // 7. the state other tabs read
  const outline = { topic: '1.1', checks: 3 }
  const st = L.stateOf(L.normalize({ opened: { '1.1': 7 }, done: { '1.1': 9 }, checks: prog.checks }), '1.1', outline, null)
  ok(J(st) === J({ opened: true, done: true, openedAt: 7, doneAt: 9, hasLesson: true, checks: { right: 1, total: 3, answered: 2 } }), 'stateOf from the index uses the saved right flags: ' + J(st))
  const full = L.stateOf(prog, '1.1', outline, lesson)
  ok(full.checks.right === 1 && full.checks.answered === 2 && full.checks.total === 3 && !full.opened && !full.done, 'with the full lesson the answer key decides what is right')
  const stale = L.stateOf(L.normalize({ checks: { '1.1': { a: [1], r: [true], at: 1 } } }), '1.1', outline, null)
  ok(stale.checks.answered === 0 && stale.checks.total === 3, 'answers that no longer fit the lesson count as none')
  const none = L.stateOf(null, '9.1', null, null)
  ok(J(none) === J({ opened: false, done: false, openedAt: 0, doneAt: 0, hasLesson: false, checks: { right: 0, total: 0, answered: 0 } }), 'a topic without a lesson or progress is all zeros')
  ok(typeof L.lessonState === 'function' && typeof L.allLessonStates === 'function' && Object.keys(L.allLessonStates()).length === topics.length, 'App.Learn.lessonState and allLessonStates exist, one state per topic')
  ok(L.lessonState('1.1').done === false && L.lessonState('1.1').checks.answered === 0, 'before progress is loaded every lesson reads as not started')
}

// 8. the symbol list of an equation card
{
  const a = L.symbolList('P pressure (atm), V volume (L), n moles (mol), R = 0.08206 L·atm/(mol·K), and T temperature (K)')
  ok(a && a.length === 5 && a[0].sym === 'P' && a[3].sym === 'R' && a[3].text === '= 0.08206 L·atm/(mol·K)' && a[4].sym === 'T', 'a "symbol meaning, …" list is split at commas outside brackets: ' + J(a))
  const b = L.symbolList('q heat (J); m mass (g); c specific heat (J/(g·°C)); ΔT temperature change (°C or K)')
  ok(b && b.length === 4 && b[2].text === 'specific heat (J/(g·°C))' && b[3].sym === 'ΔT', 'semicolons split too, nested brackets stay whole')
  const c = L.symbolList('K<sub>c</sub> the equilibrium constant, [A] molarity of A (M)')
  ok(c && c[0].sym === 'K<sub>c</sub>' && c[1].sym === '[A]', 'symbols with markup and brackets are kept whole')
  ok(L.symbolList('M molarity, the moles of solute per liter of solution (mol/L)') === null, 'a list whose piece starts with an ordinary word is shown as written')
  ok(L.symbolList('the same sample before (1) and after (2) a change') === null && L.symbolList('') === null, 'plain prose is shown as written')
  ok(L.symbolList('1,000 J per kJ, 4.184 J per cal') === null || L.symbolList('1,000 J per kJ, 4.184 J per cal').length === 2, 'numbers with thousands commas are not split')
  // the "symbol = meaning; …" form the lesson writers mostly use, with note rows and constants
  const d = L.symbolList('M = molar mass (g/mol); N<sub>A</sub> = 6.022 × 10<sup>23</sup> mol<sup>−1</sup>; q<sub>1</sub>, q<sub>2</sub> = charges (e.g. +1, −2); the result is in grams')
  ok(d && d.length === 4 && d[0].sym === 'M' && d[0].text === 'molar mass (g/mol)' && d[1].text.indexOf('= 6.022') === 0 && d[2].sym === 'q<sub>1</sub>, q<sub>2</sub>' && d[3].sym === '' && d[3].text === 'the result is in grams',
    '"symbol = meaning" rows split at semicolons; a constant keeps its "="; a sentence becomes a note row: ' + J(d))
  const e = L.symbolList('M is the molarity (mol/L); M<sub>1</sub> and V<sub>1</sub> are the starting values; [ion] is the ion concentration')
  ok(e && e[0].sym === 'M' && e[0].text === 'the molarity (mol/L)' && e[1].sym === 'M<sub>1</sub> and V<sub>1</sub>' && e[1].text === 'the starting values' && e[2].sym === '[ion]', '"X is …" and "X and Y are …" rows: ' + J(e))
  const f = L.symbolList('q heat (J); n moles (mol); ΔH<sub>phase change</sub> molar enthalpy of the change (kJ/mol)')
  ok(f && f[2].sym === '' && f[0].sym === 'q', 'a symbol cut inside a tag is never used (that row is shown as a note)')
  const g2 = L.symbolList('d density (g/L); P pressure (atm, with R = 0.08206 L·atm/(mol·K)); for one substance, KE = ½mv<sup>2</sup>')
  ok(g2 && g2[1].sym === 'P' && /with R = 0\.08206/.test(g2[1].text) && g2[2].sym === '', 'an "=" inside brackets or after an ordinary word is not a term: ' + J(g2))
  ok(L.symbolList('mass of component (g); mass of the whole sample (g); the percents add up to 100%') === null, 'a meaning without symbols is shown as written')
}

console.log(fails ? fails + ' of ' + checks + ' learn checks FAILED' : 'All ' + checks + ' learn checks passed.')
process.exit(fails ? 1 : 0)
