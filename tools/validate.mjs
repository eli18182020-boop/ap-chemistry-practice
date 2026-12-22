#!/usr/bin/env node
// Validates a question-bank file (kind: mcq | frq | notes | plan) against the format in docs/AUTHOR_GUIDE.md,
// or a lesson file (kind: lesson | lesson-unit, in bank/lessons/) against docs/LESSON_GUIDE.md,
// or a recall-card file (kind: recall, bank/recall/u<unit>.json) against docs/RECALL_GUIDE.md,
// or a quick lesson (kind: quick, bank/quick/<topic>.json) against docs/QUICK_GUIDE.md.
// Usage: node tools/validate.mjs <file.json> [--summary]
// On success for mcq/frq files it also writes a "blind" copy (no answers or explanations) to bank/blind/.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const TOP = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/topics.json'), 'utf8'))
const TOPICS = new Map(TOP.topics.map(t => [t.id, t]))

const GEN = process.argv.includes('--gen') // generator samples: free ids, no answer-position balance
const errs = [], warns = []
const E = (where, msg) => errs.push(`${where}: ${msg}`)
const W = (where, msg) => warns.push(`${where}: ${msg}`)

const TAGS = {
  block: new Set(['p', 'br', 'sub', 'sup', 'i', 'b', 'em', 'strong', 'ul', 'ol', 'li']),
  inline: new Set(['sub', 'sup', 'i', 'b', 'em', 'strong', 'br']),
  label: new Set(['sub', 'sup', 'i', 'b']),
}
const TAG_RE = /<\/?([a-zA-Z][a-zA-Z0-9]*)([^<>]*)>/g
const isNum = v => typeof v === 'number' && Number.isFinite(v)
const isInt = v => Number.isInteger(v)
const isObj = v => v && typeof v === 'object' && !Array.isArray(v)
const strip = s => String(s).replace(TAG_RE, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const wc = s => (strip(s).trim().match(/\S+/g) || []).length
const norm = s => strip(s).toLowerCase().replace(/\s+/g, ' ').trim()

/** Checks one text field. mode: block | inline | label. Returns the word count. */
function text(s, where, { mode = 'block', required = true, min = 0, noLetters = false } = {}) {
  if (s === undefined || s === null) { if (required) E(where, 'is missing'); return 0 }
  if (typeof s !== 'string') { E(where, 'must be a string'); return 0 }
  if (!s.trim()) { if (required) E(where, 'is empty'); return 0 }
  const allowed = TAGS[mode]
  const stack = []
  let m
  TAG_RE.lastIndex = 0
  while ((m = TAG_RE.exec(s))) {
    const name = m[1].toLowerCase(), rest = m[2].trim(), closing = m[0].startsWith('</')
    if (!allowed.has(name)) { E(where, `tag <${name}> is not allowed here (allowed: ${[...allowed].join(' ')})`); continue }
    if (rest && rest !== '/') E(where, `attributes are not allowed (${m[0]})`)
    if (name === 'br') continue
    if (closing) { const top = stack.pop(); if (top !== name) E(where, `closing tag </${name}> does not match <${top ?? 'nothing'}>`) }
    else stack.push(name)
  }
  if (stack.length) E(where, `unclosed tag(s): ${stack.map(t => `<${t}>`).join(' ')}`)
  const noTags = s.replace(TAG_RE, '')
  if (/[<>]/.test(noTags)) E(where, 'stray "<" or ">": write &lt; / &gt; for inequalities and use the characters → and ⇌ for arrows')
  if (/&(?!(?:lt|gt|amp|nbsp);)/.test(noTags)) E(where, 'bare "&" or unsupported entity: only &lt; &gt; &amp; &nbsp; exist; type °, ×, −, Δ, → directly')
  const bare = strip(s)
  if (/\$|\\\(|\\frac|\\text|\\times|\\cdot/.test(bare)) E(where, 'LaTeX is not supported: use <sub>, <sup> and Unicode characters')
  if (/`|\*\*|__/.test(bare)) E(where, 'Markdown is not supported: use <b>, <i>')
  if (/\^/.test(bare)) E(where, 'caret "^" found: write exponents and charges with <sup>')
  if (/[A-Za-z\])]_[\d{A-Za-z]/.test(bare)) E(where, 'underscore subscript found: write subscripts with <sub>')
  if (/\d\s*[xX*]\s*10(?!\d)/.test(bare)) E(where, 'scientific notation must look like 2.5 × 10<sup>−3</sup> (use the × character)')
  if (/\d[eE][-+−]\d/.test(bare)) E(where, 'scientific notation must look like 2.5 × 10<sup>−3</sup>, not 2.5e-3')
  for (const sup of s.matchAll(/<sup>(.*?)<\/sup>/g)) if (sup[1].includes('-')) E(where, `use the minus sign − (U+2212), not a hyphen, inside <sup>${sup[1]}</sup>`)
  if (/(^|[\s(=×+\/,;:])-\d/.test(bare)) W(where, 'a hyphen is used as a negative sign: use the minus sign − (U+2212)')
  if (/J\/(g|kg|mol)\s*[·*]?\s*(°C|K)\b/.test(bare)) W(where, 'write compound units with parentheses, e.g. J/(g·°C) and J/(mol·K)')
  if (noLetters && /\b(?:[Cc]hoice|[Oo]ption|[Aa]nswer|[Dd]istractor)s?\s+\(?[A-D]\)?(?![A-Za-z])/.test(bare)) E(where, 'do not refer to choices by letter (choices may be shuffled): describe the choice by its content')
  const n = wc(s)
  if (min && n < min) E(where, `is too short (${n} words; at least ${min} needed)`)
  return n
}

function keys(obj, allowed, where) {
  for (const k of Object.keys(obj)) if (!allowed.includes(k)) E(where, `unknown key "${k}" (allowed: ${allowed.join(', ')})`)
}
function arr(v, where, min, max) {
  if (!Array.isArray(v)) { E(where, 'must be an array'); return false }
  if (v.length < min || v.length > max) { E(where, `must have ${min === max ? min : `${min}–${max}`} entries (has ${v.length})`); return false }
  return true
}
const bool = (v, where) => { if (v !== undefined && typeof v !== 'boolean') E(where, 'must be true or false') }

// ---------- figures ----------
function atomDefs(atoms, where) {
  if (!isObj(atoms)) { E(where, 'atoms must be an object of {KEY: {label, size?, tone?}}'); return new Set() }
  const ks = Object.keys(atoms)
  if (ks.length < 1 || ks.length > 6) E(where, 'atoms must define 1–6 particle kinds')
  for (const k of ks) {
    const a = atoms[k], w = `${where}.atoms.${k}`
    if (!/^[A-Za-z][A-Za-z0-9]{0,3}$/.test(k)) E(w, 'key must be 1–4 letters/digits starting with a letter')
    if (!isObj(a)) { E(w, 'must be an object'); continue }
    keys(a, ['label', 'size', 'tone'], w)
    text(a.label, `${w}.label`, { mode: 'label', required: false })
    if (a.label && strip(a.label).length > 5) E(`${w}.label`, 'label must be at most 5 visible characters')
    if (a.size !== undefined && !(isNum(a.size) && a.size >= 0.4 && a.size <= 1.6)) E(`${w}.size`, 'must be a number 0.4–1.6')
    if (a.tone !== undefined && !(isInt(a.tone) && a.tone >= 1 && a.tone <= 6)) E(`${w}.tone`, 'must be an integer 1–6')
  }
  return new Set(ks)
}
function axis(a, where) {
  if (a === undefined) return
  if (!isObj(a)) return E(where, 'must be an object {min?, max?, ticks?}')
  keys(a, ['min', 'max', 'ticks'], where)
  for (const k of ['min', 'max']) if (a[k] !== undefined && !isNum(a[k])) E(`${where}.${k}`, 'must be a number')
  if (isNum(a.min) && isNum(a.max) && a.min >= a.max) E(where, 'min must be less than max')
  if (a.ticks !== undefined && a.ticks !== 'none') {
    if (!Array.isArray(a.ticks) || a.ticks.length < 2 || a.ticks.length > 14 || !a.ticks.every(isNum)) E(`${where}.ticks`, 'must be "none" or an array of 2–14 numbers')
    else if (a.ticks.some((t, i) => i && t <= a.ticks[i - 1])) E(`${where}.ticks`, 'must be in ascending order')
  }
}
function profilePath(p, where) {
  if (!arr(p, where, 3, 9)) return
  if (p.length % 2 === 0) return E(where, 'must alternate level, peak, level, … and so have an odd number of entries')
  p.forEach((s, i) => {
    const w = `${where}[${i}]`
    if (!isObj(s)) return E(w, 'must be an object')
    if (i % 2 === 0) { keys(s, ['e', 'label'], w); if (!isNum(s.e)) E(w, 'a level needs a numeric "e"') }
    else { keys(s, ['ts', 'label'], w); if (!isNum(s.ts)) E(w, 'a peak needs a numeric "ts"'); else if (isNum(p[i - 1]?.e) && isNum(p[i + 1]?.e) && !(s.ts > p[i - 1].e && s.ts > p[i + 1].e)) E(w, 'a peak (ts) must be higher than the levels on both sides') }
    text(s.label, `${w}.label`, { mode: 'label', required: false })
  })
}
const VALENCE = { H: 1, He: 2, Li: 1, Be: 2, B: 3, C: 4, N: 5, O: 6, F: 7, Ne: 8, Na: 1, Mg: 2, Al: 3, Si: 4, P: 5, S: 6, Cl: 7, Ar: 8, K: 1, Ca: 2, Ga: 3, Ge: 4, As: 5, Se: 6, Br: 7, Kr: 8, I: 7, Xe: 8, Sn: 4, Sb: 5, Te: 6 }
const FIG = {
  table: { keys: ['type', 'alt', 'headers', 'rows', 'caption'], check(f, w) {
    if (arr(f.headers, `${w}.headers`, 1, 8)) f.headers.forEach((h, i) => text(h, `${w}.headers[${i}]`, { mode: 'inline' }))
    if (arr(f.rows, `${w}.rows`, 1, 14)) f.rows.forEach((r, i) => { if (!Array.isArray(r) || r.length !== (f.headers?.length ?? -1)) E(`${w}.rows[${i}]`, 'each row must have one cell per header'); else r.forEach((c, j) => text(c, `${w}.rows[${i}][${j}]`, { mode: 'inline' })) })
    text(f.caption, `${w}.caption`, { mode: 'inline', required: false })
  } },
  pes: { keys: ['type', 'alt', 'peaks', 'showBE', 'peakLabels', 'range'], check(f, w) {
    if (f.range !== undefined && (!Array.isArray(f.range) || f.range.length !== 2 || !f.range.every(v => isNum(v) && v > 0) || f.range[0] >= f.range[1])) E(`${w}.range`, 'must be [lowest, highest] binding energy in MJ/mol for the axis (use it to give two spectra the same axis)')
    if (arr(f.peaks, `${w}.peaks`, 1, 10)) f.peaks.forEach((p, i) => { if (!isObj(p) || !(isNum(p.be) && p.be > 0) || !(isInt(p.n) && p.n >= 1 && p.n <= 14)) E(`${w}.peaks[${i}]`, 'needs {be: binding energy in MJ/mol (> 0), n: number of electrons (1–14)}'); else { keys(p, ['be', 'n', 'label'], `${w}.peaks[${i}]`); if (p.label !== undefined && (typeof p.label !== 'string' || !/^\d+(\.\d+)?$/.test(p.label) || Math.abs(parseFloat(p.label) - p.be) > 1e-9)) E(`${w}.peaks[${i}].label`, 'must be the binding energy written as text, to keep trailing zeros (for example "1.00")') } })
    bool(f.showBE, `${w}.showBE`)
    if (f.peakLabels !== undefined && (!Array.isArray(f.peakLabels) || f.peakLabels.length !== f.peaks?.length || f.peakLabels.some(l => typeof l !== 'string' || l.length > 3))) E(`${w}.peakLabels`, 'must be an array of short strings, one per peak')
  } },
  massspec: { keys: ['type', 'alt', 'peaks', 'showPct', 'yLabel', 'decimals', 'yMax', 'mzRange'], check(f, w) {
    if (f.yMax !== undefined && ![20, 40, 60, 80, 100].includes(f.yMax)) E(`${w}.yMax`, 'must be 20, 40, 60, 80 or 100: a fixed top for the abundance axis (use the same value on figures that are compared)')
    if (f.yMax !== undefined && Array.isArray(f.peaks) && f.peaks.some(p => isObj(p) && isNum(p.pct) && p.pct > f.yMax)) E(`${w}.yMax`, 'is below the tallest peak')
    if (f.mzRange !== undefined) { if (!(Array.isArray(f.mzRange) && f.mzRange.length === 2 && f.mzRange.every(isNum) && f.mzRange[0] < f.mzRange[1])) E(`${w}.mzRange`, 'must be [lowest mass, highest mass] for a fixed mass axis'); else if (Array.isArray(f.peaks) && f.peaks.some(p => isObj(p) && isNum(p.mz) && (p.mz <= f.mzRange[0] || p.mz >= f.mzRange[1]))) E(`${w}.mzRange`, 'must leave every peak strictly inside the range') }
    if (f.decimals !== undefined && !(isInt(f.decimals) && f.decimals >= 0 && f.decimals <= 3)) E(`${w}.decimals`, 'must be 0 to 3: decimal places shown on the percentage labels')
    if (arr(f.peaks, `${w}.peaks`, 1, 10)) f.peaks.forEach((p, i) => { if (!isObj(p) || !(isNum(p.mz) && p.mz > 0) || !(isNum(p.pct) && p.pct > 0 && p.pct <= 100)) E(`${w}.peaks[${i}]`, 'needs {mz: mass in amu, pct: relative abundance 0–100}'); else keys(p, ['mz', 'pct'], `${w}.peaks[${i}]`) })
    bool(f.showPct, `${w}.showPct`); text(f.yLabel, `${w}.yLabel`, { mode: 'label', required: false })
  } },
  xy: { keys: ['type', 'alt', 'xLabel', 'yLabel', 'x', 'y', 'series', 'marks', 'grid'], check(f, w) {
    text(f.xLabel, `${w}.xLabel`, { mode: 'label' }); text(f.yLabel, `${w}.yLabel`, { mode: 'label' })
    axis(f.x, `${w}.x`); axis(f.y, `${w}.y`); bool(f.grid, `${w}.grid`)
    if (arr(f.series, `${w}.series`, 1, 4)) f.series.forEach((s, i) => {
      const sw = `${w}.series[${i}]`
      if (!isObj(s)) return E(sw, 'must be an object')
      keys(s, ['name', 'pts', 'mode', 'dash'], sw)
      text(s.name, `${sw}.name`, { mode: 'label', required: false })
      if (!['line', 'curve', 'points', 'line+points', 'curve+points'].includes(s.mode)) E(`${sw}.mode`, 'must be line | curve | points | line+points | curve+points')
      if (!Array.isArray(s.pts) || s.pts.length < 2 || s.pts.length > 60 || !s.pts.every(p => Array.isArray(p) && p.length === 2 && p.every(isNum))) E(`${sw}.pts`, 'must be 2–60 [x, y] number pairs')
      bool(s.dash, `${sw}.dash`)
    })
    if (f.marks !== undefined && arr(f.marks, `${w}.marks`, 1, 8)) f.marks.forEach((m, i) => { if (!isObj(m) || !isNum(m.x) || !isNum(m.y)) E(`${w}.marks[${i}]`, 'needs {x, y, text}'); else { keys(m, ['x', 'y', 'text'], `${w}.marks[${i}]`); text(m.text, `${w}.marks[${i}].text`, { mode: 'label' }) } })
  } },
  profile: { keys: ['type', 'alt', 'path', 'path2', 'pathLabel', 'path2Label', 'showValues', 'yLabel', 'arrows'], check(f, w) {
    profilePath(f.path, `${w}.path`); if (f.path2 !== undefined) profilePath(f.path2, `${w}.path2`)
    text(f.pathLabel, `${w}.pathLabel`, { mode: 'label', required: false }); text(f.path2Label, `${w}.path2Label`, { mode: 'label', required: false })
    text(f.yLabel, `${w}.yLabel`, { mode: 'label', required: false }); bool(f.showValues, `${w}.showValues`)
    if (f.arrows !== undefined && arr(f.arrows, `${w}.arrows`, 1, 5)) f.arrows.forEach((a, i) => { const aw = `${w}.arrows[${i}]`; if (!isObj(a) || typeof a.label !== 'string' || a.label.length > 3 || !isNum(a.from) || !isNum(a.to) || !(isNum(a.at) && a.at >= 0 && a.at <= 1)) E(aw, 'needs {label (≤ 3 chars), from: energy, to: energy, at: horizontal position 0–1}'); else { keys(a, ['label', 'from', 'to', 'at'], aw); if (a.from === a.to) E(aw, 'from and to must differ') } })
  } },
  mb: { keys: ['type', 'alt', 'curves', 'xLabel', 'yLabel', 'ea'], check(f, w) {
    if (arr(f.curves, `${w}.curves`, 1, 3)) f.curves.forEach((c, i) => { const cw = `${w}.curves[${i}]`; if (!isObj(c) || !(isNum(c.peak) && c.peak > 0)) E(cw, 'needs {label, peak: relative position of the most probable speed (> 0)}'); else { keys(c, ['label', 'peak'], cw); text(c.label, `${cw}.label`, { mode: 'label' }) } })
    text(f.xLabel, `${w}.xLabel`, { mode: 'label', required: false }); text(f.yLabel, `${w}.yLabel`, { mode: 'label', required: false })
    if (f.ea !== undefined) { if (!isObj(f.ea) || !(isNum(f.ea.at) && f.ea.at > 0)) E(`${w}.ea`, 'needs {at: x position (same relative units as peak), label?, shade?}'); else { keys(f.ea, ['at', 'label', 'shade'], `${w}.ea`); text(f.ea.label, `${w}.ea.label`, { mode: 'label', required: false }); bool(f.ea.shade, `${w}.ea.shade`) } }
  } },
  pewell: { keys: ['type', 'alt', 'curves', 'showValues', 'xLabel', 'yLabel'], check(f, w) {
    if (arr(f.curves, `${w}.curves`, 1, 3)) f.curves.forEach((c, i) => { const cw = `${w}.curves[${i}]`; if (!isObj(c) || !(isNum(c.r0) && c.r0 > 0) || !(isNum(c.depth) && c.depth > 0)) E(cw, 'needs {label, r0: bond length (pm), depth: bond energy (kJ/mol)}'); else { keys(c, ['label', 'r0', 'depth'], cw); text(c.label, `${cw}.label`, { mode: 'label' }) } })
    bool(f.showValues, `${w}.showValues`); text(f.xLabel, `${w}.xLabel`, { mode: 'label', required: false }); text(f.yLabel, `${w}.yLabel`, { mode: 'label', required: false })
  } },
  particles: { keys: ['type', 'alt', 'atoms', 'boxes'], check(f, w) {
    const ks = atomDefs(f.atoms, w)
    if (arr(f.boxes, `${w}.boxes`, 1, 4)) f.boxes.forEach((b, i) => {
      const bw = `${w}.boxes[${i}]`
      if (!isObj(b)) return E(bw, 'must be an object')
      keys(b, ['title', 'layout', 'items', 'size', 'speed'], bw)
      text(b.title, `${bw}.title`, { mode: 'label', required: false })
      if (b.size !== undefined && !(isNum(b.size) && b.size >= 0.35 && b.size <= 1)) E(`${bw}.size`, 'must be 0.35–1 (the box width as a fraction of a full box)')
      if (b.speed !== undefined && !([1, 2, 3].includes(b.speed) && ['gas', 'solution'].includes(b.layout))) E(`${bw}.speed`, 'must be 1, 2 or 3 (arrow length), for gas or solution boxes only')
      if (!['gas', 'liquid', 'solid', 'solution'].includes(b.layout)) E(`${bw}.layout`, 'must be gas | liquid | solid | solution')
      let total = 0
      if (arr(b.items, `${bw}.items`, 1, 6)) b.items.forEach((it, j) => {
        const iw = `${bw}.items[${j}]`
        if (!isObj(it)) return E(iw, 'must be an object')
        keys(it, ['mol', 'n', 'shape'], iw)
        if (!Array.isArray(it.mol) || it.mol.length < 1 || it.mol.length > 5 || !it.mol.every(k => ks.has(k))) E(`${iw}.mol`, 'must list 1–5 atom keys defined in atoms (first key is the central atom)')
        if (!(isInt(it.n) && it.n >= 1 && it.n <= 40)) E(`${iw}.n`, 'must be an integer 1–40'); else total += it.n * (it.mol?.length || 1)
        if (it.shape !== undefined && !['linear', 'bent', 'trigonal', 'tetra'].includes(it.shape)) E(`${iw}.shape`, 'must be linear | bent | trigonal | tetra')
      })
      if (total > 70) E(bw, `too crowded (${total} atoms): keep each box at 70 atoms or fewer`)
    })
  } },
  lattice: { keys: ['type', 'alt', 'atoms', 'rows', 'offset', 'interstitial'], check(f, w) {
    const ks = atomDefs(f.atoms, w)
    if (arr(f.rows, `${w}.rows`, 2, 8)) {
      const lens = new Set()
      f.rows.forEach((r, i) => { if (typeof r !== 'string') return E(`${w}.rows[${i}]`, 'must be a string of space-separated atom keys (or "." for a vacancy)'); const t = r.trim().split(/\s+/); lens.add(t.length); for (const k of t) if (k !== '.' && !ks.has(k)) E(`${w}.rows[${i}]`, `unknown atom key "${k}"`) })
      if (lens.size > 1) E(`${w}.rows`, 'all rows must have the same number of positions')
      if ([...lens][0] < 2 || [...lens][0] > 10) E(`${w}.rows`, 'rows must have 2–10 positions')
    }
    bool(f.offset, `${w}.offset`)
    if (f.interstitial !== undefined && arr(f.interstitial, `${w}.interstitial`, 1, 24)) f.interstitial.forEach((s, i) => { if (!isObj(s) || !isNum(s.r) || !isNum(s.c) || !ks.has(s.a)) E(`${w}.interstitial[${i}]`, 'needs {r: row position, c: column position (fractions allowed, e.g. 0.5), a: atom key}') })
  } },
  lewis: { keys: ['type', 'alt', 'structures', 'resonance'], check(f, w) {
    bool(f.resonance, `${w}.resonance`)
    if (arr(f.structures, `${w}.structures`, 1, 4)) f.structures.forEach((s, si) => {
      const sw = `${w}.structures[${si}]`
      if (!isObj(s)) return E(sw, 'must be an object')
      keys(s, ['label', 'atoms', 'bonds', 'bracket'], sw)
      text(s.label, `${sw}.label`, { mode: 'label', required: false })
      if (s.bracket !== undefined && !/^[1-9]?[+−]$/.test(s.bracket)) E(`${sw}.bracket`, 'must be an overall charge such as "−", "2−" or "+" (use the minus sign −)')
      const okAtoms = arr(s.atoms, `${sw}.atoms`, 1, 14)
      if (okAtoms) s.atoms.forEach((a, i) => {
        const aw = `${sw}.atoms[${i}]`
        if (!isObj(a)) return E(aw, 'must be an object')
        keys(a, ['el', 'x', 'y', 'lp', 'charge', 'dots'], aw)
        if (typeof a.el !== 'string' || !/^[A-Z][a-z]?$/.test(a.el)) E(`${aw}.el`, 'must be an element symbol')
        if (!isNum(a.x) || !isNum(a.y)) E(aw, 'needs numeric x and y (bond-length units; y increases upward)')
        if (a.lp !== undefined && !(isInt(a.lp) && a.lp >= 0 && a.lp <= 4)) E(`${aw}.lp`, 'lone pairs must be an integer 0–4')
        if (a.dots !== undefined && !(isInt(a.dots) && a.dots >= 0 && a.dots <= 1)) E(`${aw}.dots`, 'unpaired electrons must be 0 or 1')
        if (a.charge !== undefined && !/^[1-9]?[+−]$/.test(a.charge)) E(`${aw}.charge`, 'formal charge must look like "+", "−" or "2−" (use the minus sign −)')
      })
      if (!Array.isArray(s.bonds)) return E(`${sw}.bonds`, 'must be an array of [atomIndex, atomIndex, order]')
      const order = new Array(s.atoms?.length || 0).fill(0)
      s.bonds.forEach((b, i) => {
        if (!Array.isArray(b) || b.length !== 3 || !b.every(isInt) || b[0] === b[1] || b[0] < 0 || b[1] < 0 || b[0] >= order.length || b[1] >= order.length || b[2] < 1 || b[2] > 3) return E(`${sw}.bonds[${i}]`, 'must be [atomIndex, atomIndex, order 1–3] with valid, different indices')
        order[b[0]] += b[2]; order[b[1]] += b[2]
        if (okAtoms) { const A = s.atoms[b[0]], B = s.atoms[b[1]]; const d = Math.hypot(A.x - B.x, A.y - B.y); if (d < 0.6 || d > 1.8) W(`${sw}.bonds[${i}]`, `bonded atoms are ${d.toFixed(2)} units apart; place bonded atoms about 1 unit apart`) }
      })
      if (okAtoms) {
        let ve = 0
        s.atoms.forEach((a, i) => {
          const around = 2 * (a.lp || 0) + (a.dots || 0) + 2 * order[i]
          if (a.el === 'H' && around !== 2) W(`${sw}.atoms[${i}]`, `H has ${around} electrons around it (expected 2) — intended?`)
          if (['C', 'N', 'O', 'F'].includes(a.el) && around !== 8) W(`${sw}.atoms[${i}]`, `${a.el} has ${around} electrons around it (expected 8) — intended?`)
          if (VALENCE[a.el] !== undefined) {
            ve += VALENCE[a.el]
            const fc = VALENCE[a.el] - 2 * (a.lp || 0) - (a.dots || 0) - order[i]
            const shown = a.charge ? (a.charge.endsWith('+') ? 1 : -1) * (parseInt(a.charge) || 1) : 0
            if (fc !== shown) W(`${sw}.atoms[${i}]`, `${a.el} has formal charge ${fc > 0 ? '+' : ''}${fc} as drawn but the "charge" shown is ${a.charge ?? 'none'} — intended?`)
          } else ve = NaN
        })
        if (!Number.isNaN(ve)) {
          const drawn = s.atoms.reduce((t, a) => t + 2 * (a.lp || 0) + (a.dots || 0), 0) + 2 * s.bonds.reduce((t, b) => t + (isInt(b?.[2]) ? b[2] : 0), 0)
          const q = s.bracket ? (s.bracket.endsWith('+') ? 1 : -1) * (parseInt(s.bracket) || 1) : 0
          if (drawn !== ve - q) W(sw, `structure shows ${drawn} valence electrons but the atoms${q ? ' and overall charge' : ''} supply ${ve - q} — intended?`)
        }
      }
    })
  } },
  chromatogram: { keys: ['type', 'alt', 'frontCm', 'lanes', 'ruler'], check(f, w) {
    if (!(isNum(f.frontCm) && f.frontCm > 0 && f.frontCm <= 20)) E(`${w}.frontCm`, 'must be the solvent-front distance in cm (0–20)')
    if (arr(f.lanes, `${w}.lanes`, 1, 6)) f.lanes.forEach((l, i) => { const lw = `${w}.lanes[${i}]`; if (!isObj(l) || typeof l.label !== 'string' || !Array.isArray(l.spotsCm) || l.spotsCm.length > 5 || !l.spotsCm.every(v => isNum(v) && v > 0 && v <= f.frontCm)) E(lw, 'needs {label, spotsCm: up to 5 distances in cm, each between 0 and frontCm}'); else keys(l, ['label', 'spotsCm'], lw) })
    bool(f.ruler, `${w}.ruler`)
  } },
  orbitals: { keys: ['type', 'alt', 'rows'], check(f, w) {
    const count = { s: 1, p: 3, d: 5, f: 7 }
    if (arr(f.rows, `${w}.rows`, 1, 4)) f.rows.forEach((r, i) => {
      const rw = `${w}.rows[${i}]`
      if (!isObj(r)) return E(rw, 'must be an object')
      keys(r, ['label', 'subshells'], rw); text(r.label, `${rw}.label`, { mode: 'label', required: false })
      if (arr(r.subshells, `${rw}.subshells`, 1, 8)) r.subshells.forEach((s, j) => {
        const sw = `${rw}.subshells[${j}]`
        if (!isObj(s) || typeof s.name !== 'string' || !/^[1-7][spdf]$/.test(s.name)) return E(sw, 'needs {name such as "2p", boxes}')
        keys(s, ['name', 'boxes'], sw)
        if (!Array.isArray(s.boxes) || s.boxes.length !== count[s.name[1]] || !s.boxes.every(b => ['', 'u', 'd', 'ud', 'du', 'uu', 'dd'].includes(b))) E(`${sw}.boxes`, `a ${s.name[1]} subshell needs ${count[s.name[1]]} boxes, each "" | "u" | "d" | "ud" | "du" | "uu" | "dd"`)
      })
    })
  } },
  cell: { keys: ['type', 'alt', 'mode', 'left', 'right', 'bridge', 'single', 'device', 'reading', 'electrons', 'ions'], check(f, w) {
    const short = (v, where, max) => { if (typeof v === 'string' && strip(v).length > max) E(where, `must be at most ${max} visible characters`) }
    if (!['galvanic', 'electrolytic'].includes(f.mode)) E(`${w}.mode`, 'must be galvanic | electrolytic')
    bool(f.single, `${w}.single`)
    for (const k of ['left', 'right']) {
      const s = f[k], sw = `${w}.${k}`
      if (!isObj(s)) { E(sw, 'needs {electrode?, solution, label?}'); continue }
      keys(s, ['electrode', 'solution', 'label'], sw)
      text(s.electrode, `${sw}.electrode`, { mode: 'label', required: false }); short(s.electrode, `${sw}.electrode`, 14)
      text(s.label, `${sw}.label`, { mode: 'label', required: false }); short(s.label, `${sw}.label`, 18)
      if (!s.electrode && !s.label) E(sw, 'give the electrode (e.g. "Zn") or a label under it (e.g. "Electrode X")')
      if (f.single === true && k === 'right') { if (s.solution !== undefined) E(`${sw}.solution`, 'a single container holds one liquid: give it as left.solution only') }
      else { text(s.solution, `${sw}.solution`, { mode: 'label' }); short(s.solution, `${sw}.solution`, 60) }
    }
    const hasBridge = f.bridge !== undefined && f.bridge !== null
    if (hasBridge) {
      if (f.single === true) E(`${w}.bridge`, 'a single container has no salt bridge: omit "bridge"')
      else if (f.bridge !== true) { text(f.bridge, `${w}.bridge`, { mode: 'label' }); short(f.bridge, `${w}.bridge`, 40) }
    }
    if (f.device !== undefined && !['voltmeter', 'power', 'bulb', 'none'].includes(f.device)) E(`${w}.device`, 'must be voltmeter | power | bulb | none')
    const dev = f.device ?? (f.mode === 'electrolytic' ? 'power' : 'voltmeter')
    if (f.mode === 'electrolytic' && dev !== 'power') E(`${w}.device`, 'an electrolytic cell is driven by an external source: use "power"')
    if (f.mode === 'galvanic' && dev === 'power') E(`${w}.device`, 'a galvanic cell produces its own current: use voltmeter | bulb | none')
    if (f.reading !== undefined) { text(f.reading, `${w}.reading`, { mode: 'label' }); short(f.reading, `${w}.reading`, 16); if (dev === 'none') E(`${w}.reading`, 'a reading needs a device (voltmeter, power or bulb)') }
    if (f.electrons !== undefined && !['left-to-right', 'right-to-left', 'none'].includes(f.electrons)) E(`${w}.electrons`, 'must be left-to-right | right-to-left | none')
    if (f.ions !== undefined) {
      const io = f.ions, iw = `${w}.ions`
      if (!isObj(io)) E(iw, 'must be {anions?: "left" | "right", cations?: "left" | "right", anionLabel?, cationLabel?}')
      else {
        keys(io, ['anions', 'cations', 'anionLabel', 'cationLabel'], iw)
        if (!hasBridge || f.single === true) E(iw, 'ion arrows are drawn in a salt bridge between two containers: add "bridge" (and do not use "single")')
        if (io.anions === undefined && io.cations === undefined) E(iw, 'give "anions" and/or "cations"')
        for (const k of ['anions', 'cations']) if (io[k] !== undefined && !['left', 'right'].includes(io[k])) E(`${iw}.${k}`, 'must be left | right (the beaker the ions move toward)')
        for (const k of ['anionLabel', 'cationLabel']) { text(io[k], `${iw}.${k}`, { mode: 'label', required: false }); short(io[k], `${iw}.${k}`, 12) }
        if (io.anions && io.anions === io.cations) W(iw, 'anions and cations move in opposite directions through a salt bridge — intended?')
        const anode = f.electrons === 'left-to-right' ? 'left' : f.electrons === 'right-to-left' ? 'right' : null
        if (anode && ['left', 'right'].includes(io.anions) && io.anions !== anode) W(`${iw}.anions`, `electrons leave the ${anode} electrode (the anode), so anions should move ${anode} — intended?`)
        if (anode && ['left', 'right'].includes(io.cations) && io.cations === anode) W(`${iw}.cations`, `electrons leave the ${anode} electrode (the anode), so cations should move away from it — intended?`)
      }
    }
  } },
}
function figure(f, where) {
  if (!isObj(f)) return E(where, 'figure must be an object')
  if (!FIG[f.type]) return E(where, `unknown figure type "${f.type}" (allowed: ${Object.keys(FIG).join(', ')})`)
  if (typeof f.alt !== 'string' || wc(f.alt) < 5) E(`${where}.alt`, 'a plain-text description of at least 5 words is required')
  else if (/[<>]/.test(f.alt)) E(`${where}.alt`, 'must be plain text without tags')
  keys(f, FIG[f.type].keys, where)
  FIG[f.type].check(f, where)
}
function figures(list, where, max = 2) {
  if (list === undefined) return 0
  if (!arr(list, where, 1, max)) return 0
  list.forEach((f, i) => figure(f, `${where}[${i}]`))
  return list.length
}
const topicOk = (t, unit, where) => {
  if (!TOPICS.has(t)) { E(where, `unknown topic code "${t}"`); return false }
  if (unit && TOPICS.get(t).unit !== unit) { E(where, `topic ${t} is not in Unit ${unit}`); return false }
  return true
}
const SKILLS = ['calc', 'concept', 'data', 'model', 'lab', 'justify']
const FIG_NAMES = [...Object.keys(FIG), 'none']

// ---------- MCQ ----------
function checkMcq(d) {
  keys(d, ['kind', 'packet', 'unit', 'style', 'sets', 'questions'], 'file')
  if (!isInt(d.unit) || d.unit < 1 || d.unit > 9) E('file.unit', 'must be 1–9')
  if (d.style !== undefined && d.style !== 'class') E('file.style', 'must be "class" when present (class-test style packets, see docs/CLASS_STYLE.md)')
  if (typeof d.packet !== 'string' || !(GEN ? /^[\w.-]+$/ : /^u[1-9][a-z]$/).test(d.packet)) E('file.packet', 'must look like "u3b"')
  const sets = d.sets ?? {}
  if (!isObj(sets)) E('file.sets', 'must be an object')
  else for (const [k, s] of Object.entries(sets)) {
    const w = `sets.${k}`
    if (!/^s\d$/.test(k)) E(w, 'set keys must look like "s1"')
    if (!isObj(s)) { E(w, 'must be an object'); continue }
    keys(s, ['intro', 'figures'], w); text(s.intro, `${w}.intro`, { mode: 'block', min: 8 }); figures(s.figures, `${w}.figures`)
  }
  if (!arr(d.questions, 'file.questions', 1, GEN ? 400 : 20)) return
  const ids = new Set(), pos = [0, 0, 0, 0], setUse = {}
  let longest = 0
  d.questions.forEach((q, i) => {
    const w = q?.id || `questions[${i}]`
    if (!isObj(q)) return E(w, 'must be an object')
    keys(q, ['id', 'topic', 'also', 'skill', 'difficulty', 'set', 'stem', 'figures', 'ask', 'choices', 'choiceFigures', 'ordered', 'answer', 'solution', 'rationales', 'takeaway'], w)
    const want = `${d.packet}-${String(i + 1).padStart(2, '0')}`
    if (q.id !== want && !GEN) E(w, `id must be "${want}" (packet id + two-digit position)`)
    if (ids.has(q.id)) E(w, 'duplicate id'); ids.add(q.id)
    topicOk(q.topic, d.unit, `${w}.topic`)
    if (q.also !== undefined) { if (!Array.isArray(q.also) || q.also.length > 3) E(`${w}.also`, 'must be an array of up to 3 topic codes'); else q.also.forEach(t => topicOk(t, 0, `${w}.also`)) }
    if (!SKILLS.includes(q.skill)) E(`${w}.skill`, `must be one of ${SKILLS.join(' | ')}`)
    if (![1, 2, 3].includes(q.difficulty)) E(`${w}.difficulty`, 'must be 1, 2 or 3')
    if (q.set !== undefined) { if (!sets[q.set]) E(`${w}.set`, `set "${q.set}" is not defined in file.sets`); else setUse[q.set] = (setUse[q.set] || 0) + 1 }
    const stemWords = text(q.stem, `${w}.stem`, { mode: 'block', min: 6 })
    if (stemWords > 170) W(`${w}.stem`, `long stem (${stemWords} words); AP stems are concise`)
    const nf = figures(q.figures, `${w}.figures`)
    text(q.ask, `${w}.ask`, { mode: 'block', required: false, min: 4 })
    if (q.ask && !nf) E(`${w}.ask`, '"ask" is only for text that follows a figure; with no figure put everything in "stem"')
    if (/\babove\b/i.test(strip(q.stem || '') + ' ' + strip(q.ask || ''))) W(`${w}.stem`, 'says "above": figures are drawn below the stem, so say "shown below" or "in the table"')
    bool(q.ordered, `${w}.ordered`)
    const hasCF = q.choiceFigures !== undefined
    if (hasCF) { if (arr(q.choiceFigures, `${w}.choiceFigures`, 4, 4)) q.choiceFigures.forEach((f, j) => figure(f, `${w}.choiceFigures[${j}]`)) }
    if (arr(q.choices, `${w}.choices`, 4, 4)) {
      q.choices.forEach((c, j) => text(c, `${w}.choices[${j}]`, { mode: 'inline', required: !hasCF }))
      if (!hasCF) {
        const seen = new Set(q.choices.map(norm))
        if (seen.size < 4) E(`${w}.choices`, 'two choices are identical')
        const nums = q.choices.map(c => { const m = strip(c).replace(/−/g, '-').match(/^\s*(-?\d+(?:\.\d+)?)(?:\s*×\s*10(-?\d+))?/); return m ? parseFloat(m[1]) * (m[2] ? 10 ** parseInt(m[2]) : 1) : null })
        // (exponents lose their <sup> when stripped: "2.5 × 10−3" → handled by the pattern above)
        if (nums.every(n => n !== null)) {
          const asc = nums.every((n, k) => !k || n >= nums[k - 1]), desc = nums.every((n, k) => !k || n <= nums[k - 1])
          if (!asc && !desc) W(`${w}.choices`, 'numeric choices should be listed in ascending or descending order')
          else if (q.ordered !== true) W(`${w}.ordered`, 'numeric choices in order: set "ordered": true so the order is kept')
        }
        const lens = q.choices.map(c => strip(c).length)
        if (isInt(q.answer) && lens[q.answer] === Math.max(...lens) && lens[q.answer] > 1.3 * [...lens].sort((a, b) => b - a)[1]) longest++
      }
    }
    if (!(isInt(q.answer) && q.answer >= 0 && q.answer <= 3)) E(`${w}.answer`, 'must be the 0-based index (0–3) of the correct choice')
    else pos[q.answer]++
    text(q.solution, `${w}.solution`, { mode: 'block', min: 25, noLetters: true })
    if (arr(q.rationales, `${w}.rationales`, 4, 4)) q.rationales.forEach((r, j) => {
      const rw = `${w}.rationales[${j}]`
      const n = text(r, rw, { mode: 'inline', noLetters: true })
      const startsCorrect = /^\s*correct\b/i.test(strip(r || ''))
      if (j === q.answer) { if (!startsCorrect) E(rw, 'the rationale of the correct choice must begin with "Correct."') }
      else { if (startsCorrect) E(rw, 'begins with "Correct" but this is not the keyed answer — the key and the rationales disagree'); if (n < 9) E(rw, `too short (${n} words): name the specific error or misconception that leads to this choice and why it is wrong`) }
    })
    text(q.takeaway, `${w}.takeaway`, { mode: 'inline', min: 6 })
  })
  for (const k of Object.keys(sets)) if (!setUse[k]) E(`sets.${k}`, 'is never used by a question'); else if (setUse[k] < 2) W(`sets.${k}`, 'a set should be shared by 2–3 questions')
  const n = d.questions.length
  // Shared-answer-list sets (docs/CLASS_STYLE.md, "Semester MCQ final"): every question of the set offers the same choices, in the same order, unshuffled.
  const bySet = {}
  d.questions.forEach(q => { if (isObj(q) && q.set !== undefined && Array.isArray(q.choices)) (bySet[q.set] = bySet[q.set] || []).push(q) })
  let sharedSets = 0
  for (const [k, qs] of Object.entries(bySet)) {
    const bag = qs.map(q => q.choices.map(norm).sort().join('|'))
    if (qs.length < 2 || !bag.every(x => x === bag[0])) continue
    sharedSets++
    const order = qs.map(q => q.choices.map(norm).join('|'))
    if (!order.every(x => x === order[0]) || !qs.every(q => q.ordered === true)) E(`sets.${k}`, 'a shared-answer-list set must give the same choices in the same order in every question, each with "ordered": true')
    if (!GEN && /z$/.test(d.packet || '') && qs.length !== 3) E(`sets.${k}`, `the shared-answer-list set of a final-review packet has 3 questions, not ${qs.length}`)
  }
  if (!GEN && /^u[1-9]z$/.test(d.packet || '')) { // a final-review packet
    if (d.style !== 'class') E('file.style', 'a final-review packet (u<unit>z) must have "style": "class"')
    if (n !== 15) E('file.questions', `a final-review packet (u<unit>z) has 15 questions, not ${n}`)
    if (sharedSets !== 1) E('file.sets', `a final-review packet needs exactly 1 shared-answer-list set of 3 questions (found ${sharedSets})`)
    const stems = d.questions.map(q => String((isObj(q) && q.stem) || '') + String((isObj(q) && q.ask) || ''))
    if (!stems.some(x => /<b>EXCEPT<\/b>/.test(x))) E('file', 'a final-review packet needs one question whose stem has <b>EXCEPT</b>')
    if (!stems.some(x => /<b>NOT<\/b>/.test(x))) E('file', 'a final-review packet needs one question whose stem has <b>NOT</b>')
  }
  if (n >= 8 && !GEN) {
    const cap = Math.ceil(n * 0.4)
    pos.forEach((c, j) => { if (c > cap) E('file', `the correct answer is in position ${j + 1} for ${c} of ${n} questions: reorder choices so each position holds the answer roughly equally (${pos.join('/')})`); if (c === 0) E('file', `no question has its correct answer in position ${j + 1}: rebalance (${pos.join('/')})`) })
    if (longest > n * 0.5) W('file', `the correct choice is clearly the longest choice in ${longest} of ${n} questions: lengthen distractors or tighten the correct choices`)
  }
  return d.questions.length
}

// ---------- FRQ ----------
function checkFrq(d) {
  keys(d, ['kind', 'packet', 'unit', 'style', 'frqs'], 'file')
  if (d.style !== undefined && d.style !== 'class') E('file.style', 'must be "class" when present')
  if (!isInt(d.unit) || d.unit < 1 || d.unit > 9) E('file.unit', 'must be 1–9')
  if (!arr(d.frqs, 'file.frqs', 1, 4)) return
  const ids = new Set()
  d.frqs.forEach((f, i) => {
    const w = f?.id || `frqs[${i}]`
    if (!isObj(f)) return E(w, 'must be an object')
    keys(f, ['id', 'kind', 'points', 'title', 'topics', 'intro', 'figures', 'parts'], w)
    if (typeof f.id !== 'string' || !new RegExp(`^u${d.unit}-frq[1-9]$`).test(f.id)) E(w, `id must look like "u${d.unit}-frq1"`)
    if (ids.has(f.id)) E(w, 'duplicate id'); ids.add(f.id)
    if (!['long', 'short'].includes(f.kind)) E(`${w}.kind`, 'must be long | short')
    const total = f.kind === 'long' ? 10 : 4
    if (f.points !== total) E(`${w}.points`, `a ${f.kind} question is worth ${total} points`)
    text(f.title, `${w}.title`, { mode: 'label' })
    if (arr(f.topics, `${w}.topics`, 1, 8)) { f.topics.forEach(t => topicOk(t, 0, `${w}.topics`)); if (!f.topics.some(t => TOPICS.get(t)?.unit === d.unit)) E(`${w}.topics`, `must include at least one Unit ${d.unit} topic`) }
    text(f.intro, `${w}.intro`, { mode: 'block', min: 10 }); figures(f.figures, `${w}.figures`, 3)
    if (!arr(f.parts, `${w}.parts`, f.kind === 'long' ? 6 : 2, f.kind === 'long' ? 12 : 5)) return
    let sum = 0
    const labels = new Set()
    f.parts.forEach((p, j) => {
      const pw = `${w}.parts[${j}]`
      if (!isObj(p)) return E(pw, 'must be an object')
      keys(p, ['label', 'prompt', 'figures', 'points', 'topic', 'rubric', 'model', 'modelFigures', 'errors', 'numeric'], pw)
      if (typeof p.label !== 'string' || !/^\([a-l]\)(\((i|ii|iii|iv)\))?$/.test(p.label)) E(`${pw}.label`, 'must look like "(a)" or "(b)(ii)"')
      if (labels.has(p.label)) E(`${pw}.label`, 'duplicate label'); labels.add(p.label)
      text(p.prompt, `${pw}.prompt`, { mode: 'block', min: 5 }); figures(p.figures, `${pw}.figures`); figures(p.modelFigures, `${pw}.modelFigures`)
      if (!(isInt(p.points) && p.points >= 1 && p.points <= 3)) E(`${pw}.points`, 'must be 1–3'); else sum += p.points
      topicOk(p.topic, 0, `${pw}.topic`)
      if (arr(p.rubric, `${pw}.rubric`, 1, 3)) {
        let rs = 0
        p.rubric.forEach((r, k) => { const rw = `${pw}.rubric[${k}]`; if (!isObj(r) || !isInt(r.pts) || r.pts < 1) return E(rw, 'needs {pts: 1, criterion}'); keys(r, ['pts', 'criterion'], rw); rs += r.pts; text(r.criterion, `${rw}.criterion`, { mode: 'inline', min: 6 }) })
        if (rs !== p.points) E(`${pw}.rubric`, `rubric points (${rs}) must add up to the part's points (${p.points})`)
      }
      text(p.model, `${pw}.model`, { mode: 'block', min: 8 }); text(p.errors, `${pw}.errors`, { mode: 'block', min: 8 })
      if (p.numeric !== undefined) { if (!isObj(p.numeric) || !isNum(p.numeric.value) || !(isNum(p.numeric.tol) && p.numeric.tol > 0 && p.numeric.tol <= 0.2)) E(`${pw}.numeric`, 'needs {value: final numeric answer, tol: relative tolerance such as 0.02, unit?}'); else { keys(p.numeric, ['value', 'tol', 'unit'], `${pw}.numeric`); text(p.numeric.unit, `${pw}.numeric.unit`, { mode: 'label', required: false }) } }
    })
    if (sum !== total) E(`${w}.parts`, `part points add up to ${sum}; a ${f.kind} question needs exactly ${total}`)
  })
  return d.frqs.length
}

