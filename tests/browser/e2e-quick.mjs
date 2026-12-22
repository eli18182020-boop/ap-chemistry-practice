// Browser checks for quick lessons (site/learn.js, docs/QUICK_GUIDE.md): the short lesson a topic opens with. Routes (#learn-<topic>,
// -p<n>, -full, unknown suffixes), the order of the page, the parts of a big topic, answers shared with the full lesson in both
// directions, the done rule, "Try the checks again", what the course tracker counts, "Continue where you left off" at a part, a quick
// file that cannot be read, saves from before quick lessons, links into the full lesson, the keyboard, phone widths and dark mode.
// The checks do not depend on which topics have a quick lesson: tests/browser/learn-fixture.mjs serves one in two parts for 3.4 (checks
// 0, 2 | 4 of its full lesson's 6), one in one part without equations for 3.5 (checks 1, 2, 3 of 6), and none for 3.3. The last step
// opens every quick lesson the site really has.
// Usage: serve site/ (node tests/browser/serve.mjs site <port>), then E2E_URL=http://127.0.0.1:<port>/ node tests/browser/e2e-quick.mjs
import { createRequire } from 'module'
import fs from 'node:fs'
import { install } from './learn-fixture.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const URL = process.env.E2E_URL || process.argv[2] || 'http://127.0.0.1:8765/', SHOTS = (process.env.SHOTS || (process.env.TMPDIR || '/tmp') + '/apchem-shots') + '/'
fs.mkdirSync(SHOTS, { recursive: true })
const TWO = '3.4', ONE = '3.5', NONE = '3.3', SOON = '3.6'
const KEY = { 0: 1, 1: 1, 2: 0, 3: 2, 4: 1, 5: 0 } // the right choice of each check of a fixture lesson
const errors = []
let fails = 0
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL  ' + m) } else console.log('ok    ' + m) }
const J = x => JSON.stringify(x)
const browser = await chromium.launch()
/** A new page in its own context (empty storage). opts: { width, height, dark, tag, docs: saved documents, real: true for the site's own lessons, badQuick } */
async function fresh(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.width || 1280, height: opts.height || 900 }, colorScheme: opts.dark ? 'dark' : 'light' })
  if (!opts.real) await install(ctx, { fixtures: [NONE, TWO, ONE], soon: SOON, quick: { [TWO]: { parts: 2 }, [ONE]: { parts: 1 } } })
  if (opts.docs) await ctx.addInitScript(d => { if (!localStorage.getItem('e2e-seeded')) { for (const k in d) localStorage.setItem('apchem-final.' + k, JSON.stringify(d[k])); localStorage.setItem('e2e-seeded', '1') } }, opts.docs)
  const p = await ctx.newPage(), tag = opts.tag || 'page'
  p.setDefaultTimeout(10000)
  p.on('console', m => { if (m.type() === 'error') errors.push(tag + ' console: ' + m.text()) })
  p.on('pageerror', e => errors.push(tag + ' pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')))
  return p
}
let page = null
const step = async (label, fn) => { try { await fn() } catch (e) { fails++; console.log('FAIL  ' + label + ': ' + String(e.message).split('\n')[0]); if (page) await page.screenshot({ path: SHOTS + 'fail-quick-' + label.replace(/\W+/g, '-') + '.png' }).catch(() => {}) } }
const ready = p => p.waitForFunction(() => window.App && App.S && App.S.ready, null, { timeout: 15000 })
async function start(p, hash) { await p.goto(URL + '#' + hash); await ready(p); await p.waitForSelector('main .learn .ln-content > :not(.ln-loading)', { timeout: 8000 }); await p.waitForTimeout(80) }
async function open(p, hash) { await p.evaluate(h => { location.hash = h }, hash); await p.waitForSelector('main .learn .ln-content > :not(.ln-loading)', { timeout: 8000 }); await p.waitForTimeout(80) }
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const text = (p, sel) => p.locator(sel).first().innerText()
const hash = p => p.evaluate(() => location.hash)
/** Which lesson is on the page: 'quick 1/2' (part and parts), 'quick', 'full', or 'none'. */
const shown = p => p.evaluate(() => { const q = document.querySelector('.ln-quick'); if (q) { const n = document.querySelector('.ln-parts-now'); return 'quick' + (n ? ' ' + n.textContent.replace(/Part (\d) of (\d)/, '$1/$2') : '') } return document.querySelector('.ln-sec') ? 'full' : 'none' })
/** Answers a check (data-check: its position in the full lesson, on both pages), right or wrong. */
const answer = async (p, i, right = true) => { await p.locator(`.ln-check[data-check="${i}"] .choice`).nth(right ? KEY[i] : (KEY[i] + 1) % 3).click(); await p.waitForTimeout(40) }
const checksOf = (p, t) => p.evaluate(t => App.Learn.lessonState(t).checks, t)
const flush = async p => { await p.evaluate(() => App.Learn.flush()); await p.waitForTimeout(250) }

