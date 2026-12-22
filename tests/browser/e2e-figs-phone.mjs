// Figures on a phone: draws every figure of every bank file (questions, answer choices, set stimuli, free-response questions and
// model answers, review notes, lessons, recall cards, quick lessons) at a 390 px viewport, in boxes as wide as the app's own cards,
// and measures what is really on the screen: the size of every piece of text (subscripts too), labels that run into each other,
// labels cut off or outside their figure, and particle labels that do not fit in their circle. Tables must fit without scrolling.
// The same on a 360 px phone. Then it checks redrawing when the phone is turned, wide screens, printing, memory, and a few real pages.
// Usage: E2E_URL=http://127.0.0.1:<port>/ node tests/browser/e2e-figs-phone.mjs [--list] (--list prints every problem, not the first 40)
//   E2E_FIG=<file> draws with another fig.js (to compare versions). ONLY=<text> checks only the figures whose name contains the text.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const URL_ = process.env.E2E_URL || 'http://127.0.0.1:8765/', BANK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../bank')
const MIN = 10, AIM = 11, LIST = process.argv.includes('--list'), ONLY = process.env.ONLY || ''

// Figures that cannot meet a rule, with the reason: { 'name of the figure': { at: screen width, rule: 'size' | 'overlap' | 'cut' | 'fit' | 'scroll', why: '…' } }.
// An entry that no longer applies fails the test, so this list can only name real exceptions. At 390 px there are none.
const WORDS = 'columns of whole words are wider than the card even at the smallest text; the table scrolls inside its card, nothing is lost'
const EXCEPTIONS = {
  'lessons/6.8 equation 1': { at: 360, rule: 'overlap', why: 'the label names every element on a step only about 60 px wide, so the curve passes through the end of each line; the words are in the alt text and the lesson' },
  'u3a set s1': { at: 360, rule: 'scroll', why: WORDS }, 'u4x set s1': { at: 360, rule: 'scroll', why: WORDS },
  'lessons/2.5 equation 3': { at: 360, rule: 'scroll', why: WORDS }, 'lessons/2.6 equation 3': { at: 360, rule: 'scroll', why: WORDS },
  'lessons/6.8 section 4': { at: 360, rule: 'scroll', why: WORDS }, 'lessons/8.11 equation 2': { at: 360, rule: 'scroll', why: WORDS },
}

// The width a figure gets at 390 px in each place of the app (the live pages at the end of this test check these numbers).
const WIDTH = { stimulus: 284, question: 320, choice: 218, frq: 316, model: 286, section: 354, example: 324, check: 324, equation: 286, recall: 316, recap: 294, note: 324, quick: 354, quickSetup: 354 }

/** Every figure of the bank as { name, place, spec, compact }. */
function collect() {
  const out = [], read = f => JSON.parse(fs.readFileSync(path.join(BANK, f), 'utf8'))
  const ls = d => fs.readdirSync(path.join(BANK, d)).filter(f => f.endsWith('.json')).map(f => path.join(d, f))
  for (const file of [...ls('.'), ...ls('lessons'), ...ls('recall'), ...ls('quick')]) {
    let data
    try { data = read(file) } catch (e) { if (file.startsWith('quick')) { console.log('note  ' + file + ' is being written, left out'); continue } throw e }
    let found = 0
    const add = (name, place, list, compact) => (list || []).forEach((spec, i) => { if (!spec) return; found++; out.push({ name: file.replace(/\.json$/, '') + ' ' + name + (list.length > 1 ? ' [' + (i + 1) + ']' : ''), place, spec, compact: !!compact }) })
    for (const k in data.sets || {}) add('set ' + k, 'stimulus', data.sets[k].figures)
    for (const q of data.questions || []) { add(q.id, 'question', q.figures); add(q.id + ' choice', 'choice', q.choiceFigures, true) }
    for (const f of data.frqs || []) { add(f.id, 'frq', f.figures); for (const p of f.parts) { add(f.id + ' part ' + p.label, 'frq', p.figures); add(f.id + ' part ' + p.label + ' model answer', 'model', p.modelFigures) } }
    if (data.kind === 'lesson') {
      (data.sections || []).forEach((s, i) => add('section ' + (i + 1), 'section', s.figures))
      ;(data.examples || []).forEach((s, i) => add('example ' + (i + 1), 'example', s.figures))
      ;(data.checks || []).forEach((s, i) => add('check ' + (i + 1), 'check', s.figures))
      ;(data.equations || []).forEach((s, i) => add('equation ' + (i + 1), 'equation', s.figures))
    }
    if (data.kind === 'recall') for (const c of data.cards || []) { add(c.id, 'recall', c.figures); add(c.id + ' answer', 'recall', c.answerFigures) }
    if (data.kind === 'quick') (data.parts || []).forEach((p, i) => {
      add('part ' + (i + 1) + ' picture', 'quick', p.look && p.look.figures)
      ;(p.steps || []).forEach((s, j) => add('part ' + (i + 1) + ' step ' + (j + 1), 'quick', s && s.figures))
      ;(p.setups || []).forEach((s, j) => add('part ' + (i + 1) + ' setup ' + (j + 1), 'quickSetup', s.figures))
    })
    // nothing may be missed silently: count the figure objects anywhere in the file
    let all = 0
    const walk = o => { if (!o || typeof o !== 'object') return; if (typeof o.type === 'string' && typeof o.alt === 'string') { all++; return } for (const k in o) walk(o[k]) }
    walk(data)
    if (all !== found) { // figures in a place this test does not know (review notes, for example)
      const known = new Set(out.map(x => x.spec)), more = (o, p) => { if (!o || typeof o !== 'object') return; if (typeof o.type === 'string' && typeof o.alt === 'string') { if (!known.has(o)) add(p, 'note', [o]); return } for (const k in o) more(o[k], p + '/' + k) }
      more(data, '')
    }
    if (found !== all) throw new Error(file + ': ' + all + ' figures in the file, ' + found + ' collected')
  }
  return out
}

