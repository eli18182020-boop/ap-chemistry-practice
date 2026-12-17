/* Teacher format tab (#teacher). Friends send photos (and a note) of their teacher's worksheets, quizzes, homework, notes or grading
   as suggestions for the teacher's question FORMAT. Only the page owner sees them (rules in tools/capabilities.json) and approves each
   one or marks it "Not used". Later, when the owner asks Claude in a chat, Claude reads the approved ones (docs/INTAKE.md) and changes
   the app's class-style format and questions. The page itself never makes questions from the photos, and nothing here is sent to Claude.

   Data (see site/cloud.js for the platform API, App.Cloud):
     teacher/<uid>               index doc { v: 1, n, updated }: lets the owner's listing of "teacher" find this person
     teacher/<uid>/items/<id>    { v: 1, unit (a unit in topics.json, 1-9), topic (id or ''), kind, label (<= 40), note (10-2000), photos: [{ id, w, h, type }],
                                   created, updated }. Ids only: never names, never an upload's url (a photo shows from "/_blob/" + id).
     review/<uid>/items/<itemId> { v: 1, status: 'approved' | 'rejected' | 'applied', at, note? }, the owner's decision on teacher/<uid>/items/
                                   <itemId>, written only by the owner ('applied' is set later by Claude through the owner's tools). No
                                   review doc = waiting for review.
   Who sees what (the page says so in plain words): a person's submissions, and the reviews of them, are read by that person and the
   owner, nobody else (a friend reads their own reviews only at Contributor or Editor level; nobody but the owner writes a review). A
   friend's page listens to review/<own uid>/items; the owner's reads review/<uid>/items for each person in the teacher index.

   Who can do what:
     owner (info.isOwner, never canEdit: Editors have canEdit too)  the Review list of everyone's submissions, Approve / Not used /
                                   Back to waiting / Delete, a banner with the sentence to tell Claude, and the same form to add photos.
     Editor, Contributor (canWrite true, or null = not told)  the form (photos only when info.canUpload) and "Your submissions" with status
                                   chips and Delete. A refused write (canWrite null) turns the visit view-only (Cloud 'change').
     Viewer (view: never writes), signed out, no saved data, no window.claude  the rules and an explanation, no form and no lists.
   Listeners (subscribe once per view, all stopped in S.cleanup): friend: own items + own reviews (2); owner: teacher index + two per
   person, their items and their reviews (live for the 20 most recently active people, read once for the rest): at most 41, well under
   the 64 the platform allows.
   Writes happen only on a click: submit (index, photo uploads, item), delete (photos, item, index or review) and the owner's review
   buttons. App.Cloud queues one write at a time per document. Submit writes the index document first on purpose: the owner's listing
   finds people only through it, so an item can never exist without one, and a refused write (level not told) shows up before any
   photo is uploaded. If an upload or the item write fails, the photos this try uploaded are deleted again (no half submission).
   Routes: #teacher; #teacher-<id> (one of the viewer's own submissions, or the owner's own); #teacher-<hex uid>-<id> or
   #teacher-<uid>~<id> (the owner opening a friend's: build with App.Cloud.itemHash('teacher', id, uid)); a malformed address arrives as
   arg.unknown and the main page is shown. Pure helpers for tests: App.Teacher. Styles in teacher.css (class prefix "teacher-"). */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI.h
  var App = g.App = g.App || {}
  App.views = App.views || {}

  var KINDS = [['worksheet', 'Worksheet'], ['quiz', 'Quiz or test'], ['homework', 'Homework'], ['notes', 'Notes or slides'], ['grading', 'Grading or rubric'], ['other', 'Other']]
  var KIND = {}
  KINDS.forEach(function (k) { KIND[k[0]] = k[1] })
  /** What a photo shows, for its alt text: "Photo 1 of 2 from a quiz or test". */
  var FROM = { worksheet: 'a worksheet', quiz: 'a quiz or test', homework: 'homework', notes: 'notes or slides', grading: 'a grading guide or rubric', other: 'a class handout' }
  var STATUS = {
    waiting: { label: 'Waiting for review', cls: 'teacher-chip-wait' },
    approved: { label: 'Approved', cls: 'chip-good' },
    rejected: { label: 'Not used', cls: 'chip-warn' },
    applied: { label: 'Added to the practice tests', cls: 'chip-accent' },
    loading: { label: 'Checking status…', cls: '' },
    unknown: { label: 'Status not available', cls: '' }
  }
  var FILTERS = [['waiting', 'Waiting'], ['approved', 'Approved'], ['applied', 'Added'], ['rejected', 'Not used'], ['all', 'All']]
  var EMPTY = { waiting: 'Nothing is waiting for review.', approved: 'Nothing is approved and waiting to be added.', applied: 'Nothing has been added to the practice tests yet.',
    rejected: 'Nothing is marked “Not used”.', all: 'No submissions yet. When friends send photos or notes, they show up here.' }
  var MAX_PHOTOS = 6, NOTE_MIN = 10, NOTE_MAX = 2000, LABEL_MAX = 40, PAGE = 30, LIVE_PEOPLE = 20 // the owner keeps 2 listeners per live person (items, reviews)
  var COPY_LINE = 'Add the approved teacher-format photos.'
  var SEG = /^[A-Za-z0-9_\-.~:@+]{1,200}$/

  // ---------- pure helpers (App.Teacher, used by the tests too) ----------
  function str(v, max) { return typeof v === 'string' ? v.slice(0, max) : '' }
  function num(v) { return typeof v === 'number' && isFinite(v) && v >= 0 ? v : 0 }
  function dim(v) { var n = Math.round(num(v)); return n <= 10000 ? n : 0 } // a photo's stored size in pixels (0 = not known)
  function isSeg(s) { return typeof s === 'string' && SEG.test(s) && s !== '.' && s !== '..' }
  /** True for a unit the course has (topics.json; before the bank loads, any unit 1–9). */
  function unitOk(u) { var B = App.S && App.S.B; return u >= 1 && (B && B.units ? B.units.some(function (x) { return x.unit === u }) : u <= 9) }
  function topicOk(t, unit) { var B = App.S && App.S.B; return !!(B && typeof t === 'string' && B.topic[t] && (!unit || B.topic[t].unit === unit)) }
  function isPhotoId(id) { return App.Cloud ? App.Cloud.isId(id) : typeof id === 'string' && /^[A-Za-z0-9_\-~][A-Za-z0-9_\-.~]{3,127}$/.test(id) }
  /** A stored submission as the page uses it (stored data is untrusted: every field is checked, text is cut to its limit). */
  function normItem(uid, id, d) {
    d = d && typeof d === 'object' ? d : {}
    var unit = Math.floor(+d.unit)
    if (!unitOk(unit)) unit = 0
    var photos = (Array.isArray(d.photos) ? d.photos : []).filter(function (p) { return p && typeof p === 'object' && isPhotoId(p.id) }).slice(0, MAX_PHOTOS)
      .map(function (p) { return { id: p.id, w: dim(p.w), h: dim(p.h), type: str(p.type, 40) } })
    return { uid: uid, id: id, key: uid + '~' + id, unit: unit, topic: topicOk(d.topic, unit) ? d.topic : '', kind: KIND[d.kind] ? d.kind : 'other',
      label: str(d.label, LABEL_MAX).trim(), note: str(d.note, NOTE_MAX), photos: photos, created: num(d.created) || num(d.updated), updated: num(d.updated) }
  }
  /** A stored review: { status, at, note } or null (no valid status = waiting for review). */
  function normReview(d) {
    d = d && typeof d === 'object' ? d : {}
    var s = d.status === 'approved' || d.status === 'rejected' || d.status === 'applied' ? d.status : null
    return s ? { status: s, at: num(d.at), note: str(d.note, 300).trim() } : null
  }
  /** Field errors for the form: { unit?, kind?, label?, note?, photos? } (empty object = fine). f = { unit, kind, label, note, pending, photos }. */
  function validate(f) {
    var e = {}, n = String(f.note || '').trim().length
    if (!unitOk(f.unit)) e.unit = 'Choose a unit.'
    if (!KIND[f.kind]) e.kind = 'Choose what it is.'
    if (String(f.label || '').length > LABEL_MAX) e.label = 'Keep the class label to 40 characters or fewer.'
    if (n < NOTE_MIN) e.note = n ? 'Write a little more: at least 10 characters.' : 'Describe the format in at least 10 characters.'
    else if (String(f.note).length > NOTE_MAX) e.note = 'Keep the note to 2,000 characters or fewer.'
    if (f.pending > 0) e.photos = 'Wait until the photos are ready.'
    else if (f.photos > MAX_PHOTOS) e.photos = 'Up to 6 photos fit in one submission.'
    return e
  }
  function newest(a, b) { return (b.created - a.created) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0) }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many) }
  function cleanName(name) { var s = String(name || '').split(/[\\/]/).pop(); return s.length > 60 ? s.slice(0, 57) + '…' : s }

  App.Teacher = { KINDS: KINDS, STATUS: STATUS, normItem: normItem, normReview: normReview, validate: validate, COPY_LINE: COPY_LINE, MAX_PHOTOS: MAX_PHOTOS }

  // ---------- a keyed list that keeps focus when cards are redrawn ----------
  /** Puts one element per row into list, in order, reusing an element whose signature did not change. If focus was inside a card that is
      redrawn it moves to the same control (data-act) in the new card, or the card itself; if the card left the list, to the next card. */
  function syncList(list, rows, build, fallback, lastAct) {
    var cache = list._cache || {}, active = document.activeElement, aKey = null, aAct = null, aIdx = -1
    if (active && active !== document.body && list.contains(active)) {
      var card = active.closest('[data-key]')
      if (card) {
        aKey = card.getAttribute('data-key')
        var a = active.closest('[data-act]')
        aAct = a && card.contains(a) ? a.getAttribute('data-act') : lastAct && lastAct.key === aKey ? lastAct.act : null
        aIdx = Array.prototype.indexOf.call(list.children, card)
      }
    }
    var next = {}
    var els = rows.map(function (r) {
      var c = cache[r.key], el = c && c.sig === r.sig ? c.el : build(r.data)
      el.setAttribute('data-key', r.key)
      next[r.key] = { sig: r.sig, el: el }
      return el
    })
    Array.prototype.slice.call(list.children).forEach(function (ch) { if (els.indexOf(ch) < 0) list.removeChild(ch) })
    els.forEach(function (el, k) { if (list.children[k] !== el) list.insertBefore(el, list.children[k] || null) })
    list._cache = next
    if (aKey === null || document.activeElement === active) return
    var target = null
    if (active.isConnected) target = active
    else if (next[aKey]) target = (aAct && next[aKey].el.querySelector('[data-act="' + aAct + '"]:not(:disabled)')) || next[aKey].el
    else {
      var sib = list.children[Math.min(aIdx, list.children.length - 1)]
      target = sib ? (sib.querySelector('button:not(:disabled)') || sib) : fallback
    }
    if (target) { if (!target.hasAttribute('tabindex') && !/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) target.setAttribute('tabindex', '-1'); try { target.focus() } catch (e) {} }
  }
  function note(text, kind) { return text ? h('p', { class: 'note' + (kind === 'warn' ? ' note-warn' : kind === 'ok' ? ' teacher-ok' : '') , text: text }) : null }
  function setNote(box, text, kind) { UI.clear(box); if (text) box.appendChild(note(text, kind)) }

  // ---------- photo viewer ----------
  /** A dialog with one large photo at a time: Previous / Next buttons and the arrow keys (Home and End jump to the ends). */
  function viewer(it, start) {
    var C = App.Cloud, n = it.photos.length, k = Math.max(0, Math.min(n - 1, start || 0)), box = null
    var from = FROM[it.kind] || FROM.other
    var img = h('img', { class: 'teacher-big', alt: '' })
    var gone = h('p', { class: 'teacher-big-gone', hidden: true, text: 'This photo is not available. It may have been deleted, or it may not be shared with you.' })
    var count = h('p', { class: 'teacher-count', 'aria-live': 'polite' })
    var prev = UI.btn('Previous', { icon: 'left', cls: 'teacher-prev-btn', onclick: function () { move(-1) } })
    var next = UI.btn('Next', { iconEnd: 'right', cls: 'teacher-next-btn', onclick: function () { move(1) } })
    img.addEventListener('error', function () { img.hidden = true; gone.hidden = false })
    img.addEventListener('load', function () { img.hidden = false; gone.hidden = true })
    function title() { return 'Photo ' + (k + 1) + ' of ' + n }
    function show() {
      var p = it.photos[k], url = C.blobUrl(p.id)
      gone.hidden = true; img.hidden = false
      if (p.w && p.h) { img.setAttribute('width', p.w); img.setAttribute('height', p.h) }
      img.alt = title() + ' from ' + from
      if (url) img.src = url; else { img.hidden = true; gone.hidden = false }
      count.textContent = title()
      var focusPrev = document.activeElement === prev, focusNext = document.activeElement === next
      prev.disabled = k === 0; next.disabled = k === n - 1
      if (focusPrev && prev.disabled) next.focus()
      if (focusNext && next.disabled) prev.focus()
      if (box) { var t = box.querySelector('.dlg-head h2'); if (t) t.textContent = title(); box.setAttribute('aria-label', title()) }
    }
    function move(d) { var j = Math.max(0, Math.min(n - 1, k + d)); if (j !== k) { k = j; show() } }
    var body = h('div', { class: 'teacher-viewer' }, h('div', { class: 'teacher-big-wrap' }, img, gone),
      n > 1 ? h('div', { class: 'teacher-viewer-nav' }, prev, count, next) : count,
      n > 1 ? h('p', { class: 'fine', text: 'Tip: the left and right arrow keys move between photos.' }) : null)
    var done = UI.dialog({ title: title(), body: body, wide: true })
    box = body.closest('.dlg')
    if (box) box.addEventListener('keydown', function (ev) {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) return
      if (ev.key === 'ArrowLeft') { ev.preventDefault(); move(-1) } else if (ev.key === 'ArrowRight') { ev.preventDefault(); move(1) }
      else if (ev.key === 'Home') { ev.preventDefault(); move(-n) } else if (ev.key === 'End') { ev.preventDefault(); move(n) }
    })
    show()
    return done
  }
  function thumbs(it) {
    var C = App.Cloud, n = it.photos.length
    return h('ul', { class: 'teacher-thumbs', 'aria-label': plural(n, 'photo', 'photos') }, it.photos.map(function (p, k) {
      var url = C.blobUrl(p.id), label = 'Photo ' + (k + 1) + ' of ' + n + ': open it large'
      var b = h('button', { type: 'button', class: 'teacher-thumb', 'data-act': 'photo-' + k, 'aria-label': label, title: 'Open photo ' + (k + 1), onclick: function () { viewer(it, k) } })
      function missing() { UI.clear(b); b.classList.add('teacher-thumb-gone'); b.appendChild(h('span', { text: 'Photo not available' })) }
      if (url) {
        var img = h('img', { src: url, alt: '', loading: 'lazy', decoding: 'async', width: p.w || null, height: p.h || null })
        img.addEventListener('error', missing)
        b.appendChild(img)
      } else missing()
      return h('li', null, b)
    }))
  }

  // ---------- the view ----------
  App.views.teacher = function (el, arg) {
    var C = App.Cloud, S = App.S, B = S.B
    arg = arg || {}
    var V = { alive: true, info: null, mode: '', unsubs: [], own: {}, ownReady: false, ownSlow: false, ownErr: null,
      reviews: {}, revReady: false, revErr: null, people: {}, peopleReady: false, peopleSlow: false, peopleErr: null,
      names: {}, busy: {}, filter: null, shown: PAGE, form: null, ui: {}, lastAct: null, target: null, targetDone: false, justSent: null }
    var page = h('div', { class: 'page teacher fade-in' })
    var hero = App.hero('Teacher format', 'Help match your teacher\'s format',
      'Share photos of a worksheet, quiz or returned test so the practice tests can match how your teacher writes questions. Photos teach the format only: no question in them is copied into the app.')
    page.appendChild(hero.el)
    var status = h('div', { class: 'teacher-status', role: 'status' })
    var who = h('p', { class: 'fine teacher-who' })
    var body = h('div', { class: 'teacher-body' }, h('p', { class: 'fine teacher-loading', text: 'Checking what you can do here…' })) // draw() replaces it
    page.appendChild(status)
    page.appendChild(who)
    page.appendChild(body)
    page.appendChild(App.footer())
    el.appendChild(page)
    App.focusHead(hero.h1)

    function say(text, kind) { setNote(status, text, kind) }
    if (arg.unknown) say('“' + arg.unknown + '” is not the address of a submission, so this shows the main page.')
    else if (arg.id) say('Opening that submission…')

    function onChange(info) {
      if (!V.alive) return
      var was = V.mode
      V.info = info
      who.textContent = C.who()
      if (modeOf(info) === was) return
      draw()
      say('Your access to this page is view-only, so nothing was sent and nothing can be sent from here.', 'warn')
      var head = body.querySelector('.teacher-cant h2')
      if (head) App.focusHead(head)
    }
    S.cleanup = function () {
      V.alive = false
      stopAll()
      if (C) C.off('change', onChange)
      dropForm()
    }
    if (!C) { V.info = null; draw(); return }
    C.on('change', onChange)
    C.ready().then(function (info) {
      if (!V.alive) return
      V.info = info
      who.textContent = C.who()
      draw()
    })

    // ----- modes -----
    function modeOf(i) {
      if (!i || i.reason === 'no-claude') return 'no-claude'
      if (i.reason === 'signed-out' || !i.uid) return i.reason === 'no-db' ? 'no-db' : 'signed-out'
      if (!i.db || i.reason === 'no-db') return 'no-db'
      if (i.isOwner) return 'owner'
      if (i.canWrite === false) return 'view-only'
      return 'send'
    }
    function stopAll() {
      V.unsubs.forEach(function (u) { try { u() } catch (e) {} })
      V.unsubs = []
      Object.keys(V.people).forEach(function (u) {
        var P = V.people[u]
        if (P.unsub) { try { P.unsub() } catch (e) {} P.unsub = null }
        if (P.revUnsub) { try { P.revUnsub() } catch (e) {} P.revUnsub = null }
      })
    }
    function dropForm() {
      var F = V.form
      if (F) F.photos.forEach(function (p) { if (p.prep) C.revoke(p.prep.previewUrl) })
      V.form = null
    }
    function draw() {
      stopAll()
      dropForm()
      UI.clear(body)
      V.ui = {}
      V.mode = modeOf(V.info)
      var owner = V.mode === 'owner'
      if (V.mode !== 'owner' && V.mode !== 'send') body.appendChild(cantSend(V.mode)) // first, so the reason is seen before the rules
      if (!owner) body.appendChild(intro(false, V.mode === 'send'))
      if (V.mode === 'owner') { // the owner wrote the rules: their Review list and form come first
        body.appendChild(reviewSection())
        body.appendChild(formSection(true))
        body.appendChild(intro(true, false))
        startOwner()
      } else if (V.mode === 'send') {
        body.appendChild(formSection(false))
        body.appendChild(ownSection())
        startFriend()
      } else {
        if (arg.id) say(V.mode === 'no-claude' ? 'Open this page in Claude to see that submission.' : 'That submission cannot be shown here.')
      }
      if (arg.id && (owner || V.mode === 'send')) {
        var mine = !arg.uid || arg.uid === V.info.uid
        if (!mine && !owner) { V.targetDone = true; say('That link is to someone else\'s submission. Only the page owner can see it.') }
        else { V.target = (mine ? V.info.uid : arg.uid) + '~' + arg.id; if (owner) V.filter = 'all' }
      }
    }

    // ----- the rules and what happens next -----
    function intro(owner, sender) {
      var privacy = owner ? 'Only you see these photos and notes. Each friend sees only what they sent. Other friends can\'t see any of it.'
        : 'Only you and the page owner can see your photos and notes. Other friends can\'t see them.'
      var rules = h('section', { class: 'card teacher-rules', 'aria-labelledby': 'teacher-rules-h' },
        h('h2', { id: 'teacher-rules-h', text: 'Before you share' }),
        h('ul', { class: 'teacher-rule-list' },
          h('li', { class: 'teacher-privacy' }, h('strong', { text: 'Who sees it. ' }), privacy),
          h('li', null, h('strong', { text: 'Crop out names and grades ' }), 'before you upload, including the teacher\'s and the school\'s.'),
          h('li', null, h('strong', { text: 'Don\'t upload a test or quiz ' }), 'that other students haven\'t taken yet.'),
          h('li', null, h('strong', { text: 'Describe the format: ' }), 'the layout, the kinds of questions, what is given (like a data table or constants) and how work is graded.'),
          h('li', null, h('strong', { text: 'Format only. ' }), 'The photos show how your teacher writes questions. No question in them is copied, reworded or rebuilt in the app.')),
        h('p', { class: 'fine', text: 'Photos are made smaller and saved again in your browser before they are uploaded. This also removes hidden details, like where a photo was taken. A submission stores an id, never your name. People with edit access to this page can still reach uploaded files outside this tab, so crop out anything private.' }))
      var steps = owner ? [
        'Friends you invited as Editors send photos and notes here. Viewers can\'t upload, so they can send photos to you instead, and you can add them with the form above.',
        'You approve the ones that show the format well, or mark them “Not used”.',
        'When you are ready, tell Claude in your chat: “' + COPY_LINE + '” Claude updates the class-style format and questions, then marks them “Added to the practice tests”. This page never makes questions from the photos by itself.'
      ] : [
        sender ? 'You send a photo or a note here.' : 'Friends with edit access send a photo or a note here. Others send their photos to the page owner, who can add them.',
        'The page owner looks at each one and approves it or marks it “Not used”.' + (sender ? ' You can see its status here.' : ''),
        'Later, they ask Claude to add the approved ones. Claude changes the class-style practice tests to match the format. This page never makes questions from the photos by itself.'
      ]
      var next = h('section', { class: 'card teacher-next', 'aria-labelledby': 'teacher-next-h' },
        h('h2', { id: 'teacher-next-h', text: 'What happens next' }),
        h('ol', { class: 'teacher-steps' }, steps.map(function (s) { return h('li', { text: s }) })))
      return h('div', { class: 'teacher-intro' }, rules, next)
    }
    function cantSend(mode) {
      var title = 'You can\'t upload here', lines
      if (mode === 'view-only') lines = ['Your access to this page is view-only, so you can\'t upload photos or notes here.',
        'Send the photos to the page owner instead, by text or email. They can add them in this tab.',
        'The tips below still help: crop out names and grades, and say what the format is.']
      else if (mode === 'signed-out') lines = ['Sign in to Claude to send photos or notes here.',
        'Or send the photos to the page owner, by text or email. They can add them in this tab.']
      else if (mode === 'no-db') lines = ['This view can\'t reach the page\'s saved data, so photos can\'t be sent or seen here. Try reloading the page.',
        'Or send the photos to the page owner, by text or email. They can add them in this tab.']
      else { title = 'Open this page in Claude'; lines = ['Sending photos works only when this page is open in Claude. Here you can read how this tab works.'] }
      return h('section', { class: 'section teacher-cant', 'aria-labelledby': 'teacher-cant-h' },
        h('div', { class: 'card card-flat teacher-cant-card' }, h('h2', { id: 'teacher-cant-h', text: title }), lines.map(function (t) { return h('p', { text: t }) })))
    }

    // ----- listening -----
    function listen(target, hd) {
      var u = C.listen(target, hd)
      V.unsubs.push(u)
      return u
    }
    function itemsOf(snap, uid) {
      var out = {}
      snap.docs.forEach(function (d) { if (d.exists && isSeg(d.id)) out[d.id] = normItem(uid, d.id, d.data()) })
      return out
    }
    /** The reviews in a snapshot of review/<uid>/items, by item id. */
    function reviewsOf(snap) {
      var out = {}
      snap.docs.forEach(function (d) { var r = d.exists && isSeg(d.id) ? normReview(d.data()) : null; if (r) out[d.id] = r })
      return out
    }
    function startFriend() {
      var uid = V.info.uid
      var col, rcol
      try { col = V.info.db.collection('teacher/' + uid + '/items'); rcol = V.info.db.collection('review/' + uid + '/items') } catch (e) { V.ownErr = { message: C.errorText('bad_path') }; render(); return }
      listen(col, {
        next: function (snap) { V.own = itemsOf(snap, uid); if (!snap.metadata.fromCache) { V.ownReady = true; V.ownSlow = false } render() },
        error: function (e) { V.ownErr = e; render() },
        slow: function () { V.ownSlow = true; render() }
      })
      listen(rcol, { // only the reviews of this friend's own submissions (the rules let nobody else's through)
        next: function (snap) { V.reviews = reviewsOf(snap); if (!snap.metadata.fromCache) V.revReady = true; render() },
        error: function (e) { V.revErr = e; render() }
      })
    }
    function startOwner() {
      listen(V.info.db.collection('teacher'), {
        next: function (snap) { syncPeople(snap.docs); if (!snap.metadata.fromCache) { V.peopleReady = true; V.peopleSlow = false } render() },
        error: function (e) { V.peopleErr = e; render() },
        slow: function () { V.peopleSlow = true; render() }
      })
    }
    /** A one-time read of a collection (time-limited); done(snap) or fail({ message }), then a render. */
    function readOnce(col, done, fail) {
      C.withTimeout(Promise.resolve().then(function () { return col.get() }), C.T.call).then(function (snap) { if (V.alive) { done(snap); render() } },
        function (e) { if (V.alive) { fail({ message: C.errorText(e, 'db') }); render() } })
    }
    /** One entry per person with an index document: their items (teacher/<uid>/items) and the reviews of them (review/<uid>/items), live
        for the 20 most recently active people, a one-time read for the rest (read again when their index document changes). */
    function syncPeople(docs) {
      var idx = docs.filter(function (d) { return d.exists && isSeg(d.id) }).map(function (d) { var x = d.data() || {}; return { uid: d.id, updated: num(x.updated) } })
      idx.sort(function (a, b) { return b.updated - a.updated })
      var keep = {}
      idx.forEach(function (x, k) {
        keep[x.uid] = 1
        var P = V.people[x.uid] || (V.people[x.uid] = { uid: x.uid, items: {}, ready: false, err: null, unsub: null, dead: false, fetched: -1,
          reviews: {}, revReady: false, revErr: null, revUnsub: null, revDead: false })
        var col, rcol
        try { col = V.info.db.collection('teacher/' + x.uid + '/items'); rcol = V.info.db.collection('review/' + x.uid + '/items') } catch (e) { P.err = { message: C.errorText('bad_path') }; P.ready = P.revReady = true; return }
        if (k < LIVE_PEOPLE) { // a listener that ended with an error is not opened again (the platform's rule)
          if (!P.unsub && !P.dead) {
            P.unsub = C.listen(col, {
              next: function (snap) { P.items = itemsOf(snap, x.uid); if (!snap.metadata.fromCache) P.ready = true; render() },
              error: function (e) { P.err = e; P.ready = true; P.unsub = null; P.dead = true; render() }
            })
          }
          if (!P.revUnsub && !P.revDead) {
            P.revUnsub = C.listen(rcol, {
              next: function (snap) { P.reviews = reviewsOf(snap); if (!snap.metadata.fromCache) { P.revReady = true; P.revErr = null } render() },
              error: function (e) { P.revErr = e; P.revUnsub = null; P.revDead = true; render() }
            })
          }
        } else {
          if (P.unsub) { P.unsub(); P.unsub = null }
          if (P.revUnsub) { P.revUnsub(); P.revUnsub = null }
          if (P.fetched !== x.updated) {
            P.fetched = x.updated
            readOnce(col, function (snap) { P.items = itemsOf(snap, x.uid); P.ready = true; P.err = null }, function (e) { P.err = e; P.ready = true; P.fetched = -1 })
            readOnce(rcol, function (snap) { P.reviews = reviewsOf(snap); P.revReady = true; P.revErr = null }, function (e) { P.revErr = e; P.fetched = -1 })
          }
        }
      })
      Object.keys(V.people).forEach(function (u) { if (!keep[u]) { var P = V.people[u]; if (P.unsub) P.unsub(); if (P.revUnsub) P.revUnsub(); delete V.people[u] } })
      var ids = Object.keys(V.people).filter(function (u) { return !V.names[u] })
      if (ids.length) C.names(ids).then(function (m) { if (!V.alive) return; Object.keys(m).forEach(function (u) { V.names[u] = m[u] }); render() })
    }

    // ----- status and counts -----
    /** The review of it ({ status, at, note } or null) and whether the reviews of its person's submissions have loaded or failed. The sender
        picks an item's id, so it is looked up as an own key only (an id like "constructor" must not find an inherited member). */
    function revOf(it) {
      function own(m) { return m && Object.prototype.hasOwnProperty.call(m, it.id) ? m[it.id] : null }
      if (V.mode !== 'owner') return { r: own(V.reviews), ready: V.revReady, err: V.revErr }
      var P = V.people[it.uid]
      return P ? { r: own(P.reviews), ready: P.revReady, err: P.revErr } : { r: null, ready: false, err: null }
    }
    function statusOf(it) {
      var x = revOf(it)
      if (x.r) return x.r.status
      if (x.ready) return 'waiting'
      return x.err ? 'unknown' : 'loading'
    }
    function ownCount() {
      if (V.mode === 'owner') { var P = V.people[V.info.uid]; return P ? Object.keys(P.items).length : 0 }
      return Object.keys(V.own).length
    }
    function nameOf(uid) { return V.names[uid] || (V.info && uid === V.info.uid ? 'You' : '…') }

    // ----- cards -----
    function card(it, owner) {
      var st = it._s, S2 = STATUS[st] || STATUS.unknown, busy = V.busy[it.key], rev = revOf(it).r, hid = 'teacher-c-' + it.key.replace(/[^A-Za-z0-9_-]/g, '_')
      var title = owner ? nameOf(it.uid) : (KIND[it.kind] || 'Submission') + (it.unit ? ', Unit ' + it.unit : '')
      var head = h('div', { class: 'teacher-card-head' },
        h('h3', { id: hid, class: 'teacher-card-title', text: title }),
        it.created ? h('time', { class: 'fine teacher-date', datetime: new Date(it.created).toISOString(), text: UI.fmtDate(it.created) }) : null,
        h('span', { class: 'chip teacher-chip ' + S2.cls, 'data-status': st, text: S2.label }))
      var t = it.topic && B.topic[it.topic]
      var meta = h('ul', { class: 'teacher-meta', 'aria-label': 'Details' },
        owner || !it.unit ? h('li', { class: 'chip', text: it.unit ? 'Unit ' + it.unit : 'Unit not given' }) : null,
        t ? h('li', { class: 'chip chip-clip', title: it.topic + ' ' + t.name }, h('span', { text: it.topic + ' ' + t.name })) : h('li', { class: 'chip', text: 'Topic not given' }),
        owner ? h('li', { class: 'chip', text: KIND[it.kind] }) : null,
        it.label ? h('li', { class: 'chip chip-clip', title: it.label }, h('span', { text: it.label })) : null)
      var acts = h('div', { class: 'teacher-acts' })
      function act(label, key, kind, fn) { var b = UI.btn(label, { cls: 'btn-sm', kind: kind, disabled: !!busy, onclick: function () { V.lastAct = { key: it.key, act: key }; fn() } }); b.setAttribute('data-act', key); acts.appendChild(b) }
      if (owner) {
        if (st === 'waiting' || st === 'rejected') act(busy === 'review' ? 'Saving…' : 'Approve', 'approve', 'primary', function () { setStatus(it, 'approved') })
        if (st === 'waiting' || st === 'approved') act('Not used', 'reject', null, function () { setStatus(it, 'rejected') })
        if (st === 'approved' || st === 'rejected') act('Back to waiting', 'waiting', 'ghost', function () { setStatus(it, 'waiting') })
      }
      act(busy === 'delete' ? 'Deleting…' : 'Delete', 'delete', 'danger', function () { del(it) })
      var expl = st === 'applied' ? (owner ? 'Claude added this format to the practice tests.' : 'Its format is now part of the class-style practice tests. Thank you!')
        : st === 'approved' && !owner ? 'The page owner will ask Claude to use its format.' : st === 'rejected' && !owner ? 'The page owner decided not to use this one.' : ''
      return h('li', { class: 'card teacher-card' + (V.target === it.key ? ' teacher-target' : '') + (V.justSent === it.key ? ' teacher-new' : ''), tabindex: '-1', 'aria-labelledby': hid },
        head, meta,
        it.note ? h('p', { class: 'teacher-note', text: it.note }) : null,
        it.photos.length ? thumbs(it) : h('p', { class: 'fine', text: 'No photos: note only.' }),
        expl ? h('p', { class: 'fine teacher-expl', text: expl }) : null,
        rev && rev.note ? h('p', { class: 'fine teacher-rnote', text: 'Note: ' + rev.note }) : null,
        acts)
    }
    function sig(it) { var rev = revOf(it).r; return JSON.stringify([it, it._s, rev ? rev.note : '', V.busy[it.key] || '', nameOf(it.uid), V.target === it.key, V.justSent === it.key]) }
    function findTarget(list, ready, missingText) {
      if (!V.target || V.targetDone || !list) return
      var el = list._cache && list._cache[V.target] && list._cache[V.target].el
      if (el) {
        V.targetDone = true
        say('This is the submission from the link.')
        try { el.scrollIntoView({ block: 'center' }) } catch (e) {}
        if (document.activeElement === hero.h1 || document.activeElement === document.body) { try { el.focus({ preventScroll: true }) } catch (e) {} }
      } else if (ready) { V.targetDone = true; say(missingText) }
    }

    // ----- the friend's own list -----
    function ownSection() {
      var U = V.ui
      U.ownH = h('h2', { id: 'teacher-own-h', tabindex: '-1', text: 'Your submissions' })
      U.ownState = h('div', { class: 'teacher-list-state' })
      U.ownMsg = h('div', { class: 'teacher-msg', role: 'status' })
      U.ownList = h('ul', { class: 'teacher-list', 'aria-labelledby': 'teacher-own-h' })
      U.ownMore = h('div', { class: 'teacher-more' })
      return h('section', { class: 'section teacher-own', 'aria-labelledby': 'teacher-own-h' },
        h('div', { class: 'section-head' }, U.ownH, h('p', { text: 'Only you and the page owner can see these.' })),
        U.ownMsg, U.ownState, U.ownList, U.ownMore,
        h('details', { class: 'disclose teacher-legend' }, h('summary', { text: 'What the labels mean' }),
          h('div', { class: 'disclose-body' }, h('ul', { class: 'teacher-legend-list' },
            h('li', null, h('span', { class: 'chip ' + STATUS.waiting.cls, text: STATUS.waiting.label }), ' The page owner hasn\'t looked at it yet.'),
            h('li', null, h('span', { class: 'chip ' + STATUS.approved.cls, text: STATUS.approved.label }), ' It will be used to match the format.'),
            h('li', null, h('span', { class: 'chip ' + STATUS.applied.cls, text: STATUS.applied.label }), ' Its format is now in the class-style questions.'),
            h('li', null, h('span', { class: 'chip ' + STATUS.rejected.cls, text: STATUS.rejected.label }), ' It won\'t be used.')))))
    }
    function renderOwn() {
      var U = V.ui
      if (!U.ownList) return
      var items = Object.keys(V.own).map(function (k) { var it = V.own[k]; it._s = statusOf(it); return it }).sort(newest)
      var text = '', kind = ''
      if (V.ownErr) { text = 'Your submissions could not be loaded. ' + (V.ownErr.message || C.errorText(V.ownErr, 'db')); kind = 'warn' }
      else if (!V.ownReady && !items.length) text = V.ownSlow ? 'Still loading. Your connection may be slow; your submissions will show here when it answers.' : 'Loading your submissions…'
      else if (!items.length) text = 'You haven\'t sent anything yet. Use the form above.'
      else if (V.ownSlow && !V.ownReady) { text = 'This list may be out of date: the connection is slow.'; kind = 'warn' }
      if (V.revErr && items.length) { text = (text ? text + ' ' : '') + 'The review status could not be loaded. ' + (V.revErr.message || ''); kind = 'warn' }
      setNote(U.ownState, text, kind)
      var shown = items.slice(0, V.shown)
      syncList(U.ownList, shown.map(function (it) { return { key: it.key, sig: sig(it), data: it } }), function (it) { return card(it, false) }, U.ownH, V.lastAct)
      more(U.ownMore, items.length, U.ownList)
      findTarget(U.ownList, V.ownReady || !!V.ownErr, 'That submission was not found. It may have been deleted.')
    }
    function more(box, total, list) {
      var k = total > V.shown ? Math.min(PAGE, total - V.shown) : 0
      if (box._k === k) return // unchanged: keep the button (and focus on it)
      box._k = k
      UI.clear(box)
      if (k) box.appendChild(UI.btn('Show ' + k + ' more', { onclick: function () {
        var from = V.shown
        V.shown += PAGE
        render()
        var first = list.children[from]
        if (first) try { first.focus() } catch (e) {}
      } }))
    }

    // ----- the owner's review list -----
    function reviewSection() {
      var U = V.ui
      U.revH = h('h2', { id: 'teacher-rev-h', tabindex: '-1', text: 'Review' })
      U.banner = h('div', { class: 'note teacher-banner', hidden: true })
      U.bannerText = h('p', { class: 'teacher-banner-text' })
      U.banner.appendChild(U.bannerText)
      U.banner.appendChild(UI.btn('Copy the sentence', { icon: 'copy', cls: 'btn-sm teacher-copy', onclick: copyLine }))
      U.bannerIdle = h('p', { class: 'fine teacher-banner-idle', text: 'Approve the ones that show your teacher\'s format well. Claude adds approved ones only when you ask in your chat.' })
      U.filters = h('div', { class: 'seg teacher-filters', role: 'group', 'aria-label': 'Show submissions' })
      U.filterBtns = FILTERS.map(function (f) {
        var n = h('span', { class: 'teacher-n', text: '0' })
        var b = h('button', { type: 'button', class: 'seg-b', 'data-f': f[0], 'aria-pressed': 'false', onclick: function () { V.filter = f[0]; V.shown = PAGE; render() } }, h('span', { text: f[1] }), ' ', n)
        U.filters.appendChild(b)
        return b
      })
      U.revMsg = h('div', { class: 'teacher-msg', role: 'status' })
      U.revState = h('div', { class: 'teacher-list-state' })
      U.revList = h('ul', { class: 'teacher-list', 'aria-labelledby': 'teacher-rev-h' })
      U.revMore = h('div', { class: 'teacher-more' })
      return h('section', { class: 'section teacher-review', 'aria-labelledby': 'teacher-rev-h' },
        h('div', { class: 'section-head' }, U.revH, h('p', { text: 'Only you see this list. Newest first.' })),
        U.banner, U.bannerIdle, U.filters, U.revMsg, U.revState, U.revList, U.revMore)
    }
    function renderOwner() {
      var U = V.ui
      if (!U.revList) return
      var items = []
      Object.keys(V.people).forEach(function (u) { var P = V.people[u]; Object.keys(P.items).forEach(function (k) { var it = P.items[k]; it._s = statusOf(it); items.push(it) }) })
      var counts = { waiting: 0, approved: 0, applied: 0, rejected: 0, all: items.length }
      items.forEach(function (it) { if (counts[it._s] !== undefined) counts[it._s]++ })
      var people = Object.keys(V.people).map(function (u) { return V.people[u] })
      var loaded = V.peopleReady && people.every(function (P) { return P.ready && (P.revReady || !!P.revErr) })
      if (!V.filter && loaded) V.filter = counts.waiting || !counts.all ? 'waiting' : 'all'
      var f = V.filter || 'waiting'
      U.filterBtns.forEach(function (b) {
        var k = b.getAttribute('data-f')
        b.setAttribute('aria-pressed', k === f ? 'true' : 'false')
        b.querySelector('.teacher-n').textContent = String(counts[k])
      })
      // the banner: approved and not yet added
      var nA = counts.approved
      U.banner.hidden = !nA
      U.bannerIdle.hidden = !!nA
      if (nA) {
        UI.clear(U.bannerText)
        U.bannerText.appendChild(h('strong', { text: plural(nA, 'approved submission', 'approved submissions') + ' not yet added. ' }))
        U.bannerText.appendChild(document.createTextNode('To add them, tell Claude in your chat: '))
        U.bannerText.appendChild(h('q', { class: 'teacher-line', text: COPY_LINE }))
      }
      var rows = items.filter(function (it) { return f === 'all' || it._s === f }).sort(newest)
      var text = '', kind = ''
      var errs = people.filter(function (P) { return P.err }), revErrs = people.filter(function (P) { return P.revErr })
      if (V.peopleErr) { text = 'Submissions could not be loaded. ' + (V.peopleErr.message || C.errorText(V.peopleErr, 'db')); kind = 'warn' }
      else if (!V.peopleReady && !items.length) text = V.peopleSlow ? 'Still loading. Your connection may be slow; submissions will show here when it answers.' : 'Loading submissions…'
      else if (!loaded && !rows.length) text = 'Loading submissions…'
      else if (!rows.length) text = EMPTY[f]
      if (errs.length) { text = (text ? text + ' ' : '') + plural(errs.length, 'person\'s submissions', 'people\'s submissions') + ' could not be loaded. ' + (errs[0].err.message || ''); kind = 'warn' }
      if (revErrs.length) { text = (text ? text + ' ' : '') + 'Review statuses could not be loaded. ' + (revErrs[0].revErr.message || ''); kind = 'warn' }
      setNote(U.revState, text, kind)
      syncList(U.revList, rows.slice(0, V.shown).map(function (it) { return { key: it.key, sig: sig(it), data: it } }), function (it) { return card(it, true) }, U.revH, V.lastAct)
      more(U.revMore, rows.length, U.revList)
      if (V.target) { var tu = V.target.slice(0, V.target.lastIndexOf('~')), P = V.people[tu]; findTarget(U.revList, V.peopleReady && (!P || P.ready), 'That submission was not found. It may have been deleted.') }
    }
    function render() {
      if (!V.alive) return
      if (V.mode === 'owner') renderOwner()
      else if (V.mode === 'send') renderOwn()
    }
    function sectionMsg(text, kind) { var box = V.mode === 'owner' ? V.ui.revMsg : V.ui.ownMsg; if (box) setNote(box, text, kind) }
    function copyLine() {
      function fallback() {
        var ta = h('textarea', { rows: 2, readonly: true, 'data-autofocus': true, 'aria-label': 'The sentence to copy' })
        ta.value = COPY_LINE
        UI.dialog({ title: 'Copy this sentence', body: h('div', { class: 'stack' }, h('p', { class: 'dlg-msg', text: 'Select the sentence, copy it, then paste it into your chat with Claude.' }), ta) })
        setTimeout(function () { try { ta.select() } catch (e) {} }, 50)
      }
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) { fallback(); return }
        navigator.clipboard.writeText(COPY_LINE).then(function () { UI.toast('Copied. Paste it into your chat with Claude.') }, fallback)
      } catch (e) { fallback() }
    }

    // ----- owner actions and delete -----
    function setStatus(it, st) {
      if (V.busy[it.key] || V.mode !== 'owner') return
      V.busy[it.key] = 'review'
      sectionMsg('')
      render()
      var path = 'review/' + it.uid + '/items/' + it.id, body = { v: 1, status: st, at: Date.now() }
      var p = st === 'waiting' ? C.remove(path) : C.save(path, body)
      p.then(function () {
        delete V.busy[it.key]
        var P = V.people[it.uid]
        if (P && !P.revUnsub) { if (st === 'waiting') delete P.reviews[it.id]; else P.reviews[it.id] = normReview(body) } // read once, not live: show it now
        UI.toast(st === 'waiting' ? 'Moved back to waiting.' : st === 'approved' ? 'Approved.' : 'Marked “Not used”.')
        render()
      }, function (e) {
        delete V.busy[it.key]
        sectionMsg('That did not save. ' + (e && e.message || C.errorText(e, 'db')), 'warn')
        render()
      })
    }
    /** Deletes the photos one by one (the ones this viewer may not delete are counted and skipped), stopping at any other error. */
    function deletePhotos(ids) {
      var a = V.info && V.info.assets, skipped = 0, k = 0
      if (!ids.length) return Promise.resolve(0)
      if (!a || typeof a.delete !== 'function') return Promise.resolve(ids.length)
      function next() {
        if (k >= ids.length) return Promise.resolve(skipped)
        var id = ids[k++]
        return C.withTimeout(Promise.resolve().then(function () { return a.delete(id) }), C.T.call).then(next, function (e) {
          if (e && e.code === 'not_uploader') { skipped++; return next() }
          throw { code: e && e.code || 'upstream_error', message: C.errorText(e, 'assets'), kind: 'assets' }
        })
      }
      return next()
    }
    /** The photo ids of it that no other submission on this page shows. A submission's photo list is written by its sender, so it
        may name someone else's photo; deleting the submission must not delete that one. */
    function unshared(it) {
      var used = Object.create(null), lists = V.mode === 'owner' ? Object.keys(V.people).map(function (u) { return V.people[u].items }) : [V.own]
      lists.forEach(function (items) { Object.keys(items).forEach(function (k) { var x = items[k]; if (x.key !== it.key) x.photos.forEach(function (p) { used[p.id] = 1 }) }) })
      return it.photos.map(function (p) { return p.id }).filter(function (id, k, all) { return !used[id] && all.indexOf(id) === k })
    }
    function del(it) {
      if (V.busy[it.key]) return
      var owner = V.mode === 'owner', mine = it.uid === V.info.uid, n = it.photos.length
      var what = n ? 'Its note and ' + plural(n, 'photo', 'photos') : 'Its note'
      UI.confirm('Delete this submission?', what + (owner && !mine ? ', and your review of it,' : '') + ' will be deleted for good. This can\'t be undone.', 'Delete', true).then(function (yes) {
        if (!yes || !V.alive || V.busy[it.key]) return
        var before = ownCount()
        V.busy[it.key] = 'delete'
        sectionMsg('')
        render()
        deletePhotos(unshared(it)).then(function (skipped) {
          return C.remove('teacher/' + it.uid + '/items/' + it.id).then(function () {
            var tail = []
            if (owner) tail.push(C.remove('review/' + it.uid + '/items/' + it.id).then(null, function () {}))
            var P = owner && V.people[it.uid]
            if (P && !P.unsub) { delete P.items[it.id]; delete P.reviews[it.id] } // read once, not live: take it off the list now
            if (mine) tail.push(C.touchIndex('teacher', Math.max(0, before - 1)).then(null, function () {}))
            return Promise.all(tail).then(function () { return skipped })
          })
        }).then(function (skipped) {
          delete V.busy[it.key]
          if (skipped) sectionMsg('Deleted. ' + (skipped === 1 ? 'One photo' : skipped + ' photos') + ' could not be removed from the page\'s storage from here.' +
            (owner ? '' : ' Nobody sees ' + (skipped === 1 ? 'it' : 'them') + ' in this tab, and the page owner can remove ' + (skipped === 1 ? 'it.' : 'them.')), 'warn')
          UI.toast('Deleted.')
          render()
        }, function (e) {
          delete V.busy[it.key]
          sectionMsg('That submission was not deleted. ' + (e && e.message || C.errorText(e, 'db')), 'warn')
          render()
        })
      })
    }

    // ----- the form -----
    function formSection(owner) {
      var i = V.info, canUp = !!(i.canUpload && i.assets)
      var F = V.form = { photos: [], seq: 0, sending: false }
      var sec = h('section', { class: 'section teacher-send', 'aria-labelledby': 'teacher-send-h' },
        h('div', { class: 'section-head' }, h('h2', { id: 'teacher-send-h', text: owner ? 'Add photos yourself' : 'Send a photo or note' }),
          h('p', { text: owner ? 'For photos a friend sent you another way, like by text.' : 'The page owner reviews each one.' })))
      if (i.canWrite === false) { sec.appendChild(note('Your access is view-only right now, so nothing can be added here.', 'warn')); return sec }
      function err(k) { return h('p', { class: 'teacher-err', id: 'teacher-' + k + '-err' }) }
      var errs = { unit: err('unit'), kind: err('kind'), label: err('label'), note: err('note'), photos: err('photos') }
      // unit and topic
      var unitSel = h('select', { id: 'teacher-unit', required: true, 'aria-required': 'true', 'aria-describedby': 'teacher-unit-err', onchange: function () { fillTopics(); clearErr('unit') } },
        h('option', { value: '', text: 'Choose a unit' }), B.units.map(function (u) { return h('option', { value: String(u.unit), text: 'Unit ' + u.unit + ': ' + u.name }) }))
      var topicSel = h('select', { id: 'teacher-topic', 'aria-describedby': 'teacher-topic-hint', disabled: true })
      function fillTopics() {
        var u = +unitSel.value || 0, keep = topicSel.value
        UI.clear(topicSel)
        topicSel.appendChild(h('option', { value: '', text: u ? 'Not sure, or several topics' : 'Choose a unit first' }))
        B.topics.filter(function (t) { return t.unit === u }).forEach(function (t) { topicSel.appendChild(h('option', { value: t.id, text: t.id + ' ' + t.name })) })
        topicSel.disabled = !u
        topicSel.value = topicOk(keep, u) ? keep : ''
      }
      fillTopics()
      // kind
      var radios = KINDS.map(function (k) { return h('input', { type: 'radio', name: 'teacher-kind', value: k[0], onchange: function () { clearErr('kind') } }) })
      var kindSet = h('fieldset', { class: 'field teacher-kind-set', 'aria-describedby': 'teacher-kind-err' },
        h('legend', { text: 'What is it?' }),
        h('div', { class: 'teacher-kinds' }, KINDS.map(function (k, j) { return h('label', { class: 'teacher-kind' }, radios[j], h('span', { text: k[1] })) })), errs.kind)
      // label and note
      var labelIn = h('input', { type: 'text', id: 'teacher-label', maxlength: String(LABEL_MAX), autocomplete: 'off', 'aria-describedby': 'teacher-label-hint teacher-label-err', oninput: function () { clearErr('label') } })
      var noteIn = h('textarea', { id: 'teacher-note', rows: '5', maxlength: String(NOTE_MAX), 'aria-required': 'true', 'aria-describedby': 'teacher-note-hint teacher-note-count teacher-note-err',
        placeholder: 'For example: Every quiz has one data table with three questions about it. Work is graded on units and significant figures.',
        oninput: function () { counter(); clearErr('note') } })
      var noteCount = h('p', { class: 'fine teacher-counter', id: 'teacher-note-count', 'aria-live': 'off' })
      function counter() { noteCount.textContent = noteIn.value.length + ' of ' + NOTE_MAX + ' characters' }
      counter()
      // photos
      var photoBlock = null, fileIn = null, addBtn = null, prevList = null, photoMsg = null, photoCount = null
      if (canUp) {
        fileIn = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'sr-only teacher-file', tabindex: '-1', 'aria-hidden': 'true',
          onchange: function () { var files = Array.prototype.slice.call(fileIn.files || []); fileIn.value = ''; addFiles(files) } })
        addBtn = UI.btn('Add photos', { cls: 'teacher-add-photos', onclick: function () {
          if (F.photos.length >= MAX_PHOTOS) { setNote(photoMsg, 'This submission already has 6 photos, the most it can hold. Remove one to add another.', 'warn'); return }
          fileIn.click()
        } })
        addBtn.setAttribute('aria-describedby', 'teacher-photos-hint teacher-photos-count teacher-photos-err')
        photoCount = h('span', { class: 'fine', id: 'teacher-photos-count' })
        prevList = h('ul', { class: 'teacher-previews', 'aria-label': 'Photos to send' })
        photoMsg = h('div', { class: 'teacher-photo-msg', role: 'status' })
        photoBlock = h('div', { class: 'field teacher-photos' },
          h('span', { class: 'label', id: 'teacher-photos-label', text: 'Photos (optional, up to 6)' }),
          h('p', { class: 'hint', id: 'teacher-photos-hint', text: 'JPEG or PNG. Crop out names and grades first. Screenshots work too.' }),
          h('div', { class: 'row' }, addBtn, photoCount), fileIn, photoMsg, prevList, errs.photos)
      } else {
        photoBlock = note('This view can\'t upload photos, so describe the format in words.' + (owner ? ' Reloading the page may let you add them.' : ' You can also send the photos to the page owner, and they can add them here.'))
      }
      var sendBtn = UI.btn(owner ? 'Add submission' : 'Send for review', { kind: 'primary', cls: 'teacher-send-btn' })
      sendBtn.type = 'submit'
      var msg = h('div', { class: 'teacher-form-msg', role: 'status', tabindex: '-1' })
      var fs = h('fieldset', { class: 'teacher-fs' },
        h('legend', { class: 'sr-only', text: owner ? 'Add a submission' : 'Send a photo or note' }),
        h('div', { class: 'teacher-pair' },
          h('div', { class: 'field' }, h('label', { class: 'label', for: 'teacher-unit', text: 'Unit' }), unitSel, errs.unit),
          h('div', { class: 'field' }, h('label', { class: 'label', for: 'teacher-topic', text: 'Topic (optional)' }), topicSel,
            h('p', { class: 'hint', id: 'teacher-topic-hint', text: 'Pick one if the page is about a single topic.' }))),
        kindSet,
        h('div', { class: 'field' }, h('label', { class: 'label', for: 'teacher-label', text: 'Class label (optional)' }), labelIn,
          h('p', { class: 'hint', id: 'teacher-label-hint', text: 'Like “Period 3” or “Honors”. Up to 40 characters. No full names.' }), errs.label),
        h('div', { class: 'field' }, h('label', { class: 'label', for: 'teacher-note', text: 'Describe the format' }),
          h('p', { class: 'hint', id: 'teacher-note-hint', text: 'Layout, question types, what is given, how work is graded. 10 to 2,000 characters.' }), noteIn, noteCount, errs.note),
        photoBlock,
        h('div', { class: 'row teacher-send-row' }, sendBtn))
      var form = h('form', { class: 'card teacher-form', novalidate: true, 'aria-labelledby': 'teacher-send-h', onsubmit: submit }, fs, msg)
      sec.appendChild(form)
      drawPreviews()

      function clearErr(k) { if (errs[k].textContent) { errs[k].textContent = ''; var f = fieldOf(k); if (f) f.removeAttribute('aria-invalid') } }
      function fieldOf(k) { return k === 'unit' ? unitSel : k === 'kind' ? radios[0] : k === 'label' ? labelIn : k === 'note' ? noteIn : addBtn }
      function kindVal() { var r = radios.filter(function (x) { return x.checked })[0]; return r ? r.value : '' }
      function formMsg(text, kind) { setNote(msg, text, kind) }

      function addFiles(files) {
        if (!files.length) return
        var room = MAX_PHOTOS - F.photos.length, notes = []
        if (files.length > room) {
          var left = files.length - Math.max(0, room)
          notes.push((left === 1 ? 'One photo was' : left + ' photos were') + ' left out: up to 6 fit in one submission.')
          files = files.slice(0, Math.max(0, room))
        }
        UI.clear(photoMsg)
        clearErr('photos')
        function show() { setNote(photoMsg, notes.join(' '), notes.length ? 'warn' : '') }
        show()
        files.forEach(function (file) {
          var ent = { key: 'p' + (++F.seq), name: cleanName(file && file.name), prep: null, failed: false }
          F.photos.push(ent)
          C.prepImage(file, { maxEdge: 1600, quality: 0.85 }).then(function (prep) {
            if (!V.alive || V.form !== F || F.photos.indexOf(ent) < 0) { C.revoke(prep.previewUrl); return }
            ent.prep = prep
            drawPreviews()
          }, function (e) {
            var k = F.photos.indexOf(ent)
            if (k >= 0) F.photos.splice(k, 1)
            notes.push((ent.name ? ent.name + ': ' : '') + (e && e.message || C.errorText('decode')))
            show()
            drawPreviews()
          })
        })
        drawPreviews()
      }
      function drawPreviews() {
        if (!prevList) return
        var n = F.photos.length
        photoCount.textContent = n ? n + ' of ' + MAX_PHOTOS + ' added' : 'None added'
        syncList(prevList, F.photos.map(function (ent, k) { return { key: ent.key, sig: [!!ent.prep, k, n, ent.failed].join(), data: { ent: ent, k: k, n: n } } }), function (d) {
          var ent = d.ent, label = 'Photo ' + (d.k + 1)
          if (!ent.prep) return h('li', { class: 'teacher-prev' }, h('div', { class: 'teacher-pending', text: 'Preparing…' }))
          var rm = UI.btn('Remove', { cls: 'btn-sm', aria: 'Remove photo ' + (d.k + 1), onclick: function () { removePhoto(ent) } })
          rm.setAttribute('data-act', 'remove')
          return h('li', { class: 'teacher-prev' + (ent.failed ? ' teacher-prev-failed' : '') },
            h('img', { src: ent.prep.previewUrl, alt: label + ' preview' + (ent.failed ? ', did not upload' : ''), width: ent.prep.w, height: ent.prep.h }),
            ent.failed ? h('span', { class: 'teacher-prev-flag', text: 'Did not upload' }) : null, rm)
        }, addBtn)
      }
      function removePhoto(ent) {
        if (F.sending) return
        var k = F.photos.indexOf(ent)
        if (k < 0) return
        F.photos.splice(k, 1)
        if (ent.prep) C.revoke(ent.prep.previewUrl)
        clearErr('photos')
        drawPreviews()
      }
      function resetForm() {
        unitSel.value = ''
        fillTopics()
        radios.forEach(function (r) { r.checked = false })
        labelIn.value = ''
        noteIn.value = ''
        counter()
        F.photos.forEach(function (p) { if (p.prep) C.revoke(p.prep.previewUrl) })
        F.photos = []
        if (photoMsg) UI.clear(photoMsg)
        drawPreviews()
      }
      function uploadAll(list, out) {
        var k = 0
        function next() {
          if (k >= list.length) return Promise.resolve()
          var ent = list[k++], at = k
          formMsg('Uploading ' + at + ' of ' + list.length + '…')
          return C.upload(ent.prep).then(function (r) { out.push({ id: r.id, w: r.w, h: r.h, type: r.type }); return next() }, function (e) {
            ent.failed = true
            throw { code: e && e.code, message: e && e.message || C.errorText(e, 'assets'), photo: at, name: ent.name }
          })
        }
        return next()
      }
      function submit(ev) {
        ev.preventDefault()
        if (F.sending || !V.alive) return
        var f = { unit: +unitSel.value || 0, topic: topicSel.value, kind: kindVal(), label: labelIn.value.trim(), note: noteIn.value,
          pending: F.photos.filter(function (p) { return !p.prep }).length, photos: F.photos.length }
        var e = validate(f), keys = ['unit', 'kind', 'label', 'note', 'photos'].filter(function (k) { return e[k] })
        ;['unit', 'kind', 'label', 'note', 'photos'].forEach(function (k) {
          errs[k].textContent = e[k] || ''
          var el2 = fieldOf(k)
          if (el2) { if (e[k]) el2.setAttribute('aria-invalid', 'true'); else el2.removeAttribute('aria-invalid') }
        })
        if (keys.length) {
          formMsg(keys.length === 1 ? 'Fix the marked field, then send again.' : 'Fix the ' + keys.length + ' marked fields, then send again.', 'warn')
          var first = fieldOf(keys[0])
          if (first) first.focus()
          return
        }
        if (!C.mayWrite()) { formMsg(C.errorText(V.info.uid ? 'read_only' : 'signed_out'), 'warn'); return }
        var uid = V.info.uid, id = C.newId(), now = Date.now(), list = F.photos.slice(), done = []
        list.forEach(function (p) { p.failed = false })
        F.sending = true
        fs.disabled = true
        drawPreviews()
        formMsg('Sending…')
        C.touchIndex('teacher', ownCount() + 1).then(function () { return uploadAll(list, done) }).then(function () {
          formMsg('Saving…')
          return C.save('teacher/' + uid + '/items/' + id, { v: 1, unit: f.unit, topic: topicOk(f.topic, f.unit) ? f.topic : '', kind: f.kind, label: f.label,
            note: f.note.trim(), photos: done, created: now, updated: now })
        }).then(function () {
          F.sending = false
          fs.disabled = false
          V.justSent = uid + '~' + id
          resetForm()
          formMsg(owner ? 'Added. It is in the review list above, waiting for review.' : 'Sent. It is in “Your submissions” below, waiting for review.', 'ok')
          UI.toast(owner ? 'Added for review.' : 'Sent for review.')
          if (V.alive && msg.isConnected) try { msg.focus() } catch (x) {}
          render()
        }, function (err2) {
          F.sending = false
          fs.disabled = false
          if (done.length) deletePhotos(done.map(function (p) { return p.id })).then(null, function () {}) // no half submission: remove what this try uploaded
          var text = err2 && err2.photo
            ? 'Photo ' + err2.photo + ' of ' + list.length + (err2.name ? ' (' + err2.name + ')' : '') + ' could not be uploaded. ' + err2.message + ' Nothing was sent. Remove or replace that photo, then send again.'
            : 'This was not sent. ' + (err2 && err2.message || C.errorText(err2, 'db'))
          drawPreviews()
          formMsg(text, 'warn')
          if (V.alive && msg.isConnected) try { msg.focus() } catch (x) {}
        })
      }
      return sec
    }
  }
})(window)
