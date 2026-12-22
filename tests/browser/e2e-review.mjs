// Browser checks for the Daily review (site/recall.js: #review, #review-go, #review-<topic>, #recap-<topic>).
// Usage: serve site/ (node tests/browser/serve.mjs site <port>), then E2E_URL=http://127.0.0.1:<port>/ node tests/browser/e2e-review.mjs
// The checks never depend on how many lessons or recall cards are written: two complete fixture lessons (learn-fixture.mjs) and two
// fixture recall cards are served through routes for topics 3.4 and 3.5, next to whatever the real files hold.
import { createRequire } from 'module'
import { install } from './learn-fixture.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const URL = process.env.E2E_URL || process.argv[2] || 'http://127.0.0.1:8765/', SHOTS = (process.env.SHOTS || (process.env.TMPDIR || '/tmp') + '/apchem-shots') + '/'
await import('node:fs').then(fs => fs.mkdirSync(SHOTS, { recursive: true }))
const F1 = '3.4', F2 = '3.5'
const CARDS = [
  { id: 'r3.4-901', topic: F1, type: 'why', q: '<p>Fixture card: why does a gas push on its container?</p>', a: '<p>Particles collide with the walls; each collision pushes.</p>', points: ['particles hit the walls', 'force per area is pressure'] },
  { id: 'r3.4-902', topic: F1, type: 'connect', q: '<p>Fixture card: how does kinetic theory explain the gas law?</p>', a: '<p>Faster particles hit harder and more often.</p>', points: ['speed rises with T', 'more collisions'], links: [F2] }
]
const errors = []
let fails = 0
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL  ' + m) } else console.log('ok    ' + m) }
const browser = await chromium.launch()
function watch (p, tag) {
  p.on('console', m => { if (m.type() === 'error') errors.push(tag + ' console: ' + m.text()) })
  p.on('pageerror', e => errors.push(tag + ' pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')))
}
/** A new page in its own context (empty storage unless storageState is given), with the fixtures installed. */
async function fresh (opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.width || 1280, height: opts.height || 900 }, colorScheme: opts.dark ? 'dark' : 'light', storageState: opts.storageState })
  await install(ctx, { fixtures: [F1, F2] })
  await ctx.route(/\/data\/recall\.json(\?.*)?$/, async route => {
    let idx = { units: [], topics: {} }
    try { const r = await route.fetch(); if (r.ok()) idx = await r.json() } catch (e) {}
    idx.units = (idx.units || []).filter(u => (u.unit || u) !== 3).concat([3]); idx.topics = Object.assign({}, idx.topics, { [F1]: CARDS.length })
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(idx) })
  })
  await ctx.route(/\/data\/recall-u3\.json(\?.*)?$/, async route => {
    let cards = []
    try { const r = await route.fetch(); if (r.ok()) { const f = await r.json(); cards = Array.isArray(f) ? f : f.cards || [] } } catch (e) {}
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ kind: 'recall', unit: 3, cards: cards.filter(c => c.topic !== F1).concat(CARDS) }) })
  })
  const p = await ctx.newPage()
  watch(p, opts.tag || 'page')
  return p
}
/** Answers the item on screen with the keyboard: choose and check an auto-graded one, else reveal everything and grade Good. */
async function answerByKeys (p) {
  const before = await p.evaluate(() => App.Recall._state().session.pos + '/' + App.Recall._state().session.items.length)
  const kind = /rv-k-(\w+)/.exec(await p.locator('.rv-card').getAttribute('class'))[1]
  const blur = () => p.evaluate(() => document.activeElement && document.activeElement.blur())
  if (kind === 'check' || kind === 'question') {
    await p.keyboard.press('1'); await blur(); await p.keyboard.press('Enter'); await p.waitForSelector('#rv-fb-h'); await blur(); await p.keyboard.press('Enter')
  } else {
    for (let r = 0; r < 14 && await p.locator('.rv-reveal').count(); r++) { await blur(); await p.keyboard.press('Space'); await p.waitForTimeout(20) }
    await blur(); await p.keyboard.press('3')
  }
  await p.waitForFunction(b => { const R = App.Recall._state(); return !R.session || (R.session.pos + '/' + R.session.items.length) !== b || document.querySelector('.rv-end') }, before)
}
const page = await fresh({ tag: 'desktop' })
const step = async (label, fn) => { try { await fn() } catch (e) { fails++; console.log('FAIL  ' + label + ': ' + String(e.message).split('\n')[0]); await page.screenshot({ path: SHOTS + 'fail-review-' + label.replace(/\W+/g, '-') + '.png' }).catch(() => {}) } }
const ready = p => p.waitForFunction(() => window.App && App.S && App.S.ready, null, { timeout: 15000 })
async function open (p, hash) { await p.evaluate(h => { location.hash = h }, hash); await p.waitForTimeout(150) }
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const text = (p, sel) => p.locator(sel).first().innerText().catch(() => '')
const active = p => p.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.tagName) : '' })

await page.goto(URL + '#review')
await ready(page)

await step('dashboard', async () => {
  await page.waitForSelector('.rv-main', { timeout: 10000 })
  ok((await text(page, 'main h1')) === 'Daily review' && await page.locator('main .page.review').count() === 1, 'the dashboard opens (#review) with its heading')
  ok(/before you would forget/.test(await text(page, '.hero .lede')), 'one line says what it does')
  ok(/Add the topics/.test(await text(page, '.rv-main h2')), 'with nothing added, the main card asks to add topics')
  ok(await page.locator('.rv-unit').count() >= 6, 'memory by unit lists every unit')
  ok(await page.locator('details.rv-how').count() === 1, 'a "How Daily review works" note is there')
  ok((await active(page)) === 'H1', 'focus moves to the heading')
})

await step('adding a topic', async () => {
  const unit = page.locator('#rv-unit-3')
  await unit.locator('details.rv-notadded > summary').click()
  await unit.getByRole('button', { name: new RegExp('^Add ' + F1.replace('.', '\\.') + ' ') }).click()
  await page.waitForSelector('#rv-unit-3 .rv-tchip')
  ok(/^3\.4/.test(await text(page, '#rv-unit-3 .rv-tchip')), 'Add puts the topic in the unit card')
  ok(/new item|due now/.test(await text(page, '.rv-main h2')) && await page.locator('.rv-main a.rv-start').count() === 1, 'the main card offers Start review (' + await text(page, '.rv-main h2') + ')')
  ok(await page.locator('.rv-fc svg.rv-chart').count() === 1 && await page.locator('.rv-fc table').count() === 1, 'the 14-day forecast has a chart and a table')
})

await step('settings persist across reload', async () => {
  await page.locator('#rv-settings > summary').click()
  await page.fill('#rv-set-new', '30'); await page.locator('#rv-set-new').dispatchEvent('change')
  await page.fill('#rv-set-size', '30'); await page.locator('#rv-set-size').dispatchEvent('change')
  await page.selectOption('#rv-set-max', '90')
  const examDay = await page.evaluate(() => { const d = new Date(Date.now() + 40 * 864e5); return d.toISOString().slice(0, 10) })
  await page.fill('#rv-set-exam-semester', examDay); await page.locator('#rv-set-exam-semester').dispatchEvent('change')
  await page.waitForTimeout(1200) // delayed saves
  await page.reload(); await ready(page); await page.waitForSelector('.rv-main')
  await page.locator('#rv-settings > summary').click()
  ok(await page.inputValue('#rv-set-new') === '30' && await page.inputValue('#rv-set-size') === '30' && await page.inputValue('#rv-set-max') === '90' && await page.inputValue('#rv-set-exam-semester') === examDay, 'new items, session size, longest gap and exam date are saved')
  ok(await page.locator('#rv-unit-3 .rv-tchip').count() === 1, 'the added topic is still there after reload')
})

