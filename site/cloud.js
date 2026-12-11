/* Cloud (window.App.Cloud): the platform features shared by the Ask Claude and Teacher format tabs: who is viewing and what they
   may do, saved shared data (db), photo uploads (assets), names (user) and Claude (sample). Loaded after store.js and before ui.js;
   it needs no other module. Without window.claude (a local copy, the tests) everything still works: ready() reports reason
   'no-claude' and nothing is sent anywhere.

   Data model (rules in tools/capabilities.json, enforced by the platform):
     teacher/<uid>               index doc { v: 1, n, updated }      (written by its person; lets the owner's listing find them)
     teacher/<uid>/items/<id>    one Teacher format submission       (its person and the owner read it; nobody else)
     review/<uid>/items/<itemId> { v: 1, status, at, note? }         (written only by the owner; its person and the owner read it)
     asks/<uid>                  index doc { v: 1, n, updated }
     asks/<uid>/items/<id>       one Ask Claude question and answer  (its person and the owner read it; nobody else)
     data/users/<uid>/...        each person's private progress (site/store.js)
   Store ids only (never names, never an upload's url); render a photo from "/_blob/" + id (Cloud.blobUrl).

   API (the tabs rely on these names and shapes):
   Cloud.ready() → Promise<info>, resolved once and memoized, never rejects. info = {
       db, user, assets, sample  the namespaces from claude.use(...), or null
       uid                       user.id(), or null
       isOwner, canEdit          user.isOwner(), user.canEdit(). Owner-only tools check isOwner: friends invited as Editors have canEdit too.
       canWrite                  user.can('data.write'): true | false | null (not told). true when not told for the owner or an Editor
                                 (isOwner or canEdit). false when there is no db or no uid. For anyone else, turns false for the rest of
                                 the visit after a refused write (see markReadOnly).
       canUpload                 claude.use('assets') gave a namespace (the owner, Editors, Contributors) and uid is set
       images                    sample.limits() reports images: photos can be sent to Claude
       imageLimits               that limits().images object ({ maxCount, maxInputBytes, mediaTypes }), or null
       signedIn                  !!uid
       reason                    '' | 'no-claude' (no window.claude) | 'signed-out' | 'view-only' | 'no-db' (this view has no saved data)
     }
     Every claude.use() and every call made here is time-limited to about 10 s (a call that does not answer counts as null/false).
     The object is shared: treat it as read-only. Only canWrite (and reason, which becomes 'view-only') ever change, with a 'change' event.
   Cloud.info() → that object once ready() has resolved, else null.
   Cloud.mayWrite() → true when this viewer can try to write their own teacher/<uid> and asks/<uid> documents now (db, uid, canWrite not false).
   Cloud.on('change', fn) / Cloud.off('change', fn) → fn(info) after canWrite turns false.
   Cloud.markReadOnly() → canWrite = false for the rest of the visit (reason 'view-only' unless another is set) and emits 'change' once.
       Does nothing for the owner or an Editor. Cloud.save/remove call it themselves when a well-formed write to the viewer's own subtree
       is refused (code invalid_argument) while canWrite was null; so does a refusal seen by the progress Store (site/store.js). A refusal
       while canWrite is true (or for the owner or an Editor) is reported as code invalid_argument and changes nothing.
   Cloud.save(path, body) → Promise<void>: set() of a whole document. One write at a time per document (queued per path), 20 s time
       limit, 'unavailable' retried once after a short random delay, nothing else retried. Rejects { code, message, raw, kind: 'db' }
       where message is a sentence to show; a refused write to the viewer's own subtree while canWrite is null rejects code 'read_only'.
       Bodies must be plain objects under 240 KB in UTF-8 (code 'too_long' otherwise). Never call it on load or from a snapshot callback.
   Cloud.remove(path) → Promise<void>: delete(), same queue and errors.
   Cloud.read(path) → Promise<{ exists, data (a copy, or null), fromCache }>, 10 s time limit; rejects { code, message, raw }.
   Cloud.listen(ref | query, { next(snap), error(err), slow() }) → unsubscribe(). onSnapshot with the platform's loading rules: slow()
       fires once when neither a fromCache:false snapshot nor an error arrives within 10 s; error(err) gets { code, message, raw } and
       ends the listener. At most 60 listeners at once in this page (the platform allows 64); past that error() gets
       'resource_exhausted'. Subscribe once per view, not in render, and call unsubscribe() in the view's cleanup.
   Cloud.touchIndex(prefix, n) → Promise<void>: writes <prefix>/<uid> = { v: 1, n, updated: now } (n = how many items the caller now
       has), so the owner's listing of <prefix> finds this person. Call it after an item is added or removed, never on load.
   Cloud.names(ids) → Promise<{ id: name }> through user.profiles: an unresolved name gives 'Someone', the viewer's own id gives 'You'.
       Resolved names are cached for the visit. Never rejects. Set names with textContent.
   Cloud.prepImage(file, { maxEdge: 1600, quality: 0.85 }) → Promise<{ blob (image/jpeg), w, h, type: 'image/jpeg', size, previewUrl }>:
       decodes the photo in the browser, scales it so the long edge is at most maxEdge, draws it on white and re-encodes it as JPEG,
       which also drops EXIF and GPS data. Rejects { code: 'not_image' | 'too_big' (over 25 MB) | 'heic' | 'decode', message }.
       Call Cloud.revoke(previewUrl) when the preview leaves the screen.
   Cloud.revoke(url) → releases an object URL made by prepImage (safe to call twice, or with anything else).
   Cloud.upload(prep | blob) → Promise<{ id, w, h, type }> (store exactly this in a photos array). Photos only (JPEG, PNG, WebP or GIF;
       anything else rejects 'not_image' before it is sent); sends the true content type;
       45 s time limit; 'store_unavailable' retried once, nothing else. Rejects { code, message, raw, kind: 'assets' }; for
       unsupported_type the message is the platform's own, as it is. Viewers below the upload level get code 'no_assets'.
   Cloud.newId() → a sortable id: the time in base 36 (9 characters) then 6 random base-36 characters (letters and digits only).
   Cloud.isId(id) → true for an id that is safe as a path segment and in a URL (letters, digits, _ - . ~; 4 to 128 long; not starting with '.').
   Cloud.blobUrl(id) → '/_blob/' + id for a safe id, else '' (show a placeholder).
   Cloud.errorText(err, kind?) → a short sentence for any db, assets or sample error code, for Cloud's own codes and for unknown ones.
       kind ('db' | 'assets' | 'sample') picks the meaning of codes they share (invalid_request, rate_limited, ...); errors made by
       Cloud carry their kind.
   Cloud.who() → one plain sentence on what this viewer can do here, for the tabs' notices ('' before ready() resolves).
   Cloud.itemHash(view, id, uid?) → the hash (without '#') of one item: view + '-' + id, or for someone else's item (the owner looking
       at a friend's) view + '-' + hex(uid) + '-' + id, because hash routes may hold only letters, digits and hyphens.
   Cloud.parseItem(text) → { id } or { uid, id } for the text after 'ask-' or 'teacher-' (the hex form above, or <uid>~<id>), else null.
   Cloud.withTimeout(promise, ms, code?) → that promise, or a rejection { code: code || 'timeout', message } after ms.
   Cloud.T → the time limits in ms ({ use, call, write, upload, slow }); tests may shorten them before the first ready(). */
