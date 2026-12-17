// The Daily review's item index (data/recall.json "items", written by tools/build.mjs): node tests/recall-index.test.mjs
// The review counts due and new items from this index instead of the lesson files, so it must hold exactly the items the app
// derives from the real data. This compares, for every topic, the index with what site/recall.js (App.Recall.core) derives from
// site/data/lessons-u<unit>.json and site/data/recall-u<unit>.json: a lesson or card edited without rebuilding the data fails here.
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DATA = path.join(ROOT, 'site/data')
const read = f => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'))

let fails = 0, checks = 0
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.log('  FAIL: ' + msg) } }
const J = x => JSON.stringify(x)

const ctx = { console, Date, Math, JSON, Promise, setTimeout, clearTimeout, Object, Array, String, Number, isFinite, parseInt, parseFloat, RegExp, Error }
ctx.globalThis = ctx
ctx.App = { views: {} }
vm.createContext(ctx)
for (const f of ['rich.js', 'recall.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'site', f), 'utf8'), ctx, { filename: f })
const C = ctx.App.Recall.core

const topics = read('topics.json').topics
const index = read('recall.json')
const size = fs.statSync(path.join(DATA, 'recall.json')).size
const lessons = {}, cards = {}
for (let u = 1; u <= 9; u++) {
  if (fs.existsSync(path.join(DATA, `lessons-u${u}.json`))) for (const l of read(`lessons-u${u}.json`)) lessons[l.topic] = l
  if (fs.existsSync(path.join(DATA, `recall-u${u}.json`))) { const f = read(`recall-u${u}.json`); cards[u] = Array.isArray(f) ? f : f.cards || [] }
}

// 1. the shape
ok(index.v === 1 && Number.isInteger(index.day) && index.items && typeof index.items === 'object' && Array.isArray(index.lessons), 'recall.json carries the item index (v, day, lessons, items)')
ok(Array.isArray(index.units) && index.topics && typeof index.topics === 'object', 'and still the card counts the older pages read (units, topics)')
ok(size < 150 * 1024, 'the review index is small: ' + (size / 1024).toFixed(1) + ' KB')
ok(topics.every(t => Array.isArray(index.items[t.id])) && Object.keys(index.items).length === topics.length, 'every topic of the course has an entry (' + Object.keys(index.items).length + ' of ' + topics.length + ')')
ok(J([...index.lessons].sort()) === J(Object.keys(lessons).sort()), 'the topics with a lesson are exactly those of the lesson files (' + index.lessons.length + ')')

// 2. the index equals what the app derives from the real files, topic by topic (ids, kinds, sources and introduction order)
let items = 0, bad = []
const all = new Set()
for (const t of topics) {
  const u = C.unitOfTopic(t.id)
  const derived = C.deriveTopic(t.id, lessons[t.id] || null, cards[u] || [], false).map(i => [i.id, i.kind, i.src, i.unit, i.topic, i.auto, i.pri])
  const fromIdx = C.itemsFromIndex(t.id, index.items[t.id], false).map(i => [i.id, i.kind, i.src, i.unit, i.topic, i.auto, i.pri])
  if (J(derived) !== J(fromIdx)) bad.push(t.id)
  if (J(C.indexTopic(t.id, lessons[t.id] || null, cards[u] || [])) !== J(index.items[t.id])) bad.push(t.id + ' (encoding)')
  derived.forEach(d => all.add(d[0]))
  items += derived.length
}
ok(!bad.length, 'for every topic the index gives the same items, in the same order, as the lesson and card files (' + items + ' items' + (bad.length ? '; differ: ' + bad.join(', ') : '') + ')')
ok(all.size === items, 'every item id of the course is unique (' + all.size + ')')
// with the practice question the order matches deriveTopic too
const withQ = topics.filter((t, i) => i % 3 === 0).every(t => J(C.deriveTopic(t.id, lessons[t.id] || null, cards[C.unitOfTopic(t.id)] || [], true).map(i => i.id)) === J(C.itemsFromIndex(t.id, index.items[t.id], true).map(i => i.id)))
ok(withQ, 'with a practice question the item order matches as well (the question last)')
ok(C.itemsFromIndex('7.3', index.items['7.3'], false).every(i => i.stub && i.data === null), 'index items are marked as stubs without content')

// 3. the card counts agree with the files
const counted = {}
Object.values(cards).forEach(l => l.forEach(c => { counted[c.topic] = (counted[c.topic] || 0) + 1 }))
ok(J(Object.entries(index.topics).sort()) === J(Object.entries(counted).sort()), 'the cards per topic match the card files')

// 4. the build computes the index with the app's own code (site/recall.js), not a copy of it
const build = fs.readFileSync(path.join(ROOT, 'tools/build.mjs'), 'utf8')
ok(/runInContext\([^)]*recall\.js|\['rich\.js', 'recall\.js'\]/.test(build) && /core\.indexTopic\(/.test(build), 'tools/build.mjs derives the index by running site/recall.js (core.indexTopic)')

console.log(fails ? fails + ' of ' + checks + ' checks FAILED' : 'recall index: all ' + checks + ' checks passed (' + items + ' items, ' + (size / 1024).toFixed(1) + ' KB)')
process.exit(fails ? 1 : 0)