let seen = { self: 0, auto: 0, again: false, kinds: new Set() }
const rightPos = {}
await step('a session: self-graded items with the keyboard', async () => {
  await page.locator('.rv-main a.rv-start').click()
  await page.waitForSelector('.rv-card')
  ok(/^1 of \d+$/.test(await text(page, '.rv-prog-text')), 'a progress line (' + await text(page, '.rv-prog-text') + ')')
  ok(/^3\.4 /.test(await text(page, '.rv-topic-chip')), 'the topic chip shows code and title')
  ok(await page.locator('.rv-card.rv-k-summary').count() === 1 && (await active(page)) === 'rv-q-h', 'the big picture comes first; focus is on the prompt')
  await page.keyboard.press('Space')
  await page.waitForSelector('#rv-ans-h')
  ok((await active(page)) === 'rv-ans-h' && await page.locator('.rv-points input[type=checkbox]').count() === 3, 'Space shows the answer with its checklist and moves focus to it')
  ok((await text(page, '.rv-suggest')) === '' && await page.locator('.rv-grade.is-suggested').count() === 0, 'no grade is suggested before anything is ticked')
  await page.locator('.rv-points label').nth(0).click(); await page.locator('.rv-points label').nth(1).click()
  ok(/Suggested: Hard/.test(await text(page, '.rv-suggest')) && await page.locator('.rv-grade.is-suggested[data-grade="2"]').count() === 1, 'two of three points suggest Hard')
  await page.locator('.rv-points label').nth(2).click()
  ok(/Suggested: Good/.test(await text(page, '.rv-suggest')), 'all points suggest Good')
  ok(/1 day/.test(await text(page, '.rv-grade[data-grade="3"]')) && /4 days/.test(await text(page, '.rv-grade[data-grade="4"]')) && /few cards/.test(await text(page, '.rv-grade[data-grade="1"]')), 'each grade button shows its next interval')
  await page.evaluate(() => document.activeElement && document.activeElement.blur())
  await page.keyboard.press('3')
  await page.waitForFunction(() => /^2 of/.test((document.querySelector('.rv-prog-text') || {}).textContent || ''))
  await page.waitForTimeout(120)
  ok(/^Good\. Next review tomorrow/.test(await page.evaluate(() => document.getElementById('rv-live').textContent)) && (await active(page)) === 'rv-q-h', 'key 3 grades Good, says so in the live region and moves focus to the next prompt')
  const held = await page.evaluate(() => { const r = new KeyboardEvent('keydown', { key: ' ', repeat: true, bubbles: true, cancelable: true }); document.dispatchEvent(r); return !!document.getElementById('rv-ans-h') })
  ok(!held, 'a repeated key (held down) does not reveal or grade')
  seen.self++
})

await step('a session: the rest, auto-graded items, Again, resume', async () => {
  let resumed = false
  for (let k = 0; k < 60; k++) {
    if (await page.locator('.rv-end').count()) break
    const cls = await page.locator('.rv-card').getAttribute('class')
    const kind = /rv-k-(\w+)/.exec(cls)[1]
    seen.kinds.add(kind)
    if (k === 2 && !resumed) { // leave and come back: the session resumes on the same item
      const before = await text(page, '.rv-prog-text'), qBefore = await text(page, '#rv-q-h')
      await open(page, 'review'); await page.waitForSelector('.rv-main')
      ok(/Resume review/.test(await text(page, '.rv-main a.rv-start')), 'the dashboard offers to resume the session')
      await open(page, 'review-go'); await page.waitForSelector('.rv-card')
      ok((await text(page, '.rv-prog-text')) === before && (await text(page, '#rv-q-h')) === qBefore, 'coming back resumes the same item (' + before + ')')
      resumed = true
    }
    if (k === 3) { // the quick recap opens over the session and closes again
      await page.getByRole('button', { name: /Quick recap/ }).click()
      await page.waitForSelector('.dlg .rv-recap-body')
      ok(await page.locator('.dlg h2').first().innerText().then(t => /Recap/.test(t)), 'Quick recap opens the topic recap in a dialog')
      await page.keyboard.press('Escape')
      await page.waitForTimeout(100)
      ok(await page.locator('.dlg').count() === 0 && await page.locator('.rv-card').count() === 1, 'closing it returns to the same item')
    }
    if (kind === 'check' || kind === 'question') {
      const qtext = await text(page, '.rv-prompt')
      await page.keyboard.press(String((rightPos[qtext] === undefined ? 0 : rightPos[qtext]) + 1)) // A first; the right answer once it has been shown
      await page.waitForSelector('.choice[aria-pressed="true"]')
      await page.evaluate(() => document.activeElement && document.activeElement.blur())
      await page.keyboard.press('Enter')
      await page.waitForSelector('#rv-fb-h')
      ok(await page.locator('.rv-fb, .rv-qexplain .explain').count() >= 1 && await page.locator('.rv-next').count() === 1, kind + ': keys choose and check; the feedback and explanation show, then Next')
      rightPos[qtext] = +(await page.locator('.choice.is-right').first().getAttribute('data-pos'))
      const before = await text(page, '.rv-prog-text')
      await page.evaluate(() => document.activeElement && document.activeElement.blur())
      await page.keyboard.press('Enter')
      await page.waitForFunction(b => !document.querySelector('.rv-prog-text') || document.querySelector('.rv-prog-text').textContent !== b, before)
      seen.auto++
      continue
    }
    // self-graded: reveal by keyboard as many times as the item needs (setup: setup, then result; example: step by step)
    for (let r = 0; r < 12 && await page.locator('.rv-reveal').count(); r++) {
      await page.evaluate(() => document.activeElement && document.activeElement.blur())
      await page.keyboard.press(r % 2 ? 'Enter' : 'Space')
      await page.waitForTimeout(40)
    }
    if (kind === 'setup') ok(await page.locator('.rv-math').count() === 1 && await page.locator('.rv-result').count() === 1, 'an equation setup shows the setup, then the result')
    if (kind === 'example') ok(await page.locator('.rv-steps li').count() >= 2 && await page.locator('.rv-result').count() === 1, 'a worked example reveals its steps, then the answer')
    if (kind === 'eq' && await page.locator('.rv-why-btn').count()) {
      await page.locator('.rv-why-btn').click()
      ok(await page.locator('.rv-why-btn').getAttribute('aria-expanded') === 'true' && await page.locator('#rv-why-s').isVisible(), 'an equation shows "Why it works" on demand')
    }
    const total = +(await text(page, '.rv-prog-text')).split(' of ')[1]
    const g = !seen.again && seen.self >= 2 ? 1 : 3
    await page.evaluate(() => document.activeElement && document.activeElement.blur())
    await page.keyboard.press(String(g))
    await page.waitForTimeout(60)
    if (g === 1) {
      seen.again = true
      const after = await page.locator('.rv-prog-text').count() ? +(await text(page, '.rv-prog-text')).split(' of ')[1] : total
      ok(after === total + 1, 'Again puts the item back into the session (' + total + ' → ' + after + ')')
    }
    seen.self++
  }
  ok(seen.self >= 3 && seen.auto >= 1, 'self-graded (' + seen.self + ') and auto-graded (' + seen.auto + ') items were reviewed: ' + [...seen.kinds].join(', '))
})

