#!/usr/bin/env node
// Prints the id, topic and the start of the stem of every multiple-choice question of one unit, so that a writer can
// avoid repeating an existing scenario. Usage: node tools/stems.mjs <unit>
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const unit = +process.argv[2]
if (!(unit >= 1 && unit <= 6)) { console.error('usage: node tools/stems.mjs <unit 1-6>'); process.exit(2) }
const strip = s => String(s || '').replace(/<sub>(.*?)<\/sub>/g, '$1').replace(/<sup>(.*?)<\/sup>/g, '^$1').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
for (const f of fs.readdirSync(path.join(ROOT, 'bank')).filter(f => new RegExp(`^u${unit}[a-z]\\.json$`).test(f)).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank', f), 'utf8'))
  for (const [k, s] of Object.entries(d.sets || {})) console.log(`${d.packet}:${k} [set] ${strip(s.intro).slice(0, 200)}`)
  for (const q of d.questions) console.log(`${q.id} [${q.topic}${q.set ? ' ' + q.set : ''}] ${strip(q.stem).slice(0, 200)}`)
}
