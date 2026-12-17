// Checks for the overview tab (#overview). Called by tests/browser/e2e-tabs.mjs; only this tab's builder edits this file.
// ctx: { browser, page (desktop, on the site), URL, SHOTS, ok(cond, msg), step(label, fn), errors, fresh({ width, height, dark, tag }) → new page with empty storage }
const ready = p => p.waitForFunction(() => window.App && App.S && App.S.ready, null, { timeout: 15000 })
const go = async (p, hash) => { await p.evaluate(h => { location.hash = h }, hash); await p.waitForTimeout(150) }
const text = (p, sel) => p.locator(sel).first().innerText().catch(() => '')
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const btn = (p, name) => p.getByRole('button', { name, exact: true })
/** The tile whose label is k: { v, s, ap, act } as shown. */
const tile = (p, k) => p.evaluate(k => {
  const t = [...document.querySelectorAll('.ov-tile')].find(x => x.querySelector('.ov-k').textContent === k)
  if (!t) return null
  const q = s => (t.querySelector(s) || {}).textContent || ''
  return { v: q('.ov-v'), s: q('.ov-s'), ap: q('.ov-ap'), act: q('.ov-act') }
}, k)
/** Headings in page order, and whether any level is skipped. */
const headings = p => p.evaluate(() => {
  const hs = [...document.querySelectorAll('main h1, main h2, main h3, main h4')].map(x => ({ l: +x.tagName[1], t: x.textContent.trim() }))
  let skip = null
  hs.forEach((x, i) => { if (i && x.l > hs[i - 1].l + 1 && !skip) skip = hs[i - 1].t + ' → ' + x.t })
  return { h2: hs.filter(x => x.l === 2).map(x => x.t), first: hs[0], skip }
})
/** Every button and link on the page has a name. */
const unnamed = p => p.evaluate(() => [...document.querySelectorAll('main button, main a')].filter(b => !(b.getAttribute('aria-label') || b.textContent).trim()).length)

/** Runs a test that has already been started: Begin, answer every question (right when right(i) is true), Review, Submit. */
async function finishTest(p, right) {
  await p.waitForSelector('text=Begin')
  await btn(p, 'Begin').click()
  await p.waitForSelector('.choice')
  const n = await p.evaluate(() => App.S.session.items.length)
  const openNav = async () => { if (await p.locator('.navgrid').count() === 0) await p.getByRole('button', { name: /Show all questions/ }).click(); await p.waitForSelector('.navgrid') }
  for (let i = 0; i < n; i++) {
    await openNav(); await p.locator('.nq').nth(i).click(); await p.waitForTimeout(20)
    const pick = await p.evaluate(a => { const it = App.S.session.items[a.i], k = Engine.keyPos(it), c = document.querySelectorAll('.choice').length; return a.r ? k : (k + 1) % c }, { i, r: right(i) })
    await p.locator('.choice[data-pos="' + pick + '"]').click()
  }
  await btn(p, 'Review').click()
  await p.waitForSelector('text=/Submit and/')
  await p.getByRole('button', { name: /^Submit and/ }).click()
  await p.waitForTimeout(200)
  const dlg = p.locator('.dlg button.btn-primary, .dlg button.btn-danger')
  if (await dlg.count()) await dlg.first().click()
  await p.waitForSelector('.score-tiles', { timeout: 8000 })
  return n
}
/** Starts the Quick check from the Practice page in exam mode. */
async function startQuick(p) {
  await go(p, 'home'); await p.waitForSelector('.preset')
  await p.getByRole('radio', { name: /exam/i }).click()
  await p.locator('.preset', { hasText: /Quick check/ }).getByRole('button', { name: 'Start' }).click()
}