await step('end screen', async () => {
  await page.waitForSelector('.rv-end', { timeout: 5000 })
  ok((await text(page, '.rv-end h1')) === 'Session done' && (await active(page)) === 'H1', 'the end screen says the session is done and takes focus')
  ok(/Reviewed/i.test(await text(page, '.rv-end')) && /Remembered/i.test(await text(page, '.rv-end')), 'it shows how many were reviewed and remembered')
  ok(await page.locator('.rv-end a[href="#review"]').count() === 1, 'Back to Daily review')
  ok(await page.locator('.rv-missed').count() === 1 && await page.locator(`.rv-missed a[href="#recap-${F1}"]`).count() === 1, 'the item missed on the first try is listed under "Worth a second look" with a Recap link')
  await page.screenshot({ path: SHOTS + 'review-end.png' })
  await page.waitForTimeout(1000)
  await open(page, 'review'); await page.waitForSelector('.rv-main')
  ok(/1 day/.test(await text(page, '.rv-stats')) && !/^0 reviews/.test(await page.locator('.rv-stats dd').nth(1).innerText()), 'the dashboard counts the streak and the reviews of the last 7 days')
})

await step('topic page', async () => {
  await open(page, 'review-' + F1); await page.waitForSelector('.rv-tstatus')
  ok((await text(page, 'main h1')).startsWith(F1), 'the topic page (#review-' + F1 + ') opens')
  ok(await page.locator('.rv-group').count() >= 5 && /started/.test(await text(page, '.rv-tstatus')), 'items are grouped by kind with their state')
  ok(await page.locator(`.rv-tstatus a[href="#review-go-${F1}"]`).count() === 1 && await page.locator(`.rv-tstatus a[href="#recap-${F1}"]`).count() === 1 && await page.locator(`.rv-tstatus a[href="#learn-${F1}"]`).count() === 1 && await page.locator(`.rv-tstatus a[href="#adaptive-${F1}"]`).count() === 1, 'Review now, Recap, Lesson and Practise links')
  await page.getByRole('button', { name: 'Pause' }).click(); await page.waitForTimeout(100)
  ok(/Paused/.test(await text(page, '.rv-tstatus')), 'Pause')
  await page.getByRole('button', { name: 'Resume' }).click(); await page.waitForTimeout(100)
  await page.locator(`.rv-tstatus a[href="#review-go-${F1}"]`).click()
  await page.waitForSelector('.rv-card')
  ok(/^1 of \d+$/.test(await text(page, '.rv-prog-text')), '"Review this topic now" starts a session on that topic, items not yet due included')
  // Keep going walks through the whole topic, a session at a time, and then says what is left elsewhere
  await page.evaluate(() => App.Recall.setSetting('sessionSize', 5))
  await open(page, 'review'); await open(page, 'review-go-' + F1); await page.waitForSelector('.rv-card')
  const total = await page.evaluate(t => App.Recall.itemsOf(t).length, F1), done = new Set()
  for (let k = 0; k < 200 && done.size < total + 5; k++) {
    if (await page.locator('.rv-end').count()) {
      if (!(await page.getByRole('button', { name: 'Keep going' }).count())) break
      await page.getByRole('button', { name: 'Keep going' }).click(); await page.waitForSelector('.rv-card, .rv-end'); continue
    }
    done.add(await page.evaluate(() => App.Recall._state().session.items[App.Recall._state().session.pos]))
    await answerByKeys(page)
  }
  ok(done.size === total && await page.locator('.rv-end').count() === 1 && !/Nothing to review/.test(await text(page, '.rv-end h1')), '"Keep going" brings every item of the topic, 5 at a time (' + done.size + ' of ' + total + ')')
  await page.evaluate(() => App.Recall.setSetting('sessionSize', 30))
})

await step('recap page', async () => {
  await open(page, 'recap-' + F1); await page.waitForSelector('.rv-recap-body')
  const heads = await page.locator('.rv-recap-body .rv-rsec > h2').allInnerTexts()
  ok(['The big ideas', 'Key equations', 'Key terms', 'Common mistakes', 'Little things to remember', 'On the AP exam'].every(x => heads.includes(x)), 'the recap has the summary, equations, terms, mistakes, details and the exam (' + heads.join(', ') + ')')
  const why = page.locator('.rv-why-btn').first()
  await why.click()
  ok(await why.getAttribute('aria-expanded') === 'true' && await page.locator('.rv-recap-body .rv-why').first().isVisible(), '"Why it works" opens the derivation')
  ok(await page.locator(`a[href="#learn-${F1}"]`).count() >= 1 && await page.locator(`a[href="#adaptive-${F1}"]`).count() >= 1, 'links: Lesson, Practise')
  await page.locator('.rv-allwhy').click()
  const whyOpen = await page.evaluate(() => [...document.querySelectorAll('.recap .rv-why')].every(x => !x.hidden))
  ok(whyOpen && await page.locator('.rv-allwhy').getAttribute('aria-pressed') === 'true', '"Show every why it works" opens all the derivations at once')
  await page.emulateMedia({ media: 'print' })
  ok(await page.locator('.recap .rv-why').first().isVisible(), 'the open derivations are printed')
  await page.emulateMedia({ media: 'screen' })
  await page.emulateMedia({ media: 'print' })
  ok(!(await page.locator('.app-head').isVisible()) && !(await page.locator('.rv-recap-acts').isVisible()) && await page.locator('.rv-recap-body').isVisible(), 'printing hides the header and buttons and keeps the recap')
  await page.emulateMedia({ media: 'screen' })
  const other = await page.evaluate(() => { const t = App.S.B.topics.find(x => !['3.4', '3.5'].includes(x.id) && App.S.B.notes[x.id]); return t && t.id })
  if (other) {
    await open(page, 'recap-' + other); await page.waitForSelector('.rv-recap-body')
    ok(await page.locator('.rv-recap-body .rv-rsec').count() >= 1, 'a recap for another topic (' + other + ') draws from its lesson or its review card')
  }
  await open(page, 'recap-9.99'); await page.waitForSelector('.rv-main, .rv-failed')
  ok(/no unit or topic/.test(await text(page, '.page.review')), 'an unknown recap id opens the dashboard and says so')
})

