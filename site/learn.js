/* Learn tab (#learn): a full lesson for every topic of the course (Units 1–9), written to docs/LESSON_GUIDE.md.
   Three pages:
   - #learn            the course map: the nine units with their exam weight and how many lessons are learned, and a
                       "Continue where you left off" button (the next unfinished lesson after the last one opened);
   - #learn-u<unit>    a unit page: the unit overview (overview, big ideas, path), then every topic with its minutes, hook and goals;
   - #learn-<topicId>  a lesson: hook, goals, the teaching sections with figures and callouts, key terms, worked examples revealed one
                       step at a time, common mistakes, the little things, the exam, quick checks with instant feedback, the summary,
                       then "Mark as learned", practice, the review card, the study guide and the previous / next lesson.
   An id the bank does not have arrives as arg.unknown (the course map opens and says so).
   Data: data/lessons.json (an index: unit overviews and one outline per lesson, written by tools/build.mjs) is read the first time the
   tab opens; data/lessons-u<unit>.json (the full lessons of one unit) when a lesson of that unit opens. Lessons arrive topic by topic,
   so every page copes with a unit that has few or none: such a topic shows "Lesson coming soon" with its review card and practice.
   Progress is its own document, "learn", saved through Store like every other document (the person's database record, else this
   browser): { v: 1, done: { topicId: ms }, last: { topic, at } | null, checks: { topicId: { a: [chosen choice or null per quick
   check], at } }, updated }. A lesson counts as learned when the student presses "Mark as learned" or has answered every quick check.
   Reset progress (App.emit('reset')) deletes it.
   The DOM-free helpers are App.Learn.* (tested by tests/learn.test.mjs); the view is App.views.learn. Styles (screen, phone, dark and
   print) are in learn.css. Class name note: never use the class "topic" here (the Topics view's tests count .topic elements). */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI && UI.h, Fig = g.Fig, Store = g.Store
  var App = g.App = g.App || {}
  App.views = App.views || {}

  var DOC = 'learn'
  var LETTERS = 'ABCDEFGH'

  // ---------- saved progress (no DOM) ----------
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x) }
  function empty() { return { v: 1, done: {}, last: null, checks: {}, updated: 0 } }
  /** Repairs a stored progress record (anything missing or damaged becomes empty). Returns the same object when it was usable. */
  function normalize(d) {
    if (!isObj(d)) d = empty()
    d.v = 1
    if (!isObj(d.done)) d.done = {}
    Object.keys(d.done).forEach(function (t) { var v = +d.done[t]; if (v > 0) d.done[t] = v; else delete d.done[t] })
    d.last = isObj(d.last) && typeof d.last.topic === 'string' && d.last.topic ? { topic: d.last.topic, at: +d.last.at || 0 } : null
    if (!isObj(d.checks)) d.checks = {}
    Object.keys(d.checks).forEach(function (t) {
      var c = d.checks[t]
      if (!isObj(c) || !Array.isArray(c.a)) { delete d.checks[t]; return }
      d.checks[t] = { a: c.a.map(function (x) { return typeof x === 'number' && x >= 0 && x % 1 === 0 ? x : null }), at: +c.at || 0 }
    })
    d.updated = +d.updated || 0
    return d
  }
  /** Combines the stored record with one kept in this browser (a visit that could not reach the database): learned lessons are
      joined (a lesson un-marked on one side only comes back, which loses nothing a student needs), the later "last opened" wins,
      and per lesson the later set of quick-check answers wins. */
  function merge(name, stored, local) {
    var a = normalize(stored), b = normalize(local)
    Object.keys(b.done).forEach(function (t) { a.done[t] = Math.max(a.done[t] || 0, b.done[t]) })
    if (b.last && (!a.last || b.last.at > a.last.at)) a.last = b.last
    Object.keys(b.checks).forEach(function (t) { if (!a.checks[t] || b.checks[t].at > a.checks[t].at) a.checks[t] = b.checks[t] })
    a.updated = Math.max(a.updated, b.updated)
    return a
  }

  // ---------- the lesson index (no DOM) ----------
  /** Makes the index safe to read: { units: [overview], lessons: [outline] } with arrays everywhere. */
  function normIndex(d) {
    d = isObj(d) ? d : {}
    var units = Array.isArray(d.units) ? d.units.filter(function (u) { return isObj(u) && u.unit }) : []
    var lessons = Array.isArray(d.lessons) ? d.lessons.filter(function (l) { return isObj(l) && typeof l.topic === 'string' }) : []
    lessons.forEach(function (l) {
      if (!Array.isArray(l.goals)) l.goals = []
      if (!Array.isArray(l.sections)) l.sections = []
      l.unit = +l.unit || +String(l.topic).split('.')[0]
    })
    units.forEach(function (u) { if (!Array.isArray(u.bigIdeas)) u.bigIdeas = [] })
    return { units: units, lessons: lessons }
  }
  /** { topicId: outline } for the lessons in the index. */
  function lessonMap(idx) { var m = {}; ((idx && idx.lessons) || []).forEach(function (l) { m[l.topic] = l }); return m }
  /** The overview of a unit from the index, or null. */
  function overviewOf(idx, unit) { return ((idx && idx.units) || []).filter(function (u) { return u.unit === unit })[0] || null }
  /** Counts for one unit: { topics, lessons (written so far), done (topics marked learned), minutes (of the written lessons) }. */
  function unitProgress(topics, idx, prog, unit) {
    var have = lessonMap(idx), r = { topics: 0, lessons: 0, done: 0, minutes: 0 }
    topics.forEach(function (t) {
      if (t.unit !== unit) return
      r.topics++
      if (have[t.id]) { r.lessons++; r.minutes += +have[t.id].minutes || 0 }
      if (prog && prog.done[t.id]) r.done++
    })
    return r
  }
  /** The lesson to continue with: the last lesson opened when it is not learned yet, else the next unlearned lesson after it in course
      order (wrapping round to Unit 1). With nothing opened yet, the first unlearned lesson. null when every written lesson is learned
      (or none is written). topics: the bank's topics in course order. */
  function nextLesson(topics, idx, prog) {
    var have = lessonMap(idx), order = topics.filter(function (t) { return have[t.id] }).map(function (t) { return t.id })
    if (!order.length) return null
    var done = (prog && prog.done) || {}, start = 0, last = prog && prog.last
    if (last) {
      var i = order.indexOf(last.topic)
      if (i >= 0) start = done[last.topic] ? i + 1 : i
      else { // the last topic opened has no lesson (yet): the first lesson after it in course order
        var pos = {}
        topics.forEach(function (t, k) { pos[t.id] = k })
        if (last.topic in pos) { start = order.length; order.some(function (id, k) { if (pos[id] > pos[last.topic]) { start = k; return true } return false }) }
      }
    }
    for (var k = 0; k < order.length; k++) { var id = order[(start + k) % order.length]; if (!done[id]) return id }
    return null
  }
  /** The written lessons just before and after a topic in course order (the topic itself need not have a lesson): { prev, next } ids or null. */
  function neighbours(topics, idx, topicId) {
    var have = lessonMap(idx), i = -1, r = { prev: null, next: null }
    topics.forEach(function (t, k) { if (t.id === topicId) i = k })
    if (i < 0) return r
    for (var a = i - 1; a >= 0; a--) if (have[topics[a].id]) { r.prev = topics[a].id; break }
    for (var b = i + 1; b < topics.length; b++) if (have[topics[b].id]) { r.next = topics[b].id; break }
    return r
  }
  /** The saved quick-check answers of a lesson, one per check (null = not answered). A saved list that no longer fits the lesson (it was
      rewritten with a different number of checks, or a choice index is out of range) is ignored. */
  function answersFor(lesson, prog) {
    var checks = (lesson && lesson.checks) || [], saved = prog && prog.checks[lesson.topic]
    var out = checks.map(function () { return null })
    if (!saved || saved.a.length !== checks.length) return out
    if (saved.a.some(function (x, i) { return x !== null && !(x < checks[i].choices.length) })) return out
    return saved.a.slice()
  }
  /** { total, answered, correct } for a lesson's quick checks and a list of chosen choices. */
  function checkScore(lesson, answers) {
    var checks = (lesson && lesson.checks) || [], r = { total: checks.length, answered: 0, correct: 0 }
    checks.forEach(function (c, i) { var a = answers && answers[i]; if (a === null || a === undefined) return; r.answered++; if (a === c.answer) r.correct++ })
    return r
  }
  /** The score line under the quick checks. */
  function scoreText(s) {
    if (!s.total) return ''
    if (!s.answered) return 'Answer the ' + (s.total === 1 ? 'quick check' : s.total + ' quick checks') + ' to finish the lesson.'
    return s.correct + ' of ' + s.total + ' correct' + (s.answered < s.total ? ' · ' + (s.total - s.answered) + ' still to answer' : '')
  }
  App.Learn = { empty: empty, normalize: normalize, merge: merge, normIndex: normIndex, lessonMap: lessonMap, overviewOf: overviewOf, unitProgress: unitProgress,
    nextLesson: nextLesson, neighbours: neighbours, answersFor: answersFor, checkScore: checkScore, scoreText: scoreText, DOC: DOC }

  // ---------- loading ----------
  var cache = { idx: null, idxP: null, units: {}, unitP: {}, prog: null, progP: null }
  function getJson(name) { return fetch('data/' + name + '.json').then(function (r) { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json() }) }
  /** Resolves the lesson index ({ units, lessons }, empty when it cannot be read; a failed read is tried again next time). */
  function loadIndex() {
    if (cache.idx) return Promise.resolve(cache.idx)
    if (!cache.idxP) {
      cache.idxP = getJson('lessons').then(function (d) { cache.idx = normIndex(d); return cache.idx }, function (e) {
        cache.idxP = null
        if (g.console) console.warn('Lessons index not loaded: ' + e.message)
        return { units: [], lessons: [], failed: true }
      })
    }
    return cache.idxP
  }
  /** Resolves { topicId: full lesson } for a unit ({} when the unit has no lesson yet; { failed: true } when its file cannot be read). */
  function loadUnit(unit, idx) {
    if (cache.units[unit]) return Promise.resolve(cache.units[unit])
    if (!idx.lessons.some(function (l) { return l.unit === unit })) return Promise.resolve({})
    if (!cache.unitP[unit]) {
      cache.unitP[unit] = getJson('lessons-u' + unit).then(function (list) {
        var m = {}
        ;(Array.isArray(list) ? list : []).forEach(function (l) { if (isObj(l) && typeof l.topic === 'string') m[l.topic] = l })
        cache.units[unit] = m
        return m
      }, function () { delete cache.unitP[unit]; return { failed: true } })
    }
    return cache.unitP[unit]
  }
  /** Resolves the progress record (read once per visit; Store.load never rejects). */
  function loadProg() {
    if (cache.prog) return Promise.resolve(cache.prog)
    if (!cache.progP) cache.progP = Store.load(DOC, { merge: merge }).then(function (r) { cache.prog = normalize(r.value); cache.progP = null; return cache.prog })
    return cache.progP
  }
  function saveProg(delay) { if (!cache.prog) return; cache.prog.updated = Date.now(); Store.save(DOC, cache.prog, delay === undefined ? 600 : delay) }
  App.Learn.loadIndex = loadIndex
  App.Learn.progress = function () { return cache.prog }
  App.Learn.flush = function () { Store.flushAll() }
  App.on('reset', function () { cache.prog = empty(); cache.progP = null; Store.save(DOC, null) })

  // ---------- small pieces ----------
  function B() { return App.S.B }
  function topicName(id) { var t = B().topic[id]; return t ? t.id + ' ' + t.name : id }
  function unitOf(n) { return B().units.filter(function (u) { return u.unit === n })[0] || null }
  function sym(n) { return (App.UNIT_SYM && App.UNIT_SYM[n]) || String(n) }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')) }
  function link(href, text, cls, icon) {
    var a = h('a', { href: href, class: cls || null })
    if (icon) a.appendChild(UI.icon(icon))
    a.appendChild(h('span', { text: text }))
    return a
  }
  function srName(el, name) { el.appendChild(h('span', { class: 'sr-only', text: ': ' + name })); return el }
  /** "Learned" or "Not learned yet" as an icon with words (colour is never the only sign). */
  function doneMark(done) {
    return h('span', { class: 'ln-mark' + (done ? ' is-done' : '') , title: done ? 'Learned' : 'Not learned yet' },
      done ? UI.icon('check', 16) : h('span', { class: 'ln-dot', 'aria-hidden': 'true' }),
      h('span', { class: 'sr-only', text: done ? 'Learned' : 'Not learned yet' }))
  }
  function progressBar(done, total, label) {
    var frac = total ? done / total : 0
    return h('div', { class: 'ln-bar', role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(done), 'aria-valuetext': done + ' of ' + total + ' learned' },
      h('i', { style: { width: (done ? Math.max(4, Math.round(frac * 100)) : 0) + '%' } }))
  }
  function crumbs(parts) {
    var p = h('p', { class: 'eyebrow ln-crumbs' })
    parts.forEach(function (x, i) { if (i) p.appendChild(document.createTextNode(' / ')); p.appendChild(x[1] ? h('a', { href: x[1], text: x[0] }) : document.createTextNode(x[0])) })
    return p
  }
  function loadingBox(msg) { return h('div', { class: 'ln-loading', role: 'status' }, h('div', { class: 'spinner' }), h('p', { class: 'muted', text: msg })) }
  /** Scrolls to an element on this page without touching the address (a changed hash would leave the lesson) and focuses its heading. */
  function jumpTo(id) {
    var t = document.getElementById(id)
    if (!t) return
    var head = t.matches('h2, h3, dt') ? t : t.querySelector('h2, h3') || t
    App.focusHead(head)
    t.scrollIntoView({ block: 'start' })
  }
  function practiseLink(id) { return srName(link('#adaptive-' + id, 'Practise this topic', 'btn btn-sm', 'target'), topicName(id)) }
  function guideLink(id) { return srName(link('#guide-' + id, 'Study guide', 'btn btn-sm', 'list'), topicName(id)) }
  function noteBtn(id) {
    if (!B().notes[id]) return null
    return srName(UI.btn('Review card', { cls: 'btn-sm', icon: 'book', onclick: function () { App.openNote(id) } }), topicName(id))
  }

  // ---------- the course map ----------
  function drawMap(page, body, idx, prog, arg) {
    var topics = B().topics, have = lessonMap(idx), next = nextLesson(topics, idx, prog)
    if (arg.unknown) body.appendChild(h('p', { class: 'note ln-unknown', text: 'There is no unit or topic called “' + arg.unknown + '”, so the course map opens.' }))
    if (idx.failed) body.appendChild(h('p', { class: 'note note-warn', text: 'The lessons could not be loaded. Check your connection and open this page again.' }))

    // continue where you left off
    var cont = h('section', { class: 'card ln-continue', 'aria-labelledby': 'ln-cont-h' })
    if (next) {
      var t = B().topic[next], l = have[next]
      cont.appendChild(h('div', { class: 'ln-cont-text' },
        h('h2', { id: 'ln-cont-h', text: prog.last ? 'Continue where you left off' : 'Start with the first lesson' }),
        h('p', null, h('b', { text: t.id + ' ' + t.name })),
        h('p', { class: 'fine', text: 'Unit ' + t.unit + ' · about ' + l.minutes + ' min' + (l.checks ? ' · ' + plural(l.checks, 'quick check') : '') })))
      cont.appendChild(link('#learn-' + next, prog.last ? 'Continue' : 'Start', 'btn btn-primary ln-cont-btn', 'play'))
    } else {
      cont.appendChild(h('div', { class: 'ln-cont-text' },
        h('h2', { id: 'ln-cont-h', text: idx.lessons.length ? 'Every lesson so far is learned' : 'Lessons are on their way' }),
        h('p', { class: 'muted', text: idx.lessons.length ? 'New lessons appear here as they are written. Meanwhile, practise your weak topics or reread a lesson.' : 'The lessons are being written topic by topic. Until they arrive, every topic has a review card and practice questions.' })))
      cont.appendChild(link('#adaptive', 'Adaptive practice', 'btn', 'target'))
    }
    body.appendChild(cont)

    var doneAll = topics.filter(function (t) { return prog.done[t.id] }).length
    body.appendChild(h('p', { class: 'fine ln-overall', text: doneAll + ' of ' + topics.length + ' topics learned · ' + idx.lessons.length + ' of ' + topics.length + ' lessons written so far' }))

    var list = h('ol', { class: 'ln-units', 'aria-label': 'Units' })
    B().units.forEach(function (u) {
      var p = unitProgress(topics, idx, prog, u.unit), id = 'ln-u' + u.unit + '-h'
      var tl = h('ul', { class: 'ln-unit-topics' }, topics.filter(function (t) { return t.unit === u.unit }).map(function (t) {
        var l = have[t.id]
        return h('li', null, doneMark(!!prog.done[t.id]),
          h('a', { href: '#learn-' + t.id }, h('span', { class: 'ln-tid', text: t.id }), ' ', h('span', { text: t.name })),
          l ? h('span', { class: 'fine num ln-mins', text: l.minutes + ' min' }) : h('span', { class: 'chip ln-soon-chip', text: 'coming soon' }))
      }))
      list.appendChild(h('li', { class: 'card ln-unit', 'data-unit': u.unit, 'aria-labelledby': id },
        h('div', { class: 'ln-unit-head' },
          h('span', { class: 'unit-sym', text: sym(u.unit), 'aria-hidden': 'true' }),
          h('div', { class: 'ln-unit-title' },
            h('h2', { id: id }, h('a', { href: '#learn-u' + u.unit, text: 'Unit ' + u.unit + ': ' + u.name })),
            h('p', { class: 'fine', text: [u.weight ? 'AP exam weight ' + u.weight : '', plural(p.topics, 'topic'), p.lessons < p.topics ? p.lessons + ' lessons written' : ''].filter(Boolean).join(' · ') }))),
        h('div', { class: 'ln-unit-prog' }, progressBar(p.done, p.topics, 'Unit ' + u.unit + ' lessons learned'), h('span', { class: 'fine num', text: p.done + ' of ' + p.topics + ' learned' })),
        h('div', { class: 'ln-unit-acts' },
          h('details', { class: 'disclose ln-unit-more' }, h('summary', null, h('span', { text: 'Show the ' + p.topics + ' topics' })), h('div', { class: 'disclose-body' }, tl)),
          srName(link('#learn-u' + u.unit, 'Open Unit ' + u.unit, 'btn btn-sm ln-unit-open', 'right'), u.name))))
    })
    body.appendChild(list)
  }

  // ---------- a unit page ----------
  function drawUnit(page, body, idx, prog, unit) {
    var u = unitOf(unit), topics = B().topics.filter(function (t) { return t.unit === unit }), have = lessonMap(idx), ov = overviewOf(idx, unit)
    var p = unitProgress(B().topics, idx, prog, unit)
    body.appendChild(h('div', { class: 'ln-meta' },
      u.weight ? h('span', { class: 'chip', text: 'AP exam weight ' + u.weight }) : null,
      h('span', { class: 'chip', text: plural(p.topics, 'topic') }),
      p.minutes ? h('span', { class: 'chip', text: 'about ' + UI.fmtMins(p.minutes) + ' of lessons' }) : null,
      h('span', { class: 'chip' + (p.done === p.topics && p.topics ? ' chip-good' : ''), text: p.done + ' of ' + p.topics + ' learned' })))
    body.appendChild(h('div', { class: 'ln-unit-prog ln-unit-prog-top' }, progressBar(p.done, p.topics, 'Unit ' + unit + ' lessons learned')))

    var about = h('section', { class: 'card ln-about', 'aria-labelledby': 'ln-about-h' }, h('h2', { id: 'ln-about-h', text: 'About this unit' }))
    if (ov) {
      about.appendChild(h('div', { class: 'ln-body', rich: ov.overview }))
      if (ov.bigIdeas.length) about.appendChild(h('div', null, h('h3', { class: 'ln-label', text: 'Big ideas' }), h('ul', { class: 'ln-list' }, ov.bigIdeas.map(function (x) { return h('li', { rich: x }) }))))
      if (ov.path) about.appendChild(h('div', null, h('h3', { class: 'ln-label', text: 'How the topics fit together' }), h('div', { class: 'ln-body', rich: ov.path })))
    } else about.appendChild(h('p', { class: 'muted', text: 'The overview of this unit is on its way. The topics below are in the order to study them.' }))
    body.appendChild(about)

    var sec = h('section', { class: 'section ln-topics-sec', 'aria-labelledby': 'ln-topics-h' }, h('div', { class: 'section-head' }, h('h2', { id: 'ln-topics-h', text: 'Topics' }),
      h('p', { text: p.lessons ? 'Read them in order: each lesson builds on the ones before it.' : 'No lesson in this unit is written yet. Each topic has its review card and practice.' })))
    var ol = h('ol', { class: 'ln-tlist' })
    topics.forEach(function (t) {
      var l = have[t.id], done = !!prog.done[t.id], hid = 'ln-t-' + t.id.replace(/\./g, '-')
      ol.appendChild(h('li', { class: 'card ln-tcard' + (done ? ' is-done' : '') + (l ? '' : ' is-soon'), 'data-topic': t.id, 'aria-labelledby': hid },
        h('div', { class: 'ln-tcard-head' }, doneMark(done),
          h('h3', { id: hid }, h('a', { href: '#learn-' + t.id }, h('span', { class: 'ln-tid', text: t.id }), ' ', h('span', { text: t.name }))),
          l ? h('span', { class: 'chip', text: l.minutes + ' min' }) : h('span', { class: 'chip ln-soon-chip', text: 'Lesson coming soon' }),
          done ? h('span', { class: 'chip chip-good', text: 'Learned' }) : null),
        l ? h('p', { class: 'ln-hook-sm', rich: l.hook }) : h('p', { class: 'muted ln-hook-sm', text: 'The lesson for this topic is being written. Until it arrives, read the review card and practise the topic.' }),
        l && l.goals.length ? h('div', { class: 'ln-goals-sm' }, h('p', { class: 'ln-label', text: 'By the end you can' }), h('ul', null, l.goals.map(function (x) { return h('li', { rich: x }) }))) : null,
        h('div', { class: 'ln-acts' },
          l ? srName(link('#learn-' + t.id, done ? 'Read again' : 'Open lesson', 'btn btn-sm' + (done ? '' : ' btn-primary'), done ? 'book' : 'play'), t.id + ' ' + t.name) : null,
          l ? null : noteBtn(t.id),
          l ? null : practiseLink(t.id))))
    })
    sec.appendChild(ol)
    body.appendChild(sec)

    // the units before and after
    var units = B().units, i = units.indexOf(u), prev = units[i - 1], next = units[i + 1]
    body.appendChild(h('nav', { class: 'ln-pager', 'aria-label': 'Other units' },
      prev ? link('#learn-u' + prev.unit, 'Unit ' + prev.unit + ': ' + prev.name, 'btn ln-prev', 'left') : h('span'),
      next ? h('a', { href: '#learn-u' + next.unit, class: 'btn ln-next' }, h('span', { text: 'Unit ' + next.unit + ': ' + next.name }), UI.icon('right')) : h('span')))
  }

  // ---------- a lesson ----------
  /** One teaching section: heading, body, figures and its callout. */
  var CALLOUT = { key: 'Key idea', tip: 'Tip', warning: 'Watch out', exam: 'On the exam' }
  var CALLOUT_ICON = { key: 'bulb', tip: 'spark', warning: 'flag', exam: 'target' }
  function callout(c) {
    var kind = CALLOUT[c.kind] ? c.kind : 'key'
    return h('aside', { class: 'ln-callout ln-callout-' + kind, role: 'note', 'aria-label': CALLOUT[kind] },
      h('p', { class: 'ln-callout-h' }, UI.icon(CALLOUT_ICON[kind], 16), h('span', { text: CALLOUT[kind] })),
      h('p', { rich: c.text }))
  }
  function figs(list) { return list && list.length ? Fig.renderAll(list) : null }

  /** A worked example: the problem, "Try it first", then the steps one at a time and the answer. */
  function example(ex, k, n) {
    var id = 'ln-ex-' + k, steps = ex.steps || [], shown = 0
    var ol = h('ol', { class: 'ln-steps', id: id + '-steps', 'aria-live': 'polite' }, steps.map(function (s) { return h('li', { class: 'ln-step', hidden: true, rich: s }) }))
    var answer = h('div', { class: 'ln-answer', hidden: true, tabindex: '-1' }, h('b', { text: 'Answer: ' }), h('span', { rich: ex.answer }))
    var nextBtn = UI.btn('Show next step', { cls: 'btn-sm', kind: 'primary', icon: 'right', onclick: function () { reveal(shown + 1) } })
    var allBtn = UI.btn('Show all steps', { cls: 'btn-sm', onclick: function () { reveal(steps.length) } })
    var hideBtn = UI.btn('Hide the solution', { cls: 'btn-sm', kind: 'ghost', onclick: function () { reveal(0); nextBtn.focus() } })
    var count = h('span', { class: 'fine num ln-step-count', 'aria-hidden': 'true' })
    ;[nextBtn, allBtn].forEach(function (b) { b.setAttribute('aria-controls', id + '-steps') })
    function reveal(to) {
      var before = shown
      shown = Math.max(0, Math.min(steps.length, to))
      Array.prototype.forEach.call(ol.children, function (li, i) { li.hidden = i >= shown })
      var finished = shown >= steps.length
      answer.hidden = !finished
      nextBtn.hidden = finished; allBtn.hidden = finished; hideBtn.hidden = shown === 0
      count.textContent = shown && !finished ? 'Step ' + shown + ' of ' + steps.length : ''
      if (finished && before < steps.length && to > 0) App.focusHead(answer) // the buttons just disappeared: keep the keyboard on the solution
    }
    reveal(0)
    return h('article', { class: 'ln-ex', id: id, 'aria-labelledby': id + '-h' },
      h('h3', { id: id + '-h' }, h('span', { class: 'ln-ex-n', text: (n > 1 ? 'Example ' + k : 'Example') + ': ' }), h('span', { text: ex.title })),
      h('div', { class: 'ln-body ln-problem', rich: ex.problem }),
      figs(ex.figures),
      h('p', { class: 'ln-try' }, UI.icon('edit', 16), h('span', null, h('b', { text: 'Try it first. ' }), 'Work it out on paper, then check your work one step at a time.')),
      ol, answer,
      h('div', { class: 'ln-ex-acts' }, nextBtn, allBtn, count, hideBtn))
  }

  /** One quick check: the question, the choices as buttons, feedback for the chosen choice, then every rationale on request. */
  function quickCheck(c, i, n, answers, onAnswer) {
    var id = 'ln-q-' + (i + 1), btns = [], picked = null
    var fb = h('div', { class: 'ln-fb', hidden: true, tabindex: '-1' })
    var why = h('ul', { class: 'ln-why', id: id + '-why', hidden: true }, c.choices.map(function (ch, j) {
      var right = j === c.answer
      return h('li', { class: right ? 'is-right' : '' },
        h('p', { class: 'ln-why-c' }, h('b', { text: LETTERS[j] + '. ' }), h('span', { rich: ch }), right ? h('span', { class: 'chip chip-good', text: 'Correct answer' }) : null),
        h('p', { class: 'ln-why-r', rich: c.rationales[j] }))
    }))
    var whyBtn = UI.btn('Explain every choice', { cls: 'btn-sm', kind: 'ghost', icon: 'list', onclick: function () {
      why.hidden = !why.hidden
      whyBtn.setAttribute('aria-expanded', why.hidden ? 'false' : 'true')
      whyBtn.querySelector('span').textContent = why.hidden ? 'Explain every choice' : 'Hide the explanations'
    } })
    whyBtn.setAttribute('aria-expanded', 'false')
    whyBtn.setAttribute('aria-controls', id + '-why')
    whyBtn.hidden = true
    var group = h('div', { class: 'choices ln-choices', role: 'group', 'aria-labelledby': id + '-h' }, c.choices.map(function (ch, j) {
      var tag = h('span', { class: 'choice-tag' })
      var b = h('button', { type: 'button', class: 'choice', onclick: function () { if (picked === null) { pick(j); onAnswer(i, j); App.focusHead(fb) } } },
        h('span', { class: 'letter', 'aria-hidden': 'true', text: LETTERS[j] }),
        h('span', { class: 'choice-body' }, h('span', { class: 'sr-only', text: LETTERS[j] + '. ' }), h('span', { class: 'choice-text', rich: ch }), tag))
      btns.push({ b: b, tag: tag })
      return b
    }))
    function pick(j) {
      picked = j
      var ok = j === c.answer
      btns.forEach(function (x, k) {
        x.b.disabled = true
        x.b.classList.toggle('is-right', k === c.answer)
        x.b.classList.toggle('is-wrong', k === j && !ok)
        UI.clear(x.tag)
        if (k === c.answer) UI.add(x.tag, [UI.icon('check', 14), h('span', { text: k === j ? 'Your answer, correct' : 'Correct answer' })])
        else if (k === j) UI.add(x.tag, [UI.icon('x', 14), h('span', { text: 'Your answer' })])
      })
      UI.clear(fb)
      fb.className = 'ln-fb ' + (ok ? 'is-right' : 'is-wrong')
      fb.appendChild(h('p', { class: 'ln-fb-h' }, UI.icon(ok ? 'check' : 'x', 16), h('span', { text: ok ? 'Right.' : 'Not quite. You chose ' + LETTERS[j] + '.' })))
      fb.appendChild(h('p', { rich: c.rationales[j] }))
      if (!ok) fb.appendChild(h('p', null, h('b', { text: 'The answer is ' + LETTERS[c.answer] + '. ' }), h('span', { rich: c.rationales[c.answer] })))
      fb.hidden = false
      whyBtn.hidden = false
    }
    if (answers[i] !== null && answers[i] !== undefined) pick(answers[i])
    return h('div', { class: 'ln-check', id: id, 'data-check': i },
      h('h3', { id: id + '-h', class: 'ln-qhead' }, h('span', { class: 'ln-qn', text: 'Question ' + (i + 1) + ' of ' + n }), h('span', { class: 'ln-body ln-q', rich: c.q })),
      figs(c.figures), group, fb,
      h('div', { class: 'ln-check-acts' }, whyBtn), why)
  }

  function drawLesson(page, body, idx, prog, L, topicId, hero) {
    var t = B().topic[topicId], u = unitOf(t.unit), nb = neighbours(B().topics, idx, topicId)
    var parts = [] // [id, label] for "On this page"
    var main = h('div', { class: 'ln-main' })
    var learnedChip = h('span', { class: 'chip chip-good ln-learned-chip', hidden: !prog.done[topicId] }, UI.icon('check', 14), h('span', { text: 'Learned' }))

    hero.meta.appendChild(h('span', { class: 'chip', text: 'about ' + L.minutes + ' min' }))
    if (L.checks && L.checks.length) hero.meta.appendChild(h('span', { class: 'chip', text: plural(L.checks.length, 'quick check') }))
    hero.meta.appendChild(learnedChip)
    if (L.builds && L.builds.length) {
      var bl = L.builds.filter(function (x) { return B().topic[x] })
      if (bl.length) hero.el.appendChild(h('p', { class: 'ln-builds' }, h('span', { class: 'ln-label-inline', text: 'Builds on' }),
        bl.map(function (x, i) { return [i ? h('span', { class: 'ln-sep', 'aria-hidden': 'true', text: '·' }) : null, h('a', { href: '#learn-' + x, text: topicName(x) })] })))
    }
    hero.el.appendChild(h('p', { class: 'lede ln-hook', rich: L.hook }))

    function part(id, title, children, cls) {
      parts.push([id, title])
      return h('section', { class: 'ln-part ' + (cls || ''), id: id, 'aria-labelledby': id + '-h' }, h('h2', { id: id + '-h', text: title }), children)
    }
    if (L.goals && L.goals.length) main.appendChild(part('ln-goals', 'By the end you can', h('ul', { class: 'ln-list ln-goal-list' }, L.goals.map(function (x) { return h('li', { rich: x }) })), 'card ln-goals'))
    ;(L.sections || []).forEach(function (s, i) {
      main.appendChild(part('ln-s-' + (i + 1), s.heading, [h('div', { class: 'ln-body', rich: s.body }), figs(s.figures), s.callout ? callout(s.callout) : null], 'ln-sec'))
    })
    if (L.terms && L.terms.length) {
      main.appendChild(part('ln-terms', 'Key terms', h('dl', { class: 'ln-terms' }, L.terms.map(function (x, i) {
        return h('div', { class: 'ln-term', id: 'ln-term-' + (i + 1) }, h('dt', { rich: x.term }), h('dd', { rich: x.def }))
      }))))
    }
    if (L.examples && L.examples.length) main.appendChild(part('ln-examples', L.examples.length === 1 ? 'Worked example' : 'Worked examples', L.examples.map(function (ex, k) { return example(ex, k + 1, L.examples.length) })))
    if (L.mistakes && L.mistakes.length) {
      main.appendChild(part('ln-mistakes', 'Common mistakes', h('ul', { class: 'ln-mistakes' }, L.mistakes.map(function (m) {
        return h('li', null,
          h('p', { class: 'ln-wrong' }, UI.icon('x', 16), h('span', null, h('b', { text: 'Wrong: ' }), h('span', { rich: m.wrong }))),
          h('p', { class: 'ln-right' }, UI.icon('check', 16), h('span', null, h('b', { text: 'Right: ' }), h('span', { rich: m.right }))))
      }))))
    }
    if (L.details && L.details.length) main.appendChild(part('ln-details', 'Little things to remember', h('ul', { class: 'ln-list ln-details' }, L.details.map(function (x) { return h('li', { rich: x }) }))))
    if (L.exam) main.appendChild(part('ln-exam', 'On the AP exam', h('div', { class: 'ln-body', rich: L.exam }), 'ln-exam'))

    // quick checks
    var checks = L.checks || [], answers = answersFor(L, prog)
    var score = h('p', { class: 'ln-score', role: 'status', 'aria-live': 'polite' })
    var again = UI.btn('Try the checks again', { cls: 'btn-sm', kind: 'ghost', icon: 'refresh', onclick: function () {
      delete prog.checks[topicId]
      saveProg(0)
      App.rerender(true) // draws the lesson again with every check open; the learned mark stays
      setTimeout(function () { var q = document.getElementById('ln-checks'); if (q) { q.scrollIntoView({ block: 'start' }); var first = q.querySelector('.choice'); if (first) first.focus() } }, 0)
    } })
    function paintScore() {
      var s = checkScore(L, answers)
      score.textContent = scoreText(s)
      again.hidden = !s.answered
    }
    function onAnswer(i, j) {
      answers[i] = j
      prog.checks[topicId] = { a: answers.slice(), at: Date.now() }
      var s = checkScore(L, answers)
      paintScore()
      if (s.answered === s.total && !prog.done[topicId]) { setDone(true); UI.toast('Every quick check answered: lesson marked as learned.') } else saveProg()
    }
    if (checks.length) {
      main.appendChild(part('ln-checks', 'Quick checks', [h('p', { class: 'fine ln-checks-note', text: 'Choose an answer to see at once whether it is right and why. Answering them all marks the lesson as learned.' }),
        checks.map(function (c, i) { return quickCheck(c, i, checks.length, answers, onAnswer) }), h('div', { class: 'ln-score-row' }, score, again)]))
      paintScore()
    }
    if (L.summary && L.summary.length) main.appendChild(part('ln-summary', 'Summary', h('ul', { class: 'ln-list ln-summary' }, L.summary.map(function (x) { return h('li', { rich: x }) })), 'card ln-summary-card'))

    // the end of the lesson: learned, practice, review card, guide, previous and next
    var markBtn = UI.btn('Mark as learned', { kind: 'primary', icon: 'check', onclick: function () { setDone(!prog.done[topicId]); UI.toast(prog.done[topicId] ? 'Lesson marked as learned.' : 'Lesson no longer marked as learned.') } })
    function setDone(on) {
      if (on) prog.done[topicId] = Date.now(); else delete prog.done[topicId]
      saveProg(0)
      paintDone()
    }
    function paintDone() {
      var on = !!prog.done[topicId]
      markBtn.setAttribute('aria-pressed', on ? 'true' : 'false')
      markBtn.classList.toggle('btn-primary', !on)
      markBtn.classList.toggle('btn-on', on)
      learnedChip.hidden = !on
      endNote.textContent = on ? 'You marked this lesson as learned. It shows with a check mark on the course map.' : 'When you can do everything in “By the end you can”, mark the lesson as learned.'
    }
    var endNote = h('p', { class: 'fine ln-end-note' })
    parts.push(['ln-end', 'Next steps'])
    main.appendChild(h('section', { class: 'card ln-end', id: 'ln-end', 'aria-labelledby': 'ln-end-h' },
      h('h2', { id: 'ln-end-h', text: 'Next steps' }),
      h('div', { class: 'ln-acts' }, markBtn, practiseLink(topicId), noteBtn(topicId), guideLink(topicId)),
      endNote))
    paintDone()
    main.appendChild(pager(nb, u))

    // "On this page": a sticky column on wide screens, a fold-out list above the lesson on narrow ones
    var toc = h('details', { class: 'ln-toc' }, h('summary', { text: 'On this page' }),
      h('ol', null, parts.map(function (p) {
        return h('li', null, h('a', { href: '#learn-' + topicId, 'data-target': p[0], text: p[1], onclick: function (ev) { ev.preventDefault(); if (wide && !wide.matches) toc.open = false; jumpTo(p[0]) } }))
      })))
    var wide = g.matchMedia ? g.matchMedia('(min-width: 1180px)') : null
    function syncToc() { toc.open = !!(wide && wide.matches) }
    syncToc()
    if (wide && wide.addEventListener) { wide.addEventListener('change', syncToc); App.S.cleanup = chain(App.S.cleanup, function () { wide.removeEventListener('change', syncToc) }) }
    body.appendChild(h('div', { class: 'ln-layout' }, h('nav', { class: 'ln-toc-wrap', 'aria-label': 'On this page' }, toc), main))
  }
  function chain(a, b) { return a ? function () { try { a() } catch (e) {} b() } : b }
  /** The previous and next written lessons (with their names), and the unit page in between. */
  function pager(nb, u) {
    function side(id, dir) {
      if (!id) return h('span', { class: 'ln-pager-gap' })
      return h('a', { href: '#learn-' + id, class: 'ln-pg ln-' + dir, rel: dir },
        h('span', { class: 'ln-pg-dir' }, dir === 'prev' ? UI.icon('left', 16) : null, h('span', { text: dir === 'prev' ? 'Previous lesson' : 'Next lesson' }), dir === 'next' ? UI.icon('right', 16) : null),
        h('span', { class: 'ln-pg-name', text: topicName(id) }))
    }
    return h('nav', { class: 'ln-pager ln-pager-lesson', 'aria-label': 'Previous and next lessons' }, side(nb.prev, 'prev'),
      h('a', { href: '#learn-u' + u.unit, class: 'ln-pg ln-pg-up' }, h('span', { class: 'ln-pg-dir', text: 'Unit ' + u.unit }), h('span', { class: 'ln-pg-name', text: 'All topics' })),
      side(nb.next, 'next'))
  }
  /** A topic whose lesson is not written yet: what there is instead. */
  function drawSoon(page, body, idx, topicId, failed) {
    var t = B().topic[topicId], u = unitOf(t.unit)
    body.appendChild(h('section', { class: 'card ln-soon', 'aria-labelledby': 'ln-soon-h' },
      h('h2', { id: 'ln-soon-h', text: failed ? 'This lesson could not be loaded' : 'Lesson coming soon' }),
      h('p', { text: failed ? 'Check your connection and try again. Meanwhile, the review card and practice questions for this topic are ready.'
        : 'The full lesson for ' + t.id + ' ' + t.name + ' is being written. Until it arrives, its review card has what you must know, and practice questions are ready.' }),
      h('div', { class: 'ln-acts' }, failed ? UI.btn('Try again', { kind: 'primary', cls: 'btn-sm', icon: 'refresh', onclick: function () { App.rerender() } }) : null,
        noteBtn(topicId), practiseLink(topicId), guideLink(topicId)),
      B().notes[topicId] ? null : h('p', { class: 'fine', text: 'The review card for this topic is on its way too.' })))
    body.appendChild(pager(neighbours(B().topics, idx, topicId), u))
  }

  // ---------- the view ----------
  App.views.learn = function (el, arg) {
    var bank = B(), page = h('div', { class: 'page fade-in learn' }), body = h('div', { class: 'ln-content' })
    var unit = arg.unit && unitOf(arg.unit) ? arg.unit : null, topicId = arg.topic && bank.topic[arg.topic] ? arg.topic : null
    if (topicId) unit = null
    if (arg.unit && !unit && !topicId) arg.unknown = arg.unknown || 'u' + arg.unit
    var hero, meta = h('div', { class: 'ln-meta' })
    // The heading is drawn at once (the lesson data arrives a moment later) so the page is never without one.
    if (topicId) {
      var t = bank.topic[topicId], tu = unitOf(t.unit)
      var h1 = h('h1', null, h('span', { class: 'ln-tid', text: t.id }), ' ', h('span', { text: t.name }))
      meta.appendChild(h('span', { class: 'chip chip-accent', text: 'Unit ' + t.unit + ': ' + tu.name }))
      hero = { el: h('header', { class: 'hero ln-hero' }, crumbs([['Learn', '#learn'], ['Unit ' + t.unit, '#learn-u' + t.unit], ['Topic ' + t.id]]), h1, meta), h1: h1, meta: meta }
    } else if (unit) {
      var u = unitOf(unit), h1u = h('h1', { text: 'Unit ' + unit + ': ' + u.name })
      hero = { el: h('header', { class: 'hero ln-hero' }, crumbs([['Learn', '#learn'], ['Unit ' + unit]]), h1u), h1: h1u, meta: meta }
    } else {
      hero = App.hero('Learn', 'Learn the course, topic by topic', 'A full lesson for every topic in all nine units: the ideas in plain words, what the particles are doing, worked examples, the little details the exam relies on, and quick checks with instant feedback.')
      hero.el.classList.add('ln-hero')
    }
    page.appendChild(hero.el)
    page.appendChild(body)
    page.appendChild(App.footer())
    el.appendChild(page)
    App.focusHead(hero.h1)
    body.appendChild(loadingBox(topicId ? 'Loading the lesson…' : 'Loading the lessons…'))

    loadIndex().then(function (idx) {
      return Promise.all([idx, loadProg(), topicId ? loadUnit(bank.topic[topicId].unit, idx) : null])
    }).then(function (r) {
      if (!page.isConnected) return // the student already moved on
      var idx = r[0], prog = r[1], lessons = r[2]
      UI.clear(body)
      if (topicId) {
        var L = lessons && !lessons.failed ? lessons[topicId] : null
        prog.last = { topic: topicId, at: Date.now() }
        saveProg()
        if (L) drawLesson(page, body, idx, prog, L, topicId, hero)
        else drawSoon(page, body, idx, topicId, !!(lessons && lessons.failed) || (!!lessonMap(idx)[topicId] && !L))
      } else if (unit) drawUnit(page, body, idx, prog, unit)
      else drawMap(page, body, idx, prog, arg)
    }).catch(function (e) {
      if (g.console) console.error(e)
      if (!page.isConnected) return
      UI.clear(body).appendChild(h('div', { class: 'note note-warn' }, h('p', { text: 'This page could not be drawn. ' }), UI.btn('Try again', { cls: 'btn-sm', icon: 'refresh', onclick: function () { App.rerender() } })))
    })
  }
})(window)
