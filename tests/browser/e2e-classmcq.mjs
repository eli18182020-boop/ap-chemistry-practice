// Browser checks for the Class-style MCQ final (preset 'classmcq'): the Practice home card and the "In your teacher's format"
// group (tidy at 1280, 820 and 390 px), a 50-question test in exam mode and in study mode (start, Different questions, answering,
// submitting, the results page with its unit breakdown and review, New version of this test), the Progress list and the Results
// tab. Then a SYNTHETIC shared-answer-list set (three questions that share one list of choices) is added to the loaded bank in
// the page, because the bank may not have one yet: its label, its introduction with every question, the choice order in exam
// mode, study mode, the review, a retry and the Results tab. Works with any number of class-style questions in the bank.
// Usage: serve site/ (node tests/browser/serve.mjs site <port>), then E2E_URL=http://127.0.0.1:<port>/ node tests/browser/e2e-classmcq.mjs
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const url = process.argv[2] || process.env.E2E_URL || 'http://127.0.0.1:8765/', SHOTS = (process.env.SHOTS || (process.env.TMPDIR || '/tmp') + '/apchem-shots') + '/'
await import('node:fs').then(fs => fs.mkdirSync(SHOTS, { recursive: true }))
const browser = await chromium.launch()
let page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const errs = []
const watch = p => { p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text()) }) }
watch(page)
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
const step = async (label, fn) => { try { await fn() } catch (e) { fails++; console.log('FAIL ' + label + ': ' + String(e.message).split('\n')[0]); await page.screenshot({ path: SHOTS + 'fail-classmcq-' + label.replace(/\W+/g, '-') + '.png' }).catch(() => {}) } }
const btn = name => page.getByRole('button', { name, exact: true })
const cardOf = title => page.locator('article.preset', { has: page.locator('h3', { hasText: new RegExp('^' + title + '$') }) })
const card = () => cardOf('Class-style MCQ final')
const home = async () => { await page.evaluate(() => { location.hash = 'home' }); await page.waitForSelector('article.preset') }
const MIX = '9/9/8/4/6/14'
// the test in progress: its size, its unit mix, and whether every set in it is complete and side by side
const session = () => page.evaluate(() => {
  const s = App.S.session, B = App.S.B
  if (!s) return null
  const at = {}
  s.items.forEach((it, i) => { if (it.set) (at[it.set] = at[it.set] || []).push(i) })
  return { kind: s.kind, n: s.items.length, frqs: s.frqs.length, stage: s.stage, timed: s.timed, mode: s.mode, minutes: s.minutes.mcq,
    per: [1, 2, 3, 4, 5, 6].map(u => s.items.filter(i => i.unit === u).length).join('/'), ids: s.items.filter(i => !i.gen).map(i => i.id),
    cls: s.items.filter(i => !i.gen && B.q[i.id].style === 'class').length, gen: s.items.filter(i => i.gen).length, sets: Object.keys(at),
    setsOk: Object.keys(at).every(k => at[k].length === B.setQs[k].length && at[k][at[k].length - 1] - at[k][0] === at[k].length - 1),
    grouped: s.items.every((it, i) => !i || it.unit >= s.items[i - 1].unit) }
})
const INSANE = /NaN|undefined|Infinity|\b0 of 0\b|\b0 \/ 0\b|\b0\/0\b/
const sane = text => { const m = INSANE.exec(text); if (m) console.log('     (found "' + m[0] + '" in: …' + text.slice(Math.max(0, m.index - 80), m.index + 40).replace(/\s+/g, ' ') + '…)'); return !m }
const confirmIfAsked = async () => { await page.waitForTimeout(250); const d = page.locator('.dlg button.btn-primary, .dlg button.btn-danger'); if (await d.count()) await d.first().click() }
const openNav = async () => { if (await page.locator('.navgrid').count() === 0) await page.getByRole('button', { name: /Show all questions/ }).click(); await page.waitForSelector('.navgrid') }
const goTo = async i => { await openNav(); await page.locator('.nq').nth(i).click(); await page.waitForTimeout(30) }
const shownChoices = () => page.$$eval('.exam-body .choice .choice-text', els => els.map(e => e.textContent.trim()))
// how the cards of a grid fall into rows: [cards in row 1, cards in row 2, …]
const rowsOf = (p, sel) => p.$$eval(sel + ' > article.preset', as => { const rows = {}; as.forEach(a => { const t = Math.round(a.getBoundingClientRect().top); rows[t] = (rows[t] || 0) + 1 }); return Object.keys(rows).map(Number).sort((a, b) => a - b).map(t => rows[t]) })

