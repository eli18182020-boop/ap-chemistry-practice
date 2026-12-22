// Browser checks for the Learn tab (site/learn.js, learn.css): the course map, a unit page, a full lesson with every part
// (Equations, explained included), step reveal, quick checks, progress that survives a reload, "Continue where you left off",
// links into and out of the tab, a topic whose lesson is not written yet, phone widths and dark mode.
// The checks never depend on how many lessons the writers have finished: tests/browser/learn-fixture.mjs serves two complete fixture
// lessons for topics 3.4 and 3.5 (adjacent, so previous / next is known) and hides any lesson of 3.6 ("Lesson coming soon").
// The fixture lessons have no quick lesson, so #learn-<topic> opens them as full lessons; a real topic is opened at #learn-<topic>-full.
// Quick lessons have their own suite: tests/browser/e2e-quick.mjs.
// Usage: serve site/ (node tests/browser/serve.mjs site <port>), then E2E_URL=http://127.0.0.1:<port>/ node tests/browser/e2e-learn.mjs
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
function watch(p, tag) {
  p.on('console', m => { if (m.type() === 'error') errors.push(tag + ' console: ' + m.text()) })
  p.on('pageerror', e => errors.push(tag + ' pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')))
}
/** A new page in its own context (empty storage) with the lesson fixture installed. opts: { width, height, dark, tag } */
async function fresh(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.width || 1280, height: opts.height || 900 }, colorScheme: opts.dark ? 'dark' : 'light' })
  await install(ctx, { fixtures: [F1, F2], soon: SOON })
  const p = await ctx.newPage()
  watch(p, opts.tag || 'page')
  return p
}
let page = null
const step = async (label, fn) => { try { await fn() } catch (e) { fails++; console.log('FAIL  ' + label + ': ' + String(e.message).split('\n')[0]); if (page) await page.screenshot({ path: SHOTS + 'fail-learn-' + label.replace(/\W+/g, '-') + '.png' }).catch(() => {}) } }
const ready = p => p.waitForFunction(() => window.App && App.S && App.S.ready, null, { timeout: 15000 })
async function open(p, hash, sel) { await p.evaluate(h => { location.hash = h }, hash); await p.waitForSelector(sel || 'main .learn .ln-content > :not(.ln-loading)', { timeout: 8000 }); await p.waitForTimeout(80) }
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const visible = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s)].filter(e => !e.closest('[hidden]') && e.getClientRects().length).length, sel)
const text = (p, sel) => p.locator(sel).first().innerText()

page = await fresh({ tag: 'desktop' })
await page.goto(URL + '#home')
await ready(page)
const info = await page.evaluate(a => ({ units: App.S.B.units.map(u => ({ unit: u.unit, name: u.name, weight: u.weight || '' })), u3: App.S.B.topics.filter(t => t.unit === 3).map(t => t.id),
  have: [a.F1, a.F2, a.SOON].every(t => App.S.B.topic[t]), note1: !!App.S.B.notes[a.F1], noteSoon: !!App.S.B.notes[a.SOON], name1: App.S.B.topic[a.F1].name }), { F1, F2, SOON })
ok(info.have && info.units.length === 9, 'the bank has the fixture topics and nine units')

await step('nav link', async () => {
  const links = await page.$$eval('.top-nav a', as => as.map(a => a.getAttribute('href')))
  ok(links[0] === '#home' && links[1] === '#learn', 'the header has “Learn” right after “Practice”')
  await page.locator('.top-nav a[href="#learn"]').click()
  await page.waitForSelector('.ln-units')
  const cur = await page.$$eval('.top-nav a[aria-current="page"]', as => as.map(a => a.getAttribute('href')))
  ok(JSON.stringify(cur) === '["#learn"]' && (await text(page, 'main h1')) === 'Learn the course, topic by topic', 'Learn opens the course map and is the current link')
  ok(await page.evaluate(() => document.activeElement && document.activeElement.tagName) === 'H1', 'focus moves to the page heading')
})

