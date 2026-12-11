#!/usr/bin/env node
// Compares a blind-solve file with the answer key of its packet.
// Usage: node tools/compare.mjs bank/verify/<packet>.solve.json
// The solve file is { "packet": "u1a", "answers": { "u1a-01": 2, ... } } with 0-based choice indexes.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const file = process.argv[2]
if (!file) { console.error('usage: node tools/compare.mjs bank/verify/<packet>.solve.json'); process.exit(2) }
const solve = JSON.parse(fs.readFileSync(file, 'utf8'))
const packetFile = fs.existsSync(path.join(ROOT, 'bank', solve.packet + '.json')) ? path.join(ROOT, 'bank', solve.packet + '.json') : path.join(ROOT, 'bank/gen', solve.packet + '.json')
const key = JSON.parse(fs.readFileSync(packetFile, 'utf8'))
const strip = s => String(s).replace(/<sup>(.*?)<\/sup>/g, '^$1').replace(/<[^>]+>/g, '').slice(0, 90)
let same = 0, diff = 0, missing = 0
for (const q of key.questions) {
  const a = solve.answers ? solve.answers[q.id] : undefined
  if (a === undefined || a === null) { missing++; console.log(`NOT ANSWERED ${q.id}`); continue }
  if (a === q.answer) { same++; continue }
  diff++
  console.log(`MISMATCH ${q.id}: you chose choice ${a + 1} "${strip(q.choices[a] ?? '?')}"; the key is choice ${q.answer + 1} "${strip(q.choices[q.answer])}"`)
}
console.log(`${solve.packet}: ${same} agree, ${diff} disagree, ${missing} not answered (of ${key.questions.length})`)