// phones and dark mode, with the progress of the desktop page
const state = await page.context().storageState()
for (const w of [390, 320]) {
  await step('phone ' + w, async () => {
    const p = await fresh({ width: w, height: 800, tag: 'phone' + w, storageState: state })
    await p.goto(URL + '#review'); await ready(p); await p.waitForSelector('.rv-main')
    ok(await overflow(p) <= 0, w + ' px: the dashboard has no sideways scroll')
    await open(p, 'review-go-' + F1); await p.waitForSelector('.rv-card')
    await p.evaluate(() => document.activeElement && document.activeElement.blur())
    for (let r = 0; r < 12 && await p.locator('.rv-reveal').count(); r++) { await p.keyboard.press('Space'); await p.waitForTimeout(30) }
    ok(await overflow(p) <= 0, w + ' px: a session item with its answer has no sideways scroll')
    await open(p, 'recap-' + F1); await p.waitForSelector('.rv-recap-body')
    ok(await overflow(p) <= 0, w + ' px: the recap has no sideways scroll')
    await open(p, 'review-' + F1); await p.waitForSelector('.rv-tstatus')
    ok(await overflow(p) <= 0, w + ' px: the topic page has no sideways scroll')
    await p.context().close()
  })
}
await step('dark mode', async () => {
  const p = await fresh({ dark: true, tag: 'dark', storageState: state })
  await p.goto(URL + '#review'); await ready(p); await p.waitForSelector('.rv-main')
  const c = await p.evaluate(() => { const s = getComputedStyle(document.querySelector('.rv-main')); return { bg: s.backgroundColor, fg: s.color } })
  const lum = s => { const m = s.match(/\d+/g).map(Number); return (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000 }
  ok(lum(c.bg) < 60 && lum(c.fg) > 180, 'dark mode: dark cards with light text (' + c.bg + ', ' + c.fg + ')')
  const bar = await p.evaluate(() => { const b = document.querySelector('.rv-chart .rv-bar'); return b ? getComputedStyle(b).fill : null })
  ok(bar === null || lum(bar) > 90, 'forecast bars stay visible on the dark surface (' + bar + ')')
  await p.context().close()
})

await step('a document saved by a newer version of the page', async () => {
  const p = await fresh({ tag: 'newer' })
  await p.goto(URL + '#home'); await ready(p)
  await p.evaluate(() => { localStorage.setItem('apchem-final.recall', JSON.stringify({ v: 99, topics: { '3.4': { at: 1 } }, future: 'kept' })) })
  await p.reload(); await ready(p)
  await open(p, 'review'); await p.waitForSelector('.rv-failed')
  ok(/out of date/.test(await text(p, '.rv-failed h2')) && await p.getByRole('button', { name: 'Reload the page' }).count() === 1, 'the review says the page is out of date and offers a reload')
  await p.waitForTimeout(1000)
  ok(JSON.parse(await p.evaluate(() => localStorage.getItem('apchem-final.recall'))).future === 'kept', 'and the newer document is left as it was')
  await p.context().close()
})

// ---------- the review wired into the rest of the app ----------
const today = p => p.evaluate(() => App.Recall.core.dayOf(Date.now()))
/** Makes every started item of the added topics due yesterday, and repaints what shows the count. */
const makeDue = p => p.evaluate(() => { const R = App.Recall._state(), d = App.Recall.core.dayOf(Date.now()); Object.keys(R.states).forEach(id => { R.states[id][0] = d - 1 }); App.emit('recall', {}); return Object.keys(R.states).length })

await step('header link: the due count', async () => {
  const n = await makeDue(page)
  await open(page, 'home'); await page.waitForTimeout(300)
  const due = await page.evaluate(() => App.Recall.summary().due)
  const link = page.locator('.top-nav a[href="#review"]')
  ok(n > 0 && due > 0 && (await link.locator('.nav-badge').innerText()) === String(due) && await link.locator('.nav-badge').isVisible(), 'the Daily review link shows ' + due + ' due')
  ok(await page.getByRole('link', { name: 'Daily review, ' + due + ' due' }).count() === 1, 'screen readers hear "Daily review, ' + due + ' due"')
  for (const h of ['review-go', 'review-' + F1, 'review-u3', 'recap-' + F1]) {
    await open(page, h)
    ok(JSON.stringify(await page.$$eval('.top-nav a[aria-current="page"]', as => as.map(a => a.getAttribute('href')))) === '["#review"]', '#' + h + ' marks Daily review as the current link')
  }
  const q = await page.evaluate(() => ({ a: App.parseHash('review-go-u3'), b: App.parseHash('recap-' + '3.4'), c: App.parseHash('review-9.99') }))
  ok(q.a.name === 'review' && q.a.arg.unit === 3 && q.a.arg.go && q.b.name === 'recap' && q.b.arg.topic === '3.4' && q.c.arg.unknown === '9.99', 'App.parseHash takes the review routes from App.Recall.parseRoute')
})

await step('home page card', async () => {
  await open(page, 'home'); await page.waitForSelector('.rv-home:not([hidden])')
  ok(/\d+ reviews? due/.test(await text(page, '.rv-home h3')) && await page.locator('.rv-home a[href="#review-go"]').count() === 1, 'reviews due: the home card says how many, with Start review (' + await text(page, '.rv-home h3') + ')')
  const box = await page.evaluate(() => { const c = document.querySelector('.rv-home'), s = document.querySelector('[data-preset]'); return c.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING })
  ok(!!box, 'it sits above the test cards')
  const p = await fresh({ tag: 'home-empty' })
  await p.goto(URL + '#home'); await ready(p); await p.waitForSelector('.rv-home:not([hidden])')
  ok(/Daily review/.test(await text(p, '.rv-home h3')) && /Add the topics you have learned/.test(await text(p, '.rv-home')), 'nothing added yet: a short invitation')
  ok(await p.locator('.top-nav .nav-badge').isHidden(), 'no due count when nothing is due')
  await p.context().close()
})

await step('finishing a lesson adds its topic, once', async () => {
  const p = await fresh({ tag: 'learn-add' })
  await p.goto(URL + '#learn-' + F2); await ready(p); await p.waitForSelector('.ln-end')
  ok(await p.locator(`.ln-end a[href="#recap-${F2}"]`).count() === 1 && await p.locator(`.ln-end a[href="#review-${F2}"]`).count() === 1, 'the lesson links its Recap (2 min) and Review this topic')
  ok(/Recap \(2 min\)/.test(await p.locator(`.ln-end a[href="#recap-${F2}"]`).innerText()), 'the recap link says it takes two minutes')
  await p.waitForSelector('.ln-rv-end:not([hidden])')
  ok(/Not in your Daily review yet/.test(await text(p, '.ln-rv-end')), 'before it is finished, the end card says the topic is not in the review yet')
  await p.evaluate(() => { window.__adds = []; const o = App.Recall.autoAdd; App.Recall.autoAdd = function (l) { window.__adds.push(l.slice()); return o.apply(this, arguments) } })
  await p.getByRole('button', { name: 'Mark lesson as done' }).click()
  await p.waitForFunction(() => /Added to your Daily review/.test((document.querySelector('.ln-rv-end') || {}).textContent || ''))
  ok(await p.evaluate(t => App.Recall.topicInfo(t).added && App.Recall._state().main.topics[t].src === 'auto', F2), 'Mark lesson as done adds the topic to the Daily review')
  ok(await p.locator('#toasts', { hasText: 'Added to your Daily review' }).count() === 1, 'and says so')
  ok(/Review:|In review/.test(await text(p, '.ln-hero .rv-mem')), 'the lesson shows the topic\'s memory chip (' + await text(p, '.ln-hero .rv-mem') + ')')
  await p.getByRole('button', { name: 'Mark lesson as done' }).click(); await p.getByRole('button', { name: 'Mark lesson as done' }).click(); await p.waitForTimeout(300)
  const adds = await p.evaluate(() => window.__adds)
  ok(adds.filter(l => l.includes('3.5')).length === 2 && await p.evaluate(() => Object.keys(App.Recall._state().main.topics).length) === 1, 'one path adds it: one call per finish, and the topic is in the review once (' + JSON.stringify(adds) + ')')
  // with automatic adding off, finishing does not add; the end card offers Add
  await p.evaluate(() => App.Recall.setSetting('auto', false))
  await open(p, 'learn-' + F1); await p.waitForSelector('.ln-end')
  await p.getByRole('button', { name: 'Mark lesson as done' }).click(); await p.waitForTimeout(400)
  ok(!(await p.evaluate(t => App.Recall.topicInfo(t).added, F1)) && /Not in your Daily review yet/.test(await text(p, '.ln-rv-end')), 'with "Add topics automatically" off, finishing a lesson does not add it')
  await p.locator('.ln-rv-end').getByRole('button', { name: /Add to Daily review/ }).click()
  await p.waitForFunction(t => App.Recall.topicInfo(t).added, F1)
  ok(true, 'the end card\'s Add button adds it by hand')
  await p.evaluate(() => App.Recall.setSetting('auto', true))
  // the course map: reviews due beside Continue; the unit page: memory per topic
  await makeDue(p); await p.evaluate(t => App.Recall._grade('L:' + t + ':summary', 3), F2); await makeDue(p)
  await open(p, 'learn'); await p.waitForSelector('.ln-due:not([hidden])')
  ok(/\d+ reviews? due|new review item/.test(await text(p, '.ln-continue .ln-due')) && await p.locator('.ln-continue a[href="#review-go"]').count() === 1, 'the course map shows the reviews due next to "Continue where you left off" (' + await text(p, '.ln-due') + ')')
  await open(p, 'learn-u3'); await p.waitForSelector(`.ln-tcard[data-topic="${F2}"] .rv-mem:not([hidden])`)
  ok(/Review: (Strong|Okay|Fading)|In review/.test(await text(p, `.ln-tcard[data-topic="${F2}"] .rv-mem`)), 'a unit page shows each added topic\'s memory and next review (' + await text(p, `.ln-tcard[data-topic="${F2}"] .rv-mem`) + ')')
  ok(/in Daily review/.test(await text(p, '.ln-rv-unit')), 'and the unit\'s (' + await text(p, '.ln-rv-unit') + ')')
  ok(await overflow(p) <= 0, 'no sideways scroll')
  await p.context().close()
})

await step('a missed practice question brings the topic back sooner', async () => {
  const d = await today(page)
  await page.evaluate(([t, d]) => { const R = App.Recall._state(); R.states['Q:' + t] = [d + 20, 20, 250, 4, 0, d - 3, 2, 0] }, [F1, d])
  // practice outside a test ('record': Adaptive, generated questions, the guide's practice)
  await page.evaluate(t => { const q = App.S.B.byTopic[t].find(x => !x.set), it = Engine.itemFor(q.id, App.S.state, {}), k = Engine.keyPos(it); App.recordOne(it, (k + 1) % it.perm.length, 5) }, F1)
  await page.waitForFunction(([t, d]) => App.Recall._state().states['Q:' + t][0] === d + 1, [F1, d], { timeout: 3000 })
  ok(true, 'a missed Adaptive / practice answer moves the topic\'s practice item to tomorrow')
  await page.evaluate(([t, d]) => { App.Recall._state().states['Q:' + t] = [d + 20, 20, 250, 4, 0, d - 3, 2, 0] }, [F1, d])
  await page.evaluate(t => { const q = App.S.B.byTopic[t].find(x => !x.set), it = Engine.itemFor(q.id, App.S.state, {}); App.recordOne(it, Engine.keyPos(it), 5) }, F1)
  await page.waitForTimeout(200)
  ok(await page.evaluate(t => App.Recall._state().states['Q:' + t][0], F1) === d + 20, 'a right answer leaves the schedule alone')
  // a finished test ('finish': tests, unit quizzes, class-style tests, fix-it and retry quizzes)
  await page.evaluate(t => { const qs = App.S.B.byTopic[t].filter(x => !x.set).slice(0, 2), items = qs.map(q => Engine.itemFor(q.id, App.S.state, {})); App.emit('finish', { items, frqs: [], answers: { 0: Engine.keyPos(items[0]), 1: (Engine.keyPos(items[1]) + 1) % 4 }, times: {} }) }, F1)
  await page.waitForFunction(([t, d]) => App.Recall._state().states['Q:' + t][0] === d + 1, [F1, d], { timeout: 3000 })
  ok(true, 'a test with a missed question on the topic does the same')
})

await step('review answers count in the course tracker', async () => {
  const before = await page.evaluate(t => ({ n: (App.Recall.answers()[t] || []).length, tr: App.Track.topic(t) }), F1)
  ok(before.n >= 1 && before.tr.review === before.n, 'quick checks answered in the review are kept (' + before.n + ') and the tracker reads them')
  // answer a quick check now, in a topic session
  await open(page, 'review-go-' + F1); await page.waitForSelector('.rv-card')
  for (let k = 0; k < 80 && !(await page.locator('.rv-card.rv-k-check').count()); k++) { if (await page.locator('.rv-end').count()) { if (await page.getByRole('button', { name: 'Keep going' }).count()) { await page.getByRole('button', { name: 'Keep going' }).click(); await page.waitForSelector('.rv-card, .rv-end') } else break } else await answerByKeys(page) }
  const hasCheck = await page.locator('.rv-card.rv-k-check').count()
  if (hasCheck) await answerByKeys(page)
  const after = await page.evaluate(t => ({ n: (App.Recall.answers()[t] || []).length, tr: App.Track.topic(t) }), F1)
  ok(hasCheck && (after.n > before.n || after.n === 8) && after.tr.answered >= before.tr.answered, 'answering a quick check in the review adds to the tracker\'s answers (' + before.tr.answered + ' → ' + after.tr.answered + ')')
  ok(/Daily review answer/.test(after.tr.why), 'the topic\'s reason says Daily review answers count (' + after.tr.why + ')')
  await page.waitForTimeout(1000)
  await page.reload(); await ready(page)
  await page.evaluate(() => App.Track.load())
  ok(await page.evaluate(t => (App.Recall.answers()[t] || []).length, F1) === after.n, 'they are saved with the review and read again after a reload')
  await open(page, 'tracker'); await page.waitForSelector('.trk-unit')
  await page.locator('#trk-u3 > summary').click()
  await page.waitForSelector(`.trk-topic[data-topic="${F1}"] .rv-mem:not([hidden])`)
  ok(/Review: (Strong|Okay|Fading)|In review/.test(await text(page, `.trk-topic[data-topic="${F1}"] .rv-mem`)) && /review/.test(await text(page, `.trk-topic[data-topic="${F1}"] .rv-mem`)), 'the tracker shows the topic\'s memory strength and next review in words (' + await text(page, `.trk-topic[data-topic="${F1}"] .rv-mem`) + ')')
  ok(/in Daily review/.test(await text(page, '#trk-u3 .rv-mem-unit')), 'and the unit\'s (' + await text(page, '#trk-u3 .rv-mem-unit') + ')')
  ok(/Not in Daily review yet/.test(await text(page, '.trk-topic[data-topic="3.1"] .rv-mem')), 'a topic not added says so')
  await page.locator('.trk-rules > summary').click()
  ok(/Daily review: its practice questions count/.test(await text(page, '.trk-rules')), '"How this is worked out" explains the Daily review evidence')
  await open(page, 'topics'); await page.waitForSelector(`#topic-3-4 .rv-mem:not([hidden])`)
  ok(/Review:|In review/.test(await text(page, '#topic-3-4 .rv-mem')), 'the Topics view shows the memory chip on the topic row')
})

await step('a topic learned in the tracker joins the review', async () => {
  const p = await fresh({ tag: 'learned' })
  await p.goto(URL + '#home'); await ready(p)
  await p.waitForFunction(() => App.Recall.learnedSource && App.Recall.settled())
  await p.waitForTimeout(300)
  const t = '2.1'
  await p.evaluate(t => { const qs = App.S.B.byTopic[t].filter(x => !x.set); for (let i = 0; i < 4; i++) { const it = Engine.itemFor(qs[i % qs.length].id, App.S.state, {}); App.recordOne(it, Engine.keyPos(it), 5) } }, t)
  await p.waitForFunction(t => App.Recall.topicInfo(t).added, t, { timeout: 4000 })
  ok(await p.evaluate(t => App.Track.topic(t).status === 'learned' && App.Recall.learnedSource().includes(t), t), 'four right answers make ' + t + ' learned, and the review adds it automatically')
  await p.context().close()
})

await step('Study guide links', async () => {
  await open(page, 'guide'); await page.waitForSelector('.gd-entry')
  ok(await page.locator('.gd-entry[data-topic="1.1"] a[href="#recap-1.1"]').count() === 1 && await page.locator('.gd-entry[data-topic="1.1"] a[href="#review-1.1"]').count() === 1, 'each topic has Recap and Review')
  ok(await page.locator('#gd-u7 a[href="#review-go-u7"]').count() === 1 && /Review this unit/.test(await text(page, '#gd-u7 .gd-unit-review')), 'each unit, Units 7–9 included, has "Review this unit"')
  await page.emulateMedia({ media: 'print' })
  ok(!(await page.locator('.gd-unit-review').first().isVisible()) && !(await page.locator('.gd-recap').first().isVisible()), 'printing leaves the links out')
  await page.emulateMedia({ media: 'screen' })
})

await step('generators of Units 7–9', async () => {
  const g = await page.evaluate(() => {
    const per = {}
    App.S.B.topics.forEach(t => { const n = Gen.forTopic(t.id).length; if (n) per[t.unit] = (per[t.unit] || 0) + n })
    const exam = App.build({ kind: 'custom', title: 'Unit 8 test', nMcq: 30, units: [8], long: 0, short: 0, difficulty: 'standard', order: 'mixed', mode: 'study', timed: false, genShare: 0.5 })
    return { per, gen8: exam.items.filter(it => it.gen).length, units: [...new Set(exam.items.map(it => it.unit))] }
  })
  ok([7, 8, 9].every(u => g.per[u] > 0), 'Gen.forTopic has generators for Units 7, 8 and 9 (' + JSON.stringify(g.per) + ')')
  ok(g.gen8 > 0 && JSON.stringify(g.units) === '[8]', 'a Unit 8 test draws fresh-numbers questions (' + g.gen8 + ' of 30)')
  const t = await page.evaluate(() => App.S.B.topics.find(x => x.unit === 9 && Gen.forTopic(x.id).length).id)
  await open(page, 'adaptive-' + t); await page.waitForTimeout(600)
  ok(await page.locator('main .page.adaptive').count() === 1, 'Adaptive opens on a Unit 9 topic with generators (' + t + ')')
})

await step('Reset progress keeps the review unless asked', async () => {
  const p = await fresh({ tag: 'reset', storageState: await page.context().storageState() })
  await p.goto(URL + '#history'); await ready(p)
  await p.evaluate(() => App.Recall.ready())
  const added = await p.evaluate(() => App.Recall.summary().addedTopics)
  // a quick-check answer given in the review counts as practice in the course tracker, so a reset must erase it with the rest
  await p.evaluate(() => { const R = App.Recall._state(); R.main.ans['3.4'] = [[Math.round(Date.now() / 1000), 1, 20]] })
  ok(await p.evaluate(() => App.Track.topic('3.4').review) === 1, 'a review quick-check answer counts in the tracker before the reset')
  await p.evaluate(() => App.resetAll()); await p.waitForSelector('.dlg')
  const msg = await text(p, '.dlg')
  ok(/Learn progress/.test(msg) && /Daily review history is kept/.test(msg) && await p.locator('.dlg input#reset-review').count() === 1 && !(await p.locator('#reset-review').isChecked()), 'the dialog says what it erases, that the Daily review is kept, and offers to erase it too (unticked)')
  await p.locator('.dlg').getByRole('button', { name: 'Reset' }).click(); await p.waitForTimeout(600)
  ok(added > 0 && await p.evaluate(() => App.Recall.summary().addedTopics) === added && await p.evaluate(() => App.S.state.history.length) === 0, 'Reset keeps the Daily review (' + added + ' topics) and erases the rest')
  ok(await p.locator('#toasts', { hasText: 'Daily review history is kept' }).count() === 1, 'the toast says the review was kept')
  ok(await p.evaluate(() => App.Track.topic('3.4').review === 0 && !Object.keys(App.Recall.answers()).length), 'the review quick-check answers (practice for the tracker) are erased with the other practice answers')
  await p.evaluate(() => App.resetAll()); await p.waitForSelector('.dlg')
  await p.locator('.dlg label[for="reset-review"]').click()
  await p.locator('.dlg').getByRole('button', { name: 'Reset' }).click()
  await p.waitForFunction(() => App.Recall.summary().addedTopics === 0, null, { timeout: 4000 })
  await p.waitForTimeout(1200)
  ok(await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('apchem-final.recall') || 'null'); return !m || !Object.keys(m.topics || {}).length }) && await p.evaluate(() => !localStorage.getItem('apchem-final.recall-u3')), 'with the box ticked, the Daily review is erased too, saved documents included')
  await p.context().close()
})

