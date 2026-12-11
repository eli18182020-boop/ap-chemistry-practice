// Checks for the Teacher format tab (#teacher), run by tests/browser/e2e-cloud.mjs.
// run({ browser, URL, SHOTS, ok, step, errors, H, openAs }): openAs(role, opts) opens the site as 'owner' | 'editor' | 'contributor' |
// 'viewer' | 'signedout' | 'none' (no window.claude) with the platform stand-in (see helpers.mjs); pages report console errors.
// Covered: each role's notices and controls; the form's checks; an Editor sends a submission with photos (re-encoded to JPEG, at most
// 1600 px, EXIF and GPS gone); "Waiting for review"; the owner (same context) sees it with the sender's name and approves it; the sender
// sees "Approved" live and after a reload; another friend and a viewer see none of it; a Contributor sends one; "Not used" and "Back
// to waiting"; 'applied' shows "Added to the practice tests"; the banner and its Copy button; the photo viewer and its keys; links to
// one submission; delete (cancel, own, owner); the owner with many people (listeners bounded, people read once); a photo that fails
// to upload part-way; a viewer whose level is not told; a slow and a failing database; photo limits and files that are not photos;
// the owner adding one; no sideways scroll at 320 and 375 px; screenshots at 1280 and 375 px, light and dark (owner, sender, a
// view-only friend).
export async function run ({ browser, URL, SHOTS, ok, step, H, openAs }) {
  const J = x => JSON.stringify(x)
  const LINE = 'Add the approved teacher-format photos.'
  const NOTE1 = 'Every quiz has one data table with three questions about it. Work is graded on units and significant figures.'
  const NOTE2 = 'Worksheets chain five parts on one heating curve with lettered segments.'
  const file = (name, mimeType, b64) => ({ name, mimeType, buffer: Buffer.from(b64, 'base64') })
  const shot = (p, name, full = true) => p.screenshot({ path: SHOTS + 'teacher-' + name + '.png', fullPage: full })
  const drawn = p => p.waitForFunction(() => document.querySelector('.teacher-intro') && document.querySelector('.teacher-who') && document.querySelector('.teacher-who').textContent, null, { timeout: 8000 })
  const revPath = key => 'review/' + key.split('~')[0] + '/items/' + key.split('~')[1] // a card's key is <uid>~<itemId>
  const docs = async (p, prefix) => Object.fromEntries(Object.entries(await H.dump(p)).filter(([k]) => k.startsWith(prefix)))
  const assetRows = p => p.evaluate(() => { const out = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('__mockasset:')) { const a = JSON.parse(localStorage.getItem(k)); out[k.slice(12)] = { type: a.type, by: a.by } } } return out })
  const cards = (p, sel) => p.evaluate(sel => [...document.querySelectorAll(sel + ' .teacher-card')].map(c => ({ key: c.getAttribute('data-key'), title: c.querySelector('.teacher-card-title').textContent,
    chip: c.querySelector('.teacher-chip').textContent, text: c.textContent, thumbs: c.querySelectorAll('.teacher-thumb img').length, acts: [...c.querySelectorAll('.teacher-acts button')].map(b => b.textContent) })), sel)
  const waitChip = (p, sel, key, text) => p.waitForFunction(([sel, key, text]) => { const c = [...document.querySelectorAll(sel + ' .teacher-card')].find(x => x.getAttribute('data-key') === key); return c && c.querySelector('.teacher-chip').textContent === text }, [sel, key, text], { timeout: 6000 })
  const btn = (p, key, act) => p.locator('.teacher-card[data-key="' + key + '"] [data-act="' + act + '"]')
  const counts = p => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.teacher-filters .seg-b')].map(b => [b.getAttribute('data-f'), +b.querySelector('.teacher-n').textContent])))
  const pressed = p => p.evaluate(() => (document.querySelector('.teacher-filters [aria-pressed="true"]') || {}).getAttribute?.('data-f'))
  const statusText = p => p.evaluate(() => document.querySelector('.teacher-status').textContent)
  async function fill (p, { unit = '6', topic = '6.4', kind = 'Quiz or test', label = '', note = NOTE1 } = {}) {
    await p.selectOption('#teacher-unit', unit)
    if (topic) await p.selectOption('#teacher-topic', topic)
    await p.locator('.teacher-kind', { hasText: kind }).click()
    await p.fill('#teacher-label', label)
    await p.fill('#teacher-note', note)
  }
  const previews = (p, n) => p.waitForFunction(n => document.querySelectorAll('.teacher-previews .teacher-prev img').length === n && !document.querySelector('.teacher-pending'), n, { timeout: 8000 })
  function watchMsgs (p) {
    return p.evaluate(() => {
      window.__fm = []
      const box = document.querySelector('.teacher-form-msg')
      new MutationObserver(() => { const t = box.textContent; if (t && window.__fm[window.__fm.length - 1] !== t) window.__fm.push(t) }).observe(box, { childList: true, subtree: true, characterData: true })
    })
  }
  /** Test photos made in the page: a 2400×1800 PNG, an 800×600 JPEG carrying an EXIF block with a GPS marker, a 300×200 PNG. */
  async function images (p) {
    return p.evaluate(async () => {
      const paint = (x, w, h) => {
        x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#222'
        for (let i = 0; i < 11; i++) x.fillRect(w * 0.08, h * (0.08 + i * 0.075), w * (0.45 + (i % 3) * 0.12), h * 0.025)
        x.strokeStyle = '#6a2c91'; x.lineWidth = Math.max(2, w / 300); x.strokeRect(w * 0.62, h * 0.55, w * 0.3, h * 0.3)
      }
      const blobOf = (w, h, type, q) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); return new Promise(r => c.toBlob(r, type, q)) }
      const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) }
      const jpg = new Uint8Array(await (await blobOf(800, 600, 'image/jpeg', 0.9)).arrayBuffer())
      const tiff = [0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x00, 0x00], mark = [...'GPSTESTMARK'].map(c => c.charCodeAt(0))
      const payload = [...'Exif'].map(c => c.charCodeAt(0)).concat([0, 0], tiff, mark), len = payload.length + 2
      const exif = new Uint8Array(jpg.length + 4 + payload.length)
      exif.set(jpg.slice(0, 2), 0); exif.set([0xff, 0xe1, len >> 8, len & 255], 2); exif.set(payload, 6); exif.set(jpg.slice(2), 6 + payload.length)
      return { big: b64(new Uint8Array(await (await blobOf(2400, 1800, 'image/png')).arrayBuffer())), exif: b64(exif), small: b64(new Uint8Array(await (await blobOf(300, 200, 'image/png')).arrayBuffer())) }
    })
  }
  const photoCheck = (p, id) => p.evaluate(async id => {
    const a = JSON.parse(localStorage.getItem('__mockasset:' + id)), bin = atob(a.data.split(',')[1]), img = new Image()
    img.src = a.data; await img.decode()
    return { type: a.type, w: img.naturalWidth, h: img.naturalHeight, meta: bin.includes('Exif') || bin.includes('GPSTESTMARK'), jpeg: bin.charCodeAt(0) === 0xff && bin.charCodeAt(1) === 0xd8 }
  }, id)

  // ---------- the stub-era basics, still true ----------
  await step('teacher: page basics for every role', async () => {
    for (const role of ['owner', 'editor', 'contributor', 'viewer', 'signedout', 'none']) {
      const a = await openAs(role, { hash: 'teacher', tag: 'teacher-' + role })
      await drawn(a.page)
      const r = await a.page.evaluate(() => ({
        page: !!document.querySelector('main .page.teacher'), h1: (document.querySelector('main h1') || {}).textContent, focus: document.activeElement && document.activeElement.tagName,
        status: !!document.querySelector('.teacher-status[role="status"]'), foot: !!document.querySelector('main .page.teacher .site-foot'),
        cur: [...document.querySelectorAll('.top-nav a[aria-current="page"]')].map(x => x.getAttribute('href')).join(),
        eyebrow: document.querySelector('.hero .eyebrow').textContent, lede: document.querySelector('.hero .lede').textContent,
        form: !!document.querySelector('.teacher-form'), photos: !!document.querySelector('.teacher-add-photos'), own: !!document.querySelector('.teacher-own'),
        review: !!document.querySelector('.teacher-review'), cant: (document.querySelector('.teacher-cant') || {}).textContent || '', privacy: document.querySelector('.teacher-privacy').textContent,
        rules: document.querySelector('.teacher-rules').textContent, steps: document.querySelector('.teacher-next').textContent, who: document.querySelector('.teacher-who').textContent,
        order: [...document.querySelector('.teacher-body').children].map(c => c.className.split(' ').filter(x => x.startsWith('teacher-'))[0])
      }))
      ok(r.page && r.h1 === 'Help match your teacher\'s format' && r.focus === 'H1' && r.status && r.foot && r.cur === '#teacher' && r.eyebrow === 'Teacher format' && /format only/.test(r.lede) && /no question in them is copied/.test(r.lede),
        'teacher (' + role + '): eyebrow, heading “' + r.h1 + '” focused, lede (format only), status line, footer, Teacher format marked current')
      const rules = /Crop out names and grades/.test(r.rules) && /haven't taken yet/.test(r.rules) && /Describe the format/.test(r.rules) && /layout/.test(r.rules) && /graded/.test(r.rules) &&
        /No question in them is copied, reworded or rebuilt/.test(r.rules) && /removes hidden details/.test(r.rules) && /never your name/.test(r.rules)
      ok(rules, 'teacher (' + role + '): the rules are shown in plain words (crop names and grades, no unreleased tests, describe the format, format only, metadata removed, no names stored)')
      if (role === 'owner') ok(r.form && r.photos && r.review && !r.own && /Only you see these photos and notes/.test(r.privacy) && /Other friends can't/.test(r.privacy) && J(r.order) === J(['teacher-review', 'teacher-send', 'teacher-intro']) && /add them with the form above/.test(r.steps),
        'owner: the Review list comes first (after the hero and the short notice), then the same form with photos, then the rules and next steps; the notice says only you see them (' + r.order.join(', ') + ')')
      else if (role === 'editor' || role === 'contributor') ok(r.form && r.photos && r.own && !r.review && /Only you and the page owner can see your photos and notes/.test(r.privacy) && /Other friends can't see them/.test(r.privacy) && /You send a photo/.test(r.steps) &&
        J(r.order) === J(['teacher-intro', 'teacher-send', 'teacher-own']), role + ': the rules, then the form with photos and “Your submissions”, no Review tools; the notice says only they and the page owner see them')
      else if (role === 'viewer') ok(!r.form && !r.own && !r.review && /view-only/.test(r.cant) && /Send the photos to the page owner/.test(r.cant) && J(r.order) === J(['teacher-cant', 'teacher-intro']) && !/You send a photo/.test(r.steps) &&
        /You can still ask Claude/.test(r.who) && /page owner another way/.test(r.who) && !/edit access|ask the page owner/i.test(r.who),
        'viewer: no form; first an explanation that access is view-only and to send the photos to the page owner, then the rules; the who line says what view-only allows (“' + r.who + '”)')
      else if (role === 'signedout') ok(!r.form && /Sign in to Claude/.test(r.cant) && /send the photos to the page owner/.test(r.cant), 'signed out: no form; sign in, or send the photos to the page owner')
      else ok(!r.form && /Open this page in Claude/.test(r.cant) && /only when this page is open in Claude/.test(r.cant), 'no window.claude: no form; it says the tab works only in Claude')
      if (role === 'viewer') { // what a view-only friend sees, on a computer and a phone
        await shot(a.page, 'role-viewer-1280')
        await a.page.setViewportSize({ width: 375, height: 800 }); await a.page.waitForTimeout(100)
        await shot(a.page, 'role-viewer-375')
        await a.page.emulateMedia({ colorScheme: 'dark' }); await shot(a.page, 'role-viewer-375-dark')
        ok(await H.overflow(a.page) <= 0, 'viewer 375 px dark: no sideways scroll')
      }
      await a.close()
    }
    const u = await openAs('none', { hash: 'teacher-zz', tag: 'teacher-unknown' })
    ok(/“zz”/.test(await u.page.locator('.teacher-status').innerText()) && (await H.overflow(u.page)) <= 0, 'teacher: a malformed address says so and shows the main page')
    await u.close()
  })

  // ---------- the main flow, several people in one browser context (they share the stand-in database) ----------
  const ctx = await H.newContext(browser)
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new globalThis.URL(URL).origin }).catch(() => {})
  let ed = null, own = null, con = null, edId = null, edKey = null, conKey = null, edPhotos = []
  try {
    await step('teacher: the form checks what is missing before anything is sent', async () => {
      ed = await openAs('editor', { context: ctx, hash: 'teacher', tag: 'teacher-ed' })
      await drawn(ed.page)
      const a11y = await ed.page.evaluate(() => [...document.querySelectorAll('.teacher-form input, .teacher-form select, .teacher-form textarea')].filter(x => x.type !== 'file')
        .filter(x => !(x.labels && x.labels.length) && !x.getAttribute('aria-label')).map(x => x.id || x.name))
      const fsets = await ed.page.evaluate(() => { const f = document.querySelector('.teacher-kind-set'); return f && f.tagName === 'FIELDSET' && f.querySelector('legend').textContent === 'What is it?' && f.querySelectorAll('input[type=radio]').length === 6 })
      ok(!a11y.length && fsets, 'every field has a label; “What is it?” is a fieldset of 6 radio choices' + (a11y.length ? ' (unlabelled: ' + a11y.join() + ')' : ''))
      const topicOff = await ed.page.evaluate(() => document.querySelector('#teacher-topic').disabled)
      await ed.page.selectOption('#teacher-unit', '5')
      const topics = await ed.page.evaluate(() => [...document.querySelectorAll('#teacher-topic option')].map(o => o.value))
      ok(topicOff && topics[0] === '' && topics.length > 3 && topics.slice(1).every(t => t.startsWith('5.')), 'Topic waits for a unit, then lists only that unit\'s topics (' + (topics.length - 1) + ' for Unit 5)')
      await ed.page.selectOption('#teacher-unit', '')
      await ed.page.fill('#teacher-label', 'x'.repeat(50))
      const maxl = (await ed.page.inputValue('#teacher-label')).length
      await ed.page.fill('#teacher-label', '')
      await ed.page.fill('#teacher-note', 'short')
      await ed.page.locator('.teacher-send-btn').click()
      await ed.page.waitForTimeout(150)
      const r = await ed.page.evaluate(() => ({ unit: document.querySelector('#teacher-unit-err').textContent, kind: document.querySelector('#teacher-kind-err').textContent, note: document.querySelector('#teacher-note-err').textContent,
        inv: document.querySelector('#teacher-unit').getAttribute('aria-invalid'), focus: document.activeElement.id, msg: document.querySelector('.teacher-form-msg').textContent, writes: window.__mock.writes,
        desc: document.querySelector('#teacher-note').getAttribute('aria-describedby') }))
      ok(r.unit === 'Choose a unit.' && r.kind === 'Choose what it is.' && /at least 10 characters/.test(r.note) && r.inv === 'true' && r.focus === 'teacher-unit' && /Fix the 3 marked fields/.test(r.msg) && r.writes === 0,
        'sending an empty form marks Unit, What is it? and the note, moves focus to Unit, and writes nothing (“' + r.msg + '”)')
      ok(maxl === 40 && /teacher-note-err/.test(r.desc), 'the class label stops at 40 characters; each error is tied to its field (aria-describedby)')
    })

    await step('teacher: an Editor sends a submission with two photos', async () => {
      const p = ed.page, img = await images(p)
      await fill(p, { label: 'Period 3' })
      await p.setInputFiles('.teacher-file', [file('IMG_0001.png', 'image/png', img.big), file('IMG_0002.JPG', 'image/jpeg', img.exif), file('extra.png', 'image/png', img.small)])
      await previews(p, 3)
      const cnt = await p.locator('#teacher-photos-count').innerText()
      await p.locator('.teacher-prev [data-act="remove"]').nth(2).focus()
      await p.keyboard.press('Enter')
      await previews(p, 2)
      const afterRemove = await p.evaluate(() => ({ focus: document.activeElement.getAttribute('aria-label') || document.activeElement.textContent, n: document.querySelector('#teacher-photos-count').textContent }))
      ok(cnt === '3 of 6 added' && afterRemove.n === '2 of 6 added' && /Remove photo 2|Add photos/.test(afterRemove.focus), 'photos show as previews with Remove; removing one keeps keyboard focus nearby (' + afterRemove.focus + ')')
      await shot(p, 'form-editor-1280')
      await watchMsgs(p)
      const before = await assetRows(p)
      await p.locator('.teacher-send-btn').click()
      await p.waitForFunction(() => document.querySelectorAll('.teacher-own .teacher-card').length === 1 && /Sent\./.test(document.querySelector('.teacher-form-msg').textContent), null, { timeout: 10000 })
      const msgs = await p.evaluate(() => window.__fm)
      ok(msgs.includes('Uploading 1 of 2…') && msgs.includes('Uploading 2 of 2…') && /Sent\. It is in “Your submissions” below, waiting for review\./.test(msgs[msgs.length - 1]),
        'progress while sending: ' + msgs.map(m => '“' + m + '”').join(' → '))
      const d = await docs(p, 'teacher/')
      const itemPath = Object.keys(d).find(k => k.startsWith('teacher/u_editor01/items/'))
      const item = d[itemPath]
      edId = itemPath.split('/').pop(); edKey = 'u_editor01~' + edId; edPhotos = item.photos.map(x => x.id)
      ok(item && J(Object.keys(item).sort()) === J(['created', 'kind', 'label', 'note', 'photos', 'topic', 'unit', 'updated', 'v']) && item.v === 1 && item.unit === 6 && item.topic === '6.4' && item.kind === 'quiz' &&
        item.label === 'Period 3' && item.note === NOTE1 && item.photos.length === 2 && item.created > 0 && item.updated === item.created && /^[0-9a-z]{15}$/.test(edId),
        'the submission is saved at teacher/<uid>/items/<id> with exactly the agreed fields (id ' + edId + ')')
      ok(J(Object.keys(item.photos[0]).sort()) === J(['h', 'id', 'type', 'w']) && item.photos.every(x => x.type === 'image/jpeg' && x.w <= 1600 && x.h <= 1600) && item.photos[0].w === 1600 && item.photos[0].h === 1200 && item.photos[1].w === 800,
        'photos are stored as ids with size and type only: ' + item.photos.map(x => x.w + '×' + x.h + ' ' + x.type).join(', '))
      ok(!/Eddie|Editor|_blob|IMG_000|extra\.png/.test(J(d)), 'no names, file names or photo addresses are stored, only ids')
      ok(d['teacher/u_editor01'] && d['teacher/u_editor01'].v === 1 && d['teacher/u_editor01'].n === 1 && d['teacher/u_editor01'].updated > 0, 'the index document teacher/<uid> says { v: 1, n: 1, updated }')
      const rows = await assetRows(p), added = Object.keys(rows).filter(k => !before[k])
      ok(added.length === 2 && added.every(k => edPhotos.includes(k) && rows[k].type === 'image/jpeg'), 'exactly two photos were uploaded, both as image/jpeg (the third was removed before sending)')
      const c1 = await photoCheck(p, edPhotos[0]), c2 = await photoCheck(p, edPhotos[1])
      ok(c1.jpeg && c1.w === 1600 && c1.h === 1200 && !c1.meta && c2.jpeg && c2.w === 800 && c2.h === 600 && !c2.meta,
        'the uploaded files are JPEGs redrawn in the browser: 2400×1800 → ' + c1.w + '×' + c1.h + ', and the photo that carried EXIF and a GPS marker has none left')
      const form = await p.evaluate(() => ({ unit: document.querySelector('#teacher-unit').value, note: document.querySelector('#teacher-note').value, prev: document.querySelectorAll('.teacher-prev').length, focus: document.activeElement.className }))
      ok(form.unit === '' && form.note === '' && form.prev === 0 && /teacher-form-msg/.test(form.focus), 'the form is cleared after sending and focus moves to the message')
      const c = (await cards(p, '.teacher-own'))[0]
      await p.waitForFunction(() => [...document.querySelectorAll('.teacher-own .teacher-thumb img')].every(i => i.complete && i.naturalWidth > 0))
      ok(c.key === edKey && c.chip === 'Waiting for review' && c.thumbs === 2 && /Quiz or test, Unit 6/.test(c.title) && /Period 3/.test(c.text) && /6\.4 Heat Capacity|6\.4 /.test(c.text) && J(c.acts) === '["Delete"]',
        'it shows under “Your submissions” as “' + c.title + '” with “Waiting for review”, both photos and a Delete button')
      ok(await p.evaluate(() => window.__mock.refused) === 0, 'nothing the Editor did was refused by the rules')
    })

    await step('teacher: the photo viewer', async () => {
      const p = ed.page
      await p.locator('.teacher-own .teacher-thumb').first().click()
      await p.waitForFunction(() => { const i = document.querySelector('.dlg .teacher-big'); return i && i.complete && i.naturalWidth > 0 })
      const r1 = await p.evaluate(() => ({ title: document.querySelector('.dlg-head h2').textContent, w: document.querySelector('.teacher-big').naturalWidth, alt: document.querySelector('.teacher-big').alt,
        modal: document.querySelector('.dlg').getAttribute('aria-modal'), role: document.querySelector('.dlg').getAttribute('role'), prev: document.querySelector('.teacher-prev-btn').disabled }))
      await p.keyboard.press('ArrowRight')
      await p.waitForTimeout(80)
      const r2 = await p.evaluate(() => ({ title: document.querySelector('.dlg-head h2').textContent, next: document.querySelector('.teacher-next-btn').disabled, count: document.querySelector('.teacher-count').textContent }))
      await shot(p, 'viewer-1280', false)
      await p.keyboard.press('Escape')
      await p.waitForTimeout(80)
      const r3 = await p.evaluate(() => ({ open: !!document.querySelector('.dlg'), focus: document.activeElement.getAttribute('data-act') }))
      ok(r1.role === 'dialog' && r1.modal === 'true' && r1.title === 'Photo 1 of 2' && r1.w === 1600 && /^Photo 1 of 2 from a quiz or test$/.test(r1.alt) && r1.prev,
        'a thumbnail opens a dialog with the large photo (“' + r1.alt + '”)')
      ok(r2.title === 'Photo 2 of 2' && r2.count === 'Photo 2 of 2' && r2.next, 'the right arrow key moves to the next photo')
      ok(!r3.open && r3.focus === 'photo-0', 'Escape closes the viewer and focus goes back to the thumbnail')
      // on a phone, Previous and Next share one line (the count between them is for screen readers there; the title shows it)
      await p.setViewportSize({ width: 375, height: 800 })
      await p.locator('.teacher-own .teacher-thumb').first().click()
      await p.waitForSelector('.dlg .teacher-next-btn')
      const r4 = await p.evaluate(() => {
        const a = document.querySelector('.teacher-prev-btn').getBoundingClientRect(), b = document.querySelector('.teacher-next-btn').getBoundingClientRect(), d = document.querySelector('.dlg').getBoundingClientRect()
        return { row: Math.abs(a.top - b.top) < 2, inside: a.left >= d.left && b.right <= d.right, count: document.querySelector('.teacher-count').textContent, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }
      })
      await shot(p, 'viewer-375', false)
      await p.keyboard.press('Escape')
      await p.setViewportSize({ width: 1280, height: 900 })
      ok(r4.row && r4.inside && r4.count === 'Photo 1 of 2' && r4.over <= 0, '375px: the viewer\'s Previous and Next buttons sit on one line inside the dialog ' + J(r4))
    })

    await step('teacher: the owner sees it with the sender\'s name and approves it', async () => {
      own = await openAs('owner', { context: ctx, hash: 'teacher', tag: 'teacher-own' })
      await drawn(own.page)
      const before = J(await docs(own.page, 'teacher/')) + J(await docs(own.page, 'review/'))
      await own.page.waitForFunction(() => document.querySelectorAll('.teacher-review .teacher-card').length === 1, null, { timeout: 6000 })
      await own.page.waitForFunction(() => document.querySelector('.teacher-review .teacher-card-title').textContent === 'Eddie Editor', null, { timeout: 4000 })
      const c = (await cards(own.page, '.teacher-review'))[0]
      ok(c.key === edKey && c.title === 'Eddie Editor' && c.chip === 'Waiting for review' && c.thumbs === 2 && /Unit 6/.test(c.text) && /Quiz or test/.test(c.text) && /Period 3/.test(c.text) && c.text.includes(NOTE1) && J(c.acts) === J(['Approve', 'Not used', 'Delete']),
        'the owner\'s Review list shows Eddie Editor\'s submission: unit, topic, kind, label, note, photos, Approve / Not used / Delete')
      ok(J(await counts(own.page)) === J({ waiting: 1, approved: 0, applied: 0, rejected: 0, all: 1 }) && await pressed(own.page) === 'waiting', 'filters with counts: Waiting 1 (chosen), Approved 0, Added 0, Not used 0, All 1')
      ok(await own.page.evaluate(() => document.querySelector('.teacher-banner').hidden && !document.querySelector('.teacher-banner-idle').hidden), 'no banner while nothing is approved')
      ok(before === J(await docs(own.page, 'teacher/')) + J(await docs(own.page, 'review/')), 'opening the tab writes nothing')
      await btn(own.page, edKey, 'approve').click()
      await own.page.waitForFunction(() => /Nothing is waiting for review/.test(document.querySelector('.teacher-review .teacher-list-state').textContent), null, { timeout: 5000 })
      const all = await H.dump(own.page), rev = all[revPath(edKey)]
      ok(rev && rev.v === 1 && rev.status === 'approved' && rev.at > 0 && J(Object.keys(rev).sort()) === J(['at', 'status', 'v']) && J(Object.keys(all).filter(k => k.startsWith('review/'))) === J([revPath(edKey)]),
        'Approve writes review/<uid>/items/<id> = { v: 1, status: “approved”, at }, and nothing else under review/')
      ok(J(await counts(own.page)) === J({ waiting: 0, approved: 1, applied: 0, rejected: 0, all: 1 }), 'the counts follow: Waiting 0, Approved 1')
      const fa = await own.page.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.className))
      ok(/teacher-rev-h/.test(fa), 'the approved card left the Waiting list and focus moved to the list heading, not lost (' + fa + ')')
      const banner = await own.page.evaluate(() => ({ shown: !document.querySelector('.teacher-banner').hidden, text: document.querySelector('.teacher-banner').textContent }))
      ok(banner.shown && /1 approved submission not yet added\./.test(banner.text) && banner.text.includes('tell Claude in your chat') && banner.text.includes(LINE), 'banner: “' + banner.text.replace('Copy the sentence', '').trim() + '”')
      await own.page.locator('.teacher-copy').click()
      await own.page.waitForTimeout(300)
      const copied = await own.page.evaluate(async () => {
        const toast = document.getElementById('toasts').textContent, ta = document.querySelector('.dlg textarea')
        let clip = ''; try { clip = await navigator.clipboard.readText() } catch (e) {}
        return { toast, dlg: ta ? ta.value : '', clip }
      })
      ok((/Copied/.test(copied.toast) && copied.clip === LINE) || copied.dlg === LINE, 'Copy puts the sentence on the clipboard, or shows it ready to copy (' + (copied.dlg ? 'fallback dialog' : 'clipboard') + ')')
      if (copied.dlg) await own.page.keyboard.press('Escape')
      await own.page.locator('.teacher-filters [data-f="approved"]').click()
      await waitChip(own.page, '.teacher-review', edKey, 'Approved')
      ok(J((await cards(own.page, '.teacher-review'))[0].acts) === J(['Not used', 'Back to waiting', 'Delete']), 'an approved card offers Not used, Back to waiting and Delete')
      await waitChip(ed.page, '.teacher-own', edKey, 'Approved')
      ok(/will ask Claude to use its format/.test((await cards(ed.page, '.teacher-own'))[0].text), 'the Editor\'s open page changes to “Approved” by itself')
      ok(await ed.page.evaluate(() => !document.querySelector('.teacher-review') && !document.querySelector('[data-act="approve"]')), 'the Editor has no review buttons (only the owner approves)')
      await ed.page.reload(); await H.ready(ed.page); await drawn(ed.page)
      await waitChip(ed.page, '.teacher-own', edKey, 'Approved')
      await own.page.reload(); await H.ready(own.page); await drawn(own.page)
      await waitChip(own.page, '.teacher-review', edKey, 'Approved')
      ok(await pressed(own.page) === 'all' && J(await counts(own.page)) === J({ waiting: 0, approved: 1, applied: 0, rejected: 0, all: 1 }),
        'after a reload both pages still show “Approved” (the owner\'s list opens on All when nothing is waiting)')
    })

    await step('teacher: other friends see none of it', async () => {
      const e2 = await openAs('editor', { context: ctx, uid: 'u_editor02', hash: 'teacher', tag: 'teacher-ed2' })
      await drawn(e2.page)
      await e2.page.waitForFunction(() => /You haven't sent anything yet/.test((document.querySelector('.teacher-own .teacher-list-state') || {}).textContent || ''), null, { timeout: 5000 })
      const r = await e2.page.evaluate(async (id) => ({ cards: document.querySelectorAll('.teacher-card').length, text: document.querySelector('main').textContent,
        read: (await App.Cloud.read('teacher/u_editor01/items/' + id)).exists, idx: (await App.Cloud.read('teacher/u_editor01')).exists }), edId)
      ok(r.cards === 0 && !/Eddie|data table with three/.test(r.text) && !r.read && !r.idx, 'another Editor sees no cards and cannot read the first Editor\'s submission or index')
      await e2.close()
      const vw = await openAs('viewer', { context: ctx, hash: 'teacher', tag: 'teacher-vw' })
      await drawn(vw.page)
      await vw.page.waitForTimeout(300)
      const v = await vw.page.evaluate(() => ({ cards: document.querySelectorAll('.teacher-card').length, form: !!document.querySelector('.teacher-form'), text: document.querySelector('main').textContent }))
      ok(v.cards === 0 && !v.form && !/Period 3|Eddie|data table with three/.test(v.text) && /view-only/.test(v.text), 'a viewer sees the view-only explanation, no form and nobody\'s submissions')
      await vw.close()
    })

    await step('teacher: a Contributor sends one; Not used and Back to waiting', async () => {
      con = await openAs('contributor', { context: ctx, hash: 'teacher', tag: 'teacher-con' })
      await drawn(con.page)
      const img = await images(con.page)
      await fill(con.page, { unit: '6', topic: '', kind: 'Worksheet', note: NOTE2 })
      await con.page.setInputFiles('.teacher-file', [file('ws.png', 'image/png', img.small)])
      await previews(con.page, 1)
      await con.page.locator('.teacher-send-btn').click()
      await con.page.waitForFunction(() => document.querySelectorAll('.teacher-own .teacher-card').length === 1, null, { timeout: 8000 })
      const d = await docs(con.page, 'teacher/u_contrib01')
      const path = Object.keys(d).find(k => k.includes('/items/'))
      conKey = 'u_contrib01~' + path.split('/').pop()
      ok(path && d[path].kind === 'worksheet' && d[path].topic === '' && d[path].photos.length === 1 && d['teacher/u_contrib01'].n === 1, 'a Contributor can send a submission (topic left out, one photo)')
      await own.page.locator('.teacher-filters [data-f="all"]').click()
      await own.page.waitForFunction(() => document.querySelectorAll('.teacher-review .teacher-card').length === 2, null, { timeout: 6000 })
      const cs = await cards(own.page, '.teacher-review')
      ok(cs[0].key === conKey && cs[0].title === 'Cora Contributor' && cs[1].key === edKey && /Topic not given/.test(cs[0].text), 'the owner\'s All list has both, newest first: ' + cs.map(c => c.title + ' (' + c.chip + ')').join(', '))
      await btn(own.page, conKey, 'reject').click()
      await waitChip(own.page, '.teacher-review', conKey, 'Not used')
      await waitChip(con.page, '.teacher-own', conKey, 'Not used')
      ok((await H.dump(own.page))[revPath(conKey)].status === 'rejected', 'Not used writes status “rejected” and the Contributor sees “Not used”')
      await btn(own.page, conKey, 'waiting').click()
      await waitChip(own.page, '.teacher-review', conKey, 'Waiting for review')
      await waitChip(con.page, '.teacher-own', conKey, 'Waiting for review')
      ok(!(await H.dump(own.page))[revPath(conKey)], 'Back to waiting removes the review document, and the Contributor sees “Waiting for review” again')
    })

    await step('teacher: “applied” shows as Added to the practice tests', async () => {
      await own.page.evaluate(p => window.__mock.seed({ [p]: { v: 1, status: 'applied', at: Date.now(), note: 'Added data-table sets to Unit 6.' } }), revPath(edKey))
      await waitChip(ed.page, '.teacher-own', edKey, 'Added to the practice tests')
      const e = (await cards(ed.page, '.teacher-own'))[0]
      ok(/Note: Added data-table sets to Unit 6\./.test(e.text) && /now part of the class-style practice tests/.test(e.text), 'the sender sees “Added to the practice tests” and Claude\'s short note')
      await waitChip(own.page, '.teacher-review', edKey, 'Added to the practice tests')
      const c = await counts(own.page)
      ok(c.applied === 1 && c.approved === 0 && c.waiting === 1 && await own.page.evaluate(() => document.querySelector('.teacher-banner').hidden), 'the owner\'s counts: Added 1, Approved 0, and the banner is gone')
      ok(J((await cards(own.page, '.teacher-review')).find(x => x.key === edKey).acts) === '["Delete"]', 'an added card keeps only Delete')
    })

    await step('teacher: links to one submission', async () => {
      await H.go(ed.page, 'teacher-' + edId)
      await ed.page.waitForFunction(() => document.querySelector('.teacher-target'), null, { timeout: 5000 })
      const r1 = await ed.page.evaluate(() => ({ key: document.querySelector('.teacher-target').getAttribute('data-key'), focus: document.activeElement.getAttribute('data-key'), st: document.querySelector('.teacher-status').textContent }))
      ok(r1.key === edKey && r1.focus === edKey && /from the link/.test(r1.st), '#teacher-<id> opens the sender\'s own submission, highlighted and focused')
      const hash = await own.page.evaluate(id => App.Cloud.itemHash('teacher', id, 'u_editor01'), edId)
      await own.page.locator('.teacher-filters [data-f="waiting"]').click()
      await H.go(own.page, hash)
      await own.page.waitForFunction(() => document.querySelector('.teacher-target'), null, { timeout: 5000 })
      ok(await own.page.evaluate(() => document.querySelector('.teacher-target').getAttribute('data-key')) === edKey && await pressed(own.page) === 'all' && /^teacher-[0-9a-f]+-[0-9a-z]+$/.test(hash),
        'the owner\'s link #' + hash + ' shows that friend\'s submission (filter All)')
      const e2 = await openAs('editor', { context: ctx, uid: 'u_editor02', hash, tag: 'teacher-ed2-link' })
      await drawn(e2.page)
      ok(/someone else's submission/.test(await statusText(e2.page)) && !(await e2.page.$('.teacher-card')), 'that link opened by another friend says it is someone else\'s and shows nothing')
      await e2.close()
      await H.go(ed.page, 'teacher-zzzz9999zzzz')
      await ed.page.waitForFunction(() => /not found/.test(document.querySelector('.teacher-status').textContent), null, { timeout: 5000 })
      ok(true, 'a link to a submission that is gone says it was not found')
      await H.go(ed.page, 'teacher'); await H.go(own.page, 'teacher')
      await own.page.waitForFunction(() => document.querySelectorAll('.teacher-review .teacher-card').length >= 1, null, { timeout: 5000 })
    })

    await step('teacher: screenshots and narrow screens (owner and sender)', async () => {
      await own.page.locator('.teacher-filters [data-f="all"]').click()
      await own.page.waitForFunction(() => [...document.querySelectorAll('.teacher-review .teacher-thumb img')].every(i => i.complete && i.naturalWidth > 0))
      await shot(own.page, 'owner-1280')
      await own.page.emulateMedia({ colorScheme: 'dark' }); await shot(own.page, 'owner-1280-dark'); await own.page.emulateMedia({ colorScheme: 'light' })
      for (const [w, dark] of [[375, false], [375, true], [320, false]]) {
        for (const a of [own, ed]) {
          await a.page.setViewportSize({ width: w, height: 800 })
          await a.page.emulateMedia({ colorScheme: dark ? 'dark' : 'light' })
          await a.page.waitForTimeout(120)
          const over = await H.overflow(a.page)
          ok(over <= 0, (a === own ? 'owner' : 'sender') + ' ' + w + ' px' + (dark ? ' dark' : '') + ': no sideways scroll (' + over + ')')
          if (w === 375) await shot(a.page, (a === own ? 'owner' : 'sender') + '-375' + (dark ? '-dark' : ''))
        }
      }
      for (const a of [own, ed]) { await a.page.setViewportSize({ width: 1280, height: 900 }); await a.page.emulateMedia({ colorScheme: 'light' }) }
    })

    await step('teacher: delete (cancel, the sender\'s own, the owner\'s)', async () => {
      await btn(ed.page, edKey, 'delete').click()
      await ed.page.locator('.dlg').getByRole('button', { name: 'Cancel', exact: true }).click()
      await ed.page.waitForTimeout(200)
      ok(!!(await H.dump(ed.page))['teacher/u_editor01/items/' + edId], 'Cancel in the confirm dialog deletes nothing')
      await btn(ed.page, edKey, 'delete').click()
      const msg = await ed.page.locator('.dlg .dlg-msg').innerText()
      await ed.page.locator('.dlg').getByRole('button', { name: 'Delete', exact: true }).click()
      await ed.page.waitForFunction(() => document.querySelectorAll('.teacher-own .teacher-card').length === 0, null, { timeout: 6000 })
      await ed.page.waitForTimeout(200)
      const d = await H.dump(ed.page), rows = await assetRows(ed.page)
      ok(/2 photos will be deleted for good/.test(msg) && !d['teacher/u_editor01/items/' + edId] && edPhotos.every(id => !rows[id]) && d['teacher/u_editor01'].n === 0,
        'the sender deletes their own submission: the item and both photos are gone, the index says n = 0 (“' + msg + '”)')
      await own.page.waitForFunction(k => ![...document.querySelectorAll('.teacher-review .teacher-card')].some(c => c.getAttribute('data-key') === k), edKey, { timeout: 6000 })
      ok(true, 'it disappears from the owner\'s open Review list')
      const conPhotos = Object.entries(await H.dump(own.page)).find(([k]) => k.startsWith('teacher/u_contrib01/items/'))[1].photos.map(x => x.id)
      await btn(own.page, conKey, 'approve').click()
      await own.page.waitForFunction(p => (window.__mock.dump()[p] || {}).status === 'approved', revPath(conKey))
      await waitChip(own.page, '.teacher-review', conKey, 'Approved')
      await btn(own.page, conKey, 'delete').click()
      const omsg = await own.page.locator('.dlg .dlg-msg').innerText()
      await own.page.locator('.dlg').getByRole('button', { name: 'Delete', exact: true }).click()
      await own.page.waitForFunction(() => document.querySelectorAll('.teacher-review .teacher-card').length === 0, null, { timeout: 6000 })
      await own.page.waitForTimeout(200)
      const d2 = await H.dump(own.page), rows2 = await assetRows(own.page)
      ok(/your review of it/.test(omsg) && !Object.keys(d2).some(k => k.startsWith('teacher/u_contrib01/items/')) && !d2[revPath(conKey)] && conPhotos.every(id => !rows2[id]),
        'the owner deletes a friend\'s submission: the item, its review and its photo are gone')
      await con.page.waitForFunction(() => document.querySelectorAll('.teacher-own .teacher-card').length === 0, null, { timeout: 6000 })
      ok(/No submissions yet/.test(await own.page.locator('.teacher-review .teacher-list-state').innerText()), 'the Contributor\'s list empties too, and the owner sees “No submissions yet”')
    })

    await step('teacher: the owner adds one with the same form (photos a friend sent by text)', async () => {
      const p = own.page
      await fill(p, { unit: '2', topic: '', kind: 'Notes or slides', label: '', note: 'Lewis structure slides always end with a formal-charge table to fill in.' })
      await p.locator('.teacher-send-btn').click()
      await p.waitForFunction(() => document.querySelectorAll('.teacher-review .teacher-card').length === 1 && /Added\./.test(document.querySelector('.teacher-form-msg').textContent), null, { timeout: 8000 })
      const d = await H.dump(p), path = Object.keys(d).find(k => k.startsWith('teacher/u_owner01/items/')), c = (await cards(p, '.teacher-review'))[0]
      ok(path && d[path].kind === 'notes' && d[path].photos.length === 0 && d['teacher/u_owner01'].n === 1 && c.title === 'You' && c.chip === 'Waiting for review' && /No photos: note only/.test(c.text) &&
        J(c.acts) === J(['Approve', 'Not used', 'Delete']) && /Added\. It is in the review list above, waiting for review\./.test(await p.locator('.teacher-form-msg').innerText()),
        'the owner\'s own note-only submission is saved under their id and shows in Review as “You”, waiting for review')
      const key = 'u_owner01~' + path.split('/').pop()
      await btn(p, key, 'delete').click()
      await p.locator('.dlg').getByRole('button', { name: 'Delete', exact: true }).click()
      await p.waitForFunction(() => document.querySelectorAll('.teacher-review .teacher-card').length === 0, null, { timeout: 6000 })
      await p.waitForTimeout(150)
      const d2 = await H.dump(p)
      ok(!d2[path] && d2['teacher/u_owner01'].n === 0, 'the owner deletes their own submission; their index says n = 0')
    })
  } finally {
    await ctx.close()
  }

  await step('teacher: the owner with many people: listeners stay bounded, and statuses work for people read once and live', async () => {
    const t0 = Date.now(), seed = {}, N = 25
    for (let k = 0; k < N; k++) { // u_many00 is the most recently active; from u_many20 on they are read once, not live
      const u = 'u_many' + String(k).padStart(2, '0')
      seed['teacher/' + u] = { v: 1, n: 1, updated: t0 - k * 1000 }
      seed['teacher/' + u + '/items/m' + k + 'aaa'] = { v: 1, unit: 1 + (k % 6), topic: '', kind: 'worksheet', label: '', note: 'Format note number ' + k + ' for the list.', photos: [], created: t0 - k * 1000, updated: t0 - k * 1000 }
    }
    seed['review/u_many24/items/m24aaa'] = { v: 1, status: 'approved', at: t0 }
    seed['review/u_many01/items/m1aaa'] = { v: 1, status: 'rejected', at: t0 }
    const o = await openAs('owner', { hash: 'teacher', seed, tag: 'teacher-many' })
    const p = o.page
    await drawn(p)
    await p.waitForFunction(n => document.querySelectorAll('.teacher-review .teacher-card').length >= 1 && document.querySelector('.teacher-filters [data-f="all"] .teacher-n').textContent === String(n), N, { timeout: 8000 })
    await p.locator('.teacher-filters [data-f="all"]').click()
    await p.waitForFunction(n => document.querySelectorAll('.teacher-review .teacher-card').length === n, N, { timeout: 8000 })
    await waitChip(p, '.teacher-review', 'u_many24~m24aaa', 'Approved')
    const n = await p.evaluate(() => window.__mock.listeners())
    ok(n === 41, 'owner with ' + N + ' people: 41 listeners (the index, then items and reviews for the 20 most recently active people), well under 64 (' + n + ')')
    ok(J(await counts(p)) === J({ waiting: 23, approved: 1, applied: 0, rejected: 1, all: 25 }) && (await cards(p, '.teacher-review')).find(c => c.key === 'u_many01~m1aaa').chip === 'Not used',
      'statuses show for live people and for people read once: ' + J(await counts(p)))
    await btn(p, 'u_many23~m23aaa', 'approve').click()
    await waitChip(p, '.teacher-review', 'u_many23~m23aaa', 'Approved')
    await btn(p, 'u_many24~m24aaa', 'waiting').click()
    await waitChip(p, '.teacher-review', 'u_many24~m24aaa', 'Waiting for review')
    const d = await H.dump(p)
    ok(d['review/u_many23/items/m23aaa'].status === 'approved' && !d['review/u_many24/items/m24aaa'], 'Approve and Back to waiting on people read once write review/<uid>/items/<id> and show at once')
    await btn(p, 'u_many22~m22aaa', 'delete').click()
    await p.locator('.dlg').getByRole('button', { name: 'Delete', exact: true }).click()
    await p.waitForFunction(() => !document.querySelector('.teacher-card[data-key="u_many22~m22aaa"]'), null, { timeout: 6000 })
    ok(!(await H.dump(p))['teacher/u_many22/items/m22aaa'], 'deleting the submission of a person read once takes it off the list at once')
    await p.evaluate(() => window.__mock.seed({ 'review/u_many02/items/m2aaa': { v: 1, status: 'applied', at: Date.now(), note: 'Added.' } })) // as Claude marks one applied
    await waitChip(p, '.teacher-review', 'u_many02~m2aaa', 'Added to the practice tests')
    ok(true, 'a review written elsewhere shows live for one of the 20 most recently active people')
    await o.close()
  })

  await step('teacher: photo limits and files that are not photos', async () => {
    const a = await openAs('editor', { hash: 'teacher', tag: 'teacher-limits' })
    const p = a.page
    await drawn(p)
    const img = await images(p), msg = () => p.locator('.teacher-photo-msg').innerText()
    await p.setInputFiles('.teacher-file', [file('notes.txt', 'text/plain', Buffer.from('not a photo').toString('base64'))])
    await p.waitForFunction(() => /not a photo/.test(document.querySelector('.teacher-photo-msg').textContent), null, { timeout: 4000 })
    const m1 = await msg()
    await p.setInputFiles('.teacher-file', [file('IMG_1234.HEIC', 'image/heic', Buffer.from('ftypheic not really a photo').toString('base64'))])
    await p.waitForFunction(() => /HEIC/.test(document.querySelector('.teacher-photo-msg').textContent), null, { timeout: 8000 })
    const m2 = await msg()
    ok(/^notes\.txt: That file is not a photo\./.test(m1) && /IMG_1234\.HEIC: This browser cannot open HEIC photos\. Take a screenshot/.test(m2) && await p.locator('.teacher-prev').count() === 0,
      'a file that is not a photo, and a HEIC photo the browser cannot open, are refused with a short reason and nothing is added (“' + m2 + '”)')
    await p.setInputFiles('.teacher-file', Array.from({ length: 7 }, (_, k) => file('p' + k + '.png', 'image/png', img.small)))
    await previews(p, 6)
    const m3 = await msg(), cnt = await p.locator('#teacher-photos-count').innerText()
    await p.locator('.teacher-add-photos').click()
    await p.waitForTimeout(100)
    const m4 = await msg()
    ok(/One photo was left out: up to 6 fit in one submission\./.test(m3) && cnt === '6 of 6 added' && /already has 6 photos/.test(m4),
      'at most 6 photos: the 7th is left out with a note, and Add photos says the submission is full')
    ok(await p.evaluate(() => window.__mock.writes) === 0 && Object.keys(await assetRows(p)).length === 0, 'choosing photos uploads and writes nothing until Send')
    await a.close()
  })

  await step('teacher: a photo that fails part-way leaves no half submission', async () => {
    const a = await openAs('editor', { hash: 'teacher', latency: 250, tag: 'teacher-partial' })
    const p = a.page
    await drawn(p)
    const img = await images(p)
    await fill(p, { unit: '3', topic: '', kind: 'Grading or rubric', label: 'Honors', note: 'Free-response work is graded with one point per labelled step.' })
    await p.setInputFiles('.teacher-file', [file('one.png', 'image/png', img.small), file('two.png', 'image/png', img.big)])
    await previews(p, 2)
    await p.locator('.teacher-send-btn').click()
    await p.waitForFunction(() => /Uploading 2 of 2/.test(document.querySelector('.teacher-form-msg').textContent), null, { timeout: 8000 })
    await p.evaluate(() => window.__mock.failNext('assets', 'quota_or_state'))
    await p.waitForFunction(() => /could not be uploaded/.test(document.querySelector('.teacher-form-msg').textContent), null, { timeout: 8000 })
    await p.waitForFunction(() => ![...Array(localStorage.length).keys()].some(i => localStorage.key(i).startsWith('__mockasset:')), null, { timeout: 4000 }).catch(() => {})
    const r = await p.evaluate(() => ({ msg: document.querySelector('.teacher-form-msg').textContent, prev: document.querySelectorAll('.teacher-prev img').length, flag: [...document.querySelectorAll('.teacher-prev-flag')].map(x => x.textContent),
      note: document.querySelector('#teacher-note').value, unit: document.querySelector('#teacher-unit').value, items: Object.keys(window.__mock.dump()).filter(k => k.includes('/items/')),
      assets: [...Array(localStorage.length).keys()].map(i => localStorage.key(i)).filter(k => k.startsWith('__mockasset:')).length, focus: document.activeElement.className }))
    ok(/^Photo 2 of 2 \(two\.png\) could not be uploaded\. The page has no room for more photos right now\. Tell the page owner\. Nothing was sent\./.test(r.msg) && /teacher-form-msg/.test(r.focus), 'the message names the photo that failed and why: “' + r.msg + '”')
    ok(r.prev === 2 && J(r.flag) === '["Did not upload"]' && r.note.startsWith('Free-response') && r.unit === '3', 'the form keeps everything, and the photo that failed is marked')
    ok(!r.items.length && r.assets === 0, 'no submission was created and the photo that did upload was removed again')
    await shot(p, 'partial-failure-1280')
    await p.locator('.teacher-send-btn').click()
    await p.waitForFunction(() => document.querySelectorAll('.teacher-own .teacher-card').length === 1, null, { timeout: 10000 })
    const d = Object.entries(await H.dump(p)).find(([k]) => k.includes('/items/'))
    ok(d && d[1].photos.length === 2 && d[1].kind === 'grading' && d[1].label === 'Honors', 'sending again works and saves both photos')
    await a.close()
  })

  await step('teacher: a viewer whose level is not told', async () => {
    const a = await openAs('viewer', { canNull: true, hash: 'teacher', tag: 'teacher-null' })
    const p = a.page
    await drawn(p)
    const r0 = await p.evaluate(() => ({ form: !!document.querySelector('.teacher-form'), photos: !!document.querySelector('.teacher-add-photos'), text: document.querySelector('.teacher-send').textContent }))
    ok(r0.form && !r0.photos && /can't upload photos, so describe the format in words/.test(r0.text), 'the form is offered without photos (this view cannot upload), saying to describe the format in words')
    await fill(p, { unit: '1', topic: '', kind: 'Notes or slides', note: 'Slides end with three quick check questions.' })
    await p.locator('.teacher-send-btn').click()
    await p.waitForFunction(() => document.querySelector('.teacher-cant'), null, { timeout: 6000 })
    const r = await p.evaluate(() => ({ status: document.querySelector('.teacher-status').textContent, form: !!document.querySelector('.teacher-form'), refused: window.__mock.refused,
      items: Object.keys(window.__mock.dump()).filter(k => k.startsWith('teacher/')), focus: document.activeElement.id, cant: document.querySelector('.teacher-cant').textContent }))
    ok(/view-only, so nothing was sent/.test(r.status) && !r.form && r.refused >= 1 && !r.items.length && r.focus === 'teacher-cant-h' && /Send the photos to the page owner/.test(r.cant),
      'the refused write turns the tab view-only: no form, a clear message, focus on the explanation, nothing saved')
    await a.close()
  })

  await step('teacher: a slow or failing database', async () => {
    const a = await openAs('editor', { db: 'hang', hash: 'home', tag: 'teacher-hang' })
    await a.page.evaluate(() => { App.Cloud.T.slow = 300 })
    await H.go(a.page, 'teacher')
    await a.page.waitForFunction(() => /Still loading/.test((document.querySelector('.teacher-own .teacher-list-state') || {}).textContent || ''), null, { timeout: 4000 })
    ok(await a.page.evaluate(() => !!document.querySelector('.teacher-form')), 'when the database does not answer, “Your submissions” says it is still loading after the time limit, and the form stays usable')
    await a.close()
    const o = await openAs('owner', { hash: 'home', tag: 'teacher-fail' })
    await o.page.evaluate(() => window.__mock.failNext('listen', 'resource_exhausted'))
    await H.go(o.page, 'teacher')
    await o.page.waitForFunction(() => /could not be loaded/.test((document.querySelector('.teacher-review .teacher-list-state') || {}).textContent || ''), null, { timeout: 5000 })
    const t = await o.page.locator('.teacher-review .teacher-list-state').innerText()
    ok(/Too many requests at once/.test(t), 'when the listing fails, the owner gets a short reason: “' + t + '”')
    await o.close()
  })

  // ---------- found in review ----------
  await step('teacher: before access is known, and the owner without uploads', async () => {
    const o = await openAs('owner', { hash: 'home', tag: 'teacher-review-fix' })
    const p = o.page
    // the tab is drawn at once, before App.Cloud.ready() answers (a microtask later here, up to 10 s on a slow platform): it must not be blank
    const first = await p.evaluate(() => new Promise(r => {
      window.addEventListener('hashchange', () => r({ loading: (document.querySelector('main .teacher-loading') || {}).textContent || '', body: document.querySelector('main .teacher-body').children.length }), { once: true })
      location.hash = 'teacher'
    }))
    ok(/Checking what you can do here/.test(first.loading) && first.body === 1, 'teacher: until access is known, the tab says it is checking (it was blank before)')
    await drawn(p)
    ok(!(await p.locator('main .teacher-loading').count()), 'teacher: the checking line goes away once the tab is drawn')
    // the owner in a view where uploads are not available: the note must not tell the owner to send photos to the page owner
    await p.evaluate(() => { const i = App.Cloud.info(); i.assets = null; i.canUpload = false; App.rerender(true) })
    await p.waitForSelector('main .teacher-send .note')
    const t = await p.locator('main .teacher-send .note').first().innerText()
    ok(/can't upload photos, so describe the format in words/.test(t) && !/send the photos to/i.test(t) && !(await p.locator('.teacher-add-photos').count()), 'teacher (owner without uploads): “' + t + '”')
    await o.close()
  })
}