await page.goto(url + '#home')
await page.waitForFunction(() => window.App && App.S && App.S.ready, null, { timeout: 15000 })
await page.waitForSelector('text=Class-style MCQ final')

await step('home card', async () => {
  ok(await card().count() === 1, 'the Class-style MCQ final card is on the Practice home')
  const all = await page.$$eval('article.preset h3', hs => hs.map(x => x.textContent.trim()))
  const group = await page.$$eval('[aria-labelledby="h-teacher"] article.preset h3', hs => hs.map(x => x.textContent.trim()))
  ok(group.join(' | ') === 'Class-style test | Class-style MCQ final | Class-style FRQ final', 'the three teacher-format tests sit together: ' + group.join(' | '))
  ok((await page.locator('#h-teacher').innerText()).trim() === 'In your teacher\'s format', 'under the small heading "In your teacher\'s format"')
  ok(['Full practice final', 'Half-length exam', 'Quick check'].every(t => all.indexOf(t) >= 0 && all.indexOf(t) < all.indexOf('Class-style test')), 'after the AP-format cards: ' + all.join(' | '))
  await page.getByRole('radio', { name: 'Exam mode' }).click(); await page.waitForTimeout(150)
  let txt = await card().innerText()
  ok(/50 multiple-choice/.test(txt) && /Units 1–6/.test(txt) && /1 h 15 min/.test(txt), 'exam mode: 50 multiple-choice, Units 1–6, 1 h 15 min')
  ok(/semester MCQ review/.test(txt) && /EXCEPT and NOT/.test(txt) && /one list of choices/.test(txt) && !/free-response/.test(txt), 'the blurb describes the teacher\'s MCQ review format and no free response')
  await page.getByRole('radio', { name: 'Study mode' }).click(); await page.waitForTimeout(150)
  txt = await card().innerText()
  ok(/untimed/.test(txt) && !/1 h 15 min/.test(txt), 'study mode: the card says untimed')
  await page.getByRole('radio', { name: 'Exam mode' }).click(); await page.waitForTimeout(150)
  await page.locator('section[aria-labelledby="h-start"]').screenshot({ path: SHOTS + 'classmcq-home-1280.png' })
})

// ---- the cards at 1280, 820 and 390 px: no sideways scroll, and no row that ends with a card on its own ----
await step('home layout', async () => {
  for (const w of [1280, 820, 390]) {
    const p = await browser.newPage({ viewport: { width: w, height: 900 } })
    await p.goto(url + '#home'); await p.waitForSelector('text=Class-style MCQ final'); await p.waitForTimeout(250)
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    // the five AP-format cards: the two full-length exams over three shorter cards (2+3), then 2+2 with the last card across
    // the row (2+2+1, the 1 full width), then stacked; the three in the teacher's format: 3 across, then stacked
    const ap = await rowsOf(p, '.cards-5'), te = await rowsOf(p, '[aria-labelledby="h-teacher"]')
    const even = rows => rows.every(n => n === rows[0])
    const lastAcross = await p.$eval('.cards-5', g => { const c = g.lastElementChild.getBoundingClientRect(), r = g.getBoundingClientRect(); return c.width >= r.width - 2 })
    const apOk = { 1280: ap.join('+') === '2+3', 820: ap.join('+') === '2+2+1' && lastAcross, 390: even(ap) && ap.length === 5 }[w]
    ok(over <= 0 && apOk && even(te) && ap.reduce((a, b) => a + b, 0) === 5 && te.reduce((a, b) => a + b, 0) === 3, `${w} px wide: no sideways scroll (${over}), no card alone on a part-filled row (${ap.join('+')} and ${te.join('+')})`)
    const clipped = await p.$$eval('article.preset', as => as.filter(a => a.scrollWidth > a.clientWidth + 1 || [...a.querySelectorAll('.chip, .btn, .seg')].some(c => c.getBoundingClientRect().right > a.getBoundingClientRect().right + 1)).map(a => a.querySelector('h3').textContent))
    ok(clipped.length === 0, `${w} px wide: nothing sticks out of a card` + (clipped.length ? ': ' + clipped.join(', ') : ''))
    if (w !== 1280) await p.locator('section[aria-labelledby="h-start"]').screenshot({ path: SHOTS + 'classmcq-home-' + w + '.png' })
    await p.close()
  }
})