await step('course map', async () => {
  const units = await page.$$eval('.ln-unit', els => els.map(e => ({ u: +e.dataset.unit, h: e.querySelector('h2').textContent, meta: e.querySelector('.ln-unit-title .fine').textContent, prog: e.querySelector('.ln-unit-prog .ln-unit-count').textContent, status: (e.querySelector('.ln-unit-prog .trk-chip') || {}).textContent || '', open: e.querySelector('a.ln-unit-open').getAttribute('href') })))
  ok(units.length === 9 && units.every((u, i) => u.u === i + 1 && u.h === 'Unit ' + (i + 1) + ': ' + info.units[i].name), 'the map lists the nine units with their names')
  ok(units.every((u, i) => !info.units[i].weight || u.meta.indexOf('AP exam weight ' + info.units[i].weight) === 0), 'each unit shows its AP exam weight (' + units[2].meta + ')')
  ok(units.every(u => /^0 of \d+ topics learned$/.test(u.prog)) && units[2].prog === '0 of ' + info.u3.length + ' topics learned', 'each unit shows the course tracker\'s topics learned out of its topics (' + units[2].prog + ')')
  ok(units.every(u => u.status === 'Not started'), 'and its course-tracker status (' + units[0].status + ')')
  ok(units.every(u => u.open === '#learn-u' + u.u), 'each unit links to its unit page')
  ok(await page.locator('.ln-continue a.btn-primary').count() === 1, 'a Continue / Start button is shown')
  // expand Unit 3: topics with minutes, the fixture lessons and "coming soon"
  await page.locator('.ln-unit[data-unit="3"] summary').click()
  const rows = await page.$$eval('.ln-unit[data-unit="3"] .ln-unit-topics li', ls => ls.map(l => ({ t: l.dataset.topic, href: l.querySelector('a').getAttribute('href'), mins: (l.querySelector('.ln-mins') || {}).textContent || '', soon: !!l.querySelector('.ln-soon-chip'), slot: !!l.querySelector('.ln-status .ln-mark') })))
  const r1 = rows.find(r => r.t === F1), rs = rows.find(r => r.t === SOON)
  ok(rows.length === info.u3.length && rows.every(r => r.href === '#learn-' + r.t && r.slot), 'expanding Unit 3 lists its topics, each linking to its lesson with a status slot')
  ok(await page.locator('.ln-unit[data-unit="3"] .ln-unit-topics li .ln-status .trk-chip').count() === info.u3.length, 'each topic row has its course-tracker chip in the status slot')
  ok(r1 && r1.mins === '12 min' && rs && rs.soon, 'a written lesson shows its minutes; a topic without one says “coming soon”')
  await page.screenshot({ path: SHOTS + 'learn-map.png', fullPage: true })
})

await step('unit page', async () => {
  await page.locator('.ln-unit[data-unit="3"] a.ln-unit-open').click()
  await page.waitForSelector('.ln-tlist')
  ok((await text(page, 'main h1')) === 'Unit 3: ' + info.units[2].name, 'the unit page has the unit as its heading')
  ok(await page.locator('.ln-about h2').innerText() === 'About this unit', 'the unit page starts with the unit overview (or says it is on its way)')
  const cards = await page.$$eval('.ln-tcard', cs => cs.map(c => ({ t: c.dataset.topic, chip: [...c.querySelectorAll('.chip')].map(x => x.textContent).join('|'), hook: (c.querySelector('.ln-hook-sm') || {}).textContent || '', goals: c.querySelectorAll('.ln-goals-sm li').length, open: !!c.querySelector('a[href="#learn-' + c.dataset.topic + '"].btn'), slot: !!c.querySelector('.ln-status') })))
  const c1 = cards.find(c => c.t === F1), cs = cards.find(c => c.t === SOON)
  ok(cards.length === info.u3.length && cards.map(c => c.t).join() === info.u3.join() && cards.every(c => c.slot), 'every topic of the unit is listed in order, each with a status slot')
  ok(c1 && /12 min/.test(c1.chip) && /Fixture lesson 3\.4/.test(c1.hook) && c1.goals === 3 && c1.open, 'a topic card shows minutes, hook, goals and an “Open lesson” button')
  ok(cs && /Lesson coming soon/.test(cs.chip) && !cs.open, 'a topic without a lesson says “Lesson coming soon”')
  ok(await page.locator('.ln-tcard[data-topic="' + SOON + '"] a[href="#adaptive-' + SOON + '"]').count() === 1, 'it offers practice instead')
})

