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
  ok(await page.locator(`.rv-tstatus a[href="#review-go-${F1}"]`).count() === 1 && await page.locator(`.rv-tstatus a[href="#recap-${F1}"]`).count() === 1 && await page.locator(`.rv-tstatus a[href="#learn-${F1}"]`).count() === 1 && await page.locator(`.rv-tstatus a[href="#adaptive-${F1}"]`).count() === 1, 'Review now, Recap, Full lesson and Practise links')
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
  ok(await page.locator(`a[href="#learn-${F1}"]`).count() >= 1 && await page.locator(`a[href="#adaptive-${F1}"]`).count() >= 1, 'links: Full lesson, Practise')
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

ok(errors.length === 0, 'no console or page errors' + (errors.length ? ':\n' + errors.join('\n') : ''))
await browser.close()
console.log(fails ? fails + ' FAILED' : 'review: all checks passed')
process.exit(fails ? 1 : 0)