// ---- exam mode: start, intro, Different questions, answer some, submit, results ----
let firstPaper = []
await step('exam mode', async () => {
  await card().getByRole('button', { name: 'Start' }).click()
  await page.waitForSelector('text=Begin')
  let s = await session()
  const body = await page.locator('main').innerText()
  ok(s && s.kind === 'classmcq' && s.n === 50 && s.frqs === 0 && s.timed && s.mode === 'exam' && s.minutes === 75, 'the test has 50 multiple-choice questions and no free response, timed for 75 minutes')
  ok(s.per === MIX, 'the unit mix is ' + MIX + ' (Units 1–6): ' + s.per)
  ok(s.setsOk && !s.grouped, 'sets are whole and side by side (' + (s.sets.join(' ') || 'none in this paper') + '); the units are mixed, not grouped')
  ok(s.cls >= 30 && s.gen <= 10, 'mostly class-style questions, few generated ones: ' + s.cls + ' class-style, ' + s.gen + ' generated')
  ok(/Class-style MCQ final/.test(body) && /50 multiple-choice questions in 1 h 15 min/.test(body) && /teacher's review packet/.test(body) && !/free-response/.test(body) && sane(body), 'the instructions describe the paper')
  await page.waitForTimeout(300); await page.screenshot({ path: SHOTS + 'classmcq-intro.png' }) // after the page's short fade-in
  const before = s.ids
  await btn('Different questions').click(); await page.waitForTimeout(250)
  s = await session()
  const kept = s.ids.filter(id => before.includes(id)).length
  ok(s.n === 50 && s.per === MIX && s.setsOk && kept <= 5, 'Different questions draws a new paper with the same mix (' + kept + ' of 50 questions the same)')
  firstPaper = s.ids
  await btn('Begin').click()
  await page.waitForSelector('.choice')
  const bar = await page.locator('.exam-bar').innerText()
  ok(/Multiple choice · 0 of 50 answered/.test(bar) && /left/.test(bar), 'the exam bar counts 50 questions and shows the time left')
  ok(await page.locator('.q-num', { hasText: 'Question 1 of 50' }).count() === 1 && await page.locator('.exam-body .choice').count() === 4, 'question 1 of 50 with four choices')
  // a set in the paper shows its stimulus with a label that names its questions
  const setAt = await page.evaluate(() => { const s = App.S.session; const i = s.items.findIndex(it => it.set); if (i < 0) return null; let j = i; while (j + 1 < s.items.length && s.items[j + 1].set === s.items[i].set) j++; return { i, j, shared: Engine.sharedList(s.items[i].set) } })
  if (setAt) {
    await goTo(setAt.j)
    const label = (await page.locator('.exam-body .stim-label').textContent()).trim()
    ok(label === 'Questions ' + (setAt.i + 1) + '–' + (setAt.j + 1) + (setAt.shared ? ' share one list of choices' : ' refer to the following'), 'a set question shows its stimulus under: ' + label)
    await goTo(0)
  } else console.log('     (no set in this paper: the stimulus label is checked with the synthetic set below)')
  // answer the first 20 (as many right as wrong), leave the rest
  const keys = await page.evaluate(() => App.S.session.items.slice(0, 20).map(it => Engine.keyPos(it)))
  for (let i = 0; i < 20; i++) {
    await page.locator('.exam-body .choice').nth(i % 2 ? keys[i] : (keys[i] + 1) % 4).click()
    await btn('Next').click(); await page.waitForTimeout(20)
  }
  ok(/20 of 50 answered/.test(await page.locator('.exam-bar').innerText()), 'twenty answers are counted in the bar')
  await page.screenshot({ path: SHOTS + 'classmcq-exam.png' })
  await goTo(49)
  await btn('Review').click()
  await page.waitForSelector('text=/Submit and/')
  ok(/20 of 50 answered/.test(await page.locator('main').innerText()) && await page.locator('.navgrid .nq').count() === 50, 'the review page lists the 50 questions, 20 answered')
  await page.getByRole('button', { name: /^Submit and see results/ }).click()
  await confirmIfAsked()
  await page.waitForSelector('.score-tiles', { timeout: 8000 })
  await page.waitForTimeout(300); await page.screenshot({ path: SHOTS + 'classmcq-results-top.png' })
  const tiles = (await page.locator('.score-tiles').innerText()).replace(/\s+/g, ' '), main = await page.locator('main').innerText()
  ok(/Multiple choice 10 \/ 50/.test(tiles) && /20%/.test(tiles) && /30 unanswered/.test(tiles), 'the results show 10 of 50 with 30 unanswered: ' + tiles)
  ok(/Overall 20%/.test(tiles) && /In your teacher's format/.test(tiles) && !/Rough AP estimate/.test(tiles) && !/Free response/.test(tiles), 'an overall percentage, no AP estimate, no free-response tile')
  ok(/No AP estimate for this test/.test(main) && /teacher's final review/.test(main), 'the page says why there is no AP estimate')
  ok(sane(main), 'nothing reads NaN, undefined or 0 of 0 on the results page')
  const units = await page.locator('section:has(#h-break) .card').first().locator('tr').evaluateAll(trs => trs.map(tr => tr.querySelector('th').firstChild.textContent + ' ' + tr.querySelector('td.val b').textContent))
  ok(units.length === 6 && units.map(u => u.split('/ ')[1]).join('/') === MIX, 'the unit breakdown has the six units with their numbers: ' + units.join(', '))
  await page.getByRole('button', { name: /^All \(50\)/ }).click()
  ok(await page.locator('.rev').count() === 50, 'the review lists all 50 questions')
  await page.locator('.rev').first().locator('summary').click()
  await page.waitForSelector('.rev[open] .explain')
  ok(await page.locator('.rev[open] .choice').count() === 4 && /Why [A-D] is right/i.test(await page.locator('.rev[open] .explain').innerText()), 'a reviewed question opens with its choices and explanation')
  ok(await page.getByRole('button', { name: /^Retry the 40 I missed/ }).count() === 1, 'the 40 questions missed or left blank can be retried')
  await page.screenshot({ path: SHOTS + 'classmcq-results.png', fullPage: true })
  const e = await page.evaluate(() => App.S.state.history[App.S.state.history.length - 1])
  ok(e.kind === 'classmcq' && e.title === 'Class-style MCQ final' && e.n === 50 && e.c === 10 && e.fn === 0 && Math.abs(e.pct - 0.2) < 1e-9 && e.units.map(u => u[2]).join('/') === MIX, 'the history entry: 10 of 50, the six units, no free response')
})

// ---- New version of this test, from the results ----
await step('new version', async () => {
  await page.getByRole('button', { name: 'New version of this test' }).click()
  await page.waitForSelector('text=Begin')
  const s = await session(), kept = s.ids.filter(id => firstPaper.includes(id)).length
  ok(s.kind === 'classmcq' && s.n === 50 && s.per === MIX && s.setsOk && kept <= 5, 'New version of this test draws another class-style MCQ final (' + kept + ' of 50 questions the same)')
  await page.getByRole('button', { name: 'Not now' }).click()
  await page.waitForSelector('article.preset')
})

// ---- study mode: untimed, check answers one by one, end early from the More menu ----
await step('study mode', async () => {
  await page.getByRole('radio', { name: 'Study mode' }).click(); await page.waitForTimeout(150)
  await card().getByRole('button', { name: 'Start' }).click()
  await page.waitForSelector('text=Begin')
  const s = await session()
  ok(s.mode === 'study' && !s.timed && s.n === 50 && s.per === MIX && s.setsOk, 'study mode: untimed, 50 questions with the same mix')
  ok(/Study mode · untimed/i.test(await page.locator('.sheet .eyebrow').innerText()) && /press Check/.test(await page.locator('main').innerText()), 'the study-mode instructions say to check each answer')
  await btn('Begin').click()
  await page.waitForSelector('.choice')
  ok(!/left/.test(await page.locator('.timer').innerText()), 'study mode counts time up instead of down')
  const keys = await page.evaluate(() => App.S.session.items.slice(0, 6).map(it => Engine.keyPos(it)))
  for (let i = 0; i < 6; i++) {
    const before = await shownChoices()
    await page.locator('.exam-body .choice').nth(i < 4 ? keys[i] : (keys[i] + 2) % 4).click()
    await btn('Check answer').click()
    await page.waitForSelector('.explain')
    if (i === 0) ok(/Correct/.test(await page.locator('.explain .verdict').innerText()) && (await shownChoices()).join('|') === before.join('|'), 'checking an answer shows the verdict and leaves the choices in place')
    if (i === 5) await page.screenshot({ path: SHOTS + 'classmcq-study.png', fullPage: true })
    if (i < 5) { await btn('Next').click(); await page.waitForTimeout(30) }
  }
  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByRole('button', { name: /End the test and score it/ }).click()
  await page.waitForSelector('.score-tiles', { timeout: 8000 })
  const tiles = (await page.locator('.score-tiles').innerText()).replace(/\s+/g, ' '), main = await page.locator('main').innerText()
  ok(/Multiple choice 4 \/ 6/.test(tiles) && !/Rough AP estimate/.test(tiles) && /study mode/i.test(main) && /ended early/i.test(main) && sane(main), 'ending early scores the six answered questions: ' + tiles)
  const e = await page.evaluate(() => App.S.state.history[App.S.state.history.length - 1])
  ok(e.kind === 'classmcq' && e.mode === 'study' && e.n === 6 && e.c === 4, 'the study attempt is in the history: 4 of 6')
})

// ---- Progress and the Results tab ----
await step('progress and results tab', async () => {
  await page.evaluate(() => { location.hash = 'history' })
  await page.waitForSelector('.list li')
  const rows = await page.locator('.list li', { hasText: 'Class-style MCQ final' }).allInnerTexts()
  ok(rows.length === 2 && rows.some(r => /10\/50 multiple choice/.test(r)) && rows.some(r => /4\/6 multiple choice/.test(r)) && rows.every(r => !/free response/.test(r) && sane(r)), 'Progress lists both attempts: ' + rows.map(r => r.replace(/\s+/g, ' ')).join(' || '))
  await page.locator('.list li', { hasText: '10/50 multiple choice' }).getByRole('button', { name: 'Review' }).click()
  await page.waitForSelector('.score-tiles')
  ok(/Multiple choice 10 \/ 50/.test((await page.locator('.score-tiles').innerText()).replace(/\s+/g, ' ')) && sane(await page.locator('main').innerText()), 'a kept attempt reopens from Progress')
  await page.evaluate(() => { location.hash = 'overview' })
  await page.waitForSelector('main .page.overview')
  const ov = await page.locator('main').innerText()
  ok(/Teacher's format, no AP estimate/.test(ov) && !/AP estimate [1-5]/.test(ov) && sane(ov), 'the Results tab gives the class-style finals a percentage and no AP estimate')
  await page.screenshot({ path: SHOTS + 'classmcq-overview.png', fullPage: true })
  await page.evaluate(() => { location.hash = 'adaptive' })
  await page.waitForSelector('main .page.adaptive')
  ok(true, 'the Adaptive tab opens after the class-style finals')
})

// ---- a SYNTHETIC shared-answer-list set, added to the bank loaded in the page ----
// Three questions (Unit 2, topic 2.7) that share one list of four choices, each "ordered": true, plus the set's introduction.
const LIST = ['H2O', 'NH3', 'CH4', 'CO2']
const inject = () => page.evaluate(() => {
  const B = Engine.bank(), sid = 'zz9:s1'
  const list = ['H<sub>2</sub>O', 'NH<sub>3</sub>', 'CH<sub>4</sub>', 'CO<sub>2</sub>']
  const names = ['water', 'ammonia', 'methane', 'carbon dioxide']
  const phrases = [['Has exactly two lone pairs of electrons on its central atom', 0], ['Has a trigonal pyramidal molecular geometry', 1], ['Is a linear molecule with two double bonds', 3]]
  if (!B.sets[sid]) B.setQs[sid] = []
  B.sets[sid] = { id: sid, intro: '<p>The questions in this group use the same four answer choices. A choice may be the answer to one question, to more than one, or to none of them.</p>' }
  phrases.forEach((p, i) => {
    if (B.q['zz9-0' + (i + 1)]) return // already added in this page
    const q = { id: 'zz9-0' + (i + 1), topic: '2.7', skill: 'model', difficulty: 1, set: sid, stem: '<p>' + p[0] + '</p>', choices: list.slice(), ordered: true, answer: p[1],
      solution: '<p>Draw the Lewis structure of each molecule and count the electron domains around its central atom. Only ' + names[p[1]] + ' fits the description.</p>',
      rationales: names.map((n, k) => k === p[1] ? 'Correct. The Lewis structure of ' + n + ' fits this description.' : 'The Lewis structure of ' + n + ' does not fit this description, so this choice cannot be the answer here.'),
      takeaway: 'Draw the Lewis structure first, then read the geometry from the electron domains.', unit: 2, packet: 'zz9', style: 'class' }
    B.q[q.id] = q; B.byTopic[q.topic].push(q); B.setQs[sid].push(q.id)
  })
  return { shared: Engine.sharedList(sid), other: Object.keys(B.q).find(id => !B.q[id].set && !B.q[id].ordered && B.q[id].unit === 3 && !B.q[id].choiceFigures) }
})
const plain = xs => xs.map(x => x.replace(/\s+/g, ''))
const stim = async () => ({ n: await page.locator('.exam-body .stim-shared').count(), label: await page.locator('.exam-body .stim-label').count() ? (await page.locator('.exam-body .stim-label').textContent()).trim() : '', intro: await page.locator('.exam-body .stim .read').count() ? await page.locator('.exam-body .stim .read').innerText() : '' })

page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage()
watch(page)
await page.goto(url + '#home')
await page.waitForFunction(() => window.App && App.S && App.S.ready, null, { timeout: 15000 })

await step('shared answer list, exam mode', async () => {
  const inj = await inject()
  ok(inj.shared && !!inj.other, 'the synthetic set counts as a shared answer list (Engine.sharedList)')
  await page.evaluate(other => App.start({ kind: 'custom', title: 'Shared list check', ids: ['zz9-01', 'zz9-02', 'zz9-03', other], mode: 'exam', timed: false }), inj.other)
  await page.waitForSelector('text=Begin')
  await btn('Begin').click()
  await page.waitForSelector('.choice')
  for (let i = 0; i < 3; i++) {
    const st = await stim(), ch = plain(await shownChoices())
    ok(st.n === 1 && st.label === 'Questions 1–3 share one list of choices' && /use the same four answer choices/.test(st.intro), `question ${i + 1}: the introduction is shown under "${st.label}"`)
    ok(ch.join('|') === LIST.join('|'), `question ${i + 1}: the list is in its own order (${ch.join(', ')})`)
    ok(await page.locator('.exam-body .q-lead').count() === 0, `question ${i + 1}: no extra lead-in when the introduction is shown`)
    if (i === 1) {
      await page.locator('.exam-body .choice').nth(1).click()
      await page.screenshot({ path: SHOTS + 'classmcq-shared-1280.png', fullPage: true })
      await page.setViewportSize({ width: 390, height: 1000 }); await page.waitForTimeout(150) // tall enough to show the four choices above the fixed bar
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      ok(over <= 1, 'the shared answer list fits a phone (overflow ' + over + ' px)')
      await page.screenshot({ path: SHOTS + 'classmcq-shared-390.png', fullPage: true })
      await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(100)
    }
    await btn('Next').click(); await page.waitForTimeout(40)
  }
  const st4 = await stim()
  ok(st4.n === 0 && st4.label === '' && await page.locator('.exam-body .q-lead').count() === 0, 'the standalone question after the set has no stimulus and no lead-in')
  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByRole('button', { name: /Discard this test/ }).click()
  await confirmIfAsked()
  await page.waitForSelector('article.preset')
})

await step('shared answer list, study mode, review and retry', async () => {
  const inj = await inject() // the bank in the page is unchanged; this only returns the standalone question again
  await page.evaluate(other => App.start({ kind: 'custom', title: 'Shared list check', ids: ['zz9-01', 'zz9-02', 'zz9-03', other], mode: 'study', timed: false }), inj.other)
  await page.waitForSelector('text=Begin')
  await btn('Begin').click()
  await page.waitForSelector('.choice')
  // question 1 wrong (CH4 for "two lone pairs"), questions 2 and 3 right, question 4 shown the answer
  const picks = [2, 1, 3]
  for (let i = 0; i < 3; i++) {
    await page.locator('.exam-body .choice').nth(picks[i]).click()
    await btn('Check answer').click()
    await page.waitForSelector('.explain')
    const st = await stim(), ch = plain(await shownChoices())
    ok(st.label === 'Questions 1–3 share one list of choices' && ch.join('|') === LIST.join('|'), `study mode, question ${i + 1} checked: same label, the list still in order`)
    if (i === 0) {
      ok(/Not quite\. You chose C; the answer is A\./.test(await page.locator('.explain .verdict').innerText()), 'the verdict names the letters of the list: chose C, the answer is A')
      await page.screenshot({ path: SHOTS + 'classmcq-shared-study-1280.png', fullPage: true })
    }
    await btn('Next').click(); await page.waitForTimeout(40)
  }
  await btn('Show me the answer').click()
  await page.waitForSelector('.explain')
  await btn('Review').click()
  await page.waitForSelector('text=/Submit and/')
  await page.getByRole('button', { name: /^Submit and see results/ }).click()
  await confirmIfAsked()
  await page.waitForSelector('.score-tiles', { timeout: 8000 })
  ok(/Multiple choice 2 \/ 4/.test((await page.locator('.score-tiles').innerText()).replace(/\s+/g, ' ')), 'the results count 2 of 4')
  // the review: the set question opens with its introduction, its label and the list in order
  await page.getByRole('button', { name: /^All \(4\)/ }).click()
  await page.locator('.rev').nth(2).locator('summary').click()
  await page.waitForSelector('.rev[open] .explain')
  const rev = page.locator('.rev[open]')
  ok((await rev.locator('.stim-label').textContent()).trim() === 'Questions 1–3 share one list of choices' && plain(await rev.locator('.choice .choice-text').allTextContents()).join('|') === LIST.join('|'), 'the review shows the set question with its introduction and the list in order')
  await page.screenshot({ path: SHOTS + 'classmcq-shared-review.png', fullPage: true })
  // a retry of the missed questions: the set question comes alone, still with its introduction and its list in order
  await page.getByRole('button', { name: /^Retry the 2 I missed/ }).click()
  await page.waitForSelector('text=Begin')
  await btn('Begin').click()
  await page.waitForSelector('.choice')
  const st = await stim(), ch = plain(await shownChoices())
  ok(st.n === 1 && st.label === 'One of 3 questions that share one list of choices' && /use the same four answer choices/.test(st.intro) && ch.join('|') === LIST.join('|'), 'a retry shows the missed set question with its introduction ("' + st.label + '") and the list in order')
  await page.screenshot({ path: SHOTS + 'classmcq-shared-retry.png', fullPage: true })
  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByRole('button', { name: /Discard this test/ }).click()
  await confirmIfAsked()
  await page.waitForSelector('article.preset')
})

await step('shared answer list, one question at a time', async () => {
  // what adaptive practice and the Results tab draw: one question of the set, rebuilt from its id (Engine.itemFor)
  const lone = await page.evaluate(() => {
    const out = []
    for (let k = 0; k < 6; k++) {
      const it = Engine.itemFor('zz9-01', App.S.state, { shuffle: true }), el = App.render.question({ item: it, index: 0 })
      out.push({ label: (el.querySelector('.stim-label') || {}).textContent || '', lead: !!el.querySelector('.q-lead'), ch: [...el.querySelectorAll('.choice-text')].map(e => e.textContent.replace(/\s+/g, '')).join('|') })
    }
    // an item without its set (none of the app's own paths builds one): the stem alone is only a phrase, so a lead-in is added
    const bare = App.render.question({ item: { id: 'zz9-02', topic: '2.7', unit: 2, perm: [0, 1, 2, 3] }, index: 0 })
    const other = Object.keys(App.S.B.q).find(id => !App.S.B.q[id].set), plainQ = App.render.question({ item: Engine.itemFor(other, App.S.state, {}), index: 0 })
    return { out, bareLead: (bare.querySelector('.q-lead') || {}).textContent || '', bareStim: !!bare.querySelector('.stim'), plainLead: !!plainQ.querySelector('.q-lead') }
  })
  ok(lone.out.every(o => o.label === 'One of 3 questions that share one list of choices' && !o.lead && o.ch === LIST.join('|')), 'a single question of the set (adaptive practice, a repeat) keeps its introduction and the order of the list')
  ok(lone.bareLead === 'Which of the following fits this description?' && !lone.bareStim && !lone.plainLead, 'without its introduction the phrase gets the lead-in "' + lone.bareLead + '"; other questions get none')
  // the Results tab lists the missed set question with the lead-in before its phrase, and opens it with its introduction
  await page.evaluate(() => { location.hash = 'overview' })
  await page.waitForSelector('main .page.overview')
  const miss = page.locator('.ov-miss > li', { hasText: 'two lone pairs' })
  ok(await miss.count() === 1 && /Which of the following fits this description\?\s*Has exactly two lone pairs/.test(await miss.locator('.ov-stem').innerText()), 'the Results tab puts the lead-in before the phrase of the missed set question')
  await miss.getByRole('button', { name: 'See the question' }).click()
  await page.waitForSelector('.ov-qdlg .choice')
  const dlg = page.locator('.ov-qdlg')
  ok((await dlg.locator('.stim-label').textContent()).trim() === 'One of 3 questions that share one list of choices' && plain(await dlg.locator('.choice .choice-text').allTextContents()).join('|') === LIST.join('|'), '"See the question" shows it with its introduction and the list in order')
  await page.screenshot({ path: SHOTS + 'classmcq-shared-overview.png' })
  await page.keyboard.press('Escape')
})

// ---- a retry holds only missed questions: no AP estimate, on its results page and on the Results tab ----
await step('retry of missed questions', async () => {
  await home()
  await page.getByRole('radio', { name: 'Exam mode' }).click(); await page.waitForTimeout(150)
  await card().getByRole('button', { name: 'Start' }).click()
  await btn('Begin').click()
  await page.waitForSelector('.exam-body .choice')
  // one wrong answer (a test with nothing answered cannot be submitted), the other 49 left blank: all 50 are missed
  const k0 = await page.evaluate(() => Engine.keyPos(App.S.session.items[0]))
  await page.locator('.exam-body .choice').nth((k0 + 1) % 4).click()
  await goTo(49)
  await btn('Review').click()
  await page.waitForSelector('text=/Submit and/')
  await page.getByRole('button', { name: /^Submit and see results/ }).click()
  await confirmIfAsked()
  await page.waitForSelector('.score-tiles', { timeout: 8000 })
  const retry = page.getByRole('button', { name: /^Retry 40 of the 50 I missed$/ })
  ok(await retry.count() === 1, 'with all 50 missed the button says the retry takes 40 of them')
  await retry.click()
  await page.waitForSelector('text=Begin')
  await btn('Begin').click()
  await page.waitForSelector('.exam-body .choice')
  const n = await page.evaluate(() => { const s = App.S.session; s.items.forEach((it, i) => { s.answers[i] = (Engine.keyPos(it) + 1) % 4 }); App.saveSession(0); App.rerender(); return s.kind + ' ' + s.items.length + ' ' + new Set(s.items.map(i => i.unit)).size })
  ok(n === 'retry 40 ' + n.split(' ')[2] && +n.split(' ')[2] >= 4, 'the retry has 40 questions from four or more units (' + n + '), enough for the old rule to give an estimate')
  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByRole('button', { name: /End the test and score it/ }).click()
  await confirmIfAsked()
  await page.waitForSelector('.score-tiles', { timeout: 8000 })
  const tiles = (await page.locator('.score-tiles').innerText()).replace(/\s+/g, ' ')
  ok(/Multiple choice 0 \/ 40/.test(tiles) && !/AP estimate \d|Rough AP estimate/.test(tiles) && /A retry of missed questions, no AP estimate/.test(tiles), 'the retry\'s results give a percentage and no AP estimate: ' + tiles.slice(0, 140))
  await page.evaluate(() => { location.hash = 'overview' })
  await page.waitForTimeout(400)
  const ov = (await page.locator('main').innerText()).replace(/\s+/g, ' ')
  ok(/Retry, no AP estimate/.test(ov) && sane(ov), 'the Results tab shows the retry with no AP estimate')
})

ok(errs.length === 0, 'no console or page errors' + (errs.length ? ': ' + [...new Set(errs)].join(' | ') : ''))
await browser.close()
console.log(fails ? fails + ' FAILED' : 'all passed')
process.exit(fails ? 1 : 0)
