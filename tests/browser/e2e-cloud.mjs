// Browser checks for the platform features behind the Ask Claude and Teacher format tabs, run against tests/browser/mock-claude.js
// (a stand-in for window.claude that enforces the artifact's db rules from tools/capabilities.json).
// Usage: serve site/ (node tests/browser/serve.mjs site <port>), then node tests/browser/e2e-cloud.mjs http://127.0.0.1:<port>/
//        (or E2E_URL=...; SHOTS=<dir> for screenshots).
// Shared checks live here: App.Cloud for every role and without window.claude, the view-only progress fix in store.js, navigation and
// routes, the rules as seen through App.Cloud, photos, live updates between pages, the sample stand-in, App.recordAsked.
// Each tab adds its own checks in tests/browser/cloud/<tab>.mjs (and the privacy and security checks in cloud/security.mjs), which exports
//   async function run({ browser, URL, SHOTS, ok, step, errors, H, openAs })
// where H is ./cloud/helpers.mjs and openAs(role, opts) = H.openAs(browser, role, opts) (pages report console errors into errors).
import { createRequire } from 'module'
import * as H from './cloud/helpers.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const URL = process.env.E2E_URL || process.argv[2] || 'http://127.0.0.1:8765/'
const SHOTS = (process.env.SHOTS || (process.env.TMPDIR || '/tmp') + '/apchem-shots') + '/'
await import('node:fs').then(fs => fs.mkdirSync(SHOTS, { recursive: true }))
const errors = []
let fails = 0
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL  ' + m) } else console.log('ok    ' + m) }
const step = async (label, fn) => { try { await fn() } catch (e) { fails++; console.log('FAIL  ' + label + ': ' + String(e && e.message || e).split('\n')[0]) } }
H.configure({ url: URL, errors })
const browser = await chromium.launch()
const openAs = (role, opts) => H.openAs(browser, role, opts)
const J = x => JSON.stringify(x)
const NAV = [['#home', 'Practice'], ['#learn', 'Learn'], ['#review', 'Daily review'], ['#adaptive', 'Adaptive'], ['#frq', 'FRQs'], ['#guide', 'Study guide'], ['#overview', 'Results'], ['#ask', 'Ask Claude'], ['#teacher', 'Teacher format'], ['#topics', 'Topics'], ['#history', 'Progress']]
const info = page => page.evaluate(async () => {
  const i = await App.Cloud.ready()
  return { uid: i.uid, isOwner: i.isOwner, canEdit: i.canEdit, canWrite: i.canWrite, canUpload: i.canUpload, images: i.images, signedIn: i.signedIn, reason: i.reason,
    db: !!i.db, user: !!i.user, assets: !!i.assets, sample: !!i.sample, who: App.Cloud.who() }
})
const footer = page => page.evaluate(() => [...document.querySelectorAll('.site-foot .save-note')].map(p => p.textContent).join(' | '))

