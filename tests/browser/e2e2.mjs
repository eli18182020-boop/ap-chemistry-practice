import { createRequire } from 'module'
const { chromium } = createRequire(import.meta.url)('playwright')
const URL = process.env.E2E_URL || 'http://127.0.0.1:8765/', SHOTS = (process.env.SHOTS || (process.env.TMPDIR || '/tmp') + '/apchem-shots') + '/'
await import('node:fs').then(fs => fs.mkdirSync(SHOTS, { recursive: true }))
const errors = []
let fails = 0
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL  ' + m) } else console.log('ok    ' + m) }
const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 1180, height: 860 } })).newPage()
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
page.on('pageerror', e => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')))
const btn = name => page.getByRole('button', { name, exact: true })
const step = async (label, fn) => { try { await fn() } catch (e) { fails++; console.log('FAIL  ' + label + ': ' + String(e.message).split('\n')[0]); await page.screenshot({ path: SHOTS + 'fail2-' + label.replace(/\W+/g, '-') + '.png' }) } }
const openNav = async () => { if (await page.locator('.navgrid').count() === 0) await page.getByRole('button', { name: /Show all questions/ }).click(); await page.waitForSelector('.navgrid') }

await step('build your own', async () => {
  await page.goto(URL + '#build')
  await page.waitForSelector('h1:has-text("Build your own test")')
  const text = await page.locator('form').innerText()
  console.log('      build form sections: ' + text.split('\n').filter(l => l && l.length < 40).slice(0, 26).join(' | '))
  await page.screenshot({ path: SHOTS + '30-build.png', fullPage: true })
  // only Units 5 and 6: turn the others off
  for (const u of ['Unit 1', 'Unit 2', 'Unit 3', 'Unit 4']) { const b = page.locator('form').getByRole('button', { name: new RegExp('^' + u) }).or(page.locator('form').getByRole('checkbox', { name: new RegExp('^' + u) })).first(); if (await b.count()) await b.click() }
  await page.screenshot({ path: SHOTS + '31-build-56.png', fullPage: true })
  await btn('Start test').click()
  await page.waitForSelector('text=Begin')
  const introText = await page.locator('.sheet').innerText()
  console.log('      intro: ' + introText.replace(/\n+/g, ' / ').slice(0, 300))
  await btn('Begin').click()
  await page.waitForSelector('.choice')
  await openNav()
  const n = await page.locator('.nq').count()
  ok(n >= 5, 'custom test built with ' + n + ' questions')
  const units = await page.evaluate(() => [...new Set(App.S.session.items.map(i => i.unit))].sort().join(''))
  ok(units === '56', 'custom test only uses the chosen units (' + units + ')')
})

await step('pause, time up, end early', async () => {
  await page.locator('.choice').first().click()
  await btn('Pause').click()
  await page.waitForSelector('text=The clock is stopped')
  ok(await page.locator('.choice').count() === 0, 'pause hides the question')
  const t0 = await page.evaluate(() => App.S.session.el.mcq)
  await page.waitForTimeout(2200)
  const t1 = await page.evaluate(() => App.S.session.el.mcq)
  ok(Math.abs(t1 - t0) < 0.01, 'clock stops while paused')
  await page.locator('.paused').getByRole('button', { name: 'Resume' }).click()
  await page.waitForSelector('.choice')
  // time up
  const timed = await page.evaluate(() => App.S.session.timed)
  if (timed) {
    await page.evaluate(() => { const s = App.S.session; s.el.mcq = s.minutes.mcq * 60 - 1 })
    await page.waitForSelector('text=Time is up for this section', { timeout: 6000 })
    ok(true, 'time-up dialog appears')
    await page.screenshot({ path: SHOTS + '32-timeup.png' })
    await btn('Keep working').click()
    await page.waitForTimeout(1500)
    ok(/over/.test(await page.locator('.timer').innerText()), 'clock shows time over after the limit')
  } else console.log('      (test is untimed; time-up not exercised)')
  // more menu: end and score
  await page.locator('.exam-tools button').last().click()
  await page.waitForSelector('text=End the test and score it')
  await page.screenshot({ path: SHOTS + '33-more.png' })
  await page.getByRole('button', { name: /End the test and score it/ }).click()
  await page.waitForSelector('.score-tiles, .rubric', { timeout: 8000 })
  if (await page.locator('.rubric').count()) { await btn('See my results').click(); await page.waitForSelector('.score-tiles') }
  const tiles = await page.locator('.score-tiles').innerText()
  ok(/\/ 1\b/.test(tiles), 'ending early scores only the answered question (' + tiles.replace(/\n+/g, ' ').slice(0, 80) + ')')
})

await step('history review and reset', async () => {
  await page.goto(URL + '#history')
  await page.waitForSelector('h1')
  await page.reload()   // the attempt must come back from storage, not memory
  await page.waitForSelector('.list li')
  await page.locator('.list li').first().getByRole('button', { name: 'Review' }).click()
  await page.waitForSelector('.score-tiles', { timeout: 8000 })
  ok(true, 'a past attempt re-opens from storage')
  await page.goto(URL + '#history')
  await page.waitForSelector('.list li')
  await btn('Reset progress').click()
  await page.waitForSelector('.dlg')
  await page.screenshot({ path: SHOTS + '34-reset.png' })
  await page.locator('.dlg button.btn-danger, .dlg button.btn-primary').first().click()
  await page.waitForTimeout(400)
  ok(await page.locator('.list li').count() === 0, 'reset clears the history')
  const keys = await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('apchem-final.att-')).length)
  ok(keys === 0, 'reset removes stored attempts (' + keys + ' left)')
})

await step('unit conversion drill', async () => {
  await page.goto(URL + '#home')
  await page.waitForSelector('.rec')
  await page.locator('.rec', { hasText: 'unit-conversion' }).getByRole('button', { name: 'Start' }).click()
  await page.waitForSelector('text=Begin')
  await btn('Begin').click()
  await page.waitForSelector('.choice')
  const info = await page.evaluate(() => { const s = App.S.session; return { n: s.items.length, gen: s.items.filter(i => i.gen).length, topics: [...new Set(s.items.map(i => i.topic))].join(',') } })
  ok(info.n >= 8 && info.gen >= 4, 'conversion drill: ' + info.n + ' questions, ' + info.gen + ' with fresh numbers, topics ' + info.topics)
  await page.screenshot({ path: SHOTS + '35-drill.png' })
})

console.log(errors.length ? '\nERRORS:\n' + [...new Set(errors)].join('\n') : '\nno console or page errors')
console.log(fails ? fails + ' check(s) FAILED' : 'All browser checks passed.')
await browser.close()
process.exit(fails || errors.length ? 1 : 0)
