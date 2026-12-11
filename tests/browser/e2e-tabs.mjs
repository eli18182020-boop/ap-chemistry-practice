// Browser checks for the nine-section header and the added tabs (Adaptive, FRQs, Study guide, Results; Ask Claude and Teacher format
// have their own suite, e2e-cloud.mjs, which runs them against a stand-in for the platform).
// Usage: serve site/ (node tests/browser/serve.mjs site <port>), then E2E_URL=http://127.0.0.1:<port>/ node tests/browser/e2e-tabs.mjs
// Shared checks live here. Each tab adds its own checks in tests/browser/tabs/<tab>.mjs, which exports
//   async function run({ browser, page, URL, SHOTS, ok, step, errors, fresh })
// page is a desktop page (1280×900) already on the site in local-storage mode; fresh(opts) opens a new page with empty storage.
import { createRequire } from 'module'
const { chromium } = createRequire(import.meta.url)('playwright')
const URL = process.env.E2E_URL || process.argv[2] || 'http://127.0.0.1:8765/', SHOTS = (process.env.SHOTS || (process.env.TMPDIR || '/tmp') + '/apchem-shots') + '/'
await import('node:fs').then(fs => fs.mkdirSync(SHOTS, { recursive: true }))
const errors = []
let fails = 0
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL  ' + m) } else console.log('ok    ' + m) }
const browser = await chromium.launch()
const pages = []
function watch(p, tag) {
  p.on('console', m => { if (m.type() === 'error') errors.push(tag + ' console: ' + m.text()) })
  p.on('pageerror', e => errors.push(tag + ' pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')))
}
/** A new page in its own context (empty storage). opts: { width, height, dark, tag } */
async function fresh(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.width || 1280, height: opts.height || 900 }, colorScheme: opts.dark ? 'dark' : 'light' })
  const p = await ctx.newPage()
  watch(p, opts.tag || 'page' + pages.length)
  pages.push(p)
  return p
}
const page = await fresh({ tag: 'desktop' })
const step = async (label, fn) => { try { await fn() } catch (e) { fails++; console.log('FAIL  ' + label + ': ' + String(e.message).split('\n')[0]); await page.screenshot({ path: SHOTS + 'fail-tabs-' + label.replace(/\W+/g, '-') + '.png' }).catch(() => {}) } }
const ready = p => p.waitForFunction(() => window.App && App.S && App.S.ready, null, { timeout: 15000 })
async function open(p, hash) { await p.evaluate(h => { location.hash = h }, hash); await p.waitForTimeout(120) }
const current = p => p.evaluate(() => [...document.querySelectorAll('.top-nav a[aria-current="page"]')].map(a => a.getAttribute('href')))
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

const NAV = [['#home', 'Practice'], ['#adaptive', 'Adaptive'], ['#frq', 'FRQs'], ['#guide', 'Study guide'], ['#overview', 'Results'], ['#ask', 'Ask Claude'], ['#teacher', 'Teacher format'], ['#topics', 'Topics'], ['#history', 'Progress']]
const VIEW_CLASS = { '#adaptive': 'adaptive', '#frq': 'frqs', '#guide': 'guide', '#overview': 'overview', '#ask': 'ask', '#teacher': 'teacher' }
const BREAK = 1120 // styles.css: at this width and below, the links get their own sideways-scrolling row

await page.goto(URL + '#home')
await ready(page)
await page.waitForSelector('.preset')

await step('header links', async () => {
  const links = await page.$$eval('.top-nav a', as => as.map(a => [a.getAttribute('href'), a.textContent.trim()]))
  ok(JSON.stringify(links) === JSON.stringify(NAV), 'the header has the nine sections in order: ' + links.map(l => l[1]).join(', '))
  ok(JSON.stringify(await current(page)) === '["#home"]', 'Practice is marked current on the home page')
})

