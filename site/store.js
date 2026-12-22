/* Saved progress. Three places, best first: the artifact database (private to each signed-in person, follows them
   across devices), this browser's localStorage, or memory only.

   Rules this file keeps:
   - Nothing is written before the first read has answered, so an empty or slow read cannot overwrite real progress.
   - The database is trusted only when every read answered for certain. A timeout, an error, or "nothing found" that
     came from a cache puts this visit in local mode; what it saves locally is merged in on the next visit.
   - In database mode a local copy exists only for a write that failed. It is merged on the next open and then removed.
   - A viewer who may not write (the platform says user.can('data.write') is false: Viewers, Commenters and outside visitors)
     uses this browser from the start. When the platform does not say (null) and a well-formed database write is refused
     (code invalid_argument), the rest of the visit switches to this browser: everything saved so far is copied there and
     listeners are told (the footer changes). Either way the database copy is never overwritten, and a later visit with
     write access merges the browser copy in, as for a failed write. Owners and Editors keep database mode: can true, or
     isOwner()/canEdit() true when can is not told (outside Editors are usually not told), so a refusal is only reported. */
(function (g) {
  'use strict'
  var LS = 'apchem-final.'
  var mode = 'loading' // loading | db | local | memory
  var col = null, pending = {}, writing = {}, timers = {}, listeners = [], lastError = null, mem = {}
  var unsure = {} // documents opened with load() whose database read did not answer for certain: kept locally until a later load merges them
  var canWrite = null // what user.can('data.write') said: true | false | null (not told)
  var readOnly = false // true when this visit uses the browser because the viewer may not write to the database
  var MAX_BODY = 240000 // a stored document larger than this (in UTF-8 bytes) may be refused for its size, so its refusal says nothing about access

  function lsGet(k) { try { var v = g.localStorage.getItem(LS + k); return v ? JSON.parse(v) : null } catch (e) { return null } }
  function lsSet(k, v) { try { if (v === null) g.localStorage.removeItem(LS + k); else g.localStorage.setItem(LS + k, JSON.stringify(v)); return true } catch (e) { return false } }
  function lsOk() { try { g.localStorage.setItem(LS + 'probe', '1'); g.localStorage.removeItem(LS + 'probe'); return true } catch (e) { return false } }
  function notify() { listeners.forEach(function (f) { try { f(mode, lastError) } catch (e) {} }) }
  function withTimeout(p, ms) { return new Promise(function (res, rej) { var t = setTimeout(function () { rej(new Error('timeout')) }, ms); Promise.resolve(p).then(function (v) { clearTimeout(t); res(v) }, function (e) { clearTimeout(t); rej(e) }) }) }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms) }) }
  /** One user read as true, false or null (no such method, another answer, or an error). */
  function askUser(user, m, arg) {
    try {
      if (!user || typeof user[m] !== 'function') return Promise.resolve(null)
      return Promise.resolve(user[m](arg)).then(function (v) { return v === true ? true : v === false ? false : null }, function () { return null })
    } catch (e) { return Promise.resolve(null) }
  }
  /** user.can('data.write') as true, false or null (not told). When it is not told, the owner and Editors (isOwner() or canEdit()
      true) count as true: they hold every level this page writes at, so a refused write is never a sign of view-only access for them. */
  function askCan(user) {
    return askUser(user, 'can', 'data.write').then(function (can) {
      if (can !== null) return can
      return Promise.all([askUser(user, 'isOwner'), askUser(user, 'canEdit')]).then(function (r) { return r[0] === true || r[1] === true ? true : null })
    })
  }
  /** Bytes of a string in UTF-8 (the platform's size limit counts bytes, not characters). */
  function utf8Len(s) {
    var n = 0, c
    for (var i = 0; i < s.length; i++) {
      c = s.charCodeAt(i)
      if (c < 0x80) n += 1
      else if (c < 0x800) n += 2
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) { n += 4; i++ }
      else n += 3
    }
    return n
  }
  function parse(snap) { var d = snap.data(); return d && typeof d.json === 'string' ? JSON.parse(d.json) : null }
  /** A read is certain when the document was found, or when "not found" did not come from a cache. */
  function certain(snap) { return snap.exists || !(snap.metadata && snap.metadata.fromCache) }
  function getSure(ref, tries) {
    return ref.get().then(function (snap) {
      if (certain(snap)) return snap
      if (tries <= 0) throw new Error('only a cached answer')
      return wait(900).then(function () { return getSure(ref, tries - 1) })
    })
  }

  /** Reads the named documents. opts.merge(name, stored, local) combines a stored value with a local one that was
      never synced. Resolves { docs: {name: value|null}, mode, merged: [names] }. Never rejects. */
  function open(names, opts) {
    opts = opts || {}
    var docs = {}, hasLs = lsOk(), local = {}
    names.forEach(function (n) { local[n] = hasLs ? lsGet(n) : null })
    function useLocal() {
      mode = hasLs ? 'local' : 'memory'
      names.forEach(function (n) { docs[n] = local[n] })
      notify()
      return { docs: docs, mode: mode, merged: [] }
    }
    if (!g.claude || typeof g.claude.use !== 'function') return Promise.resolve(useLocal())
    var attempt = Promise.all([g.claude.use('db'), g.claude.use('user')]).then(function (ns) {
      var db = ns[0], user = ns[1]
      if (!db || !user) throw new Error('no database in this view')
      return Promise.all([user.id(), askCan(user)]).then(function (r) {
        var uid = r[0]
        canWrite = r[1]
        if (!uid) throw new Error('not signed in')
        if (canWrite === false) return { readOnly: true } // view-only: progress lives in this browser from the start
        var c = db.collection('data/users/' + uid)
        return Promise.all(names.map(function (n) { return getSure(c.doc(n), 2) })).then(function (snaps) { return { c: c, snaps: snaps } })
      })
    })
    return withTimeout(attempt, 10000).then(function (r) {
      if (mode !== 'loading') return { docs: docs, mode: mode, merged: [] } // the timeout already answered
      if (r.readOnly) { readOnly = true; lastError = null; return useLocal() }
      var merged = []
      r.snaps.forEach(function (snap, i) {
        var n = names[i], stored = snap.exists ? parse(snap) : null, loc = local[n]
        if (loc !== null && loc !== undefined) { // left over from a visit that could not reach the database
          docs[n] = opts.merge ? opts.merge(n, stored, loc) : (stored === null ? loc : stored)
          merged.push(n)
        } else docs[n] = stored
      })
      col = r.c
      mode = 'db'
      merged.forEach(function (n) { save(n, docs[n]) }) // on success the local copy is removed
      notify()
      return { docs: docs, mode: mode, merged: merged }
    }).catch(function (e) { col = null; lastError = e; return mode === 'loading' ? useLocal() : { docs: docs, mode: mode, merged: [] } })
  }

  // Documents are stored as one JSON string so that nested answer maps and arrays round-trip exactly.
  function flush(name) {
    if (writing[name] || !(name in pending)) return
    var value = pending[name]
    delete pending[name]
    if (mode === 'local') { if (!lsSet(name, value) && value !== null) { lastError = new Error('This browser could not save (storage is full or blocked).'); notify() } return }
    if (mode !== 'db' || !col) return
    if (unsure[name] && value !== null) { lsSet(name, value); return } // never overwrite a database copy that could not be read (deleting is still allowed)
    writing[name] = true
    var p, body = value === null ? '' : JSON.stringify(value), doc = value === null ? null : { json: body, at: Date.now() }
    var size = doc ? utf8Len(JSON.stringify(doc)) : 0 // what the platform measures: the stored document (quotes escaped) in bytes
    try { p = value === null ? col.doc(name).delete() : col.doc(name).set(doc) } catch (e) { p = Promise.reject(e) }
    Promise.resolve(p).then(function () {
      if (mode === 'db') { lastError = null; lsSet(name, null) } else lsSet(name, name in mem ? mem[name] : value) // switched to this browser meanwhile: keep the browser copy current
    }, function (e) {
      if (mode === 'db' && canWrite === null && e && e.code === 'invalid_argument' && size <= MAX_BODY) { toBrowser(); return } // refused: this viewer may not write
      if (mode !== 'db') { lsSet(name, name in mem ? mem[name] : value); return }
      lastError = e; lsSet(name, value); notify()
    }).then(function () {
      writing[name] = false
      if (name in pending) flush(name)
    })
  }
  /** The database refused a well-formed write while the platform had not said whether this viewer may write: the rest of the
      visit saves in this browser. Everything saved this visit is copied there now (the database copy is left as it was). */
  function toBrowser() {
    if (mode !== 'db') return
    var hasLs = lsOk()
    readOnly = true
    canWrite = false
    mode = hasLs ? 'local' : 'memory'
    col = null
    lastError = null
    unsure = {}
    Object.keys(timers).forEach(function (n) { clearTimeout(timers[n]) })
    pending = {}
    if (hasLs) Object.keys(mem).forEach(function (n) { lsSet(n, mem[n]) })
    notify()
  }
  /** Saves a document (null deletes it). delay: milliseconds to wait for further changes first. */
  function save(name, value, delay) {
    mem[name] = value
    if (mode === 'loading' || mode === 'memory') return
    pending[name] = value
    clearTimeout(timers[name])
    if (delay) timers[name] = setTimeout(function () { flush(name) }, delay)
    else flush(name)
  }
  function flushAll() { Object.keys(pending).forEach(function (n) { clearTimeout(timers[n]); flush(n) }) }
  /** Reads one more document on demand (a past attempt). Resolves null when missing or unreadable. */
  function read(name) {
    if (name in mem && mem[name] !== null) return Promise.resolve(mem[name])
    if (mode === 'local') return Promise.resolve(lsGet(name))
    if (mode !== 'db' || !col) return Promise.resolve(null)
    return withTimeout(col.doc(name).get(), 10000).then(function (snap) { return snap.exists ? parse(snap) : lsGet(name) }).catch(function () { return lsGet(name) })
  }
  /** Like read(), but says whether the answer is certain: { value, sure }. sure is false when the database could not be read
      (an error, a timeout, or "not found" from a cache only): then a missing value does not mean the document is absent.
      A backup needs this: a document left out of it because its read failed would be erased when the backup is restored.
      Never rejects; changes nothing. */
  function readSure(name) {
    if (name in mem && mem[name] !== null && !unsure[name]) return Promise.resolve({ value: mem[name], sure: true })
    if (mode === 'local') return Promise.resolve({ value: lsGet(name), sure: true })
    if (mode === 'memory') return Promise.resolve({ value: name in mem ? mem[name] : null, sure: true })
    if (mode !== 'db' || !col) return Promise.resolve({ value: null, sure: false })
    return withTimeout(getSure(col.doc(name), 2), 10000).then(function (snap) {
      return { value: snap.exists ? parse(snap) : lsGet(name), sure: true }
    }, function () { return { value: name in mem && mem[name] !== null ? mem[name] : lsGet(name), sure: false } })
  }
  /** What is saved now, past this page's own copy: another browser tab or device may have saved since it was read. Resolves
      { value (or null), sure }; sure is false when this place has nothing to look at or the read did not answer. Changes nothing, never rejects. */
  function fresh(name) {
    if (mode === 'local') return Promise.resolve({ value: lsGet(name), sure: true })
    if (mode !== 'db' || !col || unsure[name]) return Promise.resolve({ value: null, sure: false })
    return withTimeout(getSure(col.doc(name), 0), 10000).then(function (snap) { return { value: snap.exists ? parse(snap) : null, sure: true } })
      .catch(function () { return { value: null, sure: false } })
  }
  /** Opens one more document on demand that the page will keep saving (free-response work), with the same rules as open():
      a database read is trusted only when it answers for certain; a copy left in this browser by a failed write or an earlier
      uncertain read is merged in with opts.merge(name, stored, local) and synced. When the read is not certain, later saves of
      this document stay in this browser (they never overwrite the database copy) until a later load() merges them.
      Resolves { value (or null), sure }. Never rejects. */
  function load(name, opts) {
    opts = opts || {}
    if (name in mem && mem[name] !== null && !unsure[name]) return Promise.resolve({ value: mem[name], sure: true })
    if (mode === 'local') { var lv = lsGet(name); if (lv !== null) mem[name] = lv; return Promise.resolve({ value: lv, sure: true }) }
    if (mode === 'memory') return Promise.resolve({ value: name in mem ? mem[name] : null, sure: true })
    if (mode !== 'db' || !col) return Promise.resolve({ value: null, sure: false })
    return withTimeout(getSure(col.doc(name), 2), 10000).then(function (snap) {
      var stored = snap.exists ? parse(snap) : null, loc = lsGet(name), v = stored
      var current = name in mem && mem[name] !== null ? mem[name] : null // saved this visit while the database could not be read
      delete unsure[name]
      if (current !== null) loc = loc === null ? current : (opts.merge ? opts.merge(name, loc, current) : current)
      if (loc !== null) { v = stored === null ? loc : opts.merge ? opts.merge(name, stored, loc) : stored; save(name, v) } // on success the local copy is removed
      else mem[name] = v
      return { value: v, sure: true }
    }).catch(function (e) {
      unsure[name] = true; lastError = e; notify()
      var loc = name in mem && mem[name] !== null ? mem[name] : lsGet(name)
      if (loc !== null) mem[name] = loc
      return { value: loc, sure: false }
    })
  }

  /** Resolves once no save is waiting or being written (true), or after ms (default 10 s) with saves still busy (false). Call
      flushAll() first: a delayed save counts as waiting. Used before a reload that must not lose a write (restoring a backup). */
  function idle(ms) {
    var until = Date.now() + (ms || 10000)
    return new Promise(function (res) {
      (function check() {
        var busy = Object.keys(pending).length > 0 || Object.keys(writing).some(function (n) { return writing[n] })
        if (!busy || Date.now() > until) res(!busy); else setTimeout(check, 80)
      })()
    })
  }

  /** mode(): 'loading' | 'db' | 'local' | 'memory'. readOnly(): true when this visit saves in the browser because the viewer may
      not write to the database. canWrite(): what the platform said about writing (true | false | null = not told; false after a refusal).
      onChange(fn): fn(mode, lastError) after the mode changes or a save fails. */
  g.Store = { open: open, save: save, read: read, readSure: readSure, fresh: fresh, load: load, flushAll: flushAll, idle: idle, mode: function () { return mode }, error: function () { return lastError }, onChange: function (f) { listeners.push(f) },
    readOnly: function () { return readOnly }, canWrite: function () { return canWrite } }
})(typeof window !== 'undefined' ? window : globalThis)