(function (g) {
  'use strict'
  var App = g.App = g.App || {}
  var T = { use: 10000, call: 10000, write: 20000, upload: 45000, slow: 10000, image: 30000 }
  var MAX_FILE = 25 * 1024 * 1024, MAX_BODY = 240000, MAX_LISTEN = 60, PHOTO_TYPE = /^image\/(jpeg|png|webp|gif)$/
  var readyP = null, info = null, roPending = false, handlers = {}, chains = {}, active = 0, nameCache = {}, urls = {}
  var dims = typeof WeakMap === 'function' ? new WeakMap() : null

  function noop() {}
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms) }) }
  function emit(ev, data) { (handlers[ev] || []).slice().forEach(function (fn) { try { fn(data) } catch (e) { if (g.console) console.error(e) } }) }
  function withTimeout(p, ms, code) {
    return new Promise(function (res, rej) {
      var t = setTimeout(function () { rej({ code: code || 'timeout', message: errorText(code || 'timeout') }) }, ms)
      Promise.resolve(p).then(function (v) { clearTimeout(t); res(v) }, function (e) { clearTimeout(t); rej(e) })
    })
  }
  function hasClaude() { return !!(g.claude && typeof g.claude.use === 'function') }

  // ---------- error text ----------
  var OWN = {
    timeout: 'This is taking too long. Check your connection, then try again.',
    read_only: 'Your access to this page is view-only, so this cannot be saved.',
    no_db: 'Saved data is not available in this view.',
    signed_out: 'Sign in to Claude to save here.',
    no_claude: 'This works only when the page is open in Claude.',
    no_assets: 'Uploading photos is not available for you on this page.',
    no_sample: 'Claude is not available in this view.',
    not_image: 'That file is not a photo. Choose a JPEG or PNG picture.',
    too_big: 'That photo is over 25 MB. Choose a smaller one, or take a screenshot of it.',
    heic: 'This browser cannot open HEIC photos. Take a screenshot of the photo, or save it as a JPEG, then try again.',
    decode: 'That photo could not be opened. Try a screenshot or a JPEG instead.',
    too_long: 'That is too long to save. Shorten it, then try again.',
    bad_path: 'That could not be saved because of a problem in the page. Reload the page, then try again.',
    bad_body: 'That could not be saved because of a problem in the page. Reload the page, then try again.'
  }
  var DB = {
    invalid_argument: 'This could not be saved. Your access may be view-only, or it may be too long.',
    resource_exhausted: 'Too many requests at once. Wait a minute, then try again.',
    quota_exceeded: 'The page\'s storage is full, so nothing new can be saved. Tell the page owner.',
    unavailable: 'The connection dropped for a moment. Try again.',
    revoked: 'This page lost its connection to saved data. Reload the page to try again.',
    not_granted: 'Saved data is not available in this view.',
    capability_disabled: 'Saved data is not available in this view.',
    capability_removed: 'Saved data is not available in this view.',
    transform_error: 'That could not be saved. Try again.',
    queue_overflow: 'Too many requests at once. Reload the page, then try again.'
  }
  var ASSETS = {
    invalid_request: 'That photo could not be uploaded. Try a different one.',
    too_large: 'That photo is too big to upload. Try a smaller one.',
    unsupported_type: 'That kind of file cannot be uploaded. Use a JPEG or PNG photo.',
    quota_or_state: 'The page has no room for more photos right now. Tell the page owner.',
    not_uploader: 'You can only delete photos you uploaded.',
    rate_limited: 'Too many uploads at once. Wait a minute, then try again.',
    upstream_auth: 'Your sign-in needs refreshing. Reload the page, then try again.',
    capability_disabled: 'Uploading photos is not available in this view.',
    capability_removed: 'Uploading photos is not available in this view.',
    not_granted: 'Uploading photos is not available in this view.',
    store_unavailable: 'Photo storage is busy right now. Try again in a moment.',
    upstream_error: 'The upload did not go through. Try again.',
    transform_error: 'The upload did not go through. Try again.'
  }
  var SAMPLE = {
    invalid_request: 'Claude could not take that request. Try asking in a different way.',
    prompt_too_large: 'That is too long to send to Claude. Shorten it, then try again.',
    images_unavailable: 'Photos cannot be sent to Claude in this view. Type the question instead.',
    tools_unavailable: 'That Claude feature is not available in this view.',
    image_rejected: 'Claude could not use that photo. Try a clearer or smaller JPEG or PNG.',
    cancelled: 'Stopped.',
    not_granted: 'Claude is not turned on for this page in your account, so this feature is off.',
    session_expired: 'Your Claude sign-in has expired. Sign in again, then try again.',
    sampling_disabled: 'Claude is not available for your account.',
    not_declared: 'This page can no longer ask Claude.',
    rate_limited: 'Claude is busy right now. Wait a minute, then try again.',
    refused: 'Claude would not answer that. Try asking in a different way.',
    empty_completion: 'Claude did not write an answer. Try a shorter or simpler question.',
    invalid_json: 'Claude\'s answer came back in the wrong shape. Try again.',
    upstream_error: 'Claude could not finish because of a connection problem. Try again.', // before or during the answer, and unknown codes
    capability_disabled: 'Claude is not available in this view.',
    capability_removed: 'Claude is not available in this view.',
    transform_error: 'That could not be sent to Claude. Try again.',
    queue_overflow: 'Too many requests at once. Reload the page, then try again.'
  }
  var SHARED = { // codes more than one capability uses, when the caller did not say which
    invalid_request: 'That did not work. Check what you entered, then try again.',
    rate_limited: 'Too many requests right now. Wait a minute, then try again.',
    not_granted: 'That is not available in this view.',
    capability_disabled: 'That is not available in this view.',
    capability_removed: 'That is not available in this view.',
    transform_error: 'That did not work. Try again.',
    upstream_error: 'Something went wrong on the way. Try again.',
    queue_overflow: 'Too many requests at once. Reload the page, then try again.'
  }
  var KIND = { db: DB, assets: ASSETS, sample: SAMPLE }
  var UNKNOWN = { db: DB.unavailable, assets: ASSETS.upstream_error, sample: SAMPLE.upstream_error }
  /** A short sentence for an error ({code, message, reason?, kind?}) or a bare code. */
  function errorText(e, kind) {
    var code = typeof e === 'string' ? e : e && typeof e === 'object' ? e.code : ''
    kind = kind || (e && typeof e === 'object' && e.kind) || ''
    if (code === 'unsupported_type' && e && typeof e === 'object' && typeof e.message === 'string' && e.message) return e.message // the platform's words, as they are
    if (code === 'rate_limited' && e && typeof e === 'object' && e.reason === 'usage_limit') return 'You have reached your Claude usage limit. Try again later.'
    if (code && OWN[code]) return OWN[code]
    if (kind && KIND[kind]) return KIND[kind][code] || UNKNOWN[kind]
    if (code && SHARED[code]) return SHARED[code]
    if (code && (DB[code] || SAMPLE[code] || ASSETS[code])) return DB[code] || SAMPLE[code] || ASSETS[code]
    return 'Something went wrong. Try again.'
  }
  /** Cloud's rejection shape: { code, message (a sentence to show), raw (the platform's error), kind }. */
  function fail(code, raw, kind) {
    var e = { code: code, raw: raw || null, kind: kind || '' }
    e.message = code === 'unsupported_type' && raw && typeof raw.message === 'string' && raw.message ? raw.message : errorText(code === 'rate_limited' && raw ? raw : code, kind)
    return e
  }
  function wrap(e, kind) { return e && typeof e === 'object' && 'raw' in e && 'kind' in e ? e : fail(e && e.code ? String(e.code) : (kind === 'db' ? 'unavailable' : 'upstream_error'), e, kind) }

  // ---------- who is viewing ----------
  function blank(reason) {
    return { db: null, user: null, assets: null, sample: null, uid: null, isOwner: false, canEdit: false, canWrite: reason === 'no-claude' ? null : false,
      canUpload: false, images: false, imageLimits: null, signedIn: false, reason: reason }
  }
  function use(name) { return withTimeout(Promise.resolve().then(function () { return g.claude.use(name) }), T.use).then(function (v) { return v || null }, function () { return null }) }
  function call(fn) { return withTimeout(Promise.resolve().then(fn), T.call).then(null, function () { return null }) }
  function build() {
    if (!hasClaude()) return Promise.resolve(blank('no-claude'))
    return Promise.all([use('db'), use('user'), use('assets'), use('sample')]).then(function (ns) {
      var db = ns[0], user = ns[1], assets = ns[2], sample = ns[3]
      function ask(m, arg) { return user && typeof user[m] === 'function' ? call(function () { return user[m](arg) }) : Promise.resolve(null) }
      return Promise.all([ask('id'), ask('isOwner'), ask('canEdit'), ask('can', 'data.write'),
        sample && typeof sample.limits === 'function' ? call(function () { return sample.limits() }) : Promise.resolve(null)]).then(function (r) {
        var uid = typeof r[0] === 'string' && r[0] ? r[0] : null, lim = r[4] && typeof r[4] === 'object' ? r[4] : null
        var can = r[3] === true ? true : r[3] === false ? false : null
        var trusted = r[1] === true || r[2] === true // the owner and Editors hold every level the tabs write at (outside Editors are usually not told)
        if (can === null && trusted) can = true
        if (!db || !uid) can = false
        if (!trusted && g.Store && g.Store.readOnly && g.Store.readOnly()) can = false // the progress Store already saw a refused write
        if (!trusted && roPending) can = false
        var reason = !db && !user ? 'no-db' : !uid ? (user ? 'signed-out' : 'no-db') : !db ? 'no-db' : can === false ? 'view-only' : ''
        return { db: db, user: user, assets: assets, sample: typeof sample === 'function' ? sample : null, uid: uid, isOwner: r[1] === true, canEdit: r[2] === true,
          canWrite: can, canUpload: !!assets && !!uid, images: !!(lim && lim.images), imageLimits: lim && lim.images ? lim.images : null, signedIn: !!uid, reason: reason }
      })
    })
  }
  function ready() {
    if (!readyP) readyP = build().then(null, function () { return blank('no-db') }).then(function (i) { info = i; return i })
    return readyP
  }
  function markReadOnly() {
    if (!info) { roPending = true; return }
    if (info.canWrite === false || info.isOwner || info.canEdit) return // the owner and Editors are never view-only: their refusals are reported as errors
    info.canWrite = false
    if (!info.reason) info.reason = 'view-only'
    emit('change', info)
  }
  function mayWrite() { return !!(info && info.db && info.uid && info.canWrite !== false) }
  function who() {
    var i = info
    if (!i) return ''
    if (i.reason === 'no-claude') return 'Open this page in Claude to use this tab. Here you can only see how it works.'
    if (i.reason === 'signed-out') return 'Sign in to Claude to use this tab.'
    if (i.reason === 'no-db') return 'This view cannot reach the page\'s saved data, so nothing can be sent or seen here.'
    if (i.isOwner) return 'You own this page. You can see everything your friends send here.'
    if (i.canWrite === false) return 'Your access to this page is view-only.' + (i.sample ? ' You can still ask Claude, and your questions stay on this device.' : '') +
      ' Photos can be sent to the page owner another way, like by text.'
    if (i.canUpload) return 'You can send questions and photos. Only you and the page owner can see what you send.'
    return 'You can send questions, but this view cannot upload photos. Only you and the page owner can see what you send.'
  }

  // ---------- ids and addresses ----------
  var SEG = /^[A-Za-z0-9_\-.~:@+]{1,200}$/, SAFE_ID = /^[A-Za-z0-9_\-~][A-Za-z0-9_\-.~]{3,127}$/, ITEM = /^[A-Za-z0-9]{4,40}$/
  function newId() {
    var t = Date.now().toString(36), r = ''
    while (t.length < 9) t = '0' + t
    for (var i = 0; i < 6; i++) r += Math.floor(Math.random() * 36).toString(36)
    return t + r
  }
  function isId(id) { return typeof id === 'string' && SAFE_ID.test(id) }
  function blobUrl(id) { return isId(id) ? '/_blob/' + id : '' }
  function isSeg(s) { return typeof s === 'string' && SEG.test(s) && s !== '.' && s !== '..' }
  function hex(s) { var o = ''; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i) & 255; o += (c < 16 ? '0' : '') + c.toString(16) } return o }
  function unhex(x) { var o = ''; for (var i = 0; i < x.length; i += 2) o += String.fromCharCode(parseInt(x.slice(i, i + 2), 16)); return o }
  function itemHash(view, id, uid) { return view + '-' + (uid && isSeg(uid) ? hex(uid) + '-' : '') + id }
  function parseItem(text) {
    var s = String(text == null ? '' : text), m
    if (ITEM.test(s)) return { id: s }
    m = /^((?:[0-9a-f]{2}){1,200})-([A-Za-z0-9]{4,40})$/.exec(s)
    if (m) { var u = unhex(m[1]); return isSeg(u) ? { uid: u, id: m[2] } : null }
    m = /^([^~]{1,200})~([A-Za-z0-9]{4,40})$/.exec(s)
    if (m && isSeg(m[1])) return { uid: m[1], id: m[2] }
    return null
  }

  // ---------- saved shared data ----------
  function ownPath(path, uid) {
    var p = String(path).split('/')
    return !!uid && (((p[0] === 'teacher' || p[0] === 'asks') && p[1] === uid) || (p[0] === 'data' && p[1] === 'users' && p[2] === uid))
  }
  function utf8Len(s) { var n = 0, c; for (var k = 0; k < s.length; k++) { c = s.charCodeAt(k); n += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c <= 0xdbff && k + 1 < s.length ? (k++, 4) : 3 } return n }
  function plainObject(v) { // {} or Object.create(null), from any window
    if (!v || typeof v !== 'object' || Array.isArray(v) || Object.prototype.toString.call(v) !== '[object Object]') return false
    var p = Object.getPrototypeOf(v)
    return p === null || Object.getPrototypeOf(p) === null
  }
  /** Runs one write on the document at path, after any write to it that is still going. */
  function queue(path, body, op) {
    return ready().then(function (i) {
      if (!i.db) throw fail('no_db', null, 'db')
      if (!i.uid) throw fail('signed_out', null, 'db')
      if (i.canWrite === false) throw fail('read_only', null, 'db')
      var size = 0
      if (body !== null) {
        if (!plainObject(body)) throw fail('bad_body', null, 'db')
        try { size = utf8Len(JSON.stringify(body)) } catch (e) { throw fail('bad_body', e, 'db') }
        if (size > MAX_BODY) throw fail('too_long', null, 'db')
      }
      var ref
      try { ref = i.db.doc(path) } catch (e) { throw fail('bad_path', e, 'db') }
      function attempt(left) {
        return withTimeout(Promise.resolve().then(function () { return op(ref) }), T.write).then(function () {}, function (e) {
          var code = e && e.code ? String(e.code) : 'unavailable'
          if (code === 'unavailable' && left > 0) return wait(400 + Math.floor(Math.random() * 800)).then(function () { return attempt(left - 1) })
          // a refusal says "view-only" only when the platform did not tell (canWrite null) and the viewer is neither the owner nor an Editor
          if (code === 'invalid_argument' && ownPath(path, i.uid) && i.canWrite === null && !i.isOwner && !i.canEdit) { markReadOnly(); throw fail('read_only', e, 'db') }
          throw fail(code, e, 'db')
        })
      }
      var p = (chains[path] || Promise.resolve()).then(function () { return attempt(1) })
      chains[path] = p.then(noop, noop)
      return p
    })
  }
  function save(path, body) { return queue(path, body, function (ref) { return ref.set(body) }) }
  function remove(path) { return queue(path, null, function (ref) { return ref.delete() }) }
  function read(path) {
    return ready().then(function (i) {
      if (!i.db) throw fail('no_db', null, 'db')
      var ref
      try { ref = i.db.doc(path) } catch (e) { throw fail('bad_path', e, 'db') }
      return withTimeout(Promise.resolve().then(function () { return ref.get() }), T.call).then(function (snap) {
        var d = snap && snap.exists ? snap.data() : null
        return { exists: !!(snap && snap.exists), data: d ? JSON.parse(JSON.stringify(d)) : null, fromCache: !!(snap && snap.metadata && snap.metadata.fromCache) }
      }, function (e) { throw wrap(e, 'db') })
    })
  }
  function listen(target, hd) {
    hd = hd || {}
    var done = false, dead = false, timer = null, unsub = null, counted = false
    function stopTimer() { if (timer) { clearTimeout(timer); timer = null } }
    function release() { if (counted) { counted = false; active-- } }
    function safe(fn, arg) { if (fn) try { fn(arg) } catch (e) { if (g.console) console.error(e) } }
    if (active >= MAX_LISTEN) { setTimeout(function () { safe(hd.error, fail('resource_exhausted', null, 'db')) }, 0); return noop }
    active++; counted = true
    timer = setTimeout(function () { timer = null; if (!done && !dead) safe(hd.slow) }, T.slow)
    try {
      unsub = target.onSnapshot(function (snap) {
        if (done || dead) return
        if (!(snap && snap.metadata && snap.metadata.fromCache)) stopTimer()
        safe(hd.next, snap)
      }, function (e) {
        if (done || dead) return
        dead = true; stopTimer(); release()
        safe(hd.error, wrap(e, 'db'))
      })
    } catch (e) {
      dead = true; stopTimer(); release()
      setTimeout(function () { safe(hd.error, fail('invalid_argument', e, 'db')) }, 0)
    }
    return function () { if (done) return; done = true; stopTimer(); release(); try { if (unsub) unsub() } catch (e) {} }
  }
  function touchIndex(prefix, n) {
    return ready().then(function (i) {
      if (!i.uid) throw fail('signed_out', null, 'db')
      return save(prefix + '/' + i.uid, { v: 1, n: Math.max(0, Math.floor(+n) || 0), updated: Date.now() })
    })
  }

  // ---------- names ----------
  function names(ids) {
    var list = []
    ;(Array.isArray(ids) ? ids : [ids]).forEach(function (id) { if (typeof id === 'string' && id && list.indexOf(id) < 0) list.push(id) })
    return ready().then(function (i) {
      var need = list.filter(function (id) { return id !== i.uid && !nameCache[id] })
      var p = need.length && i.user && typeof i.user.profiles === 'function'
        ? withTimeout(Promise.resolve().then(function () { return i.user.profiles(need) }), T.call).then(null, function () { return {} }) : Promise.resolve({})
      return p.then(function (ps) {
        need.forEach(function (id) { var pr = ps && ps[id], n = pr && typeof pr.name === 'string' ? pr.name.trim() : ''; if (n) nameCache[id] = n })
        var out = {}
        list.forEach(function (id) { out[id] = id === i.uid ? 'You' : nameCache[id] || 'Someone' })
        return out
      })
    }).then(null, function () { var out = {}; list.forEach(function (id) { out[id] = 'Someone' }); return out })
  }

  // ---------- photos ----------
  function viaImg(file) {
    return new Promise(function (res, rej) {
      var url = g.URL.createObjectURL(file), im = new g.Image()
      im.onload = function () { res({ img: im, w: im.naturalWidth, h: im.naturalHeight, done: function () { g.URL.revokeObjectURL(url) } }) }
      im.onerror = function () { g.URL.revokeObjectURL(url); rej(new Error('decode')) }
      im.src = url
    })
  }
  function decode(file) {
    if (typeof g.createImageBitmap === 'function') {
      return g.createImageBitmap(file).then(function (bm) { return { img: bm, w: bm.width, h: bm.height, done: function () { try { bm.close() } catch (e) {} } } }, function () { return viaImg(file) })
    }
    return viaImg(file)
  }
  function prepImage(file, opts) {
    opts = opts || {}
    var maxEdge = opts.maxEdge > 0 ? opts.maxEdge : 1600, quality = opts.quality > 0 && opts.quality <= 1 ? opts.quality : 0.85
    var type = String(file && file.type || '').toLowerCase(), name = String(file && file.name || '').toLowerCase()
    var heic = /hei[cf]/.test(type) || /\.hei[cf]$/.test(name)
    if (!file || typeof file.size !== 'number') return Promise.reject(fail('not_image'))
    if (type ? !/^image\//.test(type) : !/\.(jpe?g|png|gif|webp|bmp|avif|hei[cf])$/.test(name)) return Promise.reject(fail('not_image'))
    if (file.size > MAX_FILE) return Promise.reject(fail('too_big'))
    if (!file.size) return Promise.reject(fail('decode'))
    var work = decode(file).then(function (src) {
      return new Promise(function (res, rej) {
        if (!src.w || !src.h) { src.done(); rej(new Error('empty')); return }
        var s = Math.min(1, maxEdge / Math.max(src.w, src.h)), w = Math.max(1, Math.round(src.w * s)), hh = Math.max(1, Math.round(src.h * s))
        var c = g.document.createElement('canvas')
        c.width = w; c.height = hh
        var x = c.getContext('2d')
        x.fillStyle = '#fff'; x.fillRect(0, 0, w, hh) // transparent parts of a PNG become white, not black
        x.imageSmoothingEnabled = true
        try { x.imageSmoothingQuality = 'high' } catch (e) {}
        x.drawImage(src.img, 0, 0, w, hh)
        src.done()
        c.toBlob(function (blob) {
          if (!blob || !blob.size) { rej(new Error('encode')); return }
          var url = g.URL.createObjectURL(blob)
          urls[url] = 1
          if (dims) dims.set(blob, { w: w, h: hh })
          res({ blob: blob, w: w, h: hh, type: 'image/jpeg', size: blob.size, previewUrl: url })
        }, 'image/jpeg', quality)
      })
    })
    return withTimeout(work, T.image).then(null, function () { throw fail(heic ? 'heic' : 'decode') })
  }
  function revoke(url) { if (typeof url === 'string' && urls[url]) { delete urls[url]; try { g.URL.revokeObjectURL(url) } catch (e) {} } }
  function upload(x) {
    var blob = x && x.blob ? x.blob : x
    var meta = x && x.blob ? { w: x.w, h: x.h } : (dims && blob && typeof blob === 'object' && dims.get(blob)) || { w: 0, h: 0 }
    return ready().then(function (i) {
      if (!i.assets) throw fail('no_assets', null, 'assets')
      if (!blob || typeof blob.size !== 'number' || !blob.size) throw fail('invalid_request', null, 'assets')
      var type = blob.type || 'image/jpeg'
      if (!PHOTO_TYPE.test(type)) throw fail('not_image', null, 'assets') // the tabs upload photos only (prepImage makes JPEG)
      function attempt(left) {
        return withTimeout(Promise.resolve().then(function () { return i.assets.upload(blob, { type: type }) }), T.upload).then(function (r) {
          if (!r || !isId(r.id)) throw fail('upstream_error', null, 'assets')
          return { id: r.id, w: +meta.w || 0, h: +meta.h || 0, type: r.contentType || type }
        }, function (e) {
          if (e && e.code === 'store_unavailable' && left > 0) return wait(800 + Math.floor(Math.random() * 700)).then(function () { return attempt(left - 1) })
          throw wrap(e, 'assets')
        })
      }
      return attempt(1)
    })
  }

  // The progress Store saw a refused write: the same level writes the shared subtrees, so they are read-only too.
  if (g.Store && typeof g.Store.onChange === 'function') g.Store.onChange(function () { if (g.Store.readOnly && g.Store.readOnly()) markReadOnly() })

  App.Cloud = {
    ready: ready, info: function () { return info }, mayWrite: mayWrite, markReadOnly: markReadOnly,
    on: function (ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn) },
    off: function (ev, fn) { var l = handlers[ev] || [], k = l.indexOf(fn); if (k >= 0) l.splice(k, 1) },
    save: save, remove: remove, read: read, listen: listen, touchIndex: touchIndex, names: names,
    prepImage: prepImage, revoke: revoke, upload: upload,
    newId: newId, isId: isId, blobUrl: blobUrl, errorText: errorText, who: who, itemHash: itemHash, parseItem: parseItem,
    withTimeout: withTimeout, T: T
  }
})(typeof window !== 'undefined' ? window : globalThis)