await step('the quick lesson opens first', async () => {
  page = await fresh({ tag: 'open' })
  await start(page, 'learn-' + TWO)
  ok((await shown(page)) === 'quick 1/2', '#learn-' + TWO + ' opens part 1 of the quick lesson')
  const files = () => page.evaluate(() => performance.getEntriesByType('resource').map(r => (/(quick|lessons)-u\d\.json/.exec(r.name) || [])[0]).filter(Boolean).join(' '))
  ok((await files()) === 'quick-u3.json', 'it reads only the unit\'s quick file, not the full lessons (' + await files() + ')')
  ok((await text(page, 'main h1')).startsWith(TWO + ' ') && await page.evaluate(() => document.activeElement.tagName) === 'H1', 'its heading is the topic, and has the focus')
  const chips = await page.$$eval('.ln-hero .chip', cs => cs.filter(c => !c.hidden).map(c => c.textContent))
  ok(chips.some(c => /^Unit 3: /.test(c)) && chips.includes('2 short parts, about 11 min') && chips.includes('3 quick checks') && await page.locator('.ln-hero .trk-chip').count() === 1, 'the title has the unit, the quick lesson\'s minutes and checks, and the tracker: ' + chips.join(' | '))
  ok(await page.locator(`.ln-end .ln-builds a[href="#learn-${NONE}"]`).count() === 1 && await page.locator('.ln-hero .ln-builds').count() === 0, '“This builds on” is in the end card, below the lesson, not above the big idea')
  const go = page.locator(`.ln-hero a[href="#learn-${TWO}-full"]`)
  ok(await go.count() === 1 && (await go.innerText()) === 'Go deeper: full lesson', 'a “Go deeper: full lesson” link is near the top')
  const heads = await page.$$eval('.ln-quick h2', hs => hs.map(h => h.textContent))
  ok(J(heads) === J(['The big idea', 'Picture it', 'Build it up', 'Put it together', 'Set it up', 'Watch out', 'Little things to know', 'Quick checks', 'Next steps']), 'the page in order: ' + heads.join(', '))
  ok(await page.evaluate(() => { const q = document.querySelector('.ln-quick'); return q.children[0].id === 'ln-big' && q.children[1].matches('nav.ln-parts') && q.children[2].id === 'ln-look' }), 'the big idea is first, then the parts, then the picture')
  ok(await page.locator('.ln-toc').count() === 0, 'no “On this page” list')
  ok(await page.locator('.ln-qk-look > *').count() === 2 && await page.locator('.ln-qk-look > .figs .fig').count() === 1, '“Picture it” is a figure, then the text')
  const li = await page.evaluate(() => { const ol = document.querySelector('.ln-qk-steps'); return { tag: ol.tagName, n: ol.children.length, nums: [...ol.children].map(x => getComputedStyle(x, '::before').content), fig: [...ol.children].map(x => !!x.querySelector('.fig')) } })
  ok(li.tag === 'OL' && li.n === 3 && li.nums.every(x => x !== 'none') && J(li.fig) === '[false,true,false]', '“Build it up” is a numbered list; a step has its own figure')
  ok(await page.locator('.ln-qk-eq').count() === 2 && (await text(page, '.ln-qk-eq .ln-eq-big')) === 'PV = nRT' && /P in atm/.test(await text(page, '.ln-qk-eq .ln-qk-means')) && await page.locator('.ln-qk-forms li').count() === 2, 'each equation is shown with what its symbols mean, then the other forms')
  ok(await page.locator('.ln-qk-setup').count() === 2 && await page.locator('.ln-qk-work li:visible').count() === 3 && await page.locator('.ln-qk-setup .ln-answer:visible').count() === 2 && await page.locator('.ln-qk-setup button').count() === 0, 'the worked problems show every step and the answer, with nothing to press')
  ok(await page.locator('.ln-watch li').count() === 2 && await page.locator('#ln-little li').count() === 3 && await page.locator('.ln-check').count() === 2, 'watch out, little things and this part\'s two checks')
  const cards = await page.evaluate(() => [...document.querySelectorAll('.ln-quick .card .card, .ln-qk-setup .card, .ln-check .ln-check')].length)
  ok(cards === 0, 'no box inside a box')
  await page.screenshot({ path: SHOTS + 'quick-p1.png', fullPage: true })
  await open(page, 'learn-' + ONE)
  const heads1 = await page.$$eval('.ln-quick h2', hs => hs.map(h => h.textContent))
  ok((await shown(page)) === 'quick' && heads1.includes('Work one together') && !heads1.includes('Set it up') && await page.locator('.ln-parts, .ln-qk-eq, .ln-qk-forms').count() === 0, 'a topic in one part has no part list; without equations the problems are “Work one together”')
  ok(/Answer the 3 quick checks to finish the lesson/.test(await text(page, '.ln-score')) && /More detail, worked examples, key terms and common mistakes\. About 12 min\./.test(await text(page, '.ln-deeper')), 'its score line and “Go deeper” fit a topic without equations')
  await open(page, 'learn-' + NONE)
  ok((await shown(page)) === 'full' && await page.locator('.ln-switch, .ln-full-chip').count() === 0, 'a topic without a quick lesson opens its full lesson as before')
  await open(page, 'learn-' + SOON)
  ok(await page.locator('.ln-soon').count() === 1, 'a topic without any lesson still says it is coming')
})

