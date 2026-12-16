import { createRequire } from 'module'
const { chromium } = createRequire(import.meta.url)('playwright')
const URL = process.env.E2E_URL || 'http://127.0.0.1:8765/', SHOTS = (process.env.SHOTS || (process.env.TMPDIR || '/tmp') + '/apchem-shots') + '/'
await import('node:fs').then(fs => fs.mkdirSync(SHOTS, { recursive: true }))
const errors = []
let fails = 0
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL  ' + m) } else console.log('ok    ' + m) }
const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 1180, height: 900 } })).newPage()
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
page.on('pageerror', e => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')))
const btn = name => page.getByRole('button', { name, exact: true })
const step = async (label, fn) => { try { await fn() } catch (e) { fails++; console.log('FAIL  ' + label + ': ' + String(e.message).split('\n')[0]); await page.screenshot({ path: SHOTS + 'fail3-' + label.replace(/\W+/g, '-') + '.png' }) } }

// A stand-in for the platform: a database with per-user documents and a "sample" function.
await page.addInitScript(() => {
  const docs = JSON.parse(sessionStorage.getItem('fakeDb') || '{}')
  const save = () => sessionStorage.setItem('fakeDb', JSON.stringify(docs))
  const db = { collection: p => ({ doc: n => ({
    get: async () => { const k = p + '/' + n; return { exists: k in docs, data: () => (k in docs ? Object.freeze({ ...docs[k] }) : undefined), metadata: { fromCache: false } } },
    set: async v => { docs[p + '/' + n] = v; save() }, delete: async () => { delete docs[p + '/' + n]; save() } }) }) }
  const calls = window.__calls = []
  const sample = async (input, opts) => {
    calls.push({ kind: 'text', input, opts: Object.keys(opts || {}) })
    if (typeof input !== 'string' && input[input.length - 1].role !== 'user') throw new Error('must end on user')
    await new Promise(r => setTimeout(r, 60))
    if (opts && opts.onText) opts.onText({ text: 'A hydrogen bond', delta: 'A hydrogen bond' })
    await new Promise(r => setTimeout(r, 60))
    return { text: 'A hydrogen bond acts between molecules. <b>not markup</b>', truncated: false }
  }
  sample.json = async input => { calls.push({ kind: 'json', input }); return { parts: [{ label: '(a)', marks: [true], comment: 'Correct value with units.' }, { label: '(b)', marks: [false], comment: 'No work shown.' }], overall: 'Show the substitution.' } }
  window.claude = { use: name => new Promise(r => setTimeout(() => r(name === 'db' ? db : name === 'user' ? { id: async () => 'user-1', me: async () => ({}) } : name === 'sample' ? sample : null), 30)) }
})

await step('database mode', async () => {
  await page.goto(URL)
  await page.waitForSelector('.preset')
  ok(await page.evaluate(() => Store.mode()) === 'db', 'page runs in database mode with the platform present')
  ok(await page.evaluate(() => document.documentElement.classList.contains('has-ai')), 'Claude features are switched on')
  const foot = await page.locator('.site-foot').innerText()
  console.log('      footer: ' + foot.replace(/\n+/g, ' / ').slice(-130))
})

await step('tutor chat', async () => {
  await page.getByRole('radio', { name: /study/i }).click()
  await page.locator('.preset', { hasText: /Quick check/ }).getByRole('button', { name: 'Start' }).click()
  await btn('Begin').click()
  await page.waitForSelector('.choice')
  await page.locator('.choice').first().click()
  await btn('Check answer').click()
  await page.waitForSelector('.explain')
  await btn('Ask Claude about this').click()
  await page.waitForSelector('.chat')
  await btn('Why is my answer wrong?').click()
  await page.waitForFunction(() => /between molecules/.test(document.querySelector('.chat-msg.ai')?.textContent || ''), null, { timeout: 5000 })
  const ai = await page.locator('.chat-msg.ai').first()
  ok((await ai.innerText()).includes('<b>not markup</b>') && await ai.locator('b').count() === 0, 'tutor reply is shown as plain text, never as markup')
  const c = await page.evaluate(() => window.__calls[0])
  ok(Array.isArray(c.input) && c.input[0].role === 'user' && /Correct answer: [A-D]/.test(c.input[0].content) && /The student chose [A-D]/.test(c.input[0].content) && c.opts.includes('signal') && c.opts.includes('cache'), 'tutor prompt carries the question, the key and the student answer')
  await page.locator('.chat-form input').fill('Give me a hint for next time')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelectorAll('.chat-msg.ai').length === 2 && !/Thinking/.test(document.querySelectorAll('.chat-msg.ai')[1].textContent), null, { timeout: 5000 })
  const c2 = await page.evaluate(() => window.__calls[1].input.map(m => m.role).join(','))
  ok(c2 === 'user,assistant,user', 'follow-up question sends the conversation so far (' + c2 + ')')
  await page.screenshot({ path: SHOTS + '40-chat.png' })
  await page.keyboard.press('Escape')
  await page.evaluate(() => { location.hash = 'home' }); await page.waitForSelector('.preset')
})

