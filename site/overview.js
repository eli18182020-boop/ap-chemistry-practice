/* Results tab (#overview): a dashboard of everything done so far (tests, adaptive practice, free response) by unit, topic,
   question type and difficulty, with what to work on next. The results of one test stay at #results (results.js), and the
   full list of finished tests (with Reset progress) stays on the Progress page (#history); this tab links to both.
   Data: state.seen and state.topics (every multiple-choice answer, from tests and the practice tabs), state.history (tests),
   state.adaptive (adaptive practice), state.frqLog / frqSeen / frqDraft (free response). Nothing here writes a history entry.
   The one thing this file records: time spent answering in the Adaptive tab, kept as state.adaptive.secs (the 'record'
   event carries it), so the "Time studied" tile can count practice as well as tests.
   The DOM-free helpers are App.Overview.*; the view is App.views.overview. Styles are in overview.css. */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI.h, Engine = g.Engine
  var App = g.App = g.App || {}
  App.views = App.views || {}
  var DIFF = { 1: 'Straightforward', 2: 'Exam level', 3: 'Challenging' }
  var AP_CUTS = [[0.27, 2], [0.42, 3], [0.58, 4], [0.72, 5]] // the same cut-offs as Engine.apBand
  var SHOW_WEAK = 5, MISSES = 2, TREND_MAX = 20, SECS_CAP = 900, LETTERS = 'ABCD'
  var openUnits = {} // the unit groups of the topic table opened during this visit
  App.on('reset', function () { openUnits = {} })

  // ---------- time spent in adaptive practice ----------
  App.on('record', function (r) {
    var st = App.S && App.S.state
    if (!st || !r || !('streak' in r) || !(r.secs > 0)) return // only answers from the Adaptive tab (Engine.adaptRecord results)
    var A = st.adaptive
    A.secs = Math.max(0, +A.secs || 0) + Math.min(SECS_CAP, Math.round(r.secs))
    App.saveState()
  })

  // ---------- numbers (no DOM) ----------
  function bank() { return Engine.bank() }
  /** A class-style MCQ final follows the teacher's final review (its questions and unit mix), not the AP exam: no AP estimate. */
  function classFinal(e) { return !!e && e.kind === 'classmcq' }
  /** An AP estimate only means something for a test long enough and broad enough (the same rule as a test's own results page). */
  /** A retry holds only the questions missed on another test, so its score says nothing about an AP score. */
  function retryTest(e) { return !!e && e.kind === 'retry' }
  function apEligible(e) { return !!e && !classFinal(e) && !retryTest(e) && (e.units || []).length >= 4 && (e.n >= 30 || (e.n >= 15 && e.fm > 0)) }
  /** One free-response question: its scored attempts (state.frqLog, free response scored in tests included), latest and best.
      Older saves without a log fall back to the latest score kept in frqSeen. */
  function frqRecord(st, id) {
    var log = (st.frqLog && st.frqLog[id]) || [], seen = st.frqSeen[id], latest = log.length ? log[log.length - 1] : null, best = null
    log.forEach(function (e) { if (!best || e.pts / e.max > best.pts / best.max) best = e })
    if (!latest && seen && typeof seen.pts === 'number' && seen.max) latest = best = { at: (seen.last || 0) * 86400000 + 43200000, pts: seen.pts, max: seen.max, perPart: [], old: true }
    return { id: id, log: log, latest: latest, best: best, tries: seen ? seen.n || 0 : 0, draft: !!(st.frqDraft && st.frqDraft[id]) }
  }
  /** Free-response points over the latest scored attempt of each question. */
  function frqTotals(st) {
    var B = bank(), out = { pts: 0, max: 0, scored: 0, questions: 0, allPts: 0, tried: 0 }
    Object.keys(B.frq).forEach(function (id) {
      var r = frqRecord(st, id)
      out.questions++; out.allPts += B.frq[id].points
      if (r.tries || r.latest || r.draft) out.tried++
      if (r.latest) { out.scored++; out.pts += r.latest.pts; out.max += r.latest.max }
    })
    return out
  }
  /** Multiple-choice answers recorded: all of them (tests and practice) and those given in adaptive practice. */
  function answered(st) {
    var all = 0, frq = 0
    Object.keys(st.seen).forEach(function (k) { all += (st.seen[k] && st.seen[k].n) || 0 })
    Object.keys(st.frqSeen).forEach(function (k) { frq += (st.frqSeen[k] && st.frqSeen[k].n) || 0 })
    var ad = Math.min(all, st.adaptive.n || 0)
    return { all: all, adaptive: ad, other: all - ad, frq: frq }
  }
  /** Seconds spent: answering multiple choice in finished tests, and answering in adaptive practice (recorded since this tab existed). */
  function timeStudied(st) {
    var tests = 0
    st.history.forEach(function (e) { tests += +e.secs || 0 })
    var ad = Math.max(0, +st.adaptive.secs || 0)
    return { tests: tests, adaptive: ad, all: tests + ad }
  }
  /** By question type and by difficulty, each question counted once by its latest answer (generated questions by their generator). */
  function byKind(st) {
    var B = bank(), skill = {}, diff = {}
    Object.keys(st.seen).forEach(function (k) {
      var s = st.seen[k], q = B.q[k], m
      if (!s || !s.n) return
      if (!q && (m = /^g\.([^.]+)/.exec(k)) && g.Gen) q = g.Gen.get(m[1])
      if (!q) return
      ;[[skill, q.skill], [diff, q.difficulty]].forEach(function (p) {
        if (p[1] === undefined || p[1] === null) return
        var e = p[0][p[1]] || (p[0][p[1]] = { n: 0, ok: 0 })
        e.n++; if (s.lastOk) e.ok++
      })
    })
    return { skill: skill, diff: diff }
  }
  /** The question type that cost the most: at least 3 answers and under 75% right, the lowest share. */
  function worstSkill(kind) {
    return Object.keys(kind.skill).filter(function (k) { var e = kind.skill[k]; return e.n >= 3 && e.ok / e.n < 0.75 })
      .sort(function (a, b) { return kind.skill[a].ok / kind.skill[a].n - kind.skill[b].ok / kind.skill[b].n })[0] || null
  }
  function masteredCount(st) { var tp = st.adaptive.tp; return bank().topics.filter(function (t) { return tp[t.id] && tp[t.id].mastered }).length }
  /** The seen keys of a topic whose latest answer was wrong, most recent first. */
  function recentMisses(st, keys, k) {
    return keys.map(function (key, i) { return { key: key, s: st.seen[key], i: i } })
      .sort(function (a, b) { return ((b.s && b.s.last) || 0) - ((a.s && a.s.last) || 0) || a.i - b.i }).slice(0, k)
  }
  /** Topics that "My weak topics" in adaptive practice would hold (a wrong latest answer, or still on its list and not mastered). Read only. */
  function adaptiveWeak(st) {
    var lat = Engine.latestByTopic(st), A = st.adaptive, old = Array.isArray(A.wk) ? A.wk : []
    return bank().topics.filter(function (t) { return (lat[t.id] && lat[t.id].miss.length) || (old.indexOf(t.id) >= 0 && !(A.tp[t.id] && A.tp[t.id].mastered)) }).length
  }
  /** A free-response question to score next: not scored yet first, then the most overlap with the weak topics, short before long. */
  function suggestFrq(st, weakIds) {
    var B = bank()
    return Object.keys(B.frq).map(function (id, i) {
      var f = B.frq[id], r = frqRecord(st, id)
      return { f: f, r: r, i: i, ov: f.topics.filter(function (t) { return weakIds.indexOf(t) >= 0 }).length, p: r.latest ? r.latest.pts / r.latest.max : -1 }
    }).sort(function (a, b) { return (a.r.latest ? 1 : 0) - (b.r.latest ? 1 : 0) || b.ov - a.ov || (a.r.latest ? a.p - b.p : 0) || (a.f.kind === b.f.kind ? 0 : a.f.kind === 'short' ? -1 : 1) || a.i - b.i })[0].f
  }
  /** About how many multiple-choice questions a quiz configuration asks (the same count as the quiz cards). */
  function quizSize(cfg) { return cfg.focus ? Object.keys(cfg.focus).reduce(function (t, k) { return t + cfg.focus[k] }, 0) : cfg.ids ? cfg.ids.length : cfg.nMcq || 0 }
  /** Parts of a scored attempt that did not earn every point, e.g. ['(b)', '(c)(ii)']. */
  function lostParts(f, e) {
    if (!e || !Array.isArray(e.perPart) || e.perPart.length !== f.parts.length) return []
    return f.parts.filter(function (p, i) { return e.perPart[i] < p.points }).map(function (p) { return p.label })
  }
  /** "What you need to work on": Engine.analyze's ranking (the order the follow-up quizzes use), keeping the topics with a wrong
      latest answer or weak recent results (free-response parts included). Analyze alone also lists every "shaky" topic, such as
      one answered right once. rows: Engine.topicLevels(st) and an: Engine.analyze(st, null), when already worked out.
      Returns topicLevels rows in that order. The Study guide marks and filters the same topics (App.Guide.weakMap). */
  function weakTopics(st, rows, an) {
    var byId = {}
    ;(rows || Engine.topicLevels(st)).forEach(function (r) { byId[r.id] = r })
    return (an || Engine.analyze(st, null)).weak.map(function (t) { return byId[t.id] }).filter(function (r) { return r && (r.miss.length || r.level === 'weak') })
  }
  App.Overview = { weakTopics: weakTopics, apEligible: apEligible, frqRecord: frqRecord, frqTotals: frqTotals, answered: answered, timeStudied: timeStudied, byKind: byKind,
    worstSkill: worstSkill, masteredCount: masteredCount, recentMisses: recentMisses, adaptiveWeak: adaptiveWeak, suggestFrq: suggestFrq, quizSize: quizSize, lostParts: lostParts }

  // ---------- small pieces ----------
  function shortDate(ms) { try { return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) } catch (e) { return '' } }
  function dur(secs) { return secs <= 0 ? '0 min' : secs < 60 ? 'under 1 min' : UI.fmtMins(Math.round(secs / 60)) }
  /** True when rich text already ends a sentence, so no second full stop is added after a quoted choice. */
  function endsStop(rich) { return /[.?!]$/.test(g.Rich.plain(rich)) }
  function plural(n, w, ws) { return n + ' ' + (n === 1 ? w : (ws || w + 's')) }
  function scoreCls(p) { return p >= 0.7 ? 'chip-good' : p >= 0.4 ? 'chip-warn' : 'chip-bad' }
  function link(href, text, cls, icon) { return h('a', { class: cls || '', href: href }, icon ? UI.icon(icon, 15) : null, h('span', { text: text })) }
  function section(id, title, sub) {
    var s = h('section', { class: 'section', 'aria-labelledby': id })
    s.appendChild(h('div', { class: 'section-head' }, h('h2', { id: id, text: title }), sub ? (sub.nodeType ? sub : h('p', { text: sub })) : null))
    return s
  }
  /** The status chip of a topic row (Engine.topicLevels): Strong, Mostly solid, Shaky, Needs work, Not enough answers yet, or Not tried yet. */
  function topicChip(r) { return r.n || r.fa ? App.statusChip(r) : h('span', { class: 'chip', text: 'Not tried yet' }) }
  /** The chip of a topic on the "What you need to work on" list: its status from the latest answers when one of them is wrong;
      otherwise the topic is on the list for its recent results (free-response points lost, earlier misses), and "Needs work"
      says so, where the latest-answer status would read "Strong" or "Not enough answers yet". The Study guide uses it too. */
  function weakChip(r) { return r.miss.length ? App.statusChip(r) : h('span', { class: 'chip chip-bad', text: 'Needs work' }) }
  App.Overview.weakChip = weakChip
  function tile(o) {
    return h('div', { class: 'ov-tile' + (o.cls ? ' ' + o.cls : '') },
      h('p', { class: 'ov-k', text: o.k }),
      h('p', { class: 'ov-v' }, o.v, o.small ? h('small', { text: o.small }) : null),
      o.ap ? h('p', { class: 'ov-ap', text: o.ap }) : null,
      o.s ? h('p', { class: 'ov-s', text: o.s }) : null,
      o.act ? h('div', { class: 'ov-act' }, o.act) : null)
  }
  function svg(tag, attrs) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', tag)
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]) })
    return e
  }

  // ---------- score trend: one line on a percentage axis, with the AP cut-offs as reference lines ----------
  function testLabel(e) {
    var bits = []
    if (e.n) bits.push('multiple choice ' + e.c + ' of ' + e.n)
    if (e.fm) bits.push('free response ' + e.fp + ' of ' + e.fm)
    return bits.join(', ')
  }
  /** A finished test's title (very old saves may lack one). */
  function testTitle(e) { return (e && e.title) || 'Untitled test' }
  /** A test with free response only (such as the class-style FRQ final) has no AP estimate: the exam counts both sections equally. */
  function frqOnly(e) { return !!e && !e.n && e.fn > 0 }
  function apText(e) { return apEligible(e) && e.ap ? 'AP estimate ' + e.ap : frqOnly(e) ? 'Free response only, no AP estimate' : classFinal(e) ? 'Teacher\'s format, no AP estimate' : retryTest(e) ? 'Retry, no AP estimate' : 'Too short for an AP estimate' }
  function trendChart(list) {
    var n = list.length, active = -1, geo = null
    var tip = h('div', { class: 'ov-tip', hidden: true, 'aria-hidden': 'true' })
    var live = h('p', { class: 'sr-only', 'aria-live': 'polite' })
    var first = list[0], last = list[n - 1], best = list.slice().sort(function (a, b) { return b.pct - a.pct })[0]
    var plot = h('div', { class: 'ov-plot', tabindex: '0', role: 'group',
      'aria-label': 'Score trend: ' + n + ' tests from ' + shortDate(first.at) + ' to ' + shortDate(last.at) + '. Latest ' + UI.pct(last.pct) + ', best ' + UI.pct(best.pct) + '. Use the left and right arrow keys to read each test.' })
    function describe(i) { var e = list[i]; return UI.pct(e.pct) + ', ' + testTitle(e) + ', ' + UI.fmtDate(e.at) + '. ' + apText(e) + '.' }
    function show(i, announce) {
      if (!geo || i < 0 || i >= n) return
      active = i
      var e = list[i], x = geo.x(i), y = geo.y(e.pct)
      geo.cross.setAttribute('x1', x); geo.cross.setAttribute('x2', x); geo.cross.removeAttribute('visibility')
      geo.dots.forEach(function (d, k) { d.setAttribute('r', k === i ? 6 : 4) })
      UI.clear(tip)
      tip.appendChild(h('b', { text: UI.pct(e.pct) }))
      tip.appendChild(h('span', { text: testTitle(e) }))
      tip.appendChild(h('span', { class: 'muted', text: UI.fmtDate(e.at) }))
      tip.appendChild(h('span', { class: 'muted', text: apText(e) }))
      tip.hidden = false
      var w = tip.offsetWidth, left = Math.max(w / 2, Math.min(geo.W - w / 2, x))
      tip.style.left = left + 'px'
      tip.style.top = y + 'px'
      tip.classList.toggle('below', y < 70)
      if (announce) live.textContent = describe(i)
    }
    function hide() {
      active = -1; tip.hidden = true
      if (geo) { geo.cross.setAttribute('visibility', 'hidden'); geo.dots.forEach(function (d) { d.setAttribute('r', 4) }) }
    }
    function draw() {
      var W = Math.max(260, Math.round(plot.clientWidth || 600)), H = W < 480 ? 210 : 240
      var L = 42, R = W < 480 ? 40 : 48, T = 18, Bm = 30, pw = W - L - R, ph = H - T - Bm, inset = n > 1 ? 10 : 0
      function x(i) { return L + inset + (n === 1 ? (pw - 2 * inset) / 2 : i * (pw - 2 * inset) / (n - 1)) }
      function y(p) { return T + (1 - p) * ph }
      var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, 'aria-hidden': 'true', focusable: 'false' })
      ;[0, 1].forEach(function (p) {
        s.appendChild(svg('line', { class: 'ov-grid', x1: L, x2: W - R, y1: y(p), y2: y(p) }))
        var t = svg('text', { class: 'ov-axt', x: L - 8, y: y(p) + 4, 'text-anchor': 'end' }); t.textContent = Math.round(p * 100) + '%'; s.appendChild(t)
      })
      AP_CUTS.forEach(function (c) {
        s.appendChild(svg('line', { class: 'ov-ref', x1: L, x2: W - R, y1: y(c[0]), y2: y(c[0]) }))
        var t1 = svg('text', { class: 'ov-axt', x: L - 8, y: y(c[0]) + 4, 'text-anchor': 'end' }); t1.textContent = Math.round(c[0] * 100) + '%'; s.appendChild(t1)
        var t2 = svg('text', { class: 'ov-axt ov-apt', x: W - R + 6, y: y(c[0]) + 4 }); t2.textContent = 'AP ' + c[1]; s.appendChild(t2)
      })
      var marks = [0, n - 1]
      if (n >= 5 && pw > 360) marks.splice(1, 0, Math.floor((n - 1) / 2))
      marks.forEach(function (i, k) {
        var t = svg('text', { class: 'ov-axt', x: x(i), y: H - 8, 'text-anchor': n === 1 ? 'middle' : k === 0 ? 'start' : k === marks.length - 1 ? 'end' : 'middle' })
        t.textContent = shortDate(list[i].at); s.appendChild(t)
      })
      var cross = svg('line', { class: 'ov-cross', x1: 0, x2: 0, y1: T, y2: T + ph, visibility: 'hidden' })
      s.appendChild(cross)
      if (n > 1) s.appendChild(svg('path', { class: 'ov-line', d: list.map(function (e, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(e.pct).toFixed(1) }).join(' ') }))
      var dots = list.map(function (e, i) { var d = svg('circle', { class: 'ov-dot', cx: x(i), cy: y(e.pct), r: 4 }); s.appendChild(d); return d })
      var le = list[n - 1], ly = y(le.pct), lab = svg('text', { class: 'ov-lab', x: x(n - 1), y: le.pct > 0.9 ? ly + 20 : ly - 10, 'text-anchor': 'middle' })
      lab.textContent = UI.pct(le.pct); s.appendChild(lab)
      var hit = svg('rect', { class: 'ov-hit', x: L, y: 0, width: pw, height: H, fill: 'transparent' })
      hit.addEventListener('pointermove', function (ev) {
        var r = s.getBoundingClientRect(), px = (ev.clientX - r.left) * (W / r.width), best = 0
        for (var i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i
        if (best !== active) show(best, false)
      })
      hit.addEventListener('pointerleave', function () { if (document.activeElement !== plot) hide() })
      s.appendChild(hit)
      UI.clear(plot).appendChild(s)
      plot.appendChild(tip)
      geo = { W: W, x: x, y: y, cross: cross, dots: dots }
      if (active >= 0) show(active, false)
    }
    plot.addEventListener('keydown', function (ev) {
      var i = active < 0 ? n - 1 : active
      if (ev.key === 'ArrowLeft') i = Math.max(0, i - (active < 0 ? 0 : 1))
      else if (ev.key === 'ArrowRight') i = Math.min(n - 1, i + (active < 0 ? 0 : 1))
      else if (ev.key === 'Home') i = 0
      else if (ev.key === 'End') i = n - 1
      else if (ev.key === 'Escape') { hide(); return }
      else return
      ev.preventDefault()
      show(i, true)
    })
    plot.addEventListener('focus', function () { if (active < 0) show(n - 1, true) })
    plot.addEventListener('blur', hide)
    return { el: h('div', { class: 'ov-chart' }, plot, live), draw: draw }
  }
  function trendTable(list) {
    return h('div', { class: 'ov-scroll' }, h('table', { class: 'ov-table ov-trend-table' },
      h('caption', { class: 'sr-only', text: 'Score on each finished test, newest first' }),
      h('thead', null, h('tr', null, ['Date', 'Test', 'Score', 'AP estimate'].map(function (t) { return h('th', { scope: 'col', text: t }) }))),
      h('tbody', null, list.slice().reverse().map(function (e) {
        return h('tr', null, h('td', { class: 'num nowrap', text: UI.fmtDate(e.at) }), h('th', { scope: 'row' }, testTitle(e), h('small', { text: testLabel(e) })),
          h('td', { class: 'num', text: UI.pct(e.pct) }), h('td', { text: apEligible(e) && e.ap ? String(e.ap) : frqOnly(e) ? 'free response only' : classFinal(e) ? 'teacher\'s format' : retryTest(e) ? 'retry' : 'too short' }))
      }))))
  }

  // ---------- tables with bars ----------
  function barCells(frac, text) {
    return [h('td', { class: 'ov-barcell' }, h('div', { class: 'bar' }, frac === null || frac === undefined ? null : h('i', { style: { width: Math.max(1, Math.round(frac * 100)) + '%' } }))),
      h('td', { class: 'num ov-val', text: text })]
  }
  /** Column widths for a fixed-layout table, so the tables of the six units line up (widths are in overview.css). */
  function cols(names) { return h('colgroup', null, names.map(function (n) { return h('col', { class: n }) })) }
  function unitTable(an, rows) {
    return h('table', { class: 'ov-table ov-units' },
      h('caption', { class: 'sr-only', text: 'Mastery and questions answered in each unit' }),
      cols(['k-name', 'k-bar', 'k-val', 'k-num']),
      h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Unit' }), h('th', { scope: 'col', colspan: '2', text: 'Mastery' }), h('th', { scope: 'col', class: 'num', text: 'Answered' }))),
      h('tbody', null, an.units.map(function (u) {
        var list = rows.filter(function (r) { return r.unit === u.unit }), tried = list.filter(function (r) { return r.n }).length
        return h('tr', null,
          h('th', { scope: 'row' }, h('a', { href: '#unit-' + u.unit, text: 'Unit ' + u.unit }), h('small', { text: u.name })),
          barCells(u.mastery, u.mastery === null ? 'not tried' : Math.round(u.mastery * 100) + '%'),
          h('td', { class: 'num' }, h('b', { text: String(u.a) }), h('small', { text: u.a ? u.c + ' right · ' + tried + ' of ' + u.topics + ' topics' : u.topics + ' topics' })))
      })))
  }
  function topicTable(rows, A, caption) {
    return h('table', { class: 'ov-table ov-topics' },
      h('caption', { class: 'sr-only', text: caption }),
      cols(['k-name', 'k-num', 'k-bar', 'k-val', 'k-st']),
      h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Topic' }), h('th', { scope: 'col', class: 'num', text: 'Correct' }), h('th', { scope: 'col', colspan: '2', text: 'Score' }), h('th', { scope: 'col', class: 'ov-st', text: 'Status' }))),
      h('tbody', null, rows.map(function (r) {
        var mastered = A.tp[r.id] && A.tp[r.id].mastered
        return h('tr', null,
          h('th', { scope: 'row' }, h('span', { class: 'tid', text: r.id }), h('span', { text: r.name }),
            r.fa ? h('small', { text: 'Free response: ' + r.fc + ' of ' + plural(r.fa, 'point') }) : null,
            mastered ? h('small', { class: 'ov-mast' }, UI.icon('check', 13), 'Mastered in adaptive practice') : null,
            h('span', { class: 'ov-st-inline' }, topicChip(r))),
          h('td', { class: 'num', text: r.n ? r.ok + ' / ' + r.n : '–' }),
          barCells(r.pct, r.pct === null ? '' : UI.pct(r.pct)),
          h('td', { class: 'ov-st' }, topicChip(r)))
      })))
  }
  function weakestFirst(rows) {
    return rows.slice().sort(function (a, b) {
      if (!a.n !== !b.n) return a.n ? -1 : 1
      if (!a.n) return 0
      return a.pct - b.pct || b.n - a.n || 0
    })
  }

  // ---------- the view ----------
  App.views.overview = function (el) {
    var S = App.S, B = S.B, st = S.state, A = st.adaptive
    var synced = Engine.adaptSync(st) // a test miss reopens its adaptive topic before the tile counts it
    // and, as the Adaptive tab does, no topic counts as mastered while one of its missed questions is still wrong
    var guarded = App.Adaptive && App.Adaptive.guard ? App.Adaptive.guard(st, Object.keys(st.adaptive.tp)).length : 0
    if (synced || guarded) App.saveState()
    var rows = Engine.topicLevels(st)
    var rec = Engine.recommend(st, null), an = rec.analysis, kind = byKind(st), ans = answered(st), fr = frqTotals(st), tm = timeStudied(st)
    var tests = st.history, latest = tests[tests.length - 1] || null, nTopics = B.topics.length
    var anything = ans.all > 0 || tests.length > 0 || fr.tried > 0
    // The follow-up quizzes' ranking (Engine.analyze), keeping the topics with a wrong latest answer or weak recent results.
    var weak = weakTopics(st, rows, an)
    var page = h('div', { class: 'page fade-in overview' })
    var hero = App.hero('Results', 'Your results', 'How you are doing across everything you have done: tests, adaptive practice and free response. Each test also has its own results page, and every finished test is listed on the Progress page.')
    page.appendChild(hero.el)

    // ---- tiles ----
    var tiles = h('div', { class: 'ov-tiles' })
    if (latest) {
      var kept = st.kept.indexOf(latest.id) >= 0
      tiles.appendChild(tile({ k: 'Latest test', v: latest.pct === null || latest.pct === undefined ? '—' : UI.pct(latest.pct), ap: latest.pct === null || latest.pct === undefined ? 'Not scored yet' : apText(latest),
        s: testTitle(latest) + ' · ' + UI.fmtDate(latest.at), cls: 'ov-tile-main',
        act: kept ? UI.btn('See results', { cls: 'btn-sm', iconEnd: 'right', aria: 'See results: ' + testTitle(latest), onclick: function () { App.openAttempt(latest.id) } }) : link('#history', 'See it on the Progress page') }))
    } else tiles.appendChild(tile({ k: 'Latest test', v: '—', s: 'No test finished yet.', act: link('#home', 'Start a test', '', 'play') }))
    tiles.appendChild(fr.scored ? tile({ k: 'Free-response points, self-scored', v: String(fr.pts), small: ' / ' + fr.max, s: 'Latest attempt on ' + fr.scored + ' of ' + fr.questions + ' questions, from the FRQs tab and tests.', act: link('#frq', 'Score another') })
      : tile({ k: 'Free-response points, self-scored', v: '—', s: 'No free-response question scored yet.', act: link('#frq', 'Score a free-response question') }))
    var solid = rows.filter(function (r) { return r.status === 'strong' || r.status === 'solid' }).length
    tiles.appendChild(tile({ k: 'Topics at 80% or better', v: String(solid), small: ' / ' + nTopics, s: ans.all ? 'Latest answer to each question, topics with 2 or more answers.' : 'Answer some questions to see this.', act: ans.all ? null : link('#adaptive', 'Start practising') }))
    var mastered = masteredCount(st)
    tiles.appendChild(tile({ k: 'Topics mastered in adaptive practice', v: String(mastered), small: ' / ' + nTopics, s: 'Three right in a row with no missed question still owed.', act: link('#adaptive', mastered ? 'Keep going' : 'Open adaptive practice') }))
    tiles.appendChild(tile({ k: 'Questions answered', v: String(ans.all), s: ans.all ? 'Repeats included: ' + ans.other + ' in tests and other practice, ' + ans.adaptive + ' in adaptive practice' + (ans.frq ? ', plus ' + plural(ans.frq, 'free-response attempt') : '') + '.'
      : ans.frq ? 'No multiple-choice questions yet; ' + plural(ans.frq, 'free-response attempt') + ' so far.' : 'Nothing answered yet.', act: ans.all ? null : link('#home', 'Start a test') }))
    tiles.appendChild(tile({ k: 'Time studied', v: dur(tm.all), s: tm.all ? dur(tm.tests) + ' answering test questions · ' + dur(tm.adaptive) + ' in adaptive practice' : 'Time on tests and adaptive practice adds up here.', act: tm.all ? null : link('#adaptive', 'Start practising') }))
    page.appendChild(h('section', { class: 'section ov-glance', 'aria-labelledby': 'h-ov-glance' }, h('h2', { class: 'sr-only', id: 'h-ov-glance', text: 'At a glance' }), tiles))

    // ---- what you need to work on ----
    var work = section('h-ov-weak', 'What you need to work on', 'Weakest first, in the same order the follow-up quizzes use.')
    var card = h('div', { class: 'card ov-work' })
    if (!anything) {
      card.appendChild(h('p', { text: 'Finish a test, answer some questions in adaptive practice, or score a free-response question. This section will then show which topics to study, explain where your answers went wrong, and suggest what to do next.' }))
    } else {
      var right = rows.reduce(function (t, r) { return t + r.ok }, 0), qs = rows.reduce(function (t, r) { return t + r.n }, 0)
      var triedT = rows.filter(function (r) { return r.n }).length, missedT = rows.filter(function (r) { return r.miss.length }).length, ws = worstSkill(kind)
      var sum = []
      if (qs) sum.push('You have answered ' + plural(qs, 'different question') + ', and your latest answer is right on ' + right + ' of them.')
      if (qs) sum.push(missedT ? 'You missed questions in ' + missedT + ' of the ' + plural(triedT, 'topic') + ' you have tried.' : 'You have not missed a question in any topic you have answered.')
      if (weak.length) sum.push(weak.length === 1 ? 'One topic needs work; it is below.' : 'The ' + weak.length + ' topics that need work are below, weakest first.')
      if (ws) sum.push('The question type that cost you the most is ' + (Engine.SKILLS[ws] || ws).toLowerCase() + ' (' + kind.skill[ws].ok + ' of ' + kind.skill[ws].n + ' right).')
      if (!sum.length) sum.push(fr.scored ? 'No topic needs work in the free-response answers you have scored so far. Answer some multiple-choice questions to see how the rest of each topic is going.'
        : 'You have started free-response work but nothing is scored yet. Score your answers against the scoring guide, or answer some multiple-choice questions, and the topics to work on will show here.')
      card.appendChild(h('p', { class: 'ov-summary', text: sum.join(' ') }))
      if (weak.length) {
        var shown = SHOW_WEAK, ul = h('ul', { class: 'ov-weak-list' }), more = null
        var drawWeak = function () {
          UI.clear(ul)
          weak.slice(0, shown).forEach(function (r) { ul.appendChild(weakItem(st, r, an)) })
          if (more) more.hidden = shown >= weak.length
        }
        if (weak.length > SHOW_WEAK) more = UI.btn('Show all ' + weak.length + ' topics that need work', { cls: 'btn-sm', onclick: function () { shown = weak.length; drawWeak(); var f = ul.children[SHOW_WEAK] && ul.children[SHOW_WEAK].querySelector('h3'); if (f) App.focusHead(f) } })
        drawWeak()
        card.appendChild(ul)
        if (more) card.appendChild(h('div', { class: 'ov-more' }, more))
      }
    }
    // a quiz from the recommendations once there is something to build on (answers, a test or a weak topic); before that,
    // for example with only free-response work started, the first step is one test for a baseline
    card.appendChild(nextStep(st, rec, weak, ans.all > 0 || tests.length > 0 || weak.length > 0))
    work.appendChild(card)
    page.appendChild(work)

    // ---- score trend ----
    var scored = tests.filter(function (e) { return e.pct !== null && e.pct !== undefined }), chart = null
    var trend = section('h-ov-trend', 'Score trend', scored.length >= 2 ? (scored.length > TREND_MAX ? 'Your last ' + TREND_MAX + ' finished tests, oldest to newest.' : 'Each finished test, oldest to newest.') : null)
    if (scored.length >= 2) {
      var tl = scored.slice(-TREND_MAX)
      chart = trendChart(tl)
      trend.appendChild(h('div', { class: 'card' }, chart.el,
        h('p', { class: 'fine ov-note', text: 'Each point is one finished test: multiple choice and any self-scored free response, weighted equally. The dashed lines are the rough AP cut-offs used for the estimates (about 27%, 42%, 58% and 72% for a 2, 3, 4 and 5). Real cut-offs change every year, so treat the estimate as a rough guide.' }),
        h('details', { class: 'disclose ov-tablebox' }, h('summary', { text: 'Show the scores as a table' }), h('div', { class: 'disclose-body' }, trendTable(tl)))))
    } else {
      var one = scored[0]
      trend.appendChild(h('div', { class: 'card ov-empty' },
        h('p', { text: 'Finish two tests to see how your score changes over time.' + (one ? ' So far: ' + UI.pct(one.pct) + ' on ' + testTitle(one) + ' (' + shortDate(one.at) + ').' : '') }),
        link('#home', 'Start a test', 'btn btn-sm', 'play')))
    }
    page.appendChild(trend)

    if (an.untried.length < nTopics) drawTables(page, st, an, rows, kind)
    else {
      var none = section('h-ov-units', 'By unit, topic, question type and difficulty')
      none.appendChild(h('div', { class: 'card ov-empty' }, h('p', { text: 'Answer some questions and this part shows your mastery in each unit, how you are doing on every topic, and which question types and difficulty levels cost you points.' }),
        h('div', { class: 'row' }, link('#home', 'Start a test', 'btn btn-sm', 'play'), link('#adaptive', 'Open adaptive practice', 'btn btn-sm', 'target'))))
      page.appendChild(none)
    }


    // ---- free response ----
    var frqSec = section('h-ov-frq', 'Free response', 'Your latest and best self-score on each question you have tried.')
    var frqs = Object.keys(B.frq).map(function (id) { return frqRecord(st, id) }).filter(function (r) { return r.tries || r.latest || r.draft })
      .sort(function (a, b) { return ((b.latest && b.latest.at) || 0) - ((a.latest && a.latest.at) || 0) || ((st.frqSeen[b.id] || {}).last || 0) - ((st.frqSeen[a.id] || {}).last || 0) })
    if (frqs.length) {
      frqSec.appendChild(h('ul', { class: 'list ov-frq' }, frqs.map(function (r) {
        var f = B.frq[r.id], L = r.latest, lost = lostParts(f, L), facts = ['Unit ' + f.unit, f.kind === 'long' ? 'long' : 'short']
        if (r.tries) facts.push(plural(r.tries, 'attempt'))
        if (L) facts.push(L.old ? 'scored before attempts were logged' : 'last scored ' + shortDate(L.at) + (L.att ? ' in a test' : ''))
        if (L && lost.length) facts.push('points still to win in ' + lost.join(', '))
        else if (L && L.pts === L.max) facts.push('full marks')
        return h('li', null,
          h('div', { class: 'grow' }, h('a', { class: 'title', href: '#frq-' + r.id, rich: f.title }), h('div', { class: 'fine', text: facts.join(' · ') })),
          frqChips(r))
      })))
    } else {
      frqSec.appendChild(h('div', { class: 'card ov-empty' }, h('p', { text: 'No free-response question tried yet. Each one has a scoring guide, so you can score your own answer the way an AP reader would.' }),
        link('#frq', 'Open the free-response questions', 'btn btn-sm', 'edit')))
    }
    page.appendChild(frqSec)

    // ---- the full list of tests and starting over live on the Progress page ----
    var prog = section('h-ov-prog', 'Every finished test')
    // The Progress page shows its Reset button only once a test is finished. Before that, someone who has only practised here
    // (adaptive answers, free response) would have no way to start over, so this page offers the same App.resetAll instead.
    // The two never show together.
    var practiced = !tests.length && (ans.all > 0 || fr.tried > 0 || A.n > 0 || Object.keys(st.frqDraft).length > 0)
    prog.appendChild(h('div', { class: 'card row ov-prog' },
      h('p', { class: 'muted', text: tests.length ? 'The Progress page lists all ' + plural(tests.length, 'finished test') + ', reopens the most recent ones for a full review, and is where you can reset your progress.'
        : practiced ? 'The Progress page will list every test you finish and reopen the most recent ones for a full review. You have not finished a test yet, so to erase your practice answers, adaptive progress and free-response work and start again, use Reset progress here.'
          : 'The Progress page will list every test you finish and reopen the most recent ones for a full review.' }),
      h('div', { class: 'row ov-prog-acts' }, link('#history', 'Open Progress', 'btn', 'list'),
        practiced ? UI.btn('Reset progress', { kind: 'danger', icon: 'trash', onclick: function () { App.resetAll() } }) : null)))
    page.appendChild(prog)

    page.appendChild(App.footer())
    el.appendChild(page)
    if (chart) {
      chart.draw()
      var raf = 0, onResize = function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(chart.draw) }
      g.addEventListener('resize', onResize)
      S.cleanup = function () { g.removeEventListener('resize', onResize); cancelAnimationFrame(raf) }
    }
    App.focusHead(hero.h1)
  }

  /** The tables with bars: by unit (mastery and answers), by topic (grouped by unit or weakest first), by question type and by difficulty. */
  function drawTables(page, st, an, rows, kind) {
    var B = bank(), A = st.adaptive, nTopics = B.topics.length
    // ---- by unit ----
    var unitSec = section('h-ov-units', 'By unit', 'Mastery weights your most recent answers in each topic, free-response parts included.')
    unitSec.appendChild(h('div', { class: 'card' }, unitTable(an, rows)))
    page.appendChild(unitSec)

    // ---- by topic ----
    var sortBy = App.pref('ovSort') === 'weak' ? 'weak' : 'unit'
    var topicSec = section('h-ov-topics', 'By topic', 'Each question counts once, by your latest answer to it.')
    var topicBox = h('div')
    var seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-labelledby': 'ov-sort-l' })
    seg.addEventListener('keydown', function (ev) { // arrow keys move between the two choices, as in a radio group
      if (!/^Arrow(Left|Right|Up|Down)$/.test(ev.key)) return
      ev.preventDefault()
      var other = seg.querySelector('[aria-checked="false"]'); if (other) other.click()
    })
    function drawTopics() {
      UI.clear(seg); UI.clear(topicBox)
      ;[['unit', 'By unit'], ['weak', 'Weakest first']].forEach(function (o) {
        // roving tab stop, as in a radio group: Tab reaches the chosen order, the arrow keys switch
        seg.appendChild(h('button', { type: 'button', class: 'seg-b', role: 'radio', 'aria-checked': sortBy === o[0] ? 'true' : 'false', tabindex: sortBy === o[0] ? '0' : '-1', text: o[1], onclick: function () {
          if (sortBy === o[0]) return
          sortBy = o[0]; App.pref('ovSort', sortBy); drawTopics()
          var b = seg.querySelector('[aria-checked="true"]'); if (b) b.focus()
        } }))
      })
      if (sortBy === 'weak') {
        topicBox.appendChild(h('div', { class: 'card' }, topicTable(weakestFirst(rows), A, 'All ' + nTopics + ' topics, weakest first')))
        return
      }
      B.units.forEach(function (u) {
        var list = rows.filter(function (r) { return r.unit === u.unit }), tried = list.filter(function (r) { return r.n }).length
        var low = list.filter(function (r) { return r.n && (r.status === 'shaky' || r.status === 'needs') }).length
        var d = h('details', { class: 'disclose ov-unit' },
          h('summary', null, h('span', { class: 'ov-unit-name', text: 'Unit ' + u.unit + ' · ' + u.name }),
            h('span', { class: 'fine', text: tried + ' of ' + list.length + ' topics answered' + (low ? ' · ' + low + ' below 80%' : '') })),
          h('div', { class: 'disclose-body' }, topicTable(list, A, 'Unit ' + u.unit + ' topics')))
        if (openUnits[u.unit]) d.open = true
        d.addEventListener('toggle', function () { openUnits[u.unit] = d.open })
        topicBox.appendChild(d)
      })
    }
    drawTopics()
    topicSec.appendChild(h('div', { class: 'ov-toolbar' }, h('span', { class: 'fine', id: 'ov-sort-l', text: 'Order' }), seg))
    topicSec.appendChild(topicBox)
    page.appendChild(topicSec)

    // ---- by question type and difficulty ----
    function kindRows(map, keys, label) {
      return keys.map(function (k) {
        var e = map[k]
        return e ? { label: label(k), frac: e.ok / e.n, text: e.ok + ' / ' + e.n, note: UI.pct(e.ok / e.n) } : { label: label(k), frac: null, text: 'not answered yet', note: '' }
      })
    }
    var kindSec = section('h-ov-kind', 'By question type and difficulty', 'Right on your latest try, out of the questions answered.')
    kindSec.appendChild(h('div', { class: 'grid grid-2' },
      h('div', { class: 'card' }, h('h3', { class: 'ov-h3', text: 'By question type' }), App.unitBars(kindRows(kind.skill, Object.keys(Engine.SKILLS), function (k) { return Engine.SKILLS[k] }))),
      h('div', { class: 'card' }, h('h3', { class: 'ov-h3', text: 'By difficulty' }), App.unitBars(kindRows(kind.diff, ['1', '2', '3'], function (k) { return DIFF[k] })))))
    page.appendChild(kindSec)
  }
  /** Latest and best self-score of a free-response question as chips (colour plus the score in words). */
  function frqChips(r) {
    var L = r.latest, Bst = r.best
    if (!L) return h('span', { class: 'chip', text: r.draft ? 'Answer started, not scored' : 'Not scored yet' })
    if (Bst && Bst !== L && Bst.pts / Bst.max > L.pts / L.max) return [h('span', { class: 'chip ' + scoreCls(L.pts / L.max), text: 'Latest ' + L.pts + ' / ' + L.max }), h('span', { class: 'chip ' + scoreCls(Bst.pts / Bst.max), text: 'Best ' + Bst.pts + ' / ' + Bst.max })]
    return h('span', { class: 'chip ' + scoreCls(L.pts / L.max), text: (r.log.length > 1 ? 'Latest and best ' : 'Scored ') + L.pts + ' / ' + L.max })
  }
  /** One topic in "What you need to work on": level, advice from its review card, where the latest answers went wrong, and links. */
  function weakItem(st, r, an) {
    var B = bank(), note = B.notes[r.id], hid = 'ov-w-' + r.id.replace('.', '-')
    var counts = []
    if (r.n) counts.push(r.ok + ' of ' + r.n + ' right on the latest try')
    if (r.fa) counts.push(r.fc + ' of ' + r.fa + ' free-response points')
    var li = h('li', { class: 'ov-weak', 'aria-labelledby': hid },
      h('div', { class: 'ov-weak-head' }, h('h3', { id: hid }, h('span', { class: 'tid', text: r.id }), r.name), weakChip(r), counts.length ? h('span', { class: 'fine', text: counts.join(' · ') }) : null))
    if (note) li.appendChild(h('p', { class: 'ov-advice' }, h('b', { text: note.tip ? 'Exam tip. ' : 'In short. ' }), h('span', { rich: note.tip || note.summary })))
    var misses = recentMisses(st, r.miss, MISSES)
    if (misses.length) {
      li.appendChild(h('p', { class: 'ov-label', text: r.miss.length > MISSES ? 'Where your answers went wrong (the ' + MISSES + ' most recent of ' + r.miss.length + ')' : 'Where your answers went wrong' }))
      li.appendChild(h('ul', { class: 'ov-miss' }, misses.map(function (m) { return missItem(st, m, r) })))
    } else {
      li.appendChild(h('p', { class: 'ov-label', text: !r.n ? 'Free-response points were lost on this topic, and you have not answered its multiple-choice questions yet. A few of them will show whether the idea or the written explanation is the problem.'
        : r.fa > r.fc ? 'Your latest multiple-choice answers here are right, but free-response points were lost on this topic.' : 'Your latest answers here are right, but earlier misses keep its recent record shaky. A few more right answers will settle it.' }))
    }
    var name = r.id + ' ' + r.name, pr = link('#adaptive-' + r.id, 'Practise in adaptive', 'btn btn-sm', 'target'), gd = link('#guide-' + r.id, 'Read in the study guide', 'btn btn-sm', 'book')
    pr.setAttribute('aria-label', 'Practise in adaptive: ' + name)
    gd.setAttribute('aria-label', 'Read in the study guide: ' + name)
    var ln = link('#learn-' + r.id, 'Learn it', 'btn btn-sm', 'bulb') // the full lesson in the Learn tab
    ln.setAttribute('aria-label', 'Learn it, the full lesson: ' + name)
    li.appendChild(h('div', { class: 'row ov-acts' }, ln, pr, gd,
      note ? UI.btn('Review card', { cls: 'btn-sm', icon: 'list', aria: 'Review card: ' + name, onclick: function () { App.openNote(r.id) } }) : null))
    return li
  }
  /** One question whose latest answer was wrong: the start of its stem and why the chosen answer was wrong (or its takeaway). */
  function missItem(st, m, r) {
    var B = bank(), q = B.q[m.key], s = m.s || {}
    if (!q) { // a generated question: its numbers change every time, so only the kind of question is known
      var gm = /^g\.([^.]+)/.exec(m.key), def = gm && g.Gen ? g.Gen.get(gm[1]) : null
      return h('li', null, h('p', { text: 'A calculation with new numbers each time' + (def && def.title ? ': ' + def.title + '.' : '.') + ' Adaptive practice brings it back with new numbers until you get it right.' }))
    }
    // Choices drawn as pictures (particle diagrams, spectra, energy profiles) have no text: name them by the letters that
    // "See the question" shows, since it lists the choices in their own order (A = the first choice, as la counts them).
    var why = h('p', { class: 'ov-why' }), la = s.la, pics = !!q.choiceFigures || !q.choices.some(function (c) { return c && String(c).trim() })
    if (typeof la === 'number' && la >= 0 && q.rationales[la]) {
      var ch = q.choices[la]
      if (ch && !pics) why.appendChild(h('span', null, 'You chose “', h('span', { rich: ch }), endsStop(ch) ? '” ' : '”. '))
      else why.appendChild(h('span', { text: 'You chose ' + LETTERS.charAt(la) + ' (lettered as in “See the question”). ' }))
      why.appendChild(h('span', { rich: q.rationales[la] }))
    } else {
      if (la === -1) why.appendChild(h('span', { text: 'You left it blank or asked to see the answer. ' }))
      why.appendChild(h('b', { text: 'Key idea: ' }))
      why.appendChild(h('span', { rich: q.takeaway || '' }))
    }
    var key = q.choices[q.answer]
    if (key && !pics) why.appendChild(h('span', null, ' The correct answer was “', h('span', { rich: key }), endsStop(key) ? '”' : '”.'))
    else if (q.answer >= 0 && q.answer < 4) why.appendChild(h('span', { text: ' The correct answer was ' + LETTERS.charAt(q.answer) + '.' }))
    var when = s.last ? ' · ' + shortDate(s.last * 86400000 + 43200000) : ''
    var lead = App.leadIn ? App.leadIn(q) : '' // a shared-answer-list question has only a phrase as its stem
    return h('li', null,
      h('div', { class: 'ov-stem', rich: (lead ? '<p>' + lead + '</p>' : '') + q.stem }),
      why,
      h('div', { class: 'row ov-miss-acts' }, UI.btn('See the question', { cls: 'btn-sm btn-ghost', icon: 'eye', onclick: function () { openMiss(q, la, r) } }), when ? h('span', { class: 'fine', text: 'Missed' + when }) : null))
  }
  /** The missed question with the answer that was chosen and the full explanation, in a dialog (the same renderers as a test review). */
  function openMiss(q, la, r) {
    var it = Engine.itemFor(q.id, App.S.state, {}), answer = typeof la === 'number' ? la : undefined
    if (!it) return
    var body = h('div', { class: 'ov-qdlg' })
    var qn = App.render.question({ item: it, index: 0, answer: answer, reveal: true, showMeta: true })
    var head = qn.querySelector('.q-num') // under the dialog's own h2 title
    if (head) head.parentNode.replaceChild(h('h3', { class: 'q-num', text: 'The question you missed' }), head)
    body.appendChild(qn)
    body.appendChild(App.render.explain({ item: it, answer: answer }))
    UI.dialog({ title: r.id + ' ' + r.name, body: body, wide: true })
  }

  /** The "Next step" box: the follow-up quizzes Engine.recommend builds, adaptive practice and a free-response question. */
  function nextStep(st, rec, weak, baseline) {
    var quizzes = rec.quizzes, top = baseline ? quizzes[0] : null, adWeak = adaptiveWeak(st)
    var frq = suggestFrq(st, weak.map(function (r) { return r.id }))
    var box = h('div', { class: 'ov-next', role: 'region', 'aria-labelledby': 'h-ov-next' }, h('h3', { id: 'h-ov-next', text: 'Next step' }))
    var btns = h('div', { class: 'row' })
    if (top) {
      box.appendChild(h('p', null, h('b', { text: top.title + '. ' }), top.why))
      var name = /^Unit \d/.test(top.title) ? top.title : top.title.charAt(0).toLowerCase() + top.title.slice(1) // "Start Unit 3 deep dive", "Start fix-it quiz"
      btns.appendChild(UI.btn('Start ' + name + ' (about ' + quizSize(top.config) + ' questions)', { kind: 'primary', iconEnd: 'right', onclick: function () { App.start(top.config) } }))
    } else {
      box.appendChild(h('p', { text: 'Start with one test. It gives this page a baseline of what you know, and the quizzes here will then aim at your weak spots.' }))
      btns.appendChild(UI.btn('Start a quick check (15 questions)', { kind: 'primary', iconEnd: 'right', onclick: function () { App.start(App.presetConfig('quick', App.pref('mode') || 'exam')) } }))
    }
    btns.appendChild(UI.btn(adWeak ? 'Adaptive practice on my weak topics' : 'Open adaptive practice', { icon: 'target', onclick: function () {
      var A = st.adaptive
      // the same reset as choosing "My weak topics" in the Adaptive tab: a fresh weak list, mastered topics left out again
      if (adWeak && A.scope !== 'weak') { A.scope = 'weak'; delete A.wk; A.free = false; App.saveState() }
      App.go('adaptive')
    } }))
    btns.appendChild(h('a', { class: 'btn', href: '#frq-' + frq.id, title: 'Suggested: ' + g.Rich.plain(frq.title) }, UI.icon('edit'), h('span', { text: 'Score a free-response question' })))
    box.appendChild(btns)
    box.appendChild(h('p', { class: 'fine ov-sugg' }, 'Suggested free-response question: ', h('span', { rich: frq.title }), ' (Unit ' + frq.unit + ', ' + frq.points + ' points).'))
    var rest = quizzes.filter(function (q) { return q !== top })
    if (rest.length) {
      box.appendChild(h('h4', { class: 'ov-h4', text: top ? 'More quizzes built from your results' : 'Quizzes you can start now' }))
      box.appendChild(h('ul', { class: 'ov-recs' }, rest.map(function (q) {
        return h('li', null,
          h('div', { class: 'grow' }, h('b', { text: q.title }), h('span', { class: 'fine', text: q.detail + ' · about ' + quizSize(q.config) + ' questions' + (q.config.short ? ' + 1 free-response' : '') })),
          UI.btn('Start', { cls: 'btn-sm', iconEnd: 'right', aria: 'Start ' + q.title, onclick: function () { App.start(q.config) } }))
      })))
    }
    box.appendChild(h('p', { class: 'fine ov-note', text: 'For day-to-day practice, adaptive practice keeps asking about each topic until you get three in a row. Questions you miss in a test come back there automatically, and “My weak topics” limits it to the topics that need work.' }))
    return box
  }
})(window)
