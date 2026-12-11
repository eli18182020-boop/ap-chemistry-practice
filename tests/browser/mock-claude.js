/* A stand-in for the claude.ai platform in the browser tests: window.claude = { use(name) } with db, user, assets and sample, enforcing
   the database rules the live artifact declares (tools/capabilities.json). It must run before the app's scripts:
     await page.addInitScript({ content: 'window.__MOCK_CFG = ' + JSON.stringify(cfg) + ';\n' + <this file> })
   tests/browser/cloud/helpers.mjs (openAs) does that, and also serves uploaded photos at /_blob/<id> through a Playwright route.

   cfg = {
     role:       'owner' | 'editor' | 'contributor' | 'viewer' | 'signedout'
                 (db levels: owner = owner, editor = admin (an Editor from outside the organization), contributor = interact, viewer = view;
                 signedout: user.id() is null and db, assets and sample are null)
     uid:        this viewer's id (null for signedout)
     names:      { uid: display name } for user.profiles() and user.me()
     rules:      the db rules (capabilities.json db.rules); the root defaults to read view / write interact, and data/users/{self} is private
     sample:     'ok' | 'not_granted' | 'rate_limited' | 'bad_json' | 'slow' | 'none' (use('sample') resolves null)
     images:     true | false (sample.limits() reports images, and calls may pass them)
     canNull:    true makes user.can() answer null (the platform did not say), as for older hosts and some outside viewers
     db:         'ok' | 'hang' (every db call and listener stays silent) | 'none' (use('db') resolves null)
     latency:    ms each db, assets or sample step takes (default 15)
     topics:     every topic id (canned Ask answers name ids from this list that appear in the prompt)
     askTopics:  ids a canned Ask answer must name (only those that appear in the prompt), or null
     sampleJson: a fixed value for sample.json() to resolve, or null for the canned Ask answer
     slowMs:     how long 'slow' waits before answering (default 4000)
     cacheFirst: true gives every listener a fromCache:true snapshot before the real one
     useDelay:   ms before use() resolves (default 20)
   }
   Shared state lives in this browser context's localStorage: '__mockdb:<path>' = { d: body, t: ms } and
   '__mockasset:<id>' = { type, size, by, at, data (data: URL) }. Pages of one context see each other's writes live ('storage' events)
   and everything survives a reload. Note that pages sharing a context also share the app's own localStorage ("apchem-final.*").

   Test controls on window.__mock:
     cfg, level (this viewer's level number), calls (every sample call: { kind, input, images, opts, at }), writes (db writes that landed),
     refused (db writes refused by the rules), failNext(kind, code, extra) (kind 'read' | 'write' | 'listen' | 'assets' | 'sample': the
     next such call rejects { code, message, ...extra }), setSample(behaviour), setAskTopics(ids), setImages(bool), dump() → { path: body }
     for every stored document (no rules), seed({ path: body }) (writes without rules or events), clear(), listeners() → open count. */