await step('App.Cloud.ready() for each role and without window.claude', async () => {
  const want = {
    owner: { isOwner: true, canEdit: true, canWrite: true, canUpload: true, images: true, signedIn: true, reason: '', db: true, sample: true },
    editor: { isOwner: false, canEdit: true, canWrite: true, canUpload: true, images: true, signedIn: true, reason: '', db: true, sample: true },
    contributor: { isOwner: false, canEdit: false, canWrite: true, canUpload: true, images: true, signedIn: true, reason: '', db: true, sample: true },
    viewer: { isOwner: false, canEdit: false, canWrite: false, canUpload: false, images: true, signedIn: true, reason: 'view-only', db: true, sample: true },
    signedout: { isOwner: false, canEdit: false, canWrite: false, canUpload: false, images: false, signedIn: false, reason: 'signed-out', db: false, sample: false },
    none: { isOwner: false, canEdit: false, canWrite: null, canUpload: false, images: false, signedIn: false, reason: 'no-claude', db: false, sample: false }
  }
  const whos = new Set()
  for (const role of Object.keys(want)) {
    const a = await openAs(role, { hash: 'ask' })
    const i = await info(a.page)
    const bad = Object.keys(want[role]).filter(k => i[k] !== want[role][k])
    ok(!bad.length && i.uid === H.UIDS[role], role + ': ' + (bad.length ? 'wrong ' + bad.map(k => k + '=' + J(i[k])).join(', ') : 'uid, owner/edit flags, canWrite, uploads, images, reason as expected'))
    await a.page.waitForFunction(() => document.querySelector('.ask-who') && document.querySelector('.ask-who').textContent.length > 0)
    ok((await a.page.locator('.ask-who').innerText()) === i.who && i.who.length > 20, role + ': the stub shows App.Cloud.who(): “' + i.who + '”')
    whos.add(i.who)
    await a.close()
  }
  ok(whos.size >= 5, 'who() says something different for the owner, a friend who can send, a view-only friend, a signed-out visitor and no Claude (' + whos.size + ' sentences)')
  let a = await openAs('viewer', { canNull: true, hash: 'teacher' })
  let i = await info(a.page)
  ok(i.canWrite === null && i.reason === '' && i.db, 'viewer whose level the platform does not tell: canWrite null, so writing may be tried')
  await a.close()
  a = await openAs('editor', { images: false })
  i = await info(a.page)
  ok(i.images === false && i.canUpload, 'images: false when sample.limits() reports no images (uploads still allowed)')
  await a.close()
})