await step('each section opens from the header', async () => {
  for (const [href, label] of NAV) {
    await page.locator('.top-nav a', { hasText: label }).first().click()
    await page.waitForTimeout(150)
    const cur = await current(page)
    const h1 = await page.locator('main h1').first().innerText().catch(() => '')
    const focused = await page.evaluate(() => document.activeElement && document.activeElement.tagName)
    ok((await page.evaluate(() => location.hash)) === href && JSON.stringify(cur) === JSON.stringify([href]) && h1.length > 0,
      label + ' opens (' + href + '), is the only current link, heading “' + h1 + '”')
    if (VIEW_CLASS[href]) {
      ok(await page.locator('main .page.' + VIEW_CLASS[href]).count() === 1, label + ' draws its own page (.page.' + VIEW_CLASS[href] + ')')
      ok(focused === 'H1', label + ' moves focus to its heading')
    }
  }
  const h1 = await page.locator('main h1').first().innerText()
  ok(h1 === 'Your progress', 'the Progress page heading reads “Your progress”')
})

await step('sub-routes and unknown ids', async () => {
  const info = await page.evaluate(() => ({ frq: Object.keys(App.S.B.frq)[0], title: App.S.B.frq[Object.keys(App.S.B.frq)[0]].title, topic: App.S.B.topics[0].id, unitOf: App.S.B.topics[0].unit }))
  const parse = await page.evaluate(i => [App.parseHash('frq-' + i.frq), App.parseHash('frq-nope'), App.parseHash('adaptive-' + i.topic), App.parseHash('adaptive-u3'), App.parseHash('adaptive-9.9'),
    App.parseHash('guide-u2'), App.parseHash('guide-' + i.topic), App.parseHash('guide-x'), App.parseHash('unit-4'), App.parseHash('overview'), App.parseHash('')], info)
  const want = [{ name: 'frq', arg: { id: info.frq } }, { name: 'frq', arg: { unknown: 'nope' } }, { name: 'adaptive', arg: { topic: info.topic } }, { name: 'adaptive', arg: { unit: 3 } },
    { name: 'adaptive', arg: { unknown: '9.9' } }, { name: 'guide', arg: { unit: 2 } }, { name: 'guide', arg: { topic: info.topic, unit: info.unitOf } }, { name: 'guide', arg: { unknown: 'x' } },
    { name: 'topics', arg: { unit: 4 } }, { name: 'overview', arg: {} }, { name: 'home', arg: {} }]
  ok(JSON.stringify(parse) === JSON.stringify(want), 'App.parseHash reads every sub-route' + (JSON.stringify(parse) === JSON.stringify(want) ? '' : ': ' + JSON.stringify(parse)))
  const cases = [['frq-' + info.frq, '#frq', { id: info.frq }], ['frq-nope', '#frq', { unknown: 'nope' }], ['adaptive-' + info.topic, '#adaptive', { topic: info.topic }], ['adaptive-u3', '#adaptive', { unit: 3 }],
    ['adaptive-zz', '#adaptive', { unknown: 'zz' }], ['guide-u3', '#guide', { unit: 3 }], ['guide-qq', '#guide', { unknown: 'qq' }], ['build', '#home', null], ['unit-2', '#topics', { unit: 2 }]]
  for (const [hash, link, arg] of cases) {
    await open(page, hash)
    const cur = await current(page), got = await page.evaluate(() => { const a = Object.assign({}, App.S.arg); delete a.keepScroll; return a })
    ok(JSON.stringify(cur) === JSON.stringify([link]) && (!arg || JSON.stringify(got) === JSON.stringify(arg)), '#' + hash + ' marks ' + link + (arg ? ' with ' + JSON.stringify(got) : ''))
  }
  await open(page, 'frq-' + info.frq)
  ok((await page.locator('main h1').innerText()) === info.title, 'one free-response question opens with its title as the heading')
  await open(page, 'no-such-page')
  ok(JSON.stringify(await current(page)) === '["#home"]', 'an unknown page falls back to Practice')
})

