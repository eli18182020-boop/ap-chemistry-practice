// Browser checks for the course tracker (site/track.js, track.css): the empty state, progress seeded through the app's own
// functions and store (practice answers with App.recordOne, a finished lesson in the "learn" document), the Progress tab's
// section, the Course tracker view (#tracker) with units that open to their topics, the Topics view's chips, the Learn tab
// (course map, unit page, lesson title), the results page's "Tracker" note after a finished quiz, 390 and 320 px and dark mode.
// Lessons come from tests/browser/learn-fixture.mjs (3.4 and 3.5), so the checks never depend on how many lessons are written.
// Usage: serve site/ (node tests/browser/serve.mjs site <port>), then E2E_URL=http://127.0.0.1:<port>/ node tests/browser/e2e-track.mjs
// SHOTS=<folder> keeps the screenshots.
import { createRequire } from 'module'
import fs from 'node:fs'
import { install } from './learn-fixture.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const URL = process.env.E2E_URL || process.argv[2] || 'http://127.0.0.1:8765/', SHOTS = (process.env.SHOTS || (process.env.TMPDIR || '/tmp') + '/apchem-shots') + '/'
fs.mkdirSync(SHOTS, { recursive: true })
const F1 = '3.4', F2 = '3.5', SOON = '3.6'
const errors = []
let fails = 0
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL  ' + m) } else console.log('ok    ' + m) }
const browser = await chromium.launch()
function watch (p, tag) {
  p.on('console', m => { if (m.type() === 'error') errors.push(tag + ' console: ' + m.text()) })
  p.on('pageerror', e => errors.push(tag + ' pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')))
}
let ctx = null, page = null
async function fresh (opts = {}) {
  ctx = await browser.newContext({ viewport: { width: opts.width || 1200, height: opts.height || 900 }, colorScheme: opts.dark ? 'dark' : 'light' })
  await install(ctx, { fixtures: [F1, F2], soon: SOON })
  const p = await ctx.newPage()
  watch(p, opts.tag || 'page')
  return p
}
const step = async (label, fn) => { try { await fn() } catch (e) { fails++; console.log('FAIL  ' + label + ': ' + String(e.message).split('\n')[0]); if (page) await page.screenshot({ path: SHOTS + 'fail-track-' + label.replace(/\W+/g, '-') + '.png' }).catch(() => {}) } }
const ready = p => p.waitForFunction(() => window.App && App.S && App.S.ready, null, { timeout: 15000 })
async function open (p, hash, sel) { await p.evaluate(h => { location.hash = h }, hash); await p.waitForSelector(sel, { timeout: 8000 }); await p.waitForTimeout(120) }
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const text = (p, sel) => p.locator(sel).first().innerText()

page = await fresh({ tag: 'desktop' })
await page.goto(URL + '#home')
await ready(page)
const info = await page.evaluate(() => ({ units: App.S.B.units.map(u => ({ unit: u.unit, n: App.S.B.topics.filter(t => t.unit === u.unit).length })), topics: App.S.B.topics.length,
  u1: App.S.B.topics.filter(t => t.unit === 1).map(t => t.id), u6: App.S.B.topics.filter(t => t.unit === 6).map(t => t.id), hasTrack: !!(App.Track && App.Track.topic && App.Track.unit && App.Track.course) }))
const N = info.units.length

await step('empty state', async () => {
  ok(info.hasTrack, 'App.Track is loaded')
  await open(page, 'history', '#h-trk')
  ok((await text(page, '.trk-card .trk-summary')) === 'You have learned 0 of ' + N + ' units and 0 of ' + info.topics + ' topics.', 'the Progress tab starts with the tracker: ' + await text(page, '.trk-card .trk-summary'))
  ok(/none yet/.test(await text(page, '.trk-card .trk-learned-units')), 'no unit learned yet')
  ok(await page.locator('.trk-card a[href="#tracker"]').count() >= 1, 'it links to the Course tracker')
  await page.locator('.trk-card a.btn[href="#tracker"]').click()
  await page.waitForSelector('.trk-units')
  ok((await text(page, 'main h1')) === 'Course tracker' && await page.evaluate(() => document.activeElement && document.activeElement.tagName) === 'H1', 'the Course tracker opens with focus on its heading')
  const cur = await page.$$eval('.top-nav a[aria-current="page"]', as => as.map(a => a.getAttribute('href')))
  ok(JSON.stringify(cur) === '["#history"]', 'the Progress link stays current')
  const units = await page.$$eval('.trk-unit', els => els.map(e => ({ u: +e.dataset.unit, st: e.dataset.status, chip: e.querySelector('.trk-chip').textContent })))
  ok(units.length === N && units.every(u => u.st === 'new' && u.chip === 'Not started'), 'all ' + N + ' units are listed, not started')
  ok(await page.locator('.trk-rules summary').innerText() === 'How this is worked out', 'the rules note is there')
  await page.locator('.trk-rules summary').click()
  ok(/at least 4 practice answers with at least 80%/.test(await text(page, '.trk-rules')) && /left blank do not count/.test(await text(page, '.trk-rules')), 'it explains the rules, blanks included')
})