// ---------- notes ----------
function checkNotes(d) {
  keys(d, ['kind', 'unit', 'notes'], 'file')
  if (!isInt(d.unit) || d.unit < 1 || d.unit > 9) return E('file.unit', 'must be 1–9')
  const need = TOP.topics.filter(t => t.unit === d.unit).map(t => t.id)
  if (!Array.isArray(d.notes)) return E('file.notes', 'must be an array')
  const seen = new Set()
  d.notes.forEach((n, i) => {
    const w = n?.topic ? `notes ${n.topic}` : `notes[${i}]`
    if (!isObj(n)) return E(w, 'must be an object')
    keys(n, ['topic', 'summary', 'mustKnow', 'formulas', 'traps', 'tip'], w)
    if (topicOk(n.topic, d.unit, `${w}.topic`)) { if (seen.has(n.topic)) E(w, 'duplicate topic'); seen.add(n.topic) }
    text(n.summary, `${w}.summary`, { mode: 'inline', min: 20 })
    if (arr(n.mustKnow, `${w}.mustKnow`, 3, 7)) n.mustKnow.forEach((s, j) => text(s, `${w}.mustKnow[${j}]`, { mode: 'inline', min: 6 }))
    if (n.formulas !== undefined && arr(n.formulas, `${w}.formulas`, 0, 6)) n.formulas.forEach((s, j) => text(s, `${w}.formulas[${j}]`, { mode: 'inline' }))
    if (arr(n.traps, `${w}.traps`, 2, 5)) n.traps.forEach((s, j) => text(s, `${w}.traps[${j}]`, { mode: 'inline', min: 6 }))
    text(n.tip, `${w}.tip`, { mode: 'inline', min: 8 })
  })
  for (const t of need) if (!seen.has(t)) E('file.notes', `missing a note for topic ${t}`)
  return d.notes.length
}

