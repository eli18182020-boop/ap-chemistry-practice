// Logic tests for site/cloud.js (App.Cloud) against fake platform namespaces: node tests/cloud.test.mjs
// The browser suite tests/browser/e2e-cloud.mjs covers photos, live listeners and the rules with tests/browser/mock-claude.js.
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = { store: fs.readFileSync(path.join(ROOT, 'site/store.js'), 'utf8'), cloud: fs.readFileSync(path.join(ROOT, 'site/cloud.js'), 'utf8') }
let fails = 0, checks = 0
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.log('  FAIL: ' + msg) } }
const tick = ms => new Promise(r => setTimeout(r, ms))
const J = x => JSON.stringify(x)

/** A fresh window with Store and Cloud loaded. claude: the fake window.claude, or nothing. */
function load(claude) {
  const win = { console, Date, Math, JSON, Promise, setTimeout, clearTimeout, Object, Error, TypeError, WeakMap }
  if (claude) win.claude = claude
  win.window = win
  vm.createContext(win)
  vm.runInContext(SRC.store, win)
  vm.runInContext(SRC.cloud, win)
  return win.App.Cloud
}
/** A fake platform. role: owner | editor | contributor (interact: writes and uploads, not canEdit) | viewer. b: { can (true|false|null|'none'), noAssets, noSample, images, hang, writeFail: [codes...], names } */
function platform(role, b = {}) {
  const docs = {}, log = { sets: [], active: 0, maxActive: 0, profiles: [] }
  const uid = b.uid === undefined ? 'u_' + role : b.uid
  const fails = (b.writeFail || []).slice()
  const doc = p => {
    if (!/^[^/]+(\/[^/]+\/[^/]+)*\/[^/]+$/.test(p) || p.split('/').length % 2) throw new TypeError('bad path ' + p)
    return {
      path: p,
      get: async () => ({ exists: p in docs, data: () => docs[p], metadata: { fromCache: false } }),
      set: async v => { log.active++; log.maxActive = Math.max(log.maxActive, log.active); await tick(5); log.active--; const f = fails.shift(); if (f) throw { code: f, message: 'fake ' + f }; log.sets.push(p); docs[p] = v },
      delete: async () => { delete docs[p] },
      onSnapshot: (next, error) => { log.listen = { next, error }; return () => { log.unsubbed = (log.unsubbed || 0) + 1 } }
    }
  }
  const db = { doc, collection: c => ({ path: c, doc: n => doc(c + '/' + n), onSnapshot: (n, e) => { log.listen = { next: n, error: e }; return () => {} } }) }
  const user = { id: async () => uid, isOwner: async () => role === 'owner', canEdit: async () => role === 'owner' || role === 'editor',
    profiles: async ids => { log.profiles.push(ids.slice()); const o = {}; ids.forEach(id => { o[id] = { id, name: (b.names || {})[id] || '' } }); return o } }
  if (b.can !== 'none') user.can = async n => (n === 'data.write' ? (b.can === undefined ? role !== 'viewer' : b.can) : null)
  const assetsNs = { upload: async (blob, o) => { log.upload = o; const f = (b.uploadFail || []).shift(); if (f) throw { code: f, message: 'Platform says ' + f }; return { id: 'a'.repeat(32), url: '/_blob/' + 'a'.repeat(32), sizeBytes: blob.size, contentType: o.type } } }
  const sample = async () => ({ text: 'x', truncated: false })
  sample.limits = async () => (b.images === false ? { maxPromptBytes: 1 } : { maxPromptBytes: 1, images: { maxCount: 4, maxInputBytes: 1, mediaTypes: ['image/jpeg'] } })
  const ns = { db, user, assets: b.noAssets || role === 'viewer' ? null : assetsNs, sample: b.noSample ? null : sample }
  return { docs, log, claude: { use: name => b.hang ? new Promise(() => {}) : Promise.resolve(ns[name] || null) } }
}