// seed: every Unit 1 topic answered right 4 times (learned), 2.1 twice (practising), 6.x all but one learned and the last at 3 of 3,
// and the fixture lesson 3.4 finished with both quick checks right plus 2 right answers on 3.4 (the lesson route)
await step('seed progress', async () => {
  const r = await page.evaluate(async a => {
    function right (topic, n) {
      for (let i = 0; i < n; i++) {
        const it = Engine.pickOne(App.S.state, { topic, allowSets: false, allowGen: true, seed: 100 + i * 7 })
        if (!it) return false
        App.recordOne(it, Engine.keyPos(it))
      }
      return true
    }
    const okAll = a.u1.every(t => right(t, 4)) && right('2.1', 2) && right(a.F1, 2)
    const six = a.u6.filter(t => Engine.hasContent(t)), need = Math.ceil(a.u6.length * 0.8)
    six.slice(0, need - 1).forEach(t => right(t, 4))
    right(six[need - 1], 3)
    await App.Track.load()
    const prog = App.Learn.progress()
    prog.done[a.F1] = Date.now(); prog.opened[a.F1] = Date.now(); prog.checks[a.F1] = { a: [1, 1], r: [true, true], at: Date.now() }
    prog.opened['2.2'] = Date.now()
    Store.save('learn', prog)
    App.saveState()
    Store.flushAll()
    return { okAll, six: six.length, target: six[need - 1] }
  }, { u1: info.u1, u6: info.u6, F1 })
  ok(r.okAll && r.six >= Math.ceil(info.u6.length * 0.8), 'answers recorded through App.recordOne, lesson progress through the store')
  info.target6 = r.target
  await page.waitForTimeout(400)
  await page.reload(); await ready(page)
})

