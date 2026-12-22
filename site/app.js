/* The app shell: loading, saved progress, routing, and the home, builder, topics and history screens.
   The exam runner is in exam.js, the results screen in results.js, the optional Claude features in ai.js. */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI.h, Engine = g.Engine, Store = g.Store
  var App = g.App = g.App || {}
  App.views = App.views || {}
  var S = App.S = { state: null, session: null, last: null, ready: false, sample: null, view: null, cleanup: null, B: null }
  var root = null

  var UNIT_SYM = { 1: 'At', 2: 'Bd', 3: 'Im', 4: 'Rx', 5: 'Kn', 6: 'Th', 7: 'Eq', 8: 'Ab', 9: 'Td' }
  var LEVEL = { 'new': { label: 'Not tried yet', cls: '' }, weak: { label: 'Needs work', cls: 'chip-bad' }, shaky: { label: 'Getting there', cls: 'chip-warn' }, strong: { label: 'Strong', cls: 'chip-good' } }
  var MODES = {
    exam: { label: 'Exam mode', blurb: 'Timed like the real exam. You see the answers and explanations after you submit.' },
    study: { label: 'Study mode', blurb: 'Untimed. Check each answer as you go and read why every choice is right or wrong before moving on.' }
  }
  App.UNIT_SYM = UNIT_SYM
  App.LEVEL = LEVEL

  // ---------- saved progress ----------
  function normalizeState(st) {
    if (!st || typeof st !== 'object') st = Engine.emptyState()
    ;['seen', 'frqSeen', 'topics', 'prefs', 'frqLog', 'frqDraft'].forEach(function (k) { if (!st[k] || typeof st[k] !== 'object' || Array.isArray(st[k])) st[k] = {} })
    if (!Array.isArray(st.history)) st.history = []
    if (!Array.isArray(st.kept)) st.kept = []
    // Entries every tab reads without checking: a damaged one (a restored backup that was edited or cut, an old bug) is dropped
    // rather than stopping the Practice, Progress and Results pages from drawing.
    function isRec(x) { return !!x && typeof x === 'object' && !Array.isArray(x) }
    ;['seen', 'frqSeen', 'topics'].forEach(function (k) { Object.keys(st[k]).forEach(function (id) { if (!isRec(st[k][id])) delete st[k][id] }) })
    st.history = st.history.filter(isRec)
    st.history.forEach(function (e) { if (!Array.isArray(e.units)) e.units = []; else e.units = e.units.filter(Array.isArray) })
    st.seq = st.seq || 1
    st.v = 1
    // added with the Adaptive, FRQ, Study guide and Results tabs; older saves do not have them
    st.adaptive = Engine.normalizeAdaptive(st.adaptive)
    Object.keys(st.frqLog).forEach(function (id) {
      var l = st.frqLog[id]
      l = Array.isArray(l) ? l.filter(function (e) { return e && typeof e.at === 'number' && typeof e.pts === 'number' && typeof e.max === 'number' }) : []
      l.forEach(function (e) { if (!Array.isArray(e.perPart)) e.perPart = [] })
      if (l.length) st.frqLog[id] = l.slice(-Engine.FRQ_LOG_CAP); else delete st.frqLog[id]
    })
    Object.keys(st.frqDraft).forEach(function (id) { if (typeof st.frqDraft[id] !== 'number') delete st.frqDraft[id] })
    // added with the Ask Claude tab: { topicId: { n, last } } for questions asked about each topic
    st.asked = Engine.normalizeAsked(st.asked)
    return st
  }
  App.normalizeState = normalizeState
  /** Combines the stored record with one from a visit that could not reach the database. */
  function mergeDoc(name, stored, local) {
    if (!stored) return local
    if (!local) return stored
    if (name === 'session') return (local.updated || 0) > (stored.updated || 0) ? local : stored
    if (name !== 'state') return stored
    var a = normalizeState(stored), b = normalizeState(local), ids = {}
    a.history.forEach(function (e) { ids[e.id] = 1 })
    b.history.forEach(function (e) { if (!ids[e.id]) a.history.push(e) })
    a.history.sort(function (x, y) { return x.at - y.at })
    function fold(key, size) { Object.keys(b[key]).forEach(function (k) { if (!a[key][k] || size(b[key][k]) > size(a[key][k])) a[key][k] = b[key][k] }) }
    fold('seen', function (x) { return x.n || 0 })
    fold('frqSeen', function (x) { return x.n || 0 })
    fold('topics', function (x) { return (x.a || 0) + (x.fa || 0) })
    b.kept.forEach(function (id) { if (a.kept.indexOf(id) < 0) a.kept.push(id) })
    a.seq = Math.max(a.seq, b.seq)
    Object.keys(b.prefs).forEach(function (k) { a.prefs[k] = b.prefs[k] })
    // Adaptive: the side with more answers is kept whole (with any keys a tab added), plus topics only the other side has.
    var big = b.adaptive.n > a.adaptive.n ? b.adaptive : a.adaptive, small = big === a.adaptive ? b.adaptive : a.adaptive
    Object.keys(small.tp).forEach(function (t) { if (!big.tp[t]) big.tp[t] = small.tp[t] })
    a.adaptive = big
    // Free-response attempt log: union by time, newest last, capped.
    Object.keys(b.frqLog).forEach(function (id) {
      var l = (a.frqLog[id] || []).slice(), at = {}
      l.forEach(function (e) { at[e.at] = 1 })
      b.frqLog[id].forEach(function (e) { if (!at[e.at]) l.push(e) })
      a.frqLog[id] = l.sort(function (x, y) { return x.at - y.at }).slice(-Engine.FRQ_LOG_CAP)
    })
    Object.keys(b.frqDraft).forEach(function (id) { a.frqDraft[id] = Math.max(a.frqDraft[id] || 0, b.frqDraft[id]) })
    // Ask Claude topics: per topic the larger count and the later time
    a.asked = Engine.mergeAsked(a.asked, b.asked)
    return a
  }
  App.mergeDoc = mergeDoc
  /** A saved test or attempt is usable only if every question in it still exists in the bank. */
  function usable(s) {
    if (!s || !Array.isArray(s.items) || !Array.isArray(s.frqs)) return false
    var B = S.B
    return s.items.every(function (it) { return it && Array.isArray(it.perm) && (it.q || B.q[it.id]) && (!it.set || B.sets[it.set]) }) && s.frqs.every(function (id) { return B.frq[id] })
  }
  App.usable = usable
  App.saveState = function () { Store.save('state', S.state, 300) }
  App.saveSession = function (delay) {
    if (!S.session) return
    S.session.updated = Date.now()
    Store.save('session', S.session, delay === undefined ? 700 : delay)
  }
  App.pref = function (key, value) {
    if (value === undefined) return S.state.prefs[key]
    S.state.prefs[key] = value
    App.saveState()
  }

  // ---------- one lesson-file cache for every tab ----------
  /** A reader of the unit files data/<name><unit>.json: each is fetched and parsed at most once per page load. A failed read rejects
      and is forgotten, so the next call tries again. */
  function unitFile(name) {
    var files = {}
    return function (unit) {
      unit = +unit
      if (!files[unit]) {
        files[unit] = fetch('data/' + name + unit + '.json').then(function (r) { if (!r.ok) throw new Error(name + unit + ' ' + r.status); return r.json() })
        files[unit].catch(function () { delete files[unit] })
      }
      return files[unit]
    }
  }
  /** The parsed data/lessons-u<unit>.json (an array of full lessons), read once whichever tab asks first (Learn, the Study guide,
      Daily review). Callers must not change the lessons they get: every tab shares the same objects. */
  App.lessonUnit = unitFile('lessons-u')
  /** The parsed data/quick-u<unit>.json (an array of quick lessons; docs/QUICK_GUIDE.md), the same way. Ask only for a unit with a quick
      lesson in the lesson index: the other units have no such file. */
  App.quickUnit = unitFile('quick-u')

  // ---------- events the tabs can listen to ----------
  var handlers = {}
  /** App.on(event, fn). Events: 'ready' (the bank and saved progress are loaded, just before the first page is drawn),
      'reset' (after Reset progress; drop anything cached), 'finish' (a test was scored; fn(session)),
      'record' (App.recordOne or App.recordFrq saved a practice answer; fn(info)), 'asked' (App.recordAsked counted topics; fn(topicIds)). */
  App.on = function (ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn) }
  App.emit = function (ev, data) { (handlers[ev] || []).forEach(function (fn) { try { fn(data) } catch (e) { if (g.console) console.error(e) } }) }

  // ---------- practice outside a test: answers count toward progress without a history entry ----------
  /** Records one multiple-choice answer from a practice tab (Engine.recordOne) and saves. Returns { key, ok, topic, secs } or null. */
  App.recordOne = function (item, pos, secs) {
    var r = Engine.recordOne(S.state, item, pos, undefined, secs)
    if (r) { App.saveState(); App.emit('record', r) }
    return r
  }
  /** Records an answer in the Adaptive tab (Engine.adaptRecord: everything recordOne does plus streak, level, mastery and the miss queue) and saves. */
  App.adaptRecord = function (item, pos, opts) {
    var r = Engine.adaptRecord(S.state, item, pos, opts)
    if (r) { App.saveState(); App.emit('record', r) }
    return r
  }
  /** Records a self-scored free-response question from the FRQ tab (Engine.recordFrq: frqSeen, topic statistics, attempt log) and saves.
      marks: { label: [bool per rubric line] } or null for an attempt that was not scored. Returns { entry, fr } or null. */
  App.recordFrq = function (id, marks) {
    var r = Engine.recordFrq(S.state, id, marks)
    if (r) { App.saveState(); App.emit('record', { frq: id, entry: r.entry }) }
    return r
  }

  /** Counts a question the student asked in the Ask Claude tab toward the topics it was about (state.asked, used to target practice)
      and saves. topicIds: one id or a list (unknown ids are skipped). Returns the ids that were counted. */
  App.recordAsked = function (topicIds) {
    var done = Engine.noteAsked(S.state, topicIds)
    if (done.length) { App.saveState(); App.emit('asked', done) }
    return done
  }

  // ---------- free-response work: one document per question, "frqw-<id>", read when the question opens ----------
  var FRQW = 'frqw-', works = {}, workLoads = {}, workSure = {}
  function emptyWork(id) { return { v: 1, id: id, text: {}, num: {}, sketch: {}, score: null, shown: false, ai: null, updated: 0 } }
  function normWork(w, id) {
    if (!w || typeof w !== 'object' || Array.isArray(w)) w = emptyWork(id)
    w.v = 1; w.id = id
    ;['text', 'num', 'sketch'].forEach(function (k) { if (!w[k] || typeof w[k] !== 'object' || Array.isArray(w[k])) w[k] = {} })
    if (!w.score || typeof w.score !== 'object' || Array.isArray(w.score)) w.score = null
    if (!w.ai || typeof w.ai !== 'object') w.ai = null
    w.shown = !!w.shown
    w.updated = +w.updated || 0
    return w
  }
  function workHasContent(w) {
    return ['text', 'num'].some(function (k) { return Object.keys(w[k]).some(function (l) { return String(w[k][l] === undefined || w[k][l] === null ? '' : w[k][l]).trim() }) }) ||
      Object.keys(w.sketch).some(function (p) { return Array.isArray(w.sketch[p]) && w.sketch[p].length })
  }
  /** Combines a stored copy with one kept in this browser: the newer copy wins, and answers only the older copy has are kept. */
  function mergeWork(name, stored, local) {
    var id = name.slice(FRQW.length), a = normWork(stored, id), b = normWork(local, id), base = b.updated >= a.updated ? b : a, other = base === a ? b : a
    ;['text', 'num', 'sketch'].forEach(function (k) {
      Object.keys(other[k]).forEach(function (l) { var v = base[k][l]; if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) base[k][l] = other[k][l] })
    })
    if (!base.score && other.score) base.score = other.score
    if (!base.ai && other.ai) base.ai = other.ai
    return base
  }
  /** Typed answers, numeric entries, sketches, rubric ticks and Claude's second opinion for one free-response question.
      work = { v, id, text: { label: string }, num: { label: string }, sketch: { padId: [[ 'x,y', ... ], ...] }, score: { label: [bool] } | null,
      shown: bool (scoring guide open), ai: (Claude's suggested marks) | null, updated: ms }. Saved through Store like every other document
      (database, else this browser, else memory). Keep using the object App.frqWork.get(id) returns; load() and save() update it in place. */
  App.frqWork = {
    PREFIX: FRQW,
    /** Resolves the work for id (an empty work when there is none). Reads the document once per visit; retries a read that was not certain. */
    load: function (id) {
      if (works[id] && workSure[id]) return Promise.resolve(works[id])
      if (workLoads[id]) return workLoads[id]
      workLoads[id] = Store.load(FRQW + id, { merge: mergeWork }).then(function (r) {
        delete workLoads[id]
        var w = normWork(r.value, id), cur = works[id]
        if (cur) { var m = mergeWork(FRQW + id, w, cur); Object.keys(m).forEach(function (k) { cur[k] = m[k] }); w = cur } // typed while an earlier read was not certain
        works[id] = w
        workSure[id] = r.sure
        return w
      })
      return workLoads[id]
    },
    /** The loaded work, or null before load() has resolved. */
    get: function (id) { return works[id] || null },
    /** False when the database could not be read for certain: saves then stay on this device until a later load merges them. */
    sure: function (id) { return !!workSure[id] },
    /** Saves the work after delay ms (default 1500; 0 = now). Also keeps state.frqDraft in step (a draft = something typed or sketched). */
    save: function (id, delay) {
      var w = works[id]
      if (!w) return
      w.updated = Date.now()
      Store.save(FRQW + id, w, delay === undefined ? 1500 : delay)
      var has = workHasContent(w), d = S.state.frqDraft
      if (has && !d[id]) { d[id] = Date.now(); App.saveState() } else if (!has && d[id]) { delete d[id]; App.saveState() }
    },
    /** Empties the work (deletes the document). Call get(id) again afterwards: it returns a new empty object. */
    clear: function (id) {
      works[id] = emptyWork(id)
      Store.save(FRQW + id, null)
      if (S.state.frqDraft[id]) { delete S.state.frqDraft[id]; App.saveState() }
      return works[id]
    },
    /** True when a draft is saved for id (from state.frqDraft, so it works before the document is loaded). */
    hasDraft: function (id) { return !!S.state.frqDraft[id] },
    hasContent: function (id) { return !!works[id] && workHasContent(works[id]) },
    /** The answer record that App.render.frqScore and App.render.aiGrade take for this work; persist() saves it now. */
    rec: function (id) { var w = works[id]; return w ? App.frqRec.fromWork(w, function () { App.frqWork.save(id, 0) }) : null },
    flush: function () { Store.flushAll() },
    merge: mergeWork, empty: emptyWork
  }
  App.on('reset', function () { works = {}; workLoads = {}; workSure = {} })

  // ---------- small shared pieces for the tabs ----------
  /** A chip for a topic status row from Engine.topicLevels (label text plus colour, so colour is never the only signal). */
  App.statusChip = function (row) { return h('span', { class: 'chip ' + (row.cls || ''), text: row.label }) }
  /** The page header used on every screen. Returns { el, h1 }. */
  App.hero = function (eyebrow, title, lede) {
    var h1 = h('h1', { text: title })
    return { el: h('header', { class: 'hero' }, eyebrow ? h('p', { class: 'eyebrow', text: eyebrow }) : null, h1, lede ? h('p', { class: 'lede', text: lede }) : null), h1: h1 }
  }

  // ---------- units and the course scope ----------
  /** True when the bank has this unit (before the bank loads: any unit 1–9). */
  function unitOk(n) { return S.B && S.B.units ? S.B.units.some(function (u) { return u.unit === n }) : n >= 1 && n <= 9 }
  App.unitOk = unitOk
  /** "Unit 3", "Units 1–6" or "Units 1, 3 and 5". */
  App.unitsText = function (units) { return Engine.unitsText(units) }
  /** The course scope chosen in Practice: 'semester' (Units 1–6, the default) or 'full' (every unit). It sets the units of the
      Quick check, the Half-length exam, Build your own's defaults and Adaptive's "all topics" choice (Engine.courseUnits). */
  App.courseScope = function () { return Engine.courseScope(S.state) }
  App.courseUnits = function () { return Engine.courseUnits(S.state) }
  /** Multiple-choice questions a unit has (bank and generated); 0 while its questions are still being written. */
  App.unitCount = function (unit, style) { return Engine.unitCount(unit, style) }

  // ---------- routing ----------
  /** Turns a hash (without '#') into { name, arg }. Sub-routes: unit-<n> → topics {unit}; frq-<id> → frq {id};
      adaptive-<topic> → adaptive {topic}; adaptive-u<n> → adaptive {unit}; guide-u<n> → guide {unit}; guide-<topic> → guide {topic};
      learn-u<n> → learn {unit}; learn-<topic> → learn {topic}, learn-<topic>-p<n> → learn {topic, part} and learn-<topic>-full →
      learn {topic, full} (the Learn tab, learn.js; any other text after a topic is ignored, so an old or mistyped link opens the topic);
      ask-<item> → ask {id} or {uid, id}; teacher-<item> → teacher {id} or {uid, id} (see App.Cloud.parseItem for the item forms);
      review, review-go, review-go-u<n>, review-go-<topic>, review-u<n>, review-<topic> → review {…} and recap-<topic> → recap {topic}
      (the Daily review, recall.js: App.Recall.parseRoute).
      An id the bank does not have gives arg.unknown = the text after the dash (the view shows its main page and may say so). */
  function parseHash(hash) {
    var name = hash || 'home', arg = {}, m = /^unit-(\d{1,2})$/.exec(name), B = S.B || { frq: {}, topic: {} }
    var rv = App.Recall && typeof App.Recall.parseRoute === 'function' && /^(review|recap)(-|$)/.test(name) ? App.Recall.parseRoute(name) : null
    if (rv) return rv
    if (m && unitOk(+m[1])) return { name: 'topics', arg: { unit: +m[1] } }
    m = /^(ask|teacher)-(.+)$/.exec(name)
    if (m) {
      var it = App.Cloud ? App.Cloud.parseItem(m[2]) : null
      if (it) { arg.id = it.id; if (it.uid) arg.uid = it.uid } else arg.unknown = m[2]
      return { name: m[1], arg: arg }
    }
    m = /^(frq|adaptive|guide|learn)-(.+)$/.exec(name)
    if (m) {
      var v = m[1], rest = m[2], u = /^u(\d{1,2})$/.exec(rest)
      name = v
      if (v === 'frq' && B.frq[rest]) arg.id = rest
      else if (v !== 'frq' && u && unitOk(+u[1])) arg.unit = +u[1]
      else if (v !== 'frq' && B.topic[rest]) { arg.topic = rest; if (v === 'guide') arg.unit = B.topic[rest].unit }
      else if (v === 'learn' && (m = /^(\d+\.\d+)-(.*)$/.exec(rest)) && B.topic[m[1]]) {
        arg.topic = m[1]
        if (m[2] === 'full') arg.full = true
        else if (/^p\d{1,2}$/.test(m[2])) arg.part = +m[2].slice(1)
      } else arg.unknown = rest
    }
    return { name: name, arg: arg }
  }
  App.parseHash = parseHash
  function route() {
    if (!S.ready) return
    if (UI.layerOpen()) UI.closeAll() // a panel left open would cover the new page (Back button, a link)
    var r = parseHash((location.hash || '#home').slice(1)), name = r.name, arg = r.arg
    if (!App.views[name]) name = 'home'
    if (name === 'exam' && !S.session) name = S.last ? 'results' : 'home'
    show(name, arg)
  }
  /** Which top-nav link is marked current for each view (views not listed mark the link with their own name). The Daily review's
      routes (#review-go, #review-<topic>, #review-u<n>) are the view 'review' itself; its recap pages (#recap-<topic>) mark it too. */
  App.NAV_OF = { build: 'home', results: 'overview', recap: 'review' }
  function revealNav(a) {
    var nav = a && a.parentNode
    if (!nav || nav.scrollWidth <= nav.clientWidth + 1) return
    var left = a.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft // centre the current link in the scrolling row
    nav.scrollLeft = Math.max(0, Math.min(nav.scrollWidth - nav.clientWidth, left - (nav.clientWidth - a.offsetWidth) / 2))
  }
  function show(name, arg) {
    if (S.cleanup) { var c = S.cleanup; S.cleanup = null; try { c() } catch (e) {} }
    S.view = name
    S.arg = arg || {}
    UI.clear(root)
    document.body.setAttribute('data-view', name)
    var navName = App.NAV_OF[name] || name, cur = null
    Array.prototype.forEach.call(document.querySelectorAll('.top-nav a'), function (a) {
      var on = a.getAttribute('href') === '#' + navName
      if (on) { a.setAttribute('aria-current', 'page'); cur = a } else a.removeAttribute('aria-current')
    })
    App.views[name](root, S.arg)
    revealNav(cur)
    if (!S.arg.keepScroll) g.scrollTo(0, 0)
  }
  App.go = function (name) { if (location.hash === '#' + name) route(); else location.hash = name }
  App.rerender = function (keepScroll) { var a = S.arg || {}; a.keepScroll = !!keepScroll; show(S.view, a) }
  /** Moves keyboard focus to the main heading of a freshly drawn screen. */
  App.focusHead = function (el) { if (el) { el.setAttribute('tabindex', '-1'); try { el.focus({ preventScroll: true }) } catch (e) {} } }

  // ---------- starting a test ----------
  function sessionProgress(s) { return !!s && (Object.keys(s.answers || {}).length > 0 || Object.keys(s.frqText || {}).length > 0) }
  App.newSession = function (exam, config) {
    return { v: 1, id: 'a' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36), kind: exam.kind, title: exam.title, mode: exam.mode, timed: exam.timed, order: exam.order, config: config,
      items: exam.items, frqs: exam.frqs, seq: exam.seq, minutes: exam.minutes, branch: exam.branch, fill: exam.fill || null,
      answers: {}, times: {}, flags: {}, elim: {}, checked: {}, frqText: {}, frqNum: {}, frqScore: {},
      stage: 'intro', pos: 0, fpos: 0, el: { mcq: 0, frq: 0 }, started: Date.now(), updated: Date.now() }
  }
  /** Builds a test without opening it. Generator numbers advance state.seq, which is saved so the next build gets new numbers. */
  App.build = function (config) {
    var seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0
    var exam = Engine.buildExam(config, S.state, seed)
    if ((exam.seq || 1) > (S.state.seq || 1)) { S.state.seq = exam.seq; App.saveState() }
    return exam
  }
  /** Builds a test from a configuration and opens it. Asks first when another test is in progress. */
  App.start = function (config) {
    function begin() {
      var exam
      try { exam = App.build(config) } catch (e) { UI.toast('That test could not be built. Try different choices.'); return }
      if (!exam.items.length && !exam.frqs.length) { UI.toast('No questions match those choices. Try adding units or topics.'); return }
      S.session = App.newSession(exam, config)
      S.state.seq = Math.max(S.state.seq || 1, exam.seq || 1)
      App.saveState()
      App.saveSession(0)
      App.go('exam')
    }
    if (S.session && sessionProgress(S.session)) {
      UI.confirm('Replace the test in progress?', 'You have answered questions in “' + S.session.title + '”. Starting a new test discards that work.', 'Discard and start', true).then(function (yes) { if (yes) begin() })
    } else begin()
  }
  var AVOID_CAP = 150 // "Different questions" on a class-style MCQ final remembers the bank questions of the last three papers
  /** The configuration of a Practice home card. opts (classfrq only): { avoid: [free-response ids to draw only when nothing else fits] }.
      'classmcq' needs nothing more here: the Engine gives that kind its unit mix, class style and shared-answer-list sets (Engine.CLASS_FINAL_MIX).
      Units: the Quick check and the Half-length exam follow the course scope; the Full practice final and the class-style finals
      are the semester's Units 1–6; the Full AP exam takes every unit (the Engine gives it the AP unit weights, Engine.apUnitMix). */
  App.presetConfig = function (key, mode, opts) {
    var p = Engine.PRESETS[key], semester = Engine.scopeUnits('semester')
    var units = key === 'half' || key === 'quick' ? App.courseUnits() : key === 'ap' ? Engine.allUnits() : semester
    var cfg = { kind: key, title: p.title, nMcq: p.nMcq, long: p.long, short: p.short, units: units, difficulty: 'standard', order: 'mixed', mode: mode, timed: mode === 'exam' }
    if (key === 'class') {
      var cu = App.pref('classUnit') || 0
      if (cu && !unitOk(cu)) cu = 0
      cfg.style = 'class'; cfg.genShare = 0.08
      if (cu) { cfg.classUnit = cu; cfg.units = Engine.allUnits().filter(function (u) { return u <= cu }); cfg.title = 'Unit ' + cu + ' class-style test' }
      else cfg.title = 'Class-style test, ' + App.unitsText(semester)
    }
    if (key === 'classfrq') { // free response only: 8 questions chosen now (class style first, every unit, least practised first, units mixed)
      var seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0
      cfg.frqIds = Engine.pickClassFrqs(S.state, seed, { avoid: (opts && opts.avoid) || [] })
    }
    return cfg
  }
  /** The configuration for "Different questions" and "New version of this test": the same settings, except that a test whose
      free-response questions were chosen up front (the class-style FRQ final) chooses them again, away from the last ones, and
      the class-style MCQ final steers away from the questions of the papers drawn before (s: the test being replaced; the
      Engine draws a question in cfg.avoid that has not been answered only when no other new one fits). */
  App.freshConfig = function (cfg, s) {
    if (cfg && cfg.kind === 'classfrq') return App.presetConfig('classfrq', cfg.mode || 'exam', { avoid: cfg.frqIds || [] })
    if (cfg && cfg.kind === 'classmcq' && s && Array.isArray(s.items)) {
      var ids = s.items.filter(function (it) { return !it.gen }).map(function (it) { return it.id })
      return Object.assign({}, cfg, { avoid: (cfg.avoid || []).concat(ids).slice(-AVOID_CAP) })
    }
    return cfg
  }
  App.topicConfig = function (topicId) {
    var t = S.B.topic[topicId], focus = {}
    focus[topicId] = 4
    var branch = (t.related || []).slice(0, 2)
    branch.forEach(function (r) { focus[r] = 1 })
    return { kind: 'followup', title: topicId + ' ' + t.name, focus: focus, branch: branch, mode: 'study', timed: false }
  }
  App.unitConfig = function (unit) {
    var u = S.B.units.filter(function (x) { return x.unit === unit })[0]
    return { kind: 'unit', title: 'Unit ' + unit + ' quiz', units: [unit], nMcq: 15, short: 1, long: 0, mode: App.pref('mode') || 'exam', timed: (App.pref('mode') || 'exam') === 'exam', difficulty: 'standard', order: 'mixed', unitName: u.name }
  }
  App.describe = function (nMcq, nLong, nShort) {
    var parts = []
    if (nMcq) parts.push(nMcq + ' multiple-choice')
    if (nLong + nShort) parts.push((nLong + nShort) + ' free-response')
    return parts.join(' + ')
  }
  App.minutes = function (nMcq, nLong, nShort) { return Math.ceil(nMcq * 1.5) + nLong * 23 + nShort * 9 }

  // ---------- shared pieces ----------
  App.levelChip = function (level) { var L = LEVEL[level] || LEVEL['new']; return h('span', { class: 'chip ' + L.cls, text: L.label }) }
  App.meter = function (frac, label) {
    var cls = frac === null ? '' : frac >= 0.75 ? ' good' : frac >= 0.5 ? ' warn' : ' bad'
    return h('div', { class: 'meter' + cls, role: 'img', 'aria-label': label || (frac === null ? 'No data yet' : Math.round(frac * 100) + ' percent') }, h('i', { style: { width: (frac === null ? 0 : Math.max(3, Math.round(frac * 100))) + '%' } }))
  }
  /** The review card for one topic. */
  App.noteCard = function (topicId) {
    var n = S.B.notes[topicId], t = S.B.topic[topicId]
    if (!n) return h('div', { class: 'notecard' }, h('p', { class: 'muted', text: 'The review card for this topic is not available.' }))
    function list(title, items, cls) { return items && items.length ? h('div', null, h('h4', { text: title }), h('ul', { class: cls || '' }, items.map(function (x) { return h('li', { rich: x }) }))) : null }
    return h('div', { class: 'notecard' },
      h('p', { class: 'ex-text', rich: n.summary }),
      list('What you must know', n.mustKnow),
      list('Formulas and relationships', n.formulas, 'formulas'),
      list('Mistakes that cost points', n.traps, 'traps'),
      n.tip ? h('div', { class: 'note' }, h('b', { text: 'Exam tip. ' }), h('span', { rich: n.tip })) : null,
      h('div', { class: 'row' }, UI.btn('Practice ' + t.id, { kind: 'primary', cls: 'btn-sm', icon: 'target', onclick: function () { closeLayers(); App.start(App.topicConfig(topicId)) } }),
        // the lesson in the Learn tab (following the link closes this panel: route() closes open layers)
        h('a', { class: 'btn btn-sm note-lesson', href: '#learn-' + topicId }, UI.icon('book'), h('span', { text: App.Learn && App.Learn.hasLesson(topicId) === false ? 'Lesson (coming soon)' : 'Lesson' }), h('span', { class: 'sr-only', text: ': ' + t.id + ' ' + t.name }))))
  }
  var noteHandle = null
  function closeLayers() { if (noteHandle && noteHandle.close) noteHandle.close() }
  App.openNote = function (topicId) {
    var t = S.B.topic[topicId]
    noteHandle = {}
    return UI.dialog({ title: t.id + ' ' + t.name, body: App.noteCard(topicId), side: true, handle: noteHandle })
  }
  function quizCard(q, main) {
    var cfg = q.config, count = cfg.focus ? Object.keys(cfg.focus).reduce(function (t, k) { return t + cfg.focus[k] }, 0) : cfg.ids ? cfg.ids.length : cfg.nMcq
    var B = S.B
    return h('article', { class: 'card rec' + (main ? ' preset-main' : '') },
      h('h3', { text: q.title }),
      h('div', { class: 'detail', text: q.detail }),
      h('p', { text: q.why }),
      cfg.branch && cfg.branch.length ? h('div', { class: 'branch' }, h('span', { text: 'Branches into' }), cfg.branch.map(function (t) { var nm = t + ' ' + (B.topic[t] ? B.topic[t].name : ''); return h('span', { class: 'chip chip-accent chip-clip', title: nm }, h('span', { text: nm })) })) : null,
      h('div', { class: 'row' }, h('span', { class: 'chip', text: 'about ' + count + ' questions' }), cfg.short ? h('span', { class: 'chip', text: '1 free-response' }) : null, h('span', { class: 'chip', text: 'study mode' })),
      UI.btn('Start', { kind: main ? 'primary' : 'plain', iconEnd: 'right', onclick: function () { App.start(cfg) } }))
  }
  App.quizCard = quizCard

  // ---------- home ----------
  App.views.home = function (el) {
    var B = S.B, st = S.state, mode = App.pref('mode') || 'exam'
    var an = Engine.analyze(st, null), rec = Engine.recommend(st, null)
    var page = h('div', { class: 'page fade-in' })
    var h1 = h('h1', { text: 'AP Chemistry final practice' })
    page.appendChild(h('header', { class: 'hero' },
      h('p', { class: 'eyebrow', text: App.unitsText(Engine.allUnits()) + ' · ' + B.topics.length + ' topics · ' + B.mcqCount + ' multiple-choice and ' + Object.keys(B.frq).length + ' free-response questions' }),
      h1,
      h('p', { class: 'lede', text: 'Timed tests built like the real exam, an explanation for every answer choice, and follow-up quizzes aimed at whatever you miss.' })))

    if (S.session) {
      var s = S.session, done = Object.keys(s.answers).length
      var where = s.stage === 'frq' || s.stage === 'score' || s.stage === 'frqintro' ? 'free-response section' : done + ' of ' + s.items.length + ' answered'
      if (!s.items.length) { // free response only: how many questions have an answer started
        var begun = s.frqs.filter(function (id) { return App.frqHasText ? App.frqHasText(s, id) : false }).length
        where = s.frqs.length + ' free-response question' + (s.frqs.length === 1 ? '' : 's') + (begun ? ', ' + begun + ' started' : '')
      }
      page.appendChild(h('section', { class: 'card resume', 'aria-label': 'Test in progress' },
        h('div', { class: 'grow' }, h('h3', { text: 'Pick up where you left off' }),
          h('p', { class: 'muted', text: s.title + ' · ' + where + ' · ' + MODES[s.mode].label.toLowerCase() })),
        UI.btn('Discard', { kind: 'ghost', onclick: function () { UI.confirm('Discard this test?', 'Your answers in “' + s.title + '” will be deleted.', 'Discard', true).then(function (yes) { if (yes) { S.session = null; Store.save('session', null); App.rerender() } }) } }),
        UI.btn('Resume', { kind: 'primary', iconEnd: 'right', onclick: function () { App.go('exam') } })))
    }
    // the Daily review: reviews due or new items waiting (an invitation while nothing is added; hidden when all caught up)
    if (App.Recall && typeof App.Recall.homeCard === 'function') page.appendChild(App.Recall.homeCard())

    // start a test
    var modeBlurb = h('p', { text: MODES[mode].blurb })
    var seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'How to take the test' }, Object.keys(MODES).map(function (k) {
      return h('button', { type: 'button', class: 'seg-b', role: 'radio', 'aria-checked': k === mode ? 'true' : 'false', text: MODES[k].label, onclick: function () { App.pref('mode', k); App.rerender(true) } })
    }))
    // Course scope: the semester final (Units 1–6, the default) or the whole course. It sets the units of the Quick check, the
    // Half-length exam, Build your own's defaults and Adaptive practice; the finals keep their own units (said on each card).
    var scope = App.courseScope()
    var scopeSeg = h('div', { class: 'seg', role: 'radiogroup', 'aria-labelledby': 'scope-label', id: 'course-scope' }, ['semester', 'full'].map(function (k) {
      return h('button', { type: 'button', class: 'seg-b', role: 'radio', 'data-scope': k, 'aria-checked': k === scope ? 'true' : 'false', text: Engine.scopeLabel(k), onclick: function () { App.pref('courseScope', k); App.rerender(true) } })
    }))
    var missing = Engine.allUnits().filter(function (u) { return !App.unitCount(u) })
    var scopeBlurb = h('p', { text: 'Sets the units of the Quick check, the Half-length exam, Build your own and Adaptive practice. Unit quizzes, Topics, Results and the review cards always have every unit.' +
      (scope === 'full' && missing.length ? ' ' + App.unitsText(missing) + (missing.length === 1 ? ' has' : ' have') + ' no questions yet, so tests draw from the other units for now.' : '') })
    var cards = h('div', { class: 'grid grid-cards cards-5' })
    ;['full', 'ap', 'half', 'quick'].forEach(function (key) {
      var p = Engine.PRESETS[key], mins = App.minutes(p.nMcq, p.long, p.short)
      var units = key === 'full' ? Engine.scopeUnits('semester') : key === 'ap' ? Engine.allUnits() : App.courseUnits()
      cards.appendChild(h('article', { class: 'card preset' + (key === 'full' ? ' preset-main' : ''), 'data-preset': key },
        h('h3', { text: p.title }),
        h('div', { class: 'meta' }, h('span', { class: 'chip', text: p.nMcq + ' multiple-choice' }), p.long + p.short ? h('span', { class: 'chip', text: (p.long + p.short) + ' free-response' }) : null,
          h('span', { class: 'chip chip-units', text: App.unitsText(units) }), h('span', { class: 'chip', text: mode === 'exam' ? UI.fmtMins(mins) : 'untimed' })),
        h('p', { text: p.blurb }),
        UI.btn('Start', { kind: key === 'full' ? 'primary' : 'plain', iconEnd: 'right', onclick: function () { App.start(App.presetConfig(key, mode)) } })))
    })
    cards.appendChild(h('article', { class: 'card preset' },
      h('h3', { text: 'Build your own' }),
      h('div', { class: 'meta' }, h('span', { class: 'chip', text: 'any length' }), h('span', { class: 'chip', text: 'any units or topics' })),
      h('p', { text: 'Choose the length, units, topics, difficulty and free-response count. Every build draws new questions first.' }),
      h('a', { class: 'btn', href: '#build' }, h('span', { text: 'Set it up' }), UI.icon('right'))))
    // The three tests written the way the student's teacher writes them sit together under their own small heading:
    // a unit test, the semester MCQ final and the semester FRQ final.
    var tcards = h('div', { class: 'grid grid-cards cards-3', role: 'group', 'aria-labelledby': 'h-teacher' })
    var cp = Engine.PRESETS['class'], cu = App.pref('classUnit') || 0
    if (cu && !unitOk(cu)) cu = 0
    var semText = App.unitsText(Engine.scopeUnits('semester'))
    // a focus unit can be any unit; "All" is the semester's units, like the class-style finals
    var unitSeg = h('div', { class: 'seg seg-tight', role: 'radiogroup', 'aria-label': 'Unit for the class-style test' }, [0].concat(Engine.allUnits()).map(function (u) {
      return h('button', { type: 'button', class: 'seg-b', role: 'radio', 'aria-checked': u === cu ? 'true' : 'false', text: u ? String(u) : 'All', title: u ? 'Unit ' + u + ' with review from earlier units' + (App.unitCount(u) ? '' : ' (Unit ' + u + ' has no questions yet)') : semText, onclick: function () { App.pref('classUnit', u); App.rerender(true) } })
    }))
    var cuEmpty = cu && !App.unitCount(cu)
    tcards.appendChild(h('article', { class: 'card preset' },
      h('h3', { text: cp.title }),
      h('div', { class: 'meta' }, h('span', { class: 'chip', text: cp.nMcq + ' multiple-choice' }), h('span', { class: 'chip', text: '1 point each' }), h('span', { class: 'chip', text: mode === 'exam' ? UI.fmtMins(App.minutes(cp.nMcq, 0, 0)) : 'untimed' })),
      h('p', { text: cuEmpty ? 'Unit ' + cu + ' has no questions yet, so this test would be review from ' + App.unitsText(Engine.allUnits().filter(function (u) { return u < cu })) + ' only. Choose another unit for a test on the unit you are on.'
        : cu ? 'Unit ' + cu + ' questions in your teacher\'s format, about two thirds of the test, plus review from ' + (cu === 1 ? 'nothing earlier: all on Unit 1.' : App.unitsText(Engine.allUnits().filter(function (u) { return u < cu })) + '.') : 'Questions in your teacher\'s format from ' + semText + ': false-statement, "how many", linked tables and quick calculations.' }),
      h('div', { class: 'field' }, h('span', { class: 'label', text: 'Unit' }), unitSeg),
      UI.btn('Start', { kind: 'plain', iconEnd: 'right', onclick: function () { App.start(App.presetConfig('class', mode)) } })))
    // the semester finals in the teacher's format: fifty multiple-choice questions, and the free-response review
    ;['classmcq', 'classfrq'].forEach(function (key) {
      var p = Engine.PRESETS[key]
      tcards.appendChild(h('article', { class: 'card preset' },
        h('h3', { text: p.title }),
        h('div', { class: 'meta' }, h('span', { class: 'chip', text: p.nMcq ? p.nMcq + ' multiple-choice' : (p.long + p.short) + ' free-response' }), h('span', { class: 'chip chip-units', text: semText }), h('span', { class: 'chip', text: mode === 'exam' ? UI.fmtMins(App.minutes(p.nMcq, p.long, p.short)) : 'untimed' })),
        h('p', { text: p.blurb }),
        UI.btn('Start', { kind: 'plain', iconEnd: 'right', onclick: function () { App.start(App.presetConfig(key, mode)) } })))
    })
    page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'h-start' },
      h('div', { class: 'section-head' }, h('h2', { id: 'h-start', text: 'Start a test' })),
      h('div', { class: 'mode-row' }, seg, modeBlurb),
      h('div', { class: 'mode-row scope-row' }, h('span', { class: 'label', id: 'scope-label', text: 'Course scope' }), scopeSeg, scopeBlurb), cards,
      h('div', { class: 'sub-head' }, h('p', { class: 'sub-title', id: 'h-teacher', text: 'In your teacher\'s format' }),
        h('p', { class: 'sub-note', text: 'Written the way your teacher writes them: a unit test and the two semester finals.' })),
      tcards))

    // next quizzes
    var tried = st.history.length > 0
    var recGrid = h('div', { class: 'grid grid-cards' }, rec.quizzes.map(function (q, i) { return quizCard(q, tried && i === 0 && q.key === 'fix') }))
    page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'h-next' },
      h('div', { class: 'section-head' }, h('h2', { id: 'h-next', text: 'Your next quizzes' }),
        h('p', { text: tried ? 'Built from your results so far. They change as you improve.' : 'Finish one test and this fills with quizzes aimed at your weak spots.' })),
      recGrid))

    // units
    var tiles = h('div', { class: 'tiles' }, an.units.map(function (u) {
      var m = u.mastery, none = !App.unitCount(u.unit)
      return h('a', { class: 'tile' + (none ? ' tile-empty' : ''), href: '#unit-' + u.unit, 'aria-label': 'Unit ' + u.unit + ', ' + u.name + (none ? ', no questions yet' : m === null ? ', not tried yet' : ', mastery ' + Math.round(m * 100) + ' percent') },
        h('span', { class: 'tile-top' }, h('span', { text: 'Unit ' + u.unit }), h('span', { text: m === null ? '—' : Math.round(m * 100) + '%' })),
        h('span', { class: 'tile-sym', text: UNIT_SYM[u.unit] }),
        h('span', { class: 'tile-name', text: u.name }),
        App.meter(m, 'Mastery'),
        h('span', { class: 'fine', text: none ? 'No questions yet' : u.covered + ' of ' + u.topics + ' topics practiced' }))
    }))
    page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'h-units' },
      h('div', { class: 'section-head' }, h('h2', { id: 'h-units', text: 'Units' }), h('p', { text: 'Open a unit for its review cards and topic practice.' })), tiles))

    // recent results
    if (tried) {
      var recent = st.history.slice(-4).reverse()
      page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'h-recent' },
        h('div', { class: 'section-head' }, h('h2', { id: 'h-recent', text: 'Recent results' }), h('a', { href: '#history', text: 'All finished tests' })),
        App.historyList(recent)))
    }
    page.appendChild(App.footer())
    el.appendChild(page)
  }

  App.historyList = function (entries) {
    return h('ul', { class: 'list' }, entries.map(function (e) {
      var kept = S.state.kept.indexOf(e.id) >= 0
      return h('li', null,
        h('div', { class: 'grow' }, h('div', { class: 'title', text: e.title }), h('div', { class: 'fine', text: UI.fmtDate(e.at) + ' · ' + (e.mode === 'study' ? 'study mode' : 'exam mode') })),
        h('span', { class: 'num', text: e.n ? e.c + '/' + e.n + ' multiple choice' : '' }),
        e.fm ? h('span', { class: 'num', text: e.fp + '/' + e.fm + ' free response' }) : !e.n && e.fn ? h('span', { class: 'num', text: e.fn + ' free response, not scored yet' }) : null,
        e.pct !== null && e.pct !== undefined ? h('span', { class: 'chip ' + (e.pct >= 0.72 ? 'chip-good' : e.pct >= 0.5 ? 'chip-warn' : 'chip-bad'), text: UI.pct(e.pct) }) : null,
        kept ? UI.btn('Review', { cls: 'btn-sm', onclick: function () { App.openAttempt(e.id) } }) : null)
    }))
  }
  App.openAttempt = function (id) {
    Store.read('att-' + id).then(function (s) {
      if (!s || !usable(s)) { UI.toast('The details of that attempt are no longer stored.'); return }
      S.last = s
      App.go('results')
    })
  }
  /** The footer's sentence about where progress is saved (it follows Store.mode() and Store.readOnly()). */
  function saveText() {
    var mode = Store.mode(), ro = Store.readOnly && Store.readOnly()
    if (mode === 'db') return 'Your progress is saved to your account for this page.'
    if (mode === 'local') return ro ? 'Your progress is saved in this browser only, because your access to this page is view-only.' : 'Your progress is saved in this browser only.'
    return 'Progress cannot be saved in this view, so it lasts until you close the page.'
  }
  App.saveText = saveText
  App.footer = function () {
    return h('footer', { class: 'site-foot' },
      h('p', { class: 'fine', text: 'These are original practice questions written in the style of the AP Chemistry exam. This page is not affiliated with or endorsed by College Board, and AP score estimates are rough guides, not predictions.' }),
      h('p', { class: 'fine save-note', text: saveText() }))
  }

  // ---------- build your own ----------
  App.views.build = function (el) {
    var B = S.B, saved = App.pref('build') || {}
    // units: the last ones chosen (units the bank still has), else the course scope's (Units 1–6 unless the full course is chosen)
    var savedUnits = (saved.units || []).filter(function (u) { return unitOk(u) })
    var cfg = { nMcq: saved.nMcq || 20, units: savedUnits.length ? savedUnits : App.courseUnits().slice(), off: Object.assign({}, saved.off || {}), long: saved.long || 0, short: saved.short === undefined ? 1 : saved.short,
      difficulty: saved.difficulty || 'standard', order: saved.order || 'mixed', mode: saved.mode || App.pref('mode') || 'exam', timed: saved.timed === undefined ? true : saved.timed, fresh: saved.fresh || 'some', style: saved.style || 'mixed' }
    var page = h('div', { class: 'page page-narrow fade-in' })
    var h1 = h('h1', { text: 'Build your own test' })
    page.appendChild(h('header', { class: 'hero' }, h('p', { class: 'eyebrow' }, h('a', { href: '#home', text: 'Home' }), ' / Build'), h1,
      h('p', { class: 'lede', text: 'Each build draws questions you have not seen first, then ones you missed, and changes the numbers in generated calculation questions.' })))
    var form = h('form', { class: 'card stack', onsubmit: function (ev) { ev.preventDefault(); start() } })
    var summary = h('p', { class: 'note', 'aria-live': 'polite' })

    function radio(label, key, options, hint) {
      var seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label })
      function draw() {
        UI.clear(seg)
        options.forEach(function (o) {
          seg.appendChild(h('button', { type: 'button', class: 'seg-b', role: 'radio', 'aria-checked': cfg[key] === o[0] ? 'true' : 'false', text: o[1], onclick: function () { cfg[key] = o[0]; draw(); refresh() } }))
        })
      }
      draw()
      return h('fieldset', { class: 'field' }, h('legend', { text: label }), seg, hint ? h('p', { class: 'hint', text: hint }) : null)
    }
    function stepper(label, key, max, hint) {
      var out = h('output', { text: String(cfg[key]) })
      var minus = h('button', { type: 'button', 'aria-label': 'Fewer ' + label.toLowerCase(), text: '−', onclick: function () { set(cfg[key] - 1) } })
      var plus = h('button', { type: 'button', 'aria-label': 'More ' + label.toLowerCase(), text: '+', onclick: function () { set(cfg[key] + 1) } })
      function set(v) { cfg[key] = Math.max(0, Math.min(max(), v)); sync(); refresh() }
      function sync() { if (cfg[key] > max()) cfg[key] = max(); out.textContent = String(cfg[key]); minus.disabled = cfg[key] <= 0; plus.disabled = cfg[key] >= max() }
      sync()
      return { el: h('div', { class: 'field' }, h('span', { class: 'label', text: label }), h('div', { class: 'stepper' }, minus, out, plus), hint ? h('p', { class: 'hint', text: hint }) : null), sync: sync }
    }
    function frqCount(kind) { var n = 0; cfg.units.forEach(function (u) { (B.frqByUnit[u] || []).forEach(function (f) { if (f.kind === kind) n++ }) }); return n }

    form.appendChild(radio('Multiple-choice questions', 'nMcq', [[0, 'None'], [10, '10'], [15, '15'], [20, '20'], [30, '30'], [45, '45'], [60, '60']], 'The real exam allows 90 seconds per question.'))

    // units and topics
    var unitBox = h('div', { class: 'row' }), topicBox = h('div', { class: 'stack' })
    function drawUnits() {
      UI.clear(unitBox)
      B.units.forEach(function (u) {
        var on = cfg.units.indexOf(u.unit) >= 0
        unitBox.appendChild(h('button', { type: 'button', class: 'btn btn-sm' + (on ? ' btn-on' : ''), 'aria-pressed': on ? 'true' : 'false', title: u.name, onclick: function () {
          if (on) cfg.units = cfg.units.filter(function (x) { return x !== u.unit }); else { cfg.units.push(u.unit); cfg.units.sort(function (a, b) { return a - b }) }
          drawUnits(); drawTopics(); refresh()
        } }, h('span', { text: 'Unit ' + u.unit }), h('span', { class: 'fine', text: App.unitCount(u.unit) ? UNIT_SYM[u.unit] : 'no questions yet' })))
      })
    }
    function drawTopics() {
      UI.clear(topicBox)
      cfg.units.forEach(function (u) {
        var unit = B.units.filter(function (x) { return x.unit === u })[0]
        var boxes = B.topics.filter(function (t) { return t.unit === u }).map(function (t) {
          var cb = h('input', { type: 'checkbox', onchange: function () { if (cb.checked) delete cfg.off[t.id]; else cfg.off[t.id] = 1; refresh() } })
          cb.checked = !cfg.off[t.id]
          return h('label', { class: 'check' }, cb, h('span', null, h('span', { class: 'muted num', text: t.id + ' ' }), t.name))
        })
        topicBox.appendChild(h('div', null, h('h3', { text: 'Unit ' + u + ' · ' + unit.name, style: { 'margin-bottom': '8px' } }), h('div', { class: 'grid grid-2', style: { gap: '6px 18px' } }, boxes)))
      })
    }
    drawUnits(); drawTopics()
    form.appendChild(h('fieldset', { class: 'field' }, h('legend', { text: 'Units' }), unitBox,
      h('details', { class: 'disclose' }, h('summary', { text: 'Pick specific topics' }), h('div', { class: 'disclose-body' }, topicBox))))

    var stLong = stepper('Long free-response (10 points)', 'long', function () { return Math.min(3, frqCount('long')) }, 'About 23 minutes each.')
    var stShort = stepper('Short free-response (4 points)', 'short', function () { return Math.min(4, frqCount('short')) }, 'About 9 minutes each.')
    form.appendChild(h('div', { class: 'grid grid-2' }, stLong.el, stShort.el))
    form.appendChild(radio('Question style', 'style', [['mixed', 'Mixed'], ['class', 'Like my class tests'], ['ap', 'AP exam style only']], 'Class-style questions follow your teacher\'s format: false-statement, "how many", linked tables, quick calculations.'))
    form.appendChild(radio('Difficulty', 'difficulty', [['easier', 'Easier'], ['standard', 'Exam level'], ['harder', 'Harder']]))
    form.appendChild(radio('Question order', 'order', [['mixed', 'Mixed, like the exam'], ['unit', 'Unit by unit']]))
    form.appendChild(radio('Calculation questions with new numbers', 'fresh', [['few', 'A few'], ['some', 'Some'], ['many', 'Many']], 'These are generated fresh each time, so you cannot memorize the answer.'))
    form.appendChild(radio('How to take it', 'mode', [['exam', 'Exam mode'], ['study', 'Study mode']]))
    var timedCb = h('input', { type: 'checkbox', onchange: function () { cfg.timed = timedCb.checked; refresh() } })
    timedCb.checked = cfg.timed
    var timedRow = h('label', { class: 'check' }, timedCb, h('span', { text: 'Run the exam clock' }))
    form.appendChild(timedRow)
    form.appendChild(summary)
    var go = UI.btn('Start test', { kind: 'primary', cls: 'btn-lg', iconEnd: 'right' })
    go.type = 'submit'
    form.appendChild(h('div', { class: 'row row-end' }, h('a', { class: 'btn btn-ghost', href: '#home', text: 'Cancel' }), go))

    function topicsOn() { return B.topics.filter(function (t) { return cfg.units.indexOf(t.unit) >= 0 && !cfg.off[t.id] }).map(function (t) { return t.id }) }
    function refresh() {
      stLong.sync(); stShort.sync()
      timedRow.hidden = cfg.mode !== 'exam'
      var tp = topicsOn(), mins = App.minutes(cfg.nMcq, cfg.long, cfg.short), ok = cfg.units.length > 0 && tp.length > 0 && (cfg.nMcq > 0 || cfg.long + cfg.short > 0)
      go.disabled = !ok
      var empty = cfg.units.filter(function (u) { return !App.unitCount(u) })
      summary.textContent = !cfg.units.length ? 'Choose at least one unit.' : !tp.length ? 'Choose at least one topic.' : !(cfg.nMcq || cfg.long + cfg.short) ? 'Add some questions.'
        : App.describe(cfg.nMcq, cfg.long, cfg.short) + ' questions on ' + tp.length + ' topic' + (tp.length === 1 ? '' : 's') + ' · about ' + UI.fmtMins(mins) + (cfg.mode === 'exam' && cfg.timed ? ' on the clock' : ' at exam pace') +
          (empty.length ? '. ' + App.unitsText(empty) + (empty.length === 1 ? ' has' : ' have') + ' no questions yet, so ' + (empty.length === cfg.units.length ? 'there is nothing to ask there for now.' : 'the test draws from the other units.') : '')
    }
    function start() {
      var tp = topicsOn()
      if (!tp.length) return
      App.pref('build', { nMcq: cfg.nMcq, units: cfg.units, off: cfg.off, long: cfg.long, short: cfg.short, difficulty: cfg.difficulty, order: cfg.order, mode: cfg.mode, timed: cfg.timed, fresh: cfg.fresh, style: cfg.style })
      var allOn = tp.length === B.topics.filter(function (t) { return cfg.units.indexOf(t.unit) >= 0 }).length
      App.start({ kind: 'custom', title: cfg.units.length === 1 ? 'Unit ' + cfg.units[0] + ' test' : 'Custom test', nMcq: cfg.nMcq, units: cfg.units.slice(), topics: allOn ? undefined : tp, long: cfg.long, short: cfg.short,
        difficulty: cfg.difficulty, order: cfg.order, mode: cfg.mode, timed: cfg.mode === 'exam' && cfg.timed, genShare: cfg.fresh === 'few' ? 0.06 : cfg.fresh === 'many' ? 0.5 : 0.18, style: cfg.style })
    }
    refresh()
    page.appendChild(h('div', { class: 'section', style: { 'margin-top': '22px' } }, form))
    el.appendChild(page)
  }

  // ---------- topics ----------
  /** The course tracker's status of a topic (track.js), next to the practice level chip; labelled so the two are not confused. */
  function trackChip(id) {
    var t = App.Track && App.Track.topic(id)
    if (!t) return null
    var c = App.Track.chip(t.status, 'trk-chip-topics')
    c.setAttribute('title', 'Course tracker: ' + App.Track.LABELS[t.status] + ' (' + t.why + ')')
    c.setAttribute('data-topic', id)
    c.insertBefore(h('span', { class: 'sr-only', text: 'Course tracker: ' }), c.firstChild)
    return c
  }
  App.views.topics = function (el, arg) {
    var B = S.B, an = Engine.analyze(S.state, null), stats = {}
    an.topics.forEach(function (t) { stats[t.id] = t })
    var page = h('div', { class: 'page fade-in' })
    page.appendChild(h('header', { class: 'hero' }, h('p', { class: 'eyebrow', text: 'Review' }), h('h1', { text: 'Topics and review cards' }),
      h('p', { class: 'lede', text: 'Every topic from ' + App.unitsText(Engine.allUnits()) + '. Open one for what you must know, the formulas, and the mistakes that cost points, then practice it.' }),
      App.Track ? h('p', { class: 'fine trk-legend' }, 'Each topic shows how your answers are going (Strong, Getting there, Needs work) and, with an icon, its ', h('a', { href: '#tracker', text: 'course tracker' }), ' status (Learned, Practising, Lesson read, Not started)' + (App.Recall ? '; a topic in your ' : '.'),
        App.Recall ? h('a', { href: '#review', text: 'Daily review' }) : null, App.Recall ? ' also shows its memory strength (Review: Strong, Okay or Fading) and when it comes back.' : null) : null))
    an.units.forEach(function (u) {
      var sec = h('section', { class: 'section', id: 'unit-sec-' + u.unit, 'aria-labelledby': 'h-unit-' + u.unit })
      // a unit whose questions are still being written: its topics and cards are listed, and the quiz waits for questions
      var none = !App.unitCount(u.unit) && !(B.frqByUnit[u.unit] || []).length
      sec.appendChild(h('div', { class: 'unit-head' },
        h('span', { class: 'unit-sym', text: UNIT_SYM[u.unit], 'aria-hidden': 'true' }),
        h('div', { style: { flex: '1 1 220px' } }, h('h2', { id: 'h-unit-' + u.unit, text: 'Unit ' + u.unit + ' · ' + u.name }),
          h('p', { class: 'fine', text: (none ? 'No questions yet' : u.a ? u.c + ' of ' + u.a + ' multiple-choice questions right so far' : 'Not practiced yet') + ' · ' + u.topics + ' topics' })),
        UI.btn('Unit ' + u.unit + ' quiz', { cls: 'btn-sm', icon: 'play', disabled: none, title: none ? 'Unit ' + u.unit + ' has no questions yet' : null, onclick: function () { App.start(App.unitConfig(u.unit)) } }),
        h('a', { class: 'btn btn-sm', href: '#learn-u' + u.unit }, UI.icon('book'), h('span', { text: 'Learn Unit ' + u.unit }))))
      B.topics.filter(function (t) { return t.unit === u.unit }).forEach(function (t) {
        var st = stats[t.id], body = h('div'), filled = false
        var d = h('details', { class: 'topic', id: 'topic-' + t.id.replace('.', '-'), ontoggle: function () { if (d.open && !filled) { filled = true; body.appendChild(App.noteCard(t.id)) } } },
          h('summary', null, h('span', { class: 'tid', text: t.id }), h('span', { class: 'tn', text: t.name }),
            st.a ? h('span', { class: 'fine num', text: st.c + '/' + st.a + ' right' }) : null, App.levelChip(st.level), trackChip(t.id),
            App.Recall ? App.Recall.memSlot(t.id) : null), body)
        sec.appendChild(d)
      })
      page.appendChild(sec)
    })
    page.appendChild(App.footer())
    el.appendChild(page)
    // memory strength and the next review of the topics in the Daily review (filled once the review has loaded)
    if (App.Recall) App.Recall.fillMemory(page)
    // the lessons count once their progress is read (usually it already is): then the tracker chips are drawn again
    if (App.Track && !App.Track.lessonsLoaded()) App.Track.load().then(function () {
      Array.prototype.forEach.call(page.querySelectorAll('.trk-chip-topics'), function (c) { var n = trackChip(c.getAttribute('data-topic')); if (n) c.parentNode.replaceChild(n, c) })
    })
    if (arg.unit) { arg.keepScroll = true; var target = document.getElementById('unit-sec-' + arg.unit); if (target) setTimeout(function () { target.scrollIntoView({ block: 'start' }) }, 0) }
  }

  // ---------- history ----------
  App.views.history = function (el) {
    var st = S.state, page = h('div', { class: 'page fade-in' })
    page.appendChild(h('header', { class: 'hero' }, h('p', { class: 'eyebrow', text: 'Progress' }), h('h1', { text: 'Your progress' }),
      h('p', { class: 'lede', text: st.history.length ? 'Every test and quiz you have finished. The most recent attempts can be reopened for a full review.' : 'Nothing here yet. Finish a test and it will show up with a full review.' })))
    // the course tracker first: what is learned, from every test, quiz, practice answer and lesson (track.js)
    if (App.Track) {
      var trk = h('div')
      trk.appendChild(App.Track.card())
      page.appendChild(trk)
      if (!App.Track.lessonsLoaded()) App.Track.load().then(function () { if (trk.isConnected) { UI.clear(trk); trk.appendChild(App.Track.card()) } })
    }
    if (st.history.length) {
      var an = Engine.analyze(st, null)
      page.appendChild(h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', { text: 'Where you stand' }), h('p', { text: 'Recent-weighted mastery in each unit.' })),
        h('div', { class: 'card' }, App.unitBars(an.units.map(function (u) { return { label: 'Unit ' + u.unit, sub: u.name, frac: u.mastery, text: u.mastery === null ? 'not tried' : Math.round(u.mastery * 100) + '%', note: u.a ? u.c + '/' + u.a : '' } })))))
      page.appendChild(h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', { text: 'Finished tests' })), App.historyList(st.history.slice().reverse())))
      page.appendChild(h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', { text: 'Start over' })),
        h('div', { class: 'card row' }, h('p', { class: 'muted', style: { flex: '1 1 260px' }, text: 'Erase your results and question history so every question counts as new again.' + (App.Recall ? ' Your Daily review history is kept unless you choose to erase it too.' : '') }),
          UI.btn('Reset progress', { kind: 'danger', icon: 'trash', onclick: resetAll }))))
    } else {
      page.appendChild(h('div', { class: 'section' }, h('a', { class: 'btn btn-primary', href: '#home' }, h('span', { text: 'Start a test' }), UI.icon('right'))))
    }
    // a copy the student keeps of every saved document (backup.js)
    if (App.Backup && App.Backup.section) page.appendChild(App.Backup.section())
    page.appendChild(App.footer())
    el.appendChild(page)
  }
  /** Asks, then erases results, mastery, seen questions, adaptive progress, free-response work, kept attempts and Learn progress
      (learn.js listens to 'reset'); preferences stay. The Daily review history is kept by default, because it is what brings learned
      ideas back for months; a box in the dialog erases it too (App.Recall.clearAll). */
  function resetAll() {
    var also = h('input', { type: 'checkbox', id: 'reset-review' })
    var body = h('div', { class: 'stack reset-body' },
      h('p', { class: 'dlg-msg', text: 'This erases your results and finished tests, your mastery levels, the record of which questions you have seen, your Adaptive progress, your free-response work and your Learn progress (lessons done and quick-check answers). Your settings stay. It cannot be undone.' }),
      App.Recall ? h('p', { class: 'dlg-msg', text: 'Your Daily review history is kept: the topics you review, when each item comes back and your streak. To erase it as well, tick the box.' }) : null,
      App.Recall ? h('label', { class: 'check', for: 'reset-review' }, also, h('span', { text: 'Also erase my Daily review history' })) : null,
      App.Backup ? h('p', { class: 'fine', text: 'To keep a copy first, cancel and use “Back up my progress” on the Progress page.' }) : null)
    UI.dialog({ title: 'Reset all progress?', body: body, actions: [{ label: 'Cancel', value: false }, { label: 'Reset', kind: 'danger', value: true }] }).then(function (yes) {
      if (yes !== true) return
      var clearReview = !!(App.Recall && also.checked)
      ;(S.state.kept || []).forEach(function (id) { Store.save('att-' + id, null) })
      Object.keys(S.B.frq).concat(Object.keys(S.state.frqDraft || {})).forEach(function (id, i, all) { if (all.indexOf(id) === i) Store.save(App.frqWork.PREFIX + id, null) })
      var prefs = S.state.prefs
      S.state = normalizeState(null)
      S.state.prefs = prefs || {}
      S.last = null
      Store.save('state', S.state)
      App.emit('reset')
      if (clearReview) App.Recall.clearAll().then(function (ok) { UI.toast(ok ? 'Progress and Daily review history reset.' : 'Progress reset. The Daily review history could not be read just now, so it was not erased.'); App.rerender() })
      else { UI.toast(App.Recall ? 'Progress reset. Your Daily review history is kept.' : 'Progress reset.'); App.rerender() }
    })
  }
  App.resetAll = resetAll
  /** A labelled bar list: rows = [{label, sub, frac (0–1 or null), text, note}] */
  App.unitBars = function (rows) {
    return h('table', { class: 'bars' }, h('tbody', null, rows.map(function (r) {
      return h('tr', { title: r.label + (r.sub ? ' · ' + r.sub : '') + ': ' + r.text + (r.note ? ' (' + r.note + ')' : '') },
        h('th', { scope: 'row' }, r.label, r.sub ? h('small', { text: r.sub }) : null),
        h('td', null, h('div', { class: 'bar' }, r.frac === null || r.frac === undefined ? null : h('i', { style: { width: Math.round(r.frac * 100) + '%' } }))),
        h('td', { class: 'val' }, h('b', { text: r.text }), r.note ? h('span', { class: 'muted', text: '  ' + r.note }) : null))
    })))
  }

  // ---------- finishing ----------
  /** Scores the test in progress, folds it into the long-term record and opens the results. */
  App.finish = function () {
    var s = S.session
    if (!s) return
    s.stage = 'done'
    s.finished = Date.now()
    var res = Engine.score(s), before = null
    try { before = App.Track ? App.Track.snapshot() : null } catch (e) { if (g.console) console.error(e) }
    Engine.record(S.state, s, res, s.finished)
    // the course tracker: the topics and units this attempt made learned, kept with the attempt for its results page
    if (before) { try { s.track = App.Track.gains(before) } catch (e) { s.track = null } }
    S.state.kept.push(s.id)
    while (S.state.kept.length > 12) Store.save('att-' + S.state.kept.shift(), null)
    Store.save('att-' + s.id, s)
    Store.save('session', null)
    Store.save('state', S.state)
    S.last = s
    S.session = null
    App.emit('finish', s)
    App.go('results')
  }
  /** Saves a finished attempt again (free-response scores can be entered later from the results). */
  App.saveAttempt = function (s) { Store.save('att-' + s.id, s, 500); Store.save('state', S.state, 500) }

  // ---------- theme ----------
  function initTheme() {
    var btn = document.getElementById('theme-btn')
    if (!btn) return
    function current() { return document.documentElement.getAttribute('data-theme') || (g.matchMedia && g.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') }
    btn.appendChild(UI.icon('sun'))
    btn.addEventListener('click', function () {
      var next = current() === 'dark' ? 'light' : 'dark'
      document.documentElement.setAttribute('data-theme', next)
      try { g.localStorage.setItem('apchem-final.theme', next) } catch (e) {}
    })
  }

  // ---------- boot ----------
  function loadingView(msg) { UI.clear(root).appendChild(h('div', { class: 'page loading' }, h('div', null, h('div', { class: 'spinner' }), h('p', { text: msg })))) }
  function errorView(e) {
    UI.clear(root).appendChild(h('div', { class: 'page loading' }, h('div', { class: 'stack' }, h('h1', { text: 'The question bank did not load' }),
      h('p', { class: 'muted', text: 'Check your connection and try again.' }), UI.btn('Try again', { kind: 'primary', icon: 'refresh', onclick: boot }))))
    if (g.console) console.error(e)
  }
  function getJson(name) { return fetch('data/' + name + '.json').then(function (r) { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json() }) }
  var storeOpen = null
  function boot() {
    root = document.getElementById('view')
    loadingView('Loading the question bank…')
    storeOpen = storeOpen || Store.open(['state', 'session'], { merge: mergeDoc })
    Promise.all([Promise.all(['topics', 'mcq', 'sets', 'frq', 'notes'].map(getJson)), storeOpen]).then(function (r) {
      var d = r[0]
      Engine.init({ topics: d[0], mcq: d[1], sets: d[2], frq: d[3], notes: d[4] })
      S.B = Engine.bank()
      S.state = normalizeState(r[1].docs.state)
      var ses = r[1].docs.session
      if (ses && ses.stage !== 'done' && usable(ses)) S.session = ses
      else if (ses) { Store.save('session', null); if (ses.stage !== 'done') setTimeout(function () { UI.toast('Your unfinished test used an older question set and could not be restored.') }, 400) }
      S.ro = !!(Store.readOnly && Store.readOnly()) // known before the first screen: the footer says it, no toast needed
      S.ready = true
      App.emit('ready')
      route()
    }).catch(errorView)
  }
  function init() {
    initTheme()
    g.addEventListener('hashchange', route)
    g.addEventListener('pagehide', function () { if (S.session) App.saveSession(0); Store.flushAll() })
    document.addEventListener('visibilitychange', function () { if (document.hidden) { if (S.session) App.saveSession(0); Store.flushAll() } })
    Store.onChange(function (mode, err) {
      if (err && mode !== 'loading' && S.ready && !S.warned) { S.warned = true; UI.toast('Saving ran into a problem. Your work is kept on this device for now.') }
      // the footer follows the save mode (a view-only visit can switch to this browser part-way through)
      Array.prototype.forEach.call(document.querySelectorAll('.site-foot .save-note'), function (p) { p.textContent = saveText() })
      if (Store.readOnly && Store.readOnly() && S.ready && !S.ro) { S.ro = true; UI.toast('Your access to this page is view-only, so your progress is saved in this browser.') }
    })
    if (g.claude && typeof g.claude.use === 'function') {
      Promise.resolve(g.claude.use('sample')).then(function (fn) { if (fn) { S.sample = fn; document.documentElement.classList.add('has-ai') } }).catch(function () {})
    }
    boot()
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init()
})(window)