// 1. no window.claude
{
  const C = load()
  const i = await C.ready()
  ok(i.reason === 'no-claude' && i.db === null && i.user === null && i.assets === null && i.sample === null && i.uid === null && i.canWrite === null && !i.isOwner && !i.canUpload && !i.images && !i.signedIn, 'no window.claude: all null, reason no-claude')
  ok((await C.ready()) === i && C.info() === i, 'ready() is memoized and info() returns the same object')
  ok(/Open this page in Claude/.test(C.who()) && !C.mayWrite(), 'who() explains, and nothing can be written')
  const e = await C.save('asks/u/items/x', { v: 1 }).then(() => null, e => e)
  ok(e && e.code === 'no_db' && typeof e.message === 'string' && e.message.length > 10, 'save() without a database rejects no_db with a sentence')
  ok(J(await C.names(['a', 'b'])) === J({ a: 'Someone', b: 'Someone' }), 'names() without the platform gives Someone')
}
// 2. the owner, an Editor, a viewer, can() not told, no answer at all
{
  let f = platform('owner'), C = load(f.claude), i = await C.ready()
  ok(i.uid === 'u_owner' && i.isOwner && i.canEdit && i.canWrite === true && i.canUpload && i.images && i.signedIn && i.reason === '' && typeof i.sample === 'function', 'owner: every field')
  ok(/You own this page/.test(C.who()) && C.mayWrite(), 'owner: who() and mayWrite()')
  f = platform('editor'); C = load(f.claude); i = await C.ready()
  ok(!i.isOwner && i.canEdit && i.canWrite === true && i.canUpload && i.reason === '' && /photos/.test(C.who()), 'Editor: canEdit but not isOwner')
  f = platform('viewer'); C = load(f.claude); i = await C.ready()
  ok(!i.isOwner && !i.canEdit && i.canWrite === false && !i.canUpload && i.reason === 'view-only' && i.db && i.sample && /view-only/.test(C.who()) && !C.mayWrite(), 'Viewer: view-only, no uploads, but Claude still available')
  ok(/You can still ask Claude/.test(C.who()) && /questions stay on this device/.test(C.who()) && /Photos can be sent to the page owner another way/.test(C.who()) && !/edit access|ask the page owner/i.test(C.who()),
    'Viewer: who() says what view-only access allows and does not tell them to ask for edit access: “' + C.who() + '”')
  f = platform('viewer', { noSample: true }); C = load(f.claude); i = await C.ready()
  ok(/view-only/.test(C.who()) && !/Claude/.test(C.who()) && /page owner another way/.test(C.who()), 'Viewer without Claude in this view: who() does not offer asking Claude: “' + C.who() + '”')
  f = platform('contributor', { can: 'none' }); C = load(f.claude); i = await C.ready()
  ok(i.canWrite === null && i.reason === '' && C.mayWrite(), 'can() missing: canWrite null, writing may be tried')
  f = platform('editor', { can: null }); C = load(f.claude); i = await C.ready()
  ok(i.canWrite === true && i.reason === '' && C.mayWrite(), 'can() not told for an Editor (outside Editors usually are not): canWrite true, because canEdit is true')
  f = platform('owner', { can: null }); C = load(f.claude); i = await C.ready()
  ok(i.canWrite === true && C.mayWrite(), 'can() not told for the owner: canWrite true')
  f = platform('editor', { images: false, noSample: false }); C = load(f.claude); i = await C.ready()
  ok(!i.images && i.imageLimits === null, 'no images in sample.limits(): images false')
  f = platform('editor', { uid: null }); C = load(f.claude); i = await C.ready()
  ok(i.reason === 'signed-out' && !i.signedIn && i.canWrite === false && !i.canUpload, 'no user id: signed-out')
  f = platform('owner', { hang: true }); C = load(f.claude); C.T.use = 40; C.T.call = 40
  const t0 = Date.now(); i = await C.ready()
  ok(i.reason === 'no-db' && i.db === null && Date.now() - t0 < 1000, 'use() that never answers: ready() still resolves (time limit), reason no-db')
}
// 3. markReadOnly and refused writes
{
  let f = platform('contributor', { can: null, writeFail: ['invalid_argument'] }), C = load(f.claude), heard = 0
  C.on('change', () => heard++)
  await C.ready()
  const e = await C.save('asks/u_contributor/items/a1', { v: 1, text: 'hi' }).then(() => null, e => e)
  ok(e && e.code === 'read_only' && C.info().canWrite === false && C.info().reason === 'view-only' && heard === 1, 'can null + a refused write to the own subtree: read_only, canWrite false, one change event')
  const e2 = await C.save('asks/u_contributor/items/a2', { v: 1 }).then(() => null, e => e)
  ok(e2 && e2.code === 'read_only' && f.log.sets.length === 0, 'after that, writes are not even tried')
  C.markReadOnly()
  ok(heard === 1, 'markReadOnly() emits change only once')
  f = platform('editor', { writeFail: ['invalid_argument'] }); C = load(f.claude); heard = 0; C.on('change', () => heard++); await C.ready()
  const e3 = await C.save('review/u_x/items/a1', { v: 1, status: 'approved', at: 1 }).then(() => null, e => e)
  ok(e3 && e3.code === 'invalid_argument' && C.info().canWrite === true && heard === 0, 'a refused write outside the own subtree does not make the visit read-only')
  f = platform('contributor', { can: null, writeFail: ['invalid_argument'] }); C = load(f.claude); heard = 0; C.on('change', () => heard++); await C.ready()
  const e3b = await C.save('review/u_contributor/items/a1', { v: 1, status: 'approved', at: 1 }).then(() => null, e => e)
  ok(e3b && e3b.code === 'invalid_argument' && C.info().canWrite === null && C.mayWrite() && heard === 0, 'can null + a refused write to the viewer\'s own review/<uid>/items (owner-only for writes): an error, not view-only')
  f = platform('contributor', { writeFail: ['invalid_argument'] }); C = load(f.claude); heard = 0; C.on('change', () => heard++); await C.ready()
  const e4 = await C.save('teacher/u_contributor/items/b', { v: 1 }).then(() => null, e => e)
  ok(e4 && e4.code === 'invalid_argument' && C.info().canWrite === true && C.mayWrite() && heard === 0, 'can true + refused own write: reported as an error, never view-only (the platform said this viewer may write)')
  for (const role of ['owner', 'editor']) {
    f = platform(role, { can: null, writeFail: ['invalid_argument', 'invalid_argument'] }); C = load(f.claude); heard = 0; C.on('change', () => heard++); await C.ready()
    const e5 = await C.save('teacher/u_' + role + '/items/b', { v: 1 }).then(() => null, e => e)
    C.markReadOnly()
    const e6 = await C.save('asks/u_' + role + '/items/c', { v: 1 }).then(() => null, e => e)
    ok(e5 && e5.code === 'invalid_argument' && e6 && e6.code === 'invalid_argument' && C.info().canWrite === true && C.info().reason === '' && heard === 0 && C.mayWrite(),
      role + ' (can not told) + refused own writes and markReadOnly(): errors are reported, but the visit never turns view-only')
  }
  f = platform('owner', { can: null }); C = load(f.claude); C.markReadOnly(); let i = await C.ready()
  ok(i.canWrite === true && i.reason === '', 'markReadOnly() before ready() does nothing for the owner')
  f = platform('contributor'); C = load(f.claude); C.markReadOnly(); i = await C.ready()
  ok(i.canWrite === false && i.reason === 'view-only', 'markReadOnly() before ready() is applied when ready() resolves')
  // the Store sees a refusal first (not told, then refused): Cloud follows it
  const f2 = platform('contributor', { can: null, writeFail: ['invalid_argument'] })
  const win = { console, Date, Math, JSON, Promise, setTimeout, clearTimeout, Object, Error, TypeError, WeakMap, claude: f2.claude, localStorage: { getItem: () => null, setItem () {}, removeItem () {} } }
  win.window = win; vm.createContext(win); vm.runInContext(SRC.store, win); vm.runInContext(SRC.cloud, win)
  await win.Store.open(['state']); await win.App.Cloud.ready()
  win.Store.save('state', { a: 1 }); await tick(40)
  ok(win.Store.readOnly() && win.App.Cloud.info().canWrite === false, 'a write the progress Store saw refused makes Cloud read-only too')
  // an Editor who is not told (the usual case for an outside Editor): the Store keeps database mode after a refusal, and so does Cloud
  const f3 = platform('editor', { can: null, writeFail: ['invalid_argument'] })
  const w3 = { console, Date, Math, JSON, Promise, setTimeout, clearTimeout, Object, Error, TypeError, WeakMap, claude: f3.claude, localStorage: { getItem: () => null, setItem () {}, removeItem () {} } }
  w3.window = w3; vm.createContext(w3); vm.runInContext(SRC.store, w3); vm.runInContext(SRC.cloud, w3)
  await w3.Store.open(['state']); await w3.App.Cloud.ready()
  w3.Store.save('state', { a: 1 }); await tick(40)
  ok(w3.Store.mode() === 'db' && !w3.Store.readOnly() && w3.Store.canWrite() === true && w3.App.Cloud.info().canWrite === true, 'Editor not told + a refused progress write: the Store stays in database mode and Cloud stays writable')
}
// 4. save(): queue, retry, limits
{
  const fb = platform('editor'), Cb = load(fb.claude)
  const eb = await Cb.save('asks/u_editor/items/big', { v: 1, text: 'é'.repeat(130000) }).then(() => null, e => e)
  ok(eb && eb.code === 'too_long' && !fb.log.sets.length, 'the 240 KB limit counts UTF-8 bytes: 130 000 accented letters are too long before anything is sent')
}
{
  let f = platform('editor', { writeFail: ['unavailable'] }), C = load(f.claude)
  await C.save('asks/u_editor/items/r1', { v: 1 })
  ok(f.log.sets.join() === 'asks/u_editor/items/r1', 'unavailable is retried once, then the write lands')
  f = platform('editor', { writeFail: ['unavailable', 'unavailable'] }); C = load(f.claude)
  const e = await C.save('asks/u_editor/items/r2', { v: 1 }).then(() => null, e => e)
  ok(e && e.code === 'unavailable' && e.kind === 'db' && /connection/i.test(e.message), 'unavailable twice: rejects with a sentence')
  f = platform('editor'); C = load(f.claude)
  await Promise.all([1, 2, 3, 4].map(n => C.save('asks/u_editor', { v: 1, n })))
  ok(f.log.maxActive === 1 && f.docs['asks/u_editor'].n === 4, 'writes to one document run one at a time, in order (last wins)')
  ok((await C.save('asks/u_editor/items/big', { t: 'x'.repeat(250000) }).then(() => null, e => e)).code === 'too_long', 'a body over 240 KB is refused before sending')
  ok((await C.save('asks/u_editor/items/arr', [1, 2]).then(() => null, e => e)).code === 'bad_body', 'a body that is not a plain object is refused')
  ok((await C.save('asks/u_editor/items', { v: 1 }).then(() => null, e => e)).code === 'bad_path', 'a path that is not a document path is refused')
  f = platform('editor', { writeFail: ['quota_exceeded'] }); C = load(f.claude)
  ok(/storage is full/.test((await C.save('asks/u_editor/items/q', { v: 1 }).then(() => null, e => e)).message), 'quota_exceeded gets its own sentence')
  f = platform('editor'); C = load(f.claude)
  await C.touchIndex('teacher', 3)
  const ix = f.docs['teacher/u_editor']
  ok(ix && ix.v === 1 && ix.n === 3 && typeof ix.updated === 'number', 'touchIndex writes { v: 1, n, updated } at <prefix>/<uid>')
  f.docs['asks/u_editor/items/z'] = Object.freeze({ v: 1, text: 'q' })
  const rd = await C.read('asks/u_editor/items/z')
  ok(rd.exists && rd.data.text === 'q' && !Object.isFrozen(rd.data) && rd.fromCache === false, 'read() gives an editable copy')
  ok(!(await C.read('asks/u_editor/items/none')).exists, 'read() of a missing document: exists false')
}
// 5. listen(): loading time limit, errors, the subscription cap
{
  const f = platform('owner'), C = load(f.claude)
  C.T.slow = 30
  await C.ready()
  let slow = 0, got = 0, er = null
  let stop = C.listen(C.info().db.doc('asks/u/items/x'), { next: () => got++, slow: () => slow++, error: e => { er = e } })
  await tick(60)
  ok(slow === 1, 'slow() fires when nothing arrives within the time limit')
  f.log.listen.next({ metadata: { fromCache: false } })
  ok(got === 1, 'next() receives snapshots')
  f.log.listen.error({ code: 'revoked', message: 'gone' })
  ok(er && er.code === 'revoked' && /Reload/.test(er.message), 'error() gets a sentence')
  f.log.listen.next({ metadata: { fromCache: false } })
  ok(got === 1, 'after an error the listener is dead')
  stop()
  slow = 0
  stop = C.listen(C.info().db.doc('asks/u/items/y'), { next: () => {}, slow: () => slow++ })
  f.log.listen.next({ metadata: { fromCache: true } })
  f.log.listen.next({ metadata: { fromCache: false } })
  await tick(60)
  ok(slow === 0, 'a fromCache:false snapshot clears the loading timer')
  stop(); stop()
  const stops = []
  for (let k = 0; k < 60; k++) stops.push(C.listen(C.info().db.doc('a/b'), {}))
  let capErr = null
  C.listen(C.info().db.doc('a/b'), { error: e => { capErr = e } })
  await tick(5)
  ok(capErr && capErr.code === 'resource_exhausted', 'the 61st listener gets resource_exhausted')
  stops.forEach(s => s())
  let fine = null
  const s2 = C.listen(C.info().db.doc('a/b'), { error: e => { fine = e } })
  await tick(5)
  ok(fine === null, 'closing listeners frees their places')
  s2()
}
// 6. names()
{
  const f = platform('owner', { names: { u_a: 'Ana', u_b: '' } }), C = load(f.claude)
  const n = await C.names(['u_a', 'u_b', 'u_owner', 'u_a'])
  ok(J(n) === J({ u_a: 'Ana', u_b: 'Someone', u_owner: 'You' }), 'names(): resolved name, Someone for an empty one, You for the viewer: ' + J(n))
  await C.names(['u_a'])
  ok(f.log.profiles.length === 1, 'resolved names are cached for the visit')
}
// 7. upload() and photo checks that need no canvas
{
  let f = platform('editor'), C = load(f.claude)
  const blob = { size: 1234, type: 'image/jpeg' }
  const r = await C.upload({ blob, w: 800, h: 600 })
  ok(J(r) === J({ id: 'a'.repeat(32), w: 800, h: 600, type: 'image/jpeg' }) && f.log.upload.type === 'image/jpeg', 'upload() returns { id, w, h, type } and passes the true type')
  f = platform('editor', { uploadFail: ['store_unavailable'] }); C = load(f.claude)
  ok((await C.upload({ blob, w: 1, h: 1 })).id.length === 32, 'store_unavailable is retried once')
  f = platform('editor', { uploadFail: ['unsupported_type'] }); C = load(f.claude)
  const e = await C.upload({ blob, w: 1, h: 1 }).then(() => null, e => e)
  ok(e && e.code === 'unsupported_type' && e.message === 'Platform says unsupported_type', 'unsupported_type shows the platform\'s message as it is')
  f = platform('editor', { uploadFail: ['rate_limited', 'rate_limited'] }); C = load(f.claude)
  const e2 = await C.upload({ blob, w: 1, h: 1 }).then(() => null, e => e)
  ok(e2 && e2.code === 'rate_limited' && /uploads/.test(e2.message) && f.log.upload, 'rate_limited is not retried and gets the uploads sentence')
  f = platform('viewer'); C = load(f.claude)
  ok((await C.upload({ blob, w: 1, h: 1 }).then(() => null, e => e)).code === 'no_assets', 'a viewer cannot upload: no_assets')
  f = platform('editor'); C = load(f.claude)
  const e3 = await C.upload({ blob: { size: 10, type: 'text/html' }, w: 1, h: 1 }).then(() => null, e => e)
  const e4 = await C.upload({ size: 10, type: 'image/svg+xml' }).then(() => null, e => e)
  ok(e3 && e3.code === 'not_image' && e4 && e4.code === 'not_image' && !f.log.upload, 'upload() sends photos only: HTML or SVG is refused before anything is sent')
  ok((await C.prepImage({ size: 10, type: 'text/plain', name: 'a.txt' }).then(() => null, e => e)).code === 'not_image', 'prepImage: a text file is not a photo')
  ok((await C.prepImage({ size: 26 * 1024 * 1024, type: 'image/png', name: 'a.png' }).then(() => null, e => e)).code === 'too_big', 'prepImage: over 25 MB is refused before decoding')
  ok((await C.prepImage(null).then(() => null, e => e)).code === 'not_image' && (await C.prepImage({ size: 5, type: '', name: 'notes.docx' }).then(() => null, e => e)).code === 'not_image', 'prepImage: nothing, or a file that is not a picture')
  C.revoke('blob:nothing'); C.revoke(null)
  ok(true, 'revoke() ignores what it did not make')
}
// 8. ids, addresses and error sentences
{
  const C = load()
  const ids = []
  for (let k = 0; k < 5; k++) { ids.push(C.newId()); await tick(2) }
  ok(ids.every(id => /^[0-9a-z]{15}$/.test(id) && C.isId(id)) && J(ids.slice().sort()) === J(ids), 'newId(): 15 letters and digits, sortable by time')
  ok(C.blobUrl('abcDEF123_-xyz') === '/_blob/abcDEF123_-xyz' && C.blobUrl('../x') === '' && C.blobUrl('a/b') === '' && C.blobUrl('x?y=1') === '' && C.blobUrl('') === '' && C.blobUrl(null) === '' && C.blobUrl('.hidden') === '', 'blobUrl() only for safe ids')
  const GENERIC = 'Something went wrong. Try again.'
  const codes = {
    db: ['invalid_argument', 'resource_exhausted', 'quota_exceeded', 'unavailable', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'transform_error', 'queue_overflow'],
    assets: ['invalid_request', 'too_large', 'unsupported_type', 'quota_or_state', 'not_uploader', 'rate_limited', 'upstream_auth', 'capability_disabled', 'store_unavailable', 'upstream_error', 'not_granted', 'capability_removed', 'transform_error'],
    sample: ['invalid_request', 'prompt_too_large', 'images_unavailable', 'tools_unavailable', 'image_rejected', 'cancelled', 'not_granted', 'session_expired', 'sampling_disabled', 'not_declared', 'rate_limited', 'refused', 'empty_completion', 'invalid_json', 'upstream_error', 'capability_disabled', 'capability_removed', 'transform_error', 'queue_overflow']
  }
  for (const [kind, list] of Object.entries(codes)) {
    const texts = list.map(c => C.errorText({ code: c, message: '' }, kind))
    ok(texts.every(t => typeof t === 'string' && t.length > 5 && t !== GENERIC && /\.$/.test(t)), kind + ': every code has its own sentence')
  }
  ok(C.errorText({ code: 'rate_limited' }, 'sample') !== C.errorText({ code: 'rate_limited' }, 'assets'), 'shared codes read differently per capability')
  ok(/usage limit/.test(C.errorText({ code: 'rate_limited', reason: 'usage_limit' }, 'sample')), 'rate_limited for the usage limit says so')
  ok(C.errorText({ code: 'unsupported_type', message: 'Only images here.' }, 'assets') === 'Only images here.', 'unsupported_type: the platform message as it is')
  ok(C.errorText({ code: 'brand_new_code' }, 'db') === C.errorText('unavailable', 'db') && C.errorText({ code: 'brand_new_code' }, 'sample') === C.errorText('upstream_error', 'sample'), 'unknown codes: db reads as unavailable, sample as upstream_error')
  ok(C.errorText('timeout') && C.errorText('heic') && C.errorText('read_only') && C.errorText(null) === GENERIC, 'Cloud\'s own codes and nothing at all')
  const p = await C.withTimeout(new Promise(() => {}), 20).then(() => null, e => e)
  ok(p && p.code === 'timeout' && /too long/.test(p.message), 'withTimeout() rejects { code: timeout } with a sentence')
}
console.log(fails ? `\n${fails} of ${checks} cloud check(s) FAILED` : `\nAll ${checks} cloud checks passed.`)
process.exit(fails ? 1 : 0)