await step('view-only friends keep progress in this browser (store.js)', async () => {
  const v = await openAs('viewer', { hash: 'history', tag: 'viewer-store' })
  const r = await v.page.evaluate(() => ({ mode: Store.mode(), ro: Store.readOnly(), can: Store.canWrite() }))
  ok(r.mode === 'local' && r.ro && r.can === false, 'viewer (can false): local mode from the start')
  ok(/saved in this browser/.test(await footer(v.page)) && /view-only/.test(await footer(v.page)), 'viewer: the footer says progress is saved in this browser because access is view-only')
  await v.page.evaluate(() => { const it = Engine.pickOne(App.S.state, { topic: App.S.B.topics[0].id }); App.recordOne(it, Engine.keyPos(it), 10) })
  await v.page.waitForTimeout(600)
  const s1 = await v.page.evaluate(() => ({ ls: !!localStorage.getItem('apchem-final.state'), refused: window.__mock.refused, writes: window.__mock.writes, mine: Object.keys(window.__mock.dump()).filter(k => k.startsWith('data/users/')).length }))
  ok(s1.ls && s1.refused === 0 && s1.writes === 0 && s1.mine === 0, 'viewer: a practice answer is saved in this browser and the database is never written (or even tried)')
  await v.page.reload(); await H.ready(v.page)
  ok(await v.page.evaluate(() => Object.keys(App.S.state.seen).length) === 1, 'viewer: the answer is still there after a reload')
  await v.close()

  const o = await openAs('owner', { hash: 'history', tag: 'owner-store' })
  ok(await o.page.evaluate(() => Store.mode() === 'db' && !Store.readOnly() && Store.canWrite() === true), 'owner: database mode, as before')
  ok(/saved to your account/.test(await footer(o.page)), 'owner: the footer says progress is saved to your account')
  await o.page.evaluate(() => { const it = Engine.pickOne(App.S.state, {}); App.recordOne(it, Engine.keyPos(it), 10) })
  await o.page.waitForTimeout(700)
  const s2 = await o.page.evaluate(() => ({ db: !!window.__mock.dump()['data/users/u_owner01/state'], ls: !!localStorage.getItem('apchem-final.state') }))
  ok(s2.db && !s2.ls, 'owner: progress is written to the database, nothing kept in this browser')
  await o.close()

  // not told (null), then a refused write: switch to this browser for the rest of the visit
  const n = await openAs('viewer', { canNull: true, hash: 'history', tag: 'viewer-null' })
  ok(await n.page.evaluate(() => Store.mode() === 'db' && Store.canWrite() === null) && /saved to your account/.test(await footer(n.page)), 'viewer whose level is not told: database mode until a write is refused')
  await n.page.evaluate(async () => { window.__changes = 0; await App.Cloud.ready(); App.Cloud.on('change', () => { window.__changes++ }) })
  await n.page.evaluate(() => { const it = Engine.pickOne(App.S.state, { topic: App.S.B.topics[2].id }); App.recordOne(it, Engine.keyPos(it), 10) })
  await n.page.waitForTimeout(900)
  const s3 = await n.page.evaluate(() => ({ mode: Store.mode(), ro: Store.readOnly(), err: Store.error(), refused: window.__mock.refused, ls: JSON.parse(localStorage.getItem('apchem-final.state') || 'null'),
    cw: App.Cloud.info().canWrite, reason: App.Cloud.info().reason, changes: window.__changes, toast: document.getElementById('toasts').textContent }))
  ok(s3.mode === 'local' && s3.ro && s3.err === null && s3.refused >= 1, 'after the refused write the visit uses this browser, with no error left behind')
  ok(s3.ls && Object.keys(s3.ls.seen).length === 1, 'the answer that was refused is kept in this browser')
  ok(/saved in this browser/.test(await footer(n.page)), 'the footer on the open page changes to “saved in this browser”')
  ok(/view-only/.test(s3.toast), 'a short message explains the switch: “' + s3.toast.trim() + '”')
  ok(s3.cw === false && s3.reason === 'view-only' && s3.changes === 1, 'App.Cloud follows: canWrite false, reason view-only, one change event')
  await n.page.reload(); await H.ready(n.page); await n.page.waitForTimeout(600)
  ok(await n.page.evaluate(() => Object.keys(App.S.state.seen).length === 1 && Store.mode() === 'local'), 'after a reload the browser copy is used again and nothing is lost')
  // the same person later gets edit access: the browser copy is merged into the database, as for any failed write
  const later = await openAs('editor', { context: n.context, uid: 'u_viewer01', hash: 'history', tag: 'viewer-promoted' })
  await later.page.waitForTimeout(700)
  const s4 = await later.page.evaluate(() => ({ mode: Store.mode(), seen: Object.keys(App.S.state.seen).length, db: window.__mock.dump()['data/users/u_viewer01/state'], ls: localStorage.getItem('apchem-final.state') }))
  ok(s4.mode === 'db' && s4.seen === 1 && s4.db && Object.keys(JSON.parse(s4.db.json).seen).length === 1 && s4.ls === null, 'a later visit with write access merges the browser copy into the database and removes it here')
  await n.context.close()
})

