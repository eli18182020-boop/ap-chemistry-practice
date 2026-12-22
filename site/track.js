/* The course tracker: which topics and units the student has learned, worked out from everything the app records.
   It keeps no store of its own (nothing can go stale): every call works it out again from the saved progress, which takes well
   under a millisecond per topic, so the views call it on every page they draw.

   Evidence
   - Practice answers, from every source the app records: practice tests (Full practice final, Half-length exam, Full AP exam,
     Quick check, Build your own), unit quizzes, class-style tests and finals, the Adaptive tab, fix-it, deep-dive and retry
     quizzes, generated ("fresh numbers") questions, the Study guide's and Results' practice, and scored free-response parts.
     They all land in the same per-topic record (Engine.recordAnswer and foldFrqScore), whose tracker counts are tn (answers),
     tc (right), tk (the latest up to 8: 1 right, 0 wrong, 0.5 a free-response part with some of its points) and at (time).
   - Blanks are left out: a question left unanswered in a timed test still costs points in "What to work on", but says nothing
     about what the student knows. (Answers saved before the tracker existed cannot be told apart from blanks; they count.)
   - Retries count like any other answer: a later right answer to a question that was missed is real evidence that the fix
     stuck, and because only the latest 8 answers decide, old misses fade out as the student keeps getting the topic right.
     "Show me the answer" counts as a miss, as everywhere else in the app.
   - The lessons (App.Learn.lessonState): opened, finished ("Mark lesson as done", or every quick check answered) and the quick
     checks right out of the lesson's total. For a topic with a quick lesson that total is the quick lesson's checks and any other
     check of the full lesson the student has answered, so 3 of 3 right on the quick lesson is 100%.
   - The Daily review (recall.js): its practice questions are recorded by App.recordOne like any practice answer (above); the lesson
     quick checks answered there are kept by the review (App.Recall.answers(): the latest 8 per topic, with their times) and count
     here as practice answers: added to the answered and right counts, and placed among the latest 8 by time (before or after the
     topic's last other answer). Self-graded review cards do not count (the student grades those, nothing checks them).

   Rules (RULES below holds the numbers; the "How this is worked out" note in the tracker view says the same in words)
   - A topic is learned when its practice is strong: at least 4 answers and at least 80% of the latest (up to 8) right; or when its
     lesson is finished with at least 80% of the quick checks right (a lesson without checks needs only to be finished) and it
     has at least 2 practice answers with at least 75% of the latest right.
   - Practising: it has practice answers but is not learned yet. Lesson read: the lesson is finished (or all its quick checks are
     answered) and there is no practice yet. Otherwise not started (an opened lesson alone does not change that).
   - A unit is learned when at least 80% of its topics are learned; in progress when anything has happened in it (a topic past
     "not started", an opened lesson, a unit quiz or a practice test answer); otherwise not started.
   - Unit quizzes: unit quizzes, class-style tests focused on the unit and Build-your-own tests of that unit alone, as
     percentages (taken, best, last). Practice-test accuracy: the unit's questions inside Full practice finals, Half-length exams,
     Full AP exams and Quick checks, blanks left out.
   The tracker is a separate, positive measure of what is learned. The weak-topic chips and "What to work on" are unchanged.

   API (other tabs, the Study guide included, read these):
     App.Track.topic(id) → { id, unit, name, status: 'new' | 'studied' | 'practising' | 'learned', lessonOpened, lessonDone,
       hasLesson, checks: { right, total, answered } | null, answered, correct, recent (0–1 over the latest up to 8) | null,
       recentN, lastSeen (ms) | null, why }
     App.Track.unit(n) → { unit, name, status: 'new' | 'started' | 'learned', topics, learned, practising, studied, lessonsDone,
       lessonsOpened, quizzes: { taken, best, last } (percent or null), testAccuracy (0–1) | null, testAnswered, toLearn
       (topics still needed for the unit), why, topicList: [topic objects] }
     App.Track.course() → { units, learnedUnits: [unit numbers], learnedTopics, totalTopics, practisingTopics, studiedTopics,
       lessonsDone, text ("You have learned 3 of 9 units and 31 of 91 topics.") }
     App.Track.LABELS: status → label; App.Track.RULES; App.Track.load() resolves once the lesson progress is read (before that the
     lessons count as not opened); App.Track.lessonsLoaded(); App.Track.snapshot() and gains(before) (what an attempt changed);
     App.Track.compute(state, bank, lessonStates) is the pure core (tests/track.test.mjs).
   UI: App.Track.chip(status), App.Track.rulesNote(), the Course tracker view (#tracker, App.views.tracker), App.Track.card() for the
   top of the Progress tab, App.Track.gainNote(gains) for the results page, and the status slot of the Learn tab's topic rows
   (App.Learn.extraStatus). The tracker view also shows each topic's and unit's memory in the Daily review (strength and next review,
   App.Recall.memSlot / unitMemSlot). Styles: track.css.
   Daily review wiring: App.Recall.learnedSource returns the learned topic ids (the review's "Add every topic I have finished"), and a
   topic that becomes learned after an answer, a test or a lesson is added to the review (App.Recall.autoAdd, which honours the
   review's "Add topics automatically" setting and never adds a topic removed by hand). */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI && UI.h, Engine = g.Engine
  var App = g.App = g.App || {}
  App.views = App.views || {}
  var DAY = 86400000
  var RULES = { window: 8, minAnswers: 4, recentOk: 0.8, lessonChecks: 0.8, lessonAnswers: 2, lessonRecentOk: 0.75, unitShare: 0.8 }
  var LABELS = { 'new': 'Not started', studied: 'Lesson read', practising: 'Practising', started: 'In progress', learned: 'Learned' }
  var CHIP = { 'new': '', studied: 'chip-accent', practising: 'chip-warn', started: 'chip-warn', learned: 'chip-good' }
  var ICON = { 'new': 'more', studied: 'book', practising: 'target', started: 'target', learned: 'check' }
  var TEST_KINDS = { full: 1, half: 1, ap: 1, quick: 1 }

  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')) }
  function sum(a) { var s = 0; for (var i = 0; i < a.length; i++) s += +a[i] || 0; return s }
  function pctText(x) { return Math.round(x * 100) + '%' }

  // ---------- the evidence of one topic ----------
  /** Practice answers of a topic record: { answered, correct, tk (latest up to 8), lastSeen, review }. rv: the topic's answers to quick
      checks in the Daily review ([[time in s, 1|0, seconds]], oldest first) or nothing; they count like the others (see Evidence). */
  function practice(ts, rv) {
    var p = practiceOf(ts)
    rv = Array.isArray(rv) ? rv.filter(function (x) { return Array.isArray(x) && +x[0] > 0 }) : []
    p.review = rv.length
    if (!rv.length) return p
    var last = p.lastSeen || 0, before = [], after = []
    rv.forEach(function (x) { (x[0] * 1000 <= last ? before : after).push(x[1] ? 1 : 0) })
    p.tk = before.concat(p.tk, after).slice(-RULES.window)
    p.answered += rv.length
    p.correct += rv.filter(function (x) { return x[1] }).length
    p.lastSeen = Math.max(last, rv[rv.length - 1][0] * 1000)
    return p
  }
  function practiceOf(ts) {
    ts = ts || {}
    var tk, answered, correct
    if (Array.isArray(ts.tk)) { tk = ts.tk.slice(-RULES.window); answered = Math.max(+ts.tn || 0, tk.length); correct = Math.min(answered, +ts.tc || 0) }
    else { // a record saved before the tracker's counts existed (see Engine trackInit)
      tk = (Array.isArray(ts.recent) ? ts.recent : []).slice(-RULES.window)
      answered = Math.max(ts.a || 0, tk.length)
      correct = (ts.a || 0) >= tk.length ? Math.min(answered, ts.c || 0) : Math.max(ts.c || 0, tk.filter(function (x) { return x === 1 }).length)
    }
    var at = +ts.at || (ts.last ? ts.last * DAY : 0)
    return { answered: answered, correct: correct, tk: tk, lastSeen: answered && at ? at : null }
  }
  /** "3 of 4 right", "7 of the last 8 right", or "81% right over the last 8" when free-response parts earned half credit. */
  function recentText(tk, answered) {
    var n = tk.length, s = sum(tk), last = answered > n
    if (s % 1) return pctText(s / n) + ' right over ' + (last ? 'the last ' + n : plural(n, 'answer'))
    return s + ' of ' + (last ? 'the last ' + n : n) + ' right'
  }
  /** The status of one topic from its practice record and its lesson state (App.Learn.lessonState, or null). */
  function topicFrom(t, ts, ls, rv) {
    var p = practice(ts, rv), n = p.tk.length, recent = n ? sum(p.tk) / n : null
    ls = ls || {}
    var c = ls.checks || { right: 0, total: 0, answered: 0 }, total = +c.total || 0, answeredChecks = +c.answered || 0, right = +c.right || 0
    var lessonDone = !!ls.done, checksDone = total > 0 && answeredChecks >= total, checksOk = total ? right / total >= RULES.lessonChecks : true
    var byPractice = p.answered >= RULES.minAnswers && recent !== null && recent >= RULES.recentOk
    var lessonReady = lessonDone && checksOk
    var byLesson = lessonReady && p.answered >= RULES.lessonAnswers && recent !== null && recent >= RULES.lessonRecentOk
    var status = byPractice || byLesson ? 'learned' : p.answered > 0 ? 'practising' : lessonDone || checksDone ? 'studied' : 'new'
    var lessonBit = lessonDone ? 'Lesson done' + (answeredChecks ? ', quick checks ' + right + ' of ' + total : '') : checksDone ? 'Quick checks ' + right + ' of ' + total : ''
    var why
    var rvBit = p.review ? 'counts ' + plural(p.review, 'Daily review answer') : ''
    if (status === 'learned') why = [lessonBit, recentText(p.tk, p.answered), rvBit]
    else if (status === 'practising') {
      // what is still missing, by the rule that is closer: the lesson route when the lesson is ready, else practice alone
      var needN = lessonReady ? RULES.lessonAnswers : RULES.minAnswers, needP = lessonReady ? RULES.lessonRecentOk : RULES.recentOk
      var hint = p.answered < needN ? plural(needN - p.answered, 'more answer') + ' needed' : 'needs ' + pctText(needP) + ' of the latest right'
      why = [lessonBit, recentText(p.tk, p.answered), rvBit, hint]
    } else if (status === 'studied') why = [lessonBit, 'no practice yet']
    else why = [ls.opened ? 'Lesson opened, not finished' : 'No lesson or practice yet']
    return { id: t.id, unit: t.unit, name: t.name, status: status, lessonOpened: !!ls.opened, lessonDone: lessonDone, hasLesson: !!ls.hasLesson,
      checks: answeredChecks ? { right: right, total: total, answered: answeredChecks } : null,
      answered: p.answered, correct: p.correct, recent: recent, recentN: n, lastSeen: p.lastSeen, review: p.review, why: why.filter(Boolean).join(' · ') }
  }

  // ---------- tests and quizzes of a unit ----------
  /** The unit a finished test was focused on (a unit quiz, a class-style test on one unit, a Build-your-own test of one unit), or 0. */
  function focusUnit(e) {
    if (!e || typeof e.title !== 'string') return 0
    var m = e.kind === 'unit' ? /^Unit (\d+) quiz$/.exec(e.title) : e.kind === 'class' ? /^Unit (\d+) class-style test$/.exec(e.title) : e.kind === 'custom' ? /^Unit (\d+) test$/.exec(e.title) : null
    if (m) return +m[1]
    if (e.kind === 'unit' && Array.isArray(e.units) && e.units.length === 1 && Array.isArray(e.units[0])) return +e.units[0][0]
    return 0
  }
  function entryPct(e) { var p = typeof e.pct === 'number' ? e.pct : e.n ? (e.c || 0) / e.n : null; return p === null ? null : Math.round(p * 100) }
  /** { unit: { taken, best, last } } and { unit: { c, n } } from the history (oldest first). */
  function fromHistory(history) {
    var quiz = {}, test = {}
    ;(Array.isArray(history) ? history : []).forEach(function (e) {
      if (!e) return
      var u = focusUnit(e), p
      if (u && (p = entryPct(e)) !== null) {
        var q = quiz[u] || (quiz[u] = { taken: 0, best: null, last: null })
        q.taken++; q.best = q.best === null ? p : Math.max(q.best, p); q.last = p
      }
      if (TEST_KINDS[e.kind] && Array.isArray(e.units)) e.units.forEach(function (r) {
        if (!Array.isArray(r)) return
        var t = test[r[0]] || (test[r[0]] = { c: 0, n: 0 })
        t.c += +r[1] || 0; t.n += Math.max(0, (+r[2] || 0) - (+r[3] || 0)) // [unit, right, asked, blank]; older entries have no blank count
      })
    })
    return { quiz: quiz, test: test }
  }

  // ---------- the pure core ----------
  /** The whole tracker from saved data. state: the app's saved state; bank: Engine.bank() (units and topics); lessons: { topicId:
      App.Learn.lessonState } or null; review: App.Recall.answers() or nothing. Returns the course object (see the API at the top) plus
      byTopic: { id: topic object }. */
  function compute(state, bank, lessons, review) {
    state = state || {}
    var tops = state.topics || {}, hist = fromHistory(state.history), byTopic = {}, units = []
    lessons = lessons || {}
    review = review || {}
    ;(bank.topics || []).forEach(function (t) { byTopic[t.id] = topicFrom(t, tops[t.id], lessons[t.id], review[t.id]) })
    ;(bank.units || []).forEach(function (u) { units.push(unitFrom(u, bank, byTopic, hist)) })
    var c = { units: units, learnedUnits: [], learnedTopics: 0, totalTopics: 0, practisingTopics: 0, studiedTopics: 0, lessonsDone: 0, byTopic: byTopic }
    units.forEach(function (u) {
      if (u.status === 'learned') c.learnedUnits.push(u.unit)
      c.learnedTopics += u.learned; c.totalTopics += u.topics; c.practisingTopics += u.practising; c.studiedTopics += u.studied; c.lessonsDone += u.lessonsDone
    })
    c.text = 'You have learned ' + c.learnedUnits.length + ' of ' + plural(units.length, 'unit') + ' and ' + c.learnedTopics + ' of ' + plural(c.totalTopics, 'topic') + '.'
    return c
  }
  function unitFrom(u, bank, byTopic, hist) {
    var list = (bank.topics || []).filter(function (t) { return t.unit === u.unit }).map(function (t) { return byTopic[t.id] })
    var r = { unit: u.unit, name: u.name, topics: list.length, learned: 0, practising: 0, studied: 0, lessonsDone: 0, lessonsOpened: 0, topicList: list }
    list.forEach(function (t) {
      if (t.status === 'learned') r.learned++; else if (t.status === 'practising') r.practising++; else if (t.status === 'studied') r.studied++
      if (t.lessonDone) r.lessonsDone++
      if (t.lessonOpened) r.lessonsOpened++
    })
    var q = hist.quiz[u.unit], ts = hist.test[u.unit]
    r.quizzes = q ? { taken: q.taken, best: q.best, last: q.last } : { taken: 0, best: null, last: null }
    r.testAccuracy = ts && ts.n ? ts.c / ts.n : null
    r.testAnswered = ts ? ts.n : 0
    var need = Math.ceil(RULES.unitShare * r.topics - 1e-9)
    r.toLearn = Math.max(0, need - r.learned)
    var learned = r.topics > 0 && r.learned >= need
    var started = r.learned + r.practising + r.studied > 0 || r.lessonsOpened > 0 || r.quizzes.taken > 0 || r.testAnswered > 0
    r.status = learned ? 'learned' : started ? 'started' : 'new'
    var why = [r.learned + ' of ' + plural(r.topics, 'topic') + ' learned']
    if (r.status === 'started') {
      if (r.practising) why.push(r.practising + ' practising')
      if (r.studied) why.push(plural(r.studied, 'lesson') + ' read')
      why.push(r.toLearn + ' more to learn the unit')
    }
    if (r.quizzes.taken) why.push('best unit quiz ' + r.quizzes.best + '%')
    r.why = r.status === 'new' ? 'Nothing done in this unit yet' : why.join(' · ')
    return r
  }

  // ---------- reading the app's data ----------
  function bank() { return (App.S && App.S.B) || (Engine && Engine.bank && Engine.bank()) || { units: [], topics: [], topic: {} } }
  function state() { return (App.S && App.S.state) || {} }
  /** True once everything the tracker reads is in: the lesson progress, and the Daily review's answers (loaded, or its read failed). */
  function lessonsLoaded() { return !!(App.Learn && typeof App.Learn.progress === 'function' && App.Learn.progress()) && reviewSettled() }
  function reviewSettled() { return !App.Recall || typeof App.Recall.settled !== 'function' || App.Recall.settled() }
  function reviewAnswers() { try { return App.Recall && typeof App.Recall.answers === 'function' ? App.Recall.answers() : {} } catch (e) { return {} } }
  function lessonOf(id) { return App.Learn && typeof App.Learn.lessonState === 'function' ? App.Learn.lessonState(id) : null }
  function allLessons() { return App.Learn && typeof App.Learn.allLessonStates === 'function' ? App.Learn.allLessonStates() : {} }
  function course() { return compute(state(), bank(), allLessons(), reviewAnswers()) }
  function topic(id) {
    var B = bank(), t = B.topic && B.topic[id]
    if (!t) return null
    return topicFrom(t, (state().topics || {})[id], lessonOf(id), reviewAnswers()[id])
  }
  function unit(n) {
    var B = bank(), u = (B.units || []).filter(function (x) { return x.unit === +n })[0]
    if (!u) return null
    var byTopic = {}, ls = {}, rv = reviewAnswers()
    B.topics.forEach(function (t) { if (t.unit === u.unit) { ls[t.id] = lessonOf(t.id); byTopic[t.id] = topicFrom(t, (state().topics || {})[t.id], ls[t.id], rv[t.id]) } })
    return unitFrom(u, B, byTopic, fromHistory(state().history))
  }
  /** What is learned now: { topics: { id: 1 }, units: { n: 1 } }. */
  function snapshot() {
    var c = course(), s = { topics: {}, units: {} }
    Object.keys(c.byTopic).forEach(function (id) { if (c.byTopic[id].status === 'learned') s.topics[id] = 1 })
    c.learnedUnits.forEach(function (u) { s.units[u] = 1 })
    return s
  }
  /** What became learned since a snapshot: { topics: [ids in course order], units: [numbers] }. */
  function gains(before) {
    var now = snapshot(), B = bank()
    before = before || { topics: {}, units: {} }
    return { topics: B.topics.map(function (t) { return t.id }).filter(function (id) { return now.topics[id] && !before.topics[id] }),
      units: Object.keys(now.units).map(Number).filter(function (u) { return !before.units[u] }).sort(function (a, b) { return a - b }) }
  }
  var loading = null
  /** Resolves once the lesson progress and the Daily review's answers are read (they then count). Never rejects. */
  function load() {
    if (lessonsLoaded()) return Promise.resolve(true)
    if (!loading) {
      var parts = []
      if (App.Learn && typeof App.Learn.load === 'function') parts.push(App.Learn.load())
      if (App.Recall && typeof App.Recall.load === 'function' && !reviewSettled()) parts.push(App.Recall.load())
      loading = Promise.all(parts).then(function () { loading = null; return true }, function () { loading = null; return false })
    }
    return loading
  }
  /** The ids of the topics learned now (for the Daily review). */
  function learnedIds() { var c = course(); return Object.keys(c.byTopic).filter(function (id) { return c.byTopic[id].status === 'learned' }) }

  App.Track = { topic: topic, unit: unit, course: course, LABELS: LABELS, RULES: RULES, compute: compute, topicFrom: topicFrom, practice: practice,
    focusUnit: focusUnit, fromHistory: fromHistory, snapshot: snapshot, gains: gains, load: load, lessonsLoaded: lessonsLoaded, learnedIds: learnedIds }

  if (!h) return // loaded without a document (the logic tests)

  // ---------- pieces for the views ----------
  /** A status chip: icon and words, so colour is never the only sign. */
  function chip(status, extraCls) {
    return h('span', { class: 'chip trk-chip ' + (CHIP[status] || '') + (extraCls ? ' ' + extraCls : ''), 'data-status': status },
      UI.icon(ICON[status] || 'more', 13), h('span', { text: LABELS[status] || status }))
  }
  /** The rules in words, as a fold-out note. */
  function rulesNote() {
    return h('details', { class: 'disclose trk-rules' }, h('summary', null, h('span', { text: 'How this is worked out' })),
      h('div', { class: 'disclose-body' }, h('ul', { class: 'trk-rule-list' },
        h('li', null, h('b', { text: 'Learned topic: ' }), 'at least 4 practice answers with at least 80% of your latest 8 right; or its lesson finished with at least 80% of the quick checks right, plus at least 2 practice answers with at least 75% of the latest right.'),
        h('li', null, h('b', { text: 'Practising: ' }), 'you have answered questions on it, but not enough yet, or not enough of the latest ones right.'),
        h('li', null, h('b', { text: 'Lesson read: ' }), 'you finished its lesson (or answered all its quick checks) and have not practised it yet.'),
        h('li', null, h('b', { text: 'Learned unit: ' }), 'at least 80% of its topics are learned. A unit is in progress once you have done anything in it.'),
        h('li', null, h('b', { text: 'What counts: ' }), 'every question you answer anywhere in the app: practice tests, unit quizzes, class-style tests, Adaptive practice, fix-it and retry quizzes, fresh-numbers questions and scored free-response parts, plus the lessons you read. Questions left blank do not count. Retries count like any answer, and only your latest 8 answers on a topic decide, so old mistakes fade as you get it right.'),
        App.Recall ? h('li', null, h('b', { text: 'Daily review: ' }), 'its practice questions count like any other answer, and so do the lesson quick checks you answer there (the latest 8 of each topic). Cards you grade yourself do not count. A topic that becomes learned joins your Daily review by itself when “Add topics automatically” is on. Its memory strength (Strong, Okay or Fading) estimates how much of the topic you would remember today; it does not change whether the topic is learned.') : null,
        h('li', null, 'This is a record of what you have learned. “What to work on” on the Results tab still lists the topics that cost you points.'))))
  }
  function bar(done, total, label) {
    var frac = total ? done / total : 0
    return h('div', { class: 'trk-bar', role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(done), 'aria-valuetext': done + ' of ' + total + ' topics learned' },
      h('i', { style: { width: (done ? Math.max(4, Math.round(frac * 100)) : 0) + '%' } }))
  }
  function unitFacts(u) {
    var q = u.quizzes
    return [
      'Lessons finished: ' + u.lessonsDone + ' of ' + u.topics,
      'Unit quizzes: ' + (q.taken ? q.taken + ' taken · best ' + q.best + '% · last ' + q.last + '%' : 'none yet'),
      'Practice tests: ' + (u.testAccuracy === null ? 'none answered yet' : pctText(u.testAccuracy) + ' of ' + plural(u.testAnswered, 'question') + ' right')
    ]
  }
  function topicRow(t) {
    var B = bank(), name = t.id + ' ' + t.name
    function sr(el) { el.appendChild(h('span', { class: 'sr-only', text: ': ' + name })); return el }
    return h('li', { class: 'trk-topic', 'data-topic': t.id, 'data-status': t.status },
      h('div', { class: 'trk-topic-head' }, h('span', { class: 'tid', text: t.id }), h('span', { class: 'trk-tname', text: t.name }), chip(t.status)),
      h('p', { class: 'fine trk-why', text: t.why }),
      App.Recall ? h('p', { class: 'trk-mem' }, App.Recall.memSlot(t.id, true)) : null,
      h('div', { class: 'trk-acts' },
        sr(h('a', { class: 'btn btn-sm', href: '#learn-' + t.id }, UI.icon('bulb'), h('span', { text: 'Learn it' }))),
        sr(h('a', { class: 'btn btn-sm', href: '#adaptive-' + t.id }, UI.icon('target'), h('span', { text: 'Practise it' }))),
        App.Recall ? sr(h('a', { class: 'btn btn-sm', href: '#review-' + t.id }, UI.icon('refresh'), h('span', { text: 'Review it' }))) : null,
        B.notes && B.notes[t.id] ? sr(UI.btn('Review card', { cls: 'btn-sm', icon: 'book', onclick: function () { App.openNote(t.id) } })) : null))
  }
  /** One unit of the tracker: a fold-out card whose topics are drawn when it opens. */
  function unitCard(u, open) {
    var body = h('div', { class: 'trk-unit-body' }), filled = false
    // the count is beside the bar, so the line under the name keeps the rest of the reason
    var sub = u.why.replace(/^\d+ of \d+ topics? learned( · )?/, '') || (u.status === 'learned' ? (u.learned === u.topics ? 'Every topic learned' : 'At least 80% of its topics learned') : u.why)
    function fill() {
      if (filled) return
      filled = true
      body.appendChild(h('ul', { class: 'trk-facts' }, unitFacts(u).map(function (x) { return h('li', { class: 'fine', text: x }) })))
      body.appendChild(h('ol', { class: 'trk-topics', 'aria-label': 'Unit ' + u.unit + ' topics' }, u.topicList.map(topicRow)))
      if (App.Recall) App.Recall.fillMemory(body)
    }
    var d = h('details', { class: 'card trk-unit', id: 'trk-u' + u.unit, 'data-unit': u.unit, 'data-status': u.status, ontoggle: function () { if (d.open) fill() } },
      h('summary', { class: 'trk-unit-sum' },
        h('span', { class: 'unit-sym', text: (App.UNIT_SYM && App.UNIT_SYM[u.unit]) || String(u.unit), 'aria-hidden': 'true' }),
        h('span', { class: 'trk-unit-title' }, h('b', { text: 'Unit ' + u.unit + ': ' + u.name }), h('span', { class: 'fine trk-why', text: sub }), App.Recall ? App.Recall.unitMemSlot(u.unit) : null),
        h('span', { class: 'trk-unit-prog' }, chip(u.status), bar(u.learned, u.topics, 'Unit ' + u.unit + ' topics learned'), h('span', { class: 'fine num trk-count', text: u.learned + ' of ' + u.topics + ' learned' }))),
      body)
    if (open) { d.open = true; fill() }
    return d
  }
  function learnedList(c) {
    return h('p', { class: 'trk-learned-units' }, h('b', { text: 'Units learned: ' }),
      c.learnedUnits.length ? c.learnedUnits.map(function (n) { return 'Unit ' + n + ' (' + c.units.filter(function (u) { return u.unit === n })[0].name + ')' }).join(', ')
        : 'none yet. A unit counts once 80% of its topics are learned.')
  }
  /** The tracker's section at the top of the Progress tab. */
  function card() {
    var c = course()
    var sec = h('section', { class: 'section trk-card-sec', 'aria-labelledby': 'h-trk' },
      h('div', { class: 'section-head' }, h('h2', { id: 'h-trk', text: 'Course tracker' }), h('a', { href: '#tracker', text: 'Open the course tracker' })),
      h('div', { class: 'card trk-card' },
        h('p', { class: 'trk-summary', text: c.text }),
        learnedList(c),
        App.unitBars(c.units.map(function (u) { return { label: 'Unit ' + u.unit, sub: u.name, frac: u.topics ? u.learned / u.topics : 0, text: u.learned + '/' + u.topics, note: LABELS[u.status] } })),
        h('a', { class: 'btn btn-sm', href: '#tracker' }, UI.icon('list'), h('span', { text: 'Every unit and topic' }))))
    return sec
  }
  /** "Tracker" note on the results page: the topics (and units) a finished attempt made learned. */
  function gainNote(gn) {
    if (!gn || !((gn.topics && gn.topics.length) || (gn.units && gn.units.length))) return null
    var B = bank(), parts = []
    if (gn.topics.length) parts.push((gn.topics.length === 1 ? 'Now learned: ' : 'Now learned, ' + gn.topics.length + ' topics: ') + gn.topics.map(function (id) { return id + ' ' + (B.topic[id] ? B.topic[id].name : '') }).join('; ') + '.')
    if (gn.units.length) parts.push((gn.units.length === 1 ? 'Unit ' + gn.units[0] + ' is' : App.unitsText ? App.unitsText(gn.units) + ' are' : 'Units ' + gn.units.join(', ') + ' are') + ' now learned.')
    return h('div', { class: 'note trk-gain', role: 'note' }, h('p', null, h('b', { text: 'Tracker. ' }), parts.join(' ') + ' '), h('a', { href: '#tracker', text: 'Open the course tracker' }))
  }

  // ---------- the Course tracker view (#tracker) ----------
  App.NAV_OF = App.NAV_OF || {}
  App.NAV_OF.tracker = 'history'
  App.views.tracker = function (el, arg) {
    var page = h('div', { class: 'page fade-in trk-page' }), body = h('div')
    var hero = App.hero('Progress', 'Course tracker', 'Which units and topics you have learned, from your practice tests, quizzes, topic practice and the lessons you went through.')
    page.appendChild(hero.el)
    page.appendChild(body)
    page.appendChild(App.footer())
    el.appendChild(page)
    App.focusHead(hero.h1)
    function draw() {
      UI.clear(body)
      var c = course()
      body.appendChild(h('p', { class: 'trk-summary trk-summary-big', role: 'status', text: c.text }))
      body.appendChild(h('div', { class: 'trk-stats' },
        stat('Units learned', c.learnedUnits.length, c.units.length), stat('Topics learned', c.learnedTopics, c.totalTopics),
        stat('Practising', c.practisingTopics, null, 'topics'), stat('Lessons finished', c.lessonsDone, c.totalTopics)))
      body.appendChild(learnedList(c))
      body.appendChild(rulesNote())
      var open = arg && arg.unit ? arg.unit : 0
      body.appendChild(h('section', { class: 'section', 'aria-labelledby': 'h-trk-units' }, h('div', { class: 'section-head' }, h('h2', { id: 'h-trk-units', text: 'Units' }), h('p', { text: 'Open a unit for its topics.' })),
        h('div', { class: 'trk-units' }, c.units.map(function (u) { return unitCard(u, u.unit === open) }))))
      if (App.Recall) App.Recall.fillMemory(body)
      body.appendChild(h('div', { class: 'row', style: { 'margin-top': '22px' } }, h('a', { class: 'btn', href: '#history' }, UI.icon('left'), h('span', { text: 'Your progress' })), h('a', { class: 'btn btn-ghost', href: '#learn', text: 'Learn tab' })))
    }
    function stat(k, v, of, unitWord) {
      return h('div', { class: 'stat' }, h('span', { class: 'k', text: k }), h('span', { class: 'v' }, String(v), of !== null ? h('small', { text: ' / ' + of }) : null), h('span', { class: 's', text: unitWord || '' }))
    }
    draw()
    // lesson progress is read on first use; draw again once it is in (it rarely changes anything visible)
    if (!lessonsLoaded()) load().then(function () { if (page.isConnected) draw() })
  }

  App.Track.chip = chip
  App.Track.rulesNote = rulesNote
  App.Track.card = card
  App.Track.gainNote = gainNote
  App.Track.unitCard = unitCard

  // The Learn tab's topic rows have one status slot; the tracker's chip goes there (learn.js draws the why lines itself).
  if (App.Learn) App.Learn.extraStatus = function (topicId) { var t = topic(topicId); return t ? chip(t.status, 'trk-chip-sm') : null }
  // Lesson progress is read soon after the app is ready, so a test finished before the Learn tab was opened still counts it.
  if (App.on) App.on('ready', function () { setTimeout(load, 0) })

  // ---------- the Daily review (recall.js, loaded after this file) ----------
  // A topic that becomes learned joins the review: the learned set is noted once everything is read, and after each answer, test,
  // lesson change or review answer the topics learned since then are added (autoAdd honours the review's automatic-adding setting).
  var learnedBefore = null
  function addNewlyLearned() {
    if (!App.Recall || typeof App.Recall.autoAdd !== 'function' || !App.S || !App.S.ready || learnedBefore === null) return
    var now = learnedIds(), fresh = now.filter(function (id) { return learnedBefore.indexOf(id) < 0 })
    learnedBefore = now
    if (fresh.length) App.Recall.autoAdd(fresh)
  }
  if (App.on) {
    App.on('ready', function () {
      if (App.Recall) App.Recall.learnedSource = learnedIds
      load().then(function () { learnedBefore = learnedIds() })
    })
    ;['record', 'finish', 'learn', 'track', 'reset'].forEach(function (ev) { App.on(ev, function () { setTimeout(addNewlyLearned, 0) }) })
  }
})(typeof window !== 'undefined' ? window : globalThis)
