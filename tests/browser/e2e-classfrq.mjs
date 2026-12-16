// Browser checks for the Class-style FRQ final (preset 'classfrq'): the Practice home card, a free-response-only test in exam
// mode and in study mode (start, the exam bar, moving between questions, self-scoring, finishing), the results page, the
// Progress list, the Results tab and the resume card. Works with any number of class-style questions in the bank.
// Usage: serve site/ (node tests/browser/serve.mjs site <port>), then E2E_URL=http://127.0.0.1:<port>/ node tests/browser/e2e-classfrq.mjs
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const url = process.argv[2] || process.env.E2E_URL || 'http://127.0.0.1:8765/', SHOTS = (process.env.SHOTS || (process.env.TMPDIR || '/tmp') + '/apchem-shots') + '/'
await import('node:fs').then(fs => fs.mkdirSync(SHOTS, { recursive: true }))
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const errs = []
page.on('pageerror', e => errs.push('pageerror ' + e.message))
page.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text()) })
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
const step = async (label, fn) => { try { await fn() } catch (e) { fails++; console.log('FAIL ' + label + ': ' + String(e.message).split('\n')[0]); await page.screenshot({ path: SHOTS + 'fail-classfrq-' + label.replace(/\W+/g, '-') + '.png' }).catch(() => {}) } }
const btn = name => page.getByRole('button', { name, exact: true })
const card = () => page.locator('article.preset', { has: page.locator('h3', { hasText: /^Class-style FRQ final$/ }) }) // by its heading, whatever the other cards say
const home = async () => { await page.evaluate(() => { location.hash = 'home' }); await page.waitForSelector('article.preset') }
const session = () => page.evaluate(() => { const s = App.S.session; return s && { kind: s.kind, items: s.items.length, frqs: s.frqs.slice(), units: s.frqs.map(id => App.S.B.frq[id].unit), stage: s.stage, timed: s.timed, mode: s.mode } })
const INSANE = /NaN|undefined|Infinity|\b0 of 0\b|\b0 \/ 0\b|\b0\/0\b/
const sane = text => { const m = INSANE.exec(text); if (m) console.log('     (found "' + m[0] + '" in: …' + text.slice(Math.max(0, m.index - 80), m.index + 40).replace(/\s+/g, ' ') + '…)'); return !m }
const confirmIfAsked = async () => { await page.waitForTimeout(250); const d = page.locator('.dlg button.btn-primary'); if (await d.count()) await d.first().click() }

await page.goto(url + '#home')
await page.waitForFunction(() => window.App && App.S && App.S.ready, null, { timeout: 15000 })
await page.waitForSelector('text=Class-style FRQ final')

await step('home card', async () => {
  ok(await card().count() === 1, 'the Class-style FRQ final card is on the Practice home')
  // in the "In your teacher's format" group with the other class-style cards (however many there are), after the Class-style test
  const order = await page.$$eval('[aria-labelledby="h-teacher"] article.preset h3', hs => hs.map(x => x.textContent.trim()))
  ok(order.includes('Class-style test') && order.indexOf('Class-style FRQ final') > order.indexOf('Class-style test') && order.every(t => /^Class-style /.test(t)), 'it sits with the Class-style test card in the teacher-format group: ' + order.join(' | '))
  await page.getByRole('radio', { name: 'Exam mode' }).click(); await page.waitForTimeout(150)
  let txt = await card().innerText()
  ok(/8 free-response/.test(txt) && /Units 1–6/.test(txt) && /1 h 40 min/.test(txt), 'exam mode: 8 free-response, Units 1–6, about 1 h 40 min')
  ok(/semester FRQ review/.test(txt) && /show all work/i.test(txt) && !/multiple-choice/.test(txt), 'the blurb describes the teacher\'s FRQ review format and no multiple choice')
  await page.getByRole('radio', { name: 'Study mode' }).click(); await page.waitForTimeout(150)
  txt = await card().innerText()
  ok(/untimed/.test(txt), 'study mode: the card says untimed')
  await page.screenshot({ path: SHOTS + 'classfrq-card.png' })
})