await step('navigation and routes for the two new tabs', async () => {
  const a = await openAs('none', { hash: 'home' })
  const p = a.page
  const links = await p.$$eval('.top-nav a', as => as.map(x => [x.getAttribute('href'), (x.querySelector('.nav-label') || x).textContent.trim()]))
  ok(J(links) === J(NAV), 'eleven links in order: ' + links.map(l => l[1]).join(', '))
  const id = await p.evaluate(() => App.Cloud.newId()), uid = 'u_kP2M2vA50EH4PBg58voGpQ'
  const hex = await p.evaluate(x => App.Cloud.itemHash('ask', x.id, x.uid), { id, uid })
  const cases = [['ask', '#ask', {}], ['ask-' + id, '#ask', { id }], [hex, '#ask', { id, uid }], ['ask-' + uid + '~' + id, '#ask', { id, uid }], ['ask-a.b', '#ask', { unknown: 'a.b' }],
    ['teacher', '#teacher', {}], ['teacher-' + id, '#teacher', { id }], ['teacher-zz', '#teacher', { unknown: 'zz' }], ['teacher-' + uid + '~bad.id', '#teacher', { unknown: uid + '~bad.id' }]]
  for (const [hash, link, arg] of cases) {
    await H.go(p, hash)
    const r = await p.evaluate(() => {
      const a = Object.assign({}, App.S.arg); delete a.keepScroll
      const view = App.S.view, st = document.querySelector('.' + view + '-status')
      return { arg: a, view, cur: [...document.querySelectorAll('.top-nav a[aria-current="page"]')].map(x => x.getAttribute('href')), page: !!document.querySelector('main .page.' + view),
        focus: document.activeElement && document.activeElement.tagName, status: st && st.getAttribute('role'), text: st && st.textContent, foot: !!document.querySelector('main .site-foot') }
    })
    ok(J(r.arg) === J(arg) && J(r.cur) === J([link]) && r.page && r.focus === 'H1' && r.status === 'status' && r.foot,
      '#' + hash + ' → ' + link + ' ' + J(r.arg) + ', heading focused, status line, footer' + (arg.unknown ? ' (“' + r.text + '”)' : ''))
  }
  ok(/^ask-[0-9a-f]+-[0-9a-z]+$/.test(hex), 'links to a friend\'s item use only letters, digits and hyphens: #' + hex)
  await a.close()
})

