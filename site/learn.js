/* Learn tab (#learn): a lesson for every topic of the course (Units 1–9). A topic opens with its quick lesson (docs/QUICK_GUIDE.md: about
   ten minutes, what the student asked for), and the full lesson (docs/LESSON_GUIDE.md) is one tap away behind "Go deeper". A topic
   whose quick lesson is not written yet opens its full lesson.
   Pages:
   - #learn                  the course map: the nine units with their exam weight, their course-tracker status and how many topics are learned,
                             and a "Continue where you left off" button (the last lesson opened while it is unfinished, at the part it was left
                             at or the next one with checks to answer, else the next unfinished lesson);
   - #learn-u<unit>          a unit page: the unit overview (overview, big ideas, path), then every topic with its minutes, hook and goals;
   - #learn-<topicId>        the quick lesson: the big idea, a picture, the idea built up in numbered steps, the pieces put together (each equation
                             with what its symbols mean), worked problems, what to watch out for, the little things, and 3 or so quick checks.
                             A big topic has 2–3 parts, one per page: #learn-<topicId>-p<n> (part 1 is the topic's own address);
   - #learn-<topicId>-full   the full lesson: hook, goals, the teaching sections with figures and callouts, "Equations, explained" (each equation with
                             its symbols, why it works, when it applies, its rearranged forms and setups to try first), key terms, worked
                             examples revealed one step at a time, common mistakes, the little things, the exam, quick checks with instant
                             feedback, the summary. Links that then scroll to a place in it (the study guide's "Why it works") use this address.
   Both lessons end with "Mark lesson as done", practice, the review card, the study guide and the previous / next lesson.
   In the full lesson the equation cards put "Why it works" first and every setup is hidden until asked for (try it first, then check);
   the quick lesson shows everything at once.
   A part the lesson does not have, or any other text after the topic, opens the topic normally; when the quick lessons of a unit cannot
   be read, the full lesson opens and says so.
   An id the bank does not have arrives as arg.unknown (the course map opens and says so).
   Data: data/lessons.json (an index: unit overviews and one outline per lesson, written by tools/build.mjs) is read the first time the
   tab opens; data/lessons-u<unit>.json (the full lessons of one unit) when a lesson of that unit opens, through App.lessonUnit (app.js),
   the one cache every tab shares, so a unit file is fetched and parsed at most once per page load. Lessons arrive topic by topic,
   so every page copes with a unit that has few or none: such a topic shows "Lesson coming soon" with its review card and practice.
   data/quick-u<unit>.json (the quick lessons of one unit, through App.quickUnit) is read when one of them opens; the index says which
   topics have one (lessons[].quick: its minutes and, per part, its title and the positions of its checks in the full lesson).
   Progress is its own document, "learn", saved through Store like every other document (the person's database record, else this
   browser): { v: 1, opened: { topicId: ms of the latest visit }, done: { topicId: ms }, last: { topic, at, part (only when a later part of
   a quick lesson was open) } | null,
   checks: { topicId: { a: [chosen choice or null per quick check], r: [true / false / null: was it right], at } }, updated }.
   The checks are the full lesson's, in its order. A quick lesson asks some of them, so an answer given on either page shows on both.
   A lesson counts as done (finished) when the student presses "Mark lesson as done", has answered every check of the quick lesson (all
   its parts) or, in the full lesson, every check there. Whether the
   topic is learned is the course tracker's call (track.js: the lesson, its quick checks and practice together); the Learn tab shows
   the tracker's status of each unit and topic, and says "Lesson done" for the lesson itself so the two are never confused.
   Reset progress (App.emit('reset')) deletes it. Every change emits App.emit('learn', { topic }). A page that comes back to the front takes
   in what another browser tab or device saved meanwhile (lookAgain).
   For other tabs (the course tracker): App.Learn.load() resolves once the index and progress are read; then
   App.Learn.lessonState(topicId) → { opened, done, openedAt, doneAt, hasLesson, checks: { right, total, answered } } and
   App.Learn.allLessonStates() → { topicId: that state } for every topic. Topic rows on the map and unit pages have one status slot
   (.ln-status); App.Learn.extraStatus(topicId), when another tab sets it, returns a node added to that slot.
   Daily review (recall.js, when loaded): finishing a lesson ("Mark lesson as done" or the last quick check) adds its topic to the
   review through App.Recall.autoAdd (only when the review's "Add topics automatically" setting is on) and the end card says so;
   this is the only path that adds finished lessons, so nothing is added twice. Each lesson links its two-minute Recap (#recap-<topic>)
   and its review page (#review-<topic>) and shows the topic's memory strength; unit pages show it per topic, and the course map
   shows "N reviews due" beside "Continue where you left off".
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
  function isInt(x) { return typeof x === 'number' && x % 1 === 0 }
  function empty() { return { v: 1, opened: {}, done: {}, last: null, checks: {}, updated: 0 } }
  function times(m) { if (!isObj(m)) return {}; Object.keys(m).forEach(function (t) { var v = +m[t]; if (v > 0) m[t] = v; else delete m[t] }); return m }
  /** Repairs a stored progress record (anything missing or damaged becomes empty). Returns the same object when it was usable. */
  function normalize(d) {
    if (!isObj(d)) d = empty()
    d.v = 1
    d.opened = times(d.opened)
    d.done = times(d.done)
    var last = isObj(d.last) && typeof d.last.topic === 'string' && d.last.topic ? d.last : null
    d.last = last ? { topic: last.topic, at: +last.at || 0 } : null
    if (last && isInt(last.part) && last.part >= 1 && last.part <= 9) d.last.part = last.part
    if (!isObj(d.checks)) d.checks = {}
    Object.keys(d.checks).forEach(function (t) {
      var c = d.checks[t]
      if (!isObj(c) || !Array.isArray(c.a)) { delete d.checks[t]; return }
      var a = c.a.map(function (x) { return typeof x === 'number' && x >= 0 && x % 1 === 0 ? x : null }), r = Array.isArray(c.r) ? c.r : []
      d.checks[t] = { a: a, r: a.map(function (x, i) { return x === null ? null : r[i] === true ? true : r[i] === false ? false : null }), at: +c.at || 0 }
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
    Object.keys(b.opened).forEach(function (t) { a.opened[t] = Math.max(a.opened[t] || 0, b.opened[t]) })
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
      if (l.quick !== undefined) { l.quick = normQuick(l.quick, +l.checks || 0); if (!l.quick) delete l.quick }
    })
    units.forEach(function (u) { if (!Array.isArray(u.bigIdeas)) u.bigIdeas = [] })
    return { units: units, lessons: lessons }
  }
  /** The outline of a quick lesson, safe to read ({ minutes, parts: [{ title, minutes, checks: [position in the full lesson's checks] }] }),
      or null when it has no part with a check. total: how many checks the full lesson has. */
  function normQuick(q, total) {
    if (!isObj(q) || !Array.isArray(q.parts)) return null
    var parts = q.parts.filter(isObj).map(function (p) {
      p.checks = (Array.isArray(p.checks) ? p.checks : []).filter(function (c, i, a) { return isInt(c) && c >= 0 && c < total && a.indexOf(c) === i })
      return p
    })
    return parts.some(function (p) { return p.checks.length }) ? { minutes: +q.minutes || 0, parts: parts } : null
  }
  /** The positions (in the full lesson's checks) of every check of a topic's quick lesson, in order; [] without a quick lesson. */
  function quickPositions(outline) {
    var out = []
    if (outline && outline.quick) outline.quick.parts.forEach(function (p) { p.checks.forEach(function (c) { if (out.indexOf(c) < 0) out.push(c) }) })
    return out.sort(function (a, b) { return a - b })
  }
  /** Minutes and number of quick checks of the lesson a topic opens with: the quick lesson, else the full one. */
  function minutesOf(outline) { return outline ? (outline.quick && outline.quick.minutes) || +outline.minutes || 0 : 0 }
  function checksOf(outline) { return outline ? quickPositions(outline).length || +outline.checks || 0 : 0 }
  /** The part n of a topic's quick lesson when it has one, else 1. */
  function partOf(outline, n) { return outline && outline.quick && isInt(n) && n >= 1 && n <= outline.quick.parts.length ? n : 1 }
  /** The address of a topic's lesson: at is a part number (part 1 is the topic's own address) or 'full'. */
  function path(topicId, at) { return '#learn-' + topicId + (at === 'full' ? '-full' : at > 1 ? '-p' + at : '') }
  /** { topicId: outline } for the lessons in the index. */
  function lessonMap(idx) { var m = {}; ((idx && idx.lessons) || []).forEach(function (l) { m[l.topic] = l }); return m }
  /** The overview of a unit from the index, or null. */
  function overviewOf(idx, unit) { return ((idx && idx.units) || []).filter(function (u) { return u.unit === unit })[0] || null }
  /** Counts for one unit: { topics, lessons (written so far), done (topics marked learned), minutes (of the lessons as they open: quick
      where there is one) }. */
  function unitProgress(topics, idx, prog, unit) {
    var have = lessonMap(idx), r = { topics: 0, lessons: 0, done: 0, minutes: 0 }
    topics.forEach(function (t) {
      if (t.unit !== unit) return
      r.topics++
      if (have[t.id]) { r.lessons++; r.minutes += minutesOf(have[t.id]) }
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
  /** Where "Continue where you left off" goes: { topic, part }, or null. The part is the one last opened, or, when its checks are all
      answered, the next one that has checks left (a student who stops after part 1 goes on with part 2). */
  function continueAt(topics, idx, prog) {
    var id = nextLesson(topics, idx, prog), last = prog && prog.last
    if (!id || !last || last.topic !== id) return id ? { topic: id, part: 1 } : null
    var l = lessonMap(idx)[id], saved = prog.checks[id], n = partOf(l, last.part)
    if (l.quick && saved && saved.a.length === +l.checks) for (var k = n; k <= l.quick.parts.length; k++) if (!allAnswered(l.quick.parts[k - 1].checks, saved.a)) return { topic: id, part: k }
    return { topic: id, part: n }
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
  // A quick lesson asks some of the full lesson's own checks, and its answers are kept in the same list (indexed by the full lesson's
  // checks), so an answer given on either page shows on both.
  /** The saved answers of a topic, one per check of the full lesson, as the quick lesson reads them. outline: the topic's index entry;
      quick: its quick lesson. A list that does not fit (see answersFor) is ignored. */
  function quickAnswers(outline, quick, prog) {
    var total = (outline && +outline.checks) || 0, saved = prog && prog.checks[quick.topic], out = []
    for (var i = 0; i < total; i++) out.push(null)
    if (!saved || saved.a.length !== total) return out
    var bad = quick.parts.some(function (p) { return p.checks.some(function (c) { var x = saved.a[c.i]; return x !== null && !(x < c.choices.length) }) })
    return bad ? out : saved.a.slice()
  }
  /** Records an answer given in the quick lesson: the check at position i of the full lesson. Every other answer stays as it is. */
  function saveCheck(prog, outline, quick, i, choice, right, now) {
    var a = quickAnswers(outline, quick, prog), had = prog.checks[quick.topic]
    var r = a.map(function (x, k) { return x === null || !had ? null : had.r[k] })
    a[i] = choice; r[i] = right
    prog.checks[quick.topic] = { a: a, r: r, at: now || Date.now() }
  }
  /** Clears the answers at some positions (the checks shown on a quick page); the record goes when nothing is left in it. */
  function clearChecks(prog, topicId, positions, now) {
    var c = prog.checks[topicId]
    if (!c) return
    positions.forEach(function (i) { if (i < c.a.length) { c.a[i] = null; c.r[i] = null } })
    if (c.a.some(function (x) { return x !== null })) c.at = now || Date.now()
    else delete prog.checks[topicId]
  }
  /** True when every check at these positions is answered (never for none): a part, or the whole quick lesson, is then finished. */
  function allAnswered(positions, answers) { return positions.length > 0 && positions.every(function (i) { return answers[i] !== null && answers[i] !== undefined }) }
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
  /** The score line under the checks of a quick lesson, or of one of its parts (parts: how many it has). */
  function quickScoreText(s, parts) { var t = scoreText(s); return parts > 1 && !s.answered ? t.replace('finish the lesson', 'finish this part') : t }
  /** The progress of one lesson for other tabs: { opened, done, openedAt, doneAt, hasLesson, checks: { right, total, answered } }.
      outline: the lesson's entry in the index (or null); lesson: the full lesson when it is loaded (its answer key makes "right"
      exact; without it the right / wrong flags saved with each answer are used). Saved answers that no longer fit the lesson count as none.
      checks.total: every check of the full lesson; for a topic with a quick lesson, the quick lesson's checks and every other check
      the student has answered (so 3 of 3 right on the quick lesson is all of them, and no answer given in the full lesson is lost). */
  function stateOf(prog, topicId, outline, lesson) {
    var p = prog || empty(), c = p.checks && p.checks[topicId]
    var total = lesson && Array.isArray(lesson.checks) ? lesson.checks.length : outline ? +outline.checks || 0 : c ? c.a.length : 0
    var r = { opened: !!(p.opened && p.opened[topicId]), done: !!p.done[topicId], openedAt: (p.opened && p.opened[topicId]) || 0, doneAt: p.done[topicId] || 0,
      hasLesson: !!(outline || lesson), checks: { right: 0, total: total, answered: 0 } }
    var fits = !!c && c.a.length === total, a = !fits ? [] : lesson ? answersFor(lesson, p) : c.a, quick = quickPositions(outline)
    a.forEach(function (x, i) {
      if (x === null) return
      r.checks.answered++
      if (lesson ? x === lesson.checks[i].answer : c.r[i] === true) r.checks.right++
    })
    if (quick.length) r.checks.total = r.checks.answered + quick.filter(function (i) { return a[i] === null || a[i] === undefined }).length
    return r
  }
  var SYM_WORDS = { the: 1, a: 1, an: 1, and: 1, or: 1, of: 1, 'in': 1, is: 1, per: 1, 'with': 1, 'for': 1, to: 1, at: 1, its: 1, which: 1, where: 1, when: 1, it: 1 }
  function visible(x) { return String(x).replace(/<[^>]*>/g, '') }
  /** A short symbol such as P, ΔH°, K<sub>a</sub> or [A]<sub>0</sub>, or a few of them joined by commas, "and" or " + ": each at most
      8 characters without its subscripts and superscripts, and not an ordinary word ("the", "mass", "number"). */
  function balanced(x) {
    var v = visible(x), d = 0
    for (var i = 0; i < v.length; i++) { var c = v.charAt(i); if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') { if (!d) return false; d-- } }
    return !d && ['sub', 'sup', 'i', 'b'].every(function (t) { return (x.match(new RegExp('<' + t + '>', 'g')) || []).length === (x.match(new RegExp('</' + t + '>', 'g')) || []).length })
  }
  /** The left side of "term = meaning": at most 28 visible characters, whole brackets and tags, no sentence punctuation, and not
      starting with an ordinary little word ("for one substance, KE = …" is prose, not a term). */
  function termish(x) {
    var v = visible(x)
    return v.length <= 28 && balanced(x) && !/[.;:]/.test(v) && !SYM_WORDS[v.split(/\s+/)[0].toLowerCase()]
  }
  function symbolish(x) {
    if (!balanced(x)) return false
    var base = String(x).replace(/<(sub|sup)>[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, '')
    return base.split(/\s*,\s*|\s+and\s+|\s+\+\s+/).every(function (b) { return !!b && b.length <= 8 && !/\s/.test(b) && !SYM_WORDS[b.toLowerCase()] && !/^[a-z]{3,}:?$/.test(b) })
  }
  /** Splits an equation's "meaning" into rows of a symbol list: [{ sym, text }], sym '' for a note row with no symbol.
      Two ways of writing are read: "P = pressure (atm); V = volume (L); …" (the part before the first " = " is the symbol, at most
      28 visible characters) and "P pressure (atm), V volume (L), and T temperature (K)" (a short symbol, at most 8 visible characters
      and not an ordinary word, then its meaning). Rows are split at semicolons when there are any, else at commas, never inside
      brackets or tags. A constant keeps its "= " ("R = 0.08206 …"). Returns null when fewer than two rows (or fewer than half of
      them) have a symbol: the meaning is then shown as written. */
  function symbolList(meaning) {
    var s = String(meaning || ''), parts = [], cur = '', depth = 0, tag = false, semi = false
    for (var i = 0, d0 = 0, t0 = false; i < s.length; i++) { // semicolons outside brackets and tags decide the separator
      var c0 = s.charAt(i)
      if (c0 === '<') t0 = true; else if (c0 === '>') t0 = false
      else if (!t0 && (c0 === '(' || c0 === '[')) d0++; else if (!t0 && (c0 === ')' || c0 === ']')) d0 = Math.max(0, d0 - 1)
      else if (!t0 && !d0 && c0 === ';') semi = true
    }
    for (var j = 0; j < s.length; j++) {
      var ch = s.charAt(j)
      if (ch === '<') tag = true
      else if (ch === '>') tag = false
      else if (!tag && (ch === '(' || ch === '[')) depth++
      else if (!tag && (ch === ')' || ch === ']')) depth = Math.max(0, depth - 1)
      if (!tag && !depth && (semi ? ch === ';' : ch === ',' && /\s/.test(s.charAt(j + 1)))) { parts.push(cur); cur = ''; continue }
      cur += ch
    }
    parts.push(cur)
    parts = parts.map(function (x) { return x.trim().replace(/^and\s+/, '').replace(/[.;,]$/, '') }).filter(Boolean)
    if (parts.length < 2) return null
    var syms = 0
    var out = parts.map(function (p) {
      var eq = /^(.+?)\s=\s(\S[\s\S]*)$/.exec(p)
      if (eq && termish(eq[1])) { syms++; return { sym: eq[1], text: /^[−\-\d.]/.test(visible(eq[2])) ? '= ' + eq[2] : eq[2] } }
      // "P pressure (atm)", "M is the molarity", "a, b coefficients", "M<sub>1</sub> and V<sub>1</sub> are the starting …"
      var m = /^((?:[^\s,]+(?:,\s*|\s+and\s+|\s+\+\s+))*[^\s,]+)\s+(\S[\s\S]*)$/.exec(p)
      if (m && symbolish(m[1].replace(/:$/, ''))) { syms++; return { sym: m[1].replace(/:$/, ''), text: m[2].replace(/^(?:is|are)\s+/, '') } }
      return { sym: '', text: p }
    })
    return syms >= 2 && syms * 2 >= out.length ? out : null
  }
  App.Learn = { empty: empty, normalize: normalize, merge: merge, normIndex: normIndex, lessonMap: lessonMap, overviewOf: overviewOf, unitProgress: unitProgress,
    nextLesson: nextLesson, neighbours: neighbours, answersFor: answersFor, checkScore: checkScore, scoreText: scoreText, stateOf: stateOf, symbolList: symbolList, DOC: DOC,
    quickPositions: quickPositions, minutesOf: minutesOf, checksOf: checksOf, partOf: partOf, path: path, continueAt: continueAt, quickAnswers: quickAnswers,
    saveCheck: saveCheck, clearChecks: clearChecks, allAnswered: allAnswered, quickScoreText: quickScoreText, extraStatus: null }

  // ---------- loading ----------
  var cache = { idx: null, idxP: null, units: {}, unitP: {}, prog: null, progP: null }
  function getJson(name) { return fetch('data/' + name + '.json').then(function (r) { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json() }) }
  /** A unit's full lesson file through the app's shared cache (App.lessonUnit: read once per page load for every tab), else directly. */
  function lessonFile(unit) { return typeof App.lessonUnit === 'function' ? App.lessonUnit(unit) : getJson('lessons-u' + unit) }
  function quickFile(unit) { return typeof App.quickUnit === 'function' ? App.quickUnit(unit) : getJson('quick-u' + unit) }
  /** Resolves a topic's quick lesson, or null when its unit's file cannot be read (tried again next time) or does not have it. */
  function loadQuick(topicId) {
    return quickFile(+topicId.split('.')[0]).then(function (list) {
      return (Array.isArray(list) ? list : []).filter(function (q) { return isObj(q) && q.topic === topicId && Array.isArray(q.parts) && q.parts.length })[0] || null
    }).catch(function (e) { if (g.console) console.warn('Quick lesson not loaded: ' + e.message); return null })
  }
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
      cache.unitP[unit] = lessonFile(unit).then(function (list) {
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
    // Before the app has opened its store nothing can be read for certain; an empty record cached now could later overwrite real progress.
    if (Store.mode() === 'loading') return Promise.resolve(empty())
    if (!cache.progP) cache.progP = Store.load(DOC, { merge: merge }).then(function (r) { cache.prog = normalize(r.value); cache.progP = null; return cache.prog })
    return cache.progP
  }
  /** Saves the progress record (after delay ms, default 600) and tells other tabs which lesson changed. */
  function saveProg(delay, topicId) {
    if (!cache.prog) return
    cache.prog.updated = Date.now()
    Store.save(DOC, cache.prog, delay === undefined ? 600 : delay)
    App.emit('learn', { topic: topicId || null })
  }
  // The student can have the app open twice: the full lesson in another browser tab, or a phone and a laptop. Each keeps its own copy of the
  // record and saves all of it, so a page that comes back to the front first takes in what was saved meanwhile (merge: nothing is lost);
  // else its next save would put its older copy over a lesson finished in the other one. live: paints the lesson on the page again.
  var live = null, looking = false
  function lookAgain() {
    var p = cache.prog
    if (!p || looking) return
    var at = p.updated
    looking = true
    Store.fresh(DOC).then(function (r) {
      looking = false
      if (cache.prog !== p || !r.sure || !isObj(r.value) || !(r.value.updated > at)) return
      var changed = p.updated !== at
      merge(DOC, p, r.value) // into the same object: the page on screen holds it
      if (changed) Store.save(DOC, p, 600) // answered here while that was being read
      if (live) live()
    })
  }
  if (g.document && typeof g.addEventListener === 'function') {
    g.addEventListener('focus', lookAgain)
    document.addEventListener('visibilitychange', function () { if (!document.hidden) lookAgain() })
  }
  App.Learn.loadIndex = loadIndex
  App.Learn.progress = function () { return cache.prog }
  App.Learn.flush = function () { Store.flushAll() }
  /** Resolves { index, progress } once both are read (call after the app is ready). */
  App.Learn.load = function () { return Promise.all([loadIndex(), loadProg()]).then(function (r) { return { index: r[0], progress: r[1] } }) }
  /** True when the index is read and has a lesson for this topic; null while the index is not read yet. */
  App.Learn.hasLesson = function (topicId) { return cache.idx ? !!lessonMap(cache.idx)[topicId] : null }
  /** The state of one lesson from what is loaded so far (zeros before App.Learn.load() has resolved). */
  App.Learn.lessonState = function (topicId) {
    var outline = cache.idx ? lessonMap(cache.idx)[topicId] || null : null, unit = +String(topicId).split('.')[0], full = cache.units[unit]
    return stateOf(cache.prog, topicId, outline, full && !full.failed ? full[topicId] || null : null)
  }
  /** { topicId: App.Learn.lessonState(topicId) } for every topic of the bank. */
  App.Learn.allLessonStates = function () {
    var out = {}
    ;((App.S && App.S.B && App.S.B.topics) || []).forEach(function (t) { out[t.id] = App.Learn.lessonState(t.id) })
    return out
  }
  App.on('reset', function () { cache.prog = empty(); cache.progP = null; Store.save(DOC, null); App.emit('learn', { topic: null }) })
  // The small index is read soon after start (after the question bank), so review cards can say whether a topic's lesson exists yet.
  if (typeof g.fetch === 'function' && g.document) setTimeout(function () { loadIndex() }, 1500)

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
  /** "Lesson done" or "Lesson not done yet" as an icon with words (colour is never the only sign). */
  function doneMark(done) {
    return h('span', { class: 'ln-mark' + (done ? ' is-done' : '') , title: done ? 'Lesson done' : 'Lesson not done yet' },
      done ? UI.icon('check', 16) : h('span', { class: 'ln-dot', 'aria-hidden': 'true' }),
      h('span', { class: 'sr-only', text: done ? 'Lesson done' : 'Lesson not done yet' }))
  }
  /** The status slot of a topic row: the lesson-done mark, then whatever another tab adds (App.Learn.extraStatus: the course tracker's chip). */
  function statusSlot(topicId, done) {
    var slot = h('span', { class: 'ln-status', 'data-topic': topicId }, doneMark(done))
    if (typeof App.Learn.extraStatus === 'function') { try { var x = App.Learn.extraStatus(topicId); if (x) slot.appendChild(x) } catch (e) { if (g.console) console.error(e) } }
    return slot
  }
  function progressBar(done, total, label, what) {
    var frac = total ? done / total : 0
    return h('div', { class: 'ln-bar', role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(done), 'aria-valuetext': done + ' of ' + total + ' ' + (what || 'learned') },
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
  // the Daily review's two pages for a topic: the two-minute recap and the topic's review page (only when recall.js is loaded)
  function recapLink(id) { return App.Recall ? srName(link('#recap-' + id, 'Recap (2 min)', 'btn btn-sm ln-recap', 'book'), topicName(id)) : null }
  function reviewLink(id) { return App.Recall ? srName(link('#review-' + id, 'Review this topic', 'btn btn-sm ln-review', 'refresh'), topicName(id)) : null }
  function guideLink(id) { return srName(link('#guide-' + id, 'Study guide', 'btn btn-sm', 'list'), topicName(id)) }
  function noteBtn(id) {
    if (!B().notes[id]) return null
    return srName(UI.btn('Review card', { cls: 'btn-sm', icon: 'book', onclick: function () { App.openNote(id) } }), topicName(id))
  }

  // ---------- the course map ----------
  function drawMap(page, body, idx, prog, arg) {
    var topics = B().topics, have = lessonMap(idx), go = continueAt(topics, idx, prog), next = go && go.topic
    if (arg.unknown) body.appendChild(h('p', { class: 'note ln-unknown', text: 'There is no unit or topic called “' + arg.unknown + '”, so the course map opens.' }))
    if (idx.failed) body.appendChild(h('p', { class: 'note note-warn', text: 'The lessons could not be loaded. Check your connection and open this page again.' }))

    // continue where you left off
    var cont = h('section', { class: 'card ln-continue', 'aria-labelledby': 'ln-cont-h' })
    if (next) {
      var t = B().topic[next], l = have[next]
      cont.appendChild(h('div', { class: 'ln-cont-text' },
        h('h2', { id: 'ln-cont-h', text: prog.last ? 'Continue where you left off' : 'Start with the first lesson' }),
        h('p', null, h('b', { text: t.id + ' ' + t.name })),
        go.part > 1 ? h('p', { class: 'ln-cont-part' }, 'Part ' + go.part + ' of ' + l.quick.parts.length + (l.quick.parts[go.part - 1].title ? ': ' : ''), h('span', { rich: l.quick.parts[go.part - 1].title || '' })) : null,
        h('p', { class: 'fine', text: 'Unit ' + t.unit + ' · about ' + minutesOf(l) + ' min' + (checksOf(l) ? ' · ' + plural(checksOf(l), 'quick check') : '') })))
      cont.appendChild(link(path(next, go.part), prog.last ? 'Continue' : 'Start', 'btn btn-primary ln-cont-btn', 'play'))
    } else {
      cont.appendChild(h('div', { class: 'ln-cont-text' },
        h('h2', { id: 'ln-cont-h', text: idx.lessons.length ? 'Every lesson so far is done' : 'Lessons are on their way' }),
        h('p', { class: 'muted', text: idx.lessons.length ? 'New lessons appear here as they are written. Meanwhile, practise your weak topics or reread a lesson.' : 'The lessons are being written topic by topic. Until they arrive, every topic has a review card and practice questions.' })))
      cont.appendChild(link('#adaptive', 'Adaptive practice', 'btn', 'target'))
    }
    body.appendChild(cont)
    // reviews due in the Daily review, beside "Continue": learning new lessons and keeping the old ones go together
    if (App.Recall) {
      var due = h('p', { class: 'ln-due', hidden: true })
      cont.appendChild(due)
      App.Recall.ready().then(function (r) {
        var sm = r.ok ? App.Recall.summary() : null
        if (!sm || !due.isConnected || !(sm.due || sm.newToday)) return
        due.appendChild(link('#review-go', sm.due ? plural(sm.due, 'review') + ' due' : plural(sm.newToday, 'new review item') + ' ready', 'btn ln-due-btn', 'refresh'))
        due.appendChild(h('span', { class: 'fine', text: sm.due ? ' in your Daily review · about ' + UI.fmtMins(sm.minutes) : ' in your Daily review' }))
        due.hidden = false
      })
    }

    // learned topics and units are the course tracker's (track.js: lessons, quick checks and practice together)
    var doneAll = topics.filter(function (t) { return prog.done[t.id] }).length, course = App.Track ? App.Track.course() : null
    body.appendChild(h('p', { class: 'fine ln-overall' }, (course ? course.text + ' ' : ''), doneAll + ' of ' + topics.length + ' lessons done · ' + idx.lessons.length + ' of ' + topics.length + ' lessons written so far · ',
      h('a', { href: '#tracker', text: 'Course tracker' })))

    var list = h('ol', { class: 'ln-units', 'aria-label': 'Units' })
    B().units.forEach(function (u) {
      var p = unitProgress(topics, idx, prog, u.unit), id = 'ln-u' + u.unit + '-h'
      var tu = course ? course.units.filter(function (x) { return x.unit === u.unit })[0] : null, learned = tu ? tu.learned : p.done
      var tl = h('ul', { class: 'ln-unit-topics' }, topics.filter(function (t) { return t.unit === u.unit }).map(function (t) {
        var l = have[t.id]
        return h('li', { 'data-topic': t.id }, statusSlot(t.id, !!prog.done[t.id]),
          h('a', { href: '#learn-' + t.id }, h('span', { class: 'ln-tid', text: t.id }), ' ', h('span', { text: t.name })),
          l ? h('span', { class: 'fine num ln-mins', text: minutesOf(l) + ' min' }) : h('span', { class: 'chip ln-soon-chip', text: 'coming soon' }))
      }))
      list.appendChild(h('li', { class: 'card ln-unit', 'data-unit': u.unit, 'aria-labelledby': id },
        h('div', { class: 'ln-unit-head' },
          h('span', { class: 'unit-sym', text: sym(u.unit), 'aria-hidden': 'true' }),
          h('div', { class: 'ln-unit-title' },
            h('h2', { id: id }, h('a', { href: '#learn-u' + u.unit, text: 'Unit ' + u.unit + ': ' + u.name })),
            h('p', { class: 'fine', text: [u.weight ? 'AP exam weight ' + u.weight : '', plural(p.topics, 'topic'), p.lessons < p.topics ? plural(p.lessons, 'lesson') + ' written' : '', p.done ? plural(p.done, 'lesson') + ' done' : ''].filter(Boolean).join(' · ') }))),
        h('div', { class: 'ln-unit-prog' }, tu ? App.Track.chip(tu.status, 'ln-unit-status') : null, progressBar(learned, p.topics, 'Unit ' + u.unit + ' topics learned', 'topics learned'),
          h('span', { class: 'fine num ln-unit-count', text: learned + ' of ' + p.topics + ' topics learned' })),
        h('div', { class: 'ln-unit-acts' },
          h('details', { class: 'disclose ln-unit-more' }, h('summary', null, h('span', { text: 'Show the ' + p.topics + ' topics' })), h('div', { class: 'disclose-body' }, tl)),
          srName(link('#learn-u' + u.unit, 'Open Unit ' + u.unit, 'btn btn-sm ln-unit-open', 'right'), u.name))))
    })
    body.appendChild(list)
  }

  // ---------- a unit page ----------
  function drawUnit(page, body, idx, prog, unit) {
    var u = unitOf(unit), topics = B().topics.filter(function (t) { return t.unit === unit }), have = lessonMap(idx), ov = overviewOf(idx, unit)
    var p = unitProgress(B().topics, idx, prog, unit), tu = App.Track ? App.Track.unit(unit) : null, learned = tu ? tu.learned : p.done
    var byId = {}
    if (tu) tu.topicList.forEach(function (x) { byId[x.id] = x })
    body.appendChild(h('div', { class: 'ln-meta' },
      tu ? App.Track.chip(tu.status) : null,
      u.weight ? h('span', { class: 'chip', text: 'AP exam weight ' + u.weight }) : null,
      h('span', { class: 'chip', text: plural(p.topics, 'topic') }),
      p.minutes ? h('span', { class: 'chip', text: 'about ' + UI.fmtMins(p.minutes) + ' of lessons' }) : null,
      h('span', { class: 'chip ln-learned-count' + (learned === p.topics && p.topics ? ' chip-good' : ''), text: learned + ' of ' + p.topics + ' topics learned' }),
      h('span', { class: 'chip ln-done-count', text: p.done + ' of ' + p.topics + ' lessons done' })))
    body.appendChild(h('div', { class: 'ln-unit-prog ln-unit-prog-top' }, progressBar(learned, p.topics, 'Unit ' + unit + ' topics learned', 'topics learned')))
    if (tu) body.appendChild(h('p', { class: 'fine ln-track-why' }, 'Course tracker: ' + tu.why + ' · ', h('a', { href: '#tracker', text: 'how this is worked out' })))
    if (App.Recall) body.appendChild(h('p', { class: 'fine ln-rv-unit' }, App.Recall.unitMemSlot(unit), ' ', h('a', { href: '#review-u' + unit, text: 'Unit ' + unit + ' in Daily review' })))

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
        h('div', { class: 'ln-tcard-head' }, statusSlot(t.id, done),
          h('h3', { id: hid }, h('a', { href: '#learn-' + t.id }, h('span', { class: 'ln-tid', text: t.id }), ' ', h('span', { text: t.name }))),
          l ? h('span', { class: 'chip', text: minutesOf(l) + ' min' }) : h('span', { class: 'chip ln-soon-chip', text: 'Lesson coming soon' }),
          done ? h('span', { class: 'chip chip-good', text: 'Lesson done' }) : null),
        byId[t.id] ? h('p', { class: 'fine ln-track-why', text: 'Course tracker: ' + byId[t.id].why }) : null,
        App.Recall ? h('p', { class: 'ln-rv-line' }, App.Recall.memSlot(t.id)) : null,
        l ? h('p', { class: 'ln-hook-sm', rich: l.hook }) : h('p', { class: 'muted ln-hook-sm', text: 'The lesson for this topic is being written. Until it arrives, read the review card and practise the topic.' }),
        l && l.goals.length ? h('div', { class: 'ln-goals-sm' }, h('p', { class: 'ln-label', text: 'By the end you can' }), h('ul', null, l.goals.map(function (x) { return h('li', { rich: x }) }))) : null,
        h('div', { class: 'ln-acts' },
          l ? srName(link('#learn-' + t.id, done ? 'Read again' : 'Open lesson', 'btn btn-sm' + (done ? '' : ' btn-primary'), done ? 'book' : 'play'), t.id + ' ' + t.name) : null,
          l ? null : noteBtn(t.id),
          l ? null : practiseLink(t.id))))
    })
    sec.appendChild(ol)
    body.appendChild(sec)
    if (App.Recall) App.Recall.fillMemory(body)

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

  // ---------- Equations, explained ----------
  /** What each symbol means: a definition list when the text reads as "symbol meaning, symbol meaning", else the text as written. */
  function symbols(meaning) {
    var list = symbolList(meaning)
    if (!list) return h('p', { class: 'ln-eq-meaning', rich: meaning })
    return h('dl', { class: 'ln-symlist' }, list.map(function (x) {
      return x.sym ? h('div', null, h('dt', { rich: x.sym }), h('dd', { rich: x.text })) : h('div', { class: 'ln-sym-note' }, h('dd', { rich: x.text }))
    }))
  }
  /** One setup to try first: the situation, then "Show the setup" (the equation with the numbers in it), then "Show the result". */
  function setupItem(su, id) {
    var stage = 0
    var setupBox = h('div', { class: 'ln-su-setup', hidden: true },
      h('p', { class: 'ln-su-label', text: 'The setup' }), h('div', { class: 'ln-su-math', rich: su.setup }))
    var resultBox = h('p', { class: 'ln-su-result', hidden: true, tabindex: '-1' }, h('span', { class: 'ln-su-label', text: 'Result ' }), h('span', { rich: su.result }))
    var reveal = h('div', { class: 'ln-su-reveal', id: id + '-reveal', 'aria-live': 'polite' }, setupBox, resultBox)
    var label = h('span', { text: 'Show the setup' })
    var btn = h('button', { type: 'button', class: 'btn btn-sm btn-primary ln-su-btn', 'aria-controls': id + '-reveal', 'aria-expanded': 'false', onclick: function () {
      stage = Math.min(2, stage + 1); paint()
      if (stage === 2) App.focusHead(resultBox) // the button goes away: keep the keyboard on what it revealed
    } }, UI.icon('eye'), label)
    var hide = UI.btn('Hide', { cls: 'btn-sm ln-su-hide', kind: 'ghost', onclick: function () { stage = 0; paint(); btn.focus() } })
    function paint() {
      setupBox.hidden = stage < 1
      resultBox.hidden = stage < 2
      btn.hidden = stage >= 2
      btn.setAttribute('aria-expanded', stage ? 'true' : 'false')
      label.textContent = stage === 0 ? 'Show the setup' : 'Show the result'
      hide.hidden = stage === 0
    }
    paint()
    return h('li', { class: 'ln-setup', id: id },
      h('div', { class: 'ln-body ln-su-sit', rich: su.situation }),
      reveal,
      h('div', { class: 'ln-su-acts' }, btn, hide))
  }
  /** One equation card: name, the equation large, its symbols, why it works (with its figures), when to use it, its forms and setups. */
  function equationCard(e, k) {
    var id = 'ln-eq-' + k, setups = Array.isArray(e.setups) ? e.setups : [], forms = Array.isArray(e.forms) ? e.forms : []
    function sub(title, cls, children) { return h('div', { class: 'ln-eq-sub ' + cls }, h('h4', { class: 'ln-label', text: title }), children) }
    return h('article', { class: 'ln-eqc', id: id, 'aria-labelledby': id + '-h' },
      h('h3', { id: id + '-h', class: 'ln-eqc-h' }, h('span', { class: 'ln-eq-n', text: 'Equation ' + k + ': ' }), h('span', { rich: e.name })),
      h('div', { class: 'ln-eq-big-wrap' }, h('p', { class: 'ln-eq-big', rich: e.eq })),
      e.meaning ? sub('What each symbol means', 'ln-eq-syms', symbols(e.meaning)) : null,
      e.why ? h('section', { class: 'ln-eqwhy', 'aria-labelledby': id + '-why' },
        h('h4', { id: id + '-why', class: 'ln-eqwhy-h' }, UI.icon('bulb', 18), h('span', { text: 'Why it works' })),
        h('div', { class: 'ln-body', rich: e.why }), figs(e.figures)) : null,
      e.when ? sub('When you can use it', 'ln-eq-when', h('p', { rich: e.when })) : null,
      forms.length ? sub('Rearranged forms', 'ln-eq-forms', h('ul', { class: 'ln-forms' }, forms.map(function (f) { return h('li', { rich: f }) }))) : null,
      setups.length ? sub('Setups you might see', 'ln-eq-setups', [
        h('p', { class: 'fine ln-su-note', text: 'Try each one first: write the equation with the numbers in it, then check the setup and the result.' }),
        h('ol', { class: 'ln-setups' }, setups.map(function (su, j) { return setupItem(su, id + '-s' + (j + 1)) }))]) : null)
  }
  /** The "Equations, explained" part: a compact list of every equation of the lesson, then one card per equation. */
  function equationsPart(eqs, here) {
    var list = eqs.filter(function (e) { return isObj(e) && e.eq })
    return [
      h('p', { class: 'ln-eq-intro', text: 'Every equation of this lesson: where it comes from, what each symbol means, when it applies, and the ways it is set up on tests.' }),
      h('div', { class: 'card ln-eqlist-card' }, h('h3', { class: 'ln-label', text: list.length === 1 ? 'The equation in this lesson' : 'All ' + list.length + ' equations in this lesson' }),
        h('ol', { class: 'ln-eqlist' }, list.map(function (e, i) {
          return h('li', null, h('a', { href: here, 'data-target': 'ln-eq-' + (i + 1), onclick: function (ev) { ev.preventDefault(); jumpTo('ln-eq-' + (i + 1)) } },
            h('span', { class: 'ln-eqlist-name', rich: e.name }), h('span', { class: 'ln-eqlist-eq', rich: e.eq })))
        }))),
      list.map(function (e, i) { return equationCard(e, i + 1) })]
  }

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
      h('h3', { id: id + '-h' }, h('span', { class: 'ln-ex-n', text: (n > 1 ? 'Example ' + k : 'Example') + ': ' }), h('span', { rich: ex.title })),
      h('div', { class: 'ln-body ln-problem', rich: ex.problem }),
      figs(ex.figures),
      h('p', { class: 'ln-try' }, UI.icon('edit', 16), h('span', null, h('b', { text: 'Try it first. ' }), 'Work it out on paper, then check your work one step at a time.')),
      ol, answer,
      h('div', { class: 'ln-ex-acts' }, nextBtn, allBtn, count, hideBtn))
  }

  /** One quick check: the question, the choices as buttons, feedback for the chosen choice, then every rationale on request.
      i: its place on the page (from 0) of n; chosen: the saved answer or null; onAnswer(choice) is called once, when it is answered.
      The element's show(choice or null) paints another saved answer. */
  function quickCheck(c, i, n, chosen, onAnswer) {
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
      var b = h('button', { type: 'button', class: 'choice', onclick: function () { if (picked === null) { pick(j); onAnswer(j); App.focusHead(fb) } } },
        h('span', { class: 'letter', 'aria-hidden': 'true', text: LETTERS[j] }),
        h('span', { class: 'choice-body' }, h('span', { class: 'sr-only', text: LETTERS[j] + '. ' }), h('span', { class: 'choice-text', rich: ch }), tag))
      btns.push({ b: b, tag: tag })
      return b
    }))
    /** Shows choice j as the answer given; null: not answered (any more). */
    function pick(j) {
      picked = j
      var ok = j === c.answer, open = j === null
      btns.forEach(function (x, k) {
        x.b.disabled = !open
        x.b.classList.toggle('is-right', !open && k === c.answer)
        x.b.classList.toggle('is-wrong', k === j && !ok)
        UI.clear(x.tag)
        if (open) return
        if (k === c.answer) UI.add(x.tag, [UI.icon('check', 14), h('span', { text: k === j ? 'Your answer, correct' : 'Correct answer' })])
        else if (k === j) UI.add(x.tag, [UI.icon('x', 14), h('span', { text: 'Your answer' })])
      })
      UI.clear(fb)
      fb.hidden = open
      whyBtn.hidden = open
      if (open) { if (!why.hidden) whyBtn.click(); return }
      fb.className = 'ln-fb ' + (ok ? 'is-right' : 'is-wrong')
      fb.appendChild(h('p', { class: 'ln-fb-h' }, UI.icon(ok ? 'check' : 'x', 16), h('span', { text: ok ? 'Right.' : 'Not quite. You chose ' + LETTERS[j] + '.' })))
      fb.appendChild(h('p', { rich: c.rationales[j] }))
      if (!ok) fb.appendChild(h('p', null, h('b', { text: 'The answer is ' + LETTERS[c.answer] + '. ' }), h('span', { rich: c.rationales[c.answer] })))
    }
    if (chosen !== null && chosen !== undefined) pick(chosen)
    var box = h('div', { class: 'ln-check', id: id, 'data-check': c.i === undefined ? i : c.i }, // its place in the full lesson, where the answer is saved
      h('h3', { id: id + '-h', class: 'ln-qhead' }, h('span', { class: 'ln-qn', text: 'Question ' + (i + 1) + ' of ' + n }), h('span', { class: 'ln-body ln-q', rich: c.q })),
      figs(c.figures), group, fb,
      h('div', { class: 'ln-check-acts' }, whyBtn), why)
    box.show = function (j) { if (j === undefined) j = null; if (j !== picked) pick(j) } // an answer given in another tab (see lookAgain)
    return box
  }

  // ---------- what the quick and the full lesson share ----------
  /** The chips under a lesson's title (minutes, quick checks, "Lesson done", the course tracker's status, the memory in the Daily
      review) and "Builds on". o: { minutes, parts (how many, of a quick lesson in parts), checks, builds, full (true on a full lesson that has a quick one) }. Returns { done: the
      "Lesson done" chip, track: paints the tracker's status again, memory: paints the review's memory again }. */
  function lessonHero(hero, topicId, prog, o) {
    var done = h('span', { class: 'chip chip-good ln-learned-chip', hidden: !prog.done[topicId] }, UI.icon('check', 14), h('span', { text: 'Lesson done' }))
    if (o.full) hero.meta.appendChild(h('span', { class: 'chip chip-accent ln-full-chip', text: 'Full lesson' }))
    hero.meta.appendChild(h('span', { class: 'chip', text: (o.parts > 1 ? o.parts + ' short parts, ' : '') + 'about ' + o.minutes + ' min' }))
    if (o.checks) hero.meta.appendChild(h('span', { class: 'chip', text: plural(o.checks, 'quick check') }))
    hero.meta.appendChild(done)
    var track = trackHero(hero, topicId), slot = App.Recall ? App.Recall.memSlot(topicId) : null
    function memory() { if (slot) App.Recall.fillMemory(hero.meta) }
    if (slot) hero.meta.appendChild(slot)
    memory()
    var bl = buildsOn(o.builds, 'Builds on')
    if (bl) hero.el.appendChild(bl)
    return { done: done, track: track, memory: memory }
  }
  /** The line of links to the earlier topics a lesson relies on, or null. */
  function buildsOn(ids, label) {
    var bl = (ids || []).filter(function (x) { return B().topic[x] })
    return bl.length ? h('p', { class: 'ln-builds' }, h('span', { class: 'ln-label-inline', text: label }),
      bl.map(function (x, i) { return [i ? h('span', { class: 'ln-sep', 'aria-hidden': 'true', text: '·' }) : null, h('a', { href: '#learn-' + x, text: topicName(x) })] })) : null
  }
  /** Finishing a lesson: the "Mark lesson as done" button with its note, and the end card's line about the Daily review. top: what
      lessonHero returned; todo(): the note while the lesson is not done. Returns { mark, note, rv: the elements; set(on); paint(); start():
      paints everything once the elements are on the page }. */
  function finisher(topicId, prog, top, todo) {
    var mark = UI.btn('Mark lesson as done', { kind: 'primary', icon: 'check', onclick: function () { set(!prog.done[topicId]); UI.toast(prog.done[topicId] ? 'Lesson marked as done.' : 'Lesson no longer marked as done.') } })
    var note = h('p', { class: 'fine ln-end-note' })
    var rv = h('div', { class: 'ln-rv-end', role: 'status', 'aria-live': 'polite', hidden: true })
    function set(on) {
      if (on) prog.done[topicId] = Date.now(); else delete prog.done[topicId]
      saveProg(0, topicId)
      paint()
      top.track()
      if (on) addToReview()
    }
    // A finished lesson joins the Daily review (when its automatic adding is on), so its ideas come back before they fade.
    function addToReview() {
      if (!App.Recall) return
      App.Recall.autoAdd([topicId]).then(function (added) {
        if (!added || !added.length) return paintRv()
        UI.toast('Added to your Daily review.')
        top.memory()
        paintRv(true)
      })
    }
    // The line about the Daily review: in it (with its memory), just added, or not yet (with an Add button).
    function paintRv(justAdded) {
      if (!App.Recall) return
      App.Recall.ready().then(function (r) {
        if (!r.ok || !rv.isConnected) return
        var i = App.Recall.topicInfo(topicId)
        UI.clear(rv)
        rv.hidden = false
        if (i.added) {
          rv.appendChild(h('p', { class: 'fine' }, h('b', { text: justAdded ? 'Added to your Daily review. ' : 'In your Daily review. ' }),
            justAdded ? 'Its ideas come back a few at a time, just before you would forget them. ' : '', App.Recall.memSlot(topicId), ' ', h('a', { href: '#review', text: 'Open Daily review' })))
          App.Recall.fillMemory(rv)
          top.memory()
        } else {
          rv.appendChild(h('p', { class: 'fine' }, 'Not in your Daily review yet. ',
            srName(UI.btn('Add to Daily review', { cls: 'btn-sm', icon: 'check', onclick: function () { if (App.Recall.addTopic(topicId, 'manual')) { UI.toast('Added to your Daily review.'); paintRv(true) } } }), topicName(topicId))))
        }
      })
    }
    function paint() {
      var on = !!prog.done[topicId]
      mark.setAttribute('aria-pressed', on ? 'true' : 'false')
      mark.classList.toggle('btn-primary', !on)
      mark.classList.toggle('btn-on', on)
      top.done.hidden = !on
      note.textContent = on ? 'You marked this lesson as done. It shows with a check mark on the course map; the course tracker counts the topic as learned once your quick checks and practice show it too.' : todo()
    }
    return { mark: mark, note: note, rv: rv, set: set, paint: paint, start: function () { paint(); paintRv() } }
  }
  /** The score line under the quick checks with "Try the checks again". clear() removes the answers given on this page; the page is then
      drawn again with those checks open (the lesson-done mark stays). Returns { row, paint(score, text) }. */
  function scoreRow(topicId, clear) {
    var score = h('p', { class: 'ln-score', role: 'status', 'aria-live': 'polite' })
    var again = UI.btn('Try the checks again', { cls: 'btn-sm', kind: 'ghost', icon: 'refresh', onclick: function () {
      clear()
      saveProg(0, topicId)
      App.rerender(true)
      setTimeout(function () { var q = document.getElementById('ln-checks'); if (q) { q.scrollIntoView({ block: 'start' }); var first = q.querySelector('.choice'); if (first) first.focus() } }, 0)
    } })
    return { row: h('div', { class: 'ln-score-row' }, score, again), paint: function (s, text) { score.textContent = text; again.hidden = !s.answered } }
  }

  // ---------- the quick lesson ----------
  /** One part of a topic's quick lesson. Q: the quick lesson; n: the part (from 1). */
  function drawQuick(page, body, idx, prog, Q, topicId, hero, n) {
    var t = B().topic[topicId], outline = lessonMap(idx)[topicId], count = Q.parts.length, P = Q.parts[n - 1], last = n === count
    function places(p) { return p.checks.map(function (c) { return c.i }) }
    var all = [], mine = places(P)
    Q.parts.forEach(function (p) { all = all.concat(places(p)) })
    var answers = quickAnswers(outline, Q, prog)
    var top = lessonHero(hero, topicId, prog, { minutes: Q.minutes, parts: count, checks: all.length })
    var full = path(topicId, 'full'), hasEqs = Q.parts.some(function (p) { return p.together.eqs && p.together.eqs.length })
    hero.el.appendChild(h('p', { class: 'ln-switch' }, link(full, 'Go deeper: full lesson', null, null), h('span', { class: 'fine', text: ' about ' + outline.minutes + ' min' })))
    page.classList.add('ln-quick-page')
    // every part starts with the same title and big idea: say in the title (read out, as it has the focus) which part this is
    if (n > 1) hero.h1.appendChild(h('span', { class: 'ln-h1-part' }, h('span', { class: 'sr-only', text: ', ' }), 'Part ' + n + (P.title ? ': ' : ''), h('span', { rich: P.title || '' })))
    var main = h('div', { class: 'ln-main ln-quick' })
    function part(id, title, children, cls) {
      main.appendChild(h('section', { class: 'ln-part ' + (cls || ''), id: id, 'aria-labelledby': id + '-h' }, h('h2', { id: id + '-h', text: title }), children))
    }
    function list(items, cls) { return h('ul', { class: 'ln-list ln-qk-list' + (cls ? ' ' + cls : '') }, items.map(function (x) { return h('li', { rich: x }) })) }
    function finishedPart(p) { return !!prog.done[topicId] || allAnswered(places(p), answers) }

    part('ln-big', 'The big idea', h('p', { class: 'ln-big-text', rich: Q.big }), 'card ln-big')

    // the parts of a big topic: which one this is, and the way to the others
    var marks = []
    if (count > 1) {
      main.appendChild(h('nav', { class: 'ln-parts', 'aria-label': 'Parts of this lesson' }, h('p', { class: 'ln-parts-now', text: 'Part ' + n + ' of ' + count }),
        h('ol', null, Q.parts.map(function (p, k) {
          var mark = h('span', { class: 'ln-parts-n' }), word = h('span', { class: 'sr-only' })
          marks.push(function () {
            var f = finishedPart(p)
            UI.clear(mark)
            mark.classList.toggle('is-done', f)
            mark.appendChild(f ? UI.icon('check', 14) : document.createTextNode(String(k + 1)))
            word.textContent = f ? ', finished' : ''
          })
          return h('li', null, h('a', { href: path(topicId, k + 1), 'aria-current': k + 1 === n ? 'step' : null }, mark,
            h('span', { class: 'ln-parts-t' }, h('span', { rich: p.title || 'Part ' + (k + 1) }), word), h('span', { class: 'fine num', text: p.minutes + ' min' })))
        }))))
    }
    function paintParts() { marks.forEach(function (f) { f() }) }

    part('ln-look', 'Picture it', h('div', { class: 'ln-qk-look' }, figs(P.look.figures), h('p', { class: 'ln-body', rich: P.look.say })))
    part('ln-build', 'Build it up', h('ol', { class: 'ln-qk-steps', role: 'list' }, P.steps.map(function (x) {
      var f = isObj(x) ? figs(x.figures) : null
      return h('li', null, h('p', { class: 'ln-body', rich: isObj(x) ? x.say : x }), f)
    })))
    var T = P.together, eqs = T.eqs || [], forms = T.forms || []
    part('ln-together', 'Put it together', [h('p', { class: 'ln-body', rich: T.say }),
      eqs.map(function (e) {
        return h('div', { class: 'ln-qk-eq' }, h('p', { class: 'ln-eq-big', rich: e.eq }), e.means ? h('p', { class: 'ln-qk-means', rich: e.means }) : null)
      }),
      forms.length ? list(forms, 'ln-qk-forms') : null])
    part('ln-setups', eqs.length ? 'Set it up' : 'Work one together', P.setups.map(function (x, k) {
      var id = 'ln-setup-' + (k + 1)
      return h('article', { class: 'ln-qk-setup', 'aria-labelledby': id }, h('h3', { id: id, class: 'ln-body', rich: x.q }), figs(x.figures),
        h('ol', { class: 'ln-qk-work', role: 'list' }, x.steps.map(function (y) { return h('li', { rich: y }) })),
        h('p', { class: 'ln-answer' }, h('b', { text: 'Answer: ' }), h('span', { rich: x.answer })))
    }))
    part('ln-watch', 'Watch out', list(P.watch), 'ln-watch')
    part('ln-little', 'Little things to know', list(P.little))

    // quick checks: this part's own; their answers go to their places in the full lesson's list
    var end = finisher(topicId, prog, top, function () {
      var open = []
      Q.parts.forEach(function (p, k) { if (k + 1 !== n && !allAnswered(places(p), answers)) open.push(k + 1) })
      return open.length ? 'Part ' + open.join(' and part ') + ' still ' + (open.length === 1 ? 'has' : 'have') + ' quick checks to answer. Answering them all marks the lesson as done, or you can mark it yourself.'
        : allAnswered(all, answers) ? 'You have answered every quick check. Mark the lesson as done when you are ready to move on.' : 'Answering every quick check marks the lesson as done, or you can mark it yourself.'
    })
    var score = scoreRow(topicId, function () { clearChecks(prog, topicId, mine) })
    function paintScore() {
      var s = { total: mine.length, answered: 0, correct: 0 }
      P.checks.forEach(function (c) { var a = answers[c.i]; if (a === null) return; s.answered++; if (a === c.answer) s.correct++ })
      score.paint(s, quickScoreText(s, count))
    }
    function onAnswer(c, j) {
      saveCheck(prog, outline, Q, c.i, j, j === c.answer)
      answers = prog.checks[topicId].a
      paintScore()
      if (allAnswered(all, answers) && !prog.done[topicId]) { end.set(true); UI.toast('Every quick check answered: lesson marked as done.') } else { saveProg(undefined, topicId); end.paint() }
      paintParts()
      top.track()
    }
    var boxes = P.checks.map(function (c, k) { return quickCheck(c, k, P.checks.length, answers[c.i], function (j) { onAnswer(c, j) }) })
    part('ln-checks', 'Quick checks', [h('p', { class: 'fine ln-checks-note', text: 'Choose an answer to see at once whether it is right and why. Answering them all ' + (count > 1 ? 'finishes this part.' : 'marks the lesson as done.') }),
      boxes, score.row])
    paintScore()
    paintParts()

    // the end of the page: the next part, or finishing the lesson and where to go from here
    var card = h('section', { class: 'card ln-end', id: 'ln-end', 'aria-labelledby': 'ln-end-h' }, h('h2', { id: 'ln-end-h', text: 'Next steps' }))
    main.appendChild(card)
    body.appendChild(main)
    var before = buildsOn(Q.builds, 'Something not clear? This builds on') // down here, so that the big idea is the first thing on the page
    if (!last) {
      var np = Q.parts[n]
      card.appendChild(h('div', { class: 'ln-acts' }, h('a', { class: 'btn btn-primary ln-next-part', href: path(topicId, n + 1) }, h('span', { rich: 'Next part: ' + (np.title || 'part ' + (n + 1)) }), UI.icon('right'))))
      card.appendChild(h('p', { class: 'fine ln-end-note', text: 'Part ' + (n + 1) + ' of ' + count + ' · about ' + np.minutes + ' min' }))
      if (before) card.appendChild(before)
    } else {
      card.appendChild(h('div', { class: 'ln-acts' }, end.mark))
      card.appendChild(end.note)
      card.appendChild(h('div', { class: 'ln-deeper' }, link(full, 'Go deeper: full lesson', 'btn', 'bulb'),
        h('p', { class: 'fine', text: (hasEqs ? 'More equation setups, worked examples' : 'More detail, worked examples') + ', key terms and common mistakes. About ' + outline.minutes + ' min.' })))
      card.appendChild(h('div', { class: 'ln-acts' }, practiseLink(topicId), recapLink(topicId), reviewLink(topicId), noteBtn(topicId), guideLink(topicId)))
      if (before) card.appendChild(before)
      card.appendChild(end.rv)
      main.appendChild(pager(neighbours(B().topics, idx, topicId), unitOf(t.unit)))
    }
    live = function () {
      if (!main.isConnected) return
      answers = quickAnswers(outline, Q, prog)
      boxes.forEach(function (b, k) { b.show(answers[P.checks[k].i]) })
      paintScore(); paintParts(); end.paint(); top.track()
    }
    end.start()
  }

  // ---------- the full lesson ----------
  /** o: { quick: true when the topic has a quick lesson, part: the part of it to go back to, failed: true when it was asked for and could
      not be read }. */
  function drawLesson(page, body, idx, prog, L, topicId, hero, o) {
    var t = B().topic[topicId], u = unitOf(t.unit), nb = neighbours(B().topics, idx, topicId), outline = lessonMap(idx)[topicId]
    var here = path(topicId, o.quick ? 'full' : 1)
    var parts = [] // [id, label] for "On this page"
    var main = h('div', { class: 'ln-main' })
    var top = lessonHero(hero, topicId, prog, { minutes: L.minutes, checks: L.checks && L.checks.length, builds: L.builds, full: o.quick })
    if (o.quick) {
      // the way back; from the address of the quick lesson itself (it could not be read just now) the link tries again
      var backTo = path(topicId, o.part), back = link(backTo, o.part > 1 ? 'Quick lesson, part ' + o.part + ' (about ' + outline.quick.parts[o.part - 1].minutes + ' min)' : 'Quick lesson (about ' + minutesOf(outline) + ' min)', null, 'left')
      back.addEventListener('click', function (ev) { if (location.hash === backTo) { ev.preventDefault(); App.go(backTo.slice(1)) } })
      hero.el.appendChild(h('p', { class: 'ln-switch' }, back))
      if (o.failed) body.appendChild(h('p', { class: 'note note-warn ln-fallback', text: 'The quick lesson could not be loaded, so this is the full lesson. Use the link above to try the quick one again.' }))
    }
    hero.el.appendChild(h('p', { class: 'lede ln-hook', rich: L.hook }))

    // Titles are label fields: section headings may carry <sub>, <sup>, <i> or <b> ("K<sub>a</sub> from a measured pH"), so they are
    // drawn as rich text here and in "On this page".
    function part(id, title, children, cls) {
      parts.push([id, title])
      return h('section', { class: 'ln-part ' + (cls || ''), id: id, 'aria-labelledby': id + '-h' }, h('h2', { id: id + '-h', rich: title }), children)
    }
    if (L.goals && L.goals.length) main.appendChild(part('ln-goals', 'By the end you can', h('ul', { class: 'ln-list ln-goal-list' }, L.goals.map(function (x) { return h('li', { rich: x }) })), 'card ln-goals'))
    ;(L.sections || []).forEach(function (s, i) {
      main.appendChild(part('ln-s-' + (i + 1), s.heading, [h('div', { class: 'ln-body', rich: s.body }), figs(s.figures), s.callout ? callout(s.callout) : null], 'ln-sec'))
    })
    if (L.equations && L.equations.length) main.appendChild(part('ln-equations', 'Equations, explained', equationsPart(L.equations, here), 'ln-eqpart'))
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
    var checks = L.checks || [], answers = answersFor(L, prog), boxes = []
    var end = finisher(topicId, prog, top, function () { return 'When you can do everything in “By the end you can”, mark the lesson as done.' })
    var score = scoreRow(topicId, function () { delete prog.checks[topicId] })
    function paintScore() { var s = checkScore(L, answers); score.paint(s, scoreText(s)) }
    function onAnswer(i, j) {
      answers[i] = j
      prog.checks[topicId] = { a: answers.slice(), r: answers.map(function (x, k) { return x === null || x === undefined ? null : x === checks[k].answer }), at: Date.now() }
      var s = checkScore(L, answers)
      paintScore()
      if (s.answered === s.total && !prog.done[topicId]) { end.set(true); UI.toast('Every quick check answered: lesson marked as done.') } else saveProg(undefined, topicId)
      top.track()
    }
    if (checks.length) {
      boxes = checks.map(function (c, i) { return quickCheck(c, i, checks.length, answers[i], function (j) { onAnswer(i, j) }) })
      main.appendChild(part('ln-checks', 'Quick checks', [h('p', { class: 'fine ln-checks-note', text: 'Choose an answer to see at once whether it is right and why. Answering them all marks the lesson as done.' }), boxes, score.row]))
      paintScore()
    }
    if (L.summary && L.summary.length) main.appendChild(part('ln-summary', 'Summary', h('ul', { class: 'ln-list ln-summary' }, L.summary.map(function (x) { return h('li', { rich: x }) })), 'card ln-summary-card'))

    // the end of the lesson: done, practice, review card, guide, previous and next
    parts.push(['ln-end', 'Next steps'])
    main.appendChild(h('section', { class: 'card ln-end', id: 'ln-end', 'aria-labelledby': 'ln-end-h' },
      h('h2', { id: 'ln-end-h', text: 'Next steps' }),
      h('div', { class: 'ln-acts' }, end.mark, practiseLink(topicId), recapLink(topicId), reviewLink(topicId), noteBtn(topicId), guideLink(topicId)),
      end.note, end.rv))
    main.appendChild(pager(nb, u))

    // "On this page": a sticky column on wide screens, a fold-out list above the lesson on narrow ones
    var toc = h('details', { class: 'ln-toc' }, h('summary', { text: 'On this page' }),
      h('ol', null, parts.map(function (p) {
        return h('li', null, h('a', { href: here, 'data-target': p[0], rich: p[1], onclick: function (ev) { ev.preventDefault(); if (wide && !wide.matches) toc.open = false; jumpTo(p[0]) } }))
      })))
    var wide = g.matchMedia ? g.matchMedia('(min-width: 1180px)') : null
    function syncToc() { toc.open = !!(wide && wide.matches) }
    syncToc()
    if (wide && wide.addEventListener) { wide.addEventListener('change', syncToc); App.S.cleanup = chain(App.S.cleanup, function () { wide.removeEventListener('change', syncToc) }) }
    body.appendChild(h('div', { class: 'ln-layout' }, h('nav', { class: 'ln-toc-wrap', 'aria-label': 'On this page' }, toc), main))
    live = function () {
      if (!main.isConnected) return
      answers = answersFor(L, prog)
      boxes.forEach(function (b, i) { b.show(answers[i]) })
      paintScore(); end.paint(); top.track()
    }
    end.start()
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
  /** The course tracker's status of the topic beside the lesson title (a chip in the meta row, the reason on the line below).
      Returns the function that paints it again (after a quick check or "Mark lesson as done"). */
  function trackHero(hero, topicId) {
    var box = h('span', { class: 'ln-track' }), why = h('p', { class: 'fine ln-track-why' })
    hero.meta.appendChild(box)
    hero.meta.parentNode.insertBefore(why, hero.meta.nextSibling)
    function paint() {
      var t = App.Track ? App.Track.topic(topicId) : null
      UI.clear(box)
      why.hidden = !t
      if (!t) return
      var c = App.Track.chip(t.status)
      c.setAttribute('title', 'Course tracker: ' + App.Track.LABELS[t.status])
      c.insertBefore(h('span', { class: 'sr-only', text: 'Course tracker: ' }), c.firstChild)
      box.appendChild(c)
      why.textContent = 'Course tracker: ' + t.why
    }
    paint()
    return paint
  }
  /** A topic whose lesson is not written yet: what there is instead. */
  function drawSoon(page, body, idx, topicId, failed) {
    var t = B().topic[topicId], u = unitOf(t.unit)
    body.appendChild(h('section', { class: 'card ln-soon', 'aria-labelledby': 'ln-soon-h' },
      h('h2', { id: 'ln-soon-h', text: failed ? 'This lesson could not be loaded' : 'Lesson coming soon' }),
      h('p', { text: failed ? 'Check your connection and try again. Meanwhile, the review card and practice questions for this topic are ready.'
        : 'The lesson for ' + t.id + ' ' + t.name + ' is being written. Until it arrives, its review card has what you must know, and practice questions are ready.' }),
      h('div', { class: 'ln-acts' }, failed ? UI.btn('Try again', { kind: 'primary', cls: 'btn-sm', icon: 'refresh', onclick: function () { App.rerender() } }) : null,
        noteBtn(topicId), practiseLink(topicId), reviewLink(topicId), guideLink(topicId)),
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
      hero = App.hero('Learn', 'Learn the course, topic by topic', 'Every topic in all nine units, built up from the basics: a picture, the idea step by step, how to set up the equations, and quick checks with instant feedback.')
      hero.el.classList.add('ln-hero')
    }
    page.appendChild(hero.el)
    page.appendChild(body)
    page.appendChild(App.footer())
    el.appendChild(page)
    App.focusHead(hero.h1)
    body.appendChild(loadingBox(topicId ? 'Loading the lesson…' : 'Loading the lessons…'))

    // The quick lesson first (unless the full one is asked for, or the topic has none); the full lesson when the quick one cannot be read.
    var quick = false, failed = false
    loadIndex().then(function (idx) {
      quick = !!topicId && !!(lessonMap(idx)[topicId] || {}).quick
      return Promise.all([idx, loadProg(), quick && !arg.full ? loadQuick(topicId) : null])
    }).then(function (r) {
      failed = quick && !arg.full && !r[2]
      return topicId && !r[2] ? loadUnit(bank.topic[topicId].unit, r[0]).then(function (lessons) { return r.concat([lessons]) }) : r
    }).then(function (r) {
      if (!page.isConnected) return // the student already moved on
      var idx = r[0], prog = r[1], Q = r[2], lessons = r[3]
      UI.clear(body)
      if (topicId) {
        var L = lessons && !lessons.failed ? lessons[topicId] : null, was = prog.last, outline = lessonMap(idx)[topicId]
        // the part of the quick lesson: the one asked for; looking something up in the full lesson keeps the place in the quick one
        var n = Q ? partOf({ quick: Q }, arg.part) : partOf(outline, failed ? arg.part : was && was.topic === topicId ? was.part : 1)
        prog.last = { topic: topicId, at: Date.now() }
        if (n > 1) prog.last.part = n
        if (L || Q) prog.opened[topicId] = Date.now()
        saveProg(undefined, topicId)
        if (failed && L) arg.full = true // drawing this page again (Try the checks again) stays on the lesson being read; opening it again tries the quick one
        if (Q) drawQuick(page, body, idx, prog, Q, topicId, hero, n)
        else if (L) drawLesson(page, body, idx, prog, L, topicId, hero, { quick: quick, part: n, failed: failed })
        else { trackHero(hero, topicId); drawSoon(page, body, idx, topicId, !!(lessons && lessons.failed) || (!!outline && !L)) }
      } else if (unit) drawUnit(page, body, idx, prog, unit)
      else drawMap(page, body, idx, prog, arg)
    }).catch(function (e) {
      if (g.console) console.error(e)
      if (!page.isConnected) return
      UI.clear(body).appendChild(h('div', { class: 'note note-warn' }, h('p', { text: 'This page could not be drawn. ' }), UI.btn('Try again', { cls: 'btn-sm', icon: 'refresh', onclick: function () { App.rerender() } })))
    })
  }
})(window)