await step('lesson page sections', async () => {
  await page.locator('.ln-tcard[data-topic="' + F1 + '"] a.btn').click()
  await page.waitForSelector('.ln-main')
  ok(await page.evaluate(() => location.hash) === '#learn-' + F1, 'Open lesson goes to #learn-' + F1)
  const h1 = await text(page, 'main h1')
  ok(h1 === F1 + ' ' + info.name1, 'the lesson heading is the topic code and name (' + h1 + ')')
  const chips = await page.$$eval('.ln-hero .chip', cs => cs.filter(c => !c.hidden).map(c => c.textContent))
  ok(chips.some(c => /^Unit 3: /.test(c)) && chips.includes('about 12 min') && chips.includes('2 quick checks'), 'the lesson shows its unit, minutes and quick checks: ' + chips.join(' | '))
  ok(/why does a balloon shrink/.test(await text(page, '.ln-hook')), 'the hook is shown')
  ok(await page.locator('#ln-goals h2').innerText() === 'By the end you can' && await page.locator('#ln-goals li').count() === 3, '“By the end you can” lists the goals')
  const secs = await page.$$eval('.ln-sec > h2', hs => hs.map(x => x.textContent))
  ok(secs.join('|') === 'Particles in motion|Counting particles|Watch the units of Pgas|How the exam asks', 'the teaching sections are drawn in order')
  // headings are label fields: their <sub> is drawn as a subscript (never as visible tags), here and in "On this page"
  ok(await page.locator('#ln-s-3 > h2 sub').innerText() === 'gas' && await page.locator('.ln-toc a[data-target="ln-s-3"] sub').count() === 1, 'a heading with <sub> is drawn as a subscript in the section and in “On this page”')
  const kinds = await page.$$eval('.ln-callout', cs => cs.map(c => c.className.replace(/.*ln-callout-/, '') + ':' + c.querySelector('.ln-callout-h').textContent))
  ok(kinds.join() === 'key:Key idea,tip:Tip,warning:Watch out,exam:On the exam', 'callouts are styled and labelled by kind: ' + kinds.join(', '))
  ok(await page.locator('#ln-s-1 .fig table').count() === 1, 'section figures are drawn')
  const parts = await page.$$eval('main .ln-part > h2', hs => hs.map(x => x.textContent))
  const want = ['Equations, explained', 'Key terms', 'Worked examples', 'Common mistakes', 'Little things to remember', 'On the AP exam', 'Quick checks', 'Summary']
  ok(want.every(w => parts.includes(w)) && parts.indexOf('Equations, explained') > parts.indexOf('How the exam asks') && parts.indexOf('Equations, explained') < parts.indexOf('Key terms'), 'the lesson has every part in order, Equations explained after the sections')
  ok(await page.locator('.ln-terms dt').count() === 3 && await page.locator('.ln-terms dd').count() === 3, 'key terms are a definition list')
  ok(await page.locator('.ln-mistakes li .ln-wrong').count() === 3 && await page.locator('.ln-mistakes li .ln-right').count() === 3, 'common mistakes are wrong → right pairs')
  ok(await page.locator('.ln-details li').count() === 4 && await page.locator('.ln-summary li').count() === 3, 'little things and the summary are listed')
  const toc = await page.$$eval('.ln-toc a', as => as.map(a => a.textContent))
  ok(toc.includes('Equations, explained') && toc.includes('Quick checks') && toc[toc.length - 1] === 'Next steps', '“On this page” lists the parts')
  ok(await page.evaluate(() => document.querySelector('.ln-toc').open), '“On this page” is open on a wide screen')
  await page.locator('.ln-toc a', { hasText: 'Key terms' }).click()
  await page.waitForTimeout(150)
  ok(await page.evaluate(() => { const r = document.getElementById('ln-terms').getBoundingClientRect(); return r.top >= -2 && r.top < 200 }) && await page.evaluate(() => location.hash) === '#learn-' + F1, 'a jump link scrolls to its part without leaving the lesson')
})