/** Runs in the page: measures every figure in the holder boxes. Returns [{ i, type, w, min, minText, size, overlap, cut, fit, scroll }]. */
function measureAll(MIN) {
  const R = v => Math.round(v * 10) / 10
  const pieces = svg => { // one box per run of text on the screen: { t, id, size, x0, x1, y0, y1 }, tight around the letters
    const out = []
    svg.querySelectorAll('text').forEach((t, id) => {
      const m = t.getScreenCTM(), k = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c))
      const parts = t.children.length ? [...t.children] : [t]
      for (const p of parts) {
        const n = p.getNumberOfChars(); let s = p.textContent.replace(/\s+/g, ' '); s = s.slice(Math.max(0, s.length - n)) // a run's first space can be collapsed
        if (!s.trim() || !n) continue
        const fs = parseFloat(getComputedStyle(p).fontSize); let a = 0, b = Math.min(n, s.length) - 1
        while (/\s/.test(s[a])) a++
        while (/\s/.test(s[b])) b--
        const p0 = p.getStartPositionOfChar(a), p1 = p.getEndPositionOfChar(b), sign = s.trim(), desc = /^[−–-]+$/.test(sign) ? -0.22 : /^[+=→]+$/.test(sign) ? -0.05 : /[gjpqy,;()[\]]/.test(s) ? 0.2 : 0
        const asc = /^[−–-]+$/.test(sign) ? 0.42 : /[A-Z0-9bdfhklit()[\]⁺⁻°/%|]/.test(s) ? 0.72 : /^[−–\-+=→·⋯.,…]+$/.test(s.trim()) ? 0.5 : 0.54
        const xs = [], ys = []
        for (const [x, y] of [[p0.x, p0.y - asc * fs], [p1.x, p1.y - asc * fs], [p0.x, p0.y + desc * fs], [p1.x, p1.y + desc * fs]]) { xs.push(m.a * x + m.c * y + m.e); ys.push(m.b * x + m.d * y + m.f) }
        out.push({ t: s.trim(), id, el: t, size: fs * k, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) })
      }
    })
    return out
  }
  return [...document.querySelectorAll('.t-box')].map(box => {
    const fig = box.querySelector('figure'), svg = fig.querySelector('svg.fg'), r = { i: +box.dataset.i, w: R(box.getBoundingClientRect().width), min: 99, minText: '', size: [], overlap: [], cut: [], fit: [], scroll: [] }
    const note = (size, t) => { if (size < r.min) { r.min = size; r.minText = t } if (size < MIN - 0.05) r.size.push(t + ' ' + R(size) + ' px') }
    if (fig.classList.contains('fig-fallback')) { r.cut.push('could not be drawn'); return r }
    if (!fig.querySelector('caption') && !fig.getAttribute('aria-label')) r.cut.push('no accessible name')
    if (!svg) { // a table: text sizes, and nothing hidden behind a sideways scroll or running out of its cell
      const sc = fig.querySelector('.fig-scroll'), B = box.getBoundingClientRect()
      const walk = document.createTreeWalker(fig, NodeFilter.SHOW_TEXT)
      for (let n; (n = walk.nextNode());) if (n.textContent.trim() && !n.parentElement.closest('.sr-only')) {
        note(parseFloat(getComputedStyle(n.parentElement).fontSize), n.textContent.trim())
        const g = document.createRange(); g.selectNodeContents(n)
        const cell = (n.parentElement.closest('td,th,figcaption') || fig).getBoundingClientRect(), q = g.getBoundingClientRect()
        if (q.left < cell.left - 0.5 || q.right > cell.right + 0.5) r.cut.push('"' + n.textContent.trim() + '" runs out of its cell')
      }
      if (sc.scrollWidth > sc.clientWidth + 1) r.scroll.push('table is ' + sc.scrollWidth + ' px wide in ' + sc.clientWidth + ' px')
      if (fig.getBoundingClientRect().right > B.right + 1) r.cut.push('table wider than its card')
      return r
    }
    const S = svg.getBoundingClientRect(), B = box.getBoundingClientRect(), P = pieces(svg), T = 0.6
    if (S.right > B.right + 0.6 || S.left < B.left - 0.6) r.cut.push('figure wider than its card')
    for (const p of P) {
      note(p.size, p.t)
      if (p.x0 < S.left - T || p.x1 > S.right + T || p.y0 < S.top - T || p.y1 > S.bottom + T) r.cut.push('"' + p.el.textContent + '" outside the figure')
    }
    for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) {
      const p = P[a], q = P[b]
      if (p.t === q.t && Math.abs(p.x0 - q.x0) < 0.3 && Math.abs(p.y0 - q.y0) < 0.3) continue // the same atom drawn twice in one place looks like one
      if (p.id !== q.id && p.x0 < q.x1 - T && q.x0 < p.x1 - T && p.y0 < q.y1 - T && q.y0 < p.y1 - T) r.overlap.push('"' + p.el.textContent + '" and "' + q.el.textContent + '"')
    }
    // drawn shapes must stay inside the figure too (curves are clipped to the plot, so they are left out)
    svg.querySelectorAll('circle,rect,ellipse,path,line').forEach(e => {
      if (e.closest('defs,[clip-path]')) return
      const q = e.getBoundingClientRect()
      if (q.left < S.left - 1.5 || q.right > S.right + 1.5 || q.top < S.top - 1.5 || q.bottom > S.bottom + 1.5) r.cut.push(e.localName + '.' + e.getAttribute('class') + ' outside the figure')
    })
    // a label inside a particle fits in its circle (its color is only readable on the particle)
    const circles = [...svg.querySelectorAll('circle.fg-atom')].map(e => { const q = e.getBoundingClientRect(); return { e, x: q.left + q.width / 2, y: q.top + q.height / 2, r: q.width / 2 } })
    svg.querySelectorAll('text[class*="fg-on"]').forEach(t => {
      const c = t.previousElementSibling; if (!c || c.localName !== 'circle') return
      const q = c.getBoundingClientRect(), mine = P.filter(p => p.el === t), x0 = Math.min(...mine.map(p => p.x0)), x1 = Math.max(...mine.map(p => p.x1))
      const y0 = Math.min(...mine.map(p => p.y0)) + 1, y1 = Math.max(...mine.map(p => p.y1)) - 1
      const twin = circles.some(z => z.e !== c && t.compareDocumentPosition(z.e) & 4 && Math.hypot(z.x - q.left - q.width / 2, z.y - q.top - q.height / 2) < 0.3 && z.e.nextElementSibling && z.e.nextElementSibling.textContent === t.textContent)
      // only where the app places the particles: in a lattice the author does, and may put an electron cloud behind another on purpose (quick lesson 2.7), on every screen
      if (!twin && fig.classList.contains('fig-particles')) for (const z of circles) if (z.e !== c && t.compareDocumentPosition(z.e) & 4 && Math.hypot(Math.max(x0 + 0.5 - z.x, 0, z.x - x1 + 0.5), Math.max(y0 - z.y, 0, z.y - y1)) < z.r - 0.6) { r.fit.push('"' + t.textContent + '" is covered by another particle'); break }
      if (x0 < q.left - 0.3 || x1 > q.right + 0.3) r.fit.push('"' + t.textContent + '" ' + R(x1 - x0) + ' px in a ' + R(q.width) + ' px circle')
    })
    // a curve must not run through a label of the plot
    const lines = [...svg.querySelectorAll('path.fg-line')]
    if (lines.length) {
      const labels = P.filter(p => /fg-tp/.test(p.el.getAttribute('class')))
      for (const l of lines) {
        const L = l.getTotalLength(), m = l.getScreenCTM(), hit = new Set(), cp = l.closest('[clip-path]'), k = cp && cp.ownerSVGElement.querySelector('clipPath rect')
        const lo = k ? +k.getAttribute('y') : -1e9, hi = k ? lo + +k.getAttribute('height') : 1e9 // the part of a curve outside the plot is not drawn
        for (let d = 0; d <= L; d += 2) { const z = l.getPointAtLength(d), x = m.a * z.x + m.e, y = m.d * z.y + m.f; if (z.y < lo || z.y > hi) continue; for (const p of labels) if (x > p.x0 + 0.5 && x < p.x1 - 0.5 && y > p.y0 + 0.5 && y < p.y1 - 0.5) hit.add(p.el.textContent) }
        hit.forEach(t => r.overlap.push('"' + t + '" and a curve'))
      }
    }
    return r
  })
}