// ---------- plan ----------
function checkPlan(d) {
  keys(d, ['kind', 'unit', 'packets', 'frqs'], 'file')
  if (!isInt(d.unit) || d.unit < 1 || d.unit > 9) return E('file.unit', 'must be 1–9')
  const perTopic = {}
  let total = 0
  if (arr(d.packets, 'file.packets', 1, 8)) d.packets.forEach((p, i) => {
    const w = p?.id || `packets[${i}]`
    if (!isObj(p)) return E(w, 'must be an object')
    keys(p, ['id', 'items'], w)
    if (typeof p.id !== 'string' || !new RegExp(`^u${d.unit}[a-z]$`).test(p.id)) E(w, `packet id must look like "u${d.unit}a"`)
    if (!arr(p.items, `${w}.items`, 6, 14)) return
    const setCount = {}
    p.items.forEach((it, j) => {
      const iw = `${w}.items[${j}]`
      if (!isObj(it)) return E(iw, 'must be an object')
      keys(it, ['n', 'topic', 'angle', 'skill', 'difficulty', 'figure', 'set'], iw)
      if (it.n !== j + 1) E(`${iw}.n`, `must be ${j + 1}`)
      if (topicOk(it.topic, d.unit, `${iw}.topic`)) perTopic[it.topic] = (perTopic[it.topic] || 0) + 1
      if (typeof it.angle !== 'string' || wc(it.angle) < 14) E(`${iw}.angle`, 'describe the specific concept, scenario and task in at least 14 words')
      if (!SKILLS.includes(it.skill)) E(`${iw}.skill`, `must be one of ${SKILLS.join(' | ')}`)
      if (![1, 2, 3].includes(it.difficulty)) E(`${iw}.difficulty`, 'must be 1, 2 or 3')
      if (!FIG_NAMES.includes(it.figure)) E(`${iw}.figure`, `must be one of ${FIG_NAMES.join(' | ')}`)
      if (it.set !== undefined && it.set !== null) { if (!/^s\d$/.test(it.set)) E(`${iw}.set`, 'must be null or a key like "s1"'); else setCount[it.set] = (setCount[it.set] || 0) + 1 }
      total++
    })
    for (const [k, c] of Object.entries(setCount)) if (c < 2 || c > 3) E(`${w}`, `set ${k} has ${c} item(s); a set needs 2–3 consecutive items`)
  })
  for (const t of TOP.topics.filter(t => t.unit === d.unit)) if ((perTopic[t.id] || 0) < 3) E('file.packets', `topic ${t.id} ${t.name} has only ${perTopic[t.id] || 0} planned question(s); every topic needs at least 3`)
  if (arr(d.frqs, 'file.frqs', 3, 5)) {
    const kinds = d.frqs.map(f => f?.kind).sort().join(',')
    if (!['long,short,short', 'long,long,short,short'].includes(kinds)) E('file.frqs', 'plan one long and two short free-response questions (Units 7–9: two long and two short)')
    d.frqs.forEach((f, i) => {
      const w = f?.id || `frqs[${i}]`
      if (!isObj(f)) return E(w, 'must be an object')
      keys(f, ['id', 'kind', 'title', 'scenario', 'topics', 'parts'], w)
      if (typeof f.id !== 'string' || !new RegExp(`^u${d.unit}-frq[1-5]$`).test(f.id)) E(w, `id must look like "u${d.unit}-frq1"`)
      if (typeof f.title !== 'string' || !f.title.trim()) E(`${w}.title`, 'is missing')
      if (typeof f.scenario !== 'string' || wc(f.scenario) < 20) E(`${w}.scenario`, 'describe the scenario and data in at least 20 words')
      if (arr(f.topics, `${w}.topics`, 1, 8)) f.topics.forEach(t => topicOk(t, 0, `${w}.topics`))
      if (arr(f.parts, `${w}.parts`, f.kind === 'long' ? 6 : 2, 12)) f.parts.forEach((p, j) => { if (typeof p !== 'string' || wc(p) < 5) E(`${w}.parts[${j}]`, 'describe each part in a short sentence') })
    })
  }
  return total
}