await step('parts and the full lesson', async () => {
  await open(page, 'learn-' + TWO)
  const parts = () => page.$$eval('.ln-parts a', as => as.map(a => ({ href: a.getAttribute('href'), cur: a.getAttribute('aria-current'), t: a.querySelector('.ln-parts-t').textContent, min: a.querySelector('.fine').textContent, done: !!a.querySelector('.is-done') })))
  let ps = await parts()
  ok(J(ps.map(p => p.href)) === J(['#learn-' + TWO, '#learn-' + TWO + '-p2']) && J(ps.map(p => p.cur)) === J(['step', null]) && ps[0].t === 'One gas' && ps[1].t === 'Mixtures and Ptotal' && J(ps.map(p => p.min)) === J(['6 min', '5 min']) && ps.every(p => !p.done), 'the parts have titles, minutes and links, the current one marked: ' + J(ps))
  ok(await page.locator('.ln-parts sub').count() === 1, 'a part title may have a subscript')
  const next = page.locator('.ln-end a.btn-primary')
  ok(await page.locator('.ln-end .btn-primary').count() === 1 && (await next.innerText()).replace(/\s+/g, ' ') === 'Next part: Mixtures and Ptotal' && await page.locator('.ln-end').getByRole('button', { name: 'Mark lesson as done' }).count() === 0, 'part 1 ends with “Next part: …”')
  await next.click(); await page.waitForTimeout(120)
  ok((await hash(page)) === '#learn-' + TWO + '-p2' && (await shown(page)) === 'quick 2/2' && await page.evaluate(() => window.scrollY) === 0 && await page.evaluate(() => document.activeElement.tagName) === 'H1', 'it opens part 2 at its top')
  ok(/^3\.4 .+\s+Part 2: Mixtures and Ptotal$/.test((await page.locator('main h1').innerText()).replace(/\s+/g, ' ')), 'the heading, which has the focus, says which part this is: ' + J(await page.locator('main h1').innerText()))
  ps = await parts()
  ok(J(ps.map(p => p.cur)) === J([null, 'step']) && await page.locator('.ln-check').count() === 1 && await page.locator('.ln-check[data-check="4"]').count() === 1, 'part 2 is marked and asks its own check')
  const end = await page.$$eval('.ln-end a, .ln-end button', xs => xs.filter(x => x.getClientRects().length).map(x => x.textContent.replace(/:.*/, '')))
  ok(end[0] === 'Mark lesson as done' && end[1] === 'Go deeper' && ['Practise this topic', 'Recap (2 min)', 'Review this topic', 'Study guide'].every(x => end.includes(x)), 'the last part ends with Mark lesson as done, Go deeper, then practice, recap, review and the guide: ' + end.join(', '))
  ok(/More equation setups, worked examples, key terms and common mistakes\. About 12 min\./.test(await text(page, '.ln-deeper')), 'one line says what the full lesson adds')
  ok((await page.locator('.ln-pager-lesson a[rel="next"]').getAttribute('href')) === '#learn-' + ONE && (await page.locator('.ln-pager-lesson a[rel="prev"]').getAttribute('href')) === '#learn-' + NONE, 'then the previous and next lessons')
  await page.locator('.ln-deeper a').click(); await page.waitForTimeout(150)
  ok((await hash(page)) === '#learn-' + TWO + '-full' && (await shown(page)) === 'full' && (await text(page, '.ln-full-chip')) === 'Full lesson', 'Go deeper opens the full lesson, which says so near its title')
  const chips = await page.$$eval('.ln-hero .chip', cs => cs.map(c => c.textContent))
  ok(chips.includes('about 12 min') && chips.includes('6 quick checks'), 'with its own minutes and checks: ' + chips.join(' | '))
  const back = page.locator('.ln-hero .ln-switch a')
  ok((await back.innerText()) === 'Quick lesson, part 2 (about 5 min)' && (await back.getAttribute('href')) === '#learn-' + TWO + '-p2', 'and links back to the part it was opened from: ' + await back.innerText())
  ok(await page.$$eval('.ln-toc a, .ln-eqlist a', as => as.length > 4 && as.every(a => a.getAttribute('href').endsWith('-full'))), 'its own jump links keep its address')
  await page.locator('.ln-toc a', { hasText: 'Key terms' }).click(); await page.waitForTimeout(120)
  ok((await hash(page)) === '#learn-' + TWO + '-full' && await page.evaluate(() => document.getElementById('ln-terms').getBoundingClientRect().top < 200), 'and scroll without leaving it')
  // back and forward
  const seen = []
  for (const go of ['goBack', 'goBack', 'goForward', 'goForward']) { await page[go](); await page.waitForTimeout(200); seen.push(await shown(page)) }
  ok(J(seen) === J(['quick 2/2', 'quick 1/2', 'quick 2/2', 'full']), 'the browser\'s back and forward go between the parts and the full lesson: ' + seen.join(', '))
  await page.locator('.ln-hero .ln-switch a').click(); await page.waitForTimeout(150)
  ok((await shown(page)) === 'quick 2/2', 'the link opens that part again')
  await open(page, 'learn-' + TWO); await open(page, 'learn-' + TWO + '-full')
  ok((await back.innerText()) === 'Quick lesson (about 11 min)' && (await back.getAttribute('href')) === '#learn-' + TWO, 'from part 1 it is “Quick lesson (about 11 min)”')
})