let fails = 0
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok    ' : 'FAIL  ') + m) }
const t0 = Date.now(), secs = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s'
const figs = collect().filter(f => !ONLY || f.name.includes(ONLY))
const browser = await chromium.launch({ args: ['--js-flags=--expose-gc'] })
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>figures</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&display=swap"><link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="learn.css">
<script src="rich.js"></script><script src="fig.js"></script></head><body><main id="m" style="padding:0 18px"></main></body></html>`
async function open(width, height = 844) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 }), page = await ctx.newPage()
  page.on('pageerror', e => { fails++; console.log('FAIL  page error: ' + e.message) })
  await page.route('**/figs-phone-test.html', r => r.fulfill({ contentType: 'text/html', body: PAGE }))
  if (process.env.E2E_FIG) await page.route('**/fig.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(process.env.E2E_FIG, 'utf8') }))
  await page.goto(URL_ + 'figs-phone-test.html')
  await page.evaluate(() => Promise.all([400, 600].map(w => document.fonts.load(w + ' 12px "IBM Plex Sans"', 'aΔλ→′≡').catch(() => 0))))
  return page
}
const frames = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))))
/** Draws figures into boxes of their real widths. */
const draw = (page, list) => page.evaluate(list => {
  const m = document.getElementById('m'); m.textContent = ''
  for (const f of list) {
    const b = document.createElement('div'); b.className = 't-box'; b.dataset.i = f.i; b.style.cssText = 'margin:0 0 12px;width:' + f.w + 'px'
    b.appendChild(f.compact ? Fig.render(f.spec, { compact: true }) : Fig.renderAll([f.spec])); m.appendChild(b)
  }
}, list)

// ---- every figure at 390 px ----
async function check(width, places, label) {
  const page = await open(width), res = []
  for (let k = 0; k < figs.length; k += 240) {
    await draw(page, figs.slice(k, k + 240).map((f, j) => ({ i: k + j, w: places[f.place], spec: f.spec, compact: f.compact })))
    await frames(page)
    res.push(...await page.evaluate(measureAll, MIN))
  }
  await page.context().close()
  const used = new Set(), RULES = { size: 'text under ' + MIN + ' px', overlap: 'labels run into each other', cut: 'cut off or outside the figure', fit: 'label does not fit in its particle', scroll: 'table must be scrolled sideways' }
  let small = null, under = 0; const problems = [], byType = {}
  for (const r of res) {
    const f = figs[r.i], T = byType[f.spec.type] = byType[f.spec.type] || { n: 0, min: 99, bad: 0 }
    T.n++; if (r.min < T.min) T.min = r.min
    if (!small || r.min < small.min) small = { min: r.min, name: f.name, t: r.minText }
    if (r.min < AIM) under++
    let bad = false
    for (const k in RULES) if (r[k].length) {
      const x = EXCEPTIONS[f.name]
      if (x && x.at === width && x.rule === k) { used.add(f.name); continue }
      bad = true; problems.push({ k, m: f.name + ' (' + f.spec.type + ', ' + f.place + ', ' + r.w + ' px): ' + RULES[k] + ': ' + [...new Set(r[k])].slice(0, 3).join('; ') + (r[k].length > 3 ? ' …' : '') })
    }
    if (bad) T.bad++
  }
  for (const k in RULES) { const n = problems.filter(p => p.k === k).length; ok(!n, label + ': no figure with ' + RULES[k] + (n ? ' (' + n + ' figures)' : '')) }
  problems.slice(0, LIST ? 1e9 : 40).forEach(p => console.log('      ' + p.m))
  if (!LIST && problems.length > 40) console.log('      … and ' + (problems.length - 40) + ' more (--list shows all)')
  console.log('      ' + label + ': ' + res.length + ' figures checked, smallest text ' + small.min.toFixed(1) + ' px ("' + small.t + '" in ' + small.name + '), ' + under + ' figures with some text under ' + AIM + ' px, ' + secs())
  console.log('      ' + Object.keys(byType).sort().map(t => t + ' ' + byType[t].n + ' (min ' + byType[t].min.toFixed(1) + (byType[t].bad ? ', ' + byType[t].bad + ' bad' : '') + ')').join(', '))
  for (const n in EXCEPTIONS) if (EXCEPTIONS[n].at === width && !ONLY) ok(used.has(n), 'listed exception, ' + label + ', ' + n + ': ' + RULES[EXCEPTIONS[n].rule] + ' (' + EXCEPTIONS[n].why + ')')
}
await check(390, WIDTH, '390 px')
if (process.env.E2E_FIG || ONLY) { // comparing versions or looking at single figures: the rest is about this version of the whole app
  await browser.close(); console.log(fails + ' check(s) failed, ' + secs()); process.exit(fails ? 1 : 0)
}
// ---- a smaller phone: the same rules, every card narrower by the difference ----
await check(360, Object.fromEntries(Object.entries(WIDTH).map(([k, v]) => [k, v - 30])), '360 px')

// ---- turning the phone, wide screens ----
// a sample: the first figures of every type and the ones with the most text
const sample = []
for (const t of new Set(figs.map(f => f.spec.type))) { const L = figs.filter(f => f.spec.type === t); sample.push(...L.slice(0, 5), ...L.slice(5).sort((a, b) => JSON.stringify(b.spec).length - JSON.stringify(a.spec).length).slice(0, 5)) }
const boxes = w => sample.map((f, i) => ({ i, w: w || WIDTH[f.place], spec: f.spec, compact: f.compact }))
/** The markup of every figure on the page; clip ids count up, and an emptied style attribute means nothing, so both are left out. */
const markup = page => page.evaluate(() => [...document.querySelectorAll('#m figure')].map(f => f.outerHTML.replace(/\bfgc\d+|^(<figure[^>]*) style=""/g, '$1')))
/** The same drawing: equal but for numbers up to 0.25 px apart (text measured before or after a font part arrived can differ by a rounding step). */
const NUM = /-?\d+(?:\.\d+)?/g, same = (x, y) => { if (x === y) return true; const p = x.match(NUM) || [], q = y.match(NUM) || []; return x.replace(NUM, '#') === y.replace(NUM, '#') && p.every((v, i) => Math.abs(v - q[i]) <= 0.25) }
const differ = (a, b) => a.length !== b.length ? 'count ' + a.length + ' / ' + b.length : a.map((x, i) => same(x, b[i]) ? '' : sample[i].name).filter(Boolean).join(', ')
if (!same('<g x="1.2" y="-3">', '<g x="1.3" y="-3">') || same('<g x="1.2">', '<g x="2.2">') || same('<g x="1">', '<g y="1">')) { fails++; console.log('FAIL  the comparison of drawings itself is wrong') }
{
  const phone = await open(390), wide = await open(1000)
  await draw(phone, boxes()); await frames(phone); const asPhone = await markup(phone)
  await draw(wide, boxes()); await frames(wide); const asWide = await markup(wide)
  ok(!asWide.some(h => /fig-gauge|fg-lead|fig-tight/.test(h)), 'a wide screen gets the wide drawings, with nothing of the phone layout')
  ok(asPhone.filter((h, i) => h !== asWide[i]).length === asPhone.length, 'a phone gets its own drawing of every figure (' + sample.length + ' sampled)')
  for (const [w, want, what] of [[1000, asWide, 'turned to a wide screen, every figure is the wide drawing'], [390, asPhone, 'and turned back, the phone drawing'], [481, asWide, '481 px is wide'], [480, asPhone, '480 px is narrow']]) {
    await phone.setViewportSize({ width: w, height: 844 }); await frames(phone)
    const d = differ(await markup(phone), want); ok(!d, what + (d ? ': not the same: ' + d : ''))
  }
  await wide.setViewportSize({ width: 390, height: 844 }); await frames(wide)
  { const d = differ(await markup(wide), asPhone); ok(!d, 'a page opened wide and then made narrow gets the phone drawings' + (d ? ': not the same: ' + d : '')) }
  await wide.context().close()

  // a figure in a closed fold-out or a hidden block is fitted when it is opened, and again when its card changes
  await phone.evaluate(spec => {
    const m = document.getElementById('m'); m.innerHTML = '<details><summary>x</summary><div style="width:301px"></div></details><div hidden style="width:233px"></div>'
    m.querySelectorAll('div').forEach(d => d.appendChild(Fig.render(spec)))
  }, sample.find(f => f.spec.type === 'xy').spec)
  await frames(phone)
  await phone.evaluate(() => { document.querySelector('details').open = true; document.querySelector('[hidden]').hidden = false }); await frames(phone)
  const widths = () => phone.evaluate(() => [...document.querySelectorAll('#m svg.fg')].map(s => Math.round(s.getBoundingClientRect().width)).join(' '))
  { const w = await widths(); ok(w === '301 233', 'hidden figures are fitted when they are shown (' + w + ')') }
  await phone.evaluate(() => { document.querySelector('details div').style.width = '260px' }); await frames(phone)
  { const w = await widths(); ok(w === '260 233', 'and again when their card changes (' + w + ')') }

  // memory: figures taken off the page are let go, on the phone and after turning it. The browser frees some of them only at a later
  // collection, so figures are drawn and removed again until every figure of the first round is gone; a leak would keep them for good.
  for (const turn of [false, true]) {
    let first = 1, left = 0, rounds = 0
    await phone.evaluate(() => { window.refs = [] })
    while (first && rounds < 15) {
      await draw(phone, boxes()); await frames(phone); rounds++
      await phone.evaluate(() => { refs.push([...document.querySelectorAll('#m figure')].map(f => new WeakRef(f))) })
      if (turn) { await phone.setViewportSize({ width: 1000, height: 844 }); await frames(phone); await phone.setViewportSize({ width: 390, height: 844 }); await frames(phone) }
      await phone.evaluate(() => { document.getElementById('m').textContent = '' }); await frames(phone)
      ;[first, left] = await phone.evaluate(async () => { for (let i = 0; i < 3; i++) { gc(); await new Promise(r => setTimeout(r, 20)) } const n = refs.map(L => L.filter(r => r.deref()).length); return [n[0], n.reduce((a, b) => a + b)] })
    }
    ok(!first, 'figures taken off the page are not kept in memory' + (turn ? ', also after turning the phone' : '') + ' (' + first + ' of the first ' + sample.length + ' left after ' + rounds + ' round(s), ' + left + ' in all)')
  }

  // printing from a phone: whichever drawing the print layout gets, every rule but the text width of a card still holds
  await draw(phone, boxes()); await frames(phone)
  await phone.emulateMedia({ media: 'print' }); await frames(phone)
  const print = (await phone.evaluate(measureAll, MIN)).filter(r => r.size.length || r.cut.length || r.overlap.length)
  ok(!print.length, 'the print styles keep the figures whole and readable' + (print.length ? ': ' + print.map(r => sample[r.i].name).join(', ') : ''))
  await phone.emulateMedia({ media: null })
  const pdf = await phone.pdf({ format: 'Letter' }); await frames(phone)
  { const d = differ(await markup(phone), asPhone); ok(pdf.length > 20000 && !d, 'after printing, the page shows the phone drawings again' + (d ? ': ' + d : '')) }
  await phone.context().close()
}

// ---- real pages of the app at 390 px: the cards are as wide as WIDTH says, and every figure is drawn for its card ----
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage()
  page.on('pageerror', e => { fails++; console.log('FAIL  page error: ' + e.message) })
  await page.goto(URL_); await page.waitForFunction(() => window.App && App.S && App.S.ready, null, { timeout: 15000 })
  const go = async (hash, sel) => { await page.evaluate(h => { location.hash = h }, hash); await page.waitForSelector(sel, { timeout: 8000 }) }
  const ask = async id => { await page.evaluate(id => App.start({ kind: 'custom', title: 'figures', ids: [id], mode: 'study', timed: false }), id); await page.getByRole('button', { name: 'Begin', exact: true }).click(); await page.waitForSelector('.choice') }
  const PAGES = [
    ['a quick lesson', () => go('learn-3.4', '.ln-qk-look figure'), { quick: '.ln-qk-look, .ln-qk-steps' }],
    ['a full lesson', () => go('learn-3.4-full', '.ln-eqwhy figure'), { section: '.ln-part > .figs', equation: '.ln-eqwhy' }],
    ['a free-response question', () => go('frq-u5-frq3', '.frq-body figure'), { frq: '.q > .figs' }],
    ['its model answers', async () => { await page.getByRole('button', { name: /Show scoring guide/ }).click(); await page.waitForSelector('.stack .disclose-body figure') }, { model: '.stack .disclose-body' }],
    ['a question with a stimulus', () => ask('u3a-06'), { stimulus: '.stim' }],
    ['a question with pictures as choices', async () => { await page.goto(URL_ + '?2'); await page.waitForFunction(() => window.App && App.S && App.S.ready); await ask('u1b-09') }, { choice: '.choice' }],
    ['a recap with every "Why it works" open', async () => { await go('recap-6.4', '.rv-recap-body'); await page.getByRole('button', { name: /Show every/ }).click(); await page.waitForSelector('.rv-why figure') }, { recap: '.rv-why' }],
    ['a review item with a wide table', async () => { // the item with the most columns in topic 3.2, put first in the session
      await go('review-go-3.2', '.rv-card')
      await page.evaluate(async () => {
        const cols = i => Math.max(0, ...((i.data || {}).figures || []).map(f => f.type === 'table' ? f.headers.length : 0))
        await App.Recall.loadTopic('3.2'); const s = App.Recall._state().session, best = App.Recall.itemsOf('3.2').sort((a, b) => cols(b) - cols(a))[0]
        s.items = [best.id].concat(s.items); s.pos = 0; s.cur = null; location.hash = 'review'
      })
      await page.waitForSelector('.rv-main'); await go('review-go-3.2', '.rv-card .fig-table')
    }, { recall: '.rv-prompt' }],
  ]
  for (const [what, visit, places] of PAGES) {
    try {
      await visit(); await page.waitForTimeout(250)
      const seen = await page.evaluate(places => {
        const L = [...document.querySelectorAll('figure.fig')].filter(f => f.getClientRects().length && f.querySelector('.fig-gauge')), at = {}
        for (const k in places) at[k] = [...new Set(L.filter(f => f.closest(places[k])).map(f => f.querySelector('.fig-gauge').getBoundingClientRect().width))]
        const small = L.filter(f => [...f.querySelectorAll('svg.fg text, svg.fg tspan')].some(t => { const m = t.getScreenCTM ? t.getScreenCTM() : 0; return t.textContent.trim() && parseFloat(getComputedStyle(t).fontSize) * (m ? Math.hypot(m.a, m.b) : 1) < 9.95 })).length
        return { n: L.length, at, small, wrong: L.filter(f => { const s = f.querySelector('svg.fg'), w = f.querySelector('.fig-gauge').getBoundingClientRect().width; return s && s.getBoundingClientRect().width > w + 0.6 }).length, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }
      }, places)
      const off = Object.keys(places).filter(k => !seen.at[k].length || seen.at[k].some(w => Math.abs(w - WIDTH[k]) > 1.5)).map(k => k + ' ' + seen.at[k].join('/') + ' px, expected ' + WIDTH[k])
      ok(!off.length && !seen.small && !seen.wrong && seen.over <= 0, what + ': ' + seen.n + ' figures, ' + Object.keys(places).map(k => k + ' ' + seen.at[k].join('/') + ' px').join(', ') + (off.length ? '; not as expected: ' + off.join(', ') : '') + (seen.small ? '; ' + seen.small + ' with small text' : '') + (seen.wrong ? '; ' + seen.wrong + ' too wide' : '') + (seen.over > 0 ? '; the page scrolls sideways' : ''))
    } catch (e) { ok(false, what + ': ' + String(e.message).split('\n')[0]) }
  }
  await ctx.close()
}

await browser.close()
console.log(fails ? fails + ' check(s) failed, ' + secs() : 'All checks passed, ' + figs.length + ' figures, ' + secs())
process.exit(fails ? 1 : 0)