await step('the rules, through App.Cloud (pages sharing one context)', async () => {
  const ctx = await H.newContext(browser)
  const con = await openAs('contributor', { context: ctx, hash: 'teacher' })
  const ed = await openAs('editor', { context: ctx, hash: 'teacher' })
  const own = await openAs('owner', { context: ctx, hash: 'teacher' })
  const run = (pg, fn, arg) => pg.page.evaluate(fn, arg)
  const res = await run(con, async () => {
    await App.Cloud.save('teacher/u_contrib01/items/c1', { v: 1, unit: 6, topic: '6.4', kind: 'worksheet', label: '', note: 'Heating curve worksheet', photos: [], created: Date.now(), updated: Date.now() })
    await App.Cloud.touchIndex('teacher', 1)
    return (await App.Cloud.read('teacher/u_contrib01/items/c1')).exists
  })
  ok(res, 'a Contributor writes and reads their own teacher/<uid> item and index')
  const r2 = await run(ed, async () => {
    const other = await App.Cloud.read('teacher/u_contrib01/items/c1'), idx = await App.Cloud.read('teacher/u_contrib01')
    const rev = await App.Cloud.save('review/u_contrib01/items/c1', { v: 1, status: 'approved', at: Date.now() }).then(() => 'saved', e => e.code)
    const theirs = await App.Cloud.save('asks/u_contrib01/items/x', { v: 1 }).then(() => 'saved', e => e.code)
    return { other: other.exists, idx: idx.exists, rev, theirs, cw: App.Cloud.info().canWrite }
  })
  ok(!r2.other && !r2.idx, 'an Editor cannot see another friend\'s submission or index (it reads as missing)')
  ok(r2.rev === 'invalid_argument' && r2.theirs === 'invalid_argument' && r2.cw === true, 'an Editor cannot approve (review is owner-only) or write in someone else\'s subtree, and stays able to write their own')
  // live: the owner's listing of "teacher" gains the Editor's index document when the Editor adds one
  await run(own, () => {
    window.__seen = []
    window.__stop = App.Cloud.listen(App.Cloud.info().db.collection('teacher'), { next: s => { window.__seen.push(s.docs.map(d => d.id).join(',')) }, error: e => { window.__lerr = e.code } })
  })
  await own.page.waitForFunction(() => window.__seen.length >= 1)
  const first = await run(own, () => window.__seen[0])
  await run(ed, async () => { await App.Cloud.save('teacher/u_editor01/items/e1', { v: 1, unit: 3, topic: '', kind: 'quiz', label: 'Period 3', note: '', photos: [], created: Date.now(), updated: Date.now() }); await App.Cloud.touchIndex('teacher', 1) })
  await own.page.waitForFunction(() => window.__seen.some(s => s.split(',').includes('u_editor01')), null, { timeout: 4000 })
  ok(first === 'u_contrib01', 'the owner\'s listing of teacher shows the people with an index document (' + first + ')')
  ok(true, 'the owner\'s open listing updates live when an Editor in another page adds their index document')
  const r3 = await run(own, async () => {
    window.__stop()
    const item = await App.Cloud.read('teacher/u_editor01/items/e1')
    await App.Cloud.save('review/u_editor01/items/e1', { v: 1, status: 'approved', at: Date.now() })
    await App.Cloud.save('review/u_viewer01/items/v1', { v: 1, status: 'rejected', at: Date.now() })
    const n = await App.Cloud.names(['u_editor01', 'u_owner01', 'u_ghost'])
    return { item: item.exists && item.data.label, n }
  })
  ok(r3.item === 'Period 3', 'the owner reads any friend\'s submission')
  ok(J(r3.n) === J({ u_editor01: 'Eddie Editor', u_owner01: 'You', u_ghost: 'Someone' }), 'App.Cloud.names(): a friend\'s name, You, and Someone for an unknown id')
  const r4 = await run(ed, async () => (await App.Cloud.read('review/u_editor01/items/e1')).data.status)
  ok(r4 === 'approved', 'the Editor can read the owner\'s review of their own submission')
  const vw = await openAs('viewer', { context: ctx, hash: 'teacher', tag: 'viewer-rules' })
  const r5 = await run(vw, async () => {
    const before = window.__mock.refused
    const e = await App.Cloud.save('asks/u_viewer01/items/v1', { v: 1, text: 'q' }).then(() => null, e => e)
    const rev = (await App.Cloud.read('review/u_editor01/items/e1')).exists || (await App.Cloud.read('review/u_viewer01/items/v1')).exists
    return { code: e && e.code, msg: e && e.message, tried: window.__mock.refused - before, rev }
  })
  ok(r5.code === 'read_only' && r5.tried === 0 && /view-only/.test(r5.msg), 'a viewer\'s save is stopped before it is sent: “' + r5.msg + '”')
  ok(!r5.rev, 'a viewer reads no review document, not even one at their own review/<uid>/items (reading your own needs Contributor or Editor)')
  const vn = await openAs('viewer', { context: ctx, canNull: true, hash: 'teacher', tag: 'viewer-null-rules' })
  const r6 = await run(vn, async () => {
    await App.Cloud.ready(); let ch = 0; App.Cloud.on('change', () => { ch++ })
    const e = await App.Cloud.save('asks/u_viewer01/items/v1', { v: 1, text: 'q' }).then(() => null, e => e)
    return { code: e && e.code, ch, cw: App.Cloud.info().canWrite, refused: window.__mock.refused }
  })
  ok(r6.code === 'read_only' && r6.ch === 1 && r6.cw === false && r6.refused === 1, 'a viewer whose level is not told: the refused write marks the visit read-only once')
  await ctx.close()
})

await step('loading time limit when the database does not answer', async () => {
  const t0 = Date.now()
  const a = await openAs('editor', { db: 'hang', hash: 'ask', tag: 'hang' })
  const booted = Date.now() - t0
  const r = await a.page.evaluate(async () => {
    App.Cloud.T.slow = 300
    await App.Cloud.ready()
    let slow = 0
    const stop = App.Cloud.listen(App.Cloud.info().db.doc('asks/u_editor01'), { slow: () => { slow++ } })
    await new Promise(r => setTimeout(r, 450))
    stop()
    return { slow, mode: Store.mode() }
  })
  ok(r.mode === 'local' && booted < 14000, 'the app still opens (progress falls back to this browser after about 10 s; took ' + Math.round(booted / 1000) + ' s)')
  ok(r.slow === 1, 'App.Cloud.listen() calls slow() when nothing arrives in time')
  await a.close()
})