await step('addresses with an unknown end', async () => {
  const got = {}
  for (const x of ['-zzz', '-p9', '-p0', '-', '-p2x', '-p1', '-full-p2']) { await open(page, 'learn-' + TWO + x); got[x] = await shown(page) }
  ok(Object.values(got).every(x => x === 'quick 1/2'), 'an unknown suffix or a part it does not have opens the topic normally: ' + J(got))
  const other = {}
  for (const x of [NONE + '-p2', NONE + '-full', NONE + '-zzz', ONE + '-p2']) { await open(page, 'learn-' + x); other[x] = await shown(page) }
  ok(J(Object.values(other)) === J(['full', 'full', 'full', 'quick']), 'also for a topic in one part or without a quick lesson: ' + J(other))
  await open(page, 'learn-9.99-full')
  ok(/no unit or topic called “9\.99-full”/.test(await text(page, '.ln-unknown')), 'an unknown topic still opens the map and says so')
  await page.context().close()
})

await step('answers are shared, both ways', async () => {
  page = await fresh({ tag: 'shared' })
  await start(page, 'learn-' + TWO)
  ok(/Answer the 2 quick checks to finish this part/.test(await text(page, '.ln-score')), 'the score line is about this part')
  await answer(page, 0, false)
  const fb = page.locator('.ln-check[data-check="0"] .ln-fb')
  ok(await fb.isVisible() && /Not quite\./.test(await fb.innerText()) && /The answer is B\./.test(await fb.innerText()) && await page.evaluate(() => document.activeElement.classList.contains('ln-fb')), 'feedback is the same as in the full lesson, and gets the focus')
  await page.locator('.ln-check[data-check="0"]').getByRole('button', { name: 'Explain every choice' }).click()
  ok(await page.locator('.ln-check[data-check="0"] .ln-why li:visible').count() === 3, '“Explain every choice” works')
  ok((await text(page, '.ln-score')) === '0 of 2 correct · 1 still to answer', 'the score counts this part')
  await open(page, 'learn-' + TWO + '-full')
  ok(await page.locator('.ln-check').count() === 6 && await page.locator('#ln-q-1 .ln-fb.is-wrong:visible').count() === 1 && (await text(page, '.ln-score')) === '0 of 6 correct · 5 still to answer', 'the full lesson shows the answer at its own check')
  await answer(page, 4); await answer(page, 1)
  ok(J(await page.evaluate(t => App.Learn.progress().checks[t].a, TWO)) === J([2, 1, null, null, 1, null]), 'the saved list keeps one place per check of the full lesson')
  await open(page, 'learn-' + TWO + '-p2')
  ok(await page.locator('.ln-check[data-check="4"] .ln-fb.is-right:visible').count() === 1 && (await text(page, '.ln-score')) === '1 of 1 correct', 'an answer given in the full lesson shows in the quick one')
  ok(await page.locator('.ln-parts a').nth(1).locator('.is-done').count() === 1 && /, finished/.test(await page.locator('.ln-parts a').nth(1).textContent()) && await page.locator('.ln-parts a').nth(0).locator('.is-done').count() === 0, 'part 2 is finished (a check mark with words), part 1 is not')
  ok(/^Part 1 still has quick checks/.test(await text(page, '.ln-end-note')), 'the end card says where checks are left')
  await flush(page); await page.reload(); await ready(page); await page.waitForSelector('.ln-quick')
  ok((await shown(page)) === 'quick 2/2' && (await text(page, '.ln-score')) === '1 of 1 correct', 'a reload keeps the part and the answers')
})

await step('the done rule and trying again', async () => {
  ok(!(await page.locator('.ln-learned-chip').isVisible()) && !(await page.evaluate(t => App.Learn.lessonState(t).done, TWO)), 'not done while a check of the other part is open')
  await open(page, 'learn-' + TWO)
  await page.evaluate(() => { window.__ev = []; App.on('learn', x => window.__ev.push(x.topic)) })
  await answer(page, 2)
  ok(await page.locator('.ln-learned-chip').isVisible() && await page.evaluate(t => App.Learn.lessonState(t).done, TWO), 'answering the last open check of the quick lesson marks the lesson as done')
  await page.waitForTimeout(300)
  const toast = await page.locator('#toasts').innerText()
  ok(/lesson marked as done/.test(toast) && /Added to your Daily review/.test(toast), 'it says so, and the topic joins the Daily review: ' + toast.replace(/\s+/g, ' '))
  ok((await page.evaluate(() => window.__ev)).includes(TWO) && await page.evaluate(t => App.Recall.topicInfo(t).added, TWO), 'the other tabs hear about it')
  ok(await page.locator('.ln-parts .is-done').count() === 2, 'both parts have their check mark')
  await page.getByRole('button', { name: 'Try the checks again' }).click(); await page.waitForTimeout(200)
  ok(J(await page.evaluate(t => App.Learn.progress().checks[t].a, TWO)) === J([null, 1, null, null, 1, null]), '“Try the checks again” clears only the checks of this page')
  ok(await page.locator('.ln-fb:visible').count() === 0 && await page.locator('.ln-learned-chip').isVisible() && await page.evaluate(() => document.activeElement.classList.contains('choice')), 'they can be answered again; the lesson stays done; the first choice has the focus')
  await open(page, 'learn-' + TWO + '-p2')
  const mark = page.getByRole('button', { name: 'Mark lesson as done' })
  ok((await mark.getAttribute('aria-pressed')) === 'true' && await page.locator('.ln-fb:visible').count() === 1, 'the other part keeps its answer')
  await mark.click()
  ok((await mark.getAttribute('aria-pressed')) === 'false' && !(await page.locator('.ln-learned-chip').isVisible()), 'the button un-marks the lesson')
  await mark.click()
  ok((await mark.getAttribute('aria-pressed')) === 'true', 'and marks it')
  // in the full lesson its own rule stays: every one of its checks
  await open(page, 'learn-' + ONE + '-full')
  for (const i of [1, 2, 3]) await answer(page, i)
  ok(!(await page.locator('.ln-learned-chip').isVisible()), 'in the full lesson, 3 of its 6 checks do not mark it as done')
  for (const i of [0, 4, 5]) await answer(page, i)
  ok(await page.locator('.ln-learned-chip').isVisible(), 'all 6 do')
  await page.context().close()
})