await step('equations explained', async () => {
  ok(await page.locator('.ln-eqlist li').count() === 2, 'the compact list at the top names both equations')
  ok(await page.locator('.ln-eqc').count() === 2, 'one card per equation')
  const c = page.locator('#ln-eq-1')
  ok((await c.locator('h3').innerText()).includes('Ideal gas law') && (await c.locator('.ln-eq-big').innerText()) === 'PV = nRT', 'the card has the name and the equation shown large')
  const syms = await c.locator('.ln-symlist dt').allInnerTexts()
  ok(syms.join(' ') === 'P V n R T', 'what each symbol means is a symbol list: ' + syms.join(' '))
  ok(/Why it works/.test(await c.locator('.ln-eqwhy h4').innerText()) && /P ∝ nT\/V/.test(await c.locator('.ln-eqwhy').innerText()) && await c.locator('.ln-eqwhy .fig svg').count() === 1, '“Why it works” shows the derivation with its figure')
  ok(/moderate pressure/.test(await c.locator('.ln-eq-when').innerText()), '“When you can use it” is shown')
  ok(JSON.stringify(await c.locator('.ln-forms li').allInnerTexts()) === JSON.stringify(['n = PV/(RT)', 'T = PV/(nR)', 'V = nRT/P']), 'the rearranged forms are listed')
  const s1 = c.locator('.ln-setup').first()
  ok(await c.locator('.ln-setup').count() === 2 && /2\.50 L/.test(await s1.locator('.ln-su-sit').innerText()), '“Setups you might see” shows each situation')
  ok(!(await s1.locator('.ln-su-setup').isVisible()) && !(await s1.locator('.ln-su-result').isVisible()), 'the setup and result are hidden until asked for')
  const b = s1.locator('.ln-su-btn')
  ok((await b.innerText()) === 'Show the setup' && (await b.getAttribute('aria-expanded')) === 'false', 'the button reads “Show the setup”')
  await b.click()
  ok(await s1.locator('.ln-su-setup').isVisible() && /0\.950 atm/.test(await s1.locator('.ln-su-math').innerText()) && !(await s1.locator('.ln-su-result').isVisible()), 'it reveals the equation set up with the numbers first')
  ok((await b.innerText()) === 'Show the result' && (await b.getAttribute('aria-expanded')) === 'true', 'then offers the result')
  await b.press('Enter')
  ok(await s1.locator('.ln-su-result').isVisible() && /0\.0971 mol/.test(await s1.locator('.ln-su-result').innerText()) && !(await b.isVisible()), 'then the result (keyboard works)')
  ok(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('ln-su-result')), 'focus moves to the result when the button goes away')
  await s1.locator('.ln-su-hide').click()
  ok(!(await s1.locator('.ln-su-setup').isVisible()) && (await b.innerText()) === 'Show the setup', '“Hide” puts it back for another try')
  ok(await page.locator('#ln-eq-2 .ln-eq-meaning').count() === 1 && await page.locator('#ln-eq-2 .ln-symlist').count() === 0, 'a meaning that is not a symbol list is shown as written')
  await page.locator('.ln-eqlist a').nth(1).click(); await page.waitForTimeout(150)
  ok(await page.evaluate(() => { const r = document.getElementById('ln-eq-2').getBoundingClientRect(); return r.top >= -2 && r.top < 200 }), 'the compact list jumps to an equation card')
})

await step('step reveal', async () => {
  const ex = page.locator('#ln-ex-1')
  ok(await visible(page, '#ln-ex-1 .ln-step') === 0 && !(await ex.locator('.ln-answer').isVisible()) && /Try it first/.test(await ex.locator('.ln-try').innerText()), 'a worked example shows the problem and “Try it first”, no steps yet')
  await ex.getByRole('button', { name: 'Show next step' }).click()
  ok(await visible(page, '#ln-ex-1 .ln-step') === 1 && (await ex.locator('.ln-step-count').innerText()) === 'Step 1 of 3', '“Show next step” reveals one step at a time')
  await ex.getByRole('button', { name: 'Show next step' }).click()
  ok(await visible(page, '#ln-ex-1 .ln-step') === 2 && !(await ex.locator('.ln-answer').isVisible()), 'a second step, still no answer')
  await ex.getByRole('button', { name: 'Show all steps' }).click()
  ok(await visible(page, '#ln-ex-1 .ln-step') === 3 && /0\.812 mol/.test(await ex.locator('.ln-answer').innerText()), '“Show all steps” reveals the rest and the answer')
  await ex.getByRole('button', { name: 'Hide the solution' }).click()
  ok(await visible(page, '#ln-ex-1 .ln-step') === 0, '“Hide the solution” hides it again')
})