await step('wide and narrow headers', async () => {
  for (const w of [1280, 1100, BREAK + 1, BREAK, 1024, 961, 960, 900, 768, 640, 390, 375, 320]) {
    const p = await fresh({ width: w, height: 800, tag: 'w' + w })
    await p.goto(URL + '#history'); await ready(p); await p.waitForTimeout(200)
    const m = await p.evaluate(() => {
      const nav = document.querySelector('.top-nav'), links = [...nav.querySelectorAll('a')], cur = nav.querySelector('[aria-current="page"]')
      const nr = nav.getBoundingClientRect(), cr = cur.getBoundingClientRect(), brand = document.querySelector('.brand').getBoundingClientRect(), theme = document.getElementById('theme-btn').getBoundingClientRect()
      return { rows: new Set(links.map(a => Math.round(a.getBoundingClientRect().top))).size, scrolls: nav.scrollWidth > nav.clientWidth + 1, ownRow: nr.top >= brand.bottom - 1,
        curIn: cr.left >= nr.left - 1 && cr.right <= nr.right + 1, brandIn: brand.left >= 0 && brand.right <= innerWidth, themeIn: theme.left >= 0 && theme.right <= innerWidth && theme.width >= 36,
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth }
    })
    ok(m.over <= 0 && m.rows === 1 && m.curIn && m.brandIn && m.themeIn, w + 'px: no sideways page scroll (' + m.over + '), links on one line, current link in view, brand and theme button on screen' +
      (m.scrolls ? ' (links scroll inside their row)' : '') + (m.ownRow ? ' (links on their own row)' : ''))
    if (w > BREAK) ok(!m.scrolls && !m.ownRow, w + 'px: every link fits beside the brand without scrolling')
    else ok(m.ownRow, w + 'px: the links have their own row')
    await p.screenshot({ path: SHOTS + 'tabs-header-' + w + '.png', clip: { x: 0, y: 0, width: w, height: 140 } })
    if (w === 375) {
      await p.locator('#theme-btn').click()
      ok(await p.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'dark', '375px: the theme button works')
      await p.screenshot({ path: SHOTS + 'tabs-header-375-dark.png', clip: { x: 0, y: 0, width: w, height: 140 } })
      for (const [href] of NAV) {
        await open(p, href.slice(1)); await p.waitForTimeout(100)
        const o = await overflow(p)
        const curIn = await p.evaluate(() => { const nav = document.querySelector('.top-nav'), c = nav.querySelector('[aria-current="page"]'); if (!c) return false; const a = nav.getBoundingClientRect(), b = c.getBoundingClientRect(); return b.left >= a.left - 1 && b.right <= a.right + 1 })
        ok(o <= 0 && curIn, '375px ' + href + ': no sideways scroll (' + o + ') and the current link is scrolled into view')
        await p.screenshot({ path: SHOTS + 'tabs-375-' + href.slice(1) + '.png', fullPage: true })
      }
    }
    await p.context().close()
  }
  // Without the web font (blocked, or slow to load) a wider system font is used: the header must still fit just above the breakpoint.
  const ctx = await browser.newContext({ viewport: { width: BREAK + 1, height: 600 } })
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort())
  const fp = await ctx.newPage()
  await fp.goto(URL + '#ask'); await ready(fp); await fp.waitForTimeout(200)
  const f = await fp.evaluate(() => {
    const nav = document.querySelector('.top-nav'), links = [...nav.querySelectorAll('a')], brand = document.querySelector('.brand').getBoundingClientRect(), theme = document.getElementById('theme-btn').getBoundingClientRect()
    return { rows: new Set(links.map(a => Math.round(a.getBoundingClientRect().top))).size, oneLine: Math.abs(theme.top - brand.top) < 20 && nav.getBoundingClientRect().top < brand.bottom, scrolls: nav.scrollWidth > nav.clientWidth + 1, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }
  })
  ok(f.rows === 1 && f.oneLine && !f.scrolls && f.over <= 0, (BREAK + 1) + 'px without the web font: brand, links and theme button still share one line ' + JSON.stringify(f))
  await ctx.close()
})

await step('keyboard focus is visible on header links', async () => {
  await open(page, 'adaptive')
  await page.locator('.top-nav a[href="#adaptive"]').focus()
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab')
  const sh = await page.evaluate(() => getComputedStyle(document.activeElement).boxShadow)
  ok(/,/.test(sh) && sh !== 'none', 'the current link shows the focus ring as well as its underline (' + sh.slice(0, 60) + '…)')
})