await step('photos: prepare, strip metadata, upload, show', async () => {
  const ctx = await H.newContext(browser)
  const ed = await openAs('editor', { context: ctx, hash: 'teacher' })
  const r = await ed.page.evaluate(async () => {
    const C = App.Cloud
    async function canvasFile (w, h, type, name) {
      const c = document.createElement('canvas'); c.width = w; c.height = h
      const x = c.getContext('2d'); x.fillStyle = '#3a6'; x.fillRect(0, 0, w, h); x.fillStyle = '#c33'; x.fillRect(w / 4, h / 4, w / 2, h / 2)
      const b = await new Promise(r => c.toBlob(r, type, 0.9))
      return new File([b], name, { type })
    }
    const has = async (blob, s) => new TextDecoder('latin1').decode(new Uint8Array(await blob.arrayBuffer())).includes(s)
    const big = await C.prepImage(await canvasFile(3000, 2000, 'image/png', 'page.png'))
    // a JPEG with an EXIF block holding a GPS marker
    const plain = await canvasFile(800, 600, 'image/jpeg', 'x.jpg'), bytes = new Uint8Array(await plain.arrayBuffer())
    const tiff = [0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x00, 0x00], mark = [...'GPSTESTMARK'].map(ch => ch.charCodeAt(0))
    const payload = [...'Exif'].map(ch => ch.charCodeAt(0)).concat([0, 0], tiff, mark), len = payload.length + 2
    const withExif = new Uint8Array(bytes.length + 4 + payload.length)
    withExif.set(bytes.slice(0, 2), 0); withExif.set([0xff, 0xe1, len >> 8, len & 255], 2); withExif.set(payload, 6); withExif.set(bytes.slice(2), 6 + payload.length)
    const exifFile = new File([withExif], 'IMG_0001.JPG', { type: 'image/jpeg' })
    const ex = await C.prepImage(exifFile)
    const small = await C.prepImage(await canvasFile(400, 300, 'image/png', 's.png'))
    const err = async (f) => C.prepImage(f).then(() => null, e => ({ code: e.code, message: e.message }))
    const txt = await err(new File(['hello'], 'notes.txt', { type: 'text/plain' }))
    const heic = await err(new File([new Uint8Array(4000).map((_, i) => i * 7)], 'IMG_2.HEIC', { type: 'image/heic' }))
    const broken = await err(new File([new Uint8Array(500).fill(9)], 'b.png', { type: 'image/png' }))
    const huge = await err(new File([new Uint8Array(26 * 1024 * 1024)], 'h.png', { type: 'image/png' }))
    const up = await C.upload(big)
    const img = new Image(); img.src = C.blobUrl(up.id); await img.decode().catch(() => {})
    const preview = big.previewUrl, revoked = [], real = URL.revokeObjectURL
    URL.revokeObjectURL = u => { revoked.push(u); return real.call(URL, u) }
    C.revoke(preview); C.revoke(preview); C.revoke('blob:not-ours')
    URL.revokeObjectURL = real
    const gone = revoked.length === 1 && revoked[0] === preview
    window.__mock.failNext('assets', 'unsupported_type')
    const unsup = await C.upload(small).then(() => null, e => ({ code: e.code, message: e.message }))
    await C.save('teacher/u_editor01/items/p1', { v: 1, unit: 6, topic: '6.4', kind: 'worksheet', label: '', note: '', photos: [up], created: Date.now(), updated: Date.now() })
    return { big: [big.type, big.blob.type, big.w, big.h, big.size > 1000], exifIn: await has(exifFile, 'GPSTESTMARK') && await has(exifFile, 'Exif'),
      exifOut: (await has(ex.blob, 'GPSTESTMARK')) || (await has(ex.blob, 'Exif')), exifDims: [ex.w, ex.h], small: [small.w, small.h], txt, heic, broken, huge,
      up, isId: C.isId(up.id), shown: img.naturalWidth, gone, unsup }
  })
  ok(J(r.big) === J(['image/jpeg', 'image/jpeg', 1600, 1067, true]), 'a 3000×2000 PNG becomes a 1600×1067 JPEG')
  ok(r.exifIn && !r.exifOut && J(r.exifDims) === '[800,600]', 'EXIF and GPS data in a photo are dropped by the re-encoding')
  ok(J(r.small) === '[400,300]', 'a small photo is not enlarged')
  ok(r.txt.code === 'not_image' && r.heic.code === 'heic' && /screenshot/.test(r.heic.message) && r.broken.code === 'decode' && r.huge.code === 'too_big',
    'friendly refusals: not a photo, HEIC the browser cannot open (“' + r.heic.message + '”), a broken file, over 25 MB')
  ok(r.isId && r.up.w === 1600 && r.up.h === 1067 && r.up.type === 'image/jpeg' && Object.keys(r.up).join() === 'id,w,h,type', 'App.Cloud.upload() returns { id, w, h, type }')
  ok(r.shown === 1600, 'the uploaded photo shows from /_blob/<id>')
  ok(r.gone, 'App.Cloud.revoke() releases the preview URL once, and ignores URLs it did not make')
  ok(r.unsup && r.unsup.code === 'unsupported_type' && r.unsup.message === 'Injected unsupported_type', 'unsupported_type shows the platform\'s message as it is')
  const own = await openAs('owner', { context: ctx, hash: 'teacher' })
  const seen = await own.page.evaluate(async () => {
    const d = (await App.Cloud.read('teacher/u_editor01/items/p1')).data, img = new Image()
    img.src = App.Cloud.blobUrl(d.photos[0].id); await img.decode().catch(() => {})
    return img.naturalWidth
  })
  ok(seen === 1600, 'the owner sees the friend\'s photo from the stored id')
  const vw = await openAs('viewer', { hash: 'teacher', tag: 'viewer-upload' })
  const vr = await vw.page.evaluate(async () => App.Cloud.upload(new Blob(['x'], { type: 'image/jpeg' })).then(() => null, e => ({ code: e.code, message: e.message })))
  ok(vr && vr.code === 'no_assets', 'a viewer cannot upload: “' + (vr && vr.message) + '”')
  await vw.close()
  await ctx.close()
})