await step('backup and restore', async () => {
  const src = await fresh({ tag: 'backup', storageState: await page.context().storageState() })
  await src.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: URL.replace(/\/$/, '') })
  await src.goto(URL + '#history'); await ready(src); await src.waitForSelector('#backup')
  ok(/Back up your progress/.test(await text(src, '#h-backup')), 'the Progress tab has "Back up your progress"')
  await src.getByRole('button', { name: 'Back up my progress' }).click()
  await src.waitForFunction(() => document.getElementById('bk-code').value.length > 100)
  const code = await src.inputValue('#bk-code'), b = JSON.parse(code)
  ok(b.kind === 'apchem-backup' && b.docs.state && b.docs.recall && b.docs['recall-u3'] && b.docs.learn, 'the backup holds the state, Learn progress and the Daily review (' + Object.keys(b.docs).join(', ') + ')')
  ok(await src.evaluate(() => navigator.clipboard.readText()) === code, 'the backup code is copied to the clipboard')
  await src.waitForFunction(() => /Backup ready/.test(document.querySelector('.bk-status').textContent), null, { timeout: 3000 }).catch(() => {})
  ok(/Backup ready.*finished test.*Daily review/.test(await text(src, '.bk-status')), 'a status line says it is ready and what it holds (' + await text(src, '.bk-status') + ')')
  const [dl] = await Promise.all([src.waitForEvent('download', { timeout: 5000 }), src.getByRole('button', { name: 'Download as a file' }).click()])
  ok(/^apchem-progress-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), 'Download as a file gives ' + dl.suggestedFilename())
  // a document whose read fails must not be left out silently (restoring would erase it): the backup is refused instead
  const refused = await src.evaluate(() => {
    const keep = Store.readSure
    Store.readSure = n => n === 'recall-u5' ? Promise.resolve({ value: null, sure: false }) : keep(n)
    return App.Backup.collect().then(() => 'made', e => (e && e.unread || []).join()).then(r => { Store.readSure = keep; return r })
  })
  ok(refused === 'recall-u5', 'a backup with a document that could not be read is refused, naming it (' + refused + ')')
  const want = await src.evaluate(() => ({ topics: Object.keys(App.Recall._state().main.topics).sort(), states: Object.keys(App.Recall._state().states).length, ans: JSON.stringify(App.Recall.answers()), seen: Object.keys(App.S.state.seen).length }))
  await src.context().close()

  const dst = await fresh({ tag: 'restore', width: 390 })
  await dst.goto(URL + '#history'); await ready(dst); await dst.waitForSelector('#backup')
  ok(await overflow(dst) <= 0, '390 px: the backup section has no sideways scroll')
  await dst.getByRole('button', { name: 'Restore from a backup' }).click()
  await dst.fill('#bk-paste', '{"kind":"apchem-backup","v":1,"docs":{"learn":{}}}')
  await dst.getByRole('button', { name: 'Check and restore' }).click()
  ok(/no saved progress/.test(await text(dst, '.bk-err')) && await dst.locator('.dlg').count() === 0, 'a backup without progress is refused with a reason, before anything is asked or changed')
  await dst.fill('#bk-paste', 'my backup: ' + code)
  await dst.getByRole('button', { name: 'Check and restore' }).click()
  await dst.waitForSelector('.dlg')
  ok(/holds/.test(await text(dst, '.dlg')) && /Daily review/.test(await text(dst, '.dlg')), 'it asks first, saying what the backup holds and what is replaced')
  await Promise.all([dst.waitForEvent('load', { timeout: 20000 }), dst.locator('.dlg').getByRole('button', { name: 'Replace my progress' }).click()])
  await ready(dst)
  await dst.evaluate(() => App.Recall.ready())
  const got = await dst.evaluate(() => ({ topics: Object.keys(App.Recall._state().main.topics).sort(), states: Object.keys(App.Recall._state().states).length, ans: JSON.stringify(App.Recall.answers()), seen: Object.keys(App.S.state.seen).length }))
  ok(JSON.stringify(got) === JSON.stringify(want), 'after the reload the restored progress is all there: ' + JSON.stringify(got))
  await dst.context().close()
})