// ---------- lessons (docs/LESSON_GUIDE.md) ----------
const CED = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/ced-codes.json'), 'utf8'))
// Topics built on equations or quantitative relationships: their lessons must explain each one in "equations" (LESSON_GUIDE section 2)
const QUANT = new Set(['1.1', '1.2', '1.3', '1.4', '1.5', '2.3', '2.6', '3.4', '3.5', '3.7', '3.12', '3.13', '4.5', '4.6', '5.1', '5.2', '5.3', '6.4', '6.5', '6.6', '6.7', '6.8', '6.9', '7.3', '7.4', '7.6', '7.7', '7.11', '7.12', '8.1', '8.2', '8.3', '8.4', '8.5', '8.9', '9.2', '9.3', '9.5', '9.7', '9.9', '9.10', '9.11'])
const LETTER_REF = /\b(choice|option|answer)\s+\(?[A-D]\)?(?![a-z])|\b(first|second|third|fourth|last) (choice|option)\b/i
function checkLesson(d, file) {
  keys(d, ['kind', 'topic', 'minutes', 'hook', 'goals', 'builds', 'sections', 'equations', 'terms', 'examples', 'mistakes', 'details', 'exam', 'checks', 'summary'], 'file')
  if (!TOPICS.has(d.topic)) return E('file.topic', `unknown topic code "${d.topic}"`)
  if (path.basename(file) !== `${d.topic}.json`) E('file', `a lesson file must be named bank/lessons/${d.topic}.json`)
  if (!(isInt(d.minutes) && d.minutes >= 5 && d.minutes <= 60)) E('file.minutes', 'estimated reading time in minutes, 5–60')
  text(d.hook, 'hook', { mode: 'inline', min: 12 })
  if (arr(d.goals, 'goals', 3, 7)) d.goals.forEach((g, i) => text(g, `goals[${i}]`, { mode: 'inline', min: 5 }))
  if (d.builds !== undefined && arr(d.builds, 'builds', 0, 5)) d.builds.forEach((t, i) => { if (topicOk(t, 0, `builds[${i}]`) && t === d.topic) E(`builds[${i}]`, 'a lesson cannot build on itself') })
  let words = 0
  const covered = new Set(), need = CED[d.topic] || []
  if (arr(d.sections, 'sections', 3, 12)) d.sections.forEach((sec, i) => {
    const w = `sections[${i}]`
    if (!isObj(sec)) return E(w, 'must be an object')
    keys(sec, ['heading', 'body', 'figures', 'callout', 'covers'], w)
    text(sec.heading, `${w}.heading`, { mode: 'label' })
    const n = text(sec.body, `${w}.body`, { mode: 'block', min: 40 })
    if (n > 520) W(`${w}.body`, `${n} words: split a section this long in two`)
    words += n
    figures(sec.figures, `${w}.figures`, 3)
    if (sec.callout !== undefined) {
      if (!isObj(sec.callout)) E(`${w}.callout`, 'must be {kind, text}')
      else { keys(sec.callout, ['kind', 'text'], `${w}.callout`); if (!['key', 'tip', 'warning', 'exam'].includes(sec.callout.kind)) E(`${w}.callout.kind`, 'must be key | tip | warning | exam'); text(sec.callout.text, `${w}.callout.text`, { mode: 'inline', min: 6 }) }
    }
    if (arr(sec.covers, `${w}.covers`, 0, 12)) sec.covers.forEach((c, j) => { if (!need.includes(c)) E(`${w}.covers[${j}]`, `"${c}" is not a code of topic ${d.topic} (codes: ${need.join(', ')})`); else covered.add(c) })
  })
  for (const c of need) if (!covered.has(c)) E('sections', `no section lists ${c} in "covers": every CED Essential Knowledge code of topic ${d.topic} must be taught in some section`)
  if (d.equations !== undefined && arr(d.equations, 'equations', 0, 10)) d.equations.forEach((q, i) => {
    const w = `equations[${i}]`
    if (!isObj(q)) return E(w, 'must be an object')
    keys(q, ['name', 'eq', 'meaning', 'why', 'figures', 'when', 'forms', 'setups'], w)
    text(q.name, `${w}.name`, { mode: 'label' })
    text(q.eq, `${w}.eq`, { mode: 'inline' })
    text(q.meaning, `${w}.meaning`, { mode: 'inline', min: 8 })
    words += text(q.why, `${w}.why`, { mode: 'block', min: 50 })
    figures(q.figures, `${w}.figures`, 3)
    text(q.when, `${w}.when`, { mode: 'inline', min: 8 })
    if (q.forms !== undefined && arr(q.forms, `${w}.forms`, 1, 6)) q.forms.forEach((f, j) => text(f, `${w}.forms[${j}]`, { mode: 'inline' }))
    if (arr(q.setups, `${w}.setups`, 2, 8)) q.setups.forEach((x, j) => {
      const xw = `${w}.setups[${j}]`
      if (!isObj(x)) return E(xw, 'must be {situation, setup, result}')
      keys(x, ['situation', 'setup', 'result'], xw)
      words += text(x.situation, `${xw}.situation`, { mode: 'block', min: 6 })
      text(x.setup, `${xw}.setup`, { mode: 'block', min: 3 })
      text(x.result, `${xw}.result`, { mode: 'inline', min: 1 })
    })
  })
  if (QUANT.has(d.topic) && !(Array.isArray(d.equations) && d.equations.length)) E('equations', `topic ${d.topic} uses equations or quantitative relationships: explain each one in "equations" (why it works, when to use it, forms, setups; LESSON_GUIDE sections 2 and 4)`)
  if (arr(d.terms, 'terms', 3, 20)) {
    const seen = new Set()
    d.terms.forEach((t, i) => { const w = `terms[${i}]`; if (!isObj(t)) return E(w, 'must be {term, def}'); keys(t, ['term', 'def'], w); text(t.term, `${w}.term`, { mode: 'label' }); text(t.def, `${w}.def`, { mode: 'inline', min: 5 }); const k = norm(t.term || ''); if (seen.has(k)) E(w, 'duplicate term'); seen.add(k) })
  }
  if (arr(d.examples, 'examples', 1, 6)) d.examples.forEach((x, i) => {
    const w = `examples[${i}]`
    if (!isObj(x)) return E(w, 'must be an object')
    keys(x, ['title', 'problem', 'figures', 'steps', 'answer'], w)
    text(x.title, `${w}.title`, { mode: 'label' })
    words += text(x.problem, `${w}.problem`, { mode: 'block', min: 8 })
    figures(x.figures, `${w}.figures`, 2)
    if (arr(x.steps, `${w}.steps`, 2, 10)) x.steps.forEach((st, j) => { words += text(st, `${w}.steps[${j}]`, { mode: 'block', min: 4 }) })
    text(x.answer, `${w}.answer`, { mode: 'inline', min: 2 })
  })
  if (arr(d.mistakes, 'mistakes', 3, 10)) d.mistakes.forEach((m, i) => { const w = `mistakes[${i}]`; if (!isObj(m)) return E(w, 'must be {wrong, right}'); keys(m, ['wrong', 'right'], w); text(m.wrong, `${w}.wrong`, { mode: 'inline', min: 4 }); text(m.right, `${w}.right`, { mode: 'inline', min: 4 }) })
  if (arr(d.details, 'details', 4, 20)) d.details.forEach((t, i) => text(t, `details[${i}]`, { mode: 'inline', min: 5 }))
  text(d.exam, 'exam', { mode: 'block', min: 30 })
  if (arr(d.checks, 'checks', 3, 8)) {
    const pos = {}
    d.checks.forEach((c, i) => {
      const w = `checks[${i}]`
      if (!isObj(c)) return E(w, 'must be an object')
      keys(c, ['q', 'figures', 'choices', 'answer', 'rationales'], w)
      text(c.q, `${w}.q`, { mode: 'block', min: 5 })
      figures(c.figures, `${w}.figures`, 2)
      if (!arr(c.choices, `${w}.choices`, 2, 4)) return
      c.choices.forEach((ch, j) => text(ch, `${w}.choices[${j}]`, { mode: 'inline' }))
      if (new Set(c.choices.map(norm)).size < c.choices.length) E(`${w}.choices`, 'two choices are identical')
      if (!(isInt(c.answer) && c.answer >= 0 && c.answer < c.choices.length)) E(`${w}.answer`, `must be the 0-based index of the correct choice (0–${c.choices.length - 1})`)
      else pos[c.answer] = (pos[c.answer] || 0) + 1
      if (arr(c.rationales, `${w}.rationales`, c.choices.length, c.choices.length)) c.rationales.forEach((r, j) => {
        text(r, `${w}.rationales[${j}]`, { mode: 'inline', min: j === c.answer ? 4 : 8 })
        const correct = typeof r === 'string' && strip(r).trim().startsWith('Correct.')
        if (j === c.answer && !correct) E(`${w}.rationales[${j}]`, 'the rationale of the correct choice must start with "Correct."')
        if (j !== c.answer && correct) E(`${w}.rationales[${j}]`, 'only the correct choice\'s rationale starts with "Correct."')
      })
      if (LETTER_REF.test(strip((c.q || '') + ' ' + (c.rationales || []).join(' ')))) E(w, 'refers to a choice by letter or position; choices are shown in a fixed order but describe them by content')
    })
    const top = Math.max(0, ...Object.values(pos))
    if (d.checks.length >= 4 && top > Math.ceil(d.checks.length * 0.6)) W('checks', 'most quick checks have the correct answer in the same position: vary it')
  }
  if (arr(d.summary, 'summary', 3, 10)) d.summary.forEach((t, i) => text(t, `summary[${i}]`, { mode: 'inline', min: 5 }))
  if (words < 700) E('file', `the lesson teaches with only ${words} words in its sections and examples; a full lesson needs at least 700 (aim for 1,000–2,500)`)
  if (words > 4500) W('file', `${words} words in sections and examples: consider tightening`)
  return words
}