await step('the sample stand-in (for the Ask tab)', async () => {
  const a = await openAs('editor', { hash: 'ask' })
  const r = await a.page.evaluate(async () => {
    const s = (await App.Cloud.ready()).sample, ids = App.S.B.topics.map(t => t.id + ' ' + t.name).join('\n')
    const prompt = 'Answer step by step. Topics:\n' + ids + '\nQuestion: How much heat warms 50.0 g of water by 20.0 °C?'
    const ans = await s.json(prompt)
    window.__mock.setAskTopics(['6.4'])
    const forced = await s.json(prompt + ' (again)')
    let streamed = ''
    const txt = await s(prompt, { onText: u => { streamed = u.text } })
    const code = async (fn) => fn().then(() => null, e => e.code)
    window.__mock.setSample('not_granted'); const ng = await code(() => s('hi'))
    window.__mock.setSample('rate_limited'); const rl = await code(() => s('hi'))
    window.__mock.setSample('bad_json'); const bj = await s.json('hi').then(() => null, e => ({ code: e.code, text: typeof e.text }))
    window.__mock.setSample('slow'); const ctl = new AbortController(); setTimeout(() => ctl.abort(), 80); const cancelled = await code(() => s('hi', { signal: ctl.signal }))
    window.__mock.setSample('ok'); window.__mock.setImages(false); const noimg = await code(() => s('hi', { images: [new Blob(['x'], { type: 'image/jpeg' })] }))
    return { valid: Array.isArray(ans.topics) && ans.topics.length >= 1 && ans.topics.every(t => App.S.B.topic[t]) && Array.isArray(ans.steps) && ans.steps.every(st => st.title && st.work) && !!ans.final && ans.isChemistry === true,
      topics: ans.topics, forced: forced.topics, streamed: streamed === txt.text, ng, rl, bj, cancelled, noimg, msg: App.Cloud.errorText({ code: rl }, 'sample') }
  })
  ok(r.valid, 'sample.json() answers an Ask prompt with real topic ids from the prompt and step-by-step work (' + r.topics.join(', ') + ')')
  ok(J(r.forced) === '["6.4"]' && r.streamed, 'tests can choose the topics; onText streams the whole answer')
  ok(r.ng === 'not_granted' && r.rl === 'rate_limited' && r.bj.code === 'invalid_json' && r.bj.text === 'string' && r.cancelled === 'cancelled' && r.noimg === 'images_unavailable', 'failure modes: not_granted, rate_limited, bad JSON, Stop (signal), images unavailable')
  await a.close()
})

