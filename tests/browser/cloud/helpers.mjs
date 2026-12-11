// Shared helpers for the database-feature browser tests (tests/browser/e2e-cloud.mjs and tests/browser/cloud/*.mjs).
// There is no real platform locally, so each page gets tests/browser/mock-claude.js (a stand-in for window.claude that enforces the
// artifact's db rules from tools/capabilities.json) and a Playwright route that serves uploaded photos at /_blob/<id>.
//
//   import * as H from './cloud/helpers.mjs'
//   H.configure({ url, errors })                         // the served site's URL, and an array that collects console/page errors
//   const a = await H.openAs(browser, 'editor', opts)    // → { page, context, uid, role, close() }, after App.S.ready
//   const b = await H.openAs(browser, 'owner', { context: a.context })   // same context: b sees a's writes live
//
// roles: 'owner' | 'editor' | 'contributor' | 'viewer' | 'signedout', or 'none' for no window.claude at all (local mode, as today).
// opts: { context (share one; default a new one), uid, names, hash (default 'home'), url, width, height, dark, tag (for errors),
//         sample ('ok' | 'not_granted' | 'rate_limited' | 'bad_json' | 'slow' | 'none'), images (default true), canNull,
//         db ('ok' | 'hang' | 'none'), latency, askTopics, sampleJson, slowMs, cacheFirst, seed ({ path: body } written before load),
//         wait (default true: wait for App.S.ready) }
// Pages that share a context share localStorage: the mock database (live updates between them) and also the app's own saved
// progress keys ("apchem-final.*"). A viewer keeps progress in localStorage, so open viewers in their own context.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(HERE, '../../..')
export const MOCK_PATH = path.join(HERE, '..', 'mock-claude.js')
export const CAPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/capabilities.json'), 'utf8'))
export const RULES = CAPS.db.rules
export const TOPICS = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/topics.json'), 'utf8')).topics
export const TOPIC_IDS = TOPICS.map(t => t.id)
export const UIDS = { owner: 'u_owner01', editor: 'u_editor01', contributor: 'u_contrib01', viewer: 'u_viewer01', signedout: null, none: null }
export const NAMES = { u_owner01: 'Olivia Owner', u_editor01: 'Eddie Editor', u_contrib01: 'Cora Contributor', u_viewer01: 'Vic Viewer', u_editor02: 'Erin Editor' }
const MOCK_SRC = fs.readFileSync(MOCK_PATH, 'utf8')

const defaults = { url: process.env.E2E_URL || 'http://127.0.0.1:8765/', errors: null }
export function configure(o) { Object.assign(defaults, o) }

/** Uploaded photos, by id, for the /_blob/ route (shared by every context in this test process). */
export const blobs = new Map()
const prepared = new WeakSet()

/** Collects console errors and page errors of a page into errors (an array). */
export function watch(page, errors, tag) {
  if (!errors) return
  page.on('console', m => { if (m.type() === 'error') errors.push(tag + ' console: ' + m.text()) })
  page.on('pageerror', e => errors.push(tag + ' pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')))
}

/** Adds the /_blob/ route and the binding the mock uses to hand uploads to it (once per context). */
export async function prepareContext(context) {
  if (prepared.has(context)) return
  prepared.add(context)
  await context.exposeBinding('__mockAssetPut', (src, id, type, dataUrl) => {
    blobs.set(String(id), { type: String(type), body: Buffer.from(String(dataUrl).split(',')[1] || '', 'base64') })
    return true
  })
  await context.route('**/_blob/*', async route => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop())
    let b = blobs.get(id)
    if (!b) { // uploaded in an earlier test process: the page's localStorage still has it
      try {
        const raw = await route.request().frame().page().evaluate(k => localStorage.getItem(k), '__mockasset:' + id)
        if (raw) { const a = JSON.parse(raw); b = { type: a.type, body: Buffer.from(a.data.split(',')[1] || '', 'base64') }; blobs.set(id, b) }
      } catch (e) {}
    }
    if (!b) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' })
    return route.fulfill({ status: 200, contentType: b.type, body: b.body, headers: { 'cache-control': 'no-store' } })
  })
}

export async function newContext(browser, opts = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width || 1280, height: opts.height || 900 }, colorScheme: opts.dark ? 'dark' : 'light' })
  await prepareContext(context)
  return context
}

/** The init script for one page: the mock's configuration, then the mock. */
export function mockScript(cfg) { return 'window.__MOCK_CFG = ' + JSON.stringify(cfg).replace(/</g, '\\u003c') + ';\n' + MOCK_SRC }

export function ready(page) { return page.waitForFunction(() => window.App && App.S && App.S.ready, null, { timeout: 15000 }) }

/** Opens the site as role. Returns { page, context, uid, role, close }. */
export async function openAs(browser, role, opts = {}) {
  const context = opts.context || await newContext(browser, opts)
  await prepareContext(context)
  const page = await context.newPage()
  if (opts.width && opts.context) await page.setViewportSize({ width: opts.width, height: opts.height || 900 })
  const uid = 'uid' in opts ? opts.uid : UIDS[role]
  watch(page, opts.errors || defaults.errors, opts.tag || role)
  if (opts.seed) {
    await page.addInitScript(seed => {
      if (sessionStorage.getItem('__mockSeeded')) return
      sessionStorage.setItem('__mockSeeded', '1')
      for (const p of Object.keys(seed)) localStorage.setItem('__mockdb:' + p, JSON.stringify({ d: seed[p], t: Date.now() }))
    }, opts.seed)
  }
  if (role !== 'none') {
    await page.addInitScript({ content: mockScript({
      role, uid, names: Object.assign({}, NAMES, opts.names || {}), rules: RULES, sample: opts.sample || 'ok', images: opts.images !== false, canNull: !!opts.canNull,
      db: opts.db || 'ok', latency: opts.latency === undefined ? 15 : opts.latency, topics: TOPIC_IDS, askTopics: opts.askTopics || null,
      sampleJson: opts.sampleJson === undefined ? null : opts.sampleJson, slowMs: opts.slowMs || 4000, cacheFirst: !!opts.cacheFirst }) })
  }
  await page.goto((opts.url || defaults.url) + '#' + (opts.hash || 'home'))
  if (opts.wait !== false) await ready(page)
  return { page, context, uid, role, close: () => (opts.context ? page.close() : context.close()) }
}

/** Every document in the mock database of this page's context, { path: body } (rules not applied). */
export function dump(page) { return page.evaluate(() => (window.__mock ? window.__mock.dump() : {})) }

/** Pixels the page scrolls sideways (0 = none). */
export function overflow(page) { return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) }

/** Moves to a hash and waits briefly for the view. */
export async function go(page, hash) { await page.evaluate(h => { location.hash = h }, hash); await page.waitForTimeout(150) }
