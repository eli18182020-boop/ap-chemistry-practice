#!/usr/bin/env node
// Assembles the files to publish in dist/: the site, the built data, and the format documents.
// Usage: node tools/dist.mjs [generator files to include, e.g. gen-u6.js gen-u1.js]   (default: every site/gen-u*.js)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SITE = path.join(ROOT, 'site'), DIST = path.join(ROOT, 'dist')
const all = fs.readdirSync(SITE).filter(f => /^gen-u\d[a-z]?\.js$/.test(f)).sort()
const want = process.argv.slice(2)
const gens = want.length ? all.filter(f => want.includes(f)) : all
const missing = want.filter(f => !all.includes(f))
if (missing.length) { console.error('No such generator file: ' + missing.join(', ')); process.exit(1) }
fs.rmSync(DIST, { recursive: true, force: true })
fs.mkdirSync(path.join(DIST, 'data'), { recursive: true })
fs.mkdirSync(path.join(DIST, 'docs/examples'), { recursive: true })
const out = []
const copy = (from, to) => { fs.copyFileSync(from, path.join(DIST, to)); out.push(to) }
for (const f of fs.readdirSync(SITE)) {
  if (f === 'index.html' || f === 'data' || /^gen-u/.test(f)) continue
  copy(path.join(SITE, f), f)
}
for (const f of gens) copy(path.join(SITE, f), f)
for (const f of fs.readdirSync(path.join(SITE, 'data'))) copy(path.join(SITE, 'data', f), 'data/' + f)
for (const f of ['README.md', 'AUTHOR_GUIDE.md', 'GEN_GUIDE.md', 'LESSON_GUIDE.md', 'QUICK_GUIDE.md', 'RECALL_GUIDE.md', 'CLASS_STYLE.md', 'INTAKE.md', 'TOPICS.md', 'topics.json']) copy(path.join(ROOT, 'docs', f), 'docs/' + f)
for (const f of fs.readdirSync(path.join(ROOT, 'docs/examples'))) copy(path.join(ROOT, 'docs/examples', f), 'docs/examples/' + f)
let html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8')
const block = '<!--GEN-->\n' + gens.map(f => `<script src="${f}"></script>`).join('\n') + '\n<!--/GEN-->'
if (!/<!--GEN-->[\s\S]*<!--\/GEN-->/.test(html)) { console.error('index.html has no generator block'); process.exit(1) }
html = html.replace(/<!--GEN-->[\s\S]*<!--\/GEN-->/, block)
fs.writeFileSync(path.join(DIST, 'index.html'), html); out.push('index.html')
const size = out.reduce((t, f) => t + fs.statSync(path.join(DIST, f)).size, 0)
console.log(`dist/: ${out.length} files, ${(size / 1024).toFixed(0)} KB; generators: ${gens.join(', ') || 'none'}`)
fs.writeFileSync(path.join(DIST, '.files.json'), JSON.stringify(out.sort()))
