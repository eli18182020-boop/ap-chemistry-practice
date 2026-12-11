// Browser checks for dialogs: the reference panel (periodic table, equations and constants) must fit the screen and scroll inside itself,
// both from the Study guide's "Equation sheet" button and from the Reference button in the exam bar; a short confirm dialog stays centered
// at its natural height. (Before the fix in styles.css the side panel grew to its content height, about 1800px, and could not be scrolled.)
// Usage: serve site/ (node tests/browser/serve.mjs site <port>), then E2E_URL=http://127.0.0.1:<port>/ node tests/browser/e2e-dialogs.mjs
// (or pass the URL as the first argument).
import { createRequire } from 'module'
const { chromium } = createRequire(import.meta.url)('playwright')
const URL = process.env.E2E_URL || process.argv[2] || 'http://127.0.0.1:8765/', SHOTS = (process.env.SHOTS || (process.env.TMPDIR || '/tmp') + '/apchem-shots') + '/'
await import('node:fs').then(fs => fs.mkdirSync(SHOTS, { recursive: true }))
const errors = []
let fails = 0
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL  ' + m) } else console.log('ok    ' + m) }
const browser = await chromium.launch()
function watch(p, tag) {
  p.on('console', m => { if (m.type() === 'error') errors.push(tag + ' console: ' + m.text()) })
  p.on('pageerror', e => errors.push(tag + ' pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')))
}
/** A new page in its own context (empty storage). opts: { width, height, tag } */
async function fresh(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.width || 1280, height: opts.height || 800 }, deviceScaleFactor: 1 })
  const p = await ctx.newPage()
  watch(p, opts.tag || 'page')
  return p
}
let cur = null // the page a failing step screenshots
const step = async (label, fn) => { try { await fn() } catch (e) { fails++; console.log('FAIL  ' + label + ': ' + String(e.message).split('\n')[0]); if (cur) await cur.screenshot({ path: SHOTS + 'fail-dialogs-' + label.replace(/\W+/g, '-') + '.png' }).catch(() => {}) } }
const ready = p => p.waitForFunction(() => window.App && App.S && App.S.ready, null, { timeout: 15000 })

const SIZES = [[1280, 800], [390, 760], [740, 360]]
const EQ = 'Equations and constants', PT = 'Periodic table'

/** Geometry of the open dialog. "Visible" means the element's box lies inside the scroll box of .dlg-body. */
const measure = p => p.evaluate(() => {
  const d = document.querySelector('.dlg')
  if (!d) return null
  const head = d.querySelector('.dlg-head'), body = d.querySelector('.dlg-body'), foot = d.querySelector('.dlg-foot'), close = head.querySelector('button')
  const R = e => { const r = e.getBoundingClientRect(); return { t: Math.round(r.top * 10) / 10, b: Math.round(r.bottom * 10) / 10, l: Math.round(r.left * 10) / 10, r: Math.round(r.right * 10) / 10 } }
  const br = body.getBoundingClientRect(), top = br.top + body.clientTop, bottom = top + body.clientHeight
  const shown = e => { if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= top - 0.5 && r.bottom <= bottom + 0.5 }
  const rows = body.querySelectorAll('.ref-table tr'), wrap = body.firstElementChild, note = wrap && wrap.lastElementChild
  const cr = close.getBoundingClientRect(), hit = document.elementFromPoint(cr.left + cr.width / 2, cr.top + cr.height / 2)
  const tab = [...d.querySelectorAll('[role="tab"]')].find(t => t.getAttribute('aria-selected') === 'true')
  return { vw: innerWidth, vh: innerHeight, dlg: R(d), head: R(head), body: R(body), sh: body.scrollHeight, ch: body.clientHeight, st: Math.round(body.scrollTop), max: body.scrollHeight - body.clientHeight,
    lastRow: shown(rows[rows.length - 1]), note: !!note && note.classList.contains('fine') && shown(note), closeOnTop: close.contains(hit),
    page: Math.round(document.scrollingElement.scrollTop), tab: tab ? tab.textContent : null, focusIn: d.contains(document.activeElement),
    natural: head.offsetHeight + body.scrollHeight + (foot ? foot.offsetHeight : 0) + (d.offsetHeight - d.clientHeight), height: d.offsetHeight, n: document.querySelectorAll('.dlg').length }
})
/** Waits until neither the dialog body nor the page is still scrolling. */
const settle = p => p.evaluate(() => new Promise(res => {
  let last = null, same = 0, n = 0
  ;(function f() { const b = document.querySelector('.dlg-body'), v = (b ? b.scrollTop : 0) + '|' + document.scrollingElement.scrollTop; same = v === last ? same + 1 : 0; last = v; if (same >= 8 || n++ > 240) res(); else requestAnimationFrame(f) })()
}))
const scrollBody = (p, to) => p.evaluate(t => { const b = document.querySelector('.dlg-body'); b.scrollTop = t === 'end' ? b.scrollHeight : t }, to).then(() => settle(p))
/** Scrolls the page behind the dialog to the middle; returns the position. */
const pageToMiddle = p => p.evaluate(() => { const s = document.scrollingElement; s.scrollTop = Math.floor((s.scrollHeight - innerHeight) / 2); return Math.round(s.scrollTop) })
const insideViewport = m => m.dlg.t >= 0 && m.dlg.b <= m.vh + 1 && m.dlg.l >= -0.5 && m.dlg.r <= m.vw + 1
const atBottom = m => m.st >= m.max - 1 && m.lastRow && m.note