await step('App.recordAsked in the page, and Reset progress clears it', async () => {
  const a = await openAs('none', { hash: 'history' })
  const r = await a.page.evaluate(async () => {
    const done = App.recordAsked(['6.4', '9.99'])
    await new Promise(r => setTimeout(r, 500))
    return { done, saved: JSON.parse(localStorage.getItem('apchem-final.state')).asked }
  })
  ok(J(r.done) === '["6.4"]' && r.saved['6.4'].n === 1, 'App.recordAsked counts the topic and saves it')
  await a.page.evaluate(() => { App.resetAll() })
  await a.page.locator('.dlg').getByRole('button', { name: 'Reset', exact: true }).click()
  await a.page.waitForTimeout(400)
  ok(await a.page.evaluate(() => Object.keys(App.S.state.asked).length === 0 && Object.keys(JSON.parse(localStorage.getItem('apchem-final.state')).asked).length === 0), 'Reset progress clears the asked topics')
  await a.close()
})

await step('the new tabs on phones, light and dark', async () => {
  for (const [role, w, dark] of [['owner', 375, false], ['viewer', 320, false], ['none', 375, true], ['editor', 1280, false]]) {
    const a = await openAs(role, { width: w, height: 800, dark, hash: 'ask', tag: role + '-' + w })
    for (const hash of ['ask', 'teacher']) {
      await H.go(a.page, hash)
      await a.page.waitForTimeout(150)
      const over = await H.overflow(a.page)
      const cur = await a.page.evaluate(() => { const nav = document.querySelector('.top-nav'), c = nav.querySelector('[aria-current="page"]'), x = nav.getBoundingClientRect(), y = c.getBoundingClientRect(); return y.left >= x.left - 1 && y.right <= x.right + 1 })
      ok(over <= 0 && cur, role + ' ' + w + 'px' + (dark ? ' dark' : '') + ' #' + hash + ': no sideways scroll (' + over + '), current link in view')
      await a.page.screenshot({ path: SHOTS + 'cloud-' + hash + '-' + role + '-' + w + (dark ? '-dark' : '') + '.png', fullPage: true })
    }
    await a.close()
  }
})

// ---------- each tab's own checks ----------
for (const tab of ['ask', 'teacher', 'security']) {
  let mod = null
  try { mod = await import('./cloud/' + tab + '.mjs') } catch (e) { ok(false, 'tests/browser/cloud/' + tab + '.mjs loads: ' + e.message); continue }
  await step(tab + ' tab', () => mod.run({ browser, URL, SHOTS, ok, step, errors, H, openAs }))
}

console.log(errors.length ? '\nERRORS:\n' + [...new Set(errors)].join('\n') : '\nno console or page errors')
console.log(fails ? fails + ' check(s) FAILED' : 'All cloud checks passed.')
await browser.close()
process.exit(fails || errors.length ? 1 : 0)