export async function run ({ page, URL, SHOTS, ok, step, fresh }) {
  await page.evaluate(() => { location.hash = 'overview' })
  await page.waitForSelector('main .page.overview')
  ok((await page.locator('main h1').innerText()) === 'Your results', 'overview: the tab opens with its heading')
  await page.screenshot({ path: SHOTS + 'tab-overview.png', fullPage: true })
  const phone = await fresh({ width: 375, height: 800, tag: 'overview-phone' })
  await phone.goto(URL + '#overview')
  await phone.waitForSelector('main .page.overview')
  ok(await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'overview: no sideways scroll at 375 px')
  await phone.screenshot({ path: SHOTS + 'tab-overview-375.png', fullPage: true })
  await phone.context().close()

  const p = await fresh({ tag: 'overview-flow' })
  await p.goto(URL + '#overview'); await ready(p)
  await p.waitForSelector('main .page.overview')

  await step('overview: empty state', async () => {
    const hs = await headings(p)
    ok(hs.first.l === 1 && !hs.skip, 'overview: one h1 first and no skipped heading levels' + (hs.skip ? ' (' + hs.skip + ')' : ''))
    ok(hs.h2.join(' / ') === 'At a glance / What you need to work on / Score trend / By unit, topic, question type and difficulty / Free response / Every finished test', 'overview: empty sections in order: ' + hs.h2.join(' / '))
    const keys = await p.locator('.ov-tile .ov-k').allInnerTexts()
    ok(keys.join('|') === 'Latest test|Free-response points, self-scored|Topics at 80% or better|Topics mastered in adaptive practice|Questions answered|Time studied', 'overview: six tiles: ' + keys.join(', '))
    const t1 = await tile(p, 'Latest test'), t2 = await tile(p, 'Free-response points, self-scored'), t3 = await tile(p, 'Topics at 80% or better'), t5 = await tile(p, 'Questions answered')
    ok(t1.s === 'No test finished yet.' && /Start a test/.test(t1.act), 'overview: the latest-test tile says no test is finished and links to start one')
    ok(t2.s === 'No free-response question scored yet.' && /Score a free-response question/.test(t2.act), 'overview: the free-response tile has its empty state and a link')
    ok(/^0\s*\/\s*91$/.test(t3.v) && t5.v === '0', 'overview: 0 / 91 topics at 80% and 0 questions answered (' + t3.v + ', ' + t5.v + ')')
    ok(/^Finish a test, answer some questions in adaptive practice, or score a free-response question\./.test(await text(p, '.ov-work')), 'overview: “What you need to work on” explains how to fill it')
    ok(await btn(p, 'Start a quick check (15 questions)').count() === 1 && await btn(p, 'Open adaptive practice').count() === 1, 'overview: Next step offers a quick check and adaptive practice')
    ok(/^#frq-/.test(await p.locator('.ov-next a', { hasText: 'Score a free-response question' }).getAttribute('href')), 'overview: Next step links to one free-response question')
    ok(/^Finish two tests to see how your score changes over time\.$/.test(await text(p, 'section[aria-labelledby="h-ov-trend"] .ov-empty p')), 'overview: the score trend has its empty state')
    ok(/^Answer some questions and this part shows/.test(await text(p, 'section[aria-labelledby="h-ov-units"] .ov-empty p')), 'overview: the tables have their empty state')
    ok(/^No free-response question tried yet\./.test(await text(p, 'section[aria-labelledby="h-ov-frq"] .ov-empty p')), 'overview: the free-response summary has its empty state')
    ok(await p.locator('main button', { hasText: /^Reset/ }).count() === 0 && await p.locator('main a[href="#history"]').count() >= 1, 'overview: links to Progress with no second reset button')
    ok(await unnamed(p) === 0, 'overview: every button and link has a name')
    await p.screenshot({ path: SHOTS + 'tab-overview-empty.png', fullPage: true })
  })

  // ---- some real work: a quick test through the Practice page, three adaptive answers and one self-scored FRQ ----
  const FRQ = await p.evaluate(() => Object.keys(App.S.B.frq)[0])
  await step('overview: a quick test, adaptive answers and an FRQ score', async () => {
    await startQuick(p)
    const n = await finishTest(p, i => i % 3 === 0) // 5 of 15 right
    ok(n === 15, 'overview: the quick check ran with 15 questions')
    await go(p, 'adaptive'); await p.waitForSelector('.ad-q .choice')
    for (let i = 0; i < 3; i++) {
      const c = await p.evaluate(() => { const it = App.Adaptive.current(); return { k: Engine.keyPos(it), n: document.querySelectorAll('.ad-q .choice').length } })
      await p.locator('.ad-q .choice[data-pos="' + (i === 1 ? (c.k + 1) % c.n : c.k) + '"]').click()
      await btn(p, 'Check answer').click()
      await p.waitForSelector('.ad-fb')
      await btn(p, 'Next question').click()
      await p.waitForSelector('.ad-q .choice:not([disabled])')
    }
    await go(p, 'frq-' + FRQ); await p.waitForSelector('.frq-part')
    await btn(p, 'Show scoring guide and model answers').click()
    await p.waitForSelector('.frq-score')
    await p.locator('.frq-score .rubric input[type=checkbox]').nth(0).check()
    await btn(p, 'Save this score').click()
    await p.waitForTimeout(250)
    const s = await p.evaluate(id => ({ hist: App.S.state.history.length, ad: App.S.state.adaptive.n, log: (App.S.state.frqLog[id] || []).length }), FRQ)
    ok(s.hist === 1 && s.ad === 3 && s.log === 1, 'overview: one finished test, 3 adaptive answers and 1 FRQ score are stored')
    // the Progress page still lists only the test, and its unit bars count the adaptive answers too (15 + 3)
    await go(p, 'history'); await p.waitForSelector('.list li')
    const prog = await p.evaluate(() => ({ items: document.querySelectorAll('main .list li').length,
      answers: [...document.querySelectorAll('main table.bars td.val span')].map(x => /^(\d+)\/(\d+)$/.exec(x.textContent.trim())).filter(Boolean).reduce((t, m) => t + +m[2], 0),
      fa: Object.values(App.S.state.topics).reduce((t, x) => t + (x.fa || 0), 0) }))
    ok(prog.items === 1 && prog.answers === 18 && prog.fa > 0, 'overview: Progress lists 1 test (no entry for practice) and its unit bars count 18 answers, test plus adaptive; the FRQ score reached the topic statistics (' + JSON.stringify(prog) + ')')
  })

  await step('overview: the page reflects the work', async () => {
    await go(p, 'overview'); await p.waitForSelector('main .page.overview .ov-weak')
    const want = await p.evaluate(id => {
      const st = App.S.state, last = st.history[st.history.length - 1], rows = Engine.topicLevels(st), an = Engine.analyze(st, null), byId = {}
      rows.forEach(r => { byId[r.id] = r })
      const log = st.frqLog[id], f = App.S.B.frq[id]
      return { pct: UI.pct(last.pct), title: last.title, id: last.id,
        answered: Object.values(st.seen).reduce((t, s) => t + s.n, 0), solid: rows.filter(r => r.status === 'strong' || r.status === 'solid').length,
        weak: an.weak.map(t => byId[t.id]).filter(r => r.miss.length || r.level === 'weak').map(r => r.id),
        units: an.units.map(u => String(u.a)), pts: log[log.length - 1].pts, max: f.points, frqTitle: Rich.plain(f.title), miss: Object.keys(st.seen).filter(k => 'la' in st.seen[k]).length }
    }, FRQ)
    const t1 = await tile(p, 'Latest test'), t2 = await tile(p, 'Free-response points, self-scored'), t3 = await tile(p, 'Topics at 80% or better'), t5 = await tile(p, 'Questions answered'), t6 = await tile(p, 'Time studied')
    ok(t1.v === want.pct && t1.s.indexOf(want.title) === 0 && /^(AP estimate|Too short for an AP estimate)/.test(t1.ap), 'overview: the latest-test tile shows ' + t1.v + ', the title and date and the AP estimate line (' + t1.ap + ')')
    ok(/See results/.test(t1.act), 'overview: the latest-test tile opens that test’s results')
    ok(t2.v.replace(/\s/g, '') === want.pts + '/' + want.max && /^Latest attempt on 1 of \d+ questions/.test(t2.s), 'overview: the free-response tile shows ' + t2.v + ' on 1 question')
    ok(t3.v.replace(/\s/g, '') === want.solid + '/91', 'overview: topics at 80% or better reads ' + t3.v)
    ok(t5.v === String(want.answered) && /3 in adaptive practice/.test(t5.s) && /1 free-response attempt/.test(t5.s), 'overview: questions answered reads ' + t5.v + ' (' + t5.s + ')')
    ok(t6.v !== '0 min' && /in adaptive practice/.test(t6.s), 'overview: time studied counts the test (' + t6.v + ': ' + t6.s + ')')
    const shown = await p.locator('.ov-weak h3 .tid').allInnerTexts()
    ok(want.weak.length > 0 && shown.join() === want.weak.slice(0, 5).join(), 'overview: weak topics in the follow-up quizzes’ order: ' + shown.join(', ') + ' (of ' + want.weak.length + ')')
    const first = p.locator('.ov-weak').first(), fid = shown[0]
    ok(await first.locator('a[href="#adaptive-' + fid + '"]').count() === 1 && await first.locator('a[href="#guide-' + fid + '"]').count() === 1, 'overview: a weak topic links to adaptive practice and the study guide for ' + fid)
    ok(await first.locator('.chip').count() >= 1 && /right on the latest try|free-response points/.test(await first.innerText()), 'overview: a weak topic shows its level chip and counts')
    // a choice written as text is quoted; a choice drawn as a picture is named by its letter in “See the question”
    const why = await p.locator('.ov-why').first().innerText().catch(() => '')
    ok((/^You chose “/.test(why) && /The correct answer was “/.test(why)) || (/^You chose [A-D] \(lettered as in “See the question”\)\./.test(why) && /The correct answer was [A-D]\.$/.test(why)),
      'overview: a missed question says what was chosen, why it is wrong and the right answer (' + why.slice(0, 50) + '…)')
    if (want.weak.length > 5) {
      await p.getByRole('button', { name: 'Show all ' + want.weak.length + ' topics that need work' }).click()
      ok(await p.locator('.ov-weak').count() === want.weak.length, 'overview: “Show all” lists every topic that needs work')
    }
    // the first weak topic's misses can all be generated calculations, which have no fixed question to show
    await p.locator('.ov-miss .ov-miss-acts').getByRole('button', { name: 'See the question' }).first().click()
    await p.waitForSelector('.dlg .explain')
    ok(await p.locator('.dlg h3.q-num').textContent() === 'The question you missed' && await p.locator('.dlg .choice').count() >= 4, 'overview: “See the question” opens it with its choices and explanation')
    await p.keyboard.press('Escape'); await p.waitForTimeout(150)
    ok(await p.locator('.dlg').count() === 0, 'overview: Escape closes the question')

    const unitA = await p.locator('.ov-units tbody td.num b').allInnerTexts()
    ok(unitA.join() === want.units.join(), 'overview: the unit table counts answers per unit: ' + unitA.join(', '))
    ok(await p.locator('details.ov-unit').count() === 9 && await p.locator('.ov-topics tbody tr').count() === 91, 'overview: 91 topic rows in nine unit groups')
    await p.getByRole('radio', { name: 'Weakest first' }).click()
    const rowsW = await p.evaluate(() => [...document.querySelectorAll('.ov-topics tbody tr')].map(tr => ({ id: tr.querySelector('.tid').textContent, pct: tr.querySelector('.ov-barcell + td').textContent })))
    const pcts = rowsW.filter(r => r.pct).map(r => parseInt(r.pct, 10))
    ok(rowsW.length === 91 && pcts.every((v, i) => !i || v >= pcts[i - 1]) && await p.getByRole('radio', { name: 'Weakest first' }).getAttribute('aria-checked') === 'true', 'overview: “Weakest first” lists all 91 topics from the lowest score up (' + rowsW[0].id + ' ' + rowsW[0].pct + ' first)')
    ok(await p.getByRole('radio', { name: 'Weakest first' }).getAttribute('tabindex') === '0' && await p.getByRole('radio', { name: 'By unit' }).getAttribute('tabindex') === '-1', 'overview: only the chosen order is a tab stop (radio group)')
    await p.keyboard.press('ArrowLeft')
    ok(await p.getByRole('radio', { name: 'By unit' }).getAttribute('aria-checked') === 'true' && await p.evaluate(() => document.activeElement.textContent) === 'By unit' && await p.locator('details.ov-unit').count() === 9,
      'overview: an arrow key switches back to the unit groups and keeps focus on the choice')
    const diff = await p.locator('section[aria-labelledby="h-ov-kind"] .card').nth(1).innerText()
    ok(/Straightforward/.test(diff) && /Exam level/.test(diff) && /\d+ \/ \d+/.test(diff), 'overview: by difficulty shows text values')
    ok(await p.locator('section[aria-labelledby="h-ov-kind"] .card').first().locator('.bar').count() >= 4, 'overview: by question type lists the skills')
    const frq = p.locator('.ov-frq li')
    ok(await frq.count() === 1 && await frq.locator('a[href="#frq-' + FRQ + '"]').count() === 1 && (await frq.innerText()).indexOf('Scored ' + want.pts + ' / ' + want.max) >= 0, 'overview: the free-response summary shows the scored question with Scored ' + want.pts + ' / ' + want.max)
    ok(/^Finish two tests/.test(await text(p, 'section[aria-labelledby="h-ov-trend"] .ov-empty')) && /So far: /.test(await text(p, 'section[aria-labelledby="h-ov-trend"] .ov-empty')), 'overview: one test is not a trend yet, and the note says so')
    const hs = await headings(p)
    ok(!hs.skip && hs.h2.join(' / ') === 'At a glance / What you need to work on / Score trend / By unit / By topic / By question type and difficulty / Free response / Every finished test', 'overview: sections in order with no skipped heading level')
    ok(await unnamed(p) === 0 && await overflow(p) <= 0, 'overview: every control is named and nothing scrolls sideways')
    ok(await p.locator('main button', { hasText: /^Reset/ }).count() === 0, 'overview: with a finished test, resetting is left to the Progress page (no second Reset button)')
    const nextLabel = await p.locator('.ov-next .btn-primary').innerText()
    ok(!/^Start unit \d/.test(nextLabel), 'overview: the Next step button keeps “Unit” capitalised (' + nextLabel + ')')
    await p.screenshot({ path: SHOTS + 'tab-overview-data.png', fullPage: true })
    await p.getByRole('button', { name: 'See results: ' + want.title }).click(); await p.waitForTimeout(250)
    ok(/^#results/.test(await p.evaluate(() => location.hash)) && await p.locator('.score-tiles').count() === 1, 'overview: “See results” opens the attempt’s results page')
  })

  await step('overview: a Next step button starts a quiz', async () => {
    await go(p, 'overview'); await p.waitForSelector('.ov-next')
    const want = await p.evaluate(() => Engine.recommend(App.S.state, null).quizzes[0].config.title)
    const b = p.locator('.ov-next .btn-primary')
    ok(/^Start .+ \(about \d+ questions\)$/.test(await b.innerText()), 'overview: the first Next step button names the quiz and its size (' + await b.innerText() + ')')
    await b.click(); await p.waitForTimeout(250)
    const s = await p.evaluate(() => ({ hash: location.hash, title: App.S.session && App.S.session.title, stage: App.S.session && App.S.session.stage }))
    ok(s.hash === '#exam' && s.title === want && s.stage === 'intro' && await btn(p, 'Begin').count() === 1, 'overview: it opens “' + s.title + '” ready to begin')
  })

  await step('overview: a second test draws the score trend', async () => {
    await startQuick(p)
    await finishTest(p, i => i % 2 === 0) // 8 of 15 right
    await go(p, 'overview'); await p.waitForSelector('.ov-plot')
    ok(await p.locator('.ov-plot circle.ov-dot').count() === 2 && await p.locator('.ov-plot path.ov-line').count() === 1, 'overview: two tests draw two points joined by a line')
    ok(await p.locator('.ov-plot line.ov-ref').count() === 4 && (await p.$$eval('.ov-plot text.ov-apt', ts => ts.map(t => t.textContent))).join() === 'AP 2,AP 3,AP 4,AP 5', 'overview: the AP cut-offs are dashed reference lines with labels')
    const label = await p.locator('.ov-plot').getAttribute('aria-label')
    ok(/^Score trend: 2 tests/.test(label), 'overview: the chart has a text summary (' + label.slice(0, 60) + '…)')
    await p.locator('.ov-plot').focus(); await p.keyboard.press('End'); await p.waitForTimeout(80)
    const last = await p.evaluate(() => UI.pct(App.S.state.history[App.S.state.history.length - 1].pct))
    const tip = await text(p, '.ov-tip')
    ok(await p.locator('.ov-tip').isVisible() && tip.indexOf(last) >= 0 && (await text(p, '.ov-chart [aria-live]')).indexOf(last) >= 0, 'overview: the keyboard reads each test in a tooltip and a live region (' + tip.replace(/\s+/g, ' ') + ')')
    await p.keyboard.press('Home'); await p.keyboard.press('Escape'); await p.waitForTimeout(80)
    ok(!(await p.locator('.ov-tip').isVisible()), 'overview: Escape hides the tooltip')
    const box = await p.locator('.ov-plot svg').boundingBox()
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(80)
    ok(await p.locator('.ov-tip').isVisible(), 'overview: hovering the chart shows the tooltip')
    await p.mouse.move(5, 5)
    await p.locator('summary', { hasText: 'Show the scores as a table' }).click()
    ok(await p.locator('.ov-trend-table tbody tr').count() === 2, 'overview: the scores are also in a table')
  })

  await step('overview: adaptive practice on weak topics, phone and dark', async () => {
    await btn(p, 'Adaptive practice on my weak topics').click(); await p.waitForTimeout(250)
    ok(await p.evaluate(() => location.hash) === '#adaptive' && await p.locator('#ad-scope').inputValue() === 'weak', 'overview: “Adaptive practice on my weak topics” opens adaptive practice on My weak topics')
    await p.setViewportSize({ width: 375, height: 800 })
    await go(p, 'overview'); await p.waitForSelector('.ov-plot')
    await p.waitForTimeout(250)
    ok(await overflow(p) <= 0, 'overview: with results, no sideways scroll at 375 px')
    await p.screenshot({ path: SHOTS + 'tab-overview-data-375.png', fullPage: true })
    await p.locator('#theme-btn').click(); await p.waitForTimeout(200)
    ok(await overflow(p) <= 0 && await p.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'dark', 'overview: dark mode at 375 px, no sideways scroll')
    await p.screenshot({ path: SHOTS + 'tab-overview-data-375-dark.png', fullPage: true })
  })
  await p.context().close()

  // ---- practice only (no finished test): the Progress page has no Reset button yet, so this page offers it ----
  await step('overview: reset after practice only', async () => {
    const q = await fresh({ tag: 'overview-practice' })
    await q.goto(URL + '#home'); await ready(q)
    await q.evaluate(() => {
      const st = App.S.state
      ;['1.1', '3.4', '6.4'].forEach(t => { const it = Engine.pickOne(st, { topic: t, allowGen: false, allowAlso: false }); App.adaptRecord(it, (Engine.keyPos(it) + 1) % 4, { secs: 20 }) })
      // a missed question whose choices are pictures: named by letter, with the correct letter
      const fq = Object.values(App.S.B.q).find(x => x.choiceFigures && !x.set), it = Engine.itemFor(fq.id, st, {})
      App.recordOne(it, (Engine.keyPos(it) + 1) % 4, 20)
      window.__fig = { id: fq.id, topic: fq.topic, la: (fq.answer + 1) % 4, key: fq.answer }
    })
    await go(q, 'history')
    ok(await q.locator('main button', { hasText: /^Reset/ }).count() === 0, 'overview: (the Progress page has no Reset button before a test is finished)')
    await go(q, 'overview'); await q.waitForSelector('.ov-weak')
    const fig = await q.evaluate(() => window.__fig)
    const showAll = q.getByRole('button', { name: /^Show all/ }); if (await showAll.count()) await showAll.click()
    const figWhy = await q.evaluate(f => { const li = [...document.querySelectorAll('.ov-weak')].find(x => x.querySelector('h3 .tid').textContent === f.topic); const w = li && [...li.querySelectorAll('.ov-why')].map(x => x.textContent); return w ? w.join(' | ') : '' }, fig)
    ok(figWhy.indexOf('You chose ' + 'ABCD'[fig.la] + ' (lettered as in “See the question”).') >= 0 && figWhy.indexOf('The correct answer was ' + 'ABCD'[fig.key] + '.') >= 0 && figWhy.indexOf('“”') < 0,
      'overview: a missed picture choice is named by its letter, with the correct letter (' + figWhy.slice(0, 70) + '…)')
    // a topic whose latest multiple-choice answers are all right but whose free-response parts lost every point is on the list
    // for its recent results: its chip says Needs work (not Strong), here and in the Study guide
    const fx = await q.evaluate(() => {
      const st = App.S.state, f = App.S.B.frq['u1-frq1'], t = f.parts[0].topic
      for (let i = 0; i < 2; i++) { const it = Engine.pickOne(st, { topic: t, allowGen: false, allowAlso: false }); App.recordOne(it, Engine.keyPos(it), 20) }
      for (let i = 0; i < 3; i++) App.recordFrq(f.id, {})
      const r = Engine.topicLevels(st).find(x => x.id === t)
      return { t, status: r.status, miss: r.miss.length, level: r.level }
    })
    await go(q, 'home'); await go(q, 'overview'); await q.waitForSelector('.ov-weak')
    if (await showAll.count()) await showAll.click()
    const fxChip = await q.evaluate(t => { const li = [...document.querySelectorAll('.ov-weak')].find(x => x.querySelector('h3 .tid').textContent === t); return li ? li.querySelector('.ov-weak-head .chip').textContent : null }, fx.t)
    ok(fx.status === 'strong' && fx.miss === 0 && fx.level === 'weak' && fxChip === 'Needs work', 'overview: a topic on the list only for lost free-response points reads Needs work, not Strong (' + fx.t + ': ' + fxChip + ')')
    await go(q, 'guide'); await q.waitForSelector('.page.guide')
    ok(await q.evaluate(t => (document.querySelector('#gd-' + t.replace('.', '-') + ' .gd-entry-head .chip') || {}).textContent, fx.t) === 'Needs work', 'overview: the Study guide marks that topic the same way')
    await go(q, 'overview'); await q.waitForSelector('.ov-weak')
    const t5 = await tile(q, 'Time studied')
    ok(/in adaptive practice/.test(t5.s) && t5.v !== '0 min', 'overview: adaptive answer time counts in Time studied (' + t5.v + ')')
    const reset = q.locator('main button', { hasText: /^Reset progress$/ })
    ok(await reset.count() === 1, 'overview: with practice but no finished test, Results offers Reset progress')
    await reset.click()
    await q.locator('.dlg').getByRole('button', { name: 'Reset', exact: true }).click()
    await q.waitForTimeout(400)
    const after = await q.evaluate(() => ({ seen: Object.keys(App.S.state.seen).length, ad: App.S.state.adaptive.n, view: App.S.view, h1: document.querySelector('main h1').textContent }))
    ok(after.seen === 0 && after.ad === 0 && after.view === 'overview' && after.h1 === 'Your results', 'overview: Reset progress asks first, clears the practice and redraws Results')
    ok(await q.locator('main button', { hasText: /^Reset/ }).count() === 0 && (await tile(q, 'Questions answered')).v === '0', 'overview: after the reset the page is back to its empty state')
    await q.context().close()
  })
}