(function () {
  'use strict'
  var cfg = Object.assign({ role: 'viewer', uid: null, names: {}, rules: [], sample: 'ok', images: true, canNull: false, db: 'ok', latency: 15, topics: [],
    askTopics: null, sampleJson: null, slowMs: 4000, cacheFirst: false, useDelay: 20 }, window.__MOCK_CFG || {})
  var DBK = '__mockdb:', AK = '__mockasset:'
  var LV = { view: 0, interact: 1, admin: 2, owner: 3, self: 99 }
  var ROLE_LV = { owner: 3, editor: 2, contributor: 1, viewer: 0, signedout: -1 }
  var level = ROLE_LV[cfg.role] === undefined ? 0 : ROLE_LV[cfg.role]
  var uid = cfg.role === 'signedout' ? null : cfg.uid || null
  var control = window.__mock = { cfg: cfg, level: level, calls: [], writes: 0, refused: 0, fails: {} }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms) }) }
  function never() { return new Promise(function () {}) }
  function err(code, message, extra) { return Object.assign({ code: code, message: message || code }, extra || {}) }
  function takeFail(kind) { var q = control.fails[kind]; return q && q.length ? q.shift() : null }
  control.failNext = function (kind, code, extra) { (control.fails[kind] = control.fails[kind] || []).push(err(code, 'Injected ' + code, extra)) }
  function deepFreeze(o) { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.keys(o).forEach(function (k) { deepFreeze(o[k]) }) } return o }
  function bytes(s) { return new TextEncoder().encode(s).length }

  // ---------- rules ----------
  var RULES = (cfg.rules || []).slice()
  if (!RULES.some(function (r) { return r.path === 'data/users/{self}' })) RULES.push({ path: 'data/users/{self}' })
  function rule(p) { for (var i = 0; i < RULES.length; i++) if (RULES[i].path === p) return RULES[i]; return null }
  function lower(a, b) { return LV[a] <= LV[b] ? a : b }
  function higher(a, b) { return LV[a] >= LV[b] ? a : b }
  /** The levels needed to read and write the document at path, as the platform works them out. */
  function levels(path) {
    var segs = path.split('/'), read = 'view', write = 'interact', root = rule('')
    if (root) { read = root.read || read; write = root.write || write }
    for (var i = 1; i <= segs.length; i++) {
      var prefix = segs.slice(0, i).join('/'), parent = segs.slice(0, i - 1).join('/')
      var self = rule((parent ? parent + '/' : '') + '{self}')
      if (self) {
        if (segs[i - 1] === uid && uid) { read = lower(read, self.read || read); write = lower(write, self.write || write) } // own subtree: the more generous rule
        else if (!rule(parent)) { read = 'self'; write = 'self' } // a sibling's subtree stays private unless a rule at the prefix opens it
      }
      var r = rule(prefix)
      if (r) { read = r.read || read; write = r.write || write }
    }
    return { read: read, write: higher(write, read) }
  }
  function canRead(path) { return level >= LV[levels(path).read] }
  function canWrite(path) { return level >= LV[levels(path).write] }
  control.levels = levels

  // ---------- paths ----------
  function checkPath(p, kind) {
    if (typeof p !== 'string' || !p) throw new TypeError('A path must be a non-empty string')
    var segs = p.split('/')
    if (segs.length > 16) throw new TypeError('A path has at most 16 segments')
    if (bytes(p) > 1000) throw new TypeError('A path has at most 1000 bytes')
    segs.forEach(function (s) {
      if (!/^[A-Za-z0-9_\-.~:@+]+$/.test(s) || s === '.' || s === '..') throw new TypeError('Path segment "' + s + '" breaks the path grammar')
      if (bytes(s) > 200) throw new TypeError('A path segment has at most 200 bytes')
    })
    if (kind === 'doc' && segs.length % 2) throw new TypeError('A document path needs an even number of segments; "' + p + '" has ' + segs.length)
    if (kind === 'col' && !(segs.length % 2)) throw new TypeError('A collection path needs an odd number of segments; "' + p + '" has ' + segs.length)
    return p
  }

  // ---------- storage ----------
  function getRaw(path) { try { var v = localStorage.getItem(DBK + path); return v ? JSON.parse(v) : null } catch (e) { return null } }
  function putRaw(path, body) { localStorage.setItem(DBK + path, JSON.stringify({ d: body, t: Date.now() })) }
  function delRaw(path) { localStorage.removeItem(DBK + path) }
  function childrenOf(col) {
    var out = [], pre = DBK + col + '/'
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i)
      if (k && k.indexOf(pre) === 0 && k.slice(pre.length).indexOf('/') < 0) out.push(k.slice(DBK.length))
    }
    return out
  }
  control.dump = function () {
    var out = {}
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(DBK) === 0) { var r = JSON.parse(localStorage.getItem(k)); out[k.slice(DBK.length)] = r.d } }
    return out
  }
  control.seed = function (docs) { Object.keys(docs).forEach(function (p) { putRaw(checkPath(p, 'doc'), docs[p]) }); refreshSoon() }
  control.clear = function () {
    var ks = []
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && (k.indexOf(DBK) === 0 || k.indexOf(AK) === 0)) ks.push(k) }
    ks.forEach(function (k) { localStorage.removeItem(k) })
    refreshSoon()
  }

  // ---------- snapshots ----------
  var snapCache = {}
  function meta(fromCache) { return Object.freeze({ fromCache: !!fromCache, hasPendingWrites: false }) }
  function docSnap(path, fromCache) {
    var raw = canRead(path) ? getRaw(path) : null, json = raw ? JSON.stringify(raw.d) : '', key = path + '|' + !!fromCache
    var c = snapCache[key]
    if (c && c.json === json) return c.snap
    var data = raw ? deepFreeze(JSON.parse(json)) : undefined, id = path.split('/').pop()
    var snap = Object.freeze({ id: id, exists: !!raw, data: function () { return data }, metadata: meta(fromCache), _path: path, _json: json })
    snapCache[key] = { json: json, snap: snap }
    return snap
  }
  function plain(v, depth) {
    if (depth > 32) return false
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return true
    if (typeof v === 'number') return isFinite(v)
    if (Array.isArray(v)) return v.every(function (x) { return plain(x, depth + 1) })
    if (typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) return Object.keys(v).every(function (k) { return plain(v[k], depth + 1) })
    return false
  }
  function checkBody(b) {
    if (!b || typeof b !== 'object' || Array.isArray(b) || Object.getPrototypeOf(b) !== Object.prototype) throw err('invalid_argument', 'A document body must be a plain object')
    if (!plain(b, 1)) throw err('invalid_argument', 'A document body must be plain JSON at most 32 levels deep')
    if (bytes(JSON.stringify(b)) > 256 * 1024) throw err('invalid_argument', 'A document body is at most 256 KiB')
  }
  function mergeDeep(a, b) {
    var out = Object.assign({}, a)
    Object.keys(b).forEach(function (k) {
      var x = out[k], y = b[k]
      out[k] = y && typeof y === 'object' && !Array.isArray(y) && x && typeof x === 'object' && !Array.isArray(x) ? mergeDeep(x, y) : y
    })
    return out
  }

  // ---------- live listeners ----------
  var listeners = []
  var refreshTimer = null
  function refreshSoon() { if (!refreshTimer) refreshTimer = setTimeout(function () { refreshTimer = null; listeners.slice().forEach(function (l) { l.check() }) }, 0) }
  window.addEventListener('storage', function (e) { if (e.key === null || e.key.indexOf(DBK) === 0) refreshSoon() })
  control.listeners = function () { return listeners.length }
  function subscribe(make, next, error) {
    var l = { dead: false, last: null }
    function stop() { l.dead = true; var k = listeners.indexOf(l); if (k >= 0) listeners.splice(k, 1) }
    if (cfg.db === 'hang') return function () {}
    if (listeners.length >= 64) { setTimeout(function () { if (error) error(err('resource_exhausted', 'At most 64 subscriptions per view')) }, 0); return function () {} }
    listeners.push(l)
    l.check = function (fromCache) {
      if (l.dead) return
      var f = takeFail('listen')
      if (f) { stop(); if (error) error(f); else console.warn('mock listener error', f.code); return }
      var out
      try { out = make(l.last, !!fromCache) } catch (e) { stop(); if (error) error(e && e.code ? e : err('invalid_argument', String(e && e.message))); return }
      if (out) { l.last = out.state; next(out.snap) }
    }
    setTimeout(function () {
      if (cfg.cacheFirst) { l.check(true); setTimeout(function () { l.last = null; l.check(false) }, 40) } else l.check(false)
    }, cfg.latency)
    return stop
  }

  // ---------- queries ----------
  var OPS = ['==', '!=', '<', '<=', '>', '>=', 'in', 'not-in', 'array-contains']
  function cmp(a, b) {
    if (a === b) return 0
    if (typeof a !== typeof b) return typeof a < typeof b ? -1 : 1
    return a < b ? -1 : 1
  }
  function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b) }
  function test(doc, f) {
    var v = doc[f.field]
    switch (f.op) {
      case '==': return eq(v, f.value)
      case '!=': return v !== undefined && !eq(v, f.value)
      case '<': return v !== undefined && typeof v === typeof f.value && v < f.value
      case '<=': return v !== undefined && typeof v === typeof f.value && v <= f.value
      case '>': return v !== undefined && typeof v === typeof f.value && v > f.value
      case '>=': return v !== undefined && typeof v === typeof f.value && v >= f.value
      case 'in': return f.value.some(function (x) { return eq(v, x) })
      case 'not-in': return v !== undefined && !f.value.some(function (x) { return eq(v, x) })
      case 'array-contains': return Array.isArray(v) && v.some(function (x) { return eq(x, f.value) })
    }
    return false
  }
  function runQuery(q, fromCache) {
    if (q.bad) throw err('invalid_argument', q.bad)
    var list = childrenOf(q.col).filter(canRead).map(function (p) { return docSnap(p, fromCache) }).filter(function (s) { return s.exists })
    list = list.filter(function (s) { var d = s.data(); return q.filters.every(function (f) { return test(d, f) }) })
    if (q.order) {
      var fld = q.order.field, dir = q.order.dir === 'desc' ? -1 : 1
      list.sort(function (a, b) {
        var x = a.data()[fld], y = b.data()[fld]
        if (x === undefined && y === undefined) return cmp(a.id, b.id)
        if (x === undefined) return 1
        if (y === undefined) return -1
        return cmp(x, y) * dir || cmp(a.id, b.id)
      })
    } else list.sort(function (a, b) { return cmp(a.id, b.id) })
    if (q.lim) list = list.slice(0, q.lim)
    return list
  }
  function querySnap(list, prev, fromCache) {
    var changes = [], prevIds = prev ? prev.map(function (s) { return s.id }) : []
    list.forEach(function (s, i) {
      var j = prevIds.indexOf(s.id)
      if (j < 0) changes.push({ type: 'added', doc: s, oldIndex: -1, newIndex: i })
      else if (prev[j] !== s || j !== i) { if (prev[j]._json !== s._json || j !== i) changes.push({ type: 'modified', doc: s, oldIndex: j, newIndex: i }) }
    })
    if (prev) prev.forEach(function (s, j) { if (!list.some(function (x) { return x.id === s.id })) changes.push({ type: 'removed', doc: s, oldIndex: j, newIndex: -1 }) })
    return Object.freeze({ docs: Object.freeze(list.slice()), size: list.length, empty: !list.length, docChanges: function () { return changes.slice() }, metadata: meta(fromCache) })
  }
  function makeQuery(col, filters, order, lim, bad) {
    var q = { col: col, filters: filters, order: order, lim: lim, bad: bad }
    return {
      where: function (field, op, value) {
        var b = bad
        if (typeof field !== 'string' || !field) b = b || 'where() needs a field name'
        if (OPS.indexOf(op) < 0) b = b || 'Unknown operator ' + op
        if ((op === 'in' || op === 'not-in') && (!Array.isArray(value) || value.length > 30)) b = b || op + ' needs an array of at most 30 values'
        if (filters.length >= 10) b = b || 'At most 10 filters'
        return makeQuery(col, filters.concat([{ field: field, op: op, value: value }]), order, lim, b)
      },
      orderBy: function (field, dir) { return makeQuery(col, filters, { field: field, dir: dir || 'asc' }, lim, bad || (order ? 'At most one orderBy' : null)) },
      limit: function (n) { return makeQuery(col, filters, order, n, bad || (!(n >= 1 && n <= 1000 && Math.floor(n) === n) ? 'limit() takes 1 to 1000' : null)) },
      get: function () {
        return dbStep('read').then(function () { return querySnap(runQuery(q, false), null, false) })
      },
      onSnapshot: function (next, error) {
        return subscribe(function (last, fromCache) {
          var list = runQuery(q, fromCache), key = list.map(function (s) { return s.id + ':' + s._json }).join('\n')
          if (last && last.key === key && last.fromCache === fromCache) return null
          return { state: { key: key, list: list, fromCache: fromCache }, snap: querySnap(list, last ? last.list : null, fromCache) }
        }, next, error)
      }
    }
  }

  // ---------- db ----------
  function dbStep(kind) {
    if (cfg.db === 'hang') return never()
    return sleep(cfg.latency).then(function () { var f = takeFail(kind); if (f) throw f })
  }
  function docRef(path) {
    checkPath(path, 'doc')
    var id = path.split('/').pop()
    function write(fn) {
      return dbStep('write').then(function () {
        if (!canWrite(path)) { control.refused++; throw err('invalid_argument', 'This viewer may not write ' + path) }
        fn()
        control.writes++
        refreshSoon()
      })
    }
    return Object.freeze({
      id: id, path: path,
      get: function () { return dbStep('read').then(function () { return docSnap(path, false) }) },
      set: function (data) { return write(function () { checkBody(data); putRaw(path, JSON.parse(JSON.stringify(data))) }) },
      update: function (data) {
        return write(function () {
          checkBody(data)
          var raw = canRead(path) ? getRaw(path) : null
          if (!raw) throw err('invalid_argument', 'update() needs an existing document')
          var merged = mergeDeep(raw.d, JSON.parse(JSON.stringify(data)))
          checkBody(merged)
          putRaw(path, merged)
        })
      },
      delete: function () { return write(function () { delRaw(path) }) },
      acquire: function () { return dbStep('write').then(function () { return { acquired: true, version: 1, expiresAt: new Date(Date.now() + 30000).toISOString() } }) },
      onSnapshot: function (next, error) {
        return subscribe(function (last, fromCache) {
          var s = docSnap(path, fromCache)
          if (last && last.snap === s) return null
          return { state: { snap: s }, snap: s }
        }, next, error)
      },
      collection: function (sub) { return colRef(path + '/' + sub) }
    })
  }
  function colRef(path) {
    checkPath(path, 'col')
    var q = makeQuery(path, [], null, null, null)
    return Object.freeze(Object.assign({}, q, {
      path: path,
      doc: function (id) { return docRef(path + '/' + (id === undefined ? randomId(20) : id)) },
      add: function (data) { var ref = docRef(path + '/' + randomId(20)); return ref.set(data).then(function () { return ref }) }
    }))
  }
  function randomId(n) { var a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', s = ''; for (var i = 0; i < n; i++) s += a[Math.floor(Math.random() * a.length)]; return s }
  var db = Object.freeze({ doc: docRef, collection: colRef })

  // ---------- user ----------
  function nameOf(id) { return (cfg.names && cfg.names[id]) || '' }
  function avatar(id) { return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>') }
  function profile(id) { return Object.freeze({ id: id, name: nameOf(id), avatarUrl: avatar(id), color: '#888888', email: null, isMe: id === uid, guest: cfg.role !== 'owner' && id === uid, roles: null }) }
  var user = Object.freeze({
    id: function () { return Promise.resolve(uid) },
    isOwner: function () { return Promise.resolve(cfg.role === 'owner') },
    canEdit: function () { return Promise.resolve(cfg.role === 'owner' || cfg.role === 'editor') },
    can: function (name) {
      if (cfg.canNull || cfg.role === 'signedout') return Promise.resolve(null)
      if (name === 'data.write') return Promise.resolve(level >= 1)
      if (name === 'files.write' || name === 'assets.write') return Promise.resolve(level >= 2)
      if (name === 'people.add') return Promise.resolve(cfg.role === 'owner')
      return Promise.resolve(false)
    },
    me: function () { return Promise.resolve(Object.freeze({ id: uid, name: uid ? nameOf(uid) : '', avatarUrl: avatar(uid), color: '#888888', email: null, isOwner: cfg.role === 'owner', canEdit: cfg.role === 'owner' || cfg.role === 'editor' })) },
    name: function () { return Promise.resolve(uid ? nameOf(uid) : '') },
    avatarUrl: function () { return Promise.resolve(uid ? avatar(uid) : null) },
    email: function () { return Promise.resolve(null) },
    profiles: function (ids) {
      var list = typeof ids === 'string' ? [ids] : Array.isArray(ids) ? ids : [], out = {}
      list.forEach(function (id) { if (typeof id === 'string') out[id] = profile(id) })
      return sleep(cfg.latency).then(function () { return out })
    },
    search: function () { return Promise.resolve([]) }
  })

  // ---------- assets ----------
  var ACCEPT = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'video/mp4', 'video/webm', 'application/pdf', 'font/woff2', 'font/woff', 'font/ttf', 'font/otf',
    'text/csv', 'text/markdown', 'application/json', 'text/plain', 'text/css', 'text/javascript']
  function readAsDataUrl(blob) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result) }; r.onerror = function () { rej(r.error) }; r.readAsDataURL(blob) }) }
  function assetRows() {
    var out = []
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(AK) === 0) { var a = JSON.parse(localStorage.getItem(k)); a.id = k.slice(AK.length); out.push(a) } }
    return out.sort(function (a, b) { return a.at - b.at })
  }
  var assets = level >= 1 ? Object.freeze({
    upload: function (blob, opts) {
      return sleep(cfg.latency).then(function () {
        var f = takeFail('assets')
        if (f) throw f
        if (!(blob instanceof Blob) || !blob.size) throw err('invalid_request', 'upload() needs a non-empty Blob')
        if (opts !== undefined && (!opts || typeof opts !== 'object')) throw err('invalid_request', 'options must be a plain object')
        var type = (opts && opts.type) || blob.type
        if (!type) throw err('invalid_request', 'The content type is empty: pass options.type')
        if (/;/.test(type) || ACCEPT.indexOf(type) < 0) throw err('unsupported_type', 'The content type "' + type + '" is not accepted.')
        if (cfg.role === 'editor' && !/^(image|font|video)\//.test(type) && type !== 'text/css' && type !== 'text/javascript') throw err('unsupported_type', 'An editor from outside the organization can upload only fonts, images, CSS, JavaScript and video.')
        if (blob.size > (type === 'image/svg+xml' ? 2 : 32) * 1024 * 1024) throw err('too_large', 'The file is over the size limit.')
        return readAsDataUrl(blob).then(function (dataUrl) {
          var id = randomId(32).replace(/[^A-Za-z0-9]/g, 'x'), row = { type: type, size: blob.size, by: uid, at: Date.now(), data: dataUrl }
          var put = typeof window.__mockAssetPut === 'function' ? Promise.resolve(window.__mockAssetPut(id, type, dataUrl)).catch(function () {}) : Promise.resolve()
          return put.then(function () {
            try { localStorage.setItem(AK + id, JSON.stringify(row)) } catch (e) { if (typeof window.__mockAssetPut !== 'function') throw err('quota_or_state', 'The artifact\'s storage is full.') }
            return { id: id, url: '/_blob/' + id, sizeBytes: blob.size, contentType: type }
          })
        })
      })
    },
    list: function () {
      return sleep(cfg.latency).then(function () {
        var all = assetRows(), mine = cfg.role === 'contributor' ? all.filter(function (a) { return a.by === uid }) : all // Contributors list only their own
        return { assets: mine.map(function (a) { return { id: a.id, url: '/_blob/' + a.id, contentType: a.type, sizeBytes: a.size, createdAt: new Date(a.at).toISOString() } }),
          usage: { files: all.length, bytes: all.reduce(function (t, a) { return t + a.size }, 0), maxFiles: 1000, maxBytes: 1024 * 1024 * 1024 } }
      })
    },
    delete: function (ref) {
      return sleep(cfg.latency).then(function () {
        var f = takeFail('assets')
        if (f) throw f
        var id = String(ref || '').replace(/^\/_blob\//, '')
        if (!/^[A-Za-z0-9]+$/.test(id)) throw err('invalid_request', 'Not an asset id')
        var raw = localStorage.getItem(AK + id)
        if (!raw) return { deleted: false }
        if (cfg.role !== 'owner' && JSON.parse(raw).by !== uid) throw err('not_uploader', 'You can delete only what you uploaded.')
        localStorage.removeItem(AK + id)
        return { deleted: true }
      })
    }
  }) : null

  // ---------- sample ----------
  var MEDIA = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  control.setSample = function (b) { cfg.sample = b }
  control.setAskTopics = function (ids) { cfg.askTopics = ids }
  control.setImages = function (on) { cfg.images = !!on }
  function textOf(input) { return typeof input === 'string' ? input : input.map(function (t) { return t.content }).join('\n\n') }
  function hash(s) { var x = 2166136261; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0 } return x }
  /** Topic ids for a canned Ask answer: ids from cfg.topics that appear in the prompt (askTopics first when given). */
  function topicsFor(text) {
    var found = [], re = /(^|[^\d.])([1-9]\.\d{1,2})(?![\d])/g, m
    while ((m = re.exec(text))) if (found.indexOf(m[2]) < 0 && (!cfg.topics.length || cfg.topics.indexOf(m[2]) >= 0)) found.push(m[2])
    if (cfg.askTopics && cfg.askTopics.length) { var want = cfg.askTopics.filter(function (t) { return found.indexOf(t) >= 0 }); if (want.length) return want }
    if (!found.length) return []
    var k = hash(text) % found.length, out = [found[k]]
    if (found.length > 1 && hash(text + '#') % 2) out.push(found[(k + 1) % found.length])
    return out
  }
  function cannedAsk(text) {
    var tp = topicsFor(text)
    return {
      isChemistry: true,
      restated: 'Find how much heat is needed to warm 50.0 g of water from 20.0 °C to 40.0 °C.',
      unit: tp.length ? +tp[0].split('.')[0] : 0,
      topics: tp,
      steps: [
        { title: 'List what you know', work: 'm = 50.0 g, c = 4.18 J/(g·°C), ΔT = 40.0 °C − 20.0 °C = 20.0 °C' },
        { title: 'Use q = mcΔT', work: 'q = (50.0 g)(4.18 J/(g·°C))(20.0 °C) = 4180 J' },
        { title: 'Convert to kilojoules', work: '4180 J × (1 kJ / 1000 J) = 4.18 kJ' }
      ],
      final: 'q = 4.18 kJ',
      check: 'Heat went in and the temperature rose, so q is positive. The size is reasonable for 50 g of water.',
      mistakes: ['Using the final temperature instead of the change in temperature.', 'Forgetting to convert joules to kilojoules.'],
      tip: 'Write the units on every number; they show you when a conversion is missing.'
    }
  }
  function cannedText(text) {
    return 'Mock answer, step by step.\n\nStep 1. List what you know.\nStep 2. Pick the equation.\nStep 3. Substitute and solve.\n\nFinal answer: 4.18 kJ (prompt ' + (hash(text) % 1000) + ')'
  }
  function validInput(input) {
    if (typeof input === 'string') return !!input.trim()
    if (!Array.isArray(input) || !input.length) return false
    if (input[0].role !== 'user' || input[input.length - 1].role !== 'user') return false
    return input.every(function (t) { return t && (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string' && t.content.trim() })
  }
  function abortable(ms, signal, partial) {
    return new Promise(function (res, rej) {
      if (signal && signal.aborted) { rej(err('cancelled', 'The call was cancelled', partial() ? { text: partial() } : {})); return }
      var t = setTimeout(function () { if (signal) signal.removeEventListener('abort', on); res() }, ms)
      function on() { clearTimeout(t); rej(err('cancelled', 'The call was cancelled', partial() ? { text: partial() } : {})) }
      if (signal) signal.addEventListener('abort', on, { once: true })
    })
  }
  function sampleCall(kind, input, opts) {
    if (opts !== undefined && (opts === null || typeof opts !== 'object' || Array.isArray(opts) || Object.getPrototypeOf(opts) !== Object.prototype)) return Promise.reject(err('invalid_request', 'options must be a plain object'))
    opts = opts || {}
    var imgs = opts.images === undefined ? [] : opts.images instanceof Blob ? [opts.images] : Array.prototype.slice.call(opts.images || [])
    control.calls.push({ kind: kind, input: input, images: imgs.length, opts: Object.keys(opts), at: Date.now() })
    if (!validInput(input)) return Promise.reject(err('invalid_request', 'input must be a prompt string or turns that start and end on a user turn'))
    if (opts.signal !== undefined && !(opts.signal instanceof AbortSignal)) return Promise.reject(err('invalid_request', 'signal must be an AbortSignal (pass ctl.signal)'))
    if (opts.onText !== undefined && typeof opts.onText !== 'function') return Promise.reject(err('invalid_request', 'onText must be a function'))
    if (bytes(textOf(input)) > 262144) return Promise.reject(err('prompt_too_large', 'The input is over 256 KiB'))
    if (imgs.length) {
      if (!cfg.images) return Promise.reject(err('images_unavailable', 'This view cannot send images'))
      if (imgs.length > 4 || imgs.some(function (b) { return !(b instanceof Blob) || MEDIA.indexOf(b.type) < 0 || b.size > 20 * 1024 * 1024 })) return Promise.reject(err('image_rejected', 'An image was rejected'))
    }
    var text = textOf(input), shown = '', signal = opts.signal
    var f = takeFail('sample')
    if (f) return sleep(cfg.latency).then(function () { throw f })
    var b = cfg.sample
    if (b === 'not_granted') return sleep(cfg.latency).then(function () { throw err('not_granted', 'The viewer has not allowed this artifact to use Claude') })
    if (b === 'rate_limited') return sleep(cfg.latency).then(function () { throw err('rate_limited', 'Too many calls') })
    var answer = kind === 'json' ? (cfg.sampleJson !== null && cfg.sampleJson !== undefined ? JSON.stringify(cfg.sampleJson) : b === 'bad_json' ? 'Here is the answer, but not as JSON.' : JSON.stringify(cannedAsk(text))) : cannedText(text)
    var chunks = [answer.slice(0, Math.ceil(answer.length / 3)), answer.slice(Math.ceil(answer.length / 3), Math.ceil(2 * answer.length / 3)), answer.slice(Math.ceil(2 * answer.length / 3))].filter(Boolean)
    var p = abortable(b === 'slow' ? cfg.slowMs : cfg.latency * 2, signal, function () { return shown })
    chunks.forEach(function (c) {
      p = p.then(function () {
        shown += c
        if (opts.onText) try { opts.onText({ text: shown, delta: c }) } catch (e) { console.warn(e) }
        return abortable(cfg.latency, signal, function () { return shown })
      })
    })
    return p.then(function () {
      if (kind !== 'json') return { text: answer, truncated: false, modelTierApplied: opts.modelTier && opts.modelTier !== 'inherit' ? opts.modelTier : 'default' }
      try { return JSON.parse(answer) } catch (e) { throw err('invalid_json', 'The reply held no JSON value', { text: answer }) }
    })
  }
  var sample = function (input, opts) { return sampleCall('text', input, opts) }
  sample.json = function (input, opts) { return sampleCall('json', input, opts) }
  sample.limits = function () {
    var out = { maxPromptBytes: 262144, modelTiers: ['default', 'complex', 'quick'] }
    if (cfg.images) out.images = { maxCount: 4, maxInputBytes: 20 * 1024 * 1024, mediaTypes: MEDIA.slice() }
    return Promise.resolve(out)
  }
  Object.freeze(sample)

  // ---------- window.claude ----------
  function ns(name) {
    if (cfg.role === 'signedout') return name === 'user' ? user : null
    if (name === 'db') return cfg.db === 'none' ? null : db
    if (name === 'user') return user
    if (name === 'assets') return assets
    if (name === 'sample') return cfg.sample === 'none' ? null : sample
    return null
  }
  Object.defineProperty(window, 'claude', { value: Object.freeze({ use: function (name) { return new Promise(function (r) { setTimeout(function () { r(ns(name)) }, cfg.useDelay) }) } }), configurable: false, writable: false })
})()