await step('saved to the database and restored', async () => {
  await page.waitForTimeout(900)
  const keys = await page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('fakeDb') || '{}')))
  ok(keys.includes('data/users/user-1/session') && keys.includes('data/users/user-1/state'), 'test in progress is stored under the signed-in user (' + keys.map(k => k.split('/').pop()).join(', ') + ')')
  ok(await page.evaluate(() => Object.keys(localStorage).filter(k => /apchem-final\.(state|session)/.test(k)).length) === 0, 'nothing is duplicated into this browser while the database works')
  await page.reload()
  await page.waitForSelector('.resume')
  ok(/1 of 15 answered/.test(await page.locator('.resume').innerText()), 'the unfinished test comes back from the database after a reload')
})

await step('free-response second opinion and study plan', async () => {
  await page.locator('.resume').getByRole('button', { name: 'Discard' }).click()
  await page.locator('.dlg button.btn-danger, .dlg button.btn-primary').first().click()
  await page.goto(URL + '#topics')
  await page.waitForSelector('.topic')
  await btn('Unit 6 quiz').click()
  await btn('Begin').click()
  await page.waitForSelector('.choice')
  await page.locator('.choice').first().click()
  await page.evaluate(() => { const s = App.S.session; for (let i = 1; i < s.items.length; i++) s.answers[i] = i % 4; s.pos = s.items.length - 1; s.stage = 'frqintro'; App.saveSession(0); App.rerender() })
  await btn('Begin free response').click()
  await page.waitForSelector('.frq-part textarea')
  await page.locator('.frq-part textarea').first().fill('dH = -1276.8 kJ/mol')
  await btn('Finish and score').click()
  await page.waitForTimeout(200)
  const d = page.locator('.dlg button.btn-primary, .dlg button.btn-danger'); if (await d.count()) await d.first().click()
  await page.waitForSelector('.rubric')
  await btn('Check my answers with Claude').click()
  await page.waitForSelector('text=/Claude’s read: 1 of [12]/', { timeout: 5000 }) // part (a) of some Unit 6 FRQs has two rubric lines
  ok(true, 'Claude’s suggested marks appear under the part')
  const before = await page.locator('.rubric input[type=checkbox]:checked').count()
  await page.getByRole('button', { name: 'Use these marks' }).first().click()
  await page.waitForTimeout(150)
  const after = await page.locator('.rubric input[type=checkbox]:checked').count()
  ok(before === 0 && after === 1, 'suggested marks are only applied when the student accepts them (' + before + ' → ' + after + ')')
  await page.screenshot({ path: SHOTS + '41-grade.png', fullPage: true })
  await btn('See my results').click()
  await page.waitForSelector('.score-tiles')
  await btn('Study plan from Claude').click()
  await page.waitForSelector('text=/between molecules/', { timeout: 5000 })
  const plan = await page.evaluate(() => window.__calls[window.__calls.length - 1].input)
  ok(typeof plan === 'string' && /Topics to work on|Missed questions/.test(plan) && !/@|user-1/.test(plan), 'study-plan prompt lists the missed topics and carries no personal details')
  console.log('      study-plan prompt length: ' + plan.length + ' characters')
  await page.screenshot({ path: SHOTS + '42-plan.png' })
})

console.log(errors.length ? '\nERRORS:\n' + [...new Set(errors)].join('\n') : '\nno console or page errors')
console.log(fails ? fails + ' check(s) FAILED' : 'All browser checks passed.')
await browser.close()
process.exit(fails || errors.length ? 1 : 0)
