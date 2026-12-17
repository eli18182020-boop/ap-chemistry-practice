/* FRQs tab (#frq): every free-response question in the bank, worked one at a time with saved typing, optional sketches
   and self-scoring against the scoring guide. Modelled on the physics page's Free response section.
   Routes: #frq (the list), #frq-<frqId> (one question, arg.id); an id the bank does not have arrives as arg.unknown.
   Typed answers, sketches and ticks live in the question's own App.frqWork document ("frqw-<id>"); "Save this score" goes
   through App.recordFrq (frqSeen, topic statistics and state.frqLog), so the Results tab, Progress and the follow-up quizzes
   see it. Changing ticks after saving and pressing "Update score" replaces that attempt (App.Frqs.unrecord, while it is still the
   newest in the log), so one written answer is never counted twice. Nothing here touches the test in progress (App.S.session).
   Styles are in frqs.css. */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI.h, Engine = g.Engine, Store = g.Store, Rich = g.Rich
  var App = g.App = g.App || {}
  App.views = App.views || {}

  var MINUTES = { long: 23, short: 9 } // 3 × 23 + 4 × 9 = 105, the AP exam's free-response time (same pace as Build your own)
  var TYPES = [['all', 'All', 'Every type'], ['long', 'Long', 'AP-style long questions, 10 points'], ['short', 'Short', 'AP-style short questions, 4 points'],
    ['class', 'Class style', 'Long and short questions written the way your teacher writes worksheets and the FRQ review']]
  // Sketch pads: strokes are kept as [['x,y', ...], ...] in a 400 × 250 box (whole numbers), thinned as they are drawn and capped
  // so one question's saved work stays small (about 10 bytes a point: at most ~15 KB a pad, ~40 KB a question).
  var PAD = { w: 400, h: 250, step: 2.5, padCap: 1500, frqCap: 4000 }
  var SVGNS = 'http://www.w3.org/2000/svg'

  function S() { return App.S }
  function n2(id) { var m = /frq(\d+)$/.exec(id); return m ? +m[1] : 0 }
  /** All free-response questions in course order: by unit, then by number (long first, class style last within a unit). */
  function allFrqs() {
    var B = S().B
    return Object.keys(B.frq).map(function (k) { return B.frq[k] }).sort(function (a, b) { return a.unit - b.unit || n2(a.id) - n2(b.id) || (a.id < b.id ? -1 : 1) })
  }
  /** The Type filter a question belongs to: every class-style question (long or short) is under Class style, so Long and Short hold the AP-style ones. */
  function typeOf(f) { return f.style === 'class' ? 'class' : f.kind === 'long' ? 'long' : 'short' }
  function getFilter() {
    var p = App.pref('frqFilter') || {}, unit = +p.unit || 0, type = p.type
    if (unit && !S().B.units.some(function (u) { return u.unit === unit })) unit = 0
    if (!TYPES.some(function (t) { return t[0] === type })) type = 'all'
    return { unit: unit, type: type }
  }
  function matches(f, flt) { return (!flt.unit || f.unit === flt.unit) && (flt.type === 'all' || typeOf(f) === flt.type) }
  function filtered(flt) { return allFrqs().filter(function (f) { return matches(f, flt) }) }
  function filterText(flt) {
    var t = TYPES.filter(function (x) { return x[0] === flt.type })[0]
    return (flt.unit ? 'Unit ' + flt.unit : 'All units') + ', ' + (flt.type === 'all' ? 'all types' : t[1].toLowerCase() + ' questions')
  }
  /** Suggested minutes and the "Long · 10 points" label go by length (kind), whatever the style, so a class-style short question
      reads "Short · 4 points" with the short pace. */
  function minutes(f) { return f.kind === 'long' ? MINUTES.long : MINUTES.short }
  function kindLabel(f) { return (f.kind === 'long' ? 'Long' : 'Short') + ' · ' + f.points + (f.points === 1 ? ' point' : ' points') }
  function plainTitle(f) { return Rich.plain(f.title) }
  function shortDate(ms) {
    try {
      var d = new Date(ms), o = { month: 'short', day: 'numeric' }
      if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric'
      return d.toLocaleDateString(undefined, o)
    } catch (e) { return '' }
  }
  function scoreCls(pts, max) { var p = max ? pts / max : 0; return p >= 0.7 ? 'chip-good' : p >= 0.4 ? 'chip-warn' : 'chip-bad' }
  function chip(cls, text, icon) { return h('span', { class: 'chip ' + (cls || '') }, icon ? UI.icon(icon, 13) : null, text) }

  /** What the student has done on one question: saved attempts (state.frqLog, which also holds free response scored in tests),
      the best and latest score, and whether typed work is waiting (state.frqDraft). Older saves without a log fall back to frqSeen. */
  function recordOf(id) {
    var st = S().state, log = (st.frqLog && st.frqLog[id]) || [], seen = st.frqSeen[id], best = null, latest = log.length ? log[log.length - 1] : null
    log.forEach(function (e) { if (!best || e.pts / e.max > best.pts / best.max) best = e })
    if (!latest && seen && typeof seen.pts === 'number' && seen.max) latest = best = { at: (seen.last || 0) * 86400000 + 43200000, pts: seen.pts, max: seen.max, old: true }
    var draft = st.frqDraft && st.frqDraft[id]
    return { log: log, best: best, latest: latest, tried: !!(seen && seen.n > 0), draft: !!draft && (!latest || draft > latest.at) }
  }
  /** Status chips for a question: its best and latest self-scores with dates, or Answer started / Tried, not scored / Not tried. */
  function statusChips(rc) {
    var out = []
    if (rc.latest) {
      var L = rc.latest, B = rc.best
      if (B && B !== L && B.pts / B.max > L.pts / L.max) {
        out.push(chip(scoreCls(B.pts, B.max), 'Best ' + B.pts + ' of ' + B.max + ' · ' + shortDate(B.at)))
        out.push(chip(scoreCls(L.pts, L.max), 'Latest ' + L.pts + ' of ' + L.max + ' · ' + shortDate(L.at)))
      } else out.push(chip(scoreCls(L.pts, L.max), (rc.log.length > 1 ? 'Latest and best ' : 'Scored ') + L.pts + ' of ' + L.max + ' · ' + shortDate(L.at), 'check'))
      if (rc.draft) out.push(chip('chip-accent', 'New answer started', 'edit'))
    } else if (rc.draft) out.push(chip('chip-accent', 'Answer started', 'edit'))
    else if (rc.tried) out.push(chip('', 'Tried, not scored'))
    else out.push(chip('', 'Not tried'))
    return out
  }
  function statusWords(rc) {
    if (rc.latest) return 'latest score ' + rc.latest.pts + ' of ' + rc.latest.max + (rc.draft ? ', new answer started' : '')
    return rc.draft ? 'answer started' : rc.tried ? 'tried, not scored' : 'not tried'
  }
  /** Totals over the latest scored attempt of each question. */
  function totals(list) {
    var n = 0, pts = 0, max = 0
    list.forEach(function (f) { var L = recordOf(f.id).latest; if (L) { n++; pts += L.pts; max += L.max } })
    return { n: n, pts: pts, max: max, of: list.length }
  }
  function topicNames(f) {
    var B = S().B
    return f.topics.map(function (t) { return B.topic[t] ? B.topic[t].name : t }).join(' · ')
  }
  function radioSeg(label, options, current, onPick, tight) {
    var seg = h('div', { class: 'seg' + (tight ? ' seg-tight' : ''), role: 'radiogroup', 'aria-label': label })
    options.forEach(function (o) {
      seg.appendChild(h('button', { type: 'button', class: 'seg-b', role: 'radio', 'aria-checked': o[0] === current ? 'true' : 'false', title: o[2] || null, text: o[1],
        onclick: function (ev) {
          var me = ev.currentTarget
          Array.prototype.forEach.call(seg.children, function (b) { b.setAttribute('aria-checked', b === me ? 'true' : 'false') })
          onPick(o[0])
        } }))
    })
    return seg
  }

  // ---------- the list ----------
  function listView(el, arg) {
    var B = S().B, every = allFrqs(), flt = getFilter()
    var page = h('div', { class: 'page fade-in frqs' })
    var hero = App.hero('Free response', 'Free-response questions', 'Work any free-response question on its own. Type or sketch your answers, then open the scoring guide and tick the points you earned. Saved scores count toward your topic results.')
    if (arg.unknown) hero.el.appendChild(h('p', { class: 'fine frqs-unknown', role: 'status', text: 'There is no free-response question called “' + arg.unknown + '”, so this shows the full list.' }))
    page.appendChild(hero.el)

    var tot = totals(every)
    page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'frq-h-scores' },
      h('div', { class: 'section-head' }, h('h2', { id: 'frq-h-scores', text: 'Your scores' })),
      h('div', { class: 'card frqs-sum' },
        h('p', { class: 'frqs-total' }, tot.n ? 'Scored ' + tot.n + ' of ' + tot.of + ' questions · ' + tot.pts + ' of ' + tot.max + ' points on your latest attempts' : 'Scored 0 of ' + tot.of + ' questions so far'),
        App.meter(tot.max ? tot.pts / tot.max : null, tot.max ? tot.pts + ' of ' + tot.max + ' points on your latest attempts' : 'No scores yet'),
        h('p', { class: 'fine', text: 'Write each answer first, in the boxes or on paper. Then open the scoring guide and tick each point you earned. Be strict: a point needs the reasoning the guide asks for, not just the final answer.' }))))

    var count = h('p', { class: 'frqs-count', role: 'status', 'aria-live': 'polite' })
    var groups = h('div', { class: 'frqs-groups' })
    function drawList() {
      UI.clear(groups)
      var list = filtered(flt)
      count.textContent = 'Showing ' + list.length + ' of ' + every.length
      if (!list.length) {
        var noneYet = flt.unit && !(B.frqByUnit[flt.unit] || []).length
        groups.appendChild(h('p', { class: 'card muted', text: noneYet ? 'Unit ' + flt.unit + ' has no free-response questions yet. They are being written; choose another unit for now.' : 'No question matches these filters. Choose another unit or type.' })); return
      }
      B.units.forEach(function (u) {
        var mine = list.filter(function (f) { return f.unit === u.unit })
        if (!mine.length) return
        groups.appendChild(h('div', { class: 'frqs-group' },
          h('h3', { class: 'frqs-unit' }, h('span', { class: 'frqs-sym', 'aria-hidden': 'true', text: App.UNIT_SYM[u.unit] || '' }), 'Unit ' + u.unit + ' · ' + u.name),
          h('ul', { class: 'frqs-cards', role: 'list' }, mine.map(card))))
      })
    }
    function card(f) {
      var rc = recordOf(f.id)
      return h('li', { class: 'card frq-card' + (typeOf(f) === 'class' ? ' is-class' : '') },
        h('div', { class: 'frq-card-meta' },
          chip('', kindLabel(f)),
          typeOf(f) === 'class' ? chip('chip-accent', 'Class style') : null,
          chip('', 'About ' + minutes(f) + ' min', 'clock')),
        h('h4', { class: 'frq-card-title' }, h('a', { href: '#frq-' + f.id, rich: f.title })),
        h('p', { class: 'fine frq-card-topics' }, h('span', { class: 'sr-only', text: 'Topics: ' }), topicNames(f)),
        h('div', { class: 'frq-card-status' }, statusChips(rc),
          rc.log.length > 1 ? h('span', { class: 'fine', text: rc.log.length + ' saved attempts' }) : null))
    }
    // every unit of the course; a unit whose free-response questions are still being written says so when chosen
    var unitSeg = radioSeg('Unit', [[0, 'All', Engine.unitsText(Engine.allUnits())]].concat(B.units.map(function (u) { return [u.unit, String(u.unit), 'Unit ' + u.unit + ((B.frqByUnit[u.unit] || []).length ? '' : ' (no free-response questions yet)')] })), flt.unit,
      function (v) { flt.unit = v; App.pref('frqFilter', { unit: flt.unit, type: flt.type }); drawList() }, true)
    var typeSeg = radioSeg('Type', TYPES, flt.type, function (v) { flt.type = v; App.pref('frqFilter', { unit: flt.unit, type: flt.type }); drawList() })
    page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'frq-h-list' },
      h('div', { class: 'section-head' }, h('h2', { id: 'frq-h-list', text: 'Questions' }), count),
      h('div', { class: 'frqs-filters' },
        h('div', { class: 'frqs-filter' }, h('span', { class: 'frqs-flabel', 'aria-hidden': 'true', text: 'Unit' }), unitSeg),
        h('div', { class: 'frqs-filter' }, h('span', { class: 'frqs-flabel', 'aria-hidden': 'true', text: 'Type' }), typeSeg)),
      h('p', { class: 'fine frqs-time', text: 'Suggested times split the AP exam’s 105 minutes for its 7 free-response questions (3 long, 4 short): about 23 minutes for a long question and 9 for a short one, the same pace Build your own uses.' }),
      groups))
    drawList()
    page.appendChild(App.footer())
    el.appendChild(page)
    App.focusHead(hero.h1)
  }

  // ---------- sketch pads ----------
  function svgEl(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag)
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]) })
    return e
  }
  function pointCount(strokes) { var n = 0; (strokes || []).forEach(function (s) { n += s.length }); return n }
  function workPoints(w) { var n = 0; Object.keys(w.sketch || {}).forEach(function (k) { n += pointCount(w.sketch[k]) }); return n }
  function strokeLine(s) {
    var pts = s.length === 1 ? [s[0], s[0]] : s // a tap draws a dot (round caps)
    return svgEl('polyline', { points: pts.join(' '), class: 'frq-stroke' })
  }
  /** A read-only picture of a part's sketch, or null when there is none (used under "Your answer" on the scoring card). */
  function sketchView(w, label) {
    var strokes = w.sketch && w.sketch[label]
    if (!strokes || !strokes.length) return null
    var svg = svgEl('svg', { viewBox: '0 0 ' + PAD.w + ' ' + PAD.h, class: 'frq-pad frq-pad-view', role: 'img', 'aria-label': 'Your sketch for part ' + label + ', ' + strokes.length + (strokes.length === 1 ? ' stroke' : ' strokes') })
    strokes.forEach(function (s) { svg.appendChild(strokeLine(s)) })
    return h('figure', { class: 'frq-sketch-view' }, svg, h('figcaption', { class: 'fine', text: 'Your sketch' }))
  }
  /** "Add a sketch" for one part: a drawing pad (mouse, pen or touch) with Undo and Clear, saved in work.sketch[label]. */
  function sketchPad(f, p, w, onChange) {
    var label = p.label, cleared = null, cur = null, curLine = null
    function strokes() { return w.sketch[label] || [] }
    var open = strokes().length > 0
    var padId = 'pad-' + f.id + '-' + label.replace(/[^a-z0-9]/gi, '')
    var toggle = UI.btn(open ? 'Hide sketch pad' : 'Add a sketch', { cls: 'btn-sm', icon: 'edit' })
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false')
    toggle.setAttribute('aria-controls', padId)
    var svg = svgEl('svg', { viewBox: '0 0 ' + PAD.w + ' ' + PAD.h, class: 'frq-pad', role: 'img', 'aria-label': 'Sketch area for part ' + label + '. Draw with a mouse, pen or finger.' })
    var ink = svgEl('g', {})
    svg.appendChild(ink)
    // A button that disables itself would drop keyboard focus to the page, so focus moves to the next useful control.
    function keepFocus(btn) { if (btn.disabled) { var to = !undo.disabled ? undo : !clear.disabled ? clear : toggle; try { to.focus() } catch (e) {} } }
    var undo = UI.btn('Undo', { cls: 'btn-sm', icon: 'left', onclick: function () {
      if (cleared && !strokes().length) { w.sketch[label] = cleared; cleared = null; say('Sketch restored.') }
      else if (strokes().length) { strokes().pop(); say('Last stroke removed.') }
      draw(); onChange(); keepFocus(undo)
    } })
    var clear = UI.btn('Clear', { cls: 'btn-sm', icon: 'trash', onclick: function () {
      if (!strokes().length) return
      cleared = strokes().slice(); w.sketch[label] = []
      say('Sketch cleared. Undo brings it back.')
      draw(); onChange(); keepFocus(clear)
    } })
    var status = h('span', { class: 'fine frq-pad-status', role: 'status', 'aria-live': 'polite' })
    var msg = ''
    function say(t) { msg = t }
    function draw() {
      while (ink.firstChild) ink.removeChild(ink.firstChild)
      strokes().forEach(function (s) { ink.appendChild(strokeLine(s)) })
      var n = strokes().length, full = pointCount(strokes()) >= PAD.padCap || workPoints(w) >= PAD.frqCap
      undo.disabled = !n && !cleared
      clear.disabled = !n
      status.textContent = (msg ? msg + ' ' : '') + (full ? 'This sketch is full: undo or clear some strokes to draw more.' : n ? n + (n === 1 ? ' stroke.' : ' strokes.') : 'Empty.')
      msg = ''
    }
    function pt(e) {
      var r = svg.getBoundingClientRect()
      var x = Math.round((e.clientX - r.left) / (r.width || 1) * PAD.w), y = Math.round((e.clientY - r.top) / (r.height || 1) * PAD.h)
      return [Math.max(0, Math.min(PAD.w, x)), Math.max(0, Math.min(PAD.h, y))]
    }
    function room() { return pointCount(strokes()) < PAD.padCap && workPoints(w) < PAD.frqCap }
    var last = null
    svg.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return
      e.preventDefault()
      if (!room()) { draw(); return }
      last = pt(e)
      cur = [last.join(',')]
      ;(w.sketch[label] = strokes()).push(cur)
      cleared = null
      curLine = strokeLine(cur)
      ink.appendChild(curLine)
      try { svg.setPointerCapture(e.pointerId) } catch (x) {}
    })
    svg.addEventListener('pointermove', function (e) {
      if (!cur) return
      var q = pt(e)
      if (Math.abs(q[0] - last[0]) + Math.abs(q[1] - last[1]) < PAD.step) return
      if (!room()) { end(); return }
      last = q
      cur.push(q.join(','))
      curLine.setAttribute('points', cur.join(' '))
    })
    function end() {
      if (!cur) return
      cur = null; curLine = null
      draw(); onChange()
    }
    svg.addEventListener('pointerup', end)
    svg.addEventListener('pointercancel', end)
    svg.addEventListener('lostpointercapture', end)
    var box = h('div', { class: 'frq-sketch-box', id: padId, hidden: !open },
      svg,
      h('div', { class: 'row frq-pad-tools' }, undo, clear, status),
      h('p', { class: 'fine', text: 'Drawing needs a mouse, pen or touch screen. You can always describe the drawing in the answer box or draw it on paper instead.' }))
    toggle.addEventListener('click', function () {
      var show = box.hidden
      box.hidden = !show
      toggle.setAttribute('aria-expanded', show ? 'true' : 'false')
      toggle.querySelector('span').textContent = show ? 'Hide sketch pad' : 'Add a sketch'
    })
    draw()
    return h('div', { class: 'frq-sketch' }, toggle, box)
  }

  // ---------- one question ----------
  function sig(sc) { return JSON.stringify(sc || null) }
  /** True when the attempt saved from this tab at time `at` is still the newest entry in the question's log (no test or
      later save since), so changed ticks can replace it instead of counting the same answers twice. */
  function canAmend(state, id, at) {
    var log = state.frqLog && state.frqLog[id], L = log && log[log.length - 1]
    return !!(L && at && L.at === at && !L.att && Array.isArray(L.perPart))
  }
  /** Takes back the newest attempt of question f (one Engine.recordFrq call): its log entry, one attempt in frqSeen, and its
      points and mastery entries in the topic statistics of each part. Used only when canAmend is true, right before the
      corrected score is recorded again, so a fixed tick does not add a second attempt. Returns true when it did so. */
  function unrecord(state, f, at) {
    if (!canAmend(state, f.id, at)) return false
    var log = state.frqLog[f.id], e = log.pop(), s = state.frqSeen[f.id]
    if (!log.length) delete state.frqLog[f.id]
    if (s && s.n > 0) s.n--
    f.parts.forEach(function (p, i) {
      var got = typeof e.perPart[i] === 'number' ? e.perPart[i] : 0, ts = state.topics[p.topic]
      if (!ts) return
      ts.fa = Math.max(0, (ts.fa || 0) - p.points); ts.fc = Math.max(0, (ts.fc || 0) - got)
      var v = got >= p.points ? 1 : got > 0 ? 0.5 : 0, k = Array.isArray(ts.recent) ? ts.recent.lastIndexOf(v) : -1 // the value Engine pushed for this part
      if (k >= 0) ts.recent.splice(k, 1)
    })
    return true
  }
  App.Frqs = { canAmend: canAmend, unrecord: unrecord }
  function oneView(el, arg, f) {
    var B = S().B, flt = getFilter(), list = filtered(flt), outside = false
    if (!list.some(function (x) { return x.id === f.id })) { list = allFrqs(); outside = true }
    var idx = 0
    list.forEach(function (x, i) { if (x.id === f.id) idx = i })
    var prev = list[idx - 1], next = list[idx + 1]
    var page = h('div', { class: 'page page-narrow fade-in frqs frq-one' })
    var h1 = h('h1', { rich: f.title })
    page.appendChild(h('header', { class: 'hero' },
      h('p', { class: 'eyebrow' }, h('a', { href: '#frq', text: 'Free response' }), ' / Unit ' + f.unit),
      h1,
      h('p', { class: 'lede', text: 'Unit ' + f.unit + ' · ' + kindLabel(f) + ' · about ' + minutes(f) + ' minutes' + (typeOf(f) === 'class' ? ' · written the way your teacher writes worksheets and the FRQ review' : '') })))

    // where this question sits in the current list
    var pick = h('div', { class: 'frq-pick' })
    function drawPick() {
      UI.clear(pick)
      list.forEach(function (x, i) {
        var rc = recordOf(x.id), done = !!rc.latest, started = !done && rc.draft, cur = x.id === f.id
        pick.appendChild(h('a', { href: '#frq-' + x.id, class: 'frq-nq' + (cur ? ' cur' : '') + (done ? ' done' : started ? ' started' : ''), 'aria-current': cur ? 'true' : null,
          'aria-label': (i + 1) + ': ' + plainTitle(x) + ', ' + statusWords(rc), title: plainTitle(x) },
          h('span', { text: String(i + 1) }), done ? UI.icon('check', 11) : started ? h('i', { class: 'frq-dot', 'aria-hidden': 'true' }) : null))
      })
    }
    drawPick()
    function stepLink(x, dir) {
      var label = dir < 0 ? 'Previous' : 'Next'
      if (!x) return UI.btn(label, { cls: 'btn-sm frq-step', icon: dir < 0 ? 'left' : null, iconEnd: dir > 0 ? 'right' : null, disabled: true })
      return h('a', { class: 'btn btn-sm frq-step', href: '#frq-' + x.id, 'aria-label': label + ' question: ' + plainTitle(x) }, dir < 0 ? UI.icon('left') : null, h('span', { text: label }), dir > 0 ? UI.icon('right') : null)
    }
    page.appendChild(h('nav', { class: 'section frq-nav card', 'aria-label': 'Free-response questions in your list' },
      h('div', { class: 'row' },
        h('a', { class: 'btn btn-sm btn-ghost frq-back', href: '#frq' }, UI.icon('list'), h('span', { text: 'All questions' })),
        h('span', { class: 'spacer' }), stepLink(prev, -1), stepLink(next, 1)),
      h('p', { class: 'fine frq-where', text: 'Question ' + (idx + 1) + ' of ' + list.length + ' · ' + (outside ? 'all questions (this one is outside your filter: ' + filterText(flt) + ')' : filterText(flt)) }),
      pick,
      h('p', { class: 'fine frq-legend', 'aria-hidden': 'true' }, h('span', null, UI.icon('check', 11), ' score saved'), h('span', null, h('i', { class: 'frq-dot' }), ' answer started'))))

    var body = h('div', { class: 'frq-body' }, h('div', { class: 'loading' }, h('div', { class: 'spinner' }), h('p', { text: 'Opening your saved work…' })))
    page.appendChild(body)
    var past = h('div', { class: 'frq-past' })
    page.appendChild(past)
    page.appendChild(App.footer())
    el.appendChild(page)
    App.focusHead(h1)
    var stopTimer = function () {}
    S().cleanup = function () { stopTimer(); App.frqWork.flush() }

    function drawPast() {
      UI.clear(past)
      var rc = recordOf(f.id)
      if (!rc.log.length && !rc.latest) return
      var entries = rc.log.length ? rc.log.slice().reverse() : [rc.latest]
      past.appendChild(h('section', { class: 'section', 'aria-labelledby': 'frq-h-past' },
        h('div', { class: 'section-head' }, h('h2', { id: 'frq-h-past', text: 'Your saved scores on this question' })),
        h('ul', { class: 'list frq-log' }, entries.map(function (e) {
          var lost = []
          if (Array.isArray(e.perPart)) f.parts.forEach(function (p, i) { if (typeof e.perPart[i] === 'number' && e.perPart[i] < p.points) lost.push(p.label) })
          return h('li', null,
            h('span', { class: 'chip ' + scoreCls(e.pts, e.max) }, e.pts + ' of ' + e.max + ' points'),
            h('span', { class: 'grow' }, shortDate(e.at) + (e.att || e.old ? ' · in a test' : ' · free-response practice')),
            h('span', { class: 'fine', text: lost.length ? 'Points missed in ' + (lost.length === 1 ? 'part ' : 'parts ') + lost.join(', ') : Array.isArray(e.perPart) && e.perPart.length ? 'Every point earned' : '' }))
        }))))
    }
    drawPast()

    App.frqWork.load(f.id).then(function (w) {
      if (S().arg !== arg || !document.body.contains(body)) return
      draw(w)
    }, function () {
      UI.clear(body).appendChild(h('p', { class: 'card muted', role: 'status', text: 'Your saved work for this question could not be opened. Reload the page to try again.' }))
    })

    function saveNote() {
      var mode = Store.mode()
      if (mode === 'memory') return 'Answers last until you close this page.'
      if (mode === 'db' && !App.frqWork.sure(f.id)) return 'Saved on this device for now: your account copy could not be read for certain, so the two are combined the next time it can be.'
      return mode === 'db' ? 'Your answers save to your account as you type.' : 'Your answers save in this browser as you type.'
    }
    function nextUnscored() {
      if (list.length < 2) return null
      for (var k = 1; k < list.length; k++) { var x = list[(idx + k) % list.length]; if (!recordOf(x.id).latest) return x }
      return null
    }
    function tryAnother() {
      var x = nextUnscored()
      if (x) { App.go('frq-' + x.id); return }
      if (list.length < 2) { UI.toast('This is the only question in your list. Change the filter on the list to see more.'); return }
      UI.toast('Every other question in your list has a saved score, so this opens the next one.')
      App.go('frq-' + list[(idx + 1) % list.length].id)
    }
    function clearAll(w) {
      UI.confirm('Clear your answers?', 'This deletes what you typed and sketched for this question and the points you ticked. Scores you already saved stay in your record.', 'Clear answers', true).then(function (yes) {
        if (!yes) return
        App.frqWork.clear(f.id)
        UI.toast('Your answers for this question were cleared.')
        drawPick()
        draw(App.frqWork.get(f.id), 'top')
      })
    }

    function draw(w, focus) {
      UI.clear(body)
      if (w.shown) scoring(w, focus); else answering(w, focus)
    }

    function answering(w, focus) {
      var status = h('p', { class: 'fine frq-save', role: 'status', 'aria-live': 'polite', text: saveNote() })
      var timer = null
      function changed(delay) {
        App.frqWork.save(f.id, delay)
        if (Store.mode() === 'memory') return
        if (status.textContent !== 'Saving…') status.textContent = 'Saving…' // said once per pause, not on every key
        clearTimeout(timer)
        timer = setTimeout(function () { timer = null; if (!status.isConnected) return; status.textContent = Store.mode() === 'db' && !App.frqWork.sure(f.id) ? saveNote() : 'Saved.'; drawPick() }, (delay === undefined ? 1500 : delay) + 150)
      }
      stopTimer = function () { clearTimeout(timer); timer = null }
      var q = App.render.frq({ frq: f, n: idx + 1, total: list.length, text: w.text, num: w.num,
        placeholder: 'Type your answer and your reasoning. For a drawing, use “Add a sketch” below or work on paper.',
        onText: function (label, v) { w.text[label] = v; changed() },
        onNum: function (label, v) { w.num[label] = v; changed() },
        extra: function (p) { return sketchPad(f, p, w, function () { changed(800) }) } })
      // a visible "Your answer" label above each box (the box keeps its full name, "Your answer to part (a)")
      f.parts.forEach(function (p) {
        var ta = q.querySelector('#ans-' + f.id + '-' + p.label.replace(/[^a-z0-9]/gi, ''))
        if (ta && ta.parentNode) ta.parentNode.insertBefore(h('label', { class: 'frq-ans-label', for: ta.id, text: 'Your answer' }), ta)
      })
      var sheet = h('article', { class: 'sheet frq-sheet', 'aria-label': 'The question and your answers' }, q)
      body.appendChild(sheet)
      var rc = recordOf(f.id)
      body.appendChild(h('div', { class: 'frq-actions' },
        h('div', { class: 'row' },
          UI.btn('Show scoring guide and model answers', { kind: 'primary', icon: 'eye', onclick: function () {
            w.shown = true
            if (!w.score) { var sc = {}; f.parts.forEach(function (p) { sc[p.label] = p.rubric.map(function () { return false }) }); w.score = sc }
            App.frqWork.save(f.id, 0)
            draw(w, 'guide')
          } }),
          UI.btn('Clear my answers', { kind: 'ghost', icon: 'trash', onclick: function () { clearAll(w) } }),
          h('span', { class: 'spacer' }),
          UI.btn('Try another', { iconEnd: 'right', onclick: tryAnother })),
        status,
        rc.latest ? h('p', { class: 'fine', text: 'Your answers stay here after you save a score. To start this question fresh, clear your answers.' }) : null))
      if (focus === 'top') { focusEl(q.querySelector('h2')); sheet.scrollIntoView({ block: 'start' }) }
    }

    function scoring(w, focus) {
      var rec = App.frqWork.rec(f.id)
      var live = h('p', { class: 'frq-live', role: 'status', 'aria-live': 'polite' })
      var note = h('p', { class: 'fine frq-saved-note' })
      var saveBtn = UI.btn('Save this score', { kind: 'primary', icon: 'check', onclick: saveScore })
      function sync() {
        var sc = rec.score(), fr = Engine.frqPoints(f, sc)
        if (!sc) {
          live.textContent = 'Left out of your score'
          note.textContent = 'Choose “Score it” above to tick points and save a score.'
          saveBtn.disabled = true
          saveBtn.querySelector('span').textContent = 'Save this score'
          return
        }
        live.textContent = 'Your score: ' + fr.pts + ' of ' + fr.max + ' points'
        var saved = w.saved && w.saved.sig === sig(sc), amend = !saved && w.saved && canAmend(S().state, f.id, w.saved.at)
        saveBtn.disabled = !!saved
        saveBtn.querySelector('span').textContent = saved ? 'Score saved' : amend ? 'Update score' : 'Save this score'
        note.textContent = saved ? 'Saved ' + shortDate(w.saved.at) + '. It counts toward your topic results, the Results tab and your follow-up quizzes.'
          : amend ? 'Replaces your saved ' + w.saved.pts + ' of ' + w.saved.max + ' (not a new attempt).'
            : w.saved ? 'You changed your ticks since you saved, and a newer score for this question is in your record. Saving adds another attempt.'
              : 'Saving adds this attempt to your record and your topic results.'
      }
      function saveScore() {
        var sc = rec.score()
        if (!sc || (w.saved && w.saved.sig === sig(sc))) return
        var amended = !!w.saved && unrecord(S().state, f, w.saved.at) // a corrected tick replaces the attempt saved here, so it is not counted twice
        var r = App.recordFrq(f.id, sc)
        if (!r || !r.entry) { UI.toast('That score could not be saved. Try again.'); return }
        w.saved = { at: r.entry.at, sig: sig(sc), pts: r.entry.pts, max: r.entry.max }
        App.frqWork.save(f.id, 0)
        UI.toast((amended ? 'Score updated: ' : 'Score saved: ') + r.entry.pts + ' of ' + r.entry.max + ' points.')
        sync(); drawPick(); drawPast()
        focusEl(note) // the button that had focus is now disabled ("Score saved"); the note says what happened
      }
      var card = App.render.frqScore({ id: f.id, rec: rec, showQuestion: true, onChange: function () { App.frqWork.save(f.id, 400); sync() },
        yours: function (p) { return sketchView(w, p.label) } })
      // the shared card writes the title as plain text; show its markup (subscripts) here
      if (/</.test(f.title)) {
        var t = card.querySelector('h3')
        if (t) { UI.clear(t); Rich.fill(t, f.title) }
        card.setAttribute('aria-label', 'Scoring for ' + plainTitle(f))
      }
      var head = h('h2', { id: 'frq-h-score', text: 'Score your answers' })
      body.appendChild(h('section', { class: 'frq-scoring', 'aria-labelledby': 'frq-h-score' },
        h('div', { class: 'section-head' }, head,
          h('p', { text: 'Tick each point your answer earned. Be strict: a point needs the reasoning the guide asks for, not just the final answer.' })),
        card,
        h('div', { class: 'frq-bar' }, h('div', { class: 'frq-bar-score' }, live, note), saveBtn),
        h('div', { class: 'row frq-acts-2' },
          UI.btn('Back to my answers', { icon: 'left', onclick: function () { w.shown = false; App.frqWork.save(f.id, 0); draw(w, 'top') } }),
          UI.btn('Clear my answers', { kind: 'ghost', icon: 'trash', onclick: function () { clearAll(w) } }),
          h('span', { class: 'spacer' }),
          UI.btn('Try another', { iconEnd: 'right', onclick: tryAnother }))))
      sync()
      if (focus === 'guide') { focusEl(head); head.scrollIntoView({ block: 'start' }) } else if (focus === 'top') focusEl(head)
    }
  }
  function focusEl(el) { if (!el) return; el.setAttribute('tabindex', '-1'); try { el.focus({ preventScroll: true }) } catch (e) {} }

  App.views.frq = function (el, arg) {
    var f = arg.id && S().B.frq[arg.id]
    if (f) oneView(el, arg, f); else listView(el, arg)
  }
})(window)
