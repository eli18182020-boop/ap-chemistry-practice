#!/usr/bin/env node
// Assembles the site's data files from the verified question bank.
// Usage: node tools/build.mjs [--allow-partial]
//   bank/u<unit><letter>.json   multiple-choice packets      -> site/data/mcq.json + site/data/sets.json
//   bank/u<unit>-frq-*.json     free-response questions      -> site/data/frq.json
//   bank/u<unit>-notes.json     topic review cards           -> site/data/notes.json
//   docs/topics.json            units and topics             -> site/data/topics.json
// Every bank file must pass tools/validate.mjs first. Data files hold one record per line.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BANK = path.join(ROOT, 'bank'), OUT = path.join(ROOT, 'site/data')
const partial = process.argv.includes('--allow-partial')
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'))
// --skip=u1x,u2x leaves out packets (by file name without .json), e.g. ones still being verified
const skipArg = process.argv.find(a => a.startsWith('--skip='))
const skip = new Set(skipArg ? skipArg.slice(7).split(',').map(s => s.trim()).filter(Boolean) : [])
const files = fs.readdirSync(BANK).filter(f => f.endsWith('.json') && !skip.has(f.replace(/\.json$/, ''))).sort()
if (skip.size) console.log('  skipping: ' + [...skip].join(', '))
const problems = []

for (const f of files) {
  const res = spawnSync('node', [path.join(ROOT, 'tools/validate.mjs'), path.join(BANK, f)], { encoding: 'utf8' })
  if (res.status !== 0) problems.push(`${f} does not pass the validator`)
}

const topics = read(path.join(ROOT, 'docs/topics.json'))
// Unit 6 questions that need a unit conversion: listed by the verifiers in bank/verify/u6*.report.json ("conv": [ids]).
const convFile = path.join(BANK, 'verify/u6-conv.json')
let convIds = fs.existsSync(convFile) ? new Set(read(convFile)) : null
const VER = path.join(BANK, 'verify')
if (fs.existsSync(VER)) for (const f of fs.readdirSync(VER).filter(f => /^u6[a-z]\.report\.json$/.test(f))) {
  try { const r = read(path.join(VER, f)); if (Array.isArray(r.conv)) { convIds = convIds || new Set(); r.conv.forEach(id => convIds.add(id)) } } catch (e) { problems.push(`${f} is not readable`) }
}
const plain = s => String(s || '').replace(/<[^>]+>/g, ' ')

const mcq = [], sets = [], frq = [], notes = []
for (const f of files) {
  const d = read(path.join(BANK, f))
  if (d.kind === 'mcq') {
    for (const [k, s] of Object.entries(d.sets || {})) sets.push({ id: `${d.packet}:${k}`, ...s })
    for (const q of d.questions) {
      const rec = { ...q, unit: d.unit, packet: d.packet }
      if (d.style) rec.style = d.style
      if (q.set) rec.set = `${d.packet}:${q.set}`
      if (d.unit === 6 && ['6.4', '6.5', '6.6'].includes(q.topic)) {
        const t = plain(q.stem) + ' ' + plain(q.ask) + ' ' + plain(q.solution) + ' ' + q.choices.map(plain).join(' ')
        const mixed = (/\bkJ\b/.test(t) && /\d\s?J\b/.test(t)) || /\bkg\b/.test(t) || /\bcal\b/.test(t) || /\bmg\b/.test(t) || /J\/\(mol/.test(t) && /J\/\(g/.test(t)
        if (convIds ? convIds.has(q.id) : (q.skill === 'calc' && mixed)) rec.conv = true
      }
      mcq.push(rec)
    }
  } else if (d.kind === 'frq') for (const x of d.frqs) frq.push(d.style ? { ...x, unit: d.unit, style: d.style } : { ...x, unit: d.unit })
  else if (d.kind === 'notes') for (const n of d.notes) notes.push({ ...n, unit: d.unit })
}

// ---- completeness checks ----
const ids = new Set()
for (const q of mcq) { if (ids.has(q.id)) problems.push(`duplicate question id ${q.id}`); ids.add(q.id) }
const perTopic = Object.fromEntries(topics.topics.map(t => [t.id, 0]))
for (const q of mcq) perTopic[q.topic]++
for (const [t, n] of Object.entries(perTopic)) if (n < 2) problems.push(`topic ${t} has only ${n} multiple-choice question(s)`)
for (const u of topics.units) {
  const fs_ = frq.filter(x => x.unit === u.unit)
  if (!fs_.some(x => x.kind === 'long') || fs_.filter(x => x.kind === 'short').length < 2) problems.push(`unit ${u.unit} needs 1 long and 2 short free-response questions (has ${fs_.map(x => x.kind).join(', ') || 'none'})`)
}
const noted = new Set(notes.map(n => n.topic))
for (const t of topics.topics) if (!noted.has(t.id)) problems.push(`topic ${t.id} has no review card`)
const conv = mcq.filter(q => q.conv)
if (conv.filter(q => q.topic === '6.4').length < 4) problems.push(`only ${conv.filter(q => q.topic === '6.4').length} topic 6.4 questions are flagged as unit-conversion questions`)

if (problems.length) {
  console.log('PROBLEMS:\n  ' + problems.join('\n  '))
  if (!partial) { console.log('Build stopped (use --allow-partial to build anyway).'); process.exit(1) }
}

fs.mkdirSync(OUT, { recursive: true })
const lines = arr => '[\n' + arr.map(r => JSON.stringify(r)).join(',\n') + '\n]\n'
fs.writeFileSync(path.join(OUT, 'mcq.json'), lines(mcq))
fs.writeFileSync(path.join(OUT, 'sets.json'), lines(sets))
fs.writeFileSync(path.join(OUT, 'frq.json'), lines(frq))
fs.writeFileSync(path.join(OUT, 'notes.json'), lines(notes))
fs.writeFileSync(path.join(OUT, 'topics.json'), JSON.stringify(topics))
const kb = f => (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + ' KB'
console.log(`Built site/data: ${mcq.length} multiple-choice (${sets.length} sets, ${conv.length} unit-conversion, ${mcq.filter(q => q.style === 'class').length} class-style), ${frq.length} free-response, ${notes.length} review cards`)
console.log(`  mcq.json ${kb('mcq.json')}, frq.json ${kb('frq.json')}, notes.json ${kb('notes.json')}, sets.json ${kb('sets.json')}`)
console.log('  per unit: ' + topics.units.map(u => `U${u.unit} ${mcq.filter(q => q.unit === u.unit).length}`).join(', '))
