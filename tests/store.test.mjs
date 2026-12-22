// Tests site/store.js against a fake database and a fake localStorage.
import fs from 'fs'
import vm from 'vm'
import path from 'path'
import { fileURLToPath } from 'url'
const SRC = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../site/store.js'), 'utf8')
let fails = 0
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL  ' + msg) } else console.log('ok    ' + msg) }
const tick = ms => new Promise(r => setTimeout(r, ms))

function fakeLs(init, broken) {
  const m = new Map(Object.entries(init || {}))
  return { m, getItem: k => { if (broken) throw new Error('blocked'); return m.has(k) ? m.get(k) : null }, setItem: (k, v) => { if (broken) throw new Error('blocked'); m.set(k, String(v)) }, removeItem: k => { if (broken) throw new Error('blocked'); m.delete(k) } }
}
/** behaviour: {cacheMiss: n (first n reads of a missing doc answer from cache), hang, failWrites, noUser,
    can: true | false | null (what user.can('data.write') answers; leave it out for a user namespace without can()),
    refuse: true (every write rejects with code invalid_argument, as the platform does for a viewer below the write level),
    isOwner, canEdit: what user.isOwner() / user.canEdit() answer (leave out for a user namespace without them)} */
function fakeDb(data, b = {}) {
  const log = { sets: [], dels: [], gets: 0 }
  let misses = b.cacheMiss || 0
  const db = { collection: p => ({ doc: n => ({
    get: () => { log.gets++; if (b.hang) return new Promise(() => {}); if (b.failGets) return Promise.reject(new Error('offline')); const key = p + '/' + n; const has = key in data
      if (!has && misses > 0) { misses--; return Promise.resolve({ exists: false, data: () => undefined, metadata: { fromCache: true } }) }
      return Promise.resolve({ exists: has, data: () => has ? Object.freeze({ ...data[key] }) : undefined, metadata: { fromCache: false } }) },
    set: v => { if (b.refuse) { log.refused = (log.refused || 0) + 1; return Promise.reject({ code: 'invalid_argument', message: 'refused' }) } if (b.failWrites) return Promise.reject(b.failCode ? { code: b.failCode, message: 'x' } : new Error('offline')); log.sets.push(n); data[p + '/' + n] = v; return Promise.resolve() },
    delete: () => { if (b.refuse) { log.refused = (log.refused || 0) + 1; return Promise.reject({ code: 'invalid_argument', message: 'refused' }) } if (b.failWrites) return Promise.reject(new Error('offline')); log.dels.push(n); delete data[p + '/' + n]; return Promise.resolve() } }) }) }
  const user = { id: () => Promise.resolve(b.noUser ? null : 'u1') }
  if ('can' in b) user.can = name => Promise.resolve(name === 'data.write' ? b.can : null)
  if ('isOwner' in b) user.isOwner = () => Promise.resolve(b.isOwner)
  if ('canEdit' in b) user.canEdit = () => Promise.resolve(b.canEdit)
  return { log, claude: { use: name => Promise.resolve(name === 'db' ? (b.noDb ? null : db) : name === 'user' ? user : null) } }
}
function load(ls, claude) {
  const win = { localStorage: ls, setTimeout, clearTimeout, Promise, JSON, Date, Object, Error, console }
  if (claude) win.claude = claude
  win.window = win
  vm.runInNewContext(SRC, win)
  return win.Store
}
const merge = (n, stored, local) => ({ merged: true, stored, local })
const mergeText = (n, stored, local) => ({ text: Object.assign({}, stored.text, local.text) })

