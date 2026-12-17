/* Adaptive tab (#adaptive): one question at a time, chosen from what the student gets right and wrong (Engine.adaptNext),
   recorded with App.adaptRecord so every answer also counts in state.seen and the topic statistics (no history entry).
   Routes: #adaptive (the last scope), #adaptive-<topicId> (arg.topic), #adaptive-u<unit> (arg.unit); arg.unknown = an id the bank does not have.
   Scopes: 'all', 'u<unit>', a topic id, 'weak' (My weak topics) and 'asked' (Topics I asked about: the topics of the questions the student
   asked in the Ask Claude tab, state.asked; offered only while there are some; the Ask tab sets it and opens #adaptive). The same mastery
   rules apply to every scope.
   Kept inside state.adaptive (the Engine keeps keys it does not know): scope, free (keep practising mastered topics),
   cur (the question on screen: { it: Engine.packItem(item), qn, pick, x: {pos: 1} crossed out, chk: the checked answer, fb: feedback, reuse })
   and last ({ t, id, ok }: the answer just given, for choosing the next question).
   Missed generated questions come back with NEW numbers (the queue entry becomes 'g.<generator>'), so the method is practised, not the answer.
   The Engine's repeat list holds at most 40 questions; topUp and guard make sure a topic is still never mastered while one of its
   questions has a wrong latest answer (they queue such questions for the topics being practised).
   The DOM-free helpers are App.Adaptive.* (tested by tests/adaptive.test.mjs); the view is App.views.adaptive. Styles are in adaptive.css. */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI && UI.h, Engine = g.Engine
  var App = g.App = g.App || {}
  App.views = App.views || {}

  // ---------- helpers without the DOM ----------
  function bank() { return Engine.bank() }
  function need() { return Engine.ADAPT.need }
  function answered(c) { return !!c && typeof c.chk === 'number' }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1) }
  function gensFor(t) { return g.Gen ? g.Gen.forTopic(t) : [] }
  function appState() { return App.S && App.S.state ? App.S.state : null }
  /** The topics the student asked Claude about (state.asked, from the Ask Claude tab) that the bank has, in course order. */
  function askedTopics(state) {
    var a = state && state.asked && typeof state.asked === 'object' ? state.asked : {}
    return bank().topics.filter(function (t) { return a[t.id] && a[t.id].n > 0 }).map(function (t) { return t.id })
  }
  /** True when a scope string names something that exists: 'all', 'weak', 'u<unit>', a topic id, or 'asked' while the student has asked
      about at least one topic (state: the student's state, default App.S.state). */
  function validScope(sc, state) {
    var B = bank(), m = /^u(\d+)$/.exec(sc || '')
    if (sc === 'asked') return askedTopics(state || appState()).length > 0
    return sc === 'all' || sc === 'weak' || !!(m && B.units.some(function (u) { return u.unit === +m[1] })) || !!(sc && B.topic[sc])
  }
  /** The scope to open with: the topic or unit in the address, else the saved scope when it still exists, else every unit. */
  function scopeFor(arg, saved, state) {
    var B = bank()
    arg = arg || {}
    if (arg.topic && B.topic[arg.topic]) return arg.topic
    if (arg.unit && validScope('u' + arg.unit, state)) return 'u' + arg.unit
    return validScope(saved, state) ? saved : 'all'
  }
  /** The topic list and banner note for a scope: Engine.adaptList, plus 'asked' (the asked-about topics, or the course scope's topics when there are none). */
  function listFor(state, scope) {
    if (scope !== 'asked') return Engine.adaptList(state, scope)
    var l = askedTopics(state)
    return l.length ? { list: l, note: '' } : { list: Engine.adaptList(state, 'all').list, note: 'no-asked' }
  }
  /** The address that reopens a scope ('weak', 'asked' and 'all' reopen from the saved scope). */
  function hashFor(sc) { return sc === 'all' || sc === 'weak' || sc === 'asked' ? 'adaptive' : 'adaptive-' + sc }
  /** The study-guide address for a scope. */
  function guideFor(sc) { return /^u\d+$/.test(sc) || bank().topic[sc] ? 'guide-' + sc : 'guide' }
  /** True when a topic has something to ask: a bank question (sets included), a generator, or a standalone question from another topic that also tests it. */
  function hasQuestions(t) {
    var B = bank()
    return !!((B.byTopic[t] || []).length || gensFor(t).length || (B.also[t] || []).some(function (q) { return !q.set }))
  }
  function rightNow(state, id) { var s = state.seen[Engine.seenKey(id)]; return !!(s && s.lastOk === true) }
  /** Missed questions of topic t still waiting in the queue, and how many of them have not been answered right since. */
  function waiting(state, t) {
    var out = { n: 0, owed: 0 }
    state.adaptive.miss.forEach(function (e) { if (e.topic === t) { out.n++; if (!rightNow(state, e.id)) out.owed++ } })
    return out
  }
  /** How many topics the "My weak topics" choice would hold now (a wrong latest answer, or still on the sticky list and not mastered). Read only. */
  function weakCount(state) {
    var lat = Engine.latestByTopic(state), A = state.adaptive, old = Array.isArray(A.wk) ? A.wk : []
    return bank().topics.filter(function (t) { return (lat[t.id] && lat[t.id].miss.length) || (old.indexOf(t.id) >= 0 && !(A.tp[t.id] && A.tp[t.id].mastered)) }).length
  }
  function masteredIn(state, list) { var tp = state.adaptive.tp; return list.filter(function (t) { return hasQuestions(t) && tp[t] && tp[t].mastered }).length }

  /** Questions of topic t whose latest answer (anywhere: a test, another tab, here) is wrong but which are not in the repeat list.
      lat: Engine.latestByTopic(state), to share one pass. Returns state.seen keys. */
  function unqueued(state, t, lat) {
    var have = {}, l = (lat || Engine.latestByTopic(state))[t]
    state.adaptive.miss.forEach(function (e) { have[e.id] = 1; have[Engine.seenKey(e.id)] = 1 })
    return l ? l.miss.filter(function (k) { return !have[k] }) : []
  }
  /** Adds missed questions to the repeat list as test misses (stage 1: one right answer clears them), making room in the
      Engine's capped list (ADAPT.missCap) by dropping test misses of topics outside keep; they come back at a later sync.
      Only topics with no streak lose one, because a later sync that brings it back also resets the topic's streak.
      force: when nothing can go, drop one of another topic with no streak, or go over the cap for now. Returns the number added. */
  function enqueue(state, t, keys, keep, force) {
    var A = state.adaptive, cap = Engine.ADAPT.missCap, added = 0
    function idle(e) { var T = A.tp[e.topic]; return e.src === 't' && e.topic !== t && !(T && (T.streak > 0 || T.mastered)) }
    keys.forEach(function (k) {
      if (A.miss.length >= cap) {
        var i = A.miss.findIndex(function (e) { return idle(e) && keep.indexOf(e.topic) < 0 })
        if (i < 0 && force) i = A.miss.findIndex(idle)
        if (i >= 0) A.miss.splice(i, 1); else if (!force) return
      }
      A.miss.push({ id: k, topic: t, dueAt: A.n + 1 + 2 * added++, stage: 1, src: 't' })
    })
    return added
  }
  /** The Engine queues at most ADAPT.missCap missed questions, so after many wrong test answers some never reach the repeat list.
      This puts those of the topics being practised (list) into it where room can be made from other topics, and un-masters a
      topic that gets one (its streak is kept). Run after Engine.adaptSync. Returns the number added. */
  function topUp(state, list) {
    var lat = Engine.latestByTopic(state), tp = state.adaptive.tp, n = 0
    list.forEach(function (t) {
      var k = enqueue(state, t, unqueued(state, t, lat), list, false)
      if (k && tp[t]) tp[t].mastered = false
      n += k
    })
    return n
  }
  /** A topic is mastered only once every question missed in it has been answered right. For each topic in topics that is marked
      mastered while one of its questions still has a wrong latest answer outside the repeat list (the cap above), this queues
      those questions and un-masters the topic. keep: topics whose test misses should not be dropped to make room.
      Returns the topics that changed. */
  function guard(state, topics, keep) {
    var tp = state.adaptive.tp, lat = null, out = []
    topics.forEach(function (t) {
      if (!tp[t] || !tp[t].mastered) return
      var keys = unqueued(state, t, lat = lat || Engine.latestByTopic(state))
      if (!keys.length) return
      enqueue(state, t, keys, keep || topics, true)
      tp[t].mastered = false
      out.push(t)
    })
    return out
  }

  /** Rebuilds the question saved in state.adaptive.cur, or returns null (and forgets it) when it no longer fits:
      the question is gone from the bank, or it is unanswered and outside the scope or out of step with the repeat list.
      A damaged record (from an old or edited save) is repaired or dropped, never shown with an answer that was not recorded. */
  function restore(state, list) {
    var A = state.adaptive, c = A.cur, it = null
    if (!c || typeof c !== 'object' || !c.it || typeof c.it !== 'object') { delete A.cur; return null }
    if (!Array.isArray(c.it.perm) || c.it.perm.length !== 4 || c.it.perm.slice().sort().join('') !== '0123') delete c.it.perm // Engine.itemFor then uses the plain order
    if (typeof c.pick !== 'number' || !(c.pick >= 0 && c.pick <= 3)) c.pick = null
    if (c.chk !== undefined && !(typeof c.chk === 'number' && c.chk >= -1 && c.chk <= 3)) { delete c.chk; delete c.fb }
    if (!c.x || typeof c.x !== 'object' || Array.isArray(c.x)) c.x = {}
    try { it = Engine.unpackItem(c.it, state) } catch (e) { it = null }
    if (!it || !Engine.question(it)) { delete A.cur; return null }
    if (!c.it.perm) c.it.perm = it.perm.slice()
    if (!answered(c)) {
      var inQueue = function (id) { return A.miss.some(function (e) { return e.id === id }) }
      if (list.indexOf(it.focus || it.topic) < 0 || (it.repeat && !inQueue(it.repeat))) { delete A.cur; return null }
      if (!it.repeat && inQueue(it.id)) { it.repeat = it.id; c.it.repeat = it.id } // missed in a test since it was drawn: now a repeat
    }
    return it
  }
  /** Chooses the next question for the topics in list (Engine.adaptNext), leaving out topics that have nothing to ask.
      Returns the Engine result ({ kind: 'repeat' | 'fresh', item, topic } or { kind: 'done' }) plus emptyTopics. It may advance state.seq. */
  function next(state, list, opts) {
    opts = opts || {}
    var A = state.adaptive, last = A.last || {}, empty = []
    var pool = list.filter(function (t) { if (hasQuestions(t)) return true; empty.push(t); return false })
    for (var guard = 0; guard < 8 && pool.length; guard++) {
      var r = Engine.adaptNext(state, { list: pool, free: !!A.free, prev: last.t || null, lastId: last.id || null, lastOk: !!last.ok, allowSets: true, allowGen: true, seed: opts.seed })
      if (r.kind === 'done' && r.empty) { empty.push(r.empty); pool = pool.filter(function (t) { return t !== r.empty }); continue } // never count a topic with nothing to ask as mastered
      r.emptyTopics = empty
      return r
    }
    return { kind: 'done', emptyTopics: empty }
  }
  /** Makes a chosen question the one on screen (state.adaptive.cur). reuse marks a bank question the student has answered before. */
  function setCur(state, r) {
    var A = state.adaptive, it = r.item, s = !it.gen && state.seen[it.id]
    A.cur = { it: Engine.packItem(it), qn: A.n + 1, pick: null, x: {} }
    if (r.kind === 'fresh' && s && s.n > 0) A.cur.reuse = gensFor(it.focus || it.topic).length ? 1 : 2 // 2: the topic has no generator, so nothing new is left
    return it
  }
  /** A missed generated question comes back as the same generator with new numbers: its queue entry 'g.<gen>.<seed>' becomes 'g.<gen>'. */
  function newNumbersOnMiss(state, item, res) {
    if (!item.gen || !res || res.ok) return
    var A = state.adaptive, key = 'g.' + item.gen, i = A.miss.findIndex(function (e) { return e.id === item.id })
    if (i < 0) return
    var j = A.miss.findIndex(function (e) { return e.id === key })
    if (j >= 0) { var e = A.miss[j]; e.stage = 0; e.dueAt = A.miss[i].dueAt; delete e.src; A.miss.splice(i, 1) } else A.miss[i].id = key
  }
  /** The feedback for one checked answer. res: Engine.adaptRecord's result. o: { shown (asked to see the answer), gen, was (mastered before), owed (missed questions of the topic still wrong) }. */
  function feedback(res, o) {
    o = o || {}
    var t = 'topic ' + res.topic, n = res.streak, more = need() - n
    if (!res.ok) {
      return { tone: 'warn', text: (o.shown ? 'You asked to see the answer, so this counts as a miss.' : 'Incorrect.') + ' This topic goes back to zero in a row, and ' +
        (o.gen ? 'a question like this one, with new numbers,' : 'this question') + ' will come back after three more questions.' +
        (o.was ? ' ' + cap(t) + ' is no longer mastered until you get 3 in a row again.' : '') + ' Read the explanation below before you move on.' }
    }
    if (res.repeat) {
      var head = res.cleared ? 'Correct. This question is now off your repeat list.'
        : 'Correct. ' + (o.gen ? 'A question like this one, with new numbers,' : 'This question') + ' will come back once more later to check that the method has stuck.'
      var end = res.justMastered ? ' You already had ' + need() + ' in a row, so ' + t + ' is now mastered.'
        : res.mastered ? ' ' + cap(t) + ' stays mastered.'
        : n >= need() && o.owed ? ' You already have ' + n + ' in a row; ' + (o.owed === 1 ? 'one more question you missed in this topic still needs' : o.owed + ' more questions you missed in this topic still need') + ' a right answer.'
        : ' Repeats do not count toward the ' + need() + ' in a row.'
      return { tone: 'good', text: head + end }
    }
    if (res.justMastered) return { tone: 'good', text: 'Correct. That is ' + n + ' in a row, so ' + t + ' is now mastered.' }
    if (res.mastered) return { tone: 'good', text: 'Correct. ' + cap(t) + ' stays mastered.' }
    if (n >= need() && o.owed) {
      return { tone: 'good', text: 'Correct. That is ' + n + ' in a row. To master ' + t + ', you also need to get right ' +
        (o.owed === 1 ? 'the question you missed in it, which comes back soon.' : 'the ' + o.owed + ' questions you missed in it, which come back soon.') }
    }
    return { tone: 'good', text: 'Correct. That is ' + n + ' in a row on this topic, with ' + more + ' more to master it.' }
  }
  /** Records the answer to the question on screen and works out the feedback. pos: the displayed choice, -1 = show me the answer.
      opts: { list, secs, record (default Engine.adaptRecord on state; the view passes App.adaptRecord, which also saves) }.
      Updates state.adaptive.cur (chk, fb) and state.adaptive.last. Returns { res, fb } or null. */
  function answer(state, item, pos, opts) {
    opts = opts || {}
    var A = state.adaptive, t = item.focus || item.topic, was = !!(A.tp[t] && A.tp[t].mastered)
    var o = { topic: t, list: opts.list, free: !!A.free, secs: opts.secs }
    var res = opts.record ? opts.record(item, pos, o) : Engine.adaptRecord(state, item, pos, o)
    if (!res) return null
    newNumbersOnMiss(state, item, res)
    if (res.mastered && guard(state, [t], opts.list).length) { res.mastered = false; res.justMastered = false; res.owed = true } // a missed question in t was never queued
    var fb = feedback(res, { shown: pos < 0, gen: !!item.gen, was: was, owed: waiting(state, t).owed })
    var qid = item.repeat || item.id
    if (item.gen && A.miss.some(function (e) { return e.id === 'g.' + item.gen })) qid = 'g.' + item.gen
    A.last = { t: t, id: qid, ok: res.ok }
    if (A.cur) { A.cur.chk = pos; A.cur.fb = fb }
    return { res: res, fb: fb }
  }
  /** The mastery board rows for the topics in list, unit by unit: [{ unit, name, rows: [{ id, name, streak, mastered, n, c, wait, owed, empty }] }]. */
  function board(state, list) {
    var B = bank(), tp = state.adaptive.tp
    return B.units.map(function (u) {
      var rows = B.topics.filter(function (t) { return t.unit === u.unit && list.indexOf(t.id) >= 0 }).map(function (t) {
        var T = tp[t.id], w = waiting(state, t.id)
        return { id: t.id, name: t.name, streak: T ? T.streak : 0, mastered: !!(T && T.mastered), n: T ? T.n : 0, c: T ? T.c : 0, wait: w.n, owed: w.owed, empty: !hasQuestions(t.id) }
      })
      return { unit: u.unit, name: u.name, rows: rows }
    }).filter(function (u) { return u.rows.length })
  }

  var Adaptive = App.Adaptive = {
    validScope: validScope, scopeFor: scopeFor, hashFor: hashFor, guideFor: guideFor, hasQuestions: hasQuestions, weakCount: weakCount, masteredIn: masteredIn,
    askedTopics: askedTopics, listFor: listFor,
    restore: restore, next: next, setCur: setCur, newNumbersOnMiss: newNumbersOnMiss, feedback: feedback, answer: answer, board: board, waiting: waiting,
    unqueued: unqueued, topUp: topUp, guard: guard,
    /** What the view does each time it opens or the scope changes: test misses join the repeat list (Engine.adaptSync, then
        topUp for the topics in scope), and no topic stays mastered while one of its questions is still wrong. Returns { list, note }. */
    enter: function (state, scope) {
      Engine.adaptSync(state)
      var r = listFor(state, scope)
      topUp(state, r.list)
      guard(state, Object.keys(state.adaptive.tp), r.list)
      return r
    },
    /** The question on screen while the Adaptive tab is open (null otherwise). */
    current: function () { return null }
  }

  // ---------- the view ----------
  // The fallbacks use every topic in the course scope chosen in Practice (Units 1–6 unless the full course is chosen); %s is
  // replaced by "Units 1–6" or "Units 1–9" (courseText).
  var NOTES = {
    'no-weak': 'None of your latest answers is wrong, so there are no weak topics right now. This is using every topic in %s instead.',
    'no-results': 'You have no results yet, so this is using every topic in %s. Take a test from Practice to find your weak topics.',
    'no-asked': 'You have not asked Claude about any topic yet, so this is using every topic in %s. Ask a question in Ask Claude to fill this choice.'
  }
  function courseText(state) { return Engine.unitsText(Engine.courseUnits(state)) }
  function chip(text, cls, icon) { return h('span', { class: 'chip ' + (cls || '') }, icon ? UI.icon(icon, 13) : null, h('span', { text: text })) }
  function kbd(k) { return h('kbd', { text: k }) }

  App.views.adaptive = function (el, arg) {
    var S = App.S, B = S.B
    function A() { return S.state.adaptive }
    var scope = scopeFor(arg, A().scope, S.state)
    if (scope !== A().scope) { A().scope = scope; delete A().wk; A().free = false }
    var list = [], note = ''
    function refreshList() { var r = Adaptive.enter(S.state, A().scope); list = r.list; note = r.note } // misses from tests and other tabs join the repeat list
    refreshList()
    var item = restore(S.state, list), done = null, shownAt = Date.now(), checkedAt = 0
    Adaptive.current = function () { return item }
    App.saveState()

    var page = h('div', { class: 'page page-narrow fade-in adaptive' })
    var hero = App.hero('Adaptive', 'Adaptive practice', 'One question at a time, picked from what you get right and wrong. A topic is mastered after 3 correct answers in a row, and every question you miss comes back a few questions later.')
    page.appendChild(hero.el)
    if (arg.unknown) page.appendChild(h('p', { class: 'fine ad-unknown', text: 'There is no topic or unit called “' + arg.unknown + '”, so this shows your last choice.' }))

    // ----- controls and stats -----
    // After a choice made with the mouse or a finger, focus moves on to the question so the answer keys work at once (in the
    // select they would jump to another scope by first letter). After a choice made with the keyboard, focus stays in the select.
    var selPointer = false
    var select = h('select', { id: 'ad-scope',
      onpointerdown: function () { selPointer = true },
      onkeydown: function (ev) { if (!/^[1-4a-dn]$/i.test(ev.key)) selPointer = false },
      onblur: function () { selPointer = false },
      onchange: function () { var byPointer = selPointer; selPointer = false; setScope(select.value); if (byPointer) focusHeading() } }), weakOpt = h('option', { value: 'weak' })
    var nAsked = askedTopics(S.state).length
    // "All topics" follows the course scope chosen in Practice (Engine.adaptList); single units are always all offered
    var nCourse = Engine.adaptList(S.state, 'all').list.length
    select.appendChild(h('option', { value: 'all', text: 'All topics, ' + courseText(S.state) + ' (' + nCourse + ' topics)' }))
    B.units.forEach(function (u) { select.appendChild(h('option', { value: 'u' + u.unit, text: 'Unit ' + u.unit + ' · ' + u.name })) })
    select.appendChild(weakOpt)
    if (nAsked) select.appendChild(h('option', { value: 'asked', text: 'Topics I asked about (' + nAsked + ')' })) // from the Ask Claude tab
    B.units.forEach(function (u) {
      select.appendChild(h('optgroup', { label: 'One topic from Unit ' + u.unit }, B.topics.filter(function (t) { return t.unit === u.unit }).map(function (t) { return h('option', { value: t.id, text: t.id + ' ' + t.name }) })))
    })
    function syncSelect() { var wc = weakCount(S.state); weakOpt.textContent = 'My weak topics ' + (wc ? '(' + wc + ')' : '(none yet)'); if (select.value !== A().scope) select.value = A().scope }
    var statMastered = h('dd', { class: 'num' }), statAnswered = h('dd', { class: 'num' })
    var banner = h('p', { class: 'note ad-banner', role: 'status' })
    page.appendChild(h('section', { class: 'section ad-top', 'aria-labelledby': 'ad-h-set' }, h('div', { class: 'card ad-controls' },
      h('h2', { id: 'ad-h-set', text: 'What to practise' }),
      h('div', { class: 'ad-set' },
        h('div', { class: 'field ad-field' }, h('label', { class: 'label', for: 'ad-scope', text: 'Topics to practise' }), select),
        h('dl', { class: 'ad-stats' },
          h('div', { class: 'ad-stat' }, h('dt', { text: 'Topics mastered' }), statMastered),
          h('div', { class: 'ad-stat' }, h('dt', { text: 'Answered here' }), statAnswered))),
      banner,
      h('details', { class: 'disclose ad-how' }, h('summary', { text: 'How questions are chosen' }), h('div', { class: 'disclose-body ad-intro' },
        h('p', { text: 'Topics take turns: the topic asked longest ago comes next, and topics not asked yet start with your weakest. A topic is mastered after ' + need() + ' correct answers in a row, once you have also got right every question you missed in it. Repeats of missed questions do not count toward the ' + need() + '. Questions get harder as you get them right and easier after a miss.' }),
        h('p', { text: 'A question you miss here comes back after three more questions, then once more about eight questions later. A missed calculation with generated numbers comes back with new numbers, so you practise the method rather than remember the answer. A question you missed in a test comes back here too, and one right answer clears it.' }),
        h('p', null, 'Every answer here also counts toward your topic mastery on the Topics and Results pages and toward your follow-up quizzes, but it is not listed as a finished test. There is no timer here: use ', h('a', { href: '#home', text: 'Practice' }), ' for timed tests.'))))))
    function drawStats() {
      statMastered.textContent = masteredIn(S.state, list) + ' of ' + list.length
      var n = A().n
      statAnswered.textContent = n ? n + ', ' + Math.round(A().ok / n * 100) + '% correct' : '0'
      banner.textContent = NOTES[note] ? NOTES[note].replace('%s', courseText(S.state)) : ''
      banner.hidden = !NOTES[note]
    }

    // ----- the question -----
    var qbody = h('div', { class: 'ad-qbody' })
    var live = h('div', { class: 'ad-live', role: 'status', 'aria-live': 'polite' })
    var after = h('div', { class: 'ad-after' })
    var sheet = h('article', { class: 'sheet ad-q' }, qbody, live, after)
    page.appendChild(h('section', { class: 'section ad-qsec' }, sheet))

    function ensure() {
      if (item || done) return
      var r = next(S.state, list)
      if (r.kind === 'done') { done = r; delete A().cur } else { item = setCur(S.state, r); shownAt = Date.now() }
      App.saveState()
    }
    function draw(focus) {
      ensure()
      UI.clear(qbody); UI.clear(live); UI.clear(after)
      if (done) { drawDone(); if (focus) focusHeading(); return }
      var c = A().cur, chk = answered(c) ? c.chk : null, t = item.focus || item.topic, tp = B.topic[t] || B.topic[item.topic], q = Engine.question(item), key = Engine.keyPos(item)
      var qel = App.render.question({ item: item, index: (c.qn || A().n + 1) - 1, answer: chk !== null ? chk : c.pick, reveal: chk !== null, elim: c.x || {}, showMeta: false,
        onPick: chk === null ? pick : null, onElim: chk === null ? cross : null })
      var head = qel.querySelector('.q-head'), spacer = head && head.querySelector('.spacer')
      if (head) {
        ;[tp ? chip(tp.id + ' ' + tp.name, 'ad-topic') : null, chip('Level ' + (q.difficulty || 2) + ' of 3'),
          item.gen ? chip('New numbers', 'chip-accent') : null,
          item.repeat ? chip('Repeat of a question you missed', 'chip-warn') : null,
          c.reuse === 2 ? chip('Seen before: no new questions left in this topic') : c.reuse ? chip('Seen before') : null,
          chk === null ? null : chk === key ? chip('Correct', 'chip-good', 'check') : chip(chk < 0 ? 'Answer shown' : 'Incorrect', 'chip-bad', 'x')
        ].forEach(function (x) { if (x) head.insertBefore(x, spacer || null) })
      }
      qbody.appendChild(qel)
      if (chk !== null) {
        var fb = c.fb || { tone: chk === key ? 'good' : 'warn', text: chk === key ? 'Correct.' : 'Incorrect.' }
        live.appendChild(h('div', { class: 'ad-fb ad-fb-' + fb.tone }, h('span', { class: 'mark ' + (fb.tone === 'good' ? 'ok' : 'skip') }, UI.icon(fb.tone === 'good' ? 'check' : 'refresh', 14)), h('p', { text: fb.text })))
        after.appendChild(App.render.explain({ item: item, answer: chk }))
        after.appendChild(h('div', { class: 'q-actions ad-actions' },
          UI.btn('Next question', { kind: 'primary', iconEnd: 'right', onclick: nextQ }),
          h('span', { class: 'kbd-hint' }, 'Keys: ', kbd('N'), ' or ', kbd('Enter'), ' next question')))
      } else {
        after.appendChild(h('div', { class: 'q-actions ad-actions' },
          UI.btn('Check answer', { kind: 'primary', icon: 'check', disabled: typeof c.pick !== 'number', onclick: function () { check(false) } }),
          UI.btn('Show me the answer', { kind: 'ghost', onclick: function () { check(true) } }),
          h('span', { class: 'kbd-hint' }, 'Keys: ', kbd('1'), '–', kbd('4'), ' or ', kbd('A'), '–', kbd('D'), ' choose, ', kbd('Enter'), ' check')))
      }
      if (focus) {
        var f = typeof focus === 'string' ? qbody.querySelector(focus) : null
        if (f && !f.disabled) f.focus(); else if (focus === true) focusHeading()
      }
    }
    function focusHeading() { var hd = qbody.querySelector('h2'); if (hd) App.focusHead(hd) }
    function drawDone() {
      var withQ = list.filter(hasQuestions), empty = (done.emptyTopics || []).filter(function (t, i, a) { return a.indexOf(t) === i }), one = list.length === 1
      if (!withQ.length) {
        qbody.appendChild(h('div', { class: 'ad-done' }, h('h2', { text: 'Nothing to practise here yet' }),
          h('p', { text: 'There are no practice questions for this choice yet. Choose other topics above.' })))
        return
      }
      if (!withQ.every(function (t) { return A().tp[t] && A().tp[t].mastered })) { // never claim mastery that the record does not show
        qbody.appendChild(h('div', { class: 'ad-done' }, h('h2', { text: 'No question is ready right now' }),
          h('p', { text: 'Choose other topics above, or keep practising these.' }),
          h('div', { class: 'row' }, UI.btn('Keep practising these topics', { icon: 'refresh', onclick: function () { A().free = true; done = null; App.saveState(); draw(true); drawBoard() } }))))
        return
      }
      qbody.appendChild(h('div', { class: 'ad-done' },
        h('h2', { text: one ? 'This topic is mastered' : empty.length ? 'Every topic with questions in this set is mastered' : 'Every topic in this set is mastered' }),
        h('p', { text: 'You answered ' + need() + ' in a row correctly on ' + (one ? 'this topic' : 'each topic') + ' and got right every question you missed. That shows the method works when you have time to think. The next check is whether it holds under time pressure, so take a timed test, choose a different set of topics above, or read the study guide.' }),
        empty.length ? h('p', { class: 'fine', text: (empty.length === 1 ? 'Topic ' + empty[0] + ' has' : 'Topics ' + empty.join(', ') + ' have') + ' no practice questions yet, so ' + (empty.length === 1 ? 'it is' : 'they are') + ' not counted as mastered.' }) : null,
        h('div', { class: 'row' },
          h('a', { class: 'btn btn-primary', href: '#home' }, h('span', { text: 'Go to the timed tests' }), UI.icon('right')),
          UI.btn('Keep practising these topics', { icon: 'refresh', onclick: function () { A().free = true; done = null; App.saveState(); draw(true); drawBoard() } }),
          h('a', { class: 'btn', href: '#' + guideFor(A().scope) }, UI.icon('book'), h('span', { text: 'Open the study guide' })),
          h('a', { class: 'btn btn-ghost', href: '#overview' }, UI.icon('chart'), h('span', { text: 'See results' })))))
    }
    function pick(pos) {
      var c = A().cur
      if (!c || answered(c) || !(pos >= 0 && pos <= 3)) return
      c.pick = pos
      if (c.x) delete c.x[pos]
      App.saveState()
      draw('.choice[data-pos="' + pos + '"]')
    }
    function cross(pos) {
      var c = A().cur
      if (!c || answered(c)) return
      var x = c.x = c.x || {}
      if (x[pos]) delete x[pos]; else { x[pos] = 1; if (c.pick === pos) c.pick = null }
      App.saveState()
      draw('.choice-row:nth-child(' + (pos + 1) + ') .elim-btn')
    }
    function check(show) {
      var c = A().cur
      if (!c || !item || answered(c)) return
      var pos = show ? -1 : c.pick
      if (typeof pos !== 'number') { UI.toast('Choose an answer first.'); return }
      var out = answer(S.state, item, pos, { list: list, secs: Math.min(900, Math.round((Date.now() - shownAt) / 1000)), record: function (it, p, o) { return App.adaptRecord(it, p, o) } })
      if (!out) return
      App.saveState()
      checkedAt = Date.now()
      draw()
      drawStats(); drawBoard()
      var fbEl = live.firstChild
      if (fbEl) {
        fbEl.setAttribute('tabindex', '-1')
        try { fbEl.focus({ preventScroll: true }) } catch (e) {}
        if (fbEl.scrollIntoView) fbEl.scrollIntoView({ block: 'center', behavior: g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      }
    }
    function nextQ() {
      var c = A().cur
      if (done || !answered(c)) return
      item = null
      delete A().cur
      draw(true)
      drawBoard()
      if (sheet.getBoundingClientRect().top < 0 && sheet.scrollIntoView) sheet.scrollIntoView({ block: 'start' })
    }
    function setScope(sc) {
      if (!validScope(sc, S.state)) return
      A().scope = sc; delete A().wk; A().free = false
      refreshList()
      done = null
      if (item && !answered(A().cur) && list.indexOf(item.focus || item.topic) < 0) { item = null; delete A().cur }
      var hs = '#' + hashFor(sc)
      if (location.hash !== hs) { try { g.history.replaceState(null, '', hs); S.arg = App.parseHash(hs.slice(1)).arg } catch (e) {} } // keep the address in step without redrawing the page
      App.saveState()
      draw(); drawStats(); drawBoard()
    }

    // ----- mastery board -----
    var boardBody = h('div', { class: 'card ad-board' })
    var resetBtn = UI.btn('Reset adaptive progress', { kind: 'danger', cls: 'btn-sm', icon: 'trash', onclick: reset })
    page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'ad-h-board' },
      h('div', { class: 'section-head' }, h('h2', { id: 'ad-h-board', text: 'Mastery board' }), h('p', { text: 'The topics you chose, unit by unit.' })),
      boardBody,
      h('div', { class: 'ad-reset' }, h('p', { class: 'fine', text: 'Starting over here clears only your adaptive streaks and repeat list. Your test results are kept.' }), resetBtn)))
    function pips(r) {
      var shown = Math.min(need(), r.streak), label = r.streak + ' of ' + need() + ' in a row' + (r.streak >= need() && r.owed ? ', a missed question still to get right' : '')
      var dots = []
      for (var i = 0; i < need(); i++) dots.push(h('i', { class: 'ad-pip' + (i < shown ? ' on' : '') }))
      return h('span', { class: 'ad-pips', role: 'img', 'aria-label': label, title: label }, dots)
    }
    function drawBoard() {
      UI.clear(boardBody)
      var curT = item && !done ? (item.focus || item.topic) : null, total = 0
      board(S.state, list).forEach(function (u) {
        var m = u.rows.filter(function (r) { return r.mastered && !r.empty }).length
        boardBody.appendChild(h('div', { class: 'ad-unit' },
          h('h3', { class: 'ad-unit-h' }, h('span', { text: 'Unit ' + u.unit + ' · ' + u.name }), h('span', { class: 'fine num', text: m + ' of ' + u.rows.length + ' mastered' })),
          h('ul', { class: 'ad-rows' }, u.rows.map(function (r) {
            var now = r.id === curT
            total += r.wait
            return h('li', { class: 'ad-row' + (now ? ' is-now' : '') + (r.mastered && !r.empty ? ' is-done' : ''), 'aria-current': now ? 'true' : null },
              h('span', { class: 'ad-name' }, h('span', { class: 'ad-tid num', text: r.id }), ' ', h('span', { text: r.name }),
                now || r.wait ? h('span', { class: 'ad-sub' }, now ? h('span', { class: 'ad-now', text: 'On screen now' }) : null, r.wait ? h('span', { text: r.wait + ' missed to redo' }) : null) : null),
              r.empty ? chip('No questions yet') : r.mastered ? chip('Mastered', 'chip-good', 'check') : pips(r),
              h('span', { class: 'ad-count num' + (r.n ? '' : ' muted'), text: r.n ? r.c + ' of ' + r.n + ' right' : 'not asked' }))
          }))))
      })
      boardBody.appendChild(h('p', { class: 'fine ad-legend' },
        'Filled dots are correct answers in a row on questions that are not repeats. The numbers are correct answers out of questions answered here. A mastered topic stays mastered unless you later miss one of its questions, here or in a test; then it opens again until you get ' + need() + ' in a row once more.' +
        (total ? ' ' + total + (total === 1 ? ' missed question is' : ' missed questions are') + ' waiting to come back.' : '')))
      syncSelect()
    }
    function reset() {
      UI.confirm('Reset adaptive progress?', 'This clears your streaks, levels, mastered topics and repeat list in adaptive practice. Your test results and the answers you have already given are kept and still count on Topics, Results and Progress.', 'Reset adaptive progress', true).then(function (yes) {
        if (!yes) return
        var sc = A().scope, secs = A().secs
        S.state.adaptive = Engine.emptyAdaptive()
        S.state.adaptive.scope = sc
        if (secs > 0) S.state.adaptive.secs = secs // time studied (Results) is a record of work done, so a reset keeps it
        refreshList() // questions whose latest answer is wrong come straight back to the repeat list
        item = null; done = null
        App.saveState()
        draw(); drawStats(); drawBoard()
        UI.toast('Adaptive progress reset.')
        try { resetBtn.focus() } catch (e) {}
      })
    }

    // ----- keyboard: 1–4 or A–D choose, Enter checks (then moves on), N moves on -----
    function onKey(ev) {
      if (UI.layerOpen() || ev.metaKey || ev.ctrlKey || ev.altKey || !sheet.isConnected) return
      var t = ev.target, tag = t && t.tagName, k = ev.key, c = A().cur
      var fromSel = tag === 'SELECT' && t === select && selPointer && /^[1-4a-dn]$/i.test(k) // the select was used with the pointer: these keys answer (physics page), never jump to a scope
      if (fromSel) { tag = 'BODY'; ev.preventDefault() }
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable) || done || !item || !c) return
      var isChoice = tag === 'BUTTON' && t.classList.contains('choice') && sheet.contains(t)
      if (!answered(c) && k >= '1' && k <= '4') pick(+k - 1)
      else if (!answered(c) && /^[a-d]$/i.test(k)) pick('abcd'.indexOf(k.toLowerCase()))
      else if (k === 'Enter' && answered(c) && tag !== 'BUTTON' && tag !== 'A' && tag !== 'SUMMARY') { if (Date.now() - checkedAt > 400) nextQ() } // a quick double press cannot skip the explanation
      else if (k === 'Enter' && !answered(c) && typeof c.pick === 'number' && (isChoice ? +t.getAttribute('data-pos') === c.pick : tag !== 'BUTTON' && tag !== 'A' && tag !== 'SUMMARY')) check(false)
      else if ((k === 'n' || k === 'N') && answered(c)) nextQ()
      else return
      ev.preventDefault()
    }
    document.addEventListener('keydown', onKey)
    S.cleanup = function () { document.removeEventListener('keydown', onKey); Adaptive.current = function () { return null }; App.saveState() }

    draw()
    drawStats()
    drawBoard()
    page.appendChild(App.footer())
    el.appendChild(page)
    App.focusHead(hero.h1)
  }
})(typeof window !== 'undefined' ? window : globalThis)
