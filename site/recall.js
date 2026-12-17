/* Daily review (#review, App.Recall): short daily reviews that bring each idea back just before it would be forgotten, so what
   the student learned stays usable for the AP exam and after it.

   What is reviewed. Topics enter the review when they are added (by hand, or automatically when a lesson is finished or the
   course tracker marks a topic learned: App.Recall.autoAdd). Each added topic gives review items, derived afresh from the data
   every visit, each with a stable id = source + topic + kind + a short hash of the item's own key text, so editing one part of a
   lesson never resets the progress of another:
     L:<topic>:term:<hash>     a key term (term → definition)
     L:<topic>:eq:<hash>       an equation (write it, the symbols, when it applies; "Why it works" on demand)
     L:<topic>:setup:<hash>    an equation setup (situation → the setup → the result)
     L:<topic>:example:<hash>  a worked example (problem → steps one at a time → answer)
     L:<topic>:mistake:<hash>  a common mistake (what is wrong with this? → the right idea)
     L:<topic>:summary         free recall of the main ideas (the summary as a checklist)
     L:<topic>:check:<hash>    a quick check (multiple choice, graded automatically)
     R:<card id>               a hand-written recall card (data/recall-u<unit>.json, docs/RECALL_GUIDE.md)
     Q:<topic>                 a practice question drawn fresh each time: a generator with new numbers when the topic has one,
                               alternating with bank questions (not part of a shared stimulus, least recently answered first)
   Ids in the saved state that no longer match an item are kept as they are and ignored.

   What is read when. Counting (the header's due badge, the home card, summary, topicInfo, unitInfo, the dashboard) needs only the
   saved documents and the review index data/recall.json (tens of KB): tools/build.mjs writes into it every topic's item ids and kinds
   in introduction order ("items", made with indexTopic below, the code that derives the items here), so due counts, totals and the new
   items still available are exact without the lessons. A unit's files (data/lessons-u<unit>.json, through App.lessonUnit, the
   lesson-file cache every tab shares, and data/recall-u<unit>.json) are read only to show its items: a session (the units of the items
   in it), a topic page or a recap (that topic's unit; a recap reads only the lessons), adding a topic, or the text of a tricky item.
   When the index cannot account for the saved schedule (staleUnits: a topic it does not list, or a saved item it does not know that
   was answered since it was built) or there is none (an older build), those units' files are read as before and their counts come
   from the real items. Nothing saved is ever changed by this.

   How items are scheduled (all of it in the DOM-free App.Recall.core, tested by tests/recall.test.mjs):
   - Grades: 1 Again, 2 Hard, 3 Good, 4 Easy. Days start at 4:00 local time (a review at 1 am counts for the day before).
     Due dates are whole days.
   - A new item, or one being relearned: Again → it comes back in this session after 3–5 other cards and is due again today;
     Hard or Good → 1 day; Easy → 4 days.
   - An item in review with interval I days and ease E (starts at 2.5, kept within 1.3–3.0): Again → a lapse (E − 0.2, relearn
     as above); Hard → E − 0.15, I' = max(I + 1, 1.2 I); Good → I' = max(I + 1, E I); Easy → E + 0.15, I' = max(I + 1, 1.3 E I),
     with the ease before the change. Reviewed before it was due (e.g. "Review this topic now"): the days actually elapsed
     replace I for the growth, and a correct answer never shrinks the interval. Whole days; from 3 days up a deterministic ±5%
     spread (a hash of the id and the repetition count) keeps reviews from bunching. Capped at the maximum interval (setting,
     default 180 days). Repeated Good answers from new give about 1, 3, 8, 20, 50 days.
   - Exam dates (optional settings: Semester final, Units 1–6; AP exam, every unit): while an exam is more than 3 days away,
     an item of a unit in it is never scheduled past the day before the exam, so everything comes back once just before it.
     The stored interval is the gap actually scheduled.
   - Self-graded items: after "Show answer" the student ticks the points they got; all → Good is suggested, at least half → Hard,
     fewer → Again. Graded automatically: wrong → Again, right → Good ("I guessed" makes it Hard).
   - Memory strength: retention ≈ 0.9^(days since the last review / interval) (an item being relearned counts half);
     a topic's strength is the average over its introduced items: Strong ≥ 85%, Okay 70–85%, Fading < 70% (always as words).
     An item whose first answer of the day was Again on 4 or more days is "tricky".
   - New items enter gradually: at most "new items per day" (default 15) across every session of the day, taken in turn from
     the added topics, the big picture (summary), equations and "why" cards first.
   - A session: due items first, the most overdue relative to their interval first, interleaved so one topic does not come
     twice in a row when that can be avoided, up to the session size (default 20; "Keep going" continues), then new items.

   Saved through Store (database, else this browser, else memory), read lazily the first time the review is opened or a count
   is asked for, never before the app's store has opened. Documents (all { v: 1, … }):
     "recall"      { v, settings, topics: { topicId: { at: day added, src, p: 1 when paused } }, removed: { topicId: day },
                    log: { day: [answers, remembered, new items started] } (400 days at most), used: { topicId: [question ids] },
                    ans: { topicId: [[time in s, 1 right / 0 wrong, seconds spent]] } (the latest 8 answers to lesson quick checks
                    given here, read by the course tracker as practice; practice questions go through App.recordOne instead),
                    gseq (generator seed counter), updated }
     "recall-u<n>" { v, unit, s: { itemId: [due day, interval, ease × 100, repetitions, lapses, last day, phase, fails] }, updated }
                    phase 1 = learning or relearning, 2 = in review. One document per unit keeps each small (about 60 bytes an
                    item; 3,000 items stay far below the platform's size limit).
   A read that fails (Store.load answers sure: false with nothing) marks the review "not loaded": nothing is saved, the
   dashboard offers Try again, so saved review data is never replaced by an empty state. A document whose v is above VERSION
   (saved by a newer version of the page) is neither normalised nor saved over: the review asks for a reload.

   Routes (App.Recall.parseRoute turns the address into a view and its argument; view names 'review' and 'recap'):
     #review               review {}                  the dashboard
     #review-u<unit>       review { unit }            the dashboard, scrolled to that unit's memory card
     #review-go            review { go: true }        a session (resumes the one in progress during this visit)
     #review-go-u<unit>    review { go, unit }        a session on one unit's due and new items
     #review-go-<topic>    review { go, topic, early } "Review this topic now": every item of the topic, early reviews included
     #review-<topic>       review { topic }           the topic page
     #recap-<topic>        recap { topic }            the two-minute recap of the lesson (printable)
   An id the bank does not have gives arg.unknown. Styles are in recall.css (class prefix rv-; never the class "topic").

   Wiring with the rest of the app: learn.js calls autoAdd when a lesson is finished (and says so); track.js sets learnedSource and
   calls autoAdd for topics it newly counts as learned, and reads answers() as practice evidence; every practice answer reaches
   noteAnswer through the app's 'record' and 'finish' events (below the routes). Other tabs show memory with memSlot / unitMemSlot
   + fillMemory, the home page shows homeCard(), and the header's "Daily review" link carries the due count (paintNav). The app's
   Reset progress keeps the review unless the student ticks "also erase" (then clearAll); either way the quick-check answers kept for
   the tracker (ans) are erased with the other practice answers. backup.js saves and restores its documents. */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI && UI.h, Fig = g.Fig, Store = g.Store, Rich = g.Rich
  var App = g.App = g.App || {}
  App.views = App.views || {}

  // =====================================================================================================================
  // core: no DOM, no storage (App.Recall.core)
  // =====================================================================================================================
  var DAY_MS = 86400000, DAY_START = 4
  var EASE0 = 250, EASE_MIN = 130, EASE_MAX = 300
  var EXAMS = [{ key: 'semester', label: 'Semester final', units: [1, 2, 3, 4, 5, 6], unitsText: 'Units 1–6' }, { key: 'ap', label: 'AP exam', units: [1, 2, 3, 4, 5, 6, 7, 8, 9], unitsText: 'every unit' }]
  var DEFAULTS = { newPerDay: 15, sessionSize: 20, maxIvl: 180, auto: true, bankQs: true, exams: { semester: '', ap: '' } }
  var LOG_DAYS = 400, USED_CAP = 10, TRICKY = 4
  // Answers to auto-graded lesson quick checks kept per topic for the course tracker (track.js counts them as practice): the latest 8,
  // the same window the tracker decides on. Practice questions are not kept here: App.recordOne already records them with the others.
  var ANS_CAP = 8
  // The format of the saved documents. A document with a higher number was written by a newer version of this page: this one
  // neither reads nor saves it (it could only drop what it does not understand), and asks for a reload instead.
  var VERSION = 1
  var KIND = { summary: 'Big picture', eq: 'Equation', setup: 'Set it up', term: 'Key term', example: 'Worked example', mistake: 'Common mistake', check: 'Quick check',
    recall: 'Recall', why: 'Why', apply: 'Apply', picture: 'Picture', connect: 'Connect', question: 'Practice question' }
  var KIND_PLURAL = { summary: 'Big picture', eq: 'Equations', setup: 'Equation setups', term: 'Key terms', example: 'Worked examples', mistake: 'Common mistakes', check: 'Quick checks',
    recall: 'Recall cards', why: '“Why” cards', apply: 'Apply cards', picture: 'Picture cards', connect: 'Connect cards', question: 'Practice question' }
  // The order new items are introduced in within a topic: the big picture, equations and the reasons first.
  var PRI = { summary: 0, eq: 1, why: 2, recall: 3, picture: 4, connect: 5, term: 6, setup: 7, apply: 8, example: 9, mistake: 10, check: 11, question: 12 }
  var KIND_ORDER = ['summary', 'eq', 'why', 'recall', 'picture', 'connect', 'term', 'setup', 'apply', 'example', 'mistake', 'check', 'question']
  // Rough seconds per item, for the "about M min" estimate.
  var SECS = { check: 40, question: 90, example: 100, setup: 60, summary: 60, eq: 40, apply: 60 }

  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x) }
  function arr(x) { return Array.isArray(x) ? x : [] }
  function int(x, d) { x = Math.round(+x); return isFinite(x) ? x : d }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)) }
  function plain(src) { return Rich && Rich.plain ? Rich.plain(src) : String(src == null ? '' : src).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }
  function fnv(str) { var x = 2166136261; for (var i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619) } return x >>> 0 }
  /** A short hash of an item's key text: six base-36 characters, the same for the same text (spaces and case ignored). */
  function keyHash(text) { var s = plain(text).toLowerCase().replace(/\s+/g, ' '); return ('00000' + fnv(s).toString(36)).slice(-6) }

  // ---------- days (a day starts at 4:00 local time) ----------
  /** The day number of a moment: days since 1970-01-01 of the local calendar date, where 0:00–3:59 belongs to the day before. */
  function dayOf(ms) {
    var d = new Date(ms), n = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS)
    return d.getHours() < DAY_START ? n - 1 : n
  }
  /** The moment (ms) a day starts: 4:00 local time on that date. */
  function dayStart(day) { var u = new Date(day * DAY_MS); return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), DAY_START).getTime() }
  /** 'YYYY-MM-DD' (an <input type=date> value) → day number, or null. */
  function dayFromISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''))
    if (!m) return null
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3])
    return isFinite(t) ? Math.round(t / DAY_MS) : null
  }
  function isoOfDay(day) { var u = new Date(day * DAY_MS); function p(n) { return (n < 10 ? '0' : '') + n } return u.getUTCFullYear() + '-' + p(u.getUTCMonth() + 1) + '-' + p(u.getUTCDate()) }

  // ---------- topics and units ----------
  function unitOfTopic(t) { var m = /^(\d+)\./.exec(String(t || '')); return m ? +m[1] : 0 }
  /** The unit an item id belongs to (every id carries its topic code, e.g. L:7.4:…, Q:7.4, R:r7.4-2), or 0. */
  function unitOfId(id) { var m = /(\d+)\.\d+/.exec(String(id || '')); return m ? +m[1] : 0 }

  // ---------- review items ----------
  var CARD_TYPES = { recall: 1, why: 1, apply: 1, picture: 1, connect: 1 }
  function mk(id, src, topic, kind, data, extra) {
    var it = { id: id, src: src, topic: topic, unit: unitOfTopic(topic), kind: kind, auto: kind === 'check' || kind === 'question', pri: PRI[kind] === undefined ? 6 : PRI[kind], data: data }
    if (extra) for (var k in extra) it[k] = extra[k]
    return it
  }
  /** Review items of one lesson (docs/LESSON_GUIDE.md section 4). Missing parts are skipped; two items with the same key text
      in one lesson get -2, -3 … so their ids stay unique. */
  function deriveLesson(topic, lesson) {
    var out = [], seen = {}
    if (!isObj(lesson)) return out
    function lid(kind, key) { var t = keyHash(key), k = kind + ':' + t; seen[k] = (seen[k] || 0) + 1; return 'L:' + topic + ':' + kind + ':' + (seen[k] > 1 ? t + '-' + seen[k] : t) }
    var sum = arr(lesson.summary).filter(function (s) { return typeof s === 'string' && s })
    if (sum.length) out.push(mk('L:' + topic + ':summary', 'L', topic, 'summary', { points: sum }))
    arr(lesson.equations).forEach(function (e) {
      if (!isObj(e) || !e.eq) return
      out.push(mk(lid('eq', e.name || e.eq), 'L', topic, 'eq', e))
      arr(e.setups).forEach(function (su) {
        if (!isObj(su) || !su.situation) return
        out.push(mk(lid('setup', (e.name || e.eq) + ' ' + su.situation), 'L', topic, 'setup', su, { eq: e }))
      })
    })
    arr(lesson.terms).forEach(function (t) { if (isObj(t) && t.term && t.def) out.push(mk(lid('term', t.term), 'L', topic, 'term', t)) })
    arr(lesson.examples).forEach(function (x) { if (isObj(x) && x.problem && (arr(x.steps).length || x.answer)) out.push(mk(lid('example', x.title || x.problem), 'L', topic, 'example', x)) })
    arr(lesson.mistakes).forEach(function (x) { if (isObj(x) && x.wrong && x.right) out.push(mk(lid('mistake', x.wrong), 'L', topic, 'mistake', x)) })
    arr(lesson.checks).forEach(function (c) {
      if (!isObj(c) || !c.q || arr(c.choices).length < 2 || typeof c.answer !== 'number' || !arr(c.choices)[c.answer]) return
      out.push(mk(lid('check', c.q), 'L', topic, 'check', c))
    })
    return out
  }
  /** Review items of hand-written recall cards (docs/RECALL_GUIDE.md). Cards without an id, a prompt or an answer are skipped. */
  function deriveCards(cards) {
    var out = [], seen = {}
    arr(cards).forEach(function (c) {
      if (!isObj(c) || !c.id || !c.topic || !c.q || !c.a || seen[c.id]) return
      seen[c.id] = 1
      out.push(mk('R:' + c.id, 'R', c.topic, CARD_TYPES[c.type] ? c.type : 'recall', c))
    })
    return out
  }
  /** Every review item of a topic, in introduction order. hasQuestion: the topic can draw a practice question. */
  function deriveTopic(topic, lesson, cards, hasQuestion) {
    var items = deriveLesson(topic, lesson).concat(deriveCards(arr(cards).filter(function (c) { return isObj(c) && c.topic === topic })))
    if (hasQuestion) items.push(mk('Q:' + topic, 'Q', topic, 'question', null))
    items.forEach(function (it, i) { it.n = i })
    return items.sort(function (a, b) { return a.pri - b.pri || a.n - b.n })
  }

  // ---------- the item index (data/recall.json "items", written by tools/build.mjs with this same code) ----------
  var LESSON_KINDS = { summary: 1, eq: 1, setup: 1, term: 1, example: 1, mistake: 1, check: 1 }
  /** A topic's items in the index's compact form, in introduction order, without the practice question: "summary", "eq:<hash>", …
      for lesson items (the id is L:<topic>:<that>), "<card type>:<card id>" for recall cards (the id is R:<card id>). Lesson kinds
      and card types never share a name, so the kind tells the source. */
  function indexTopic(topic, lesson, cards) {
    var pre = 'L:' + topic + ':'
    return deriveTopic(topic, lesson, cards, false).map(function (it) { return it.src === 'R' ? it.kind + ':' + it.id.slice(2) : it.id.slice(pre.length) })
  }
  /** A topic's items from its index entry: the ids, kinds and order deriveTopic gives, without their content (stub: true; the unit's
      files are read before an item is shown). Entries of a kind this version does not know are skipped. */
  function itemsFromIndex(topic, list, hasQuestion) {
    var items = []
    arr(list).forEach(function (e) {
      if (typeof e !== 'string' || !e) return
      var k = e.indexOf(':'), kind = k < 0 ? e : e.slice(0, k)
      if (CARD_TYPES[kind]) { if (k > 0 && e.length > k + 1) items.push(mk('R:' + e.slice(k + 1), 'R', topic, kind, null, { stub: true })) }
      else if (LESSON_KINDS[kind]) items.push(mk('L:' + topic + ':' + e, 'L', topic, kind, null, { stub: true }))
    })
    if (hasQuestion) items.push(mk('Q:' + topic, 'Q', topic, 'question', null))
    items.forEach(function (it, i) { it.n = i })
    return items
  }

  // ---------- item states ----------
  // [due day, interval days, ease × 100, repetitions, lapses, last day, phase (1 learning, 2 review), fails]
  var DUE = 0, IVL = 1, EASE = 2, REPS = 3, LAPSES = 4, LAST = 5, PHASE = 6, FAILS = 7
  function normState(s) {
    if (!Array.isArray(s) || s.length < 7) return null
    var o = []
    for (var i = 0; i < 8; i++) o.push(int(s[i], i === EASE ? EASE0 : 0))
    o[EASE] = clamp(o[EASE], EASE_MIN, EASE_MAX)
    o[IVL] = Math.max(0, o[IVL]); o[PHASE] = o[PHASE] === 2 ? 2 : 1
    return o
  }
  /** ±5% from three days up, the same for the same (id, repetition count). */
  function spread(raw, id, reps) {
    if (raw < 3) return Math.round(raw)
    var f = 0.95 + (fnv(String(id) + '|' + reps) % 1000) / 1000 * 0.1
    return Math.round(raw * f)
  }
  /** The exams of the settings as [{ day, units }]. */
  function examList(settings) {
    var ex = (settings && settings.exams) || {}, out = []
    EXAMS.forEach(function (e) { var d = dayFromISO(ex[e.key]); if (d !== null) out.push({ key: e.key, day: d, units: e.units }) })
    return out
  }
  /** A due day moved to the day before an exam of the item's unit when that exam is more than 3 days away and the due day is later. */
  function examCap(due, today, unit, exams) {
    arr(exams).forEach(function (e) { if (e.day - today > 3 && e.units.indexOf(unit) >= 0 && due > e.day - 1) due = e.day - 1 })
    return due
  }
  /** The state after a grade. st: the current state (null for a new item); o: { id, unit, maxIvl, exams }. Returns a new array. */
  function schedule(st, grade, today, o) {
    o = o || {}
    var s = st ? normState(st) : [today, 0, EASE0, 0, 0, today, 1, 0], wasNew = !st
    var phase = wasNew ? 0 : s[PHASE], ease = s[EASE], ivl = s[IVL], last = s[LAST], firstToday = wasNew || last !== today, days
    var maxIvl = Math.max(1, int(o.maxIvl, DEFAULTS.maxIvl))
    if (grade === 1) {
      if (firstToday) s[FAILS]++
      if (phase === 2) { s[LAPSES]++; s[EASE] = clamp(ease - 20, EASE_MIN, EASE_MAX) }
      s[PHASE] = 1; s[IVL] = 0; s[DUE] = today; s[LAST] = today
      return s
    }
    s[REPS]++
    if (phase !== 2) days = grade === 4 ? 4 : 1
    else {
      var early = today < s[DUE], base = early ? Math.max(0, today - last) : ivl, raw
      if (grade === 2) { raw = Math.max(base + 1, base * 1.2); s[EASE] = clamp(ease - 15, EASE_MIN, EASE_MAX) }
      else if (grade === 3) raw = Math.max(base + 1, base * ease / 100)
      else { raw = Math.max(base + 1, base * ease / 100 * 1.3); s[EASE] = clamp(ease + 15, EASE_MIN, EASE_MAX) }
      days = Math.max(spread(raw, o.id || '', s[REPS]), early ? ivl : base + 1)
      if (grade === 4) days = Math.max(days, schedule(st, 3, today, { id: o.id, unit: o.unit, maxIvl: 3650 })[IVL] + 1) // Easy always waits longer than Good
    }
    days = Math.min(days, maxIvl)
    var due = examCap(today + days, today, o.unit || unitOfId(o.id), o.exams)
    s[DUE] = due; s[IVL] = Math.max(1, due - today); s[LAST] = today; s[PHASE] = 2
    return s
  }
  /** Days until the next review for each grade 1–4 (0 for Again: it comes back in this session). */
  function preview(st, today, o) { return [1, 2, 3, 4].map(function (gr) { return gr === 1 ? 0 : schedule(st, gr, today, o)[DUE] - today }) }
  /** "In a few cards", "1 day", "12 days", "about 2 months", "about 1 year". */
  function fmtIvl(days) {
    if (!days) return 'In a few cards'
    if (days < 60) return days + (days === 1 ? ' day' : ' days')
    if (days < 365 && Math.round(days / 30.4) < 12) return 'about ' + Math.round(days / 30.4) + ' months'
    var y = Math.round(days / 365 * 2) / 2
    return 'about ' + y + (y === 1 ? ' year' : ' years')
  }
  /** Estimated chance of remembering now. */
  function retention(st, today) {
    if (!st) return null
    var r = Math.pow(0.9, Math.max(0, today - st[LAST]) / Math.max(1, st[IVL]))
    return st[PHASE] === 1 ? r / 2 : r
  }
  function strengthLabel(v) { return v === null || v === undefined ? null : v >= 0.85 ? 'Strong' : v >= 0.7 ? 'Okay' : 'Fading' }
  /** { value (0–1 or null), label, introduced } for a list of items and their states. */
  function strength(items, states, today) {
    var sum = 0, n = 0
    arr(items).forEach(function (it) { var s = states[it.id]; if (s) { sum += retention(s, today); n++ } })
    var v = n ? sum / n : null
    return { value: v, label: strengthLabel(v), introduced: n }
  }
  function isTricky(st) { return !!st && st[FAILS] >= TRICKY }
  /** The grade suggested from ticked points: all → Good (3), at least half → Hard (2), fewer → Again (1); null without points. */
  function suggestGrade(got, total) { if (!total) return null; return got >= total ? 3 : got * 2 >= total ? 2 : 1 }
  function autoGrade(correct, guessed) { return correct ? (guessed ? 2 : 3) : 1 }

  // ---------- sessions ----------
  /** Items due on or before today (introduced ones only), most overdue relative to their interval first. */
  function dueItems(items, states, today) {
    return arr(items).filter(function (it) { var s = states[it.id]; return s && s[DUE] <= today }).sort(function (a, b) {
      var sa = states[a.id], sb = states[b.id], ra = (today - sa[DUE]) / Math.max(1, sa[IVL]), rb = (today - sb[DUE]) / Math.max(1, sb[IVL])
      return rb - ra || sa[DUE] - sb[DUE] || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    })
  }
  /** The same items reordered so that the same topic does not come twice in a row when another can come between. */
  function interleave(list) {
    var rest = list.slice(), out = [], last = null
    while (rest.length) {
      var i = 0
      while (i < rest.length && rest[i].topic === last) i++
      if (i === rest.length) i = 0
      var it = rest.splice(i, 1)[0]
      out.push(it); last = it.topic
    }
    return out
  }
  /** Up to n items not introduced yet, taken in turn from the topics (in the order given), each topic in introduction order. */
  function pickNew(topicItems, states, n) {
    var queues = topicItems.map(function (l) { return arr(l).filter(function (it) { return !states[it.id] }) }), out = []
    while (out.length < n) {
      var took = false
      for (var i = 0; i < queues.length && out.length < n; i++) if (queues[i].length) { out.push(queues[i].shift()); took = true }
      if (!took) break
    }
    return out
  }
  /** The items of a session. o: { topics: [[items of a topic], …] in the order added, states, today, size, newLeft (new items still allowed today), early (review every item of these topics now) }. */
  function buildSession(o) {
    var all = [], size = Math.max(1, int(o.size, DEFAULTS.sessionSize)), states = o.states
    o.topics.forEach(function (l) { all = all.concat(l) })
    var due
    if (o.early) { // every introduced item of the scope, due first, then the soonest due
      due = all.filter(function (it) { return states[it.id] }).sort(function (a, b) { return states[a.id][DUE] - states[b.id][DUE] || (a.id < b.id ? -1 : 1) })
      var d0 = dueItems(due, states, o.today)
      due = d0.concat(due.filter(function (it) { return d0.indexOf(it) < 0 }))
    } else due = dueItems(all, states, o.today)
    var picked = interleave(due.slice(0, size))
    var room = size - picked.length, nNew = o.early ? room : Math.min(room, Math.max(0, int(o.newLeft, 0)))
    var fresh = nNew > 0 ? pickNew(o.topics, states, nNew) : []
    return picked.concat(interleave(fresh))
  }
  /** How many cards later an item graded Again comes back: 3, 4 or 5 (from its id and how often it was seen). */
  function againGap(id, n) { return 3 + fnv(String(id) + '#' + (n || 0)) % 3 }
  function estimateMinutes(items) {
    var s = 0
    arr(items).forEach(function (it) { s += SECS[it.kind] || 25 })
    return Math.max(1, Math.round(s / 60))
  }

  // ---------- the practice question of a topic ----------
  /** Chooses the next practice question. ctx: { gens: [generator ids], bank: [{ id, last: day answered or -1 }], used: [ids recently
      drawn for this topic, oldest first], includeBank, seed }. Generators and bank questions take turns; a bank question not drawn
      recently and answered longest ago (never first) is preferred. Returns { kind: 'gen', gen, id } | { kind: 'bank', id } | null. */
  function pickQuestion(ctx) {
    var gens = arr(ctx.gens), bank = ctx.includeBank === false ? [] : arr(ctx.bank), used = arr(ctx.used)
    if (!gens.length && !bank.length) return null
    var lastUsed = used[used.length - 1], lastGen = typeof lastUsed === 'string' && lastUsed.indexOf('g.') === 0
    if (gens.length && (!bank.length || !lastGen)) {
      var pos = {}
      used.forEach(function (u, i) { var m = /^g\.([^.]+)/.exec(u); if (m) pos[m[1]] = i })
      var gen = gens.slice().sort(function (a, b) { return (pos[a] === undefined ? -1 : pos[a]) - (pos[b] === undefined ? -1 : pos[b]) || gens.indexOf(a) - gens.indexOf(b) })[0]
      return { kind: 'gen', gen: gen, id: 'g.' + gen + '.' + (int(ctx.seed, 1) >>> 0) }
    }
    var fresh = bank.filter(function (q) { return used.indexOf(q.id) < 0 })
    if (!fresh.length) fresh = bank.slice()
    var salt = int(ctx.seed, 0)
    fresh.sort(function (a, b) { return (a.last === undefined ? -1 : a.last) - (b.last === undefined ? -1 : b.last) || (fnv(a.id + salt) - fnv(b.id + salt)) })
    return { kind: 'bank', id: fresh[0].id }
  }
  /** The per-topic list of drawn question ids after drawing one more (oldest dropped). */
  function noteUsed(list, id) { var l = arr(list).filter(function (x) { return x !== id }); l.push(id); return l.slice(-USED_CAP) }

  // ---------- the daily log, streak, forecast ----------
  function streak(log, today) {
    var d = log[today] && log[today][0] > 0 ? today : today - 1, n = 0
    while (log[d] && log[d][0] > 0) { n++; d-- }
    return n
  }
  function lastDays(log, today, n) { var t = 0; for (var d = today - n + 1; d <= today; d++) if (log[d]) t += log[d][0]; return t }
  /** Due counts for the next n days (today first; overdue items count today). */
  function forecast(items, states, today, n) {
    var out = []
    for (var i = 0; i < n; i++) out.push(0)
    arr(items).forEach(function (it) { var s = states[it.id]; if (!s) return; var k = Math.max(0, s[DUE] - today); if (k < n) out[k]++ })
    return out
  }
  function trimLog(log, today) { Object.keys(log).forEach(function (d) { if (+d < today - LOG_DAYS) delete log[d] }) }

  // ---------- documents ----------
  function normSettings(s) {
    s = isObj(s) ? s : {}
    var ex = isObj(s.exams) ? s.exams : {}
    return { newPerDay: clamp(int(s.newPerDay, DEFAULTS.newPerDay), 0, 100), sessionSize: clamp(int(s.sessionSize, DEFAULTS.sessionSize), 5, 200),
      maxIvl: clamp(int(s.maxIvl, DEFAULTS.maxIvl), 7, 3650), auto: s.auto === undefined ? DEFAULTS.auto : !!s.auto, bankQs: s.bankQs === undefined ? DEFAULTS.bankQs : !!s.bankQs,
      exams: { semester: dayFromISO(ex.semester) !== null ? ex.semester : '', ap: dayFromISO(ex.ap) !== null ? ex.ap : '' } }
  }
  function emptyMain() { return { v: VERSION, settings: normSettings(null), topics: {}, removed: {}, log: {}, used: {}, ans: {}, gseq: 1, updated: 0 } }
  /** Repairs the main document (anything damaged becomes empty; topic entries and log days that are not well formed are dropped). */
  function normMain(d) {
    if (!isObj(d)) d = emptyMain()
    d.v = VERSION
    d.settings = normSettings(d.settings)
    var tp = isObj(d.topics) ? d.topics : {}
    d.topics = {}
    Object.keys(tp).forEach(function (t) { var e = tp[t]; if (unitOfTopic(t) && isObj(e)) { d.topics[t] = { at: int(e.at, 0), src: typeof e.src === 'string' ? e.src.slice(0, 12) : 'manual' }; if (e.p) d.topics[t].p = 1 } })
    var rm = isObj(d.removed) ? d.removed : {}
    d.removed = {}
    Object.keys(rm).forEach(function (t) { if (unitOfTopic(t) && !d.topics[t]) d.removed[t] = int(rm[t], 0) })
    var lg = isObj(d.log) ? d.log : {}
    d.log = {}
    Object.keys(lg).forEach(function (k) { var e = lg[k]; if (/^\d+$/.test(k) && Array.isArray(e)) d.log[k] = [Math.max(0, int(e[0], 0)), Math.max(0, int(e[1], 0)), Math.max(0, int(e[2], 0))] })
    var us = isObj(d.used) ? d.used : {}
    d.used = {}
    Object.keys(us).forEach(function (t) { var l = arr(us[t]).filter(function (x) { return typeof x === 'string' }).slice(-USED_CAP); if (l.length) d.used[t] = l })
    d.ans = normAns(d.ans)
    d.gseq = Math.max(1, int(d.gseq, 1))
    d.updated = +d.updated || 0
    return d
  }
  /** Review answers kept for the tracker: { topicId: [[time in seconds, 1 right / 0 wrong, seconds spent], …] }, oldest first, at most ANS_CAP. */
  function normAns(a) {
    var out = {}
    if (!isObj(a)) return out
    Object.keys(a).forEach(function (t) {
      if (!unitOfTopic(t)) return
      var l = arr(a[t]).filter(function (x) { return Array.isArray(x) && int(x[0], 0) > 0 }).map(function (x) { return [int(x[0], 0), x[1] ? 1 : 0, clamp(int(x[2], 0), 0, 3600)] })
      l.sort(function (x, y) { return x[0] - y[0] })
      if (l.length) out[t] = l.slice(-ANS_CAP)
    })
    return out
  }
  function normUnit(d, unit) {
    var s = isObj(d) && isObj(d.s) ? d.s : {}, out = {}
    Object.keys(s).forEach(function (id) { var st = normState(s[id]); if (st) out[id] = st })
    return { v: VERSION, unit: unit, s: out, updated: isObj(d) ? +d.updated || 0 : 0 }
  }
  /** True for a document saved by a newer version of the page (its v is above VERSION). */
  function isNewer(d) { return isObj(d) && typeof d.v === 'number' && d.v > VERSION }
  /** Combines a stored document with one kept in this browser by a visit that could not reach the database (Store's merge).
      A document from a newer version of the page is returned untouched (normalising it here would drop what it adds). */
  function mergeDocs(name, stored, local) {
    if (!stored) return local
    if (!local) return stored
    if (isNewer(stored)) return stored
    if (isNewer(local)) return local
    var m = /^recall-u(\d+)$/.exec(name)
    if (m) { // per item, the state answered later (more repetitions on the same day)
      var a = normUnit(stored, +m[1]), b = normUnit(local, +m[1])
      Object.keys(b.s).forEach(function (id) { var x = a.s[id], y = b.s[id]; if (!x || y[LAST] > x[LAST] || (y[LAST] === x[LAST] && y[REPS] + y[FAILS] > x[REPS] + x[FAILS])) a.s[id] = y })
      a.updated = Math.max(a.updated, b.updated)
      return a
    }
    var p = normMain(stored), q = normMain(local), newer = q.updated > p.updated ? q : p, older = newer === p ? q : p
    Object.keys(older.topics).forEach(function (t) { if (!newer.topics[t] && !newer.removed[t]) newer.topics[t] = older.topics[t] })
    Object.keys(older.log).forEach(function (d) { var x = newer.log[d], y = older.log[d]; newer.log[d] = x ? [Math.max(x[0], y[0]), Math.max(x[1], y[1]), Math.max(x[2], y[2])] : y })
    Object.keys(older.used).forEach(function (t) { if (!newer.used[t]) newer.used[t] = older.used[t] })
    Object.keys(older.ans).forEach(function (t) { // review answers: both sides, each once, in time order
      var seen = {}, l = arr(newer.ans[t]).concat(older.ans[t]).filter(function (x) { var k = x[0] + ':' + x[1]; if (seen[k]) return false; seen[k] = 1; return true })
      newer.ans[t] = l.sort(function (x, y) { return x[0] - y[0] }).slice(-ANS_CAP)
    })
    newer.gseq = Math.max(p.gseq, q.gseq)
    return newer
  }
  /** Splits a flat { id: state } map into one unit document per unit: { unit: doc }. ids without a unit go to unit 0 (never saved). */
  function splitUnits(states, home) {
    var out = {}
    Object.keys(states).forEach(function (id) {
      var u = (home && home[id]) || unitOfId(id)
      if (!out[u]) out[u] = { v: VERSION, unit: u, s: {}, updated: 0 }
      out[u].s[id] = states[id]
    })
    return out
  }

  var core = { DAY_START: DAY_START, DEFAULTS: DEFAULTS, EXAMS: EXAMS, KIND: KIND, PRI: PRI, TRICKY: TRICKY, USED_CAP: USED_CAP,
    keyHash: keyHash, hash: fnv, dayOf: dayOf, dayStart: dayStart, dayFromISO: dayFromISO, isoOfDay: isoOfDay, unitOfTopic: unitOfTopic, unitOfId: unitOfId,
    deriveLesson: deriveLesson, deriveCards: deriveCards, deriveTopic: deriveTopic, indexTopic: indexTopic, itemsFromIndex: itemsFromIndex, normState: normState, spread: spread, examList: examList, examCap: examCap,
    schedule: schedule, preview: preview, fmtIvl: fmtIvl, retention: retention, strength: strength, strengthLabel: strengthLabel, isTricky: isTricky,
    suggestGrade: suggestGrade, autoGrade: autoGrade, dueItems: dueItems, interleave: interleave, pickNew: pickNew, buildSession: buildSession, againGap: againGap,
    estimateMinutes: estimateMinutes, pickQuestion: pickQuestion, noteUsed: noteUsed, streak: streak, lastDays: lastDays, forecast: forecast, trimLog: trimLog,
    normSettings: normSettings, emptyMain: emptyMain, normMain: normMain, normAns: normAns, ANS_CAP: ANS_CAP, normUnit: normUnit, mergeDocs: mergeDocs, splitUnits: splitUnits, isNewer: isNewer, VERSION: VERSION,
    IDX: { DUE: DUE, IVL: IVL, EASE: EASE, REPS: REPS, LAPSES: LAPSES, LAST: LAST, PHASE: PHASE, FAILS: FAILS } }

  // =====================================================================================================================
  // runtime: loading, saving, items of the added topics (no DOM)
  // =====================================================================================================================
  var MAIN = 'recall', UNITS = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  function emptyData() { return { lidx: null, lidxP: null, ridx: null, ridxP: null, lessons: {}, cards: {}, lessP: {}, cardP: {}, lfail: {}, cfail: {} } }
  var R = { main: null, states: {}, home: {}, loaded: false, failed: false /* or 'newer' */, loadP: null,
    data: emptyData(), items: {}, known: null, session: null }
  var clock = function () { return Date.now() }
  function now() { return clock() }
  function today() { return dayOf(now()) }
  function B() { return App.S && App.S.B ? App.S.B : null }
  function unitDoc(u) { return 'recall-u' + u }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms) }) }
  function getJson(name) {
    if (typeof g.fetch !== 'function') return Promise.reject(new Error('no fetch'))
    return g.fetch('data/' + name + '.json').then(function (r) { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json() })
  }
  /** Waits until the app's store has opened (nothing can be read for certain before; at most about 20 s). */
  function storeReady(n) {
    n = n || 0
    if (!Store || typeof Store.mode !== 'function' || Store.mode() !== 'loading' || n > 100) return Promise.resolve()
    return wait(200).then(function () { return storeReady(n + 1) })
  }
  /** Reads the review documents once per visit. Resolves true when loaded, false when a read failed (nothing is saved then). */
  function loadDocs() {
    if (R.loaded) return Promise.resolve(true)
    if (R.loadP) return R.loadP
    R.loadP = storeReady().then(function () {
      var names = [MAIN].concat(UNITS.map(unitDoc))
      return Promise.all(names.map(function (n) { return Store.load(n, { merge: mergeDocs }) }))
    }).then(function (res) {
      R.loadP = null
      // a document that could not be read for certain and has no copy here may hold real progress: load nothing, save nothing
      if (res.some(function (r) { return !r || (!r.sure && (r.value === null || r.value === undefined)) })) { R.failed = true; return false }
      // saved by a newer version of the page (another tab or device already updated): read nothing, save nothing
      if (res.some(function (r) { return isNewer(r.value) })) { R.failed = 'newer'; return false }
      R.main = normMain(res[0].value)
      R.states = {}; R.home = {}
      res.slice(1).forEach(function (r, i) {
        var u = UNITS[i], d = normUnit(r.value, u)
        Object.keys(d.s).forEach(function (id) { R.states[id] = d.s[id]; R.home[id] = u })
      })
      R.failed = false; R.loaded = true
      return true
    }, function () { R.loadP = null; R.failed = true; return false })
    return R.loadP
  }
  /** The review index data/recall.json (recall cards per topic and, from tools/build.mjs, the topics that have a lesson and every
      topic's item ids: "items", see itemsFromIndex) and, only when it does not list the lessons (an older build, or it could not be
      read), the lesson index data/lessons.json. Each is read once; a failed read counts as empty and is tried again next time. */
  function loadIndexes() {
    var D = R.data
    if (!D.ridx && !D.ridxP) D.ridxP = getJson('recall').then(function (d) { D.ridx = isObj(d) ? d : { units: [], topics: {} }; D.ridxP = null; R.items = {}; R.known = null }, function () { D.ridxP = null })
    return Promise.resolve(D.ridxP).then(function () {
      if (D.ridx && Array.isArray(D.ridx.lessons)) return null
      if (!D.lidx && !D.lidxP) D.lidxP = getJson('lessons').then(function (d) { D.lidx = d && Array.isArray(d.lessons) ? d : { lessons: [] }; D.lidxP = null }, function () { D.lidxP = null })
      return D.lidxP
    })
  }
  /** The build's item index ({ topic: [compact items] }), or null (an older build, or data/recall.json not read). */
  function itemIndex() { var ri = R.data.ridx; return ri && isObj(ri.items) ? ri.items : null }
  function lessonUnits() {
    var o = {}, ri = R.data.ridx
    if (ri && Array.isArray(ri.lessons)) ri.lessons.forEach(function (t) { if (unitOfTopic(t)) o[unitOfTopic(t)] = 1 })
    else arr(R.data.lidx && R.data.lidx.lessons).forEach(function (l) { if (isObj(l)) o[+l.unit || unitOfTopic(l.topic)] = 1 })
    return o
  }
  function hasLessonIndexed(t) { var ri = R.data.ridx; return ri && Array.isArray(ri.lessons) ? ri.lessons.indexOf(t) >= 0 : arr(R.data.lidx && R.data.lidx.lessons).some(function (l) { return isObj(l) && l.topic === t }) }
  /** True when the topic has a lesson (loaded, or listed by an index). */
  function hasLesson(t) { return !!lessonOf(t) || hasLessonIndexed(t) }
  function cardUnits() { var o = {}, ri = R.data.ridx; arr(ri && ri.units).forEach(function (u) { o[+(isObj(u) ? u.unit : u)] = 1 }); if (ri && isObj(ri.topics)) Object.keys(ri.topics).forEach(function (t) { if (ri.topics[t] > 0) o[unitOfTopic(t)] = 1 }); return o }
  /** A unit's full lesson file through the app's shared cache (App.lessonUnit, read once per page load for every tab), else directly. */
  function lessonFile(u) { return typeof App.lessonUnit === 'function' ? App.lessonUnit(u) : getJson('lessons-u' + u) }
  function dropItems(u) { Object.keys(R.items).forEach(function (t) { if (unitOfTopic(t) === u) delete R.items[t] }) }
  /** Loads one unit's full lessons (once; a unit without lessons has none; a failed read is tried again next time). */
  function loadLessons(u) {
    var D = R.data
    if (D.lessons[u]) return Promise.resolve()
    if (D.lessP[u]) return D.lessP[u]
    D.lessP[u] = loadIndexes().then(function () {
      // neither index could be read just now: whether the unit has lessons is unknown, so this counts as a failed read (tried again)
      if (!(D.ridx && Array.isArray(D.ridx.lessons)) && !D.lidx) { D.lfail[u] = 1; return null }
      if (!lessonUnits()[u]) { D.lessons[u] = {}; return null }
      return lessonFile(u).then(function (list) { var m = {}; arr(list).forEach(function (l) { if (isObj(l) && l.topic) m[l.topic] = l }); D.lessons[u] = m; delete D.lfail[u] }, function () { D.lfail[u] = 1 })
    }).then(function () { delete D.lessP[u]; dropItems(u) })
    return D.lessP[u]
  }
  /** Loads one unit's recall cards (once; a unit without cards has none; a failed read is tried again next time). */
  function loadCards(u) {
    var D = R.data
    if (D.cards[u]) return Promise.resolve()
    if (D.cardP[u]) return D.cardP[u]
    D.cardP[u] = loadIndexes().then(function () {
      // data/recall.json could not be read just now: whether the unit has cards is unknown, so this counts as a failed read (tried again)
      if (!D.ridx) { D.cfail[u] = 1; return null }
      if (!cardUnits()[u]) { D.cards[u] = []; return null }
      return getJson('recall-u' + u).then(function (f) { D.cards[u] = Array.isArray(f) ? f : arr(f && f.cards); delete D.cfail[u] }, function () { D.cfail[u] = 1 })
    }).then(function () { delete D.cardP[u]; dropItems(u) })
    return D.cardP[u]
  }
  /** Loads one unit's lessons and recall cards: needed to show its items (a session, a topic page), not to count them. */
  function loadUnitData(u) { return Promise.all([loadLessons(u), loadCards(u)]).then(function () {}) }
  function unitFull(u) { return !!(R.data.lessons[u] && R.data.cards[u]) }
  /** The last read of one of the unit's files failed: its items come from what is loaded, as before the item index. */
  function unitFailed(u) { return !!(R.data.lfail[u] || R.data.cfail[u]) }
  function addedTopics() { return R.main ? Object.keys(R.main.topics).sort(function (a, b) { return R.main.topics[a].at - R.main.topics[b].at || cmpTopic(a, b) }) : [] }
  function cmpTopic(a, b) { var x = a.split('.'), y = b.split('.'); return (+x[0] - +y[0]) || (+x[1] - +y[1]) }
  function activeTopics() { return addedTopics().filter(function (t) { return !R.main.topics[t].p }) }
  /** Every item id the index knows (once per index). */
  function knownIds() {
    var xi = itemIndex()
    if (R.known && R.known.src === xi) return R.known.ids
    var ids = {}
    Object.keys(xi).forEach(function (t) { itemsFromIndex(t, xi[t], false).forEach(function (it) { ids[it.id] = 1 }) })
    R.known = { src: xi, ids: ids }
    return ids
  }
  /** The units whose counts the item index cannot be trusted for, so their files are read (null without an index): a unit with an
      added topic the index does not list, or with a saved item the index does not know that was answered on or after the day the
      index was built (then the index is older than the lesson that item came from). A saved item answered before that day that
      matches nothing is one a lesson edit retired: kept as it is and ignored, as always. Nothing saved is ever changed here. */
  function staleUnits() {
    var xi = itemIndex()
    if (!xi) return null
    var out = {}, added = {}, known = knownIds(), built = int(R.data.ridx.day, 0)
    addedTopics().forEach(function (t) { var u = unitOfTopic(t); added[u] = 1; if (!Array.isArray(xi[t])) out[u] = 1 })
    Object.keys(R.states).forEach(function (id) {
      if (known[id] || id.indexOf('Q:') === 0) return
      var u = R.home[id] || unitOfId(id)
      if (added[u] && !out[u] && R.states[id][LAST] >= built) out[u] = 1
    })
    return Object.keys(out).map(Number).filter(function (u) { return !unitFull(u) })
  }
  /** Everything the counts need: the documents and the review index; a unit's files only when the index cannot account for it
      (staleUnits), or for every unit with an added topic when there is no index (an older build). A unit with an added topic whose
      last read failed is read again (its items come from what is loaded until then), as before the index. Never rejects. */
  function ready() {
    return loadDocs().then(function (ok) {
      if (!ok) return { ok: false }
      return loadIndexes().then(function () {
        var units = staleUnits(), o = {}
        addedTopics().forEach(function (t) { o[unitOfTopic(t)] = 1 })
        if (!units) units = Object.keys(o).map(Number)
        else Object.keys(o).forEach(function (u) { if (unitFailed(+u) && units.indexOf(+u) < 0) units.push(+u) })
        return Promise.all(units.map(loadUnitData))
      }).then(function () { return { ok: true } })
    }).catch(function (e) { if (g.console) console.error(e); return { ok: false } })
  }
  /** The generators and bank questions a topic can draw its practice question from. */
  function questionPool(t) {
    var b = B(), gens = g.Gen && typeof g.Gen.forTopic === 'function' ? g.Gen.forTopic(t).map(function (d) { return d.id }) : []
    var seen = App.S && App.S.state && App.S.state.seen ? App.S.state.seen : {}
    var bank = b && b.byTopic && b.byTopic[t] ? b.byTopic[t].filter(function (q) { return q && !q.set }).map(function (q) { return { id: q.id, last: seen[q.id] ? int(seen[q.id].last, -1) : -1 } }) : []
    return { gens: gens, bank: bank }
  }
  function hasQuestion(t) { var p = questionPool(t); return p.gens.length > 0 || (R.main && R.main.settings.bankQs && p.bank.length > 0) }
  /** The review items of a topic, cached until the data or the bank-question setting changes: derived from the unit's files once
      both are loaded, else from the item index (the same ids, kinds and order, without content: enough to count and schedule), else
      from whatever is loaded (no index, or a read of the unit's files failed). */
  function itemsOf(t) {
    var key = R.main && R.main.settings.bankQs ? 1 : 0, c = R.items[t]
    if (c && c.key === key) return c.items
    var u = unitOfTopic(t), xi = itemIndex(), items
    if (!unitFull(u) && !unitFailed(u) && xi && Array.isArray(xi[t])) items = itemsFromIndex(t, xi[t], hasQuestion(t))
    else items = deriveTopic(t, R.data.lessons[u] ? R.data.lessons[u][t] : null, arr(R.data.cards[u]), hasQuestion(t))
    R.items[t] = { key: key, items: items }
    return items
  }
  function lessonOf(t) { var u = unitOfTopic(t); return R.data.lessons[u] ? R.data.lessons[u][t] || null : null }
  function itemById(id) {
    var t = /^[LQ]:(\d+\.\d+)/.exec(id) || /^R:r?(\d+\.\d+)-/.exec(id), i, list = t && unitOfTopic(t[1]) ? itemsOf(t[1]) : []
    for (i = 0; i < list.length; i++) if (list[i].id === id) return list[i]
    list = [].concat.apply([], activeTopics().map(itemsOf))
    for (i = 0; i < list.length; i++) if (list[i].id === id) return list[i]
    return null
  }
  function schedOpts(it) { return { id: it.id, unit: it.unit, maxIvl: R.main.settings.maxIvl, exams: examList(R.main.settings) } }
  function logToday() { var d = today(), l = R.main.log; return l[d] || (l[d] = [0, 0, 0]) }
  function newLeft() { return Math.max(0, R.main.settings.newPerDay - (R.main.log[today()] ? R.main.log[today()][2] : 0)) }
  // ---- saving: delayed, one document per unit; nothing at all while the review is not loaded ----
  function saveMain(delay) { if (!R.loaded) return; R.main.updated = now(); trimLog(R.main.log, today()); Store.save(MAIN, R.main, delay === undefined ? 800 : delay) }
  function saveUnit(u, delay) {
    if (!R.loaded || !u) return
    var s = {}
    Object.keys(R.states).forEach(function (id) { if ((R.home[id] || unitOfId(id)) === u) s[id] = R.states[id] })
    Store.save(unitDoc(u), Object.keys(s).length ? { v: VERSION, unit: u, s: s, updated: now() } : null, delay === undefined ? 800 : delay)
  }
  function emit(topic) { if (typeof App.emit === 'function') App.emit('recall', { topic: topic || null }) }
  /** Records one answer: schedules the item, counts it in today's log (first answers of a session only) and saves. Returns the new state. */
  function grade(it, gr, first) {
    var st = R.states[it.id], wasNew = !st, ns = schedule(st || null, gr, today(), schedOpts(it))
    R.states[it.id] = ns
    if (!R.home[it.id]) R.home[it.id] = it.unit
    var l = logToday()
    if (wasNew) l[2]++
    if (first) { l[0]++; if (gr >= 2) l[1]++ }
    saveUnit(R.home[it.id]); saveMain()
    emit(it.topic)
    return ns
  }

  /** Keeps the answer to an auto-graded lesson quick check for the course tracker (time, right or wrong, seconds spent). Practice
      questions are not kept here: App.recordOne records them in the app's state like every other practice answer. */
  function noteReview(it, ok, secs) {
    if (!R.loaded || !it || !it.topic) return
    var l = arr(R.main.ans[it.topic]).slice()
    l.push([Math.round(now() / 1000), ok ? 1 : 0, clamp(int(secs, 0), 0, 3600)])
    R.main.ans[it.topic] = l.slice(-ANS_CAP)
    saveMain()
    if (typeof App.emit === 'function') App.emit('track', { topic: it.topic, source: 'review' })
  }

  // ---------- public helpers for other tabs ----------
  function addTopic(t, src) {
    var b = B()
    if (!R.loaded || !unitOfTopic(t) || (b && b.topic && !b.topic[t])) return false
    if (R.main.topics[t]) { if (R.main.topics[t].p) { delete R.main.topics[t].p; saveMain() } return true }
    R.main.topics[t] = { at: today(), src: src || 'manual' }
    delete R.main.removed[t]
    saveMain(); emit(t)
    loadUnitData(unitOfTopic(t))
    return true
  }
  /** Removes a topic from the reviews and deletes its progress (autoAdd will not add it back; adding it by hand does). */
  function removeTopic(t) {
    if (!R.loaded || !R.main.topics[t]) return false
    delete R.main.topics[t]
    R.main.removed[t] = today()
    var touched = {}
    Object.keys(R.states).forEach(function (id) { if (topicOfId(id) === t) { touched[R.home[id] || unitOfId(id)] = 1; delete R.states[id]; delete R.home[id] } })
    Object.keys(touched).forEach(function (u) { saveUnit(+u) })
    if (R.session && R.session.items.some(function (id) { return topicOfId(id) === t })) R.session = null
    saveMain(); emit(t)
    return true
  }
  function topicOfId(id) {
    var m = /^[LQ]:(\d+\.\d+)/.exec(id)
    if (m) return m[1]
    var it = null
    Object.keys(R.items).some(function (t) { return R.items[t].items.some(function (x) { if (x.id === id) { it = x; return true } return false }) })
    if (it) return it.topic
    m = /^R:r?(\d+\.\d+)/.exec(id)
    return m ? m[1] : null
  }
  /** Pauses (paused: true) or resumes a topic: its items keep their progress but are not reviewed. */
  function pauseTopic(t, paused) {
    if (!R.loaded || !R.main.topics[t]) return false
    if (paused === false) delete R.main.topics[t].p; else R.main.topics[t].p = 1
    if (paused !== false && R.session) R.session = null
    saveMain(); emit(t)
    return true
  }
  /** Adds the topics (lesson finished, or learned in the tracker) when "Add topics automatically" is on; skips topics removed by hand. Resolves the ids added. */
  function autoAdd(list) {
    return loadDocs().then(function (ok) {
      if (!ok || !R.main.settings.auto) return []
      return arr(list).filter(function (t) { return !R.main.topics[t] && !R.main.removed[t] && addTopic(t, 'auto') })
    })
  }
  /** Topics the student has finished: lessons learned in the Learn tab, plus App.Recall.learnedSource() when the wiring sets it (the tracker). */
  function finishedTopics() {
    var out = {}
    try { if (App.Learn && typeof App.Learn.allLessonStates === 'function') { var st = App.Learn.allLessonStates(); Object.keys(st).forEach(function (t) { if (st[t] && st[t].done) out[t] = 1 }) } } catch (e) {}
    try { if (typeof api.learnedSource === 'function') arr(api.learnedSource()).forEach(function (t) { out[t] = 1 }) } catch (e) {}
    var b = B()
    return Object.keys(out).filter(function (t) { return !b || !b.topic || b.topic[t] }).sort(cmpTopic)
  }
  function topicInfo(t) {
    var e = R.main && R.main.topics[t], items = R.loaded ? itemsOf(t) : [], d = today(), st = strength(items, R.states, d), due = 0, next = null
    items.forEach(function (it) { var s = R.states[it.id]; if (!s) return; if (s[DUE] <= d) due++; if (next === null || s[DUE] < next) next = s[DUE] })
    return { added: !!e, paused: !!(e && e.p), items: items.length, introduced: st.introduced, due: e && !e.p ? due : 0, strength: st.value, label: st.label, nextDue: next === null ? null : dayStart(Math.max(next, d)) }
  }
  function unitInfo(u) {
    var b = B(), topics = b ? b.topics.filter(function (t) { return t.unit === u }).map(function (t) { return t.id }) : [], added = 0, due = 0, sum = 0, n = 0
    topics.forEach(function (t) { var i = topicInfo(t); if (!i.added) return; added++; due += i.due; if (i.strength !== null) { sum += i.strength * i.introduced; n += i.introduced } })
    var v = n ? sum / n : null
    return { unit: u, topics: topics.length, added: added, due: due, strength: v, label: strengthLabel(v) }
  }
  function allActiveItems() { return [].concat.apply([], activeTopics().map(itemsOf)) }
  function summary() {
    if (!R.loaded) return { loaded: false, failed: R.failed, due: 0, newToday: 0, streak: 0, nextDueDay: null, addedTopics: 0, minutes: 0 }
    var items = allActiveItems(), d = today(), due = dueItems(items, R.states, d), notYet = items.filter(function (it) { return !R.states[it.id] }).length, next = null
    items.forEach(function (it) { var s = R.states[it.id]; if (s && s[DUE] > d && (next === null || s[DUE] < next)) next = s[DUE] })
    return { loaded: true, failed: false, due: due.length, newToday: Math.min(newLeft(), notYet), notStarted: notYet, streak: streak(R.main.log, d), nextDueDay: next, addedTopics: addedTopics().length,
      minutes: estimateMinutes(due.slice(0, R.main.settings.sessionSize)) }
  }
  /** Another tab reports an answer on a topic (e.g. a missed Adaptive question): a miss brings the topic's practice question back by tomorrow. */
  function noteAnswer(t, correct) {
    return loadDocs().then(function (ok) {
      if (!ok || correct || !R.main.topics[t]) return false
      var id = 'Q:' + t, s = R.states[id], d = today()
      if (!s || s[DUE] <= d + 1) return false
      s[DUE] = d + 1; s[IVL] = Math.max(1, d + 1 - s[LAST])
      saveUnit(R.home[id] || unitOfTopic(t))
      return true
    })
  }
  function setSetting(key, value) {
    if (!R.loaded) return
    var s = R.main.settings
    if (key === 'exams') s.exams = value; else s[key] = value
    R.main.settings = normSettings(s)
    if (key === 'bankQs') R.items = {}
    saveMain(500)
  }
  /** Erases every review document (Reset progress with "also erase Daily review"): reads them first, so it works before the review
      was opened. Resolves true when erased, false when the review could not be read (then nothing is changed). */
  function clearAll() { return loadDocs().then(function (ok) { if (ok) resetAll(); return !!ok }) }
  function resetAll() {
    if (!R.loaded) return
    R.states = {}; R.home = {}; R.session = null
    var keep = R.main.settings
    R.main = emptyMain(); R.main.settings = keep
    UNITS.forEach(function (u) { Store.save(unitDoc(u), null) })
    saveMain(0)
    emit(null)
  }

  // ---------- the session in progress (kept for this visit) ----------
  function scopeKey(sc) { return sc.topic ? 't' + sc.topic + (sc.early ? 'e' : '') : sc.unit ? 'u' + sc.unit : 'all' }
  function scopeTopics(sc) {
    if (sc.topic) return [sc.topic]
    var a = activeTopics()
    return sc.unit ? a.filter(function (t) { return unitOfTopic(t) === sc.unit }) : a
  }
  /** Builds a new session for a scope { topic?, unit?, early? }. Returns it (items may be empty). */
  /** The items a new session for the scope would hold. prev: the session just finished ("Keep going"); in an early review of a
      topic its reviewed items are left out before the session is built, so the next round brings the items not reviewed yet. */
  function sessionList(sc, prev) {
    var skip = sc.early && prev ? prev.reviewed : null
    var topics = scopeTopics(sc).map(function (t) { var l = itemsOf(t); return skip ? l.filter(function (it) { return skip.indexOf(it.id) < 0 }) : l })
    return buildSession({ topics: topics, states: R.states, today: today(), size: R.main.settings.sessionSize, newLeft: newLeft(), early: !!sc.early })
  }
  function newSession(sc, prev) {
    var list = sessionList(sc, prev)
    R.session = { key: scopeKey(sc), scope: sc, items: list.map(function (it) { return it.id }), pos: 0, seen: {}, first: {}, reviewed: prev && sc.early ? prev.reviewed.slice() : [], cur: null, again: 0, started: now(), day: today() }
    return R.session
  }
  /** The units holding items of the list that are still index entries without their content (and whose files have not failed). */
  function stubUnits(ids) {
    var o = {}
    arr(ids).forEach(function (id) { var it = itemById(id); if (it && it.stub && !unitFailed(it.unit)) o[it.unit] = 1 })
    return Object.keys(o).map(Number)
  }
  function sessionReady(s) { return !stubUnits(s.items.slice(s.pos)).length }
  function canResume(s, sc) { return !!s && s.key === scopeKey(sc) && s.day === today() && s.pos < s.items.length }
  /** The session for a scope with the content of every item it holds. A new one is built from the counts (the item index), the files
      of the units its items come from are read, and it is built again from the real items, until no item lacks its content (at most
      nine rounds: each reads another unit). resume: keep the session in progress for this scope today. Only those units are read. */
  function prepareSession(sc, prev, resume) {
    var first = sc.topic ? [unitOfTopic(sc.topic)] : sc.unit ? [sc.unit] : []
    return Promise.all(first.map(loadUnitData)).then(function () {
      var keep = resume && canResume(R.session, sc), s = keep ? R.session : null
      function round(n) {
        if (!keep) s = newSession(sc, prev)
        var need = stubUnits(s.items.slice(s.pos))
        if (!need.length || n > 9) return s
        return Promise.all(need.map(loadUnitData)).then(function () { return round(n + 1) })
      }
      return round(0)
    })
  }

  var api = App.Recall = {
    core: core,
    ready: ready, summary: summary, topicInfo: topicInfo, unitInfo: unitInfo, noteAnswer: noteAnswer,
    addTopic: addTopic, removeTopic: removeTopic, pauseTopic: pauseTopic, autoAdd: autoAdd, finishedTopics: finishedTopics,
    /** The items of a topic ([] until loaded). Until the topic's unit files are read (loadTopic) they come from the item index:
        ids, kinds and order only (stub: true), enough for every count. */
    itemsOf: function (t) { return R.loaded ? itemsOf(t) : [] }, loadTopic: function (t) { return ready().then(function () { return loadUnitData(unitOfTopic(t)) }) },
    /** Starts or resumes the session for a scope { topic?, unit?, early? } with the content of every item it holds (reads only the
        unit files of those items). Resolves the session. */
    prepareSession: function (sc) { return ready().then(function () { return prepareSession(sc || {}, null, true) }) },
    settings: function () { return R.main ? R.main.settings : normSettings(null) }, setSetting: setSetting, resetAll: resetAll, clearAll: clearAll,
    /** Reads the review documents (not the lesson data). Resolves true when they are loaded. */
    load: loadDocs,
    /** True once the review documents are loaded; settled(): loaded, or a read failed (nothing more will arrive this visit without a retry). */
    loaded: function () { return R.loaded }, settled: function () { return R.loaded || !!R.failed },
    /** Answers to auto-graded quick checks given in the review, for the course tracker: { topicId: [[time s, 1|0, seconds spent], …] }
        oldest first ({} until loaded). */
    answers: function () { return R.loaded ? R.main.ans : {} },
    /** Set by the course tracker (track.js): a function returning the ids of the topics it counts as learned. */
    learnedSource: null,
    /** For tests: replace the clock (a function returning ms) and drop everything loaded. */
    _setClock: function (fn) { clock = fn || function () { return Date.now() } },
    _reset: function () { R.main = null; R.states = {}; R.home = {}; R.loaded = false; R.failed = false; R.loadP = null; R.items = {}; R.known = null; R.session = null; R.data = emptyData() },
    _state: function () { return R },
    _grade: function (id, gr, first) { var it = itemById(id); return it ? grade(it, gr, first !== false) : null },
    _newSession: function (sc, prev) { return newSession(sc || {}, prev) }
  }
  /** Turns an address (without '#') into { name, arg } for the review's views, or null when it is not one of them. */
  api.parseRoute = function (hash) {
    var b = B() || { topic: {}, units: [] }, m
    function unitOk(n) { return b.units && b.units.length ? b.units.some(function (u) { return u.unit === n }) : n >= 1 && n <= 9 }
    if (hash === 'review') return { name: 'review', arg: {} }
    if (hash === 'review-go') return { name: 'review', arg: { go: true } }
    if ((m = /^review-go-u(\d{1,2})$/.exec(hash))) return unitOk(+m[1]) ? { name: 'review', arg: { go: true, unit: +m[1] } } : { name: 'review', arg: { unknown: 'u' + m[1] } }
    if ((m = /^review-go-(.+)$/.exec(hash))) return b.topic[m[1]] ? { name: 'review', arg: { go: true, topic: m[1], early: true } } : { name: 'review', arg: { unknown: m[1] } }
    if ((m = /^review-u(\d{1,2})$/.exec(hash))) return unitOk(+m[1]) ? { name: 'review', arg: { unit: +m[1] } } : { name: 'review', arg: { unknown: 'u' + m[1] } }
    if ((m = /^review-(.+)$/.exec(hash))) return b.topic[m[1]] ? { name: 'review', arg: { topic: m[1] } } : { name: 'review', arg: { unknown: m[1] } }
    if ((m = /^recap-(.+)$/.exec(hash))) return b.topic[m[1]] ? { name: 'recap', arg: { topic: m[1] } } : { name: 'review', arg: { unknown: m[1] } }
    return null
  }
  if (App.NAV_OF) App.NAV_OF.recap = 'review'

  // ---------- practice answers from every tab, in one place ----------
  // A missed question on an added topic brings that topic's practice item forward (noteAnswer). Two events cover every source:
  if (typeof App.on === 'function') {
    // practice outside a test (Adaptive, fix-it practice in Results and the Study guide, generated questions, the review's own
    // practice questions): App.recordOne and App.adaptRecord announce each answer as 'record' { topic, ok }
    App.on('record', function (r) { if (r && r.topic && typeof r.ok === 'boolean') noteAnswer(r.topic, r.ok) })
    // Reset progress erases every practice answer, and the quick-check answers kept here (ans) are practice answers to the course
    // tracker: they go too, or a reset would leave topics "practising" or "learned". The schedule, topics, log and streak stay
    // (the reset keeps the review's history unless "also erase" is ticked, which calls clearAll).
    App.on('reset', function () {
      loadDocs().then(function (ok) {
        if (!ok || !R.main || !Object.keys(R.main.ans).length) return
        R.main.ans = {}
        saveMain(0)
        if (typeof App.emit === 'function') App.emit('track', { topic: null, source: 'review' })
      })
    })
    // a finished test (practice tests, unit quizzes, class-style tests and finals, fix-it, deep-dive and retry quizzes): one call per
    // topic, a miss when any answered question of the topic was missed (a blank says nothing about what the student knows)
    App.on('finish', function (s) {
      var E = g.Engine, res = null, by = {}
      if (!s || !Array.isArray(s.items) || !E || typeof E.score !== 'function') return
      try { res = E.score(s) } catch (e) { return }
      s.items.forEach(function (it, i) { var p = res && res.per && res.per[i]; if (!it || !it.topic || !p || p.blank) return; by[it.topic] = by[it.topic] !== false && !!p.ok })
      Object.keys(by).forEach(function (t) { noteAnswer(t, by[t]) })
    })
  }

  // =====================================================================================================================
  // views
  // =====================================================================================================================
  if (!h) return // loaded without the DOM helpers (Node tests): the core and runtime above are all there is

  var LETTERS = 'ABCDEFGH'
  var GRADES = [{ g: 1, label: 'Again', hint: 'I did not remember' }, { g: 2, label: 'Hard', hint: 'Remembered with effort or gaps' }, { g: 3, label: 'Good', hint: 'Remembered it' }, { g: 4, label: 'Easy', hint: 'Knew it instantly' }]
  var drawSeq = 0
  var MAX_AGAIN = 2 // an item answered Again comes back at most twice more in one session; after that it waits for the next session today
  function S() { return App.S || {} }
  function tName(t) { var tp = B() && B().topic[t]; return tp ? tp.id + ' ' + tp.name : t }
  function tTitle(t) { var tp = B() && B().topic[t]; return tp ? tp.name : t }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')) }
  function link(href, text, cls, icon, sr) {
    var a = h('a', { href: href, class: cls || null })
    if (icon) a.appendChild(UI.icon(icon))
    a.appendChild(h('span', { text: text }))
    if (sr) a.appendChild(h('span', { class: 'sr-only', text: ': ' + sr }))
    return a
  }
  function figs(list) { return list && list.length && Fig ? Fig.renderAll(list) : null }
  /** Moves focus to a heading or block just drawn, scrolling only as far as needed to show it. */
  function focus(el) {
    if (!el) return
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
    try { el.focus({ preventScroll: true }) } catch (e) { try { el.focus() } catch (x) {} }
    var r = el.getBoundingClientRect && el.getBoundingClientRect()
    if (r && (r.top < 60 || r.bottom > (g.innerHeight || 800))) try { el.scrollIntoView({ block: r.top < 60 ? 'center' : 'nearest' }) } catch (e) {}
  }
  function kbd(t) { return h('kbd', { text: t }) }
  function dayText(day, d0) {
    d0 = d0 === undefined ? today() : d0
    if (day <= d0) return 'today'
    if (day === d0 + 1) return 'tomorrow'
    try { return new Date(dayStart(day)).toLocaleDateString(undefined, day - d0 < 7 ? { weekday: 'long' } : { weekday: 'short', month: 'short', day: 'numeric' }) } catch (e) { return isoOfDay(day) }
  }
  function strengthChip(label, extra) {
    if (!label) return h('span', { class: 'chip', text: extra || 'Not started' })
    return h('span', { class: 'chip rv-str rv-str-' + label.toLowerCase() + (label === 'Strong' ? ' chip-good' : label === 'Okay' ? ' chip-warn' : ' chip-bad') }, h('span', { class: 'rv-dot', 'aria-hidden': 'true' }), h('span', { text: extra ? extra + ': ' + label : label }))
  }
  function shell(cls, page) { var p = h('div', { class: 'page review fade-in ' + (cls || '') }); if (page) p.appendChild(page); return p }
  function loadingBox(msg) { return h('div', { class: 'rv-loading', role: 'status' }, h('div', { class: 'spinner' }), h('p', { class: 'muted', text: msg || 'Loading your reviews…' })) }
  function failedBox(retry) {
    if (R.failed === 'newer') return h('div', { class: 'card rv-failed', role: 'alert' }, h('h2', { text: 'This page is out of date' }),
      h('p', { class: 'muted', text: 'Your review progress was saved by a newer version of this page. Nothing has been changed here, so your progress is safe. Reload the page to continue.' }),
      UI.btn('Reload the page', { kind: 'primary', icon: 'refresh', onclick: function () { try { g.location.reload() } catch (e) {} } }))
    return h('div', { class: 'card rv-failed', role: 'alert' }, h('h2', { text: 'Your review progress could not be read just now' }),
      h('p', { class: 'muted', text: 'Nothing has been changed or saved, so your progress is safe. Check your connection and try again.' }),
      UI.btn('Try again', { kind: 'primary', icon: 'refresh', onclick: retry }))
  }
  function setCleanup(fn) { if (App.S) { var prev = App.S.cleanup; App.S.cleanup = function () { if (prev) try { prev() } catch (e) {} fn() } } }
  /** Draws a page after ready(); stale draws (the student moved on) are dropped. */
  function after(el, page, body, fill) {
    var seq = ++drawSeq
    body.appendChild(loadingBox())
    ready().then(function (r) {
      if (seq !== drawSeq || !page.isConnected) return
      UI.clear(body)
      if (!r.ok) { body.appendChild(failedBox(function () { R.failed = false; if (App.rerender) App.rerender(true) })); return }
      fill()
    })
  }
  function hero(eyebrow, title, lede) {
    var h1 = h('h1', { text: title })
    return { el: h('header', { class: 'hero' }, eyebrow, h1, lede ? h('p', { class: 'lede', text: lede }) : null), h1: h1 }
  }
  function crumbs(parts) {
    var p = h('p', { class: 'eyebrow rv-crumbs' })
    parts.forEach(function (x, i) { if (i) p.appendChild(document.createTextNode(' / ')); p.appendChild(x[1] ? h('a', { href: x[1], text: x[0] }) : document.createTextNode(x[0])) })
    return p
  }

  // ---------- how it works ----------
  function howItWorks() {
    return h('details', { class: 'disclose rv-how' }, h('summary', { text: 'How Daily review works' }), h('div', { class: 'disclose-body rv-how-body' },
      h('p', { text: 'Memory fades on a curve: right after you learn something you forget fast, and every time you pull it back out of memory it lasts longer. Daily review uses that. Each idea comes back just before you would forget it, after 1 day, then about 3, 8, 20 and 50 days, and sooner when you struggle with it.' }),
      h('p', { text: 'Every topic you add gives review items from its lesson (key terms, equations and why they work, equation setups, worked examples, common mistakes, quick checks and the big picture), the recall cards written for it, and a practice question with fresh numbers. A few new items join each day (you choose how many), the big picture and the equations first.' }),
      h('p', { text: 'Try to answer from memory before you look. Then grade yourself honestly: Again (you did not remember; it comes back in a few cards and tomorrow), Hard, Good or Easy. Each button shows when you will see the item next. Where an answer has key points, tick the ones you got and the app suggests a grade. Multiple-choice items grade themselves; tick “I guessed” if you were not sure.' }),
      h('p', { text: 'Days change at 4 am, so a late-night review counts for the day before. If you set an exam date, everything in that exam comes back once before it. Memory strength estimates how much of a topic you would remember today: Strong, Okay or Fading.' }),
      h('p', { text: 'To come back to a topic later, open its Recap: the big ideas, the key equations and why they work, key terms and common mistakes on one page you can print. Every topic page has one, and the end of each session links the recaps of what you missed.' })))
  }

  // ---------- dashboard ----------
  function drawDashboard(el, arg) {
    var page = shell('rv-dash'), H = hero(h('p', { class: 'eyebrow', text: 'Remember it long term' }), 'Daily review', 'Short daily reviews that bring each idea back just before you would forget it.')
    page.appendChild(H.el)
    var body = h('div', { class: 'rv-body' })
    page.appendChild(body)
    el.appendChild(page)
    focus(H.h1)
    after(el, page, body, function () { fillDashboard(body, arg) })
  }
  function fillDashboard(body, arg) {
    var b = B(), sm = summary(), d = today(), set = R.main.settings
    if (arg.unknown) body.appendChild(h('p', { class: 'note', text: 'There is no unit or topic called “' + arg.unknown + '”, so Daily review opens.' }))
    // the main card
    var main = h('section', { class: 'card rv-main', 'aria-labelledby': 'rv-main-h' })
    if (!sm.addedTopics) {
      main.appendChild(h('div', { class: 'rv-main-text' }, h('h2', { id: 'rv-main-h', text: 'Add the topics you have learned' }),
        h('p', { class: 'muted', text: 'Nothing is in your reviews yet. Add a topic below once you have learned it' + (set.auto ? ', or finish a lesson and it is added for you.' : '.') })))
      var fin = finishedTopics().filter(function (t) { return !R.main.topics[t] })
      if (fin.length) main.appendChild(UI.btn('Add the ' + plural(fin.length, 'topic') + ' I have finished', { kind: 'primary', icon: 'check', onclick: function () { fin.forEach(function (t) { addTopic(t, 'finished') }); UI.toast(plural(fin.length, 'topic') + ' added to your reviews.'); rerender() } }))
    } else if (sm.due || sm.newToday) {
      var mins = estimateMinutes(buildSession({ topics: activeTopics().map(itemsOf), states: R.states, today: d, size: set.sessionSize, newLeft: newLeft() }).map(function (x) { return x }))
      main.appendChild(h('div', { class: 'rv-main-text' },
        h('h2', { id: 'rv-main-h', text: sm.due ? plural(sm.due, 'review') + ' due now · about ' + UI.fmtMins(mins) : 'No reviews due · ' + plural(sm.newToday, 'new item') + ' ready' }),
        h('p', { class: 'muted', text: (sm.due && sm.newToday ? plural(sm.newToday, 'new item') + ' can join today. ' : sm.due ? 'No new items today (daily limit reached or none left). ' : 'About ' + UI.fmtMins(mins) + '. ') + 'A session has up to ' + set.sessionSize + ' items; you can keep going after it.' })))
      main.appendChild(h('div', { class: 'rv-main-acts' }, link('#review-go', R.session && R.session.key === 'all' && R.session.pos > 0 && R.session.pos < R.session.items.length ? 'Resume review' : 'Start review', 'btn btn-primary btn-lg rv-start', 'play')))
    } else {
      main.appendChild(h('div', { class: 'rv-main-text' }, h('h2', { id: 'rv-main-h', text: 'All caught up' + (sm.nextDueDay !== null ? ' — next review ' + dayText(sm.nextDueDay, d) : '') }),
        h('p', { class: 'muted', text: newLeft() ? 'Every item of your added topics is in review. Add more topics below when you learn them.' : 'You have started today\'s ' + set.newPerDay + ' new items. More join tomorrow.' })))
    }
    // how long the items not started yet take to join at the daily limit, so the student can choose a pace (more topics → more days)
    if (sm.notStarted && set.newPerDay) main.querySelector('.rv-main-text').appendChild(h('p', { class: 'fine rv-pace', text: 'Not started yet: ' + plural(sm.notStarted, 'item') + '. At ' + set.newPerDay + ' a day, they all join in about ' + plural(Math.ceil(sm.notStarted / set.newPerDay), 'day') + '. To go faster or slower, change “New items per day” in Settings.' }))
    var st = h('dl', { class: 'rv-stats' },
      h('div', null, h('dt', { text: 'Streak' }), h('dd', { class: 'num', text: plural(sm.streak, 'day') })),
      h('div', null, h('dt', { text: 'Last 7 days' }), h('dd', { class: 'num', text: plural(lastDays(R.main.log, d, 7), 'review') })),
      h('div', null, h('dt', { text: 'New today' }), h('dd', { class: 'num', text: (R.main.log[d] ? R.main.log[d][2] : 0) + ' of ' + set.newPerDay })),
      h('div', null, h('dt', { text: 'Topics added' }), h('dd', { class: 'num', text: sm.addedTopics + ' of ' + (b ? b.topics.length : 0) })))
    main.appendChild(st)
    body.appendChild(main)
    body.appendChild(howItWorks())

    // forecast
    if (sm.addedTopics) body.appendChild(forecastSection(forecast(allActiveItems(), R.states, d, 14), d))

    // fading topics and tricky items
    var fading = activeTopics().filter(function (t) { return topicInfo(t).label === 'Fading' })
    if (fading.length) {
      body.appendChild(h('section', { class: 'section rv-sec', 'aria-labelledby': 'rv-fade-h' }, h('div', { class: 'section-head' }, h('h2', { id: 'rv-fade-h', text: 'Fading topics' }), h('p', { text: 'These would be hard to recall today. A short review brings them back.' })),
        h('ul', { class: 'rv-list card' }, fading.map(function (t) {
          return h('li', null, h('a', { href: '#review-' + t, class: 'rv-tlink' }, h('b', { text: t }), ' ', h('span', { text: tTitle(t) })), strengthChip('Fading'),
            h('span', { class: 'rv-acts' }, link('#review-go-' + t, 'Review now', 'btn btn-sm btn-primary', 'play', tName(t)), link('#recap-' + t, 'Recap', 'btn btn-sm', 'book', tName(t))))
        }))))
    }
    var tricky = []
    activeTopics().forEach(function (t) { itemsOf(t).forEach(function (it) { if (isTricky(R.states[it.id])) tricky.push(it) }) })
    if (tricky.length) {
      // an item counted from the index has no text yet: its unit's files are read (only for these few items) and the text filled in
      var later = []
      body.appendChild(h('section', { class: 'section rv-sec', 'aria-labelledby': 'rv-tricky-h' }, h('div', { class: 'section-head' }, h('h2', { id: 'rv-tricky-h', text: 'Tricky items' }), h('p', { text: 'Forgotten ' + TRICKY + ' or more times. Rereading that part of the lesson usually fixes them for good.' })),
        h('ul', { class: 'rv-list card' }, tricky.slice(0, 20).map(function (it) {
          var txt = h('span', { text: it.stub && !shortText(it) ? '…' : shortText(it) })
          if (it.stub && !shortText(it)) later.push({ id: it.id, unit: it.unit, el: txt }) // (the big picture and the practice question need no file)
          return h('li', null, h('span', { class: 'rv-tricky-text' }, h('span', { class: 'chip', text: it.topic + ' · ' + KIND[it.kind] }), ' ', txt),
            h('span', { class: 'rv-acts' }, hasLesson(it.topic) ? link('#learn-' + it.topic, 'Reread the lesson', 'btn btn-sm', 'book', tName(it.topic)) : null, link('#recap-' + it.topic, 'Recap', 'btn btn-sm', null, tName(it.topic))))
        }))))
      if (later.length) {
        var lu = {}
        later.forEach(function (x) { lu[x.unit] = 1 })
        Promise.all(Object.keys(lu).map(function (u) { return loadUnitData(+u) })).then(function () {
          later.forEach(function (x) { var it = itemById(x.id); if (x.el.isConnected) x.el.textContent = it && !it.stub ? shortText(it) : '' })
        })
      }
    }

    // memory by unit
    body.appendChild(memorySection(arg))
    body.appendChild(settingsSection())
    if (App.footer) body.appendChild(App.footer())
    if (arg.unit) { arg.keepScroll = true; var tg = document.getElementById('rv-unit-' + arg.unit); if (tg) setTimeout(function () { tg.scrollIntoView({ block: 'start' }) }, 0) }
  }
  function rerender() { if (App.rerender) App.rerender(true) }
  function shortText(it) {
    var d = it.data || {}, s = it.kind === 'term' ? d.term : it.kind === 'eq' ? d.name || d.eq : it.kind === 'setup' ? d.situation : it.kind === 'example' ? d.title || d.problem : it.kind === 'mistake' ? d.wrong : it.kind === 'summary' ? 'The main ideas of ' + tName(it.topic) : it.kind === 'question' ? 'A practice question on ' + tName(it.topic) : d.q
    s = plain(s)
    return s.length > 110 ? s.slice(0, 107).replace(/\s+\S*$/, '') + '…' : s
  }
  /** A 14-day bar chart of due counts (thin bars on a labelled axis), with the numbers as a table for screen readers and on request. */
  function forecastSection(f, d) {
    var max = Math.max.apply(null, f), top = Math.max(4, Math.ceil(max / 4) * 4), total = f.reduce(function (a, x) { return a + x }, 0)
    // drawn at about the width it gets, so its labels keep a readable size on a phone
    var W = Math.round(clamp(((g.innerWidth || 800) - 80), 280, 560)), H = W < 420 ? 140 : 150, L = 30, Bm = 26, T = 10, bw = (W - L - 8) / 14, step = W < 420 ? 3 : 2
    var ns = 'http://www.w3.org/2000/svg'
    function el(name, attrs, parent) { var e = document.createElementNS(ns, name); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e }
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'rv-chart', role: 'img', 'aria-labelledby': 'rv-fc-cap' })
    for (var k = 0; k <= 4; k++) {
      var v = top * k / 4, y = T + (H - T - Bm) * (1 - k / 4)
      el('line', { x1: L, x2: W - 4, y1: y, y2: y, class: k ? 'rv-grid' : 'rv-axis' }, svg)
      var tx = el('text', { x: L - 6, y: y + 4, class: 'rv-tick', 'text-anchor': 'end' }, svg); tx.textContent = String(Math.round(v))
    }
    f.forEach(function (n, i) {
      var x = L + i * bw + bw * 0.25, w = bw * 0.5, hh = (H - T - Bm) * n / top, y0 = H - Bm
      if (n) {
        var r = Math.min(4, w / 2, hh)
        var p = el('path', { class: 'rv-bar' + (i === 0 ? ' rv-bar-now' : ''), d: 'M' + x + ' ' + y0 + 'V' + (y0 - hh + r) + 'Q' + x + ' ' + (y0 - hh) + ' ' + (x + r) + ' ' + (y0 - hh) + 'H' + (x + w - r) + 'Q' + (x + w) + ' ' + (y0 - hh) + ' ' + (x + w) + ' ' + (y0 - hh + r) + 'V' + y0 + 'Z' }, svg)
        el('title', {}, p).textContent = dayText(d + i, d) + ': ' + plural(n, 'review')
      }
      if (i === 0 || i === 13 || (i % step === 0 && 13 - i >= step)) { var lt = el('text', { x: x + w / 2, y: H - 8, class: 'rv-tick', 'text-anchor': 'middle' }, svg); lt.textContent = i === 0 ? 'Today' : '+' + i }
    })
    var table = h('table', { class: 'rv-fc-table' }, h('caption', { class: 'sr-only', text: 'Reviews due on each of the next 14 days' }),
      h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Day' }), h('th', { scope: 'col', text: 'Reviews due' }))),
      h('tbody', null, f.map(function (n, i) { return h('tr', null, h('th', { scope: 'row', text: i === 0 ? 'Today (with overdue)' : dayText(d + i, d) }), h('td', { class: 'num', text: String(n) })) })))
    return h('section', { class: 'section rv-sec', 'aria-labelledby': 'rv-fc-h' },
      h('div', { class: 'section-head' }, h('h2', { id: 'rv-fc-h', text: 'The next 14 days' }), h('p', { id: 'rv-fc-cap', text: total ? plural(total, 'review') + ' due in the next two weeks; the busiest day is ' + dayText(d + f.indexOf(max), d) + ' with ' + max + '. New items are not counted.' : 'Nothing is due in the next two weeks yet: the items you start today appear here. New items are not counted.' })),
      h('div', { class: 'card rv-fc' }, h('div', { class: 'rv-chart-wrap' }, svg), h('p', { class: 'fine rv-axis-label', text: 'Reviews due per day, today and the next 13 days' }),
        h('details', { class: 'disclose rv-fc-more' }, h('summary', { text: 'Show the numbers as a table' }), h('div', { class: 'disclose-body' }, table))))
  }
  function memorySection(arg) {
    var b = B(), sec = h('section', { class: 'section rv-sec', 'aria-labelledby': 'rv-mem-h' })
    var fin = finishedTopics().filter(function (t) { return !R.main.topics[t] })
    sec.appendChild(h('div', { class: 'section-head' }, h('h2', { id: 'rv-mem-h', text: 'Memory by unit' }),
      fin.length ? UI.btn('Add every topic I have finished (' + fin.length + ')', { cls: 'btn-sm', icon: 'check', onclick: function () { fin.forEach(function (t) { addTopic(t, 'finished') }); UI.toast(plural(fin.length, 'topic') + ' added to your reviews.'); rerender() } })
        : h('p', { text: 'Topics you add are reviewed; the others wait until you learn them.' })))
    var grid = h('div', { class: 'rv-units' })
    ;(b ? b.units : []).forEach(function (u) {
      var topics = b.topics.filter(function (t) { return t.unit === u.unit }), added = topics.filter(function (t) { return R.main.topics[t.id] }), rest = topics.filter(function (t) { return !R.main.topics[t.id] })
      var ui = unitInfo(u.unit)
      var card = h('article', { class: 'card rv-unit' + (arg.unit === u.unit ? ' is-target' : ''), id: 'rv-unit-' + u.unit, 'aria-labelledby': 'rv-unit-h-' + u.unit },
        h('div', { class: 'rv-unit-head' }, h('span', { class: 'unit-sym', 'aria-hidden': 'true', text: (App.UNIT_SYM && App.UNIT_SYM[u.unit]) || u.unit }),
          h('div', { class: 'rv-unit-title' }, h('h3', { id: 'rv-unit-h-' + u.unit, text: 'Unit ' + u.unit + ' · ' + u.name }),
            h('p', { class: 'fine', text: added.length + ' of ' + topics.length + ' topics added' + (ui.due ? ' · ' + ui.due + ' due' : '') })),
          ui.label ? strengthChip(ui.label) : null,
          ui.due ? link('#review-go-u' + u.unit, 'Review', 'btn btn-sm', 'play', 'Unit ' + u.unit) : null))
      if (added.length) {
        card.appendChild(h('ul', { class: 'rv-tchips', 'aria-label': 'Added topics in Unit ' + u.unit }, added.map(function (t) {
          var i = topicInfo(t.id)
          return h('li', null, h('a', { href: '#review-' + t.id, class: 'rv-tchip' + (i.paused ? ' is-paused' : '') }, h('span', { class: 'rv-tid', text: t.id }), h('span', { class: 'rv-tname', text: t.name }),
            i.paused ? h('span', { class: 'chip', text: 'Paused' }) : strengthChip(i.label, i.label ? null : 'New')))
        })))
      }
      if (rest.length) {
        card.appendChild(h('details', { class: 'disclose rv-notadded' }, h('summary', { text: 'Not added (' + rest.length + ')' }),
          h('ul', { class: 'disclose-body rv-addlist' }, rest.map(function (t) {
            return h('li', null, h('a', { href: '#review-' + t.id, class: 'rv-tlink' }, h('span', { class: 'rv-tid', text: t.id }), ' ', h('span', { text: t.name })),
              UI.btn('Add', { cls: 'btn-sm', icon: 'check', aria: 'Add ' + t.id + ' ' + t.name + ' to your reviews', onclick: function () { addTopic(t.id, 'manual'); UI.toast(t.id + ' added to your reviews.'); rerender() } }))
          }))))
      }
      grid.appendChild(card)
    })
    sec.appendChild(grid)
    return sec
  }
  function settingsSection() {
    var s = R.main.settings, live = h('p', { class: 'fine rv-saved', role: 'status', 'aria-live': 'polite' })
    function saved(msg) { live.textContent = msg || 'Saved.'; setTimeout(function () { live.textContent = '' }, 2500) }
    function num(id, label, key, min, max, hint) {
      var inp = h('input', { type: 'number', id: id, min: min, max: max, step: 1, inputmode: 'numeric', class: 'rv-num', value: String(s[key]) })
      inp.addEventListener('change', function () { var v = clamp(int(inp.value, s[key]), min, max); inp.value = String(v); setSetting(key, v); saved() })
      return h('div', { class: 'field' }, h('label', { class: 'label', for: id, text: label }), inp, hint ? h('p', { class: 'hint fine', text: hint }) : null)
    }
    function check(id, label, key, hint) {
      var cb = h('input', { type: 'checkbox', id: id })
      cb.checked = !!s[key]
      cb.addEventListener('change', function () { setSetting(key, cb.checked); saved() })
      return h('div', { class: 'field' }, h('label', { class: 'check', for: id }, cb, h('span', { text: label })), hint ? h('p', { class: 'hint fine', text: hint }) : null)
    }
    var maxSel = h('select', { id: 'rv-set-max', class: 'rv-select' }, [30, 60, 90, 180, 365, 730].map(function (v) { var o = h('option', { value: String(v), text: fmtIvl(v).replace('about ', '') }); if (v === s.maxIvl) o.selected = true; return o }))
    if (![30, 60, 90, 180, 365, 730].some(function (v) { return v === s.maxIvl })) { var o2 = h('option', { value: String(s.maxIvl), text: fmtIvl(s.maxIvl) }); o2.selected = true; maxSel.appendChild(o2) }
    maxSel.addEventListener('change', function () { setSetting('maxIvl', +maxSel.value); saved() })
    var exams = EXAMS.map(function (e) {
      var id = 'rv-set-exam-' + e.key, inp = h('input', { type: 'date', id: id, class: 'rv-date', value: s.exams[e.key] || '' })
      var clr = UI.btn('Clear', { cls: 'btn-sm', kind: 'ghost', aria: 'Clear the ' + e.label + ' date', onclick: function () { inp.value = ''; put() } })
      function put() { var x = Object.assign({}, R.main.settings.exams); x[e.key] = dayFromISO(inp.value) !== null ? inp.value : ''; setSetting('exams', x); saved(x[e.key] ? e.label + ' date saved.' : e.label + ' date cleared.') }
      inp.addEventListener('change', put)
      return h('div', { class: 'field' }, h('label', { class: 'label', for: id, text: e.label + ' (' + e.unitsText + ')' }), h('div', { class: 'row' }, inp, clr))
    })
    var reset = UI.btn('Reset review progress', { kind: 'danger', icon: 'trash', onclick: function () {
      UI.confirm('Reset review progress?', 'This removes every topic from Daily review and erases when each item is due, your streak and your review history. Your lessons, tests and settings stay. It cannot be undone.', 'Reset', true).then(function (yes) { if (yes) { resetAll(); UI.toast('Review progress reset.'); rerender() } })
    } })
    return h('section', { class: 'section rv-sec', 'aria-labelledby': 'rv-set-h' },
      h('details', { class: 'disclose rv-settings', id: 'rv-settings' }, h('summary', null, h('h2', { id: 'rv-set-h', class: 'rv-sum-h', text: 'Settings' })),
        h('div', { class: 'disclose-body rv-set-body' },
          h('div', { class: 'rv-set-grid' },
            num('rv-set-new', 'New items per day', 'newPerDay', 0, 100, 'About 15 suits most days. Fewer if your reviews pile up.'),
            num('rv-set-size', 'Items per session', 'sessionSize', 5, 200, '20 items take about 10 minutes.'),
            h('div', { class: 'field' }, h('label', { class: 'label', for: 'rv-set-max', text: 'Longest gap between reviews' }), maxSel, h('p', { class: 'hint fine', text: 'No item waits longer than this.' }))),
          h('fieldset', { class: 'rv-exams' }, h('legend', { text: 'Exam dates (optional)' }), h('p', { class: 'fine', text: 'Set a date and everything you review from that exam\'s units comes back once more before the exam, at the latest the day before. Reviews in the last 3 days before it are spaced as usual.' }), exams),
          check('rv-set-auto', 'Add topics automatically when I finish a lesson or learn a topic', 'auto'),
          check('rv-set-bank', 'Include bank questions in the practice questions', 'bankQs', 'Off: only questions with freshly generated numbers.'),
          live,
          h('div', { class: 'rv-reset' }, h('p', { class: 'fine', text: 'Start the review over: removes every topic and its progress.' }), reset))))
  }

  // ---------- topic page ----------
  function drawTopicPage(el, t) {
    var b = B(), tp = b.topic[t], page = shell('rv-topic')
    var H = hero(crumbs([['Daily review', '#review'], [t]]), tp.id + ' ' + tp.name, null)
    page.appendChild(H.el)
    var body = h('div', { class: 'rv-body' })
    page.appendChild(body)
    el.appendChild(page)
    focus(H.h1)
    after(el, page, body, function () {
      loadUnitData(tp.unit).then(function () { if (page.isConnected) { UI.clear(body); fillTopic(body, t) } })
      body.appendChild(loadingBox('Loading the topic…'))
    })
  }
  function fillTopic(body, t) {
    var i = topicInfo(t), items = itemsOf(t), d = today()
    var status = !i.added ? 'Not in your reviews yet' : i.paused ? 'Paused: its items keep their progress but are not reviewed' : i.introduced ? i.introduced + ' of ' + i.items + ' items started · ' + (i.due ? i.due + ' due now' : 'next review ' + dayText(dayOf(i.nextDue), d)) : 'Added · its items join a few at a time'
    body.appendChild(h('div', { class: 'card rv-tstatus' },
      h('div', { class: 'rv-tstatus-text' }, h('p', null, h('b', { text: status })), i.label ? h('p', { class: 'fine' }, 'Memory strength: ', strengthChip(i.label), ' about ' + Math.round(i.strength * 100) + '% remembered') : null,
        !lessonOf(t) ? h('p', { class: 'fine', text: 'The lesson for this topic is on its way; its items come from ' + (items.length > 1 ? 'its recall cards and ' : '') + 'practice questions until then, and new ones join when the lesson arrives.' }) : null),
      h('div', { class: 'rv-acts' },
        i.added && !i.paused ? link('#review-go-' + t, 'Review this topic now', 'btn btn-primary', 'play') : null,
        !i.added ? UI.btn('Add to my reviews', { kind: 'primary', icon: 'check', onclick: function () { addTopic(t, 'manual'); UI.toast(t + ' added to your reviews.'); rerender() } }) : null,
        link('#recap-' + t, 'Recap', 'btn', 'book'),
        link('#learn-' + t, 'Full lesson', 'btn', 'book'),
        link('#adaptive-' + t, 'Practise', 'btn', 'target'),
        i.added ? UI.btn(i.paused ? 'Resume' : 'Pause', { icon: i.paused ? 'play' : 'pause', onclick: function () { pauseTopic(t, !i.paused); UI.toast(i.paused ? t + ' is back in your reviews.' : t + ' is paused.'); rerender() } }) : null,
        i.added ? UI.btn('Remove from reviews', { kind: 'ghost', icon: 'trash', onclick: function () {
          UI.confirm('Remove ' + t + ' from your reviews?', 'Its review progress is deleted, and it is not added again automatically. To keep the progress, pause it instead.', 'Remove', true).then(function (yes) { if (yes) { removeTopic(t); UI.toast(t + ' removed from your reviews.'); rerender() } })
        } }) : null)))
    var groups = {}
    items.forEach(function (it) { (groups[it.kind] = groups[it.kind] || []).push(it) })
    var sec = h('section', { class: 'section rv-sec', 'aria-labelledby': 'rv-items-h' }, h('div', { class: 'section-head' }, h('h2', { id: 'rv-items-h', text: 'Review items (' + items.length + ')' }),
      h('p', { text: items.length ? 'Each item and when you will see it next.' : 'This topic has no review items yet.' })))
    KIND_ORDER.forEach(function (k) {
      if (!groups[k]) return
      sec.appendChild(h('div', { class: 'card rv-group' }, h('h3', { text: KIND_PLURAL[k] + ' (' + groups[k].length + ')' }),
        h('ul', { class: 'rv-items' }, groups[k].map(function (it) {
          var s = R.states[it.id], state = !s ? h('span', { class: 'chip', text: 'New' }) : s[PHASE] === 1 ? h('span', { class: 'chip chip-warn', text: 'Learning' }) : s[DUE] <= d ? h('span', { class: 'chip chip-accent', text: 'Due today' }) : h('span', { class: 'chip', text: 'Due ' + dayText(s[DUE], d) })
          return h('li', null, h('span', { class: 'rv-item-text', text: shortText(it) }), h('span', { class: 'rv-item-state' }, state, s ? strengthChip(strengthLabel(retention(s, d))) : null, isTricky(s) ? h('span', { class: 'chip chip-bad', text: 'Tricky' }) : null))
        }))))
    })
    body.appendChild(sec)
    if (App.footer) body.appendChild(App.footer())
  }

  // ---------- recap ----------
  /** The two-minute version of a topic's lesson (or of its review card while the lesson is not written). opts: { inDialog } */
  function recapBody(t, opts) {
    opts = opts || {}
    var l = lessonOf(t), n = B().notes ? B().notes[t] : null, box = h('div', { class: 'rv-recap-body' }), hn = opts.inDialog ? 'h3' : 'h2', hs = opts.inDialog ? 'h4' : 'h3'
    function sec(title, child, cls) { return child ? h('section', { class: 'rv-rsec ' + (cls || '') }, h(hn, { text: title }), child) : null }
    function list(items, cls) { items = arr(items).filter(Boolean); return items.length ? h('ul', { class: 'rv-rlist ' + (cls || '') }, items.map(function (x) { return h('li', { rich: x }) })) : null }
    if (l) {
      UI.add(box, sec('The big ideas', list(l.summary, 'rv-summary')))
      var eqs = arr(l.equations).filter(function (e) { return isObj(e) && e.eq })
      if (eqs.length) {
        UI.add(box, sec('Key equations', h('div', { class: 'rv-eqs' }, eqs.map(function (e, k) {
          var why = h('div', { class: 'rv-why', hidden: true, id: 'rv-why-' + (opts.inDialog ? 'd' : 'p') + k }, h('div', { class: 'read', rich: e.why }), figs(e.figures))
          var tog = e.why ? h('button', { type: 'button', class: 'btn btn-sm rv-why-btn', 'aria-expanded': 'false', 'aria-controls': why.id, onclick: function () { var open = why.hidden; why.hidden = !open; tog.setAttribute('aria-expanded', open ? 'true' : 'false'); tog.querySelector('span').textContent = open ? 'Hide why it works' : 'Why it works' } }, UI.icon('bulb'), h('span', { text: 'Why it works' })) : null
          return h('div', { class: 'rv-eq' }, h(hs, { class: 'rv-eq-name', rich: e.name || '' }), h('p', { class: 'rv-eq-big', rich: e.eq }),
            e.meaning ? h('p', { class: 'rv-eq-sub' }, h('b', { text: 'Symbols. ' }), h('span', { rich: e.meaning })) : null,
            e.when ? h('p', { class: 'rv-eq-sub' }, h('b', { text: 'When to use it. ' }), h('span', { rich: e.when })) : null,
            arr(e.forms).length ? h('p', { class: 'rv-eq-sub' }, h('b', { text: 'Other forms. ' }), arr(e.forms).map(function (f, j) { return h('span', { class: 'rv-form' }, j ? ' · ' : '', h('span', { rich: f })) })) : null,
            tog, why)
        }))))
      }
      var terms = arr(l.terms).filter(function (x) { return isObj(x) && x.term })
      if (terms.length) UI.add(box, sec('Key terms', h('dl', { class: 'rv-terms' }, terms.map(function (x) { return [h('dt', { rich: x.term }), h('dd', { rich: x.def })] }))))
      var ms = arr(l.mistakes).filter(function (x) { return isObj(x) && x.wrong })
      if (ms.length) UI.add(box, sec('Common mistakes', h('ul', { class: 'rv-mistakes' }, ms.map(function (x) { return h('li', null, h('p', { class: 'rv-wrong' }, h('b', { text: 'Not this: ' }), h('span', { rich: x.wrong })), h('p', { class: 'rv-right' }, h('b', { text: 'But this: ' }), h('span', { rich: x.right }))) }))))
      UI.add(box, sec('Little things to remember', list(l.details)))
      if (l.exam) UI.add(box, sec('On the AP exam', h('div', { class: 'read rv-exam', rich: l.exam })))
    } else if (n) {
      box.appendChild(h('p', { class: 'note', text: 'The lesson for this topic is on its way, so this recap comes from its review card.' }))
      UI.add(box, sec('The big idea', h('p', { class: 'read', rich: n.summary })))
      UI.add(box, sec('What you must know', list(n.mustKnow)))
      UI.add(box, sec('Formulas and relationships', list(n.formulas, 'rv-formulas')))
      UI.add(box, sec('Mistakes that cost points', list(n.traps)))
      if (n.tip) UI.add(box, sec('On the AP exam', h('p', { rich: n.tip })))
    } else box.appendChild(h('p', { class: 'muted', text: 'There is no lesson or review card for this topic yet.' }))
    return box
  }
  function recapLinks(t, inDialog) {
    var b = B()
    return h('div', { class: 'rv-acts rv-recap-acts' },
      link('#learn-' + t, 'Full lesson', 'btn btn-sm', 'book'),
      inDialog ? null : link(R.main && R.main.topics[t] && !R.main.topics[t].p ? '#review-go-' + t : '#review-' + t, 'Review this topic', 'btn btn-sm', 'refresh'),
      inDialog ? null : link('#adaptive-' + t, 'Practise', 'btn btn-sm', 'target'),
      !inDialog && b.notes && b.notes[t] && App.openNote ? UI.btn('Review card', { cls: 'btn-sm', icon: 'list', onclick: function () { App.openNote(t) } }) : null,
      !inDialog && whyCount(t) ? allWhyBtn() : null,
      inDialog ? null : UI.btn('Print', { cls: 'btn-sm', kind: 'ghost', onclick: function () { try { g.print() } catch (e) {} } }))
  }
  function whyCount(t) { var l = lessonOf(t); return l ? arr(l.equations).filter(function (e) { return isObj(e) && e.eq && e.why }).length : 0 }
  /** Opens (or closes) every "Why it works" of the recap at once, so they can be read in one go and are printed too. */
  function allWhyBtn() {
    var b = h('button', { type: 'button', class: 'btn btn-sm rv-allwhy', 'aria-pressed': 'false', onclick: function () {
      var open = b.getAttribute('aria-pressed') !== 'true'
      Array.prototype.forEach.call(document.querySelectorAll('.recap .rv-why-btn'), function (x) { if ((x.getAttribute('aria-expanded') === 'true') !== open) x.click() })
      b.setAttribute('aria-pressed', open ? 'true' : 'false'); b.querySelector('span').textContent = open ? 'Hide the reasons' : 'Show every “why it works”'
    } }, UI.icon('bulb'), h('span', { text: 'Show every “why it works”' }))
    return b
  }
  function drawRecap(el, arg) {
    var b = B(), t = arg.topic, tp = b.topic[t], page = h('div', { class: 'page page-narrow recap fade-in' })
    var H = hero(crumbs([['Daily review', '#review'], ['Recap · Unit ' + tp.unit]]), tp.id + ' ' + tp.name, 'The two-minute version of the lesson, for coming back to it later.')
    page.appendChild(H.el)
    var body = h('div', { class: 'rv-body' })
    page.appendChild(body)
    el.appendChild(page)
    focus(H.h1)
    var seq = ++drawSeq
    body.appendChild(loadingBox('Loading the recap…'))
    // the recap needs only the unit's lessons (not its recall cards), and not the saved review progress
    loadIndexes().then(function () { return loadLessons(tp.unit) }).then(function () { return loadDocs() }).then(function () {
      if (seq !== drawSeq || !page.isConnected) return
      UI.clear(body)
      body.appendChild(recapLinks(t))
      body.appendChild(recapBody(t))
      if (App.footer) body.appendChild(App.footer())
    })
  }
  function openRecapDialog(t) {
    var body = h('div', { class: 'rv-recap-dlg' }, recapLinks(t, true), recapBody(t, { inDialog: true }))
    return UI.dialog({ title: 'Recap: ' + tName(t), body: body, side: true, wide: true })
  }

  // ---------- session ----------
  function drawSession(el, arg) {
    var sc = { topic: arg.topic || null, unit: arg.unit || null, early: !!arg.early }
    var page = shell('rv-session')
    var title = sc.topic ? 'Review ' + sc.topic : sc.unit ? 'Review Unit ' + sc.unit : 'Daily review'
    var head = h('div', { class: 'rv-sess-head' }, crumbs([['Daily review', '#review'], [sc.topic ? tName(sc.topic) : sc.unit ? 'Unit ' + sc.unit : 'Session']]))
    page.appendChild(head)
    var live = h('div', { class: 'sr-only', role: 'status', 'aria-live': 'polite', id: 'rv-live' })
    var body = h('div', { class: 'rv-sess-body' })
    page.appendChild(live)
    page.appendChild(body)
    el.appendChild(page)
    var ctl = { live: live, body: body, page: page, title: title, sc: sc, keys: null }
    function onKey(ev) { if (ctl.keys) ctl.keys(ev) }
    document.addEventListener('keydown', onKey)
    setCleanup(function () { document.removeEventListener('keydown', onKey) })
    after(el, page, body, function () {
      // only the unit files of the items in this session are read (prepareSession)
      body.appendChild(loadingBox())
      prepareSession(sc, null, true).then(function () {
        if (!page.isConnected) return
        drawStep(ctl, true)
      })
    })
  }
  function say(ctl, msg) { ctl.live.textContent = ''; setTimeout(function () { ctl.live.textContent = msg }, 30) }
  function sessionItem(id) { var it = itemById(id); return it }
  function drawStep(ctl, first) {
    var s = R.session, body = ctl.body
    UI.clear(body)
    ctl.keys = null
    // skip ids whose item has gone (data changed) or whose topic was paused or removed meanwhile
    while (s.pos < s.items.length && !sessionItem(s.items[s.pos])) s.items.splice(s.pos, 1)
    if (!s.items.length) return drawEmpty(ctl)
    if (s.pos >= s.items.length) return drawEnd(ctl)
    var it = sessionItem(s.items[s.pos])
    if (it.stub && !unitFailed(it.unit)) { // its unit's files are not read yet: read them, then draw (an item that has gone is skipped)
      body.appendChild(loadingBox())
      loadUnitData(it.unit).then(function () { if (ctl.page.isConnected && R.session === s) drawStep(ctl, first) })
      return
    }
    if (!s.cur || s.cur.id !== it.id || s.cur.pos !== s.pos) s.cur = { id: it.id, pos: s.pos, step: 0, ticks: {}, pick: null, chk: null, guessed: false, why: false }
    drawItem(ctl, it, first)
  }
  function drawEmpty(ctl) {
    var sc = ctl.sc, sm = summary(), box = h('div', { class: 'card rv-end' })
    var h2 = h('h1', { text: sm.addedTopics ? 'Nothing to review right now' : 'Nothing in your reviews yet' })
    box.appendChild(h2)
    box.appendChild(h('p', { class: 'muted', text: !sm.addedTopics ? 'Add the topics you have learned on the Daily review page, and their items start coming back.' : sc.topic ? 'This topic has no review items yet.' : (sm.nextDueDay !== null ? 'Your next review is ' + dayText(sm.nextDueDay) + '. ' : '') + (newLeft() ? 'Add more topics to get new items.' : 'Today\'s new items are done; more join tomorrow.') }))
    box.appendChild(h('div', { class: 'rv-acts' }, link('#review', 'Back to Daily review', 'btn btn-primary', 'left')))
    ctl.body.appendChild(box)
    focus(h2)
  }
  function drawEnd(ctl) {
    var s = R.session, sc = ctl.sc, ids = Object.keys(s.first), n = ids.length, rem = ids.filter(function (id) { return s.first[id] >= 2 }).length
    s.ended = true
    if (Store && typeof Store.flushAll === 'function') try { Store.flushAll() } catch (e) {} // a natural moment to make sure the session is saved
    // what "Keep going" would bring in this scope, and what is due elsewhere (a topic or unit session leaves the rest waiting)
    var sm = summary(), more = sessionList(sc, s).length, scoped = sc.topic || sc.unit, elsewhere = scoped ? sm.due - topicsDue(scopeTopics(sc)) : 0
    var missed = ids.filter(function (id) { return s.first[id] === 1 }).map(itemById).filter(Boolean)
    var h1 = h('h1', { text: n ? 'Session done' : 'Nothing was reviewed' })
    var next = more ? plural(more, 'more item') + ' ' + (more === 1 ? 'is' : 'are') + ' ready if you want to keep going.'
      : elsewhere > 0 ? plural(elsewhere, 'review') + ' ' + (elsewhere === 1 ? 'is' : 'are') + ' still due today in your other topics.'
      : sm.due > 0 ? 'The items you missed three times come back in your next review today, after a break.'
      : sm.nextDueDay !== null ? 'Next review: ' + dayText(sm.nextDueDay) + '. Short daily sessions work better than long, rare ones.' : 'Add more topics when you learn them, and they join your reviews.'
    var box = h('div', { class: 'card rv-end' }, h1,
      h('dl', { class: 'rv-stats rv-end-stats' },
        h('div', null, h('dt', { text: 'Reviewed' }), h('dd', { class: 'num', text: String(n) })),
        h('div', null, h('dt', { text: 'Remembered' }), h('dd', { class: 'num', text: rem + (n ? ' (' + Math.round(rem / n * 100) + '%)' : '') })),
        h('div', null, h('dt', { text: 'Streak' }), h('dd', { class: 'num', text: plural(sm.streak, 'day') }))),
      h('p', { text: next }),
      h('div', { class: 'rv-acts' },
        more ? UI.btn('Keep going', { kind: 'primary', icon: 'play', onclick: function () { keepGoing(ctl, sc, s) } }) : null,
        !more && elsewhere > 0 ? link('#review-go', 'Start the daily review', 'btn btn-primary', 'play') : null,
        link('#review', 'Back to Daily review', more || elsewhere > 0 ? 'btn' : 'btn btn-primary', 'left'),
        sc.topic && !missed.length ? link('#recap-' + sc.topic, 'Recap', 'btn', 'book') : null))
    if (missed.length) box.appendChild(missedList(missed))
    ctl.body.appendChild(box)
    say(ctl, 'Session done. ' + n + ' reviewed, ' + rem + ' remembered.')
    focus(h1)
  }
  /** "Keep going": the next session of the scope, drawn at once when its items are loaded, else after their unit files are read. */
  function keepGoing(ctl, sc, prev) {
    var next = newSession(sc, prev)
    if (sessionReady(next)) return drawStep(ctl, true)
    UI.clear(ctl.body)
    ctl.body.appendChild(loadingBox())
    prepareSession(sc, prev, true).then(function () { if (ctl.page.isConnected) drawStep(ctl, true) })
  }
  function topicsDue(topics) { var d = today(), n = 0; topics.forEach(function (t) { itemsOf(t).forEach(function (it) { var st = R.states[it.id]; if (st && st[DUE] <= d) n++ }) }); return n }
  /** "Worth a second look": the items missed on the first try this session, by topic, with the way back to the recap and the lesson. */
  function missedList(items) {
    var by = {}, order = []
    items.forEach(function (it) { if (!by[it.topic]) { by[it.topic] = []; order.push(it.topic) } by[it.topic].push(it) })
    return h('section', { class: 'rv-missed', 'aria-labelledby': 'rv-missed-h' }, h('h2', { id: 'rv-missed-h', text: 'Worth a second look' }),
      h('p', { class: 'fine', text: 'You missed these on the first try. They come back soon; a two-minute recap now helps them stick.' }),
      h('ul', { class: 'rv-missed-list' }, order.map(function (t) {
        return h('li', null, h('div', { class: 'rv-missed-head' }, h('b', { text: tName(t) }),
          h('span', { class: 'rv-acts' }, link('#recap-' + t, 'Recap', 'btn btn-sm', 'book', tName(t)), hasLesson(t) ? link('#learn-' + t, 'Lesson', 'btn btn-sm', null, tName(t)) : null)),
          h('ul', { class: 'rv-missed-items' }, by[t].slice(0, 6).map(function (it) { return h('li', null, h('span', { class: 'chip', text: KIND[it.kind] }), ' ', h('span', { text: shortText(it) })) })))
      })))
  }
  /** The progress line, topic chip and the small tools above every item. */
  function itemHead(ctl, it) {
    var s = R.session, n = s.items.length, k = s.pos + 1
    return h('div', { class: 'rv-ihead' },
      h('div', { class: 'rv-prog' }, h('span', { class: 'rv-prog-text num', text: k + ' of ' + n }),
        h('div', { class: 'rv-prog-bar', role: 'progressbar', 'aria-label': 'Session progress', 'aria-valuemin': '0', 'aria-valuemax': String(n), 'aria-valuenow': String(k - 1), 'aria-valuetext': (k - 1) + ' of ' + n + ' done' }, h('i', { style: { width: Math.round((k - 1) / n * 100) + '%' } }))),
      h('div', { class: 'rv-ichips' },
        h('a', { href: '#review-' + it.topic, class: 'chip chip-accent rv-topic-chip', title: tName(it.topic) }, h('span', { text: tName(it.topic) })),
        h('span', { class: 'chip', text: KIND[it.kind] }),
        s.seen[it.id] ? h('span', { class: 'chip chip-warn', text: 'Again: one more try' }) : !R.states[it.id] ? h('span', { class: 'chip', text: 'New' }) : null,
        h('span', { class: 'spacer' }),
        UI.btn('Quick recap', { cls: 'btn-sm', kind: 'ghost', icon: 'book', aria: 'Quick recap of ' + tName(it.topic), onclick: function () { openRecapDialog(it.topic) } }),
        link('#review', 'End', 'btn btn-sm btn-ghost', 'x', 'end this session')))
  }
  function block(cls, title, child, id) { return h('div', { class: 'rv-block ' + (cls || '') }, title ? h('h3', { class: 'rv-block-h', id: id || null, tabindex: id ? '-1' : null, text: title }) : null, child) }
  function richBlock(src, cls) { return h('div', { class: 'read ' + (cls || ''), rich: src }) }
  /** Draws the current item. Self-graded items: prompt → reveal (steps) → answer, checklist and grade buttons. Auto items: choices → check → feedback → next. */
  function drawItem(ctl, it, first) {
    var d = it.data || {}, card = h('article', { class: 'sheet rv-card rv-k-' + it.kind, 'aria-labelledby': 'rv-q-h' })
    ctl.body.appendChild(itemHead(ctl, it))
    ctl.body.appendChild(card)
    var qh, prompt = h('div', { class: 'rv-prompt' })
    function H2(text, richSrc) { qh = h('h2', { id: 'rv-q-h', class: 'rv-q', text: richSrc ? null : text, rich: richSrc || null }); return qh }
    switch (it.kind) {
      case 'term': prompt.appendChild(H2(null, 'What does <b>' + d.term + '</b> mean?')); break
      case 'eq': prompt.appendChild(H2(null, d.name ? 'Equation: <b>' + d.name + '</b>' : 'An equation from ' + tName(it.topic))); prompt.appendChild(h('p', { class: 'rv-ask', text: 'From memory: write it, say what each symbol means, why it works and when you can use it.' })); break
      case 'setup': prompt.appendChild(H2('Set it up')); prompt.appendChild(h('p', { class: 'fine rv-eqref' }, 'Using ', h('b', { rich: (it.eq && (it.eq.name || it.eq.eq)) || 'the equation' }))); prompt.appendChild(richBlock(d.situation, 'rv-situation')); prompt.appendChild(h('p', { class: 'fine', text: 'Write the setup, with numbers and units, before you look.' })); break
      case 'example': prompt.appendChild(H2(null, d.title ? 'Worked example: ' + d.title : 'Worked example')); prompt.appendChild(richBlock(d.problem)); UI.add(prompt, figs(d.figures)); prompt.appendChild(h('p', { class: 'fine', text: 'Try it on paper first, then check it one step at a time.' })); break
      case 'mistake': prompt.appendChild(H2('What is wrong with this?')); prompt.appendChild(h('blockquote', { class: 'rv-wrong-q', rich: d.wrong })); break
      case 'summary': prompt.appendChild(H2('Without looking, what are the main ideas of ' + tName(it.topic) + '?')); prompt.appendChild(h('p', { class: 'fine', text: 'Say or jot them down, then check them off the list.' })); break
      case 'check': prompt.appendChild(H2('Quick check')); prompt.appendChild(richBlock(d.q)); UI.add(prompt, figs(d.figures)); break
      case 'question': break
      default: // recall cards
        prompt.appendChild(H2(KIND[it.kind] + ' card')); prompt.appendChild(richBlock(d.q)); UI.add(prompt, figs(d.figures))
    }
    card.appendChild(prompt)
    if (it.auto) drawAuto(ctl, it, card, prompt)
    else drawSelf(ctl, it, card)
    if (first !== 'keep') focus(first === 'answer' ? card.querySelector('#rv-ans-h') : first === 'fb' ? card.querySelector('#rv-fb-h') : first === 'res' ? card.querySelector('#rv-res-h') : qh || card.querySelector('h2'))
  }
  // ----- self-graded -----
  function drawSelf(ctl, it, card) {
    var c = R.session.cur, d = it.data || {}, acts = h('div', { class: 'q-actions rv-acts-main' })
    function reveal(step, to) { c.step = step; drawStepRefresh(ctl, to || 'answer') }
    if (it.kind === 'setup') {
      if (c.step >= 1) card.appendChild(block('rv-ans', null, h('div', null, h('h3', { id: 'rv-ans-h', class: 'rv-block-h', tabindex: '-1', text: 'The setup' }), richBlock(d.setup, 'rv-math'))))
      if (c.step >= 2) card.appendChild(block('rv-res', 'The result', h('p', { class: 'rv-result', rich: d.result }), 'rv-res-h'))
      if (c.step === 0) { acts.appendChild(primary('Show the setup', function () { reveal(1) })); card.appendChild(acts); hint(acts, 'Space'); return setKeys(ctl, function () { reveal(1) }) }
      if (c.step === 1) { acts.appendChild(primary('Show the result', function () { reveal(2, 'res') })); card.appendChild(acts); hint(acts, 'Space'); return setKeys(ctl, function () { reveal(2, 'res') }) }
    } else if (it.kind === 'example') {
      var steps = arr(d.steps), shown = Math.min(c.step, steps.length)
      if (shown) card.appendChild(block('rv-ans', null, h('div', null, h('h3', { id: 'rv-ans-h', class: 'rv-block-h', tabindex: '-1', text: 'Steps' }),
        h('ol', { class: 'rv-steps' }, steps.slice(0, shown).map(function (st, k) { return h('li', { class: 'read', rich: st, id: 'rv-step-' + k, tabindex: '-1' }) })))))
      if (c.step > steps.length || (!steps.length && c.step)) card.appendChild(block('rv-res', 'Answer', h('p', { class: 'rv-result', rich: d.answer || '' }), 'rv-res-h'))
      if (c.step <= steps.length && steps.length) {
        var nextStep = function () { c.step++; drawStepRefresh(ctl, 'keep'); var el = document.getElementById('rv-step-' + (c.step - 1)); if (el && c.step <= steps.length) focus(el); else focus(document.getElementById('rv-res-h') || document.getElementById('rv-ans-h')) }
        acts.appendChild(primary(c.step < steps.length ? (c.step ? 'Show next step' : 'Show the first step') : 'Show the answer', nextStep))
        acts.appendChild(UI.btn('Show all steps', { onclick: function () { c.step = steps.length + 1; drawStepRefresh(ctl, 'answer') } }))
        card.appendChild(acts); hint(acts, 'Space')
        return setKeys(ctl, nextStep)
      }
      if (!steps.length && !c.step) { acts.appendChild(primary('Show the answer', function () { reveal(1) })); card.appendChild(acts); return setKeys(ctl, function () { reveal(1) }) }
    } else {
      if (!c.step) {
        acts.appendChild(primary('Show answer', function () { reveal(1) }))
        card.appendChild(acts); hint(acts, 'Space')
        return setKeys(ctl, function () { reveal(1) })
      }
      card.appendChild(answerBlock(it))
    }
    // the checklist and the grade buttons
    var points = it.kind === 'summary' ? arr(d.points) : it.src === 'R' ? arr(d.points) : []
    var sug = h('p', { class: 'rv-suggest', 'aria-live': 'polite' })
    var gradeRow = h('div', { class: 'rv-grades', role: 'group', 'aria-label': 'How well did you remember it?' })
    // no suggestion until the student has ticked something: an untouched list would otherwise suggest Again before they look
    function suggested() { var got = points.filter(function (p, k) { return c.ticks[k] }).length; return c.touched ? suggestGrade(got, points.length) : null }
    function drawGrades() {
      UI.clear(gradeRow)
      var sg = suggested(), pv = preview(R.states[it.id] || null, today(), schedOpts(it))
      sug.textContent = sg ? 'Suggested: ' + GRADES[sg - 1].label + ' (' + points.filter(function (p, k) { return c.ticks[k] }).length + ' of ' + points.length + ' points).' : ''
      GRADES.forEach(function (gd, k) {
        gradeRow.appendChild(h('button', { type: 'button', class: 'btn rv-grade rv-grade-' + gd.g + (sg === gd.g ? ' btn-primary is-suggested' : ''), 'data-grade': gd.g, 'aria-keyshortcuts': String(gd.g), title: gd.hint, onclick: function () { doGrade(ctl, it, gd.g) } },
          h('span', { class: 'rv-grade-l' }, h('kbd', { 'aria-hidden': 'true', text: String(gd.g) }), ' ', gd.label), h('span', { class: 'rv-grade-i', text: fmtIvl(pv[k]) }),
          sg === gd.g ? h('span', { class: 'sr-only', text: ' (suggested)' }) : null))
      })
    }
    if (points.length) {
      card.appendChild(h('fieldset', { class: 'rv-points' }, h('legend', { text: it.kind === 'summary' ? 'Tick the ideas you remembered' : 'Tick the key points you got' }),
        h('p', { class: 'fine rv-points-hint', text: 'Compare with the answer above. A grade is suggested from what you tick.' }),
        h('ul', null, points.map(function (p, k) {
          var cb = h('input', { type: 'checkbox', id: 'rv-pt-' + k })
          cb.checked = !!c.ticks[k]
          cb.addEventListener('change', function () { c.ticks[k] = cb.checked; c.touched = true; drawGrades() })
          return h('li', null, h('label', { class: 'check', for: 'rv-pt-' + k }, cb, h('span', { rich: p })))
        }))))
    }
    card.appendChild(h('div', { class: 'rv-grade-box' }, h('h3', { class: 'rv-block-h', text: 'How well did you remember it?' }), sug, gradeRow,
      h('p', { class: 'kbd-hint' }, 'Keys: ', kbd('1'), ' Again, ', kbd('2'), ' Hard, ', kbd('3'), ' Good, ', kbd('4'), ' Easy')))
    drawGrades()
    setKeys(ctl, null, function (gr) { doGrade(ctl, it, gr) })
  }
  function answerBlock(it) {
    var d = it.data || {}, box = h('div', { class: 'rv-block rv-ans' }, h('h3', { id: 'rv-ans-h', class: 'rv-block-h', tabindex: '-1', text: it.kind === 'summary' ? 'The main ideas' : 'Answer' }))
    switch (it.kind) {
      case 'term': box.appendChild(h('p', { class: 'read' }, h('b', { rich: d.term }), ': ', h('span', { rich: d.def }))); break
      case 'mistake': box.appendChild(h('p', { class: 'read rv-right', rich: d.right })); break
      case 'summary': break
      case 'eq':
        box.appendChild(h('p', { class: 'rv-eq-big', rich: d.eq }))
        if (d.meaning) box.appendChild(h('p', { class: 'rv-eq-sub' }, h('b', { text: 'Symbols. ' }), h('span', { rich: d.meaning })))
        if (d.when) box.appendChild(h('p', { class: 'rv-eq-sub' }, h('b', { text: 'When to use it. ' }), h('span', { rich: d.when })))
        if (arr(d.forms).length) box.appendChild(h('p', { class: 'rv-eq-sub' }, h('b', { text: 'Other forms. ' }), arr(d.forms).map(function (f, j) { return h('span', null, j ? ' · ' : '', h('span', { rich: f })) })))
        if (d.why) {
          var c = R.session.cur, why = h('div', { class: 'rv-why', id: 'rv-why-s', hidden: !c.why }, h('div', { class: 'read', rich: d.why }), figs(d.figures))
          var tog = h('button', { type: 'button', class: 'btn btn-sm rv-why-btn', 'aria-expanded': c.why ? 'true' : 'false', 'aria-controls': 'rv-why-s', onclick: function () { c.why = !c.why; why.hidden = !c.why; tog.setAttribute('aria-expanded', c.why ? 'true' : 'false'); tog.querySelector('span').textContent = c.why ? 'Hide why it works' : 'Why it works' } }, UI.icon('bulb'), h('span', { text: c.why ? 'Hide why it works' : 'Why it works' }))
          box.appendChild(tog); box.appendChild(why)
        }
        break
      default: // recall cards
        box.appendChild(richBlock(d.a))
        UI.add(box, figs(d.answerFigures))
        if (it.kind === 'connect' || arr(d.links).length) {
          var b = B(), links = arr(d.links).filter(function (t) { return b.topic[t] })
          if (links.length) box.appendChild(h('p', { class: 'rv-links' }, h('span', { class: 'fine', text: 'Connects to: ' }), links.map(function (t) { return h('a', { href: '#recap-' + t, class: 'chip chip-accent', text: tName(t) }) })))
        }
    }
    return box
  }
  function primary(label, fn) { return UI.btn(label, { kind: 'primary', cls: 'rv-reveal', onclick: fn }) }
  function hint(acts, key) { acts.appendChild(h('span', { class: 'kbd-hint' }, 'Key: ', kbd(key), ' or ', kbd('Enter'))) }
  function drawStepRefresh(ctl, to) { UI.clear(ctl.body); drawItem(ctl, sessionItem(R.session.items[R.session.pos]), to) }
  /** Keyboard: Space or Enter runs the main action (unless a control has focus, which handles its own keys); 1–4 grade or choose. */
  function setKeys(ctl, main, onNum, extra) {
    ctl.keys = function (ev) {
      // a held-down key repeats: it must not reveal, grade and skip several cards in one press
      if (ev.defaultPrevented || ev.repeat || ev.altKey || ev.ctrlKey || ev.metaKey || (UI.layerOpen && UI.layerOpen())) return
      var t = ev.target, tag = t && t.tagName, onControl = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY' || (t && t.isContentEditable)
      if (tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && t.type !== 'checkbox' && t.type !== 'radio')) return
      if ((ev.key === ' ' || ev.key === 'Enter') && main && !onControl) { ev.preventDefault(); main(); return }
      if (onNum && /^[1-4]$/.test(ev.key)) { ev.preventDefault(); onNum(+ev.key); return }
      if (extra) extra(ev, onControl)
    }
  }
  function doGrade(ctl, it, gr) {
    var s = R.session, first = !s.first.hasOwnProperty(it.id)
    var ns = grade(it, gr, first)
    if (first) s.first[it.id] = gr
    if (s.reviewed.indexOf(it.id) < 0) s.reviewed.push(it.id)
    s.seen[it.id] = (s.seen[it.id] || 0) + (gr === 1 ? 1 : 0)
    if (gr === 1 && s.seen[it.id] <= MAX_AGAIN) { // back in a few cards (or right away when nothing else is left)
      var gap = againGap(it.id, s.seen[it.id]), at = Math.min(s.items.length, s.pos + 1 + gap)
      s.items.splice(at, 0, it.id)
      say(ctl, 'Again. It comes back in a few cards.')
    } else if (gr === 1) { // a third miss in one sitting: a break helps more than another try now
      say(ctl, 'Again. It is due again today, in your next review.')
    } else {
      delete s.seen[it.id]
      say(ctl, GRADES[gr - 1].label + '. Next review ' + (ns[DUE] - today() === 1 ? 'tomorrow' : 'in ' + fmtIvl(ns[DUE] - today())) + '.')
    }
    s.pos++
    s.cur = null
    drawStep(ctl, true)
  }
  // ----- graded automatically -----
  function drawAuto(ctl, it, card, prompt) {
    var c = R.session.cur
    if (it.kind === 'question') return drawQuestion(ctl, it, card, prompt)
    var d = it.data, choices = arr(d.choices), key = d.answer, chk = c.chk
    var list = h('div', { class: 'choices rv-choices', role: 'group', 'aria-label': 'Answer choices' })
    choices.forEach(function (txt, k) {
      var picked = (chk !== null ? chk : c.pick) === k, right = chk !== null && k === key, wrong = chk !== null && picked && k !== key
      list.appendChild(h('div', { class: 'choice-row' }, h('button', { type: 'button', class: 'choice' + (right ? ' is-right' : '') + (wrong ? ' is-wrong' : ''), 'data-pos': k, 'aria-pressed': picked ? 'true' : 'false', disabled: chk !== null,
        onclick: function () { c.pick = k; drawStepRefresh(ctl, 'keep'); var b2 = ctl.body.querySelector('.choice[data-pos="' + k + '"]'); if (b2) b2.focus() } },
        h('span', { class: 'letter', text: LETTERS[k] }), h('span', { class: 'choice-body' }, h('span', { class: 'choice-text read', rich: txt }),
          right ? h('span', { class: 'choice-tag' }, UI.icon('check', 15), picked ? 'Your answer, correct' : 'Correct answer') : wrong ? h('span', { class: 'choice-tag' }, UI.icon('x', 15), 'Your answer') : null))))
    })
    card.appendChild(list)
    if (chk === null) return autoActions(ctl, it, card, choices.length, function () { return c.pick }, null)
    var ok = chk === key, rs = arr(d.rationales)
    var fb = h('div', { class: 'rv-block rv-fb ' + (ok ? 'is-ok' : 'is-no') }, h('h3', { id: 'rv-fb-h', class: 'rv-block-h', tabindex: '-1' }, UI.icon(ok ? 'check' : 'x', 16), h('span', { text: ok ? 'Correct' : 'Not quite: the answer is ' + LETTERS[key] })),
      !ok && rs[chk] ? h('p', { class: 'read' }, h('b', { text: 'Why ' + LETTERS[chk] + ' is not right. ' }), h('span', { rich: rs[chk] })) : null,
      rs[key] ? h('p', { class: 'read' }, h('b', { text: 'Why ' + LETTERS[key] + ' is right. ' }), h('span', { rich: String(rs[key]).replace(/^\s*Correct\.\s*/i, '') })) : null)
    card.appendChild(fb)
    autoAfter(ctl, it, card, ok)
  }
  /** The Check button (and keys 1–4 / A–D to choose) of an auto-graded item before it is answered. */
  function autoActions(ctl, it, card, n, getPick, onCheck) {
    var c = R.session.cur
    function doCheck() {
      var p = getPick()
      if (typeof p !== 'number') { say(ctl, 'Choose an answer first.'); UI.toast('Choose an answer first.'); return }
      c.chk = p
      c.secs = Math.round((now() - (c.shownAt || now())) / 1000)
      if (onCheck) onCheck(p)
      if (it.kind === 'check') noteReview(it, p === it.data.answer, c.secs) // practice evidence for the course tracker
      drawStepRefresh(ctl, 'fb')
      var ok = it.kind === 'question' ? c.ok : p === it.data.answer
      say(ctl, ok ? 'Correct.' : 'Not quite.')
    }
    c.shownAt = c.shownAt || now()
    var acts = h('div', { class: 'q-actions rv-acts-main' }, UI.btn('Check answer', { kind: 'primary', icon: 'check', disabled: typeof getPick() !== 'number', onclick: doCheck }),
      h('span', { class: 'kbd-hint' }, 'Keys: ', kbd('1'), '–', kbd(String(n)), ' or ', kbd('A'), '–', kbd(LETTERS[n - 1]), ' choose, ', kbd('Enter'), ' check'))
    card.appendChild(acts)
    function choose(k) { if (k < n) { c.pick = k; drawStepRefresh(ctl, 'keep'); var b2 = ctl.body.querySelector('.choice[data-pos="' + k + '"]'); if (b2) b2.focus() } }
    setKeys(ctl, null, null, function (ev, onControl) {
      var k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key
      if (/^[1-8]$/.test(k)) { ev.preventDefault(); choose(+k - 1) }
      else if (/^[a-h]$/.test(k)) { ev.preventDefault(); choose(k.charCodeAt(0) - 97) }
      else if (ev.key === 'Enter' && (!onControl || (ev.target.classList && ev.target.classList.contains('choice')))) { ev.preventDefault(); doCheck() }
    })
  }
  /** After an auto-graded answer: "I guessed" and Next (Enter); the grade is recorded when the student moves on. */
  function autoAfter(ctl, it, card, ok) {
    var c = R.session.cur
    var cb = h('input', { type: 'checkbox', id: 'rv-guess' })
    cb.checked = !!c.guessed
    cb.addEventListener('change', function () { c.guessed = cb.checked })
    var gr = function () { return autoGrade(ok, c.guessed) }
    function next() { doGrade(ctl, it, gr()) }
    var pv = preview(R.states[it.id] || null, today(), schedOpts(it))
    card.appendChild(h('div', { class: 'q-actions rv-acts-main' },
      ok ? h('label', { class: 'check rv-guess', for: 'rv-guess' }, cb, h('span', { text: 'I guessed (counts as Hard: back in ' + fmtIvl(pv[1]) + ' instead of ' + fmtIvl(pv[2]) + ')' })) : h('p', { class: 'fine', text: 'Counts as Again: it comes back in a few cards and tomorrow.' }),
      UI.btn('Next', { kind: 'primary', iconEnd: 'right', cls: 'rv-next', onclick: next }),
      h('span', { class: 'kbd-hint' }, 'Key: ', kbd('Enter'), ' next', ok ? ', ' : '', ok ? kbd('G') : null, ok ? ' I guessed' : null)))
    setKeys(ctl, next, null, function (ev) { if (ok && (ev.key === 'g' || ev.key === 'G')) { ev.preventDefault(); cb.checked = !cb.checked; c.guessed = cb.checked } })
  }
  /** The practice question of a topic: drawn once when the item comes up (kept for resuming), shown with the app's question renderer. */
  function drawQuestion(ctl, it, card, prompt) {
    var c = R.session.cur, Engine = g.Engine
    if (!c.q) {
      var pool = questionPool(it.topic), seed = (R.main.gseq++ * 7919 + fnv(it.topic) % 7919) >>> 0
      var pk = pickQuestion({ gens: pool.gens, bank: pool.bank, used: R.main.used[it.topic], includeBank: R.main.settings.bankQs, seed: seed })
      var item = null
      try { item = pk && Engine ? Engine.itemFor(pk.id, App.S.state || {}, { shuffle: true }) : null } catch (e) { item = null }
      if (!item) { prompt.appendChild(h('p', { class: 'muted', text: 'No practice question could be drawn for this topic right now.' })); c.q = { none: true } }
      else { c.q = { id: item.id, perm: item.perm.slice() }; R.main.used[it.topic] = noteUsed(R.main.used[it.topic], pk.kind === 'gen' ? 'g.' + pk.gen : item.id); saveMain() }
    }
    if (c.q.none) { // nothing to ask: count it as seen without changing its schedule much
      card.appendChild(h('div', { class: 'q-actions' }, UI.btn('Skip', { kind: 'primary', onclick: function () { R.session.pos++; R.session.cur = null; drawStep(ctl, true) } })))
      return
    }
    var qi = Engine.itemFor(c.q.id, App.S.state || {}, { perm: c.q.perm })
    if (!qi) { c.q = { none: true }; return drawQuestion(ctl, it, card, prompt) }
    var key = Engine.keyPos(qi)
    var qel = App.render.question({ item: qi, index: 0, answer: c.chk !== null ? c.chk : c.pick, reveal: c.chk !== null, showMeta: false,
      onPick: c.chk === null ? function (pos) { c.pick = pos; drawStepRefresh(ctl, 'keep'); var b2 = ctl.body.querySelector('.choice[data-pos="' + pos + '"]'); if (b2) b2.focus() } : null })
    var num = qel.querySelector('.q-num')
    if (num) { num.id = 'rv-q-h'; num.textContent = qi.gen ? 'Practice question · new numbers' : 'Practice question' }
    prompt.appendChild(qel)
    if (c.chk === null) return autoActions(ctl, it, card, qi.perm.length, function () { return c.pick }, function (pos) {
      c.ok = pos === key
      if (typeof App.recordOne === 'function') try { App.recordOne(qi, pos, Math.min(900, c.secs || 0)) } catch (e) {}
    })
    var ok = c.chk === key
    var ex = App.render.explain({ item: qi, answer: c.chk })
    var fbh = h('h3', { id: 'rv-fb-h', class: 'sr-only', tabindex: '-1', text: ok ? 'Correct' : 'Not quite' })
    card.appendChild(h('div', { class: 'rv-block rv-qexplain' }, fbh, ex))
    autoAfter(ctl, it, card, ok)
  }

  // ---------- home card ----------
  /** A compact card for the home page: "N reviews due" or new items waiting, or a short invitation while nothing is added yet. It
      fills itself once the review has loaded and stays hidden when it cannot load or when everything is caught up (the header's
      Daily review link is always there). */
  function homeCard() {
    var box = h('section', { class: 'card rv-home', 'aria-labelledby': 'rv-home-h', hidden: true })
    ready().then(function (r) {
      if (!r.ok) return
      var sm = summary()
      if (sm.addedTopics && !sm.due && !sm.newToday) return
      UI.clear(box)
      box.hidden = false
      var title = !sm.addedTopics ? 'Daily review' : sm.due ? plural(sm.due, 'review') + ' due' : 'Daily review: no reviews due'
      var text = !sm.addedTopics ? 'Add the topics you have learned, and they come back just before you would forget them.' : sm.due ? 'About ' + UI.fmtMins(sm.minutes) + (sm.newToday ? ', plus ' + plural(sm.newToday, 'new item') : '') + (sm.streak ? ' · ' + plural(sm.streak, 'day') + ' streak' : '') + '.'
        : sm.newToday ? plural(sm.newToday, 'new item') + ' ready.' : sm.nextDueDay !== null ? 'Next review ' + dayText(sm.nextDueDay) + '.' : 'Add more topics as you learn them.'
      box.appendChild(h('div', { class: 'grow' }, h('h3', { id: 'rv-home-h', text: title }), h('p', { class: 'muted', text: text })))
      box.appendChild(sm.due || sm.newToday ? link('#review-go', sm.due ? 'Start review' : 'Learn new items', 'btn btn-primary', 'play') : link('#review', 'Open Daily review', 'btn', 'right'))
    })
    return box
  }
  /** A small status chip for a topic row (Learn tab, tracker): "Review: Strong" etc., or null when the topic is not added. */
  function statusChip(t) {
    if (!R.loaded || !R.main.topics[t]) return null
    var i = topicInfo(t)
    if (i.paused) return h('span', { class: 'chip rv-status-chip', text: 'Review paused' })
    return i.label ? strengthChip(i.label, 'Review') : h('span', { class: 'chip rv-status-chip', text: 'In review' })
  }

  // ---------- memory strength beside other tabs' topic and unit rows ----------
  /** One topic's memory for a row elsewhere (Learn, Topics, the course tracker): "Review: Strong" and when it comes back, in words. */
  function memNode(t, showEmpty) {
    var i = topicInfo(t)
    if (!i.added) return showEmpty ? h('span', { class: 'fine rv-mem-none', text: 'Not in Daily review yet' }) : null
    var d = today(), next = i.nextDue === null ? null : dayOf(i.nextDue)
    var when = i.paused ? '' : i.due ? plural(i.due, 'review') + ' due now' : next !== null ? 'next review ' + dayText(next, d) : 'its items join a few a day'
    return h('span', { class: 'rv-mem-in' }, statusChip(t), when ? h('span', { class: 'fine rv-mem-when', text: when }) : null)
  }
  function unitMemNode(u) {
    var i = unitInfo(u)
    if (!i.added) return h('span', { class: 'fine rv-mem-none', text: 'Daily review: no topics added yet' })
    return h('span', { class: 'rv-mem-in' }, i.label ? strengthChip(i.label, 'Review') : h('span', { class: 'chip rv-status-chip', text: 'In review' }),
      h('span', { class: 'fine rv-mem-when', text: i.added + ' of ' + plural(i.topics, 'topic') + ' in Daily review' + (i.due ? ' · ' + i.due + ' due now' : '') }))
  }
  /** An empty slot for a topic's memory (filled by fillMemory). showEmpty: say "Not in Daily review yet" for a topic not added. */
  function memSlot(t, showEmpty) { return h('span', { class: 'rv-mem', 'data-rv-topic': t, 'data-rv-empty': showEmpty ? '1' : null, hidden: true }) }
  function unitMemSlot(u) { return h('span', { class: 'rv-mem rv-mem-unit', 'data-rv-unit': String(u), hidden: true }) }
  /** Fills every memory slot inside root once the review has loaded (slots stay hidden when it cannot load). */
  function fillMemory(root) {
    if (!root) return Promise.resolve(false)
    return ready().then(function (r) {
      if (!r.ok) return false
      Array.prototype.forEach.call(root.querySelectorAll('[data-rv-topic]'), function (el) {
        var n = memNode(el.getAttribute('data-rv-topic'), el.hasAttribute('data-rv-empty'))
        UI.clear(el); if (n) el.appendChild(n); el.hidden = !n
      })
      Array.prototype.forEach.call(root.querySelectorAll('[data-rv-unit]'), function (el) {
        UI.clear(el); el.appendChild(unitMemNode(+el.getAttribute('data-rv-unit'))); el.hidden = false
      })
      return true
    })
  }

  // ---------- the header link's due count ----------
  /** "Daily review" in the header with a small count of reviews due; screen readers hear "Daily review, 12 due". */
  function paintNav() {
    var a = document.querySelector('.top-nav a[href="#review"]')
    if (!a) return
    var badge = a.querySelector('.nav-badge'), n = R.loaded ? summary().due : 0
    if (badge) { badge.textContent = n > 99 ? '99+' : String(n); badge.hidden = !n }
    // the link's name, said once (the badge itself is hidden from screen readers)
    if (n) a.setAttribute('aria-label', 'Daily review, ' + n + ' due'); else a.removeAttribute('aria-label')
    a.setAttribute('title', n ? 'Daily review: ' + plural(n, 'review') + ' due' : 'Daily review')
  }
  var navTimer = null
  function paintNavSoon() { clearTimeout(navTimer); navTimer = setTimeout(paintNav, 60) }

  // ---------- registration ----------
  function viewReview(el, arg) {
    arg = arg || {}
    var b = B()
    if (arg.go) return drawSession(el, arg)
    if (arg.topic && b && b.topic[arg.topic]) return drawTopicPage(el, arg.topic)
    drawDashboard(el, arg)
  }
  function viewRecap(el, arg) {
    arg = arg || {}
    if (!arg.topic || !B().topic[arg.topic]) return drawDashboard(el, { unknown: arg.topic || arg.unknown || '' })
    drawRecap(el, arg)
  }
  App.views.review = viewReview
  App.views.recap = viewRecap
  api.views = { review: viewReview, recap: viewRecap }
  api.homeCard = homeCard
  api.statusChip = statusChip
  api.memSlot = memSlot
  api.unitMemSlot = unitMemSlot
  api.fillMemory = fillMemory
  api.paintNav = paintNav
  api.openRecap = openRecapDialog
  api.recapBody = function (t) { return recapBody(t) }
  // Finished lessons join the review through learn.js, which calls autoAdd itself (so it can say "Added to your Daily review"),
  // and topics the course tracker newly counts as learned through track.js: one path each, no listener here.
  if (typeof App.on === 'function') {
    // The header's count: read soon after start (after the question bank and the first page), then kept current.
    // ready() needs only the saved documents and the small review index (data/recall.json), not the lessons, so it can run early.
    App.on('ready', function () { setTimeout(function () { ready().then(paintNav) }, 300) })
    App.on('recall', paintNavSoon)
  }
  if (g.document && g.document.addEventListener) g.document.addEventListener('visibilitychange', function () { if (!g.document.hidden && R.loaded) paintNavSoon() }) // a new day may have started
  // A page left open overnight may never be hidden (a desk computer, a tablet on its stand): the next page opened recounts too, so the
  // header never says nothing is due while the dashboard lists reviews.
  if (g.addEventListener) g.addEventListener('hashchange', function () { if (R.loaded) paintNavSoon() })
})(typeof window !== 'undefined' ? window : globalThis)