await step('quick checks', async () => {
  const q1 = page.locator('#ln-q-1'), q2 = page.locator('#ln-q-2')
  ok(/Answer the 2 quick checks/.test(await text(page, '.ln-score')), 'before answering, the score line invites the checks')
  await q1.locator('.choice').nth(0).click() // wrong
  const fb1 = q1.locator('.ln-fb')
  ok(await fb1.isVisible() && /is-wrong/.test(await fb1.getAttribute('class')) && /Not quite\. You chose A/.test(await fb1.innerText()) && /Halving would need/.test(await fb1.innerText()), 'a wrong choice gets immediate feedback with its own rationale')
  ok(/The answer is B\. Correct\. P is proportional/.test(await fb1.innerText()), 'and the correct answer with its rationale')
  ok(await q1.locator('.choice:disabled').count() === 3 && await q1.locator('.choice.is-right').count() === 1 && await q1.locator('.choice.is-wrong').count() === 1, 'the choices lock and mark right and wrong (with words, not colour alone)')
  ok(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('ln-fb')), 'focus moves to the feedback')
  await q1.getByRole('button', { name: 'Explain every choice' }).click()
  ok(await q1.locator('.ln-why').isVisible() && await q1.locator('.ln-why li').count() === 3, '“Explain every choice” shows the rationale of every choice')
  ok((await text(page, '.ln-score')) === '0 of 2 correct · 1 still to answer', 'the score line counts it: ' + await text(page, '.ln-score'))
  ok(!(await page.locator('.ln-learned-chip').isVisible()), 'not done yet with a check unanswered')
  await q2.locator('.choice').nth(1).focus(); await page.keyboard.press('Enter') // right, by keyboard
  ok(/is-right/.test(await q2.locator('.ln-fb').getAttribute('class')) && /^Right\./.test(await q2.locator('.ln-fb').innerText()), 'a right choice (chosen with the keyboard) says so')
  ok((await text(page, '.ln-score')) === '1 of 2 correct', 'the score line reads “1 of 2 correct”')
  ok(await page.locator('.ln-learned-chip').isVisible() && (await page.locator('.ln-end .btn-on, .ln-end [aria-pressed="true"]').count()) === 1, 'answering every quick check marks the lesson as done')
  const st = await page.evaluate(t => App.Learn.lessonState(t), F1)
  ok(st.done && st.opened && st.hasLesson && JSON.stringify(st.checks) === JSON.stringify({ right: 1, total: 2, answered: 2 }), 'App.Learn.lessonState reports it: ' + JSON.stringify(st))
  const all = await page.evaluate(() => App.Learn.allLessonStates())
  ok(Object.keys(all).length === 91 && all[F1].done && !all[F2].done, 'App.Learn.allLessonStates has every topic')
})

await step('progress persists across reload', async () => {
  await page.evaluate(() => App.Learn.flush()); await page.waitForTimeout(300)
  await page.reload(); await ready(page); await page.waitForSelector('.ln-main')
  ok(await page.locator('.ln-learned-chip').isVisible() && (await text(page, '.ln-score')) === '1 of 2 correct' && await page.locator('#ln-q-1 .ln-fb.is-wrong').isVisible(), 'after a reload the lesson is still done and the answers are still there')
  const trkWhy = await text(page, '.ln-hero .ln-track-why')
  ok((await page.locator('.ln-hero .trk-chip').getAttribute('title')) === 'Course tracker: Lesson read' && trkWhy === 'Course tracker: Lesson done, quick checks 1 of 2 · no practice yet', 'the lesson shows its tracker status near the title: ' + trkWhy)
  await open(page, 'learn', '.ln-units')
  ok(/\b1 lesson done\b/.test(await page.locator('.ln-unit[data-unit="3"] .ln-unit-title .fine').innerText()) && (await page.locator('.ln-unit[data-unit="3"] .ln-unit-count').innerText()) === '0 of ' + info.u3.length + ' topics learned', 'the course map counts the lesson as done (the topic is not learned without practice)')
  await page.locator('.ln-unit[data-unit="3"] summary').click()
  ok(await page.locator('.ln-unit[data-unit="3"] li[data-topic="' + F1 + '"] .ln-mark.is-done').count() === 1, 'and shows its check mark')
  // "Try the checks again" clears the answers but keeps the lesson-done mark
  await open(page, 'learn-' + F1, '.ln-main')
  await page.getByRole('button', { name: 'Try the checks again' }).click(); await page.waitForTimeout(150)
  ok(await page.locator('.ln-fb:not([hidden])').count() === 0 && await page.locator('.ln-learned-chip').isVisible(), '“Try the checks again” clears the answers and keeps the lesson-done mark')
})