function checkLessonUnit(d, file) {
  keys(d, ['kind', 'unit', 'overview', 'bigIdeas', 'path'], 'file')
  if (!TOP.units.some(u => u.unit === d.unit)) return E('file.unit', 'unknown unit')
  if (path.basename(file) !== `u${d.unit}.json`) E('file', `a unit overview must be named bank/lessons/u${d.unit}.json`)
  const n = text(d.overview, 'overview', { mode: 'block', min: 60 })
  if (arr(d.bigIdeas, 'bigIdeas', 3, 7)) d.bigIdeas.forEach((t, i) => text(t, `bigIdeas[${i}]`, { mode: 'inline', min: 6 }))
  text(d.path, 'path', { mode: 'block', min: 20 })
  return n
}

// ---------- quick lessons (docs/QUICK_GUIDE.md) ----------
const QUICK = { one: [750, 850], many: [560, 650], partMin: 250, sentence: 26, sentenceWarn: 20, average: 13, grade: 8, gradeWarn: 6.5 } // one/many: [aim, most] words in a part of a one-part / several-part topic
/** The words a student reads in a sentence: numbers, symbols, formulas and units are left out of sentence length and reading level. */
const readWords = s => (strip(s).match(/[A-Za-z][A-Za-z’'-]*/g) || []).filter(w => /^(a|i)$/i.test(w) || (w.length > 1 && /[aeiouy]/i.test(w) && !/[A-Z].*[A-Z]/.test(w)))
const syllables = w => { w = w.toLowerCase().replace(/[^a-z]/g, ''); if (w.length <= 3) return 1; return Math.max(1, (w.replace(/(?:[^laeiouy]es|[^td]ed|[^l]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g) || []).length) }
/** Prose strings → sentences (block tags and line breaks end a sentence). */
const sentences = list => list.flatMap(s => strip(String(s).replace(/<\/?(?:p|li|ul|ol|br)\s*\/?>/g, ' ¶ ')).split(/¶|(?<=[.!?])\s+(?=[A-Z0-9“"(])/)).map(s => s.trim()).filter(s => readWords(s).length)
function checkQuick(d, file) {
  keys(d, ['kind', 'topic', 'big', 'parts', 'covers'], 'file')
  if (!TOPICS.has(d.topic)) return E('file.topic', `unknown topic code "${d.topic}"`)
  if (path.basename(file) !== `${d.topic}.json`) E('file', `a quick lesson must be named bank/quick/${d.topic}.json`)
  const fullFile = path.join(ROOT, 'bank/lessons', `${d.topic}.json`)
  if (!fs.existsSync(fullFile)) return E('file', `topic ${d.topic} has no full lesson`)
  const full = JSON.parse(fs.readFileSync(fullFile, 'utf8'))
  const prose = [], all = []
  const T = (s, w, o = {}) => { if (typeof s === 'string') { all.push(s); if (!o.math) prose.push(s) } const { math, ...rest } = o; return text(s, w, rest) }
  if (T(d.big, 'big', { mode: 'inline', min: 5 }) > 30) E('big', 'the big idea is one sentence of at most 30 words')
  const used = new Set(); let total = 0, figCount = 0, eqCount = 0, setupCount = 0
  if (arr(d.parts, 'parts', 1, 3)) d.parts.forEach((p, i) => {
    const w = `parts[${i}]`, [aim, most] = d.parts.length > 1 ? QUICK.many : QUICK.one
    if (!isObj(p)) return E(w, 'must be an object')
    keys(p, ['title', 'look', 'steps', 'together', 'setups', 'watch', 'little', 'checks'], w)
    let n = 0
    if (d.parts.length > 1 || p.title !== undefined) n += T(p.title, `${w}.title`, { mode: 'label', math: true })
    if (isObj(p.look)) {
      keys(p.look, ['figures', 'say'], `${w}.look`)
      if (arr(p.look.figures, `${w}.look.figures`, 1, 2)) figCount += figures(p.look.figures, `${w}.look.figures`, 2)
      n += T(p.look.say, `${w}.look.say`, { mode: 'inline', min: 6 })
    } else E(`${w}.look`, 'must be {figures, say}: every part starts from a picture')
    if (arr(p.steps, `${w}.steps`, 3, 8)) p.steps.forEach((s, j) => {
      const sw = `${w}.steps[${j}]`
      if (typeof s === 'string') { n += T(s, sw, { mode: 'inline', min: 4 }); return }
      if (!isObj(s)) return E(sw, 'must be a string or {say, figures}')
      keys(s, ['say', 'figures'], sw)
      n += T(s.say, `${sw}.say`, { mode: 'inline', min: 4 })
      if (arr(s.figures, `${sw}.figures`, 1, 2)) figCount += figures(s.figures, `${sw}.figures`, 2)
    })
    if (isObj(p.together)) {
      const t = p.together, tw = `${w}.together`
      keys(t, ['say', 'eqs', 'forms'], tw)
      n += T(t.say, `${tw}.say`, { mode: 'inline', min: 8 })
      if (t.eqs !== undefined && arr(t.eqs, `${tw}.eqs`, 1, 4)) t.eqs.forEach((q, j) => {
        const qw = `${tw}.eqs[${j}]`
        if (!isObj(q)) return E(qw, 'must be {eq, means}')
        keys(q, ['eq', 'means'], qw); eqCount++
        n += T(q.eq, `${qw}.eq`, { mode: 'inline', math: true }) + T(q.means, `${qw}.means`, { mode: 'inline', min: 4, math: true })
      })
      if (t.forms !== undefined && arr(t.forms, `${tw}.forms`, 1, 6)) t.forms.forEach((q, j) => { n += T(q, `${tw}.forms[${j}]`, { mode: 'inline', math: true }) })
    } else E(`${w}.together`, 'must be {say, eqs?, forms?}')
    if (arr(p.setups, `${w}.setups`, 1, 3)) p.setups.forEach((x, j) => {
      const xw = `${w}.setups[${j}]`; setupCount++
      if (!isObj(x)) return E(xw, 'must be {q, figures?, steps, answer}')
      keys(x, ['q', 'figures', 'steps', 'answer'], xw)
      n += T(x.q, `${xw}.q`, { mode: 'inline', min: 5 })
      if (x.figures !== undefined) figCount += figures(x.figures, `${xw}.figures`, 1)
      if (arr(x.steps, `${xw}.steps`, 1, 6)) x.steps.forEach((s, k) => { n += T(s, `${xw}.steps[${k}]`, { mode: 'inline', min: 2, math: true }) })
      n += T(x.answer, `${xw}.answer`, { mode: 'inline', min: 1, math: true })
    })
    if (arr(p.watch, `${w}.watch`, 1, 3)) p.watch.forEach((s, j) => { n += T(s, `${w}.watch[${j}]`, { mode: 'inline', min: 5 }) })
    if (arr(p.little, `${w}.little`, 2, 10)) p.little.forEach((s, j) => { const c = T(s, `${w}.little[${j}]`, { mode: 'inline', min: 3 }); n += c; if (c > 32) E(`${w}.little[${j}]`, `one line each: ${c} words, at most 32`) })
    if (arr(p.checks, `${w}.checks`, 1, 4)) p.checks.forEach((c, j) => {
      if (!(isInt(c) && c >= 0 && c < full.checks.length)) E(`${w}.checks[${j}]`, `must be the position (0–${full.checks.length - 1}) of a quick check in bank/lessons/${d.topic}.json`)
      else if (used.has(c)) E(`${w}.checks[${j}]`, 'the same check is used twice'); else used.add(c)
    })
    if (n > most) E(w, `${n} words: at most ${most} here; cut it${d.parts.length < 3 ? ' or split the topic into parts' : ''}`)
    else if (n > aim) W(w, `${n} words: aim for ${aim} or fewer`)
    if (n < QUICK.partMin) E(w, `${n} words: too thin to teach from (at least ${QUICK.partMin})`)
    total += n
  })
  if (used.size < 3) E('parts', `the topic needs at least 3 quick checks in all (has ${used.size})`)
  if (figCount < 2) E('parts', `the topic needs at least 2 figures in all (has ${figCount})`)
  if (QUANT.has(d.topic) && !eqCount) E('parts', `topic ${d.topic} is quantitative: show its equation(s) in "together.eqs"`)
  // short, plain sentences
  const ss = sentences(prose); let nw = 0, ns = 0, syl = 0
  for (const s of ss) {
    const rw = readWords(s); nw += rw.length; ns++; for (const x of rw) syl += syllables(x)
    if (rw.length > QUICK.sentence) E('language', `a sentence of ${rw.length} words (at most ${QUICK.sentence}): “${s.slice(0, 90)}…”`)
    else if (rw.length > QUICK.sentenceWarn) W('language', `a sentence of ${rw.length} words: “${s.slice(0, 90)}…”`)
  }
  const avg = nw / Math.max(1, ns), grade = 0.39 * avg + 11.8 * syl / Math.max(1, nw) - 15.59
  if (avg > QUICK.average) E('language', `sentences average ${avg.toFixed(1)} words (at most ${QUICK.average}): split them`)
  if (grade > QUICK.grade) E('language', `reading level is grade ${grade.toFixed(1)} (at most ${QUICK.grade}): use shorter sentences and everyday words`)
  else if (grade > QUICK.gradeWarn) W('language', `reading level is grade ${grade.toFixed(1)}: aim for ${QUICK.gradeWarn} or lower`)
  // every Essential Knowledge code points at the words that teach it
  const hay = all.map(norm).join(' ¶ '), need = CED[d.topic] || []
  if (!isObj(d.covers)) E('covers', 'must be {code: "the exact words of this lesson that teach it"}')
  else {
    for (const c of Object.keys(d.covers)) if (!need.includes(c)) E(`covers.${c}`, `is not a code of topic ${d.topic} (codes: ${need.join(', ')})`)
    for (const c of need) for (const q of [].concat(d.covers[c] ?? [''])) {
      if (typeof q !== 'string' || !q.trim()) E('covers', `${c} is missing: quote the words that teach it`)
      else if (norm(q).split(' ').length < 4) E(`covers.${c}`, 'quote at least 4 words')
      else if (!hay.includes(norm(q))) E(`covers.${c}`, `these words are not in the lesson: “${q.slice(0, 80)}”`)
    }
  }
  console.log(`quick ${d.topic}: ${d.parts?.length} part(s), ${total} words, ${figCount} figures, ${setupCount} worked, ${used.size} checks, ${avg.toFixed(1)} words a sentence, grade ${grade.toFixed(1)}`)
  return total
}

// ---------- recall cards (docs/RECALL_GUIDE.md) ----------
const RECALL_TYPES = ['recall', 'why', 'apply', 'picture', 'connect']
function checkRecall(d, file) {
  keys(d, ['kind', 'unit', 'cards'], 'file')
  if (!TOP.units.some(u => u.unit === d.unit)) return E('file.unit', 'unknown unit')
  if (path.basename(file) !== `u${d.unit}.json`) E('file', `a recall file must be named bank/recall/u${d.unit}.json`)
  if (!arr(d.cards, 'cards', 1, 400)) return 0
  const ids = new Set(), per = {}, qs = new Set()
  d.cards.forEach((c, i) => {
    const w = c?.id || `cards[${i}]`
    if (!isObj(c)) return E(w, 'must be an object')
    keys(c, ['id', 'topic', 'type', 'q', 'figures', 'a', 'answerFigures', 'points', 'links', 'covers'], w)
    if (!topicOk(c.topic, d.unit, `${w}.topic`)) return
    const p = per[c.topic] = per[c.topic] || { n: 0, types: {}, covered: new Set() }
    p.n++
    if (typeof c.id !== 'string' || !new RegExp(`^r${c.topic.replace('.', '\\.')}-\\d{1,2}$`).test(c.id)) E(`${w}.id`, `must look like "r${c.topic}-1"`)
    else { if (ids.has(c.id)) E(w, 'duplicate id'); ids.add(c.id) }
    if (!RECALL_TYPES.includes(c.type)) E(`${w}.type`, `must be one of ${RECALL_TYPES.join(' | ')}`)
    else p.types[c.type] = (p.types[c.type] || 0) + 1
    text(c.q, `${w}.q`, { mode: 'block', min: 6 })
    const k = norm(c.q || ''); if (qs.has(k)) E(`${w}.q`, 'the same prompt appears twice'); qs.add(k)
    figures(c.figures, `${w}.figures`, 2)
    const n = text(c.a, `${w}.a`, { mode: 'block', min: 15 })
    if (n > 200) W(`${w}.a`, `${n} words: a model answer this long is hard to check yourself against; tighten it`)
    figures(c.answerFigures, `${w}.answerFigures`, 2)
    if (c.type === 'picture' && !((Array.isArray(c.figures) && c.figures.length) || (Array.isArray(c.answerFigures) && c.answerFigures.length))) E(w, 'a picture card needs a figure (in figures or answerFigures)')
    if (arr(c.points, `${w}.points`, 2, 5)) c.points.forEach((t, j) => text(t, `${w}.points[${j}]`, { mode: 'inline', min: 2 }))
    if (c.links !== undefined && arr(c.links, `${w}.links`, 0, 4)) c.links.forEach((t, j) => { if (topicOk(t, 0, `${w}.links[${j}]`) && t === c.topic) E(`${w}.links[${j}]`, 'a card cannot link to its own topic') })
    if (c.type === 'connect' && !(Array.isArray(c.links) && c.links.length)) E(`${w}.links`, 'a connect card names the topic(s) it connects to')
    const need = CED[c.topic] || []
    if (arr(c.covers, `${w}.covers`, 0, 8)) c.covers.forEach((x, j) => { if (!need.includes(x)) E(`${w}.covers[${j}]`, `"${x}" is not a code of topic ${c.topic} (codes: ${need.join(', ')})`); else p.covered.add(x) })
  })
  for (const t of TOP.topics.filter(t => t.unit === d.unit)) {
    const p = per[t.id]
    if (!p) { E('cards', `topic ${t.id} ${t.name} has no recall cards (needs 6–10)`); continue }
    if (p.n < 6 || p.n > 10) E('cards', `topic ${t.id} has ${p.n} card(s); write 6–10 per topic`)
    if ((p.types.why || 0) < 2) E('cards', `topic ${t.id} needs at least 2 "why" cards (the student learns from the reasons)`)
    if (!p.types.apply) E('cards', `topic ${t.id} needs at least 1 "apply" card`)
    if (QUANT.has(t.id) && (p.types.apply || 0) < 2) E('cards', `topic ${t.id} is quantitative: write at least 2 "apply" cards that make the student set up an equation`)
    for (const x of CED[t.id] || []) if (!p.covered.has(x)) E('cards', `no card of topic ${t.id} lists ${x} in "covers": every Essential Knowledge code needs a card`)
  }
  if (!Object.values(per).some(p => p.types.connect)) W('cards', 'no "connect" cards in this unit: link ideas across topics where it helps')
  return d.cards.length
}

// ---------- blind copies ----------
function blind(d) {
  if (d.kind === 'mcq') return { kind: 'mcq-blind', packet: d.packet, unit: d.unit, sets: d.sets, questions: d.questions.map(q => ({ id: q.id, set: q.set, stem: q.stem, figures: q.figures, ask: q.ask, choices: q.choices, choiceFigures: q.choiceFigures })) }
  if (d.kind === 'frq') return { kind: 'frq-blind', unit: d.unit, frqs: d.frqs.map(f => ({ id: f.id, kind: f.kind, points: f.points, title: f.title, intro: f.intro, figures: f.figures, parts: f.parts.map(p => ({ label: p.label, prompt: p.prompt, figures: p.figures, points: p.points })) })) }
  return null
}

// ---------- main ----------
const file = process.argv[2]
if (!file) { console.error('usage: node tools/validate.mjs <file.json> [--summary]'); process.exit(2) }
let data
try { data = JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { console.error(`FAIL: ${file} is not valid JSON: ${e.message}`); process.exit(1) }
let count = 0
if (!isObj(data)) E('file', 'top level must be an object')
else if (data.kind === 'mcq') count = checkMcq(data)
else if (data.kind === 'frq') count = checkFrq(data)
else if (data.kind === 'notes') count = checkNotes(data)
else if (data.kind === 'plan') count = checkPlan(data)
else if (data.kind === 'lesson') count = checkLesson(data, file)
else if (data.kind === 'lesson-unit') count = checkLessonUnit(data, file)
else if (data.kind === 'recall') count = checkRecall(data, file)
else if (data.kind === 'quick') count = checkQuick(data, file)
else E('file.kind', 'must be mcq | frq | notes | plan | lesson | lesson-unit | recall | quick')

for (const w of warns) console.log(`warning  ${w}`)
for (const e of errs) console.log(`ERROR    ${e}`)
if (process.argv.includes('--summary') && data.kind === 'mcq' && Array.isArray(data.questions)) {
  const tally = (f) => Object.entries(data.questions.reduce((t, q) => (t[f(q)] = (t[f(q)] || 0) + 1, t), {})).sort().map(([k, v]) => `${k}:${v}`).join('  ')
  console.log(`topics      ${tally(q => q.topic)}`)
  console.log(`skills      ${tally(q => q.skill)}`)
  console.log(`difficulty  ${tally(q => q.difficulty)}`)
  console.log(`answer pos  ${tally(q => q.answer)}`)
  console.log(`figures     ${data.questions.filter(q => q.figures || q.choiceFigures).length} of ${data.questions.length}`)
}
if (errs.length) { console.log(`FAIL: ${errs.length} error(s), ${warns.length} warning(s) in ${file}`); process.exit(1) }
const b = blind(data)
if (b) { const out = path.join(ROOT, 'bank/blind', path.basename(file)); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(b, null, 1)) }
console.log(`PASS: ${file} (${count} ${data.kind === 'mcq' ? 'questions' : data.kind === 'frq' ? 'free-response questions' : data.kind === 'notes' ? 'notes' : data.kind === 'lesson' || data.kind === 'quick' ? 'teaching words' : data.kind === 'lesson-unit' ? 'overview words' : data.kind === 'recall' ? 'recall cards' : 'planned questions'}, ${warns.length} warning(s))`)
