// Checks for the guide tab (#guide). Called by tests/browser/e2e-tabs.mjs; only this tab's builder edits this file.
// ctx: { browser, page (desktop, on the site), URL, SHOTS, ok(cond, msg), step(label, fn), errors, fresh({ width, height, dark, tag }) → new page with empty storage }
const ready = p => p.waitForFunction(() => window.App && App.S && App.S.ready, null, { timeout: 15000 })
const go = async (p, hash) => { await p.evaluate(h => { location.hash = h }, hash); await p.waitForSelector('main .page.guide'); await p.waitForTimeout(200) }
/** Waits until the lessons' extract (data/guide.json) has been added to the open guide. */
const lessonsIn = p => p.waitForFunction(() => document.querySelectorAll('.gd-entry[data-lesson]').length > 0, null, { timeout: 15000 })
/** A student who has answered a few questions through the app's own recorder: misses on 3.4, 6.4 and 1.5, one right on 2.7, three right on 4.5.
    Bank questions only (no generators), so two answers on a topic are always two different questions. */
async function seed (p) {
  await p.evaluate(() => {
    const st = App.S.state
    const ans = (t, ok) => { const it = Engine.pickOne(st, { topic: t, allowAlso: false, allowGen: false }); App.recordOne(it, ok ? Engine.keyPos(it) : (Engine.keyPos(it) + 1) % 4, 30) }
    ;[['3.4', 0], ['3.4', 0], ['6.4', 0], ['6.4', 0], ['1.5', 0], ['2.7', 1], ['4.5', 1], ['4.5', 1], ['4.5', 1]].forEach(([t, ok]) => ans(t, !!ok))
    App.saveState()
  })
}