await step('mark lesson as done and continue', async () => {
  const p = await fresh({ tag: 'continue' })
  page = p
  await p.goto(URL + '#learn'); await ready(p); await p.waitForSelector('.ln-continue')
  ok(/^Start with the first lesson/.test(await text(p, '#ln-cont-h')), 'with nothing opened the map offers the first lesson')
  await open(p, 'learn-' + F1, '.ln-main')
  await open(p, 'learn', '.ln-continue')
  ok((await text(p, '#ln-cont-h')) === 'Continue where you left off' && (await p.locator('.ln-continue a.btn-primary').getAttribute('href')) === '#learn-' + F1, 'after opening a lesson, Continue goes back to it while it is unfinished')
  await open(p, 'learn-' + F1, '.ln-main')
  const mark = p.getByRole('button', { name: 'Mark lesson as done' })
  await mark.click()
  ok((await mark.getAttribute('aria-pressed')) === 'true' && await p.locator('.ln-learned-chip').isVisible(), '“Mark lesson as done” marks it (aria-pressed)')
  await p.evaluate(() => App.Learn.flush()); await p.waitForTimeout(300)
  await p.reload(); await ready(p); await p.waitForSelector('.ln-main')
  ok((await p.getByRole('button', { name: 'Mark lesson as done' }).getAttribute('aria-pressed')) === 'true', 'the mark survives a reload')
  await open(p, 'learn', '.ln-continue')
  ok((await p.locator('.ln-continue a.btn-primary').getAttribute('href')) === '#learn-' + F2, 'once done, Continue goes to the next unfinished lesson (' + F2 + ')')
  await p.locator('.ln-continue a.btn-primary').click(); await p.waitForSelector('.ln-main')
  ok((await text(p, 'main h1')).indexOf(F2) === 0, 'the Continue button opens it')
  ok(await p.locator('.ln-builds a[href="#learn-' + F1 + '"]').count() === 1, '“Builds on” links to the earlier lesson')
  await open(p, 'learn-' + F1, '.ln-main')
  await p.getByRole('button', { name: 'Mark lesson as done' }).click()
  ok((await p.getByRole('button', { name: 'Mark lesson as done' }).getAttribute('aria-pressed')) === 'false', 'pressing it again un-marks the lesson')
  await p.context().close()
  page = await fresh({ tag: 'desktop2' })
  await page.goto(URL + '#learn-' + F1); await ready(page); await page.waitForSelector('.ln-main')
})

await step('links out of a lesson', async () => {
  ok(await page.locator('.ln-end a[href="#adaptive-' + F1 + '"]').count() === 1, '“Practise this topic” links to #adaptive-' + F1)
  ok(await page.locator('.ln-end a[href="#guide-' + F1 + '"]').count() === 1, '“Study guide” links to #guide-' + F1)
  ok(await page.locator('.ln-end a[href="#recap-' + F1 + '"]').count() === 1 && /Recap \(2 min\)/.test(await page.locator('.ln-end a[href="#recap-' + F1 + '"]').innerText()), '“Recap (2 min)” links to #recap-' + F1)
  ok(await page.locator('.ln-end a[href="#review-' + F1 + '"]').count() === 1, '“Review this topic” links to #review-' + F1)
  ok(await page.locator('.ln-end .ln-rv-end').count() === 1, 'the end card has a line about the Daily review')
  if (info.note1) {
    await page.locator('.ln-end').getByRole('button', { name: /Review card/ }).click()
    await page.waitForSelector('.dlg')
    ok((await page.locator('.dlg h2').innerText()).indexOf(F1) === 0, '“Review card” opens the topic’s review card')
    const full = page.locator('.dlg a[href="#learn-' + F1 + '"]')
    ok(await full.count() === 1 && (await full.locator('span').first().innerText()) === 'Lesson', 'the review card links to the lesson')
    await page.keyboard.press('Escape')
  } else ok(true, 'no review card for ' + F1 + ' (skipped)')
  const next = page.locator('.ln-pager-lesson a[rel="next"]')
  ok((await next.getAttribute('href')) === '#learn-' + F2 && /3\.5/.test(await next.innerText()), 'the next lesson is named and linked')
  ok(await page.locator('.ln-pager-lesson a[href="#learn-u3"]').count() === 1, 'the unit page is linked between them')
  await next.click(); await page.waitForSelector('.ln-main'); await page.waitForTimeout(100)
  ok((await text(page, 'main h1')).indexOf(F2) === 0 && (await page.locator('.ln-pager-lesson a[rel="prev"]').getAttribute('href')) === '#learn-' + F1, 'next opens ' + F2 + ', whose previous lesson is ' + F1)
  await page.locator('.ln-end a[href="#adaptive-' + F2 + '"]').click(); await page.waitForTimeout(250)
  ok(await page.evaluate(() => App.S.view) === 'adaptive' && await page.evaluate(() => App.S.arg.topic) === F2, 'the practice link opens Adaptive on that topic')
})

