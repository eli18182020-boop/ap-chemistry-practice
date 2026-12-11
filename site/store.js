/* Saved progress. Three places, best first: the artifact database (private to each signed-in person, follows them
   across devices), this browser's localStorage, or memory only.

   Rules this file keeps:
   - Nothing is written before the first read has answered, so an empty or slow read cannot overwrite real progress.
   - The database is trusted only when every read answered for certain. A timeout, an error, or "nothing found" that
     came from a cache puts this visit in local mode; what it saves locally is merged in on the next visit.
   - In database mode a local copy exists only for a write that failed. It is merged on the next open and then removed. */
(function (g) {
  'use strict'
  var LS = 'apchem-final.'
  var mode = 'loading' // loading | db | local | memory
  var col = null, pending = {}, writing = {}, timers = {}, listeners = [], lastError = null, mem = {}
  var unsure = {} // documents opened with load() whose database read did not answer for certain: kept locally until a later load merges them

  function lsGet(k) { try { var v = g.localStorage.getItem(LS + k); return v ? JSON.parse(v) : null } catch (e) { return null } }
  function lsSet(k, v) { try { if (v === null) g.localStorage.removeItem(LS + k); else g.localStorage.setItem(LS + k, JSON.stringify(v)); return true } catch (e) { return false } }
  function lsOk() { try { g.localStorage.setItem(LS + 'probe', '1'); g.localStorage.removeItem(LS + 'probe'); return true } catch (e) { return false } }
  function notify() { listeners.forEach(function (f) { try { f(mode, lastError) } catch (e) {} }) }
  function withTimeout(p, ms) { return new Promise(function (res, rej) { var t = setTimeout(function () { rej(new Error('timeout')) }, ms); Promise.resolve(p).then(function (v) { clearTimeout(t); res(v) }, function (e) { clearTimeout(t); rej(e) }) }) }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms) }) }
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
      return Promise.resolve(user.id()).then(function (uid) {
        if (!uid) throw new Error('not signed in')
        var c = db.collection('data/users/' + uid)
        return Promise.all(names.map(function (n) { return getSure(c.doc(n), 2) })).then(function (snaps) { return { c: c, snaps: snaps } })
      })
    })
    return withTimeout(attempt, 10000).then(function (r) {
      if (mode !== 'loading') return { docs: docs, mode: mode, merged: [] } // the timeout already answered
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
    var p
    try { p = value === null ? col.doc(name).delete() : col.doc(name).set({ json: JSON.stringify(value), at: Date.now() }) } catch (e) { p = Promise.reject(e) }
    Promise.resolve(p).then(function () { lastError = null; lsSet(name, null) }, function (e) { lastError = e; lsSet(name, value); notify() }).then(function () {
      writing[name] = false
      if (name in pending) flush(name)
    })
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

  g.Store = { open: open, save: save, read: read, load: load, flushAll: flushAll, mode: function () { return mode }, error: function () { return lastError }, onChange: function (f) { listeners.push(f) } }
})(typeof window !== 'undefined' ? window : globalThis)