await step('the course tracker', async () => {
  page = await fresh({ tag: 'track' })
  await start(page, 'learn-' + ONE)
  ok(J(await checksOf(page, ONE)) === J({ right: 0, total: 3, answered: 0 }), 'the quick lesson\'s 3 checks are what counts')
  for (const i of [1, 2, 3]) await answer(page, i)
  ok(J(await checksOf(page, ONE)) === J({ right: 3, total: 3, answered: 3 }) && (await text(page, '.ln-score')) === '3 of 3 correct', '3 of 3 right is all of them')
  ok((await text(page, '.ln-hero .ln-track-why')) === 'Course tracker: Lesson done, quick checks 3 of 3 · no practice yet' && (await page.locator('.ln-hero .trk-chip').getAttribute('data-status')) === 'studied', 'the page says so at once: ' + await text(page, '.ln-hero .ln-track-why'))
  await page.evaluate(t => { for (let i = 0; i < 2; i++) { const it = Engine.pickOne(App.S.state, { topic: t, allowSets: false, seed: 40 + i * 9 }); App.recordOne(it, Engine.keyPos(it)) } }, ONE)
  ok(await page.evaluate(t => App.Track.topic(t).status, ONE) === 'learned', 'with 2 right answers in practice the topic is learned')
  await open(page, 'learn-' + ONE + '-full')
  await answer(page, 0, false)
  ok(J(await checksOf(page, ONE)) === J({ right: 3, total: 4, answered: 4 }), 'another check answered in the full lesson counts too: ' + J(await checksOf(page, ONE)))
  await open(page, 'learn')
  await page.locator('.ln-unit[data-unit="3"] summary').click()
  const mins = await page.$$eval('.ln-unit[data-unit="3"] .ln-unit-topics li', ls => Object.fromEntries(ls.map(l => [l.dataset.topic, (l.querySelector('.ln-mins') || {}).textContent])))
  ok(mins[TWO] === '11 min' && mins[ONE] === '9 min' && mins[NONE] === '12 min', 'the course map shows the minutes of the lesson that opens: ' + J([mins[NONE], mins[TWO], mins[ONE]]))
  ok(/built up from the basics: a picture, the idea step by step/.test(await text(page, '.ln-hero .lede')), 'the Learn tab says what a lesson is')
  await open(page, 'learn-u3')
  ok(/11 min/.test(await text(page, `.ln-tcard[data-topic="${TWO}"] .ln-tcard-head`)), 'the unit page too')
  const want = await page.evaluate(() => App.Learn.loadIndex().then(i => UI.fmtMins(i.lessons.filter(l => l.unit === 3).reduce((t, l) => t + (l.quick ? l.quick.minutes : l.minutes), 0))))
  ok((await page.locator('.ln-content > .ln-meta').innerText()).includes('about ' + want + ' of lessons'), 'and its total (' + want + ')')
  await page.context().close()
})

await step('continue where you left off', async () => {
  page = await fresh({ tag: 'continue' })
  await start(page, 'learn-' + TWO + '-p2')
  await open(page, 'learn')
  const cont = page.locator('.ln-continue'), href = () => cont.locator('a.btn-primary').getAttribute('href')
  ok((await href()) === '#learn-' + TWO + '-p2' && /Part 2 of 2: Mixtures and P/.test(await cont.innerText()) && /about 11 min · 3 quick checks/.test(await cont.innerText()), 'it returns to the part last opened: ' + (await cont.innerText()).replace(/\s+/g, ' '))
  await flush(page); await page.reload(); await ready(page); await page.waitForSelector('.ln-continue')
  ok((await href()) === '#learn-' + TWO + '-p2', 'also after a reload')
  await cont.locator('a.btn-primary').click(); await page.waitForSelector('.ln-quick')
  ok((await shown(page)) === 'quick 2/2', 'and opens it')
  await open(page, 'learn-' + TWO + '-full'); await open(page, 'learn')
  ok((await href()) === '#learn-' + TWO + '-p2', 'a look into the full lesson keeps the place')
  await open(page, 'learn-' + TWO); await open(page, 'learn')
  ok((await href()) === '#learn-' + TWO && !/Part/.test(await cont.innerText()), 'back at part 1 it is the topic\'s own address')
  await open(page, 'learn-' + TWO); await answer(page, 0); await answer(page, 2); await open(page, 'learn')
  ok((await href()) === '#learn-' + TWO + '-p2', 'once every check of part 1 is answered it goes on with part 2')
  await open(page, 'learn-' + TWO + '-p2'); await page.getByRole('button', { name: 'Mark lesson as done' }).click(); await open(page, 'learn')
  ok((await href()) === '#learn-' + ONE, 'once done, the next lesson')
  await page.context().close()
})