await step('routes for a topic without a lesson and unknown ids', async () => {
  const parse = await page.evaluate(a => [App.parseHash('learn'), App.parseHash('learn-u3'), App.parseHash('learn-' + a), App.parseHash('learn-zz'), App.parseHash('learn-u12')], SOON)
  ok(JSON.stringify(parse) === JSON.stringify([{ name: 'learn', arg: {} }, { name: 'learn', arg: { unit: 3 } }, { name: 'learn', arg: { topic: SOON } }, { name: 'learn', arg: { unknown: 'zz' } }, { name: 'learn', arg: { unknown: 'u12' } }]), 'App.parseHash reads #learn, #learn-u<N>, #learn-<topic> and unknown ids')
  await open(page, 'learn-' + SOON, '.ln-soon')
  ok((await text(page, 'main h1')).indexOf(SOON) === 0 && (await text(page, '#ln-soon-h')) === 'Lesson coming soon', 'a topic without a lesson opens with its name and “Lesson coming soon”')
  ok(await page.locator('.ln-soon a[href="#adaptive-' + SOON + '"]').count() === 1 && await page.locator('.ln-soon a[href="#guide-' + SOON + '"]').count() === 1, 'it links to practice and the study guide')
  ok(await page.locator('.ln-soon a[href="#review-' + SOON + '"]').count() === 1, 'and to the topic in the Daily review')
  ok(!info.noteSoon || await page.locator('.ln-soon').getByRole('button', { name: /Review card/ }).count() === 1, 'and to its review card')
  ok(await page.locator('.ln-pager-lesson a[rel="prev"]').count() === 1, 'and to the lessons around it')
  ok(JSON.stringify(await page.$$eval('.top-nav a[aria-current="page"]', as => as.map(a => a.getAttribute('href')))) === '["#learn"]', 'Learn stays the current link')
  await open(page, 'learn-9.99', '.ln-units')
  ok(/no unit or topic called “9\.99”/.test(await text(page, '.ln-unknown')), 'an unknown topic opens the map and says so')
  await open(page, 'learn-u12', '.ln-units')
  ok(/“u12”/.test(await text(page, '.ln-unknown')), 'an unknown unit too')
})

await step('links into the tab', async () => {
  await open(page, 'topics', 'main .topic')
  ok(await page.locator('main a[href="#learn-u3"]').count() === 1, 'Topics: each unit links to its Learn page')
  const d = page.locator('details.topic#topic-' + F1.replace('.', '-'))
  await d.locator('summary').click(); await page.waitForTimeout(100)
  ok(await d.locator('a[href="#learn-' + F1 + '"]').count() === 1, 'Topics: an open topic links to its lesson')
  await page.evaluate(() => {
    for (let i = 0; i < 4; i++) { const it = Engine.pickOne(App.S.state, { topic: '1.1' }); if (it) App.recordOne(it, (Engine.keyPos(it) + 1) % 4, 20) }
  })
  await open(page, 'overview', 'main .page.overview')
  await page.waitForSelector('.ov-weak', { timeout: 5000 })
  ok(await page.locator('.ov-weak a[href="#learn-1.1"]').count() === 1 && /Learn it/.test(await page.locator('.ov-weak a[href="#learn-1.1"]').innerText()), 'Results: a weak topic has a “Learn it” link')
})