await step('course tracker view', async () => {
  await open(page, 'tracker', '.trk-units')
  await page.waitForTimeout(200)
  const learnedTopics = info.u1.length + Math.ceil(info.u6.length * 0.8) - 1 + 1 // Unit 1, the 6.x topics, and 3.4 by the lesson route
  const sum = await text(page, '.trk-summary-big')
  ok(sum === 'You have learned 1 of ' + N + ' units and ' + learnedTopics + ' of ' + info.topics + ' topics.', 'the summary line: ' + sum)
  ok(/Unit 1 \(/.test(await text(page, '.trk-learned-units')), 'Unit 1 is in the list of learned units')
  const st = await page.$$eval('.trk-unit', els => els.map(e => e.dataset.status))
  ok(st[0] === 'learned' && st[1] === 'started' && st[2] === 'started' && st[5] === 'started' && st[3] === 'new', 'unit statuses: ' + st.join(','))
  ok((await text(page, '.trk-unit[data-unit="1"] .trk-count')) === info.u1.length + ' of ' + info.u1.length + ' learned', 'Unit 1 shows all its topics learned')
  // open Unit 2: topics with chips, why lines and links
  await page.locator('.trk-unit[data-unit="2"] > summary').click()
  await page.waitForSelector('.trk-unit[data-unit="2"] .trk-topic')
  const t21 = page.locator('.trk-topic[data-topic="2.1"]')
  ok((await t21.getAttribute('data-status')) === 'practising' && (await t21.locator('.trk-chip').innerText()) === 'Practising', '2.1 is practising')
  ok((await t21.locator('.trk-why').innerText()) === '2 of 2 right · 2 more answers needed', '2.1 says why: ' + await t21.locator('.trk-why').innerText())
  ok((await page.locator('.trk-topic[data-topic="2.2"] .trk-why').innerText()) === 'Lesson opened, not finished', 'an opened lesson shows in the why line')
  ok(await t21.locator('a[href="#learn-2.1"]').count() === 1 && await t21.locator('a[href="#adaptive-2.1"]').count() === 1, 'Learn it and Practise it links')
  ok(await t21.locator('a[href="#review-2.1"]').count() === 1, 'Review it links to the topic in the Daily review')
  await t21.locator('.rv-mem:not([hidden])').waitFor({ timeout: 5000 })
  ok(/Daily review|Review:|In review/.test(await t21.locator('.rv-mem').innerText()), 'the row says where the topic stands in the Daily review (' + await t21.locator('.rv-mem').innerText() + ')')
  const facts = await page.locator('.trk-unit[data-unit="2"] .trk-facts').innerText()
  ok(/Lessons finished: 0 of/.test(facts) && /Unit quizzes: none yet/.test(facts) && /Practice tests: none answered yet/.test(facts), 'unit facts: lessons, quizzes, practice tests')
  if (await page.locator('.trk-topic[data-topic="2.1"] button').count()) {
    await t21.locator('button').click()
    await page.waitForSelector('.layer, [role="dialog"]', { timeout: 4000 })
    ok(true, 'Review card opens')
    await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  }
  // Unit 3: the lesson route
  await page.locator('.trk-unit[data-unit="3"] > summary').click()
  const t34 = page.locator('.trk-topic[data-topic="' + F1 + '"]')
  await t34.waitFor()
  ok((await t34.getAttribute('data-status')) === 'learned' && (await t34.locator('.trk-why').innerText()) === 'Lesson done, quick checks 2 of 2 · 2 of 2 right', F1 + ' is learned by its lesson and 2 right answers: ' + await t34.locator('.trk-why').innerText())
  // keyboard: a unit opens with Enter
  await page.locator('.trk-unit[data-unit="4"] > summary').focus(); await page.keyboard.press('Enter')
  await page.locator('.trk-unit[data-unit="4"] .trk-topic').first().waitFor({ timeout: 4000 }) // topics are drawn on the toggle event
  ok(await page.locator('.trk-unit[data-unit="4"]').evaluate(d => d.open) && await page.locator('.trk-unit[data-unit="4"] .trk-topic').count() === info.units[3].n, 'a unit opens from the keyboard and lists every topic')
  await page.screenshot({ path: SHOTS + 'track-1200-light.png', fullPage: true })
})

await step('progress tab section', async () => {
  await open(page, 'history', '#h-trk')
  ok(/^You have learned 1 of/.test(await text(page, '.trk-card .trk-summary')), 'the Progress tab shows the same summary')
  const rows = await page.$$eval('.trk-card .bars tr', trs => trs.map(t => t.querySelector('.val').textContent))
  ok(rows.length === N && /^8\/8|^\d+\/\d+/.test(rows[0]) && /Learned/.test(rows[0]), 'a bar per unit with topics learned and the status: ' + rows[0])
})

await step('topics view chips', async () => {
  await open(page, 'topics', '.topic')
  const chips = await page.$$eval('.topic', ds => ds.map(d => ({ id: d.id, chip: (d.querySelector('.trk-chip') || {}).textContent || '', level: d.querySelectorAll('summary > .chip:not(.trk-chip)').length })))
  ok(chips.length === info.topics && chips.every(c => c.chip), 'every topic has a tracker chip (' + chips.length + ')')
  ok(chips.every(c => c.level === 1), 'the practice-level chip is still there beside it')
  ok(/Course tracker: Learned$/.test(await page.locator('#topic-1-1 .trk-chip').innerText()) || (await page.locator('#topic-1-1 .trk-chip').getAttribute('title')).indexOf('Course tracker: Learned') === 0, '1.1 shows Learned')
  ok((await page.locator('#topic-2-1 .trk-chip').getAttribute('data-status')) === 'practising', '2.1 shows Practising')
})

await step('learn tab', async () => {
  await open(page, 'learn', '.ln-units')
  ok((await text(page, '.ln-unit[data-unit="1"] .trk-chip')) === 'Learned' && (await text(page, '.ln-unit[data-unit="1"] .ln-unit-count')) === info.u1.length + ' of ' + info.u1.length + ' topics learned', 'course map: Unit 1 learned, all its topics')
  ok((await text(page, '.ln-unit[data-unit="2"] .trk-chip')) === 'In progress', 'course map: Unit 2 in progress')
  ok(/^You have learned 1 of/.test(await text(page, '.ln-overall')), 'the map starts with the tracker summary')
  await open(page, 'learn-u2', '.ln-tlist')
  ok((await text(page, '.ln-tcard[data-topic="2.1"] .ln-track-why')) === 'Course tracker: 2 of 2 right · 2 more answers needed', 'unit page: a topic shows its why line')
  ok((await page.locator('.ln-tcard[data-topic="2.1"] .ln-status .trk-chip').getAttribute('data-status')) === 'practising', 'unit page: and its chip')
  ok(/^Course tracker: /.test(await text(page, '.ln-content > .ln-track-why')), 'unit page: the unit\'s status line')
  await open(page, 'learn-' + F1, '.ln-main')
  ok((await page.locator('.ln-hero .trk-chip').getAttribute('data-status')) === 'learned' && /^Course tracker: Lesson done/.test(await text(page, '.ln-hero .ln-track-why')), 'lesson page: the status near the title')
})

await step('results tracker note', async () => {
  // a topic quiz on the 6.x topic that is one answer short: answering it all right makes the topic and Unit 6 learned
  await page.evaluate(t => { App.start(App.topicConfig(t)) }, info.target6)
  await page.waitForFunction(() => App.S.session && location.hash === '#exam')
  await page.evaluate(() => { const s = App.S.session; s.items.forEach((it, i) => { s.answers[i] = Engine.keyPos(it) }); App.finish() })
  await page.waitForSelector('.trk-gain')
  const note = await text(page, '.trk-gain')
  ok(note.indexOf(info.target6) >= 0 && /Unit 6 is now learned\./.test(note), 'the results page names the topic and the unit that became learned: ' + note)
  ok(await page.locator('.trk-gain a[href="#tracker"]').count() === 1, 'and links to the tracker')
  // a second attempt that changes nothing has no note
  await page.evaluate(() => { App.start(App.topicConfig('1.1')) })
  await page.waitForFunction(() => App.S.session && location.hash === '#exam')
  await page.evaluate(() => { const s = App.S.session; s.items.forEach((it, i) => { s.answers[i] = Engine.keyPos(it) }); App.finish() })
  await page.waitForSelector('#h-weak, #h-next2')
  ok(await page.locator('.trk-gain').count() === 0, 'an attempt that makes nothing newly learned shows no tracker note')
  const c = await page.evaluate(() => App.Track.course().learnedUnits)
  ok(JSON.stringify(c) === '[1,6]', 'the tracker now has Units 1 and 6 learned: ' + JSON.stringify(c))
})

await step('phone widths and dark mode', async () => {
  const state = await ctx.storageState()
  for (const [w, dark] of [[390, false], [390, true], [320, false], [1200, true]]) {
    const c2 = await browser.newContext({ viewport: { width: w, height: 860 }, colorScheme: dark ? 'dark' : 'light', storageState: state })
    await install(c2, { fixtures: [F1, F2], soon: SOON })
    const p = await c2.newPage(); watch(p, w + (dark ? '-dark' : ''))
    await p.goto(URL + '#tracker'); await ready(p); await p.waitForSelector('.trk-units')
    await p.locator('.trk-unit[data-unit="2"] > summary').click(); await p.waitForTimeout(200)
    ok(await overflow(p) <= 0, w + ' px' + (dark ? ' dark' : '') + ': the tracker fits (no sideways scroll)')
    await p.screenshot({ path: SHOTS + 'track-' + w + '-' + (dark ? 'dark' : 'light') + '.png', fullPage: true })
    if (dark) {
      const bg = await p.evaluate(() => getComputedStyle(document.querySelector('.trk-unit')).backgroundColor)
      ok(bg !== 'rgb(255, 255, 255)', 'dark mode: the unit cards are dark (' + bg + ')')
    }
    if (w !== 1200) {
      for (const [hash, sel] of [['history', '#h-trk'], ['topics', '.topic'], ['learn', '.ln-units'], ['learn-u2', '.ln-tlist'], ['learn-' + F1, '.ln-main']]) {
        await open(p, hash, sel)
        ok(await overflow(p) <= 0, w + ' px: #' + hash + ' fits')
        if (w === 390 && !dark) await p.screenshot({ path: SHOTS + 'track-' + hash + '-390.png', fullPage: false })
      }
    }
    await c2.close()
  }
})

await ctx.close()
await browser.close()
if (errors.length) { fails += errors.length; console.log('FAIL  console or page errors:\n' + errors.join('\n')) } else console.log('ok    no console or page errors')
console.log(fails ? fails + ' track check(s) FAILED' : 'All tracker checks passed.')
process.exit(fails ? 1 : 0)
