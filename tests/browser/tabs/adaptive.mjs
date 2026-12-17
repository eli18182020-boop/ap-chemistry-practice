// Checks for the adaptive tab (#adaptive). Called by tests/browser/e2e-tabs.mjs; only this tab's builder edits this file.
// ctx: { browser, page (desktop, on the site), URL, SHOTS, ok(cond, msg), step(label, fn), errors, fresh({ width, height, dark, tag }) → new page with empty storage }
const ready = p => p.waitForFunction(() => window.App && App.S && App.S.ready, null, { timeout: 15000 })
/** The question on screen: id, displayed key position, repeat id, generator. */
const cur = p => p.evaluate(() => { const it = App.Adaptive.current(); return it ? { id: it.id, key: Engine.keyPos(it), repeat: it.repeat || null, gen: it.gen || null, topic: it.focus || it.topic } : null })
const text = (p, sel) => p.locator(sel).first().innerText().catch(() => '')
const ad = p => p.evaluate(() => { const A = App.S.state.adaptive; return { n: A.n, ok: A.ok, miss: A.miss.slice(), tp: JSON.parse(JSON.stringify(A.tp)), hist: App.S.state.history.length, seen: Object.keys(App.S.state.seen).length, cur: A.cur || null, scope: A.scope } })

export async function run ({ page, URL, SHOTS, ok, step, fresh }) {
  await page.evaluate(() => { location.hash = 'adaptive' })
  await page.waitForSelector('main .page.adaptive')
  ok((await page.locator('main h1').innerText()) === 'Adaptive practice', 'adaptive: the tab opens with its heading')
  await page.screenshot({ path: SHOTS + 'tab-adaptive.png', fullPage: true })
  const phone = await fresh({ width: 375, height: 800, tag: 'adaptive-phone' })
  await phone.goto(URL + '#adaptive')
  await phone.waitForSelector('main .page.adaptive')
  ok(await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'adaptive: no sideways scroll at 375 px')
  await phone.screenshot({ path: SHOTS + 'tab-adaptive-375.png', fullPage: true })
  await phone.context().close()

  await step('adaptive: controls', async () => {
    const sel = page.getByLabel('Topics to practise')
    ok(await sel.count() === 1, 'adaptive: the scope select is labelled “Topics to practise”')
    const info = await page.evaluate(() => ({ opts: [...document.querySelectorAll('#ad-scope option')].map(o => o.value), groups: document.querySelectorAll('#ad-scope optgroup').length, topics: App.S.B.topics.length,
      h2: [...document.querySelectorAll('main .adaptive h2')].map(x => x.textContent) }))
    ok(info.opts.slice(0, 11).join() === 'all,u1,u2,u3,u4,u5,u6,u7,u8,u9,weak' && info.opts.length === 11 + info.topics && info.groups === 9, 'adaptive: all topics in the course scope, each of the nine units, my weak topics, then every topic grouped by unit (' + info.opts.length + ' choices)')
    ok(await page.evaluate(() => document.querySelector('#ad-scope option[value="all"]').textContent) === 'All topics, Units 1–6 (57 topics)', 'adaptive: “All topics” follows the course scope, Units 1–6 by default')
    ok(info.h2[0] === 'What to practise' && /^Question \d+$/.test(info.h2[1]) && info.h2[2] === 'Mastery board', 'adaptive: headings in order: ' + info.h2.join(' / '))
    ok(await page.locator('.ad-stat dt').allInnerTexts().then(t => t.join() === 'Topics mastered,Answered here'), 'adaptive: the stats read Topics mastered and Answered here')
  })

  const p = await fresh({ tag: 'adaptive-flow' })
  await p.goto(URL + '#adaptive-6.4'); await ready(p)
  await p.waitForSelector('.ad-q .choice')

  await step('adaptive: one topic from the address', async () => {
    ok(await p.locator('#ad-scope').inputValue() === '6.4', 'adaptive: #adaptive-6.4 chooses topic 6.4')
    ok(await p.locator('.ad-row').count() === 1 && /^6\.4/.test(await text(p, '.ad-row .ad-name')), 'adaptive: the board shows that one topic')
    ok(await text(p, '.ad-stat dd') === '0 of 1', 'adaptive: Topics mastered reads 0 of 1')
    const head = await text(p, '.ad-q .q-head')
    ok(/6\.4 Heat Capacity and Calorimetry/.test(head) && /Level [123] of 3/.test(head), 'adaptive: the question shows its topic and level chips')
    ok(await p.evaluate(() => App.S.state.adaptive.scope) === '6.4', 'adaptive: the scope is remembered')
  })

  let missed = null
  await step('adaptive: answer right with the keyboard', async () => {
    const c = await cur(p)
    await p.keyboard.press(String(c.key + 1))
    ok(await p.locator('.choice[data-pos="' + c.key + '"]').getAttribute('aria-pressed') === 'true', 'adaptive: a number key chooses an answer')
    await p.keyboard.press('Enter')
    await p.waitForSelector('.ad-fb')
    ok(/^Correct\. That is 1 in a row on this topic, with 2 more to master it\./.test(await text(p, '.ad-fb')), 'adaptive: Enter checks; the feedback gives the streak')
    ok(await p.locator('.ad-live[role="status"][aria-live="polite"] .ad-fb').count() === 1, 'adaptive: the feedback is in a live region')
    ok(await p.evaluate(() => document.activeElement.classList.contains('ad-fb')), 'adaptive: focus moves to the feedback')
    const ex = await text(p, '.ad-q .explain')
    ok(/Why [A-D] is right/i.test(ex) && /Work it through/i.test(ex), 'adaptive: the full explanation follows')
    ok(await p.locator('.ad-row .ad-pip.on').count() === 1 && /^1 of 3 in a row/.test(await p.locator('.ad-row .ad-pips').getAttribute('aria-label')), 'adaptive: one streak dot is filled')
    const s = await ad(p)
    ok(s.n === 1 && s.ok === 1 && s.hist === 0 && s.seen === 1, 'adaptive: the answer counts in seen questions without a test in history')
    ok(await p.evaluate(() => Object.values(App.S.state.topics).reduce((t, x) => t + x.a, 0)) === 1, 'adaptive: the answer counts in the topic statistics')
    ok(/Answered here/.test(await text(p, '.ad-stats')) && /1, 100% correct/.test(await text(p, '.ad-stats')), 'adaptive: Answered here reads 1, 100% correct')
    await p.screenshot({ path: SHOTS + 'tab-adaptive-feedback.png', fullPage: true })
    await p.keyboard.press('n')
    await p.waitForTimeout(80)
    ok(await p.evaluate(() => document.activeElement.tagName === 'H2' && /Question 2/i.test(document.activeElement.textContent)), 'adaptive: N moves to the next question and focus goes to its heading')
  })

  await step('adaptive: answer right with the mouse, then wrong', async () => {
    let c = await cur(p)
    await p.locator('.choice[data-pos="' + c.key + '"]').click()
    await p.getByRole('button', { name: 'Check answer' }).click()
    ok(/2 in a row/.test(await text(p, '.ad-fb')) && await p.locator('.ad-row .ad-pip.on').count() === 2, 'adaptive: the second right answer fills two dots')
    await p.getByRole('button', { name: 'Next question' }).click()
    c = await cur(p)
    missed = c
    await p.locator('.choice[data-pos="' + ((c.key + 1) % 4) + '"]').click()
    await p.getByRole('button', { name: 'Check answer' }).click()
    const fb = await text(p, '.ad-fb')
    ok(/^Incorrect\. This topic goes back to zero in a row/.test(fb) && /will come back after three more questions/.test(fb), 'adaptive: a miss says the streak resets and the question comes back')
    ok(!c.gen || /new numbers/.test(fb), 'adaptive: a missed generated question comes back with new numbers' + (c.gen ? '' : ' (not generated this time)'))
    ok(await p.locator('.ad-q .q-head .chip-bad', { hasText: 'Incorrect' }).count() === 1 && await p.locator('.choice.is-wrong').count() === 1, 'adaptive: the wrong choice is marked with words as well as colour')
    ok(await p.locator('.ad-row .ad-pip.on').count() === 0, 'adaptive: the streak dots empty')
    ok(/1 missed question is waiting to come back/.test(await text(p, '.ad-legend')) && /1 missed to redo/.test(await text(p, '.ad-row')), 'adaptive: the board says one missed question is waiting')
  })

  await step('adaptive: reload keeps the question', async () => {
    await p.getByRole('button', { name: 'Next question' }).click()
    const before = await cur(p)
    await p.keyboard.press(String(((before.key + 2) % 4) + 1))
    await p.waitForTimeout(450) // the save is debounced
    await p.reload(); await ready(p); await p.waitForSelector('.ad-q .choice')
    const after = await cur(p)
    ok(after && after.id === before.id, 'adaptive: after a reload the same question is on screen')
    ok(await p.locator('.choice[aria-pressed="true"]').getAttribute('data-pos') === String((before.key + 2) % 4), 'adaptive: and the chosen answer is still chosen')
    await p.keyboard.press(String(after.key + 1)); await p.keyboard.press('Enter')
    ok(/^Correct/.test(await text(p, '.ad-fb')), 'adaptive: it can be answered after the reload')
  })
  let lastFb = ''
  await step('adaptive: the missed question comes back', async () => {
    let back = null
    for (let i = 0; i < 5 && !back; i++) {
      await p.getByRole('button', { name: 'Next question' }).click()
      const c = await cur(p)
      if (c.repeat) { back = c; break }
      await p.keyboard.press(String(c.key + 1)); await p.keyboard.press('Enter')
    }
    ok(!!back && back.repeat === (missed.gen ? 'g.' + missed.gen : missed.id), 'adaptive: the missed question is asked again within a few questions')
    ok(await p.locator('.ad-q .q-head .chip-warn', { hasText: 'Repeat of a question you missed' }).count() === 1, 'adaptive: it carries the “Repeat of a question you missed” chip')
    if (back) {
      await p.keyboard.press(String(back.key + 1)); await p.keyboard.press('Enter')
      lastFb = await text(p, '.ad-fb')
      ok(/come back once more later|off your repeat list/.test(lastFb), 'adaptive: a right repeat says when it comes back or that it is cleared')
    }
  })
  await step('adaptive: mastery and the completion card', async () => {
    let mastered = /topic 6\.4 is now mastered/.test(lastFb), doneCard = false
    for (let i = 0; i < 16 && !mastered; i++) {
      await p.getByRole('button', { name: 'Next question' }).click()
      const c = await cur(p)
      await p.keyboard.press(String(c.key + 1)); await p.keyboard.press('Enter')
      mastered = /topic 6\.4 is now mastered/.test(await text(p, '.ad-fb'))
    }
    ok(mastered, 'adaptive: three right in a row (with the miss redone) masters the topic')
    ok(await p.locator('.ad-row .chip-good', { hasText: 'Mastered' }).count() === 1 && await text(p, '.ad-stat dd') === '1 of 1', 'adaptive: the board shows Mastered and the stats 1 of 1')
    for (let i = 0; i < 6 && !doneCard; i++) {
      await p.getByRole('button', { name: 'Next question' }).click()
      doneCard = await p.locator('.ad-done').count() === 1
      if (!doneCard) { const c = await cur(p); await p.keyboard.press(String(c.key + 1)); await p.keyboard.press('Enter') }
    }
    ok(doneCard && await text(p, '.ad-done h2') === 'This topic is mastered', 'adaptive: the completion card appears when nothing is left to ask')
    const links = await p.$$eval('.ad-done a', as => as.map(a => [a.textContent.trim(), a.getAttribute('href')]))
    ok(JSON.stringify(links) === JSON.stringify([['Go to the timed tests', '#home'], ['Open the study guide', '#guide-6.4'], ['See results', '#overview']]), 'adaptive: it offers a timed test, the study guide for this topic and the results')
    await p.screenshot({ path: SHOTS + 'tab-adaptive-done.png', fullPage: true })
    await p.getByRole('button', { name: 'Keep practising these topics' }).click()
    ok(await p.locator('.ad-q .choice').count() === 4, 'adaptive: Keep practising brings questions back')
  })
  await step('adaptive: change the scope, show the answer', async () => {
    await p.locator('#ad-scope').focus()
    await p.locator('#ad-scope').selectOption('u1')
    await p.waitForTimeout(80)
    ok(await p.evaluate(() => location.hash) === '#adaptive-u1' && await p.locator('.ad-row').count() === 8, 'adaptive: choosing Unit 1 updates the address and shows its 8 topics')
    ok(await p.evaluate(() => document.activeElement.id) === 'ad-scope', 'adaptive: focus stays on the select')
    const c = await cur(p)
    ok(c && c.topic.startsWith('1.'), 'adaptive: the next question comes from Unit 1')
    // a choice made with the mouse: focus moves on to the question, so the answer keys answer instead of jumping to another scope
    await p.locator('#ad-scope').dispatchEvent('pointerdown')
    await p.locator('#ad-scope').selectOption('u2')
    await p.waitForTimeout(80)
    ok(await p.evaluate(() => document.activeElement.tagName === 'H2' && /^Question \d+/.test(document.activeElement.textContent)), 'adaptive: after a mouse choice of scope, focus moves to the question heading')
    const c2 = await cur(p)
    await p.keyboard.press(String(c2.key + 1))
    ok(await p.evaluate(() => App.S.state.adaptive.scope) === 'u2' && await p.locator('.choice[data-pos="' + c2.key + '"]').getAttribute('aria-pressed') === 'true', 'adaptive: then a number key chooses an answer and the scope stays Unit 2')
    await p.locator('#ad-scope').dispatchEvent('pointerdown')
    await p.locator('#ad-scope').focus()
    await p.keyboard.press('a')
    ok(await p.evaluate(() => App.S.state.adaptive.scope) === 'u2' && await p.locator('.choice[data-pos="0"]').getAttribute('aria-pressed') === 'true', 'adaptive: a letter key in a select opened with the mouse chooses A, not the “All topics” scope')
    await p.locator('#ad-scope').focus()
    await p.locator('#ad-scope').selectOption('u1')
    await p.waitForTimeout(80)
    ok(await p.evaluate(() => document.activeElement.id) === 'ad-scope' && await p.evaluate(() => App.S.state.adaptive.scope) === 'u1', 'adaptive: a keyboard choice of scope keeps focus in the select')
    await p.getByRole('button', { name: 'Show me the answer' }).click()
    ok(/^You asked to see the answer, so this counts as a miss/.test(await text(p, '.ad-fb')) && await p.locator('.ad-q .q-head .chip-bad', { hasText: 'Answer shown' }).count() === 1, 'adaptive: Show me the answer counts as a miss and says so')
  })

  await step('adaptive: reset', async () => {
    const before = await ad(p)
    await p.getByRole('button', { name: 'Reset adaptive progress' }).click()
    await p.locator('.dlg').getByRole('button', { name: 'Reset adaptive progress' }).click()
    await p.waitForTimeout(150)
    const s = await ad(p)
    ok(s.n === 0 && Object.values(s.tp).every(T => T.n === 0 && !T.mastered && !T.streak) && s.hist === before.hist && s.seen === before.seen, 'adaptive: reset clears only adaptive progress (answers and history are kept)')
    ok(s.miss.length >= 1 && s.miss.every(e => e.src === 't'), 'adaptive: questions whose latest answer is wrong come straight back to the repeat list')
    ok(/^0 of 8$/.test(await text(p, '.ad-stat dd')) && await p.locator('.ad-row .chip-good').count() === 0, 'adaptive: the stats and board start over')
    ok(await p.evaluate(() => document.activeElement && document.activeElement.textContent.trim()) === 'Reset adaptive progress', 'adaptive: focus returns to the reset button')
  })

  await step('adaptive: weak topics and unknown ids', async () => {
    const q = await fresh({ tag: 'adaptive-weak' })
    await q.goto(URL + '#adaptive'); await ready(q); await q.waitForSelector('.ad-q .choice')
    await q.locator('#ad-scope').selectOption('weak')
    ok(/You have no results yet, so this is using every topic in Units 1–6/.test(await text(q, '.ad-banner')) && await q.locator('.ad-banner').isVisible(), 'adaptive: with no results, My weak topics says so and uses every unit')
    ok(/My weak topics \(none yet\)/.test(await q.locator('#ad-scope option[value="weak"]').innerText()), 'adaptive: the choice says there are no weak topics yet')
    await q.evaluate(() => { location.hash = 'adaptive-zz' }); await q.waitForTimeout(120)
    ok(/There is no topic or unit called “zz”/.test(await text(q, '.ad-unknown')) && await q.locator('.ad-q').count() === 1, 'adaptive: an unknown id shows the page with a short note')
    await q.context().close()
  })

  await step('adaptive: Topics I asked about (from the Ask Claude tab)', async () => {
    const q = await fresh({ tag: 'adaptive-asked' })
    await q.goto(URL + '#adaptive'); await ready(q); await q.waitForSelector('.ad-q .choice')
    ok(await q.locator('#ad-scope option[value="asked"]').count() === 0, 'adaptive: “Topics I asked about” is not offered before any question was asked')
    await q.evaluate(() => { App.recordAsked(['6.4', '3.4']); App.rerender() })
    await q.waitForSelector('#ad-scope option[value="asked"]', { state: 'attached' })
    const opts = await q.evaluate(() => [...document.querySelectorAll('#ad-scope > option')].map(o => o.value + ':' + o.textContent))
    ok(opts.length === 12 && opts[10].startsWith('weak:') && opts[11] === 'asked:Topics I asked about (2)', 'adaptive: once topics were asked about, “Topics I asked about (2)” follows My weak topics')
    await q.locator('#ad-scope').focus()
    await q.locator('#ad-scope').selectOption('asked')
    await q.waitForTimeout(80)
    const r = await q.evaluate(() => ({ hash: location.hash, scope: App.S.state.adaptive.scope, rows: [...document.querySelectorAll('.ad-row .ad-tid')].map(x => x.textContent), stat: document.querySelector('.ad-stat dd').textContent, banner: document.querySelector('.ad-banner').hidden }))
    ok(r.hash === '#adaptive' && r.scope === 'asked' && r.rows.join() === '3.4,6.4' && r.stat === '0 of 2' && r.banner, 'adaptive: the scope holds exactly the asked topics (3.4, 6.4), 0 of 2 mastered, address #adaptive')
    // the same mastery rules: answer right until the set is done; every question comes from the asked topics
    const seenTopics = new Set()
    let doneCard = false
    for (let i = 0; i < 16 && !doneCard; i++) {
      doneCard = await q.locator('.ad-done').count() === 1
      if (doneCard) break
      const c = await cur(q)
      seenTopics.add(c.topic)
      await q.locator('.choice[data-pos="' + c.key + '"]').click()
      await q.getByRole('button', { name: 'Check answer' }).click()
      await q.getByRole('button', { name: 'Next question' }).click()
    }
    ok([...seenTopics].every(t => t === '3.4' || t === '6.4') && seenTopics.size === 2, 'adaptive: every question came from the asked topics (' + [...seenTopics].join(', ') + ')')
    ok(doneCard && await text(q, '.ad-done h2') === 'Every topic in this set is mastered' && await text(q, '.ad-stat dd') === '2 of 2', 'adaptive: three right in a row in each asked topic masters the set, as in any other scope')
    ok(await q.locator('.ad-done a', { hasText: 'Open the study guide' }).getAttribute('href') === '#guide', 'adaptive: the completion card links to the study guide')
    await q.reload(); await ready(q); await q.waitForSelector('.ad-q, .ad-done')
    ok(await q.evaluate(() => App.S.state.adaptive.scope === 'asked' && document.getElementById('ad-scope').value === 'asked'), 'adaptive: the scope is remembered after a reload')
    // Reset progress clears the asked topics: the choice goes away and every unit is used
    await q.evaluate(() => { App.resetAll() })
    await q.locator('.dlg').getByRole('button', { name: 'Reset', exact: true }).click()
    await q.waitForTimeout(200)
    await q.evaluate(() => { location.hash = 'topics' }); await q.waitForTimeout(100)
    await q.evaluate(() => { location.hash = 'adaptive' }); await q.waitForSelector('main .page.adaptive')
    ok(await q.evaluate(() => !document.querySelector('#ad-scope option[value="asked"]') && App.S.state.adaptive.scope === 'all'), 'adaptive: after Reset progress the choice is gone and the scope is every unit again')
    await q.context().close()
  })

  await step('adaptive: phone and dark mode', async () => {
    for (const dark of [false, true]) {
      const m = await fresh({ width: 375, height: 800, dark, tag: 'adaptive-375' + (dark ? '-dark' : '') })
      await m.goto(URL + '#adaptive-3.4'); await ready(m); await m.waitForSelector('.ad-q .choice')
      const c = await cur(m)
      await m.locator('.choice[data-pos="' + ((c.key + 1) % 4) + '"]').click()
      await m.getByRole('button', { name: 'Check answer' }).click()
      await m.waitForTimeout(400)
      ok(await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'adaptive: no sideways scroll at 375 px after a check' + (dark ? ' (dark)' : ''))
      await m.screenshot({ path: SHOTS + 'tab-adaptive-375-checked' + (dark ? '-dark' : '') + '.png', fullPage: true })
      await m.context().close()
    }
  })
  await p.context().close()
}