await step('390 px and 320 px', async () => {
  for (const w of [390, 320]) {
    const p = await fresh({ width: w, height: 800, tag: 'w' + w })
    await p.goto(URL + '#learn'); await ready(p); await p.waitForSelector('.ln-units')
    await p.locator('.ln-unit[data-unit="3"] summary').click()
    ok(await overflow(p) <= 0, w + 'px: the course map has no sideways scroll')
    await open(p, 'learn-u3', '.ln-tlist')
    ok(await overflow(p) <= 0, w + 'px: the unit page has no sideways scroll')
    await open(p, 'learn-' + F1, '.ln-main')
    ok(await p.evaluate(() => !document.querySelector('.ln-toc').open), w + 'px: “On this page” starts folded')
    await p.evaluate(() => { document.querySelectorAll('.ln-su-btn').forEach(b => { b.click(); b.click() }); document.querySelectorAll('.ln-ex button').forEach(b => { if (/all steps/.test(b.textContent)) b.click() }); document.querySelectorAll('.ln-check .choice:first-child').forEach(b => b.click()); document.querySelectorAll('.ln-check-acts button').forEach(b => b.click()) })
    await p.waitForTimeout(150)
    ok(await overflow(p) <= 0, w + 'px: a lesson with every step, setup and rationale open has no sideways scroll (' + await overflow(p) + ')')
    if (w === 390) await p.screenshot({ path: SHOTS + 'learn-lesson-390.png', fullPage: true })
    await open(p, 'learn-' + SOON, '.ln-soon')
    ok(await overflow(p) <= 0, w + 'px: the coming-soon page has no sideways scroll')
    await p.context().close()
  }
})

await step('real lessons render', async () => {
  // whatever lessons the writers have finished: each opens at its full address (with or without a quick lesson), draws one section per heading in the index, and has no sideways scroll at 390 px
  const p = await fresh({ width: 390, height: 800, tag: 'real' })
  await p.goto(URL + '#learn'); await ready(p); await p.waitForSelector('.ln-units')
  const idx = await p.evaluate(() => App.Learn.loadIndex().then(i => i.lessons.map(l => ({ t: l.topic, n: l.sections.length }))))
  const real = idx.filter(l => l.t !== F1 && l.t !== F2).slice(0, 6)
  for (const l of real) {
    await open(p, 'learn-' + l.t + '-full', '.ln-main, .ln-soon')
    const n = await p.locator('.ln-sec').count(), o = await overflow(p)
    ok(n === l.n && o <= 0, 'lesson ' + l.t + ': ' + n + ' sections as in the index, no sideways scroll at 390 px (' + o + ')')
  }
  if (!real.length) ok(true, 'no written lessons yet besides the fixture (skipped)')
  await p.context().close()
})

await step('dark mode', async () => {
  const p = await fresh({ dark: true, tag: 'dark' })
  await p.goto(URL + '#learn-' + F1); await ready(p); await p.waitForSelector('.ln-main')
  const c = await p.evaluate(() => {
    const lum = s => { const m = s.match(/\d+(\.\d+)?/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255 }
    return { body: lum(getComputedStyle(document.body).backgroundColor), ink: lum(getComputedStyle(document.querySelector('.ln-body')).color), why: lum(getComputedStyle(document.querySelector('.ln-eqwhy')).backgroundColor), card: lum(getComputedStyle(document.querySelector('.ln-eqc')).backgroundColor), eq: lum(getComputedStyle(document.querySelector('.ln-eq-big')).color) }
  })
  ok(c.body < 0.15 && c.card < 0.2 && c.why < 0.3 && c.ink > 0.7 && c.eq > 0.7, 'dark mode: dark surfaces with light text in the lesson and equation cards ' + JSON.stringify(c))
  await p.screenshot({ path: SHOTS + 'learn-lesson-dark.png', fullPage: false })
  await open(p, 'learn', '.ln-units')
  ok(await p.evaluate(() => { const m = getComputedStyle(document.querySelector('.ln-unit')).backgroundColor.match(/\d+/g).map(Number); return m[0] < 60 && m[1] < 60 && m[2] < 60 }), 'dark mode: the course map cards are dark')
  await p.context().close()
})

console.log(errors.length ? '\nERRORS:\n' + [...new Set(errors)].join('\n') : '\nno console or page errors')
console.log(fails ? fails + ' check(s) FAILED' : 'All Learn checks passed.')
await browser.close()
process.exit(fails || errors.length ? 1 : 0)
