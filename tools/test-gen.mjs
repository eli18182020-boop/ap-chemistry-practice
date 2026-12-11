#!/usr/bin/env node
// Tests the question generators in site/gen-u*.js.
// Usage: node tools/test-gen.mjs [id-substring] [--seeds 300] [--show 2]
//   --show k   also prints k sample questions per generator as readable text (proofread them!)
// For every generator it builds questions for many seeds and checks structure, determinism, distinct choices and
// number formatting; then it writes 12 samples to bank/gen/gen-<id>.json and runs the bank validator on them.
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? Number(args[i + 1]) : dflt }
const SEEDS = opt('--seeds', 300), SHOW = opt('--show', 0)
const filter = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || ''

const ctx = { console }
ctx.globalThis = ctx
vm.createContext(ctx)
const files = ['site/ref.js', 'site/gen.js', ...fs.readdirSync(path.join(ROOT, 'site')).filter(f => /^gen-u\d[a-z]?\.js$/.test(f)).sort().map(f => 'site/' + f)]
// A generator file that does not load (for example while it is being edited) only fails the run when the filter
// could match it, so one unit's work in progress does not block testing another unit.
let loadFailed = 0
for (const f of files) {
  try { vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }) } catch (e) {
    const unit = (f.match(/gen-(u\d)/) || [])[1]
    const relevant = !unit || !filter || filter.startsWith(unit) || !/^u\d/.test(filter)
    console.log((relevant ? 'LOAD ERROR ' : 'note: skipped (does not load) ') + f + ': ' + e.message)
    if (relevant) loadFailed++
  }
}
if (loadFailed) { console.log('\nFix the file(s) above first.'); process.exit(1) }
const Gen = ctx.Gen
const TOPICS = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/topics.json'), 'utf8')).topics.map(t => t.id))
const strip = s => String(s).replace(/<sup>(.*?)<\/sup>/g, '^$1').replace(/<sub>(.*?)<\/sub>/g, '_$1').replace(/<\/p>\s*<p>/g, '\n').replace(/<[^>]+>/g, '')
const plain = s => String(s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
const leading = c => { const m = String(c).replace(/<sup>(.*?)<\/sup>/g, '^$1').replace(/<[^>]+>/g, '').replace(/−/g, '-').match(/^\s*(-?\d+(?:\.\d+)?)\.?(?:\s*×\s*10\^(-?\d+))?/); return m ? parseFloat(m[1]) * (m[2] ? 10 ** parseInt(m[2]) : 1) : null }

let failed = 0
const defs = Gen.list().filter(d => d.id.includes(filter))
if (!defs.length) { console.log('No generator matches "' + filter + '".'); process.exit(1) }
for (const def of defs) {
  const problems = [], stems = new Set(), pos = [0, 0, 0, 0], samples = []
  if (!/^u[1-6]-[a-z0-9-]+$/.test(def.id)) problems.push('id must look like "u6-heat-kj" (unit prefix, lowercase, hyphens)')
  if (!TOPICS.has(def.topic)) problems.push('unknown topic ' + def.topic)
  else if (def.topic.split('.')[0] !== def.id.charAt(1)) problems.push('topic ' + def.topic + ' is not in the unit named by the id')
  if (!['calc', 'concept', 'data', 'model', 'lab', 'justify'].includes(def.skill)) problems.push('bad skill')
  if (![1, 2, 3].includes(def.difficulty)) problems.push('bad difficulty')
  if (!def.title) problems.push('title is missing')
  let built = 0
  for (let seed = 1; seed <= SEEDS; seed++) {
    let q
    try { q = Gen.make(def.id, seed) } catch (e) { problems.push(`seed ${seed}: ${e.message}`); if (problems.length > 8) break; continue }
    built++
    const json = JSON.stringify(q), where = `seed ${seed}`
    const bad = json.match(/\bNaN\b|undefined|Infinity|\[object|\bnull\b/)
    if (bad) problems.push(`${where}: text contains "${bad[0]}"`)
    if (/\d\.\d{7,}/.test(json)) problems.push(`${where}: unrounded number in text (${json.match(/\d+\.\d{7,}/)[0]}): format every number with h.sig / h.fix`)
    if (new Set(q.choices.map(plain)).size !== 4) problems.push(`${where}: choices are not distinct`)
    if (!(q.answer >= 0 && q.answer <= 3)) problems.push(`${where}: bad answer index`)
    else if (!/^Correct\b/.test(q.rationales[q.answer])) problems.push(`${where}: correct rationale does not start with "Correct."`)
    if (JSON.stringify(Gen.make(def.id, seed)) !== json) problems.push(`${where}: not deterministic (use only the helpers' random functions, never Math.random or Date)`)
    if (q.ordered) { const v = q.choices.map(leading); if (v.every(x => x !== null) && !v.every((x, k) => !k || x >= v[k - 1])) problems.push(`${where}: "ordered" choices are not ascending: ${q.choices.map(strip).join(' | ')}`) }
    stems.add(q.stem); pos[q.answer]++
    if (samples.length < 12) samples.push(q)
    if (problems.length > 8) break
  }
  let verdict = 'not validated'
  if (samples.length) {
    const unit = Number(def.topic.split('.')[0]), file = path.join(ROOT, 'bank/gen', `gen-${def.id}.json`)
    const packet = { kind: 'mcq', packet: 'gen-' + def.id, unit, questions: samples.map((q, i) => { const c = { ...q, id: `gen-${def.id}-${String(i + 1).padStart(2, '0')}` }; delete c.gen; delete c.seed; return c }) }
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(packet, null, 1))
    const res = spawnSync('node', [path.join(ROOT, 'tools/validate.mjs'), file, '--gen'], { encoding: 'utf8' })
    const out = (res.stdout || '') + (res.stderr || '')
    verdict = /\nPASS|^PASS/.test(out) ? 'validator PASS' : 'validator FAIL'
    const lines = out.trim().split('\n').filter(l => /^(ERROR|warning)/.test(l))
    if (res.status !== 0) problems.push('validator:\n    ' + lines.slice(0, 12).join('\n    '))
    else if (lines.length) console.log(lines.slice(0, 6).map(l => '    ' + l).join('\n'))
  }
  if (built && stems.size < Math.min(40, built * 0.5)) problems.push(`only ${stems.size} different stems in ${built} seeds: add more variation (numbers, substances, what is asked)`)
  if (built >= 100 && pos.some(c => c > built * 0.55)) problems.push(`the correct answer lands in one position too often (${pos.join('/')}): add distractors on both sides of the correct value`)
  console.log(`${problems.length ? 'FAIL' : 'ok  '}  ${def.id.padEnd(26)} topic ${def.topic}  built ${built}/${SEEDS}  stems ${stems.size}  answer positions ${pos.join('/')}  ${verdict}`)
  for (const p of problems) console.log('    - ' + p)
  if (problems.length) failed++
  for (const q of samples.slice(0, SHOW)) {
    console.log('\n  --- ' + q.id + ' ---\n  ' + strip(q.stem).replace(/\n/g, '\n  '))
    if (q.figures) console.log('  [figures: ' + q.figures.map(f => f.type).join(', ') + ']')
    if (q.ask) console.log('  ' + strip(q.ask))
    q.choices.forEach((c, i) => console.log(`   ${i === q.answer ? '*' : ' '} ${strip(c)}\n        ${strip(q.rationales[i])}`))
    console.log('  SOLUTION: ' + strip(q.solution).replace(/\n/g, '\n  ') + '\n  TAKEAWAY: ' + strip(q.takeaway))
  }
}
console.log(failed ? `\n${failed} generator(s) FAILED` : `\nAll ${defs.length} generator(s) passed.`)
process.exit(failed ? 1 : 0)
