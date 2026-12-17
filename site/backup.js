/* Backups of the student's progress (App.Backup): "Back up my progress" and "Restore from a backup" on the Progress tab (#history).
   Progress is saved automatically (the person's database record for this page, else this browser), but a browser can be cleared and
   a reset cannot be undone, and the Daily review only works if its history lasts for months. A backup is a copy the student keeps:
   a backup code (JSON text) copied to the clipboard and, where the browser allows, downloaded as a .json file.

   What a backup holds: every document the app saves through Store.
     state           results, finished tests, mastery, seen questions, Adaptive progress, free-response scores, preferences
     session         the test in progress (when there is one)
     att-<id>        the finished attempts that can be reopened (state.kept)
     frqw-<id>       free-response work: typed answers, sketches, rubric ticks (every question that has a document)
     learn           Learn progress: lessons opened and done, quick-check answers
     recall, recall-u<1–9>  the Daily review: added topics, settings, log and every item's schedule
   Not included: Ask Claude questions and Teacher format photos (the page's shared database keeps those; they are not progress).
   A backup is made only when every document could be read for certain (Store.readSure): one left out because its read failed
   would be erased by a restore, so such a backup is refused and the student is asked to try again.

   Format: { kind: 'apchem-backup', v: 1, at: ms, docs: { name: document } }. Restoring checks the format first (validate: the kind,
   a version this page reads, a usable "state", known document names only, Daily review documents this page can read), shows what
   the backup holds and asks before overwriting. It then saves every document of the backup, erases the ones the backup does not
   have (so the result is exactly the backup: no stray attempt or answer from before), waits for the saves to finish (never reloading
   while a write is still on its way) and reloads the page, so every tab reads the restored progress from the start. A view that
   cannot save (Store mode 'memory') cannot restore.
   The DOM-free part (names, validate, summary) is tested by tests/backup.test.mjs. */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI && UI.h, Store = g.Store
  var App = g.App = g.App || {}
  var KIND = 'apchem-backup', V = 1, FRQW = 'frqw-'
  var UNITS = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  var NAME = /^(state|session|learn|recall|recall-u[1-9]|att-[A-Za-z0-9_-]{1,40}|frqw-[A-Za-z0-9._-]{1,60})$/

  // ---------- no DOM ----------
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x) }
  function uniq(list) { return list.filter(function (x, i) { return list.indexOf(x) === i }) }
  /** The names of every document the app may have saved, from the saved state (attempts kept, free-response drafts) and the bank. */
  function docNames(state, frqIds) {
    state = state || {}
    var att = (Array.isArray(state.kept) ? state.kept : []).map(function (id) { return 'att-' + id })
    var frq = uniq((frqIds || []).concat(Object.keys(isObj(state.frqDraft) ? state.frqDraft : {}))).map(function (id) { return FRQW + id })
    return ['state', 'session', 'learn', 'recall'].concat(UNITS.map(function (u) { return 'recall-u' + u }), att, frq).filter(function (n) { return NAME.test(n) })
  }
  /** Checks a parsed backup. Returns { ok: true, docs, dropped, info } or { ok: false, error } (error: a sentence for the student).
      recallVersion: the Daily review format this page reads (newer review documents are refused). */
  function validate(b, recallVersion) {
    if (!isObj(b) || b.kind !== KIND || !isObj(b.docs)) return { ok: false, error: 'This is not a backup of this app. Paste the whole backup code, from the first { to the last }.' }
    if (typeof b.v !== 'number' || b.v > V) return { ok: false, error: 'This backup was made by a newer version of this page. Reload the page and try again.' }
    if (!isObj(b.docs.state)) return { ok: false, error: 'This backup has no saved progress in it, so there is nothing to restore.' }
    var docs = {}, dropped = []
    Object.keys(b.docs).forEach(function (n) { if (NAME.test(n) && isObj(b.docs[n])) docs[n] = b.docs[n]; else dropped.push(n) })
    var newer = Object.keys(docs).filter(function (n) { return /^recall/.test(n) && typeof docs[n].v === 'number' && docs[n].v > (recallVersion || 1) })
    if (newer.length) return { ok: false, error: 'The Daily review in this backup was saved by a newer version of this page. Reload the page and try again.' }
    return { ok: true, docs: docs, dropped: dropped, info: summary(b, docs) }
  }
  /** What a backup holds, in numbers: { at, tests, answered, lessons, reviewTopics, reviewItems, frq, docs }. */
  function summary(b, docs) {
    var st = docs.state || {}, learn = docs.learn || {}, rc = docs.recall || {}, items = 0
    UNITS.forEach(function (u) { var d = docs['recall-u' + u]; if (d && isObj(d.s)) items += Object.keys(d.s).length })
    return { at: typeof b.at === 'number' ? b.at : 0, tests: Array.isArray(st.history) ? st.history.length : 0,
      answered: isObj(st.seen) ? Object.keys(st.seen).length : 0,
      lessons: isObj(learn.done) ? Object.keys(learn.done).length : 0,
      reviewTopics: isObj(rc.topics) ? Object.keys(rc.topics).length : 0, reviewItems: items,
      frq: Object.keys(docs).filter(function (n) { return n.indexOf(FRQW) === 0 }).length, docs: Object.keys(docs).length }
  }
  /** Parses a backup code (the JSON text, with anything pasted around it ignored). */
  function parse(text, recallVersion) {
    var s = String(text || ''), i = s.indexOf('{'), j = s.lastIndexOf('}')
    if (i < 0 || j < i) return { ok: false, error: 'Paste a backup code, or choose a backup file.' }
    var b
    try { b = JSON.parse(s.slice(i, j + 1)) } catch (e) { return { ok: false, error: 'This backup code is incomplete or changed (it is not valid JSON). Copy it again, all of it.' } }
    return validate(b, recallVersion)
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')) }
  /** The backup in one sentence: "12 finished tests, 340 questions answered, 8 lessons done, 6 topics in Daily review". */
  function describe(info) {
    return [plural(info.tests, 'finished test'), plural(info.answered, 'question') + ' answered', plural(info.lessons, 'lesson') + ' done',
      plural(info.reviewTopics, 'topic') + ' in Daily review' + (info.reviewItems ? ' (' + plural(info.reviewItems, 'item') + ' scheduled)' : ''),
      info.frq ? plural(info.frq, 'free-response question') + ' with saved work' : ''].filter(Boolean).join(', ')
  }

  App.Backup = { KIND: KIND, V: V, NAME: NAME, docNames: docNames, validate: validate, parse: parse, summary: summary, describe: describe }
  if (!h) return // loaded without the DOM helpers (Node tests)

  // ---------- collecting and restoring ----------
  function S() { return App.S || {} }
  function recallVersion() { return App.Recall && App.Recall.core ? App.Recall.core.VERSION : 1 }
  /** Resolves the backup of everything saved now. Documents already in memory are taken from there (the latest), the others read. */
  function collect() {
    var st = S().state, B = S().B || { frq: {} }, docs = {}
    Store.flushAll()
    var names = docNames(st, Object.keys(B.frq || {}))
    return Promise.all(names.map(function (n) {
      var v = null
      if (n === 'state') v = st
      else if (n === 'session') v = S().session || null
      // free-response work being typed is newest in memory, but only when its document was read for certain (else what is in
      // memory is this visit's typing alone); Learn progress is read through Store, whose copy is the object Learn keeps
      // (Store.readSure re-reads a document whose earlier read was not certain)
      else if (n.indexOf(FRQW) === 0 && App.frqWork && App.frqWork.get(n.slice(FRQW.length)) && App.frqWork.sure(n.slice(FRQW.length))) v = App.frqWork.get(n.slice(FRQW.length))
      if (v || n === 'session') return Promise.resolve({ value: v, sure: true })
      // A document whose read failed must not be left out silently: restoring the backup erases what it does not hold, so a
      // missing Daily review or Learn document would be wiped. Such a backup is refused instead (the student tries again).
      // (Learn progress that was never saved, e.g. nothing done yet, is taken from Learn once the read is certain)
      if (Store.readSure) return Store.readSure(n).then(function (r) { return n === 'learn' && r.sure && !isObj(r.value) && App.Learn && App.Learn.progress && App.Learn.progress() ? { value: App.Learn.progress(), sure: true } : r })
      return Store.read(n).then(function (x) { return { value: x, sure: true } }, function () { return { value: null, sure: false } })
    })).then(function (vals) {
      var unread = names.filter(function (n, i) { return !vals[i] || !vals[i].sure })
      if (unread.length) { var e = new Error('could not read ' + unread.join(', ')); e.unread = unread; throw e }
      names.forEach(function (n, i) { if (isObj(vals[i].value)) docs[n] = vals[i].value })
      return JSON.parse(JSON.stringify({ kind: KIND, v: V, at: Date.now(), docs: docs }))
    })
  }
  /** Replaces the saved progress with a checked backup (validate's result), then reloads the page. */
  function apply(res) {
    var st = S().state || {}, B = S().B || { frq: {} }, docs = res.docs
    // what is saved now but not in the backup is erased, so the progress becomes exactly the backup
    docNames(st, Object.keys(B.frq || {})).forEach(function (n) { if (!(n in docs)) Store.save(n, null) })
    Object.keys(docs).forEach(function (n) { Store.save(n, docs[n], 0) })
    // the open test would be saved again when the page unloads (app.js pagehide): the restored one is already saved
    if (App.S) { App.S.session = null; if (App.normalizeState) App.S.state = App.normalizeState(JSON.parse(JSON.stringify(docs.state))) }
    Store.flushAll()
    return Store.idle(15000)
  }

  // ---------- the Progress tab's section ----------
  function stamp(ms) { var d = new Date(ms || Date.now()); function p(n) { return (n < 10 ? '0' : '') + n } return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) }
  function copyText(text, area) {
    function fallback() {
      try { area.hidden = false; area.focus(); area.select(); return document.execCommand && document.execCommand('copy') ? Promise.resolve(true) : Promise.resolve(false) } catch (e) { return Promise.resolve(false) }
    }
    if (g.navigator && g.navigator.clipboard && typeof g.navigator.clipboard.writeText === 'function') return g.navigator.clipboard.writeText(text).then(function () { return true }, fallback)
    return fallback()
  }
  function download(text, name) {
    try {
      var url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
      var a = h('a', { href: url, download: name, hidden: true })
      document.body.appendChild(a); a.click()
      setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a) }, 1000)
      return true
    } catch (e) { return false }
  }
  function section() {
    var canSave = Store.mode() !== 'memory'
    var status = h('p', { class: 'fine bk-status', role: 'status', 'aria-live': 'polite' })
    function say(msg) { status.textContent = ''; setTimeout(function () { status.textContent = msg }, 30) }

    // back up
    var code = h('textarea', { id: 'bk-code', class: 'bk-code', readonly: true, rows: 4, spellcheck: 'false', 'aria-describedby': 'bk-code-hint' })
    var outBox = h('div', { class: 'bk-out', hidden: true },
      h('label', { class: 'label', for: 'bk-code', text: 'Your backup code' }), code,
      h('p', { class: 'fine', id: 'bk-code-hint', text: 'Keep it somewhere safe: a note, an email to yourself or a file. It holds your progress only, nothing else about you.' }),
      h('div', { class: 'row' },
        UI.btn('Copy the code', { cls: 'btn-sm', icon: 'copy', onclick: function () { copyText(code.value, code).then(function (ok) { say(ok ? 'Backup code copied. Paste it somewhere safe.' : 'Copying is blocked here: select the code above and copy it yourself.') }) } }),
        UI.btn('Download as a file', { cls: 'btn-sm', icon: 'download', onclick: function () { say(download(code.value, 'apchem-progress-' + stamp() + '.json') ? 'Download started (apchem-progress-' + stamp() + '.json). If no file appears, copy the code instead.' : 'Downloads are blocked here: copy the code instead.') } })))
    var backBtn = UI.btn('Back up my progress', { kind: 'primary', icon: 'download', onclick: function () {
      backBtn.disabled = true
      say('Collecting your progress…')
      collect().then(function (b) {
        var text = JSON.stringify(b)
        code.value = text
        outBox.hidden = false
        say('Backup ready: ' + describe(summary(b, b.docs)) + '.')
        return copyText(text, code).then(function (ok) { if (ok) say('Backup ready and copied: ' + describe(summary(b, b.docs)) + '. Paste it somewhere safe, or download it as a file.') })
      }).catch(function (e) {
        if (g.console) console.error(e)
        say(e && e.unread ? 'Part of your saved progress could not be read just now, so no backup was made (it would have been incomplete). Check your connection and try again.' : 'The backup could not be made just now. Try again.')
      }).then(function () { backBtn.disabled = false })
    } })

    // restore
    var paste = h('textarea', { id: 'bk-paste', class: 'bk-code', rows: 4, spellcheck: 'false', placeholder: '{"kind":"apchem-backup", …}' })
    var file = h('input', { type: 'file', id: 'bk-file', accept: '.json,application/json,text/plain', class: 'bk-file' })
    var err = h('p', { class: 'note note-warn bk-err', role: 'alert', hidden: true })
    function fail(msg) { err.textContent = msg; err.hidden = false }
    file.addEventListener('change', function () {
      var f = file.files && file.files[0]
      if (!f) return
      var rd = new FileReader()
      rd.onload = function () { paste.value = String(rd.result || ''); err.hidden = true; say('File read: ' + f.name + '. Press "Check and restore".') }
      rd.onerror = function () { fail('That file could not be read.') }
      rd.readAsText(f)
    })
    function restore() {
      err.hidden = true
      var res = parse(paste.value, recallVersion())
      if (!res.ok) { fail(res.error); paste.focus(); return }
      var info = res.info
      var body = h('div', { class: 'stack' },
        h('p', { class: 'dlg-msg', text: 'This backup is from ' + (info.at ? UI.fmtDate(info.at) : 'an unknown date') + ' and holds ' + describe(info) + '.' }),
        h('p', { class: 'dlg-msg', text: 'Restoring replaces all of your progress here with it: results and finished tests, practice answers, free-response work, Learn progress and your Daily review history. Anything you did after the backup was made is lost. The page reloads when it is done.' }),
        res.dropped.length ? h('p', { class: 'fine', text: plural(res.dropped.length, 'part') + ' of the backup that this page does not use will be left out.' }) : null)
      UI.dialog({ title: 'Restore this backup?', body: body, actions: [{ label: 'Cancel', value: false }, { label: 'Replace my progress', kind: 'danger', value: true }] }).then(function (yes) {
        if (yes !== true) return
        say('Restoring…')
        restoreBtn.disabled = true
        // Reload only once every save has finished: a reload while a write is still on its way would drop it, and the page would
        // then read a mix of the old progress and the backup. A slow connection gets one more, longer wait before the student is asked.
        apply(res).then(function (done) {
          if (done) return true
          say('Still saving the restored progress… Keep this page open.')
          return Store.idle(60000)
        }).then(function (done) {
          if (!done) { say('The restored progress is still being saved. Keep this page open for a minute, then reload it.'); restoreBtn.disabled = false; return }
          UI.toast('Progress restored. Reloading…')
          setTimeout(function () { try { g.location.reload() } catch (e) {} }, 700)
        })
      })
    }
    var restoreBtn = UI.btn('Check and restore', { kind: 'primary', cls: 'btn-sm', icon: 'refresh', disabled: !canSave, onclick: restore })
    var inBox = h('div', { class: 'bk-in', hidden: true },
      h('label', { class: 'label', for: 'bk-paste', text: 'Paste a backup code' }), paste,
      h('div', { class: 'field bk-file-row' }, h('label', { class: 'label', for: 'bk-file', text: 'Or choose a backup file' }), file),
      err,
      h('div', { class: 'row' }, restoreBtn, UI.btn('Cancel', { cls: 'btn-sm', kind: 'ghost', onclick: function () { inBox.hidden = true; err.hidden = true; openBtn.setAttribute('aria-expanded', 'false'); openBtn.focus() } })))
    var openBtn = UI.btn('Restore from a backup', { icon: 'refresh', disabled: !canSave, onclick: function () {
      inBox.hidden = !inBox.hidden
      openBtn.setAttribute('aria-expanded', inBox.hidden ? 'false' : 'true')
      if (!inBox.hidden) paste.focus()
    } })
    openBtn.setAttribute('aria-expanded', 'false')
    openBtn.setAttribute('aria-controls', 'bk-in')
    inBox.id = 'bk-in'

    return h('section', { class: 'section bk-sec', id: 'backup', 'aria-labelledby': 'h-backup' },
      h('div', { class: 'section-head' }, h('h2', { id: 'h-backup', text: 'Back up your progress' }),
        h('p', { text: 'A copy you keep, to move to another browser or to be safe for the long term.' })),
      h('div', { class: 'card bk-card' },
        h('p', { class: 'bk-lede', text: (App.saveText ? App.saveText() + ' ' : '') + 'A backup also keeps your tests and results, practice answers, free-response work, lessons and quick checks, and your Daily review history in one code you can restore later.' }),
        canSave ? null : h('p', { class: 'note', text: 'This view cannot save progress, so a backup cannot be restored here. You can still make one.' }),
        h('div', { class: 'row bk-acts' }, backBtn, openBtn),
        status, outBox, inBox))
  }
  App.Backup.collect = collect
  App.Backup.apply = apply
  App.Backup.section = section
})(typeof window !== 'undefined' ? window : globalThis)
