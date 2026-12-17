// Logic tests for progress backups (site/backup.js, App.Backup): node tests/backup.test.mjs
// The document names a backup covers, checking a backup before it is restored (kind, version, the saved state, known names only,
// Daily review documents from a newer page refused), parsing a pasted code with text around it, and the summary sentence.
// The collecting and restoring themselves run in the browser (tests/browser/e2e-review.mjs, "backup and restore").
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ctx = { console, Date, Math, JSON, Promise, setTimeout, clearTimeout }
ctx.window = ctx; ctx.globalThis = ctx
vm.createContext(ctx)
vm.runInContext(fs.readFileSync(path.join(ROOT, 'site', 'backup.js'), 'utf8'), ctx, { filename: 'backup.js' })
const K = ctx.App.Backup
let fails = 0, checks = 0
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.log('  FAIL: ' + msg) } }
const J = x => JSON.stringify(x)

// 1. the documents a backup covers
{
  const names = K.docNames({ kept: ['a1b2', 'bad id!'], frqDraft: { 'u3-frq-2': 1 } }, ['u1-frq-1', 'u3-frq-2'])
  ok(J(names.slice(0, 4)) === J(['state', 'session', 'learn', 'recall']), 'state, session, Learn progress and the review come first')
  ok([1, 2, 3, 4, 5, 6, 7, 8, 9].every(u => names.includes('recall-u' + u)), 'every unit document of the Daily review')
  ok(names.includes('att-a1b2') && !names.some(n => /bad/.test(n)), 'kept attempts, never a malformed name')
  ok(names.filter(n => n === 'frqw-u3-frq-2').length === 1 && names.includes('frqw-u1-frq-1'), 'free-response work of every question, each once')
  ok(J(K.docNames(null, null)) === J(['state', 'session', 'learn', 'recall', 'recall-u1', 'recall-u2', 'recall-u3', 'recall-u4', 'recall-u5', 'recall-u6', 'recall-u7', 'recall-u8', 'recall-u9']), 'no saved state: the fixed documents')
}

// 2. validate
{
  const good = { kind: 'apchem-backup', v: 1, at: 1700000000000, docs: {
    state: { history: [{ id: 'x' }, { id: 'y' }], seen: { q1: {}, q2: {}, q3: {} } }, learn: { done: { '1.1': 1, '1.2': 2 } },
    recall: { v: 1, topics: { '1.1': { at: 1 } } }, 'recall-u1': { v: 1, s: { a: [], b: [] } }, 'frqw-u1-frq-1': { v: 1 }, 'att-x': { id: 'x' }, 'evil-doc': { x: 1 }, 'att-y': 'not an object' } }
  const r = K.validate(good, 1)
  ok(r.ok, 'a good backup passes')
  ok(!('evil-doc' in r.docs) && !('att-y' in r.docs) && J(r.dropped.sort()) === J(['att-y', 'evil-doc']), 'unknown names and non-object documents are left out and counted')
  ok(J(r.info) === J({ at: 1700000000000, tests: 2, answered: 3, lessons: 2, reviewTopics: 1, reviewItems: 2, frq: 1, docs: 6 }), 'the summary counts: ' + J(r.info))
  ok(/2 finished tests, 3 questions answered, 2 lessons done, 1 topic in Daily review \(2 items scheduled\), 1 free-response question with saved work/.test(K.describe(r.info)), 'the sentence: ' + K.describe(r.info))
  ok(!K.validate(null).ok && !K.validate({ kind: 'other', v: 1, docs: {} }).ok && !K.validate([]).ok, 'not a backup: refused')
  ok(/newer version/.test(K.validate({ kind: 'apchem-backup', v: 2, docs: { state: {} } }).error), 'a backup format from a newer page: refused, saying so')
  ok(/no saved progress/.test(K.validate({ kind: 'apchem-backup', v: 1, docs: { learn: {} } }).error), 'no state: refused')
  ok(/Daily review/.test(K.validate({ kind: 'apchem-backup', v: 1, docs: { state: {}, 'recall-u3': { v: 5 } } }, 1).error || ''), 'review documents saved by a newer page: refused')
  ok(K.validate({ kind: 'apchem-backup', v: 1, docs: { state: {}, recall: { v: 1 } } }, 1).ok, 'review documents of this version pass')
}

// 3. parse a pasted code
{
  const code = JSON.stringify({ kind: 'apchem-backup', v: 1, at: 5, docs: { state: { history: [] } } })
  ok(K.parse(code, 1).ok, 'the code itself')
  ok(K.parse('Backup from Monday:\n' + code + '\n(thanks)', 1).ok, 'text around the code is ignored')
  ok(/valid JSON/.test(K.parse(code.slice(0, -5) + '}', 1).error), 'a cut code: says it is incomplete')
  ok(/Paste a backup code/.test(K.parse('', 1).error) && /Paste a backup code/.test(K.parse('hello', 1).error), 'nothing pasted: asks for a code')
  const big = { kind: 'apchem-backup', v: 1, at: 5, docs: { state: { seen: Object.fromEntries(Array.from({ length: 3000 }, (_, i) => ['q' + i, { n: 1, c: 1, last: 20000 }])) } } }
  const t0 = Date.now(), pr = K.parse(JSON.stringify(big), 1)
  ok(pr.ok && pr.info.answered === 3000 && Date.now() - t0 < 500, 'a large backup parses quickly')
}

console.log(fails ? fails + ' of ' + checks + ' backup checks FAILED' : 'All ' + checks + ' backup checks passed.')
process.exit(fails ? 1 : 0)