// ---------- what is read when: the counts come from the small review index, a unit's files only when its items are shown ----------
// A saved state with every topic of all nine units added (the real data, no fixtures): #home, the header badge and #review must not
// read any lessons-u*.json or recall-u*.json, and still show the right numbers; a session reads only the units of its items; a recap
// only its unit's lessons, once, even after Learn and the Study guide read them (the tabs share one lesson-file cache).
await step('loading: counting needs no lesson or card file', async () => {
  const vm = await import('node:vm')
  const get = async f => { const r = await fetch(URL + f); if (!r.ok) throw new Error(f + ' ' + r.status); return f.endsWith('.json') ? r.json() : r.text() }
  const sb = { console, Date, Math, JSON, Promise, setTimeout, clearTimeout, Object, Array, String, Number, isFinite, parseInt, parseFloat, RegExp, Error, App: { views: {} } }
  sb.globalThis = sb
  vm.createContext(sb)
  for (const f of ['rich.js', 'recall.js']) vm.runInContext(await get(f), sb, { filename: f })
  const C = sb.App.Recall.core, today = C.dayOf(Date.now())
  const topicList = (await get('data/topics.json')).topics
  const lessons = {}, cards = {}
  for (let u = 1; u <= 9; u++) { for (const l of await get('data/lessons-u' + u + '.json')) lessons[l.topic] = l; const f = await get('data/recall-u' + u + '.json'); cards[u] = Array.isArray(f) ? f : f.cards }
  // the saved documents, made from the real lessons and cards (not from the index): a few items started in every topic
  const main = { v: 1, settings: {}, topics: {}, removed: {}, log: { [today]: [5, 4, 5], [today - 1]: [20, 18, 6] }, used: {}, ans: {}, gseq: 1, updated: 1 }
  const docs = { recall: main }, dueBy = {}
  let due = 0
  topicList.forEach((t, i) => {
    main.topics[t.id] = { at: today - 30, src: 'manual' }
    const items = C.deriveTopic(t.id, lessons[t.id] || null, cards[t.unit] || [], false)
    const st = [[i % 2 === 0 ? today - (i % 3) : today + 5, 4, 250, 2, 0, today - 6, 2, 0], [today + 10, 12, 250, 3, 0, today - 2, 2, 0], [i % 9 === 0 ? today - 4 : today + 30, 20, 240, 4, 0, today - 24, 2, 0]]
    items.slice(0, 3).forEach((it, k) => {
      const d = docs['recall-u' + t.unit] || (docs['recall-u' + t.unit] = { v: 1, unit: t.unit, s: {}, updated: 1 })
      d.s[it.id] = st[k]
      if (st[k][0] <= today) { due++; dueBy[t.unit] = (dueBy[t.unit] || 0) + 1 }
    })
  })
  ok(due > 20 && due < 100 && Object.keys(dueBy).length === 9, 'the saved state: every topic of the nine units added, ' + due + ' reviews due in all nine units')
  const UNITFILE = /\/data\/(lessons|recall)-u(\d+)\.json/
  async function seeded (opts = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    await ctx.addInitScript(d => { if (!localStorage.getItem('e2e-seeded')) { for (const k in d) localStorage.setItem('apchem-final.' + k, JSON.stringify(d[k])); localStorage.setItem('e2e-seeded', '1') } }, opts.docs || docs)
    if (opts.noGuideExtract) await ctx.route(/\/data\/guide\.json(\?.*)?$/, route => route.fulfill({ status: 404, body: 'gone' }))
    const p = await ctx.newPage(), reqs = []
    let inflight = 0
    p.on('request', r => { reqs.push(r.url()); inflight++ })
    p.on('requestfinished', () => { inflight-- }); p.on('requestfailed', () => { inflight-- })
    p.on('pageerror', e => errors.push('loading pageerror: ' + e.message))
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('loading console: ' + m.text()) })
    p.idle = async () => { for (let quiet = 0, k = 0; quiet < 4 && k < 100; k++) { await p.waitForTimeout(100); quiet = inflight ? 0 : quiet + 1 } }
    p.reqs = reqs
    p.unitFiles = (from = 0) => reqs.slice(from).map(u => (UNITFILE.exec(u) || [])[0]).filter(Boolean).map(x => x.replace('/data/', ''))
    return p
  }
  const p = await seeded()
  await p.goto(URL + '#home'); await ready(p)
  await p.waitForFunction(() => { const b = document.querySelector('.top-nav a[href="#review"] .nav-badge'); return b && !b.hidden }, null, { timeout: 10000 })
  await p.waitForSelector('.rv-home:not([hidden])', { timeout: 10000 }); await p.idle()
  ok(await text(p, '.top-nav a[href="#review"] .nav-badge') === String(due) && (await p.locator('.top-nav a[href="#review"]').getAttribute('aria-label')) === 'Daily review, ' + due + ' due', 'the header badge says ' + due + ' due (' + await text(p, '.top-nav a[href="#review"] .nav-badge') + ')')
  ok(await text(p, '#rv-home-h') === due + ' reviews due' && /plus 10 new items/.test(await text(p, '.rv-home')), 'the home card: "' + await text(p, '#rv-home-h') + '", 10 new items (15 a day, 5 started today)')
  eq0(p.unitFiles(), '#home and the header badge read no lessons-u*.json or recall-u*.json')
  ok(p.reqs.filter(u => /\/data\/recall\.json/.test(u)).length === 1, 'the counts come from the small review index (recall.json, read once)')
  await open(p, '#review'); await p.waitForSelector('.rv-main h2'); await p.idle()
  ok((await text(p, '.rv-main h2')).startsWith(due + ' reviews due now'), 'the dashboard: ' + await text(p, '.rv-main h2'))
  ok(/New today\s*5 of 15/i.test(await text(p, '.rv-main .rv-stats')), 'it shows 5 of 15 new items started today')
  let unitsOk = true
  for (let u = 1; u <= 9; u++) { const t = await text(p, '#rv-unit-' + u + ' .rv-unit-title .fine'); if (!new RegExp('· ' + dueBy[u] + ' due$').test(t)) { unitsOk = false; console.log('      unit ' + u + ': ' + t + ' (want ' + dueBy[u] + ' due)') } }
  ok(unitsOk, 'every unit card shows its own due count')
  ok(await p.locator('.rv-fc svg.rv-chart').count() === 1 && /1 of|due in the next two weeks/.test(await text(p, '#rv-fc-cap')), 'the forecast is drawn')
  eq0(p.unitFiles(), '#review reads no lessons-u*.json or recall-u*.json')
  // starting the session reads the files of the units its items come from, each once
  const at = p.reqs.length
  await p.locator('.rv-main a.rv-start').click()
  await p.waitForSelector('.rv-card', { timeout: 15000 }); await p.idle()
  const sesUnits = await p.evaluate(() => [...new Set(App.Recall._state().session.items.map(id => App.Recall.core.unitOfId(id)))].sort((a, b) => a - b))
  const read = p.unitFiles(at).sort(), want = sesUnits.map(u => 'lessons-u' + u + '.json').concat(sesUnits.map(u => 'recall-u' + u + '.json')).sort()
  ok(JSON.stringify(read) === JSON.stringify(want), 'Start review reads only the files of the units in the session, once each (units ' + sesUnits.join(', ') + '; read ' + read.join(' ') + ')')
  ok(/^1 of 20$/.test(await text(p, '.rv-prog-text')), 'the session has its 20 items (' + await text(p, '.rv-prog-text') + ')')
  await p.context().close()

  // Learn, then the Study guide (its extract made unreadable, so it reads the unit's lessons too), then the recap: one read of the unit's lessons
  const q = await seeded({ noGuideExtract: true })
  await q.goto(URL + '#learn-8.3-full'); await ready(q); await q.waitForSelector('main h1'); await q.idle()
  ok(q.unitFiles().filter(f => f === 'lessons-u8.json').length === 1, 'Learn reads lessons-u8.json for the full lesson, #learn-8.3-full')
  await open(q, '#guide-u8'); await q.waitForSelector('#gd-u8', { timeout: 10000 }); await q.idle()
  const beforeRecap = q.reqs.length
  await open(q, '#recap-8.3'); await q.waitForSelector('.rv-recap-body', { timeout: 10000 }); await q.idle()
  ok(await q.locator('.rv-recap-body h2').count() >= 2, 'the recap of 8.3 is drawn')
  eq0(q.unitFiles(beforeRecap), 'the recap reads no unit file the other tabs already read')
  ok(q.unitFiles().filter(f => f === 'lessons-u8.json').length === 1 && !q.unitFiles().includes('recall-u8.json'), 'lessons-u8.json was read once for Learn, the Study guide and the recap; recall-u8.json not at all (' + q.unitFiles().join(' ') + ')')
  const beforeSession = q.reqs.length
  await open(q, '#review-go-u8'); await q.waitForSelector('.rv-card', { timeout: 15000 }); await q.idle()
  ok(JSON.stringify(q.unitFiles(beforeSession)) === JSON.stringify(['recall-u8.json']), 'a Unit 8 session then reads only its recall cards (' + q.unitFiles(beforeSession).join(' ') + ')')
  await q.context().close()

  // a recap opened directly reads only that unit's lessons
  const r = await seeded()
  await r.goto(URL + '#recap-8.3'); await ready(r); await r.waitForSelector('.rv-recap-body', { timeout: 10000 }); await r.idle()
  ok(JSON.stringify(r.unitFiles()) === JSON.stringify(['lessons-u8.json']), '#recap-8.3 opened directly reads only lessons-u8.json (' + r.unitFiles().join(' ') + ')')
  await r.context().close()

  // tricky items (forgotten 4 or more times) on the dashboard: one whose text needs its lesson reads that unit's files (and shows the
  // text); a tricky big picture needs no file, so nothing else is read
  const tdocs = JSON.parse(JSON.stringify(docs))
  const tSum = C.deriveTopic('1.1', lessons['1.1'], cards[1], false)[0]
  const tEq = topicList.map(t => C.deriveTopic(t.id, lessons[t.id] || null, cards[t.unit] || [], false).slice(0, 3).find(it => it.kind === 'eq' || it.kind === 'term')).find(it => it && it.unit !== 1)
  for (const it of [tSum, tEq]) tdocs['recall-u' + it.unit].s[it.id][7] = 5
  const tp = await seeded({ docs: tdocs })
  await tp.goto(URL + '#review'); await ready(tp); await tp.waitForSelector('#rv-tricky-h', { timeout: 10000 }); await tp.idle()
  const trickyText = await text(tp, '.rv-list .rv-tricky-text') + ' / ' + await tp.locator('.rv-tricky-text').nth(1).innerText()
  ok(tSum.kind === 'summary' && JSON.stringify(tp.unitFiles().sort()) === JSON.stringify(['lessons-u' + tEq.unit + '.json', 'recall-u' + tEq.unit + '.json']), 'tricky items: only the unit of the one whose text needs its lesson is read (unit ' + tEq.unit + ': ' + tp.unitFiles().join(' ') + ')')
  ok(/Big picture/.test(trickyText) && !/…$/.test(trickyText) && (await tp.locator('.rv-tricky-text').nth(1).innerText()).length > 12, 'and both show their text: ' + trickyText)
  await tp.context().close()

  // a lesson file that cannot be read the first time (a dropped connection): the session shows what it can, and the next page reads
  // the file again, so the counts are right again (they must not stay short for the rest of the visit)
  const down = {}
  const f = await seeded()
  await f.context().route(/\/data\/lessons-u(\d)\.json(\?.*)?$/, route => { const u = /lessons-u(\d)/.exec(route.request().url())[1]; if (!down[u]) { down[u] = 1; return route.fulfill({ status: 503, body: 'down' }) } return route.continue() })
  await f.goto(URL + '#review-go'); await ready(f); await f.waitForSelector('.rv-card', { timeout: 15000 }); await f.idle()
  ok(Object.keys(down).length > 0 && await f.locator('.rv-card').count() === 1, 'with lesson files failing, the session still shows a card (failed: units ' + Object.keys(down).join(', ') + ')')
  await open(f, '#review'); await f.waitForSelector('.rv-main h2'); await f.idle()
  ok((await text(f, '.rv-main h2')).startsWith(due + ' reviews due now'), 'the next page reads the failed files again and the counts are right: ' + await text(f, '.rv-main h2'))
  const reads = f.unitFiles().filter(x => /^lessons-u/.test(x))
  ok(Object.keys(down).every(u => reads.filter(x => x === 'lessons-u' + u + '.json').length === 2), 'each failed file was read again once (' + reads.join(' ') + ')')
  await f.context().close()
})
function eq0 (list, msg) { ok(!list.length, msg + (list.length ? ' (read ' + list.join(' ') + ')' : '')) }

ok(errors.length === 0, 'no console or page errors' + (errors.length ? ':\n' + errors.join('\n') : ''))
await browser.close()
console.log(fails ? fails + ' FAILED' : 'review: all checks passed')
process.exit(fails ? 1 : 0)