await step('progress from before quick lessons', async () => {
  // half of the full lesson's checks answered, and another topic learned with the full lesson, in the old shape of the record
  page = await fresh({ tag: 'old', docs: { learn: { v: 1, opened: { [TWO]: 5, [ONE]: 6 }, done: { [ONE]: 6 }, last: { topic: TWO, at: 5 }, checks: { [TWO]: { a: [1, 0, null, null, null, 0], r: [true, false, null, null, null, true], at: 5 }, [ONE]: { a: [1, 1, 0, 2, 1, 1], r: [true, true, true, true, true, false], at: 6 } }, updated: 6 },
    state: { v: 1, seen: {}, frqSeen: {}, topics: { [ONE]: { a: 2, c: 2, recent: [1, 1], tn: 2, tc: 2, tk: [1, 1], at: 6 } }, prefs: {}, history: [] } } })
  await start(page, 'learn')
  ok((await page.locator('.ln-continue a.btn-primary').getAttribute('href')) === '#learn-' + TWO, 'Continue still knows the last lesson')
  ok(await page.evaluate(t => App.Track.load().then(() => App.Track.topic(t).status), ONE) === 'learned', 'a topic learned before stays learned')
  await open(page, 'learn-' + TWO)
  ok(await page.locator('.ln-check[data-check="0"] .ln-fb.is-right:visible').count() === 1 && (await text(page, '.ln-score')) === '1 of 2 correct · 1 still to answer', 'the answers given then show in the quick lesson')
  ok(J(await checksOf(page, TWO)) === J({ right: 2, total: 5, answered: 3 }), 'and all of them count: ' + J(await checksOf(page, TWO)))
  await answer(page, 2)
  ok(J(await page.evaluate(t => App.Learn.progress().checks[t], TWO).then(c => [c.a, c.r])) === J([[1, 0, 0, null, null, 0], [true, false, true, null, null, true]]), 'a new answer leaves the old ones alone')
  await page.context().close()
})

await step('a quick file that cannot be read', async () => {
  page = await fresh({ tag: 'fail' })
  let bad = true, reads = 0
  await page.context().route(/\/data\/quick-u3\.json(\?.*)?$/, r => { reads++; return bad ? r.fulfill({ status: 200, contentType: 'application/json', body: 'not json' }) : r.fallback() })
  await start(page, 'learn-' + TWO + '-p2')
  ok((await shown(page)) === 'full' && /could not be loaded/.test(await text(page, '.ln-fallback')), 'the full lesson opens and says why')
  ok((await page.locator('.ln-hero .ln-switch a').getAttribute('href')) === '#learn-' + TWO + '-p2', 'its “Quick lesson” link goes to the part that was asked for')
  await answer(page, 0); await page.getByRole('button', { name: 'Try the checks again' }).click(); await page.waitForTimeout(150)
  ok((await shown(page)) === 'full' && reads === 1, 'and stays while it is being used')
  await open(page, 'learn-' + TWO)
  ok((await shown(page)) === 'full' && reads === 2, 'the next visit tries again')
  bad = false
  await page.locator('.ln-hero .ln-switch a').click(); await page.waitForSelector('.ln-quick')
  ok((await shown(page)) === 'quick 1/2' && reads === 3 && (await hash(page)) === '#learn-' + TWO, 'its “Quick lesson” link does too, and opens it once it can be read')
  await open(page, 'learn-' + ONE)
  ok((await shown(page)) === 'quick' && reads === 3, 'then the file is read no more')
  await page.context().close()
  // no connection at all: neither lesson can be read
  page = await fresh({ tag: 'offline' })
  let off = true
  await page.context().route(/\/data\/(quick|lessons)-u3\.json(\?.*)?$/, r => off ? r.fulfill({ status: 200, contentType: 'application/json', body: 'not json' }) : r.fallback())
  await start(page, 'learn-' + TWO + '-p2')
  ok((await text(page, '#ln-soon-h')) === 'This lesson could not be loaded', 'with neither file the page says so')
  off = false
  await page.getByRole('button', { name: 'Try again' }).click(); await page.waitForSelector('.ln-main')
  ok((await shown(page)) === 'quick 2/2', '“Try again” opens the quick lesson that was asked for, not the full one: ' + await shown(page))
  await page.context().close()
})