await step('older saves load and gain the new records', async () => {
  const p = await fresh({ tag: 'legacy' })
  await p.goto(URL + '#home'); await ready(p)
  await p.evaluate(() => {
    localStorage.setItem('apchem-final.state', JSON.stringify({ v: 1, seen: { 'u1a-01': { n: 1, ok: 1, last: 20000 } }, frqSeen: {}, topics: { '1.1': { a: 1, c: 1, recent: [1] } },
      history: [{ id: 'aold', kind: 'custom', title: 'Old test', at: 1700000000000, n: 1, c: 1, pct: 1 }], seq: 5, prefs: { classUnit: 3 } }))
  })
  await p.reload(); await ready(p)
  const st = await p.evaluate(() => { const s = App.S.state; return { a: !!s.adaptive && s.adaptive.v === 1 && Array.isArray(s.adaptive.miss), log: typeof s.frqLog === 'object', draft: typeof s.frqDraft === 'object', hist: s.history.length, seq: s.seq, pref: s.prefs.classUnit, seen: !!s.seen['u1a-01'] } })
  ok(st.a && st.log && st.draft && st.hist === 1 && st.seq === 5 && st.pref === 3 && st.seen, 'a save from before the tabs loads with its history, prefs and seen questions, plus empty adaptive and FRQ records')
  await open(p, 'history')
  ok((await p.locator('.list li').count()) >= 1, 'the old test still shows on the Progress page')
  await p.context().close()
})

await step('shared helpers: practice answers, FRQ work, renderers, reset', async () => {
  const p = await fresh({ tag: 'helpers' })
  await p.goto(URL + '#home'); await ready(p)
  const r1 = await p.evaluate(() => {
    const st = App.S.state, before = Object.keys(st.seen).length, it = Engine.pickOne(st, { topic: App.S.B.topics[0].id })
    const r = App.recordOne(it, Engine.keyPos(it), 12)
    return { ok: r && r.ok, seen: Object.keys(st.seen).length - before, hist: st.history.length }
  })
  ok(r1.ok && r1.seen === 1 && r1.hist === 0, 'App.recordOne counts a practice answer toward seen questions without adding a test to history')
  const fid = await p.evaluate(() => Object.keys(App.S.B.frq)[0])
  const w1 = await p.evaluate(async id => {
    const w = await App.frqWork.load(id)
    const label = App.S.B.frq[id].parts[0].label
    w.text[label] = 'Kc = [NO2]^2/[N2O4]'
    App.frqWork.save(id, 0)
    await new Promise(r => setTimeout(r, 400))
    return { stored: !!localStorage.getItem('apchem-final.frqw-' + id), draft: App.frqWork.hasDraft(id), sure: App.frqWork.sure(id), label }
  }, fid)
  ok(w1.stored && w1.draft && w1.sure, 'App.frqWork saves typed work to its own document and marks a draft')
  await p.reload(); await ready(p)
  const w2 = await p.evaluate(async a => { const w = await App.frqWork.load(a.id); return w.text[a.label] }, { id: fid, label: w1.label })
  ok(w2 === 'Kc = [NO2]^2/[N2O4]', 'the typed work comes back after a reload')
  const r2 = await p.evaluate(async id => {
    const f = App.S.B.frq[id], it = Engine.pickOne(App.S.state, {}), host = document.createElement('div')
    document.querySelector('main').appendChild(host) // checkboxes fire change events only when attached
    host.appendChild(App.render.question({ item: it, index: 0, answer: Engine.keyPos(it), reveal: true, showMeta: true }))
    host.appendChild(App.render.explain({ item: it, answer: Engine.keyPos(it) }))
    const rec = App.frqWork.rec(id)
    rec.setScore(null)
    host.appendChild(App.render.frqScore({ id, rec, onChange: () => {} }))
    host.appendChild(App.render.frq({ frq: f, text: rec.text(), num: rec.num(), onText: () => {}, onNum: () => {} }))
    const cbs = host.querySelectorAll('.frq-score input[type=checkbox]')
    const segOn = [...host.querySelectorAll('.frq-score .seg-b')].find(b => b.textContent === 'Score it'); segOn.click()
    cbs[0].click()
    const marks = rec.score()
    const res = App.recordFrq(id, marks)
    host.remove()
    return { q: !!host.querySelector('.choices'), ex: !!host.querySelector('.explain'), cbs: cbs.length, ta: host.querySelectorAll('textarea').length === f.parts.length,
      first: marks[f.parts[0].label][0] === true, log: (App.S.state.frqLog[id] || []).length, pts: res && res.entry && res.entry.pts, seen: !!App.S.state.frqSeen[id], num: App.render.numCheck({ value: 4.6, tol: 0.01 }, '4.60') }
  }, fid)
  ok(r2.q && r2.ex && r2.cbs > 0 && r2.ta, 'App.render draws a question, its explanation, a free-response question and a scoring card outside a test')
  ok(r2.first && r2.log === 1 && r2.pts > 0 && r2.seen && r2.num === 'ok', 'ticking a guideline point on an FRQ-tab record and App.recordFrq log the attempt (' + r2.pts + ' pts)')
  // The Progress page shows its Reset button once a test is finished; App.resetAll is the same action (it asks first).
  await p.evaluate(() => { App.resetAll() })
  await p.locator('.dlg').getByRole('button', { name: 'Reset', exact: true }).click()
  await p.waitForTimeout(400)
  const after = await p.evaluate(id => ({ doc: localStorage.getItem('apchem-final.frqw-' + id), draft: Object.keys(App.S.state.frqDraft).length, log: Object.keys(App.S.state.frqLog).length,
    ad: App.S.state.adaptive.n, seen: Object.keys(App.S.state.seen).length, work: App.frqWork.get(id) }), fid)
  ok(after.doc === null && after.draft === 0 && after.log === 0 && after.ad === 0 && after.seen === 0 && after.work === null, 'Reset progress also clears FRQ work, the FRQ attempt log and adaptive progress')
  await p.context().close()
})

