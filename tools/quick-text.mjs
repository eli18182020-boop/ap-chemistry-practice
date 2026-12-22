#!/usr/bin/env node
// Prints a quick lesson as plain text, the way a student reads it: pictures as [their alt text], quick checks without the answers.
// Usage: node tools/quick-text.mjs <topic> [<topic> …]   (reads bank/quick/<topic>.json and the checks of bank/lessons/<topic>.json)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'))
const plain = s => String(s).replace(/<br\s*\/?>/g, '\n').replace(/<sup>(.*?)<\/sup>/g, '^$1').replace(/<\/p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim()
const names = read('docs/topics.json').topics
for (const id of process.argv.slice(2)) {
  const d = read(`bank/quick/${id}.json`), full = read(`bank/lessons/${id}.json`), out = []
  const figs = l => (l || []).forEach(f => out.push(`   [picture: ${plain(f.alt)}]`))
  out.push(`===== ${id} ${names.find(t => t.id === id)?.name} =====`, `BIG IDEA: ${plain(d.big)}`)
  d.parts.forEach((p, i) => {
    if (d.parts.length > 1) out.push('', `--- Part ${i + 1} of ${d.parts.length}: ${plain(p.title)} ---`)
    out.push('PICTURE IT'); figs(p.look.figures); out.push(plain(p.look.say), 'BUILD IT UP')
    p.steps.forEach((s, j) => { out.push(`${j + 1}. ${plain(s.say || s)}`); figs(s.figures) })
    out.push('PUT IT TOGETHER', plain(p.together.say))
    for (const q of p.together.eqs || []) out.push(`   ${plain(q.eq)}   (${plain(q.means)})`)
    for (const q of p.together.forms || []) out.push(`   ${plain(q)}`)
    out.push('SET IT UP'); p.setups.forEach(x => { out.push(`Q: ${plain(x.q)}`); figs(x.figures); x.steps.forEach(s => out.push(`   ${plain(s)}`)); out.push(`   = ${plain(x.answer)}`) })
    out.push('WATCH OUT'); p.watch.forEach(s => out.push(`! ${plain(s)}`))
    out.push('LITTLE THINGS'); p.little.forEach(s => out.push(`- ${plain(s)}`))
    out.push('QUICK CHECKS'); p.checks.forEach(c => { const q = full.checks[c]; out.push(`Q[${c}]: ${plain(q.q)}`); figs(q.figures); q.choices.forEach(x => out.push(`   ( ) ${plain(x)}`)) })
  })
  console.log(out.join('\n') + '\n')
}