// 1. no platform: local mode, round trip
{
  const ls = fakeLs()
  let S = load(ls)
  let r = await S.open(['state', 'session'])
  ok(r.mode === 'local' && r.docs.state === null, 'no database: local mode, empty start')
  S.save('state', { a: 1 }); S.save('session', { q: [1, 2] }, 20)
  ok(ls.m.has('apchem-final.state') && !ls.m.has('apchem-final.session'), 'local save is immediate; delayed save waits')
  await tick(40)
  ok(ls.m.has('apchem-final.session'), 'delayed save lands')
  S = load(ls); r = await S.open(['state', 'session'])
  ok(r.docs.state.a === 1 && r.docs.session.q.length === 2, 'local reload returns what was saved')
  S.save('session', null)
  ok(!ls.m.has('apchem-final.session'), 'saving null removes the document')
}
// 2. database, certain reads
{
  const ls = fakeLs(), data = {}, f = fakeDb(data)
  let S = load(ls, f.claude)
  S.save('state', { early: true }) // before open has answered
  let r = await S.open(['state', 'session'], { merge })
  ok(r.mode === 'db' && r.docs.state === null && r.merged.length === 0, 'database: certain empty read gives db mode')
  ok(f.log.sets.length === 0, 'nothing is written before or during the first read')
  S.save('state', { a: 2, nest: { x: [1, { y: 2 }] } })
  await tick(5)
  ok(f.log.sets.join() === 'state' && typeof data['data/users/u1/state'].json === 'string', 'db save writes one JSON string under the signed-in user')
  ok(ls.m.size === 0, 'db mode leaves nothing in localStorage')
  S = load(ls, fakeDb(data).claude); r = await S.open(['state', 'session'], { merge })
  ok(r.docs.state.nest.x[1].y === 2, 'db reload round-trips nested values')
  ok((await S.read('att-zzz')) === null, 'reading a missing extra document gives null')
  S.save('att-1', { big: 1 }); await tick(5)
  S = load(ls, fakeDb(data).claude); await S.open(['state'])
  ok((await S.read('att-1')).big === 1, 'extra documents are readable on a later visit')
}
// 3. uncertain (cached) empty read: local mode, then merge on the next certain open
{
  const ls = fakeLs(), data = { 'data/users/u1/state': { json: JSON.stringify({ from: 'db' }), at: 1 } }
  let f = fakeDb({}, { cacheMiss: 99 })
  let S = load(ls, f.claude)
  let r = await S.open(['state'], { merge })
  ok(r.mode === 'local' && r.docs.state === null, 'cached "not found" is not trusted: local mode')
  ok(f.log.gets === 3, 'an uncertain read is retried twice')
  S.save('state', { from: 'local' }); await tick(5)
  ok(f.log.sets.length === 0 && ls.m.has('apchem-final.state'), 'local mode never writes to the database')
  f = fakeDb(data)
  S = load(ls, f.claude); r = await S.open(['state'], { merge })
  await tick(5)
  ok(r.mode === 'db' && r.docs.state.merged && r.docs.state.stored.from === 'db' && r.docs.state.local.from === 'local', 'next visit merges the local copy with the stored one')
  ok(f.log.sets.join() === 'state' && !ls.m.has('apchem-final.state'), 'merged value is written to the database and the local copy removed')
}
// 4. a cached miss that becomes certain on retry
{
  const f = fakeDb({}, { cacheMiss: 1 }), S = load(fakeLs(), f.claude)
  const t0 = Date.now(), r = await S.open(['state'])
  ok(r.mode === 'db' && Date.now() - t0 >= 850, 'one cached miss then a certain answer: db mode after a retry')
}
// 5. failed write keeps a local copy, merged next time
{
  const ls = fakeLs(), data = {}
  let f = fakeDb(data, { failWrites: true }), S = load(ls, f.claude), seen = null
  S.onChange((m, e) => { seen = e })
  await S.open(['state'], { merge })
  S.save('state', { v: 7 }); await tick(5)
  ok(ls.m.has('apchem-final.state') && seen, 'a failed database write is kept locally and reported')
  f = fakeDb(data); S = load(ls, f.claude)
  const r = await S.open(['state'], { merge }); await tick(5)
  ok(r.docs.state.local.v === 7 && f.log.sets.join() === 'state' && !ls.m.has('apchem-final.state'), 'the kept copy is merged and synced on the next visit')
}
// 6. not signed in / no db namespace / storage blocked
{
  let r = await load(fakeLs(), fakeDb({}, { noUser: true }).claude).open(['state'])
  ok(r.mode === 'local', 'not signed in: local mode')
  r = await load(fakeLs(), fakeDb({}, { noDb: true }).claude).open(['state'])
  ok(r.mode === 'local', 'no database namespace: local mode')
  const S = load(fakeLs({}, true))
  r = await S.open(['state'])
  S.save('state', { a: 1 })
  ok(r.mode === 'memory' && (await S.read('state')).a === 1, 'blocked storage: memory mode still serves this visit')
}
// 7. writes to one document never overlap, and the last value wins
{
  const data = {}, f = fakeDb(data), S = load(fakeLs(), f.claude)
  await S.open(['state'])
  for (let i = 0; i < 5; i++) S.save('state', { i })
  await tick(10)
  ok(JSON.parse(data['data/users/u1/state'].json).i === 4 && f.log.sets.length <= 2, 'rapid saves collapse to at most two writes; last value wins')
}
// 7b. load(): documents opened on demand (free-response work) follow the same rules as open()
{
  // local mode
  const ls = fakeLs({ 'apchem-final.frqw-a': JSON.stringify({ text: { x: 'old' } }) })
  let S = load(ls); await S.open(['state'])
  let r = await S.load('frqw-a', { merge: mergeText })
  ok(r.sure && r.value.text.x === 'old', 'load in local mode reads this browser')
  S.save('frqw-a', { text: { x: 'new' } }, 0)
  ok(JSON.parse(ls.m.get('apchem-final.frqw-a')).text.x === 'new' && (await S.load('frqw-a')).value.text.x === 'new', 'load after a save in this visit gives the saved value')
  // database: a certain read, then saves go to the database only
  const data = { 'data/users/u1/frqw-b': { json: JSON.stringify({ text: { a: 'db' } }), at: 1 } }, f = fakeDb(data), ls2 = fakeLs()
  S = load(ls2, f.claude); await S.open(['state'])
  r = await S.load('frqw-b', { merge: mergeText })
  ok(r.sure && r.value.text.a === 'db', 'load in database mode reads the stored copy')
  S.save('frqw-b', { text: { a: 'db', b: 'typed' } }); await tick(5)
  ok(JSON.parse(data['data/users/u1/frqw-b'].json).text.b === 'typed' && ls2.m.size === 0, 'saves after a certain load go to the database only')
  ok((await S.load('frqw-missing')).value === null, 'loading a missing document gives null')
  // the database read fails: saves stay in this browser and never overwrite the stored copy; the next load merges them
  const data3 = { 'data/users/u1/frqw-c': { json: JSON.stringify({ text: { a: 'kept in db' } }), at: 1 } }, ls3 = fakeLs()
  let f3 = fakeDb(data3, { failGets: true })
  S = load(ls3, f3.claude)
  await S.open([]) // nothing to read at boot, so the database mode starts
  ok(S.mode() === 'db', 'database mode with no boot documents')
  r = await S.load('frqw-c', { merge: mergeText })
  ok(!r.sure && r.value === null, 'a failed read is reported as not sure')
  S.save('frqw-c', { text: { b: 'typed offline' } }); await tick(5)
  ok(JSON.parse(data3['data/users/u1/frqw-c'].json).text.a === 'kept in db' && f3.log.sets.length === 0 && ls3.m.has('apchem-final.frqw-c'), 'after a failed read, saves stay in this browser and the database copy is untouched')
  f3 = fakeDb(data3); S = load(ls3, f3.claude); await S.open([])
  r = await S.load('frqw-c', { merge: mergeText }); await tick(5)
  ok(r.sure && r.value.text.a === 'kept in db' && r.value.text.b === 'typed offline', 'the next certain load merges the browser copy with the stored one')
  ok(JSON.parse(data3['data/users/u1/frqw-c'].json).text.b === 'typed offline' && !ls3.m.has('apchem-final.frqw-c'), 'the merged copy is synced and the browser copy removed')
  // retry in the same visit once the database answers
  const data4 = { 'data/users/u1/frqw-d': { json: JSON.stringify({ text: { a: 'db' } }), at: 1 } }, ls4 = fakeLs()
  const flaky = fakeDb(data4, { failGets: true })
  S = load(ls4, flaky.claude); await S.open([])
  await S.load('frqw-d', { merge: mergeText })
  S.save('frqw-d', { text: { c: 'now' } }); await tick(5)
  ok(!('text' in JSON.parse(data4['data/users/u1/frqw-d'].json) && JSON.parse(data4['data/users/u1/frqw-d'].json).text.c), 'unsure document is not written to the database')
  // memory mode
  const Sm = load(fakeLs({}, true)); await Sm.open(['state'])
  Sm.save('frqw-e', { text: { a: 1 } })
  ok((await Sm.load('frqw-e')).value.text.a === 1, 'memory mode: load serves what this visit saved')
}
// 9. view-only viewer (can('data.write') is false): this browser from the start, the database is never read or written
{
  const ls = fakeLs({ 'apchem-final.state': JSON.stringify({ mine: 1 }) }), data = { 'data/users/u1/state': { json: JSON.stringify({ from: 'db' }), at: 1 } }
  const f = fakeDb(data, { can: false, refuse: true }), S = load(ls, f.claude)
  let modes = []
  S.onChange(m => modes.push(m))
  const r = await S.open(['state', 'session'], { merge })
  ok(r.mode === 'local' && S.mode() === 'local' && S.readOnly() && S.canWrite() === false, 'can false: local mode from the start, read-only')
  ok(r.docs.state.mine === 1 && f.log.gets === 0, 'can false: the browser copy is used and the database is not read')
  S.save('state', { mine: 2 }); S.save('att-1', { a: 1 }); await tick(5)
  ok(JSON.parse(ls.m.get('apchem-final.state')).mine === 2 && ls.m.has('apchem-final.att-1') && !f.log.refused && f.log.sets.length === 0, 'can false: saves go to this browser and nothing is written to the database')
  ok(JSON.parse(data['data/users/u1/state'].json).from === 'db', 'can false: the database copy is untouched')
  ok(modes.join() === 'local' && S.error() === null, 'can false: listeners hear local mode once, with no error')
}
// 10. not told (null) and a refused write: switch to this browser for the rest of the visit, keeping everything saved so far
{
  const ls = fakeLs(), data = { 'data/users/u1/state': { json: JSON.stringify({ old: 'db' }), at: 1 } }
  const f = fakeDb(data, { can: null, refuse: true }), S = load(ls, f.claude), heard = []
  S.onChange((m, e) => heard.push([m, e]))
  const r = await S.open(['state', 'session'], { merge })
  ok(r.mode === 'db' && !S.readOnly() && S.canWrite() === null && r.docs.state.old === 'db', 'can null: database mode while nothing has been refused')
  S.save('session', { q: 1 }, 50) // delayed, still pending when the refusal arrives
  S.save('att-2', { kept: true })
  S.save('state', { old: 'db', more: 1 })
  await tick(20)
  ok(S.mode() === 'local' && S.readOnly() && S.canWrite() === false, 'can null + refused write: local mode for the rest of the visit')
  ok(JSON.parse(ls.m.get('apchem-final.state')).more === 1 && JSON.parse(ls.m.get('apchem-final.att-2')).kept && JSON.parse(ls.m.get('apchem-final.session')).q === 1, 'everything saved this visit (including a pending save) is kept in this browser')
  ok(heard.some(h => h[0] === 'local' && h[1] === null) && S.error() === null, 'listeners are told about local mode, without an error (the footer updates)')
  const refusedBefore = f.log.refused
  S.save('state', { old: 'db', more: 2 }); await tick(60)
  ok(JSON.parse(ls.m.get('apchem-final.state')).more === 2 && f.log.refused === refusedBefore, 'later saves go to this browser only')
  ok(JSON.parse(data['data/users/u1/state'].json).old === 'db' && !('more' in JSON.parse(data['data/users/u1/state'].json)), 'the database copy is never overwritten')
  ok((await S.read('att-2')).kept === true && (await S.load('frqw-x')).sure, 'reads and loads keep working in this browser')
  // 12. a later visit with write access merges the browser copy into the database, as for a failed write
  const f2 = fakeDb(data, { can: true }), S2 = load(ls, f2.claude)
  const r2 = await S2.open(['state', 'session'], { merge: (n, stored, local) => n === 'state' ? Object.assign({}, stored, local) : local })
  await tick(10)
  ok(r2.mode === 'db' && !S2.readOnly() && r2.merged.join() === 'state,session' && r2.docs.state.more === 2 && r2.docs.state.old === 'db', 'later visit with write access: the browser copy is merged with the stored one')
  ok(JSON.parse(data['data/users/u1/state'].json).more === 2 && !ls.m.has('apchem-final.state') && !ls.m.has('apchem-final.session'), 'the merged copy is written to the database and the browser copy removed')
}
// 11. can true: database mode exactly as before, and a refused write is kept locally and reported (never a switch)
{
  const ls = fakeLs(), data = {}
  const f = fakeDb(data, { can: true, failWrites: true, failCode: 'invalid_argument' }), S = load(ls, f.claude)
  let seen = null
  S.onChange((m, e) => { seen = e })
  const r = await S.open(['state'], { merge })
  ok(r.mode === 'db' && S.canWrite() === true && f.log.gets === 1, 'can true: database mode, the database is read')
  S.save('state', { v: 9 }); await tick(5)
  ok(S.mode() === 'db' && !S.readOnly() && ls.m.has('apchem-final.state') && seen && seen.code === 'invalid_argument', 'can true: a refused write keeps database mode, keeps a local copy and reports the error')
  const ok2 = fakeDb({}, { can: true }), S3 = load(fakeLs(), ok2.claude)
  await S3.open(['state']); S3.save('state', { a: 1 }); await tick(5)
  ok(ok2.log.sets.join() === 'state', 'can true: saves are written to the database')
}
// 11b. can null and a refusal of a body too large to judge: no switch (the size, not access, may be the reason)
{
  const ls = fakeLs(), f = fakeDb({}, { can: null, refuse: true }), S = load(ls, f.claude)
  await S.open(['state'])
  S.save('state', { big: 'x'.repeat(250000) }); await tick(5)
  ok(S.mode() === 'db' && !S.readOnly() && ls.m.has('apchem-final.state') && S.error() && S.error().code === 'invalid_argument', 'a refused oversized body is kept locally and reported, without switching modes')
}
// 11c. can null for the owner or an Editor (outside Editors are usually not told): a refused write never switches to this browser
for (const who of [{ isOwner: true, canEdit: true }, { isOwner: false, canEdit: true }]) {
  const label = who.isOwner ? 'owner' : 'Editor'
  const ls = fakeLs(), data = { 'data/users/u1/state': { json: JSON.stringify({ old: 'db' }), at: 1 } }
  const f = fakeDb(data, Object.assign({ can: null, refuse: true }, who)), S = load(ls, f.claude)
  const r = await S.open(['state'], { merge })
  ok(r.mode === 'db' && S.canWrite() === true && r.docs.state.old === 'db', label + ' not told: database mode, and the Store counts it as allowed to write')
  S.save('state', { old: 'db', n: 1 }); await tick(5)
  S.save('state', { old: 'db', n: 2 }); await tick(5)
  ok(S.mode() === 'db' && !S.readOnly() && S.error() && S.error().code === 'invalid_argument' && JSON.parse(ls.m.get('apchem-final.state')).n === 2,
    label + ' not told + refused writes: stays in database mode, keeps a local copy and reports the error')
  ok(f.log.refused === 2, label + ': one write per save, no retry loop (' + f.log.refused + ' refused writes for 2 saves)')
}
// 11d. can null, a body under the size limit in characters but over it in bytes (quotes escaped, accented letters): no switch
{
  const ls = fakeLs(), f = fakeDb({}, { can: null, refuse: true }), S = load(ls, f.claude)
  await S.open(['state'])
  const big = { a: Array.from({ length: 28000 }, () => '"é"') } // about 224 000 characters, about 420 000 bytes once stored
  ok(JSON.stringify(big).length < 240000, 'the test body is under 240 000 characters (' + JSON.stringify(big).length + ')')
  S.save('state', big); await tick(5)
  ok(S.mode() === 'db' && !S.readOnly() && S.error() && S.error().code === 'invalid_argument', 'a refused body that is over the limit in stored bytes is reported, without switching modes')
}
// 12. readSure(): like read(), but says whether a missing value is certain (a backup must not leave out a document it could not read)
{
  const data = { 'data/users/u1/learn': { json: JSON.stringify({ done: { '1.1': 5 } }), at: 1 } }, beh = {}
  const ls = fakeLs(), f = fakeDb(data, beh), S = load(ls, f.claude)
  await S.open(['state'])
  let r = await S.readSure('learn')
  ok(r.sure && r.value.done['1.1'] === 5, 'readSure: a stored document is read for certain')
  r = await S.readSure('recall-u3')
  ok(r.sure && r.value === null, 'readSure: a document the database certainly does not have is null and sure')
  S.save('state', { a: 1 }); await tick(5)
  r = await S.readSure('state')
  ok(r.sure && r.value.a === 1, 'readSure: a document saved this visit comes from memory')
  beh.failGets = true
  r = await S.readSure('recall')
  ok(!r.sure && r.value === null, 'readSure: a failed read is not sure (read() would answer a plain null)')
  ok((await S.read('recall')) === null, 'read() still answers null for a failed read, as before')
  const ls2 = fakeLs({ 'apchem-final.learn': JSON.stringify({ v: 1 }) }), S2 = load(ls2)
  await S2.open(['state'])
  r = await S2.readSure('learn')
  ok(r.sure && r.value.v === 1, 'readSure in local mode reads this browser, for certain')
}
// 13. fresh(): what is saved now, past this page's own copy (another tab or device may have saved since)
{
  const key = 'data/users/u1/learn', data = { [key]: { json: JSON.stringify({ n: 1 }), at: 1 } }, beh = {}, f = fakeDb(data, beh), S = load(fakeLs(), f.claude)
  ok(!(await S.fresh('learn')).sure, 'fresh: not sure before the store is open')
  await S.open(['state']); await S.load('learn')
  data[key] = { json: JSON.stringify({ n: 2 }), at: 2 }
  let r = await S.fresh('learn')
  ok(r.sure && r.value.n === 2 && (await S.load('learn')).value.n === 1, 'fresh: reads the database again; this page\'s own copy is left as it was')
  r = await S.fresh('recall')
  ok(r.sure && r.value === null, 'fresh: a document that does not exist is null and sure')
  beh.failGets = true
  r = await S.fresh('learn')
  ok(!r.sure && r.value === null && f.log.sets.length === 0, 'fresh: a failed read is not sure, and nothing is ever written')
  const ls = fakeLs({ 'apchem-final.learn': JSON.stringify({ n: 1 }) }), S2 = load(ls)
  await S2.open(['state']); await S2.load('learn')
  ls.setItem('apchem-final.learn', JSON.stringify({ n: 3 }))
  ok((await S2.fresh('learn')).value.n === 3, 'fresh in local mode reads what another tab saved in this browser')
}
// 8. a database that never answers falls back after the timeout (slow test)
if (process.argv.includes('--slow')) {
  const ls = fakeLs({ 'apchem-final.state': JSON.stringify({ keep: 1 }) }), f = fakeDb({}, { hang: true }), S = load(ls, f.claude)
  const t0 = Date.now(), r = await S.open(['state'])
  ok(r.mode === 'local' && r.docs.state.keep === 1 && Date.now() - t0 < 11000, 'hung database: local mode after 10 s with the local copy intact')
}
console.log(fails ? `\n${fails} store check(s) FAILED` : '\nAll store checks passed.')
process.exit(fails ? 1 : 0)