await step('FRQ work in database mode', async () => {
  const p = await fresh({ tag: 'db' })
  await p.addInitScript(() => { // the same stand-in for the platform database as e2e3.mjs
    const docs = JSON.parse(sessionStorage.getItem('fakeDb') || '{}')
    const save = () => sessionStorage.setItem('fakeDb', JSON.stringify(docs))
    window.__dbWrites = 0
    const db = { collection: c => ({ doc: n => ({
      get: async () => { const k = c + '/' + n; return { exists: k in docs, data: () => (k in docs ? Object.freeze({ ...docs[k] }) : undefined), metadata: { fromCache: false } } },
      set: async v => { window.__dbWrites++; docs[c + '/' + n] = v; save() }, delete: async () => { window.__dbWrites++; delete docs[c + '/' + n]; save() } }) }) }
    window.claude = { use: name => new Promise(r => setTimeout(() => r(name === 'db' ? db : name === 'user' ? { id: async () => 'user-1', me: async () => ({}) } : null), 20)) }
  })
  await p.goto(URL + '#home'); await ready(p)
  const fid = await p.evaluate(() => Object.keys(App.S.B.frq)[1])
  const a = await p.evaluate(async id => {
    const w = await App.frqWork.load(id), label = App.S.B.frq[id].parts[0].label
    w.text[label] = 'q = mcΔT'; App.frqWork.save(id, 0)
    await new Promise(r => setTimeout(r, 500))
    return { mode: Store.mode(), sure: App.frqWork.sure(id), local: Object.keys(localStorage).filter(k => /frqw-/.test(k)).length, label }
  }, fid)
  ok(a.mode === 'db' && a.sure && a.local === 0, 'in database mode FRQ work is read for certain and saved to the database, not this browser')
  await p.reload(); await ready(p)
  const b = await p.evaluate(async x => (await App.frqWork.load(x.id)).text[x.label], { id: fid, label: a.label })
  ok(b === 'q = mcΔT', 'the FRQ work comes back from the database after a reload')
  await p.context().close()
})

// ---------- each tab's own checks ----------
for (const tab of ['adaptive', 'frq', 'guide', 'overview']) {
  let mod = null
  try { mod = await import('./tabs/' + tab + '.mjs') } catch (e) { ok(false, 'tests/browser/tabs/' + tab + '.mjs loads: ' + e.message); continue }
  await page.goto(URL + '#home'); await ready(page)
  await step(tab + ' tab', () => mod.run({ browser, page, URL, SHOTS, ok, step, errors, fresh }))
}

console.log(errors.length ? '\nERRORS:\n' + [...new Set(errors)].join('\n') : '\nno console or page errors')
console.log(fails ? fails + ' check(s) FAILED' : 'All tab checks passed.')
await browser.close()
process.exit(fails || errors.length ? 1 : 0)