function opener(p, where) {
  return where === 'guide' ? p.getByRole('button', { name: 'Equation sheet', exact: true }) : p.locator('.exam-tools .btn[title="Periodic table and equations"]')
}
async function openPanel(p, where) {
  const b = opener(p, where)
  await b.evaluate(e => e.setAttribute('data-e2e-opener', ''))
  await b.click()
  await p.waitForSelector('.dlg .ref-pane')
  await settle(p)
}
const closedAndBack = p => p.evaluate(() => ({ n: document.querySelectorAll('.dlg').length, back: !!document.activeElement && document.activeElement.hasAttribute('data-e2e-opener') }))

async function checkReference(p, label, where) {
  await openPanel(p, where)
  let m = await measure(p)
  ok(insideViewport(m), label + ': the panel fits the screen ' + JSON.stringify(m.dlg) + ' in ' + m.vw + '×' + m.vh)
  if (where === 'guide') ok(m.tab === EQ && m.focusIn, label + ': “Equation sheet” opens on the equations tab, focus inside the panel')
  else {
    ok(m.tab === PT && m.focusIn, label + ': the exam Reference opens on the periodic table, focus inside the panel')
    await p.getByRole('tab', { name: EQ }).click(); await settle(p)
  }
  if (await p.evaluate(() => document.scrollingElement.scrollHeight - innerHeight) < 400) // a short question: give the page behind room to scroll
    await p.evaluate(() => { const s = document.createElement('div'); s.style.height = '1200px'; document.querySelector('main').appendChild(s) })
  const mid = await pageToMiddle(p)
  m = await measure(p)
  const head0 = m.head
  ok(m.sh > m.ch, label + ': the equation sheet is taller than its box, so the box scrolls (' + m.sh + ' > ' + m.ch + ')')

  await scrollBody(p, 'end')
  m = await measure(p)
  ok(atBottom(m), label + ': scrolled to the end (' + m.st + ' of ' + m.max + '), the last table row and the closing note are in view')
  ok(m.head.t === head0.t && m.head.t >= 0 && m.closeOnTop, label + ': the header and its Close button stay in view while scrolled (top ' + m.head.t + ')')

  // mouse wheel over the panel, then past both ends: the page behind must not move
  await scrollBody(p, 0)
  const cx = (m.body.l + m.body.r) / 2, cy = (m.body.t + m.body.b) / 2, turns = Math.ceil(m.max / 300) + 5
  await p.mouse.move(cx, cy)
  for (let i = 0; i < turns; i++) { await p.mouse.wheel(0, 300); await p.waitForTimeout(16) }
  await p.waitForTimeout(150); await settle(p)
  m = await measure(p)
  ok(atBottom(m), label + ': the mouse wheel scrolls the panel to the end (' + m.st + ' of ' + m.max + ')')
  ok(m.page === mid, label + ': the page behind does not scroll when the wheel goes past the end (' + mid + ' → ' + m.page + ')')
  for (let i = 0; i < turns; i++) { await p.mouse.wheel(0, -300); await p.waitForTimeout(16) }
  await p.waitForTimeout(150); await settle(p)
  m = await measure(p)
  ok(m.st === 0 && m.page === mid, label + ': wheel back past the top: panel at 0, page behind still at ' + m.page)

  // keyboard, with focus on the equations tab inside the panel
  await p.getByRole('tab', { name: EQ }).focus()
  await p.keyboard.press('End'); await p.waitForTimeout(100); await settle(p)
  m = await measure(p)
  ok(atBottom(m) && m.page === mid, label + ': End scrolls the panel to the end (' + m.st + ' of ' + m.max + ')')
  await p.keyboard.press('Home'); await p.waitForTimeout(100); await settle(p)
  let presses = 0
  for (; presses < 40; presses++) { m = await measure(p); if (m.st >= m.max - 1) break; await p.keyboard.press('PageDown'); await p.waitForTimeout(30); await settle(p) }
  m = await measure(p)
  ok(atBottom(m) && m.page === mid, label + ': Home, then PageDown ×' + presses + ' reaches the end and the page behind stays put')

  // switch tabs back and forth: the sheet still scrolls each time
  for (let i = 1; i <= 2; i++) {
    await p.getByRole('tab', { name: PT }).click(); await settle(p)
    await p.getByRole('tab', { name: EQ }).click(); await settle(p)
    await scrollBody(p, 'end')
    const a = await measure(p)
    await p.mouse.move(cx, cy); await p.mouse.wheel(0, -200); await p.waitForTimeout(150); await settle(p)
    const b = await measure(p)
    ok(insideViewport(a) && atBottom(a) && b.st < a.st, label + ': after switching tabs (' + i + ') the sheet still scrolls to the end and back')
  }

  // close with Escape, then with the backdrop (or the Close button when the panel covers the whole width)
  await p.keyboard.press('Escape'); await p.waitForTimeout(80)
  let c = await closedAndBack(p)
  ok(c.n === 0 && c.back, label + ': Escape closes the panel and focus returns to the button that opened it')
  await openPanel(p, where)
  m = await measure(p)
  if (m.dlg.l > 24) { await p.mouse.click(m.dlg.l / 2, m.vh / 2); await p.waitForTimeout(80); c = await closedAndBack(p); ok(c.n === 0 && c.back, label + ': a click on the backdrop closes it and focus returns') }
  else { await p.locator('.dlg-head button').click(); await p.waitForTimeout(80); c = await closedAndBack(p); ok(c.n === 0 && c.back, label + ': the panel covers the width (no backdrop to click); Close closes it and focus returns') }
  await p.evaluate(() => document.querySelectorAll('[data-e2e-opener]').forEach(e => e.removeAttribute('data-e2e-opener')))
}