export async function run ({ page, URL, SHOTS, ok, step, fresh }) {
  await page.evaluate(() => { location.hash = 'guide' })
  await page.waitForSelector('main .page.guide')
  ok((await page.locator('main h1').innerText()) === 'Study guide', 'guide: the tab opens with its heading')
  await page.screenshot({ path: SHOTS + 'tab-guide.png', fullPage: false })

  const p = await fresh({ tag: 'guide' })
  await p.goto(URL + '#home'); await ready(p)

  await step('guide: structure', async () => {
    await go(p, 'guide')
    const s = await p.evaluate(() => {
      const heads = [...document.querySelectorAll('main .page.guide h2')].map(e => e.textContent)
      const order = ['How to use this page before the final', 'What to expect on the AP exam', 'What to expect on your class tests'].concat(App.S.B.units.map(u => 'Unit ' + u.unit + ': ' + u.name), ['Writing free-response answers'])
      const levels = [...document.querySelectorAll('main .page.guide :is(h1,h2,h3,h4)')].map(e => +e.tagName[1])
      return { units: document.querySelectorAll('.gd-unit').length, h3: document.querySelectorAll('.gd-unit .gd-entry h3').length, topics: App.S.B.topics.length,
        orderOk: JSON.stringify(heads) === JSON.stringify(order), heads, jump: [...document.querySelectorAll('.gd-jump a')].map(a => a.getAttribute('href')),
        traps: document.querySelectorAll('.gd-unit .gd-traps li').length, trapBoxes: document.querySelectorAll('.gd-unit .gd-traps').length,
        noTopicClass: document.querySelectorAll('main .topic').length === 0, levelsOk: levels.every((l, i) => i === 0 || l <= levels[i - 1] + 1),
        practise: document.querySelectorAll('.gd-entry a[href^="#adaptive-"]').length, review: [...document.querySelectorAll('.gd-entry button')].filter(b => /Review card/.test(b.textContent)).length,
        withNotes: App.S.B.topics.filter(t => App.S.B.notes[t.id]).length, nUnits: App.S.B.units.length,
        bullets: [...document.querySelectorAll('.gd-entry')].filter(e => App.S.B.notes[e.getAttribute('data-topic')]).every(e => { const n = e.querySelectorAll('.gd-points > li').length + (e.querySelector('.gd-eqs') ? 1 : 0); return n >= 1 && n <= 8 }),
        foot: !!document.querySelector('main .page.guide .site-foot') && /not affiliated/.test(document.querySelector('.site-foot').textContent),
        eqNotes: document.querySelectorAll('.gd-eq-note').length, examples: [...document.querySelectorAll('.gd-eqs li')].some(li => /^Example/.test(li.textContent)) }
    })
    ok(s.units === 9 && s.nUnits === 9 && s.h3 === 91 && s.topics === 91, 'guide: all nine unit cards and 91 topic headings render (' + s.units + ' units, ' + s.h3 + ' topics)')
    ok(s.orderOk, 'guide: the cards come in order: how to use, AP exam, class tests, Units 1–9, free response' + (s.orderOk ? '' : ': ' + s.heads.join(' | ')))
    ok(s.levelsOk, 'guide: headings never skip a level')
    ok(JSON.stringify(s.jump) === JSON.stringify([1, 2, 3, 4, 5, 6, 7, 8, 9].map(u => '#guide-u' + u)), 'guide: the Jump-to row links to the nine units')
    ok(s.trapBoxes >= 6 && s.traps >= 45, 'guide: each unit with review cards ends with a traps box (' + s.trapBoxes + ' boxes, ' + s.traps + ' mistakes in all)')
    ok(s.practise === 91 && s.review === s.withNotes, 'guide: every topic has a Practise link, and every topic with a review card a Review card button (' + s.review + ' of ' + s.withNotes + ')')
    ok(s.bullets, 'guide: every topic shows 1–8 bullets (its must-know points plus one equations block)')
    ok(s.eqNotes > 20 && !s.examples, 'guide: equations are split into equation and gloss, and worked examples stay in the review cards')
    ok(s.noTopicClass, 'guide: no element uses the Topics view’s .topic class')
    ok(s.foot, 'guide: the footer disclaimer is there')
    const helper = await p.evaluate(() => ({ s: App.Guide.firstSentence('A mass of 4.18 g reacts vs. water. Then <i>more</i>.'), f: App.Guide.splitFormula('Coulomb\'s law: F ∝ q<sub>1</sub>q<sub>2</sub>/r<sup>2</sup> (q = charge)'),
      g: App.Guide.splitFormula('Total = (a) + (b) − (1 for each charge)') }))
    ok(helper.s === 'A mass of 4.18 g reacts vs. water.' && helper.f.label === 'Coulomb\'s law' && helper.f.eq === 'F ∝ q<sub>1</sub>q<sub>2</sub>/r<sup>2</sup>' && helper.f.note === '(q = charge)' && helper.g.note === '',
      'guide: the text helpers find the first sentence and split a formula without cutting an expression')
  })

  await step('guide: #guide-u4 scrolls to Unit 4', async () => {
    await go(p, 'guide-u4')
    await p.waitForTimeout(150)
    const m = await p.evaluate(() => { const r = document.getElementById('gd-u4').getBoundingClientRect(); return { top: r.top, y: scrollY, focus: document.activeElement && document.activeElement.id, cur: document.querySelector('.top-nav a[aria-current="page"]').getAttribute('href') } })
    ok(m.y > 500 && m.top >= 0 && m.top < 140 && m.focus === 'gd-u4-h' && m.cur === '#guide', '#guide-u4 scrolls Unit 4 to the top (top ' + Math.round(m.top) + ' px) and focuses its heading')
    await p.locator('.gd-jump a[href="#guide-u2"]').click(); await p.waitForTimeout(300)
    const m2 = await p.evaluate(() => ({ hash: location.hash, top: document.getElementById('gd-u2').getBoundingClientRect().top }))
    ok(m2.hash === '#guide-u2' && m2.top >= 0 && m2.top < 140, 'the Jump-to row moves to Unit 2')
    await p.evaluate(() => scrollTo(0, 0)); await p.locator('.gd-jump a[href="#guide-u2"]').click(); await p.waitForTimeout(200)
    ok(await p.evaluate(() => { const t = document.getElementById('gd-u2').getBoundingClientRect().top; return t >= 0 && t < 140 }), 'the same Jump-to link again still scrolls (no hash change)')
    await go(p, 'guide-6.4'); await p.waitForTimeout(150)
    const m3 = await p.evaluate(() => ({ top: document.getElementById('gd-6-4').getBoundingClientRect().top, focus: document.activeElement && document.activeElement.id }))
    ok(m3.top >= 0 && m3.top < 140 && m3.focus === 'gd-h-6-4', '#guide-6.4 scrolls to topic 6.4 and focuses its heading')
    const sticky = await p.evaluate(() => { const r = document.querySelector('.gd-jump').getBoundingClientRect(); return r.top >= -1 && r.top < 4 })
    ok(sticky, 'the Jump-to row stays at the top while reading')
  })

  await step('guide: unknown ids', async () => {
    await go(p, 'guide-qq')
    const u = await p.evaluate(() => ({ note: (document.querySelector('.gd-unknown') || {}).textContent || '', y: scrollY, units: document.querySelectorAll('.gd-unit').length }))
    ok(/qq/.test(u.note) && u.units === 9 && u.y === 0, '#guide-qq shows the whole guide from the top with a short note')
  })

  await step('guide: nine units, the AP exam card and the course scope', async () => {
    await go(p, 'guide')
    const s = await p.evaluate(() => {
      const rows = [...document.querySelectorAll('.gd-weights tbody tr')]
      return { rows: rows.length, names: rows.map(r => r.querySelector('th').textContent), sum: rows.reduce((t, r) => t + parseInt(r.cells[2].textContent, 10), 0),
        weights: rows.map(r => r.cells[1].textContent), want: App.S.B.units.map(u => u.weight), units: App.S.B.units.map(u => 'Unit ' + u.unit + ': ' + u.name),
        exam: document.getElementById('gd-exam').textContent, cls: document.getElementById('gd-class').textContent,
        gap: [...document.querySelectorAll('.gd-jump li')].map(li => li.classList.contains('gd-jump-gap')), scope: (document.querySelector('.gd-scope') || {}).textContent || '',
        overviews: [...document.querySelectorAll('.gd-unit')].filter(u => u.querySelector('.gd-overview')).length }
    })
    ok(s.rows === 9 && JSON.stringify(s.names) === JSON.stringify(s.units) && JSON.stringify(s.weights) === JSON.stringify(s.want) && s.sum === 60, 'the AP exam card lists the nine unit weights from the data, with the Full AP exam’s question counts adding up to 60')
    ok(/60 multiple-choice questions in 90 minutes/.test(s.exam) && /7 free-response questions \(3 long, 4 short\) in 105 minutes/.test(s.exam), 'the AP exam card describes the full exam: 60 MCQ in 90 min, 7 FRQ (3 long, 4 short) in 105 min')
    ok(/Units 1–6/.test(s.cls) && /23 multiple-choice questions/.test(s.cls), 'the class-test card stays about the class format and Units 1–6')
    ok(s.overviews === 9, 'every unit card opens with its one-line overview (Units 1–9)')
    ok(JSON.stringify(s.gap) === JSON.stringify([false, false, false, false, false, false, true, false, false]) && /Units 1–6/.test(s.scope) && /Units 7–9/.test(s.scope), 'with the semester scope the Jump-to row sets Units 7–9 apart and a note says so (every unit is still there)')
    await p.evaluate(() => { App.S.state.prefs.courseScope = 'full'; App.saveState() })
    await p.evaluate(() => { location.hash = 'home' }); await p.waitForSelector('main .preset'); await go(p, 'guide')
    const full = await p.evaluate(() => ({ gap: document.querySelectorAll('.gd-jump li.gd-jump-gap').length, scope: !!document.querySelector('.gd-scope'), units: document.querySelectorAll('.gd-unit').length }))
    ok(full.gap === 0 && !full.scope && full.units === 9, 'with the full-course scope there is no gap and no note')
    await p.evaluate(() => { delete App.S.state.prefs.courseScope; App.saveState() })
  })

  await step('guide: lessons, equations and key terms', async () => {
    await go(p, 'guide'); await lessonsIn(p)
    const s = await p.evaluate(async () => {
      const lx = (await (await fetch('data/guide.json')).json()).topics, B = App.S.B
      const learnOf = id => [...document.querySelectorAll('#gd-' + id.replace('.', '-') + ' .gd-acts a')].filter(a => /Learn this topic/.test(a.textContent))
      const withLesson = B.topics.filter(t => lx[t.id]).map(t => t.id), without = B.topics.filter(t => !lx[t.id]).map(t => t.id)
      const units = B.units.map(u => {
        const sec = document.getElementById('gd-u' + u.unit), terms = new Set()
        B.topics.filter(t => t.unit === u.unit && lx[t.id]).forEach(t => lx[t.id].terms.forEach(x => terms.add(x[0].replace(/<[^>]+>/g, '').toLowerCase())))
        return { unit: u.unit, want: terms.size, got: sec.querySelectorAll('.gd-gloss .gd-gl').length, sheet: sec.querySelectorAll('.gd-sheet li:not(.gd-sheet-note)').length, none: !!sec.querySelector('.gd-sheet-none') }
      })
      const acts = id => [...document.querySelectorAll('#gd-' + id.replace('.', '-') + ' .gd-acts > *')].map(x => x.textContent.replace(/:.*/, '').trim())
      const e83 = document.getElementById('gd-8-3')
      return { withLesson: withLesson.length, linksOk: withLesson.every(id => learnOf(id).length === 1 && learnOf(id)[0].getAttribute('href') === '#learn-' + id),
        noBroken: without.every(id => learnOf(id).length === 0), without, idx: withLesson.every(id => App.Learn.hasLesson(id) !== false), units,
        order: acts(withLesson[0]), why: e83.querySelectorAll('.gd-eq-why a[href="#learn-8.3-full"]').length, whyAll: !!e83.querySelector('a.gd-eqs-why[href="#learn-8.3-full"]'),
        named: [...e83.querySelectorAll('.gd-eqs li.gd-eq-has')].every(li => li.querySelector('.gd-eq-label') && li.querySelector('.gd-eq-why')),
        details: e83.querySelectorAll('.gd-fold-details .gd-details li').length, want83: lx['8.3'].details.length, hidden83: e83.querySelector('.gd-fold-details .gd-fold-body').hidden,
        match: App.Guide.matchEq('PV = nRT (P = pressure)', [['Combined gas law', 'P<sub>1</sub>V<sub>1</sub>/T<sub>1</sub> = P<sub>2</sub>V<sub>2</sub>/T<sub>2</sub>'], ['Ideal gas law', 'PV = nRT']]),
        named2: App.Guide.matchEq('Percent ionization = ([H<sub>3</sub>O<sup>+</sup>]/[HA]) × 100%', [['Ka', 'K = x'], ['Percent ionization', '% ionization = (x / C<sub>0</sub>) × 100%']]),
        nomatch: App.Guide.matchEq('F ∝ q<sub>1</sub>q<sub>2</sub>/r<sup>2</sup>', [['Ideal gas law', 'PV = nRT']]) }
    })
    ok(s.withLesson > 0 && s.linksOk && s.idx, 'every topic with a lesson has one “Learn this topic” link to #learn-<topic> (' + s.withLesson + ' topics)')
    ok(s.noBroken, 'a topic without a lesson yet has no Learn link (' + (s.without.join(', ') || 'none missing now') + ')')
    ok(JSON.stringify(s.order) === JSON.stringify(['Learn this topic', 'Practise this topic', 'Review card', 'Recap', 'Review']), 'the topic links read: Learn this topic, Practise this topic, Review card, Recap, Review (the Daily review): ' + s.order.join(', '))
    ok(s.units.every(u => u.got === u.want), 'each unit’s glossary has every distinct key term of its lessons, once (' + s.units.map(u => 'U' + u.unit + ' ' + u.got).join(', ') + ')')
    ok(s.units.every(u => u.none === !u.sheet) && s.units.filter(u => u.sheet).length >= 7 && s.units.find(u => u.unit === 8).sheet >= 8 && s.units.find(u => u.unit === 5).sheet === 4,
      'each unit shows its lines of the AP equation sheet, or says none of it is printed there (' + s.units.map(u => 'U' + u.unit + ' ' + u.sheet).join(', ') + ')')
    ok(s.why >= 3 && s.whyAll && s.named, 'each equation the 8.3 lesson explains has its name and a “Why it works” link, plus one link to all of them (' + s.why + ')')
    ok(s.details === Math.min(3, s.want83) && s.hidden83, 'the first three little things of the lesson sit in a closed fold-out')
    ok(s.match === 1 && s.named2 === 1 && s.nomatch === -1, 'App.Guide.matchEq pairs a review-card formula with the lesson equation it states (by its sides or its name), and nothing else')
    // a fold-out opens with the keyboard and says so
    const btn = p.locator('#gd-8-3 .gd-fold-details .gd-fold-btn')
    await btn.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(100)
    ok(await p.evaluate(() => { const b = document.querySelector('#gd-8-3 .gd-fold-details .gd-fold-btn'); return b.getAttribute('aria-expanded') === 'true' && !document.getElementById(b.getAttribute('aria-controls')).hidden }), 'Enter on a fold-out button opens it (aria-expanded and aria-controls)')
    await p.getByRole('button', { name: 'Open every fold-out' }).click(); await p.waitForTimeout(100)
    ok(await p.evaluate(() => [...document.querySelectorAll('.gd-fold-body')].every(b => !b.hidden) && document.querySelector('.gd-fold-all').getAttribute('aria-pressed') === 'true'), '“Open every fold-out” opens them all')
    await p.getByRole('button', { name: 'Close every fold-out' }).click(); await p.waitForTimeout(100)
    ok(await p.evaluate(() => [...document.querySelectorAll('.gd-fold-body')].every(b => b.hidden)), 'and closes them again')
    // "Why it works" opens the full lesson at that equation
    await p.locator('#gd-3-4 .gd-eq-why a').first().click()
    await p.waitForFunction(() => document.activeElement && /^ln-eq-\d+-h$/.test(document.activeElement.id || ''), null, { timeout: 10000 }).catch(() => {})
    const d = await p.evaluate(() => ({ hash: location.hash, focus: document.activeElement && document.activeElement.id, top: document.activeElement && document.activeElement.getBoundingClientRect().top }))
    ok(d.hash === '#learn-3.4-full' && /^ln-eq-\d+-h$/.test(d.focus || '') && d.top >= 0 && d.top < 300, '“Why it works” opens the full 3.4 lesson at that equation and focuses its heading (' + d.focus + ')')
    await p.goBack(); await p.waitForSelector('main .page.guide')
  })

  await step('guide: what is learned, and the not-learned filter', async () => {
    await go(p, 'guide'); await lessonsIn(p)
    const before = await p.evaluate(() => ({ line: document.querySelector('#gd-u1 .gd-unit-learned').textContent, want: App.Guide.unitStatus(App.S.B, 1),
      meter: document.querySelector('#gd-u1 .gd-unit-meter').getAttribute('aria-valuetext'), n: App.S.B.topics.filter(t => t.unit === 1).length }))
    ok(before.line === ' · ' + before.want.learned + ' of ' + before.n + ' topics learned' && before.meter === before.want.learned + ' of ' + before.n + ' topics learned', 'each unit card says how many of its topics are learned, in words and on a bar (' + before.line.trim() + ')')
    // the student finishes the 1.1 lesson (the Learn tab's saved progress), and the guide updates at once
    await p.evaluate(async () => { await App.Learn.load(); App.Learn.progress().done['1.1'] = Date.now(); App.emit('learn', { topic: '1.1' }) })
    await p.waitForTimeout(200)
    const after = await p.evaluate(() => ({ st: App.Guide.topicStatus('1.1'), chip: (document.querySelector('#gd-1-1 .gd-st') || {}).textContent || '', line: document.querySelector('#gd-u1 .gd-unit-learned').textContent,
      want: App.Guide.unitStatus(App.S.B, 1).learned, track: !!(window.App.Track && App.Track.topic) }))
    ok(after.track || after.st.learned, 'without the course tracker, a finished lesson counts as learned')
    ok(after.chip.indexOf(after.st.label) === 0 && (after.st.status === 'new' || after.chip), 'topic 1.1 shows its status chip (' + (after.chip || 'none') + ')')
    ok(after.line === ' · ' + after.want + ' of ' + before.n + ' topics learned', 'the unit line follows (' + after.line.trim() + ')')
    const nt = p.locator('.gd-new-toggle')
    await nt.click(); await p.waitForTimeout(150)
    const on = await p.evaluate(() => {
      const learned = App.S.B.topics.filter(t => App.Guide.topicStatus(t.id).learned).map(t => t.id)
      const shown = [...document.querySelectorAll('.gd-entry')].filter(e => !e.hidden).map(e => e.dataset.topic)
      return { pressed: document.querySelector('.gd-new-toggle').getAttribute('aria-pressed'), learned, shown: shown.length, overlap: shown.filter(id => learned.includes(id)).length, total: App.S.B.topics.length,
        status: document.querySelector('.gd-status').textContent }
    })
    ok(on.pressed === 'true' && on.overlap === 0 && on.shown === on.total - on.learned.length, '“Show only topics I have not learned yet” hides the learned topics (' + on.shown + ' shown)')
    ok(/you have not learned yet/.test(on.status), 'the status line says what is shown: “' + on.status + '”')
    await nt.click(); await p.waitForTimeout(100)
    ok(await p.evaluate(() => document.querySelectorAll('.gd-entry:not([hidden])').length === App.S.B.topics.length), 'turning it off shows every topic again')
    await p.evaluate(() => { delete App.Learn.progress().done['1.1']; App.emit('learn', { topic: '1.1' }) }); await p.waitForTimeout(100)
  })

  await step('guide: lessons that are missing or cannot be read', async () => {
    // a build with one lesson only: the other topics get no Learn link and no glossary
    const q = await fresh({ tag: 'guide-few' })
    await q.context().route(/\/data\/guide\.json(\?.*)?$/, async route => {
      const r = await route.fetch(), d = await r.json()
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ v: 1, topics: { '1.1': d.topics['1.1'] } }) })
    })
    await q.goto(URL + '#guide'); await ready(q); await q.waitForSelector('main .page.guide'); await lessonsIn(q)
    const few = await q.evaluate(() => ({ learn: [...document.querySelectorAll('.gd-acts a')].filter(a => /Learn this topic/.test(a.textContent)).map(a => a.getAttribute('href')),
      glossaries: [...document.querySelectorAll('.gd-gloss')].map(g => g.closest('.gd-unit').dataset.unit), entries: document.querySelectorAll('.gd-entry').length }))
    ok(JSON.stringify(few.learn) === '["#learn-1.1"]' && JSON.stringify(few.glossaries) === '["1"]' && few.entries === 91, 'with one lesson written, only that topic links to a lesson and only its unit has key terms; all 91 topics still show')
    await q.context().close()
    // no extract at all (an older build): each unit's lesson file is read when the unit comes into view
    const r = await fresh({ tag: 'guide-noextract' })
    // (an unreadable file rather than a 404, so the suite's console-error check stays quiet)
    await r.context().route(/\/data\/guide\.json(\?.*)?$/, route => route.fulfill({ status: 200, contentType: 'application/json', body: 'not json' }))
    await r.goto(URL + '#guide-u2'); await ready(r); await r.waitForSelector('main .page.guide')
    await r.waitForFunction(() => document.querySelector('#gd-u2 .gd-gloss') && document.querySelector('#gd-u2 .gd-entry[data-lesson]'), null, { timeout: 15000 }).catch(() => {})
    const fb = await r.evaluate(() => ({ u2: !!document.querySelector('#gd-u2 .gd-gloss'), learn: document.querySelectorAll('#gd-u2 .gd-learn').length, u9: !!document.querySelector('#gd-u9 .gd-gloss') }))
    ok(fb.u2 && fb.learn > 0 && !fb.u9, 'without data/guide.json the guide reads a unit’s lessons when that unit is on screen (Unit 2 has its links and key terms; Unit 9 is not read yet)')
    await r.context().close()
  })

  await step('guide: reference dialogs and review cards', async () => {
    await go(p, 'guide')
    await p.getByRole('button', { name: 'Equation sheet', exact: true }).click(); await p.waitForTimeout(150)
    const eq = await p.evaluate(() => ({ sel: (document.querySelector('.dlg [role="tab"][aria-selected="true"]') || {}).textContent, sheet: !!document.querySelector('.dlg .sheet-ref') }))
    ok(eq.sel === 'Equations and constants' && eq.sheet, 'Equation sheet opens the reference with the equations showing')
    await p.keyboard.press('Escape'); await p.waitForTimeout(100)
    await p.getByRole('button', { name: 'Periodic table' }).click(); await p.waitForTimeout(150)
    ok(await p.evaluate(() => !!document.querySelector('.dlg .ptable')), 'Periodic table opens the reference with the table showing')
    await p.keyboard.press('Escape'); await p.waitForTimeout(100)
    await p.locator('#gd-3-4').getByRole('button', { name: /Review card/ }).click(); await p.waitForTimeout(150)
    const note = await p.evaluate(() => ({ title: (document.querySelector('.dlg-head h2') || {}).textContent, card: !!document.querySelector('.dlg .notecard') }))
    ok(note.title === '3.4 Ideal Gas Law' && note.card, 'Review card opens the existing review-card panel for that topic')
    await p.keyboard.press('Escape'); await p.waitForTimeout(100)
    ok(await p.locator('.dlg').count() === 0, 'Escape closes the panel')
  })

  await step('guide: weak-topics filter', async () => {
    const t0 = await p.evaluate(() => ({ disabled: document.querySelector('.gd-weak-toggle').disabled, status: document.querySelector('.gd-status').textContent }))
    ok(t0.disabled && /No topics are marked weak/.test(t0.status), 'with no results yet the filter is off and says why')
    await p.goto(URL + '#home'); await ready(p)
    await seed(p)
    await go(p, 'guide')
    // the same list as “What you need to work on” on the Results tab: the engine's weak ranking, kept when a latest answer is wrong or the recent results are weak
    const want = await p.evaluate(() => { const rows = {}; Engine.topicLevels(App.S.state).forEach(r => { rows[r.id] = r }); return Engine.analyze(App.S.state, null).weak.filter(s => rows[s.id].miss.length || rows[s.id].level === 'weak').map(s => s.id).sort() })
    const marks = await p.evaluate(() => [...document.querySelectorAll('.gd-entry.gd-weak')].map(e => e.dataset.topic).sort())
    const chips = await p.evaluate(() => { const rows = {}; Engine.topicLevels(App.S.state).forEach(r => { rows[r.id] = r }); const c = id => (document.querySelector('#gd-' + id.replace('.', '-') + ' .gd-entry-head .chip:not(.gd-st)') || {}).textContent
      return { t34: c('3.4'), t15: c('1.5'), want15: rows['1.5'].label, t27: c('2.7'), t45: c('4.5'), count34: (document.querySelector('#gd-3-4 .gd-entry-head .fine') || {}).textContent,
        first34: (document.querySelector('#gd-3-4 .gd-entry-head .chip') || {}).textContent } })
    ok(JSON.stringify(want) === JSON.stringify(marks) && JSON.stringify(marks) === JSON.stringify(['1.5', '3.4', '6.4']), 'the topics with a wrong latest answer are marked, as on the Results tab: ' + marks.join(', '))
    ok(!marks.includes('2.7') && !marks.includes('4.5'), 'a topic answered right (once, or every time) is not marked weak')
    ok(chips.t34 === 'Needs work' && chips.first34 === 'Needs work' && chips.t15 === chips.want15 && chips.count34 === '0 of 2 right on the latest try' && !chips.t27 && !chips.t45, 'weak topics carry the Results tab’s status chip (first in the row) with words and counts (' + chips.t34 + ', ' + chips.count34 + '; ' + chips.t15 + '); other topics have none')
    ok(await p.evaluate(() => [...document.querySelectorAll('.gd-jump a')].map(a => a.innerText.replace(/\s+/g, ' ')).join('|')) === [1, 2, 3, 4, 5, 6, 7, 8, 9].map(u => 'Unit ' + u).join('|'), 'the Jump-to links read “Unit 1” … “Unit 9”, with a space')
    const toggle = p.locator('.gd-weak-toggle')
    await toggle.click(); await p.waitForTimeout(150)
    const on = await p.evaluate(() => ({ pressed: document.querySelector('.gd-weak-toggle').getAttribute('aria-pressed'), shown: [...document.querySelectorAll('.gd-entry')].filter(e => !e.hidden && e.offsetParent).map(e => e.dataset.topic).sort(),
      status: document.querySelector('.gd-status').textContent, none: [...document.querySelectorAll('.gd-none')].filter(e => !e.hidden).length, live: document.querySelector('.gd-status').getAttribute('aria-live') }))
    ok(on.pressed === 'true' && JSON.stringify(on.shown) === JSON.stringify(want), 'Show only my weak topics hides every other topic (' + on.shown.length + ' shown)')
    ok(/Showing only your 3 weak topics, in Units 1, 3 and 6/.test(on.status) && /Results page/.test(on.status) && on.live === 'polite', 'the status line (aria-live) says what is shown: “' + on.status + '”')
    ok(on.none === 6, 'units without a weak topic say so (Units 2, 4, 5, 7, 8 and 9)')
    await p.screenshot({ path: SHOTS + 'tab-guide-weak.png', fullPage: false })
    await go(p, 'guide-u3')
    ok(await p.evaluate(() => document.querySelector('.gd-weak-toggle').getAttribute('aria-pressed') === 'true' && document.querySelectorAll('.gd-entry:not([hidden])').length === 3), 'the filter stays on when jumping to a unit')
    await go(p, 'guide-4.5')
    ok(await p.evaluate(() => !document.getElementById('gd-4-5').hidden && document.querySelector('.gd-weak-toggle').getAttribute('aria-pressed') === 'false'), 'a link to a topic that is not weak turns the filter off so the topic shows')
    await p.locator('.gd-weak-toggle').click(); await p.waitForTimeout(100); await p.locator('.gd-weak-toggle').click(); await p.waitForTimeout(100)
    ok(await p.evaluate(() => document.querySelectorAll('.gd-entry:not([hidden])').length === 91), 'turning the filter off shows all 91 topics again')
  })

  await step('guide: Practise opens adaptive on that topic', async () => {
    await go(p, 'guide')
    const before = await p.evaluate(() => ({ seen: Object.keys(App.S.state.seen).length, hist: App.S.state.history.length }))
    await p.locator('#gd-5-3 a', { hasText: 'Practise this topic' }).click()
    await p.waitForSelector('main .page.adaptive'); await p.waitForTimeout(200)
    const a = await p.evaluate(() => ({ hash: location.hash, arg: App.S.arg.topic, scope: App.S.state.adaptive.scope, cur: document.querySelector('.top-nav a[aria-current="page"]').getAttribute('href'), hist: App.S.state.history.length }))
    ok(a.hash === '#adaptive-5.3' && a.arg === '5.3' && a.scope === '5.3' && a.cur === '#adaptive', 'Practise this topic opens Adaptive scoped to 5.3 (' + JSON.stringify(a) + ')')
    ok(a.hist === before.hist, 'opening the guide and practising adds nothing to the test history')
  })

  await step('guide: print', async () => {
    await go(p, 'guide'); await lessonsIn(p)
    await p.emulateMedia({ media: 'print' })
    const pr = await p.evaluate(() => {
      const vis = e => !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0
      return { nav: vis(document.querySelector('.top-nav')), head: vis(document.querySelector('.app-head')), buttons: [...document.querySelectorAll('main button, main .btn')].filter(vis).length,
        jump: vis(document.querySelector('.gd-jump')), tools: vis(document.querySelector('.gd-tools')), h1: vis(document.querySelector('main h1')), entries: [...document.querySelectorAll('.gd-entry')].filter(vis).length,
        breaks: [...document.querySelectorAll('.gd-unit')].every(u => getComputedStyle(u).breakBefore === 'page'), bg: getComputedStyle(document.body).backgroundColor, ink: getComputedStyle(document.querySelector('main h1')).color,
        folds: document.querySelectorAll('.gd-fold-body').length, foldsShown: [...document.querySelectorAll('.gd-fold-body')].filter(vis).length,
        foldHeads: [...document.querySelectorAll('.gd-fold-h .gd-print-only')].every(vis),
        foot: vis(document.querySelector('.site-foot .fine')) }
    })
    ok(!pr.nav && !pr.head && !pr.jump && !pr.tools && pr.buttons === 0, 'print hides the header, the nav, the Jump-to row, the tools and every button')
    ok(pr.h1 && pr.entries === 91 && pr.foot, 'print keeps the heading, all 91 topics and the disclaimer')
    ok(pr.breaks, 'print starts each unit on a new page')
    ok(pr.folds > 9 && pr.foldsShown === pr.folds && pr.foldHeads, 'print shows every fold-out open under its heading (' + pr.foldsShown + ' of ' + pr.folds + ')')
    ok(pr.bg === 'rgb(255, 255, 255)' && pr.ink === 'rgb(23, 33, 43)', 'print uses light colours (' + pr.bg + ', ' + pr.ink + ')')
    await p.emulateMedia({ media: 'screen' })
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('.top-nav')).display !== 'none'), 'the screen view comes back after printing')
  })
  await p.context().close()

  await step('guide: dark print stays light', async () => {
    const d = await fresh({ dark: true, tag: 'guide-dark' })
    await d.goto(URL + '#guide'); await ready(d); await d.waitForSelector('main .page.guide')
    const screenBg = await d.evaluate(() => getComputedStyle(document.body).backgroundColor)
    await d.screenshot({ path: SHOTS + 'tab-guide-dark.png', fullPage: false })
    await d.emulateMedia({ media: 'print' })
    const printBg = await d.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector('.gd-lead')).color])
    ok(screenBg !== 'rgb(255, 255, 255)' && printBg[0] === 'rgb(255, 255, 255)' && printBg[1] === 'rgb(23, 33, 43)', 'in dark mode the guide is dark on screen and prints in light colours')
    await d.context().close()
  })

  const phone = await fresh({ width: 375, height: 800, tag: 'guide-phone' })
  await phone.goto(URL + '#guide')
  await phone.waitForSelector('main .page.guide')
  ok(await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'guide: no sideways scroll at 375 px')
  // nine links: one row that scrolls sideways inside itself when it is wider than the phone (the page itself never does)
  const chipsFit = await phone.evaluate(() => { const ul = document.querySelector('.gd-jump ul'), tops = new Set([...ul.children].map(li => Math.round(li.getBoundingClientRect().top))); return tops.size === 1 && ul.children.length === App.S.B.units.length && (ul.scrollWidth <= ul.clientWidth + 1 || getComputedStyle(ul).overflowX === 'auto') })
  ok(chipsFit, 'guide: the nine Jump-to links sit on one row at 375 px (scrolling inside the row if needed)')
  await phone.screenshot({ path: SHOTS + 'tab-guide-375.png', fullPage: false })
  await phone.evaluate(() => { location.hash = 'guide-u6' }); await phone.waitForTimeout(300)
  ok(await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'guide: no sideways scroll at 375 px in Unit 6')
  await phone.screenshot({ path: SHOTS + 'tab-guide-375-u6.png', fullPage: false })
  await phone.context().close()
  for (const [w, dark] of [[390, false], [320, true]]) {
    const q = await fresh({ width: w, height: 800, dark, tag: 'guide-' + w })
    await q.goto(URL + '#guide-u8'); await ready(q); await q.waitForSelector('main .page.guide'); await lessonsIn(q)
    await q.getByRole('button', { name: 'Open every fold-out' }).click(); await q.waitForTimeout(200)
    const fit = await q.evaluate(() => ({ page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      wide: [...document.querySelectorAll('#gd-u8 .gd-fold, #gd-u8 .gd-eqs li, .gd-weights')].filter(e => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).length }))
    ok(fit.page <= 0 && fit.wide === 0, 'guide: Unit 8 with every fold-out open fits ' + w + ' px' + (dark ? ' (dark)' : '') + ' with no sideways scroll')
    await q.evaluate(() => document.getElementById('gd-8-3').scrollIntoView())
    await q.screenshot({ path: SHOTS + 'tab-guide-' + w + '-u8.png', fullPage: false })
    await q.context().close()
  }
}
