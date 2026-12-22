#!/usr/bin/env node
// Renders every figure of a bank file to PNG so that authors and reviewers can look at what students will see.
// Usage: node tools/render-figs.mjs <bank-file.json> [--dark] [--phone]
// --phone draws the same images as a phone shows them: a 390 px screen, cards as wide as the app's (names end in -phone.png).
// Output: bank/figs/<question-or-frq-id>.png (one image per question that has figures) and a list of the files written.
// Lesson files (bank/lessons/<topic>.json) give one image per section, worked example or quick check with figures,
// named L<unit>_<topic>-s<n>.png, -ex<n>.png, -check<n>.png and -eq<n>.png (e.g. bank/figs/L2_7-s3.png).
// Quick lessons (bank/quick/<topic>.json) give one image per part with figures: Q<unit>_<topic>-p<n>.png.
// Recall-card files (bank/recall/u<unit>.json) give one image per card with figures, named by card id.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const file = process.argv[2]
if (!file || file.startsWith('--')) { console.error('usage: node tools/render-figs.mjs <bank-file.json> [--dark] [--phone]'); process.exit(2) }
const data = JSON.parse(fs.readFileSync(file, 'utf8'))
const dark = process.argv.includes('--dark'), phone = process.argv.includes('--phone')

// Collect cards: { id, groups: [{ title, figures, compact }] }
const cards = []
const add = (id, groups) => { const g = groups.filter(x => x.figures && x.figures.length); if (g.length) cards.push({ id, groups: g }) }
if (Array.isArray(data.questions)) for (const q of data.questions) {
  const set = q.set && data.sets && data.sets[q.set]
  add(q.id, [
    { title: 'set stimulus', figures: set && set.figures },
    { title: 'question figure(s)', figures: q.figures },
    ...(q.choiceFigures || []).map((f, i) => ({ title: `choice ${i + 1}${q.choices && q.choices[i] ? ': ' + q.choices[i].replace(/<[^>]+>/g, '') : ''}`, figures: [f], compact: true })),
  ])
}
if (Array.isArray(data.frqs)) for (const f of data.frqs) {
  add(f.id, [{ title: 'intro figure(s)', figures: f.figures }, ...f.parts.flatMap(p => [{ title: `part ${p.label} figure(s)`, figures: p.figures }, { title: `part ${p.label} MODEL ANSWER figure(s)`, figures: p.modelFigures }])])
}
if (data.kind === 'lesson') {
  const T = 'L' + data.topic.replace('.', '_')
  ;(data.sections || []).forEach((s, i) => add(`${T}-s${i + 1}`, [{ title: `section ${i + 1}: ${String(s.heading || '').replace(/<[^>]+>/g, '')}`, figures: s.figures }]))
  ;(data.examples || []).forEach((x, i) => add(`${T}-ex${i + 1}`, [{ title: `worked example ${i + 1}`, figures: x.figures }]))
  ;(data.checks || []).forEach((c, i) => add(`${T}-check${i + 1}`, [{ title: `quick check ${i + 1}`, figures: c.figures }]))
  ;(data.equations || []).forEach((q, i) => add(`${T}-eq${i + 1}`, [{ title: `equation ${i + 1}: ${String(q.name || '').replace(/<[^>]+>/g, '')} (why it works)`, figures: q.figures }]))
}
if (data.kind === 'quick') (data.parts || []).forEach((p, i) => add(`Q${data.topic.replace('.', '_')}-p${i + 1}`, [
  { title: 'picture', figures: p.look && p.look.figures },
  ...(p.steps || []).map((s, j) => ({ title: `step ${j + 1}`, figures: s && s.figures })),
  ...(p.setups || []).map((x, j) => ({ title: `worked ${j + 1}`, figures: x.figures })),
]))
// Recall-card files (bank/recall/u<unit>.json): one image per card with figures, named by the card id (e.g. bank/figs/r7.4-3.png)
if (data.kind === 'recall') for (const c of data.cards || []) add(c.id, [{ title: 'prompt figure(s)', figures: c.figures }, { title: 'ANSWER figure(s)', figures: c.answerFigures }])
if (data.figures) add(data.id || 'gallery', data.figures.map((f, i) => ({ title: `${i + 1}. ${f.type}`, figures: [f], compact: f.__compact })))
if (!cards.length) { console.log('No figures in this file.'); process.exit(0) }

const html = `<!doctype html><html${dark ? ' data-theme="dark"' : ''}><head><meta charset="utf-8">
<link rel="stylesheet" href="${pathToFileURL(path.join(ROOT, 'site/styles.css'))}">
<style>body{margin:0;padding:16px;background:var(--bg);font-family:system-ui,sans-serif;color:var(--ink)}
.card{background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:12px 14px;margin:0 0 14px;width:720px;box-sizing:border-box}
.card h2{font-size:13px;margin:0 0 6px;font-weight:700}.card h3{font-size:11px;margin:10px 0 4px;color:var(--ink-2);font-weight:600;text-transform:none}
.row{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start}.choice{width:330px}
${phone ? 'body{padding:14px 18px}.card{width:354px;padding:12px 14px}.choice{width:218px}' : ''}</style>
<script src="${pathToFileURL(path.join(ROOT, 'site/rich.js'))}"></script><script src="${pathToFileURL(path.join(ROOT, 'site/fig.js'))}"></script></head><body><script>
const cards = ${JSON.stringify(cards).replace(/</g, '\\u003c')};
for (const c of cards) {
  const sec = document.createElement('section'); sec.className = 'card'; sec.id = 'card-' + c.id
  const h = document.createElement('h2'); h.textContent = c.id; sec.appendChild(h)
  for (const g of c.groups) {
    const t = document.createElement('h3'); t.textContent = g.title; sec.appendChild(t)
    const row = document.createElement('div'); row.className = 'row' + (g.compact ? ' choice' : '')
    for (const f of g.figures) row.appendChild(Fig.render(f, { compact: !!g.compact }))
    sec.appendChild(row)
  }
  document.body.appendChild(sec)
}
</script></body></html>`

const outDir = path.join(ROOT, 'bank/figs')
fs.mkdirSync(outDir, { recursive: true })
const tmp = path.join(outDir, `.render-${path.basename(file)}${dark ? '-dark' : ''}${phone ? '-phone' : ''}.html`)
fs.writeFileSync(tmp, html)
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 760, height: 900 }, deviceScaleFactor: phone ? 2 : 1.5 })
const problems = []
page.on('pageerror', e => problems.push(String(e)))
page.on('console', m => { if (m.type() === 'error') problems.push(m.text()) })
await page.goto(pathToFileURL(tmp).href)
await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))) // phone figures are fitted to their cards on the first frame
const written = []
for (const c of cards) {
  const loc = page.locator(`[id="card-${c.id}"]`)
  const out = path.join(outDir, `${c.id}${dark ? '-dark' : ''}${phone ? '-phone' : ''}.png`)
  await loc.screenshot({ path: out })
  const fallback = await loc.locator('.fig-fallback').count()
  if (fallback) problems.push(`${c.id}: ${fallback} figure(s) could not be drawn`)
  written.push(out)
}
await browser.close()
fs.unlinkSync(tmp)
for (const w of written) console.log(w)
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exit(1) }
console.log(`Rendered ${written.length} image(s). Open each PNG with your image-reading tool to check the figure.`)