for (const [w, h] of SIZES) {
  await step(w + 'x' + h + ' study guide equation sheet', async () => {
    const p = cur = await fresh({ width: w, height: h, tag: 'guide-' + w })
    await p.goto(URL + '#guide'); await ready(p); await p.waitForSelector('.gd-tools')
    await checkReference(p, w + '×' + h + ' Study guide', 'guide')
    await p.context().close()
  })

  await step(w + 'x' + h + ' exam reference', async () => {
    const p = cur = await fresh({ width: w, height: h, tag: 'exam-' + w })
    await p.goto(URL + '#home'); await ready(p); await p.waitForSelector('.preset')
    await p.getByRole('radio', { name: /exam/i }).click()
    await p.locator('.preset', { hasText: /Quick check/ }).getByRole('button', { name: 'Start' }).click()
    await p.getByRole('button', { name: 'Begin', exact: true }).click()
    await p.waitForSelector('.choice')
    await checkReference(p, w + '×' + h + ' exam bar', 'exam')
    await p.context().close()
  })

  await step(w + 'x' + h + ' confirm dialog', async () => {
    const p = cur = await fresh({ width: w, height: h, tag: 'confirm-' + w })
    await p.goto(URL + '#guide'); await ready(p)
    await pageToMiddle(p)
    await p.evaluate(() => { window.__answer = 'pending'; UI.confirm('Discard this test?', 'Your answers will be deleted.', 'Discard', false).then(v => { window.__answer = v }) })
    await p.waitForSelector('.dlg .dlg-foot'); await settle(p)
    const m = await measure(p)
    const dx = (m.dlg.l + m.dlg.r) / 2 - m.vw / 2, dy = (m.dlg.t + m.dlg.b) / 2 - m.vh / 2
    ok(Math.abs(dx) <= 1 && Math.abs(dy) <= 1, w + '×' + h + ' confirm: centered on the screen (off by ' + dx.toFixed(1) + ', ' + dy.toFixed(1) + ')')
    ok(Math.abs(m.height - m.natural) <= 1 && m.sh <= m.ch && m.height < m.vh / 2 + 40, w + '×' + h + ' confirm: at its natural height (' + m.height + 'px, content ' + m.natural + 'px), nothing to scroll')
    const focus = await p.evaluate(() => document.activeElement && document.activeElement.textContent.trim())
    ok(focus === 'Discard', w + '×' + h + ' confirm: focus starts on the confirming button')
    await p.keyboard.press('Escape'); await p.waitForTimeout(80)
    ok(await p.evaluate(() => window.__answer === false && !document.querySelector('.dlg')), w + '×' + h + ' confirm: Escape closes it and answers no')
    await p.context().close()
  })
}

console.log(errors.length ? '\nERRORS:\n' + [...new Set(errors)].join('\n') : '\nno console or page errors')
console.log(fails ? fails + ' check(s) FAILED' : 'All dialog checks passed.')
await browser.close()
process.exit(fails || errors.length ? 1 : 0)