// ---- exam mode: start, intro, Different questions, the bar, moving, typing, scoring, results ----
await step('exam mode', async () => {
  await page.getByRole('radio', { name: 'Exam mode' }).click(); await page.waitForTimeout(150)
  await card().getByRole('button', { name: 'Start' }).click()
  await page.waitForSelector('text=Begin')
  let s = await session()
  const body = await page.locator('main').innerText()
  ok(s && s.kind === 'classfrq' && s.items === 0 && s.frqs.length === 8 && s.timed && s.mode === 'exam', 'the test has no multiple choice and 8 free-response questions, timed: ' + (s && s.frqs.join(' ')))
  ok(new Set(s.units).size === 6, 'all six units are in it: ' + s.units.join(','))
  ok(s.units.every((u, i) => !i || u !== s.units[i - 1]), 'the units are mixed, never two from one unit side by side: ' + s.units.join(','))
  ok(/Class-style FRQ final/.test(body) && /8 free-response questions/.test(body) && !/multiple-choice/.test(body) && sane(body), 'the instructions list the free response and nothing about multiple choice')
  ok(/teacher's review packet/.test(body) && !/press Check/.test(body), 'the instructions fit a free-response-only test')
  await page.screenshot({ path: SHOTS + 'classfrq-intro.png' })
  const before = s.frqs.join()
  await btn('Different questions').click(); await page.waitForTimeout(250)
  s = await session()
  ok(s.frqs.length === 8 && s.frqs.join() !== before && new Set(s.units).size === 6, 'Different questions draws another paper over all six units')
  await btn('Begin').click()
  await page.waitForSelector('.frq-part textarea')
  const bar = await page.locator('.exam-bar').innerText()
  ok(/Free response · question 1 of 8/.test(bar) && /left/.test(bar), 'the exam bar shows the question count and the time left')
  ok(await page.locator('.q-num', { hasText: 'Free response 1 of 8' }).count() === 1, 'question 1 of 8 is shown')
  await page.locator('.frq-part textarea').first().fill('n = (2.00 g)(1 mol / 40.08 g) = 0.0499 mol')
  if (await page.locator('.frq-num input').count()) await page.locator('.frq-num input').first().fill('0.0499')
  await btn('Next question').click(); await page.waitForTimeout(100)
  ok(/question 2 of 8/.test(await page.locator('.exam-bar').innerText()), 'Next question moves to question 2')
  await btn('Previous question').click(); await page.waitForTimeout(100)
  ok((await page.locator('.frq-part textarea').first().inputValue()).startsWith('n = (2.00 g)'), 'Previous question comes back with the typed answer kept')
  for (let i = 1; i < 8; i++) { await btn('Next question').click(); await page.waitForTimeout(40) }
  ok(/question 8 of 8/.test(await page.locator('.exam-bar').innerText()) && await btn('Finish and score').count() === 1, 'the last question offers Finish and score')
  await page.screenshot({ path: SHOTS + 'classfrq-exam.png' })
  await btn('Finish and score').click()
  await page.waitForSelector('.frq-score')
  ok(await page.locator('.frq-score').count() === 8, 'the scoring page has a card for each of the 8 questions')
  const first = page.locator('.frq-score').first()
  ok(/points/.test(await first.locator('.chip').first().innerText()), 'the answered question starts out counted')
  const boxes = first.locator('.rubric input[type=checkbox]')
  const nb = await boxes.count()
  for (let i = 0; i < nb; i += 2) await boxes.nth(i).check()
  const second = page.locator('.frq-score').nth(1)
  ok(/Left out of your score/.test(await second.locator('.chip').first().innerText()) && await second.locator('.rubric input[type=checkbox]').first().isDisabled(), 'a question with nothing typed starts out left out')
  await second.getByRole('radio', { name: 'Score it' }).click()
  await second.locator('.rubric input[type=checkbox]').first().check()
  const sum = await page.locator('.card.row .chip-accent').first().innerText()
  ok(/^\d+ of \d+ points so far$/.test(sum) && !/^0 of 0/.test(sum), 'the running total reads ' + sum)
  await page.screenshot({ path: SHOTS + 'classfrq-score.png', fullPage: true })
  await btn('See my results').click()
  await confirmIfAsked()
  await page.waitForSelector('.score-tiles', { timeout: 8000 })
  const tiles = await page.locator('.score-tiles').innerText(), main = await page.locator('main').innerText()
  ok(/Free response/.test(tiles) && /\d+\s*\/\s*\d+/.test(tiles) && !/Not scored yet/.test(tiles), 'the results show the free-response points: ' + tiles.replace(/\s+/g, ' '))
  ok(!/Multiple choice/.test(tiles) && !/Rough AP estimate/.test(tiles) && !/Overall/.test(tiles), 'no multiple-choice tile, no AP estimate, no duplicate overall tile')
  ok(sane(main), 'nothing reads NaN, undefined or 0 of 0 on the results page')
  ok(/No AP estimate for this test/.test(main), 'the page says why there is no AP estimate')
  ok(await page.locator('#h-fbreak').count() === 1 && await page.locator('#h-break').count() === 0 && await page.locator('#h-rev').count() === 0, 'free response by unit is shown; the multiple-choice breakdown and review are not')
  ok(await page.locator('#h-frq ~ .list li, section:has(#h-frq) .list li').count() === 8, 'the free-response list has all 8 questions')
  ok(await page.getByRole('button', { name: /^Retry the/ }).count() === 0, 'no "retry the ones I missed" button without multiple choice')
  await page.screenshot({ path: SHOTS + 'classfrq-results.png', fullPage: true })
  // scoring can be reopened and saved
  await page.getByRole('button', { name: /scor/i }).first().click()
  await page.waitForSelector('.rubric')
  await btn('Save and return to results').click()
  await page.waitForSelector('.score-tiles')
  ok(sane(await page.locator('main').innerText()), 'the results stay sane after reopening the scoring')
  const st = await page.evaluate(() => { const e = App.S.state.history[App.S.state.history.length - 1]; return { e, seen: App.S.last.frqs.every(id => App.S.state.frqSeen[id]) } })
  ok(st.e.kind === 'classfrq' && st.e.n === 0 && st.e.fn === 8 && st.e.fm > 0 && Number.isFinite(st.e.pct) && st.seen, 'the history entry: no multiple choice, 8 free response, a finite score; every question counts as seen')
})

// ---- New version of this test, from the results ----
await step('new version', async () => {
  const last = await page.evaluate(() => App.S.last.frqs.join())
  await page.getByRole('button', { name: 'New version of this test' }).click()
  await page.waitForSelector('text=Begin')
  const s = await session()
  ok(s.kind === 'classfrq' && s.frqs.length === 8 && s.frqs.join() !== last, 'New version of this test draws another class-style FRQ final')
  await page.getByRole('button', { name: 'Not now' }).click()
  await page.waitForSelector('article.preset')
})

// ---- study mode: untimed, end early from the More menu, score one question ----
await step('study mode', async () => {
  await page.getByRole('radio', { name: 'Study mode' }).click(); await page.waitForTimeout(150)
  await card().getByRole('button', { name: 'Start' }).click()
  await page.waitForSelector('text=Begin')
  const s = await session()
  ok(s.mode === 'study' && !s.timed && s.items === 0 && s.frqs.length === 8, 'study mode: untimed, free response only')
  ok(/Study mode · untimed/i.test(await page.locator('.sheet .eyebrow').innerText()) && /at your own pace/.test(await page.locator('main').innerText()), 'the study-mode instructions fit free response')
  await btn('Begin').click()
  await page.waitForSelector('.frq-part textarea')
  ok(!/left/.test(await page.locator('.timer').innerText()), 'study mode counts time up instead of down')
  await btn('Next question').click(); await page.waitForTimeout(80)
  await page.locator('.frq-part textarea').first().fill('The reaction is exothermic because the temperature of the water rises.')
  // the resume card on the home page counts started questions instead of "0 of 0 answered"
  await home()
  const resume = await page.locator('.card.resume').innerText()
  ok(/8 free-response questions, 1 started/.test(resume) && sane(resume), 'the resume card reads: ' + resume.replace(/\s+/g, ' '))
  await page.locator('.card.resume').getByRole('button', { name: 'Resume' }).click()
  await page.waitForSelector('.frq-part textarea')
  ok(/question 2 of 8/.test(await page.locator('.exam-bar').innerText()), 'Resume returns to the question being worked on')
  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByRole('button', { name: /End the test and score it/ }).click()
  await page.waitForSelector('.frq-score')
  ok(await page.locator('.frq-score').count() === 1, 'ending early keeps only the question with an answer')
  ok(await btn('Back to my answers').count() === 0, 'after ending early there is no way back to the questions')
  await page.locator('.frq-score .rubric input[type=checkbox]').first().check()
  await btn('See my results').click()
  await confirmIfAsked()
  await page.waitForSelector('.score-tiles', { timeout: 8000 })
  const main = await page.locator('main').innerText()
  ok(/study mode/i.test(main) && /ended early/i.test(main) && sane(main), 'the study-mode results are sane')
  await page.screenshot({ path: SHOTS + 'classfrq-study-results.png', fullPage: true })
})

// ---- Progress and the Results tab ----
await step('progress and results tab', async () => {
  await page.evaluate(() => { location.hash = 'history' })
  await page.waitForSelector('.list li')
  const rows = await page.locator('.list li', { hasText: 'Class-style FRQ final' }).allInnerTexts()
  ok(rows.length === 2 && rows.every(r => /free response/.test(r) && !/multiple choice/.test(r) && sane(r)), 'Progress lists both attempts with their free-response points: ' + rows.map(r => r.replace(/\s+/g, ' ')).join(' || '))
  await page.locator('.list li', { hasText: 'Class-style FRQ final' }).first().getByRole('button', { name: 'Review' }).click()
  await page.waitForSelector('.score-tiles')
  ok(sane(await page.locator('main').innerText()), 'a kept attempt reopens from Progress')
  await page.evaluate(() => { location.hash = 'overview' })
  await page.waitForSelector('main .page.overview')
  const ov = await page.locator('main').innerText()
  ok(/Free response only, no AP estimate/.test(ov) && sane(ov), 'the Results tab says the latest test is free response only, with no AP estimate')
  await page.evaluate(() => { location.hash = 'adaptive' })
  await page.waitForSelector('main .page.adaptive')
  ok(true, 'the Adaptive tab opens after a free-response-only test')
  await page.screenshot({ path: SHOTS + 'classfrq-overview.png', fullPage: true })
})

ok(errs.length === 0, 'no console or page errors' + (errs.length ? ': ' + errs.join(' | ') : ''))
// phone width: the card must not overflow
const ph = await browser.newPage({ viewport: { width: 375, height: 800 } })
await ph.goto(url + '#home'); await ph.waitForSelector('text=Class-style FRQ final')
const over = await ph.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
ok(over <= 0, 'no horizontal overflow at phone width (' + over + ')')
await browser.close()
console.log(fails ? fails + ' FAILED' : 'all passed')
process.exit(fails ? 1 : 0)