await step('the app open twice', async () => {
  // the full lesson stays open in one browser tab while the quick lesson is finished in another; then the student goes on in the first
  page = await fresh({ tag: 'tab1' })
  await start(page, 'learn-' + TWO + '-full'); await flush(page)
  const tab2 = await page.context().newPage()
  await start(tab2, 'learn-' + TWO); await answer(tab2, 0); await answer(tab2, 2, false)
  await open(tab2, 'learn-' + TWO + '-p2'); await answer(tab2, 4); await flush(tab2)
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(100)
  ok((await text(page, '.ln-score')) === '2 of 6 correct · 3 still to answer' && await page.locator('.ln-check[data-check="2"] .ln-fb.is-wrong:visible').count() === 1, 'the first tab shows the answers given in the other one: ' + await text(page, '.ln-score'))
  ok(await page.locator('.ln-learned-chip').isVisible() && await page.locator('.ln-end .btn-on').count() === 1, 'and that the lesson is done')
  await answer(page, 1); await flush(page)
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('apchem-final.learn')))
  ok(J(saved.checks[TWO].a) === J([1, 1, 1, null, 1, null]) && !!saved.done[TWO], 'its next answer is added to them; nothing done in the other tab is lost: ' + J(saved.checks[TWO].a))
  await open(tab2, 'learn-' + TWO); await tab2.getByRole('button', { name: 'Try the checks again' }).click(); await flush(tab2)
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(100)
  ok(await page.locator('.ln-check[data-check="0"] .choice:enabled').count() === 3 && await page.locator('.ln-check[data-check="0"] .ln-fb:visible').count() === 0 && await page.locator('.ln-check[data-check="4"] .ln-fb.is-right:visible').count() === 1, 'checks opened again in the other tab are open here too')
  await page.context().close()
})

await step('the keyboard', async () => {
  page = await fresh({ tag: 'keys' })
  await start(page, 'learn-' + TWO)
  /** Presses Tab until the focused element matches (at most n times). */
  const tabTo = async (sel, n = 60) => { for (let i = 0; i < n; i++) { await page.keyboard.press('Tab'); if (await page.evaluate(s => document.activeElement.matches(s), sel)) return true } return false }
  ok(await tabTo('.ln-switch a', 12) && await tabTo('.ln-parts a[aria-current]', 3), 'Tab goes from the title to “Go deeper” and the parts')
  ok(await tabTo('.ln-check[data-check="0"] .choice', 4), 'then straight to the first check: nothing in between needs pressing')
  await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); await page.waitForTimeout(60)
  ok(await page.locator('.ln-check[data-check="0"] .ln-fb.is-right:visible').count() === 1, 'Enter answers it')
  ok(await tabTo('.ln-check[data-check="2"] .choice', 4), 'Tab goes on to the next check')
  await page.keyboard.press('Space'); await page.waitForTimeout(60)
  ok((await text(page, '.ln-score')) === '2 of 2 correct', 'Space answers it')
  ok(await tabTo('.ln-next-part', 5), 'and on to “Next part”')
  await page.keyboard.press('Enter'); await page.waitForTimeout(150)
  ok((await shown(page)) === 'quick 2/2', 'which Enter opens')
  await page.context().close()
})

await step('what is seen first, and pictures large enough to read', async () => {
  page = await fresh({ width: 390, height: 844, tag: 'first' })
  for (const x of [TWO, TWO + '-p2', ONE]) {
    await start(page, 'learn-' + x)
    const b = await page.locator('.ln-big').boundingBox()
    ok(b.y < 380 && b.y + b.height < 600, x + ' at 390 px: the whole big idea is on the first screen, near its top: ' + Math.round(b.y) + ' to ' + Math.round(b.y + b.height))
  }
  for (const w of [390, 768, 860, 1280]) {
    await page.setViewportSize({ width: w, height: 844 }); await start(page, 'learn-' + TWO)
    const px = await page.evaluate(() => Math.min(...[...document.querySelectorAll('.ln-qk-steps svg text')].map(t => { const m = t.getScreenCTM(); return parseFloat(getComputedStyle(t).fontSize) * Math.hypot(m.a, m.b) })))
    ok(px >= 10, w + ' px: the numbers of a graph under a step are at least 10 px: ' + px.toFixed(1))
  }
  await page.context().close()
})

await step('phone widths and dark mode', async () => {
  for (const w of [390, 320]) {
    page = await fresh({ width: w, height: 800, dark: w === 390, tag: 'w' + w })
    await start(page, 'learn-' + TWO)
    const bad = []
    for (const x of [TWO, TWO + '-p2', TWO + '-full', ONE]) {
      await open(page, 'learn-' + x)
      await page.evaluate(() => { document.querySelectorAll('.ln-check .choice:first-child').forEach(b => b.click()); document.querySelectorAll('.ln-check-acts button').forEach(b => b.click()) })
      await page.waitForTimeout(80)
      if (await overflow(page) > 0) bad.push(x + ' ' + await overflow(page))
    }
    ok(!bad.length, w + ' px: no sideways scroll with every answer open' + (bad.length ? ': ' + bad.join(', ') : ''))
    if (w === 390) {
      await open(page, 'learn-' + TWO)
      const lum = await page.evaluate(() => { const l = (s, k) => { const m = getComputedStyle(document.querySelector(s))[k].match(/\d+(\.\d+)?/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255 }; return { page: l('body', 'backgroundColor'), big: l('.ln-big', 'backgroundColor'), text: l('.ln-big-text', 'color'), eq: l('.ln-qk-eq', 'backgroundColor'), step: l('.ln-qk-steps .ln-body', 'color') } })
      ok(lum.page < 0.15 && lum.big < 0.2 && lum.eq < 0.2 && lum.text > 0.7 && lum.step > 0.7, 'dark mode: light text on dark surfaces ' + J(lum))
      const size = await page.evaluate(() => ['.ln-big-text', '.ln-qk-steps .ln-body', '.ln-qk-list', '.ln-qk-work'].map(s => parseFloat(getComputedStyle(document.querySelector(s)).fontSize)))
      ok(size.every(s => s >= 16), 'the text is at least 16 px on a phone: ' + size.join(', '))
      await page.screenshot({ path: SHOTS + 'quick-390-dark.png', fullPage: true })
    }
    await page.context().close()
  }
})

await step('links into the lessons, with the site\'s own data', async () => {
  page = await fresh({ real: true, tag: 'real' })
  await page.goto(URL + '#guide-' + TWO); await ready(page)
  await page.waitForSelector('#gd-3-4 .gd-eq-why a', { timeout: 10000 })
  ok((await page.locator('#gd-3-4 .gd-learn').getAttribute('href')) === '#learn-' + TWO, 'the study guide\'s “Learn this topic” opens the lesson at its short address')
  const why = page.locator('#gd-3-4 .gd-eq-why a').first()
  ok((await why.getAttribute('href')) === '#learn-' + TWO + '-full', 'its “Why it works” opens the full lesson')
  await why.click()
  await page.waitForFunction(() => /^ln-eq-\d+-h$/.test(document.activeElement.id || ''), null, { timeout: 10000 }).catch(() => {})
  const at = await page.evaluate(() => ({ hash: location.hash, id: document.activeElement.id, top: document.activeElement.getBoundingClientRect().top }))
  ok(at.hash === '#learn-' + TWO + '-full' && /^ln-eq-\d+-h$/.test(at.id) && at.top >= 0 && at.top < 300, 'and lands on the equation: ' + J(at))
  await page.goBack(); await page.waitForSelector('#gd-3-4 .gd-eq-why a')
  ok(await page.$$eval('#gd-3-4 a[href^="#learn-"]', as => as.length > 3 && as.every(a => a.getAttribute('href').endsWith('-full') === !a.classList.contains('gd-learn'))), 'every other link of the guide into a place of the lesson uses the full lesson\'s address')
  await page.evaluate(t => { location.hash = 'review-' + t }, TWO); await page.waitForSelector('.rv-tstatus')
  ok((await page.locator(`.rv-tstatus a[href="#learn-${TWO}"]`).innerText()) === 'Lesson', 'the Daily review\'s topic page links to the “Lesson”')
})

await step('every quick lesson the site has', async () => {
  // on a phone: each part opens with its sections, its checks are the full lesson's own, and nothing scrolls sideways
  await page.setViewportSize({ width: 390, height: 800 })
  const list = await page.evaluate(() => App.Learn.loadIndex().then(i => i.lessons.filter(l => l.quick).map(l => ({ t: l.topic, n: l.quick.parts.length, checks: l.quick.parts.map(p => p.checks), of: l.checks }))))
  const bad = []
  for (const l of list) {
    for (let n = 1; n <= l.n; n++) {
      await page.evaluate(h => { location.hash = h }, 'learn-' + l.t + (n > 1 ? '-p' + n : ''))
      await page.waitForFunction(a => { const q = document.querySelector('.ln-quick'); return q && document.querySelector('main h1 .ln-tid').textContent === a.t && (a.n === 1 || document.querySelectorAll('.ln-parts a')[a.k - 1].getAttribute('aria-current')) }, { t: l.t, n: l.n, k: n }, { timeout: 5000 }).catch(() => bad.push(l.t + ' part ' + n + ' did not open'))
      const s = await page.evaluate(() => ({ h: document.querySelectorAll('.ln-quick h2').length, at: [...document.querySelectorAll('.ln-check')].map(c => +c.dataset.check), over: document.documentElement.scrollWidth - document.documentElement.clientWidth, empty: [...document.querySelectorAll('.ln-quick .ln-body, .ln-quick li, .ln-big-text')].filter(e => !e.textContent.trim() && !e.querySelector('svg')).length }))
      if (s.h !== 9 || JSON.stringify(s.at) !== JSON.stringify(l.checks[n - 1]) || s.over > 0 || s.empty) bad.push(l.t + ' part ' + n + ' ' + J(s))
    }
  }
  ok(list.length > 0 && !bad.length, list.length + ' quick lessons (' + list.reduce((t, l) => t + l.n, 0) + ' pages) open complete at 390 px' + (bad.length ? ': ' + bad.join('; ') : ''))
  await page.context().close()
})

console.log(errors.length ? '\nERRORS:\n' + [...new Set(errors)].join('\n') : '\nno console or page errors')
console.log(fails ? fails + ' check(s) FAILED' : 'All quick-lesson checks passed.')
await browser.close()
process.exit(fails || errors.length ? 1 : 0)
