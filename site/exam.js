/* The test in progress: instructions, the multiple-choice runner, the answer review, the free-response section and
   self-scoring. Also the shared question, explanation and scoring-card renderers used by the results screen. */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI.h, Engine = g.Engine, Fig = g.Fig, Store = g.Store, Rich = g.Rich
  var App = g.App = g.App || {}
  App.views = App.views || {}
  var LETTERS = 'ABCD'
  function S() { return App.S }

  // ---------- shared renderers ----------
  /** The first and last index of the run of questions that share this question's stimulus, or null when it stands alone. */
  function setRange(items, i) {
    var id = items[i] && items[i].set, a = i, b = i
    if (!id) return null
    while (a > 0 && items[a - 1].set === id) a--
    while (b < items.length - 1 && items[b + 1].set === id) b++
    return a === b ? null : [a, b]
  }
  function given(a) { return a !== undefined && a !== null }
  function chose(a) { return given(a) && a >= 0 } // -1 means "show me the answer"
  /** A question of a shared-answer-list set (Engine.sharedList) has only a phrase to match as its stem, such as "Has exactly two
      lone pairs on its central atom". Where it is shown without its set's introduction, this sentence goes before it ('' for any other question). */
  App.leadIn = function (q) { return q && q.set && Engine.sharedList(q.set) ? 'Which of the following fits this description?' : '' }

  /** One multiple-choice question. o: { item, items, index, total?, answer, reveal, elim, flagged, showMeta, onPick, onElim, onFlag } */
  App.renderQuestion = function (o) {
    var it = o.item, q = Engine.question(it), B = S().B, wrap = h('div', { class: 'q' }), key = Engine.keyPos(it), lead = App.leadIn(q)
    if (it.set && B.sets[it.set]) {
      // A set shows its stimulus with each question. A shared answer list says so in the label: its choices keep one order throughout.
      var st = B.sets[it.set], range = o.items ? setRange(o.items, o.index) : null, shared = Engine.sharedList(it.set)
      var label = range ? 'Questions ' + (range[0] + 1) + '–' + (range[1] + 1) + (shared ? ' share one list of choices' : ' refer to the following')
        : shared ? 'One of ' + B.setQs[it.set].length + ' questions that share one list of choices' : 'This question refers to the following'
      wrap.appendChild(h('div', { class: 'stim' + (shared ? ' stim-shared' : '') },
        h('div', { class: 'stim-label', text: label }),
        h('div', { class: 'read', rich: st.intro }),
        st.figures && st.figures.length ? Fig.renderAll(st.figures) : null))
      lead = ''
    }
    var topic = B.topic[it.topic]
    wrap.appendChild(h('div', { class: 'q-head' },
      h('h2', { class: 'q-num', text: 'Question ' + (o.index + 1) + (o.total ? ' of ' + o.total : '') }),
      o.showMeta && topic ? h('span', { class: 'chip', text: topic.id + ' ' + topic.name }) : null,
      o.showMeta && it.gen ? h('span', { class: 'chip chip-accent', title: 'This question is generated with new numbers each time', text: 'new numbers' }) : null,
      h('span', { class: 'spacer' }),
      o.onFlag ? UI.btn(o.flagged ? 'Flagged' : 'Flag', { icon: 'flag', cls: 'btn-sm' + (o.flagged ? ' btn-on' : ''), title: 'Mark this question to come back to (F)', onclick: o.onFlag }) : null))
    if (lead) wrap.appendChild(h('p', { class: 'q-lead', text: lead }))
    wrap.appendChild(h('div', { class: 'read q-stem', rich: q.stem }))
    if (q.figures && q.figures.length) wrap.appendChild(Fig.renderAll(q.figures))
    if (q.ask) wrap.appendChild(h('div', { class: 'read q-ask', rich: q.ask }))
    var hasFigs = !!(q.choiceFigures && q.choiceFigures.length)
    var list = h('div', { class: 'choices' + (hasFigs ? ' with-figs' : ''), role: 'group', 'aria-label': 'Answer choices' })
    it.perm.forEach(function (orig, pos) {
      var picked = o.answer === pos, right = o.reveal && pos === key, wrong = o.reveal && picked && pos !== key, out = !o.reveal && o.elim && o.elim[pos]
      var tag = right ? h('span', { class: 'choice-tag' }, UI.icon('check', 15), picked ? 'Your answer, correct' : 'Correct answer') : wrong ? h('span', { class: 'choice-tag' }, UI.icon('x', 15), 'Your answer') : null
      var b = h('button', { type: 'button', class: 'choice' + (right ? ' is-right' : '') + (wrong ? ' is-wrong' : '') + (out ? ' elim' : ''), 'data-pos': pos, 'aria-pressed': picked ? 'true' : 'false',
        disabled: o.reveal || !o.onPick, onclick: function () { if (o.onPick) o.onPick(pos) } },
        h('span', { class: 'letter', text: LETTERS[pos] }),
        h('span', { class: 'choice-body' },
          q.choices[orig] ? h('span', { class: 'choice-text read', rich: q.choices[orig] }) : null,
          hasFigs && q.choiceFigures[orig] ? Fig.render(q.choiceFigures[orig], { compact: true }) : null, tag))
      list.appendChild(h('div', { class: 'choice-row' }, b,
        o.onElim && !o.reveal ? h('button', { type: 'button', class: 'elim-btn', 'aria-pressed': out ? 'true' : 'false', 'aria-label': (out ? 'Restore choice ' : 'Cross out choice ') + LETTERS[pos], title: 'Cross out', onclick: function () { o.onElim(pos) } }, UI.icon('strike', 17)) : null))
    })
    wrap.appendChild(list)
    return wrap
  }

  /** Why each choice is right or wrong. o: { item, answer } */
  App.renderExplain = function (o) {
    var it = o.item, q = Engine.question(it), B = S().B, key = Engine.keyPos(it), a = o.answer, ok = a === key, topic = B.topic[it.topic]
    function why(pos) { return q.rationales[it.perm[pos]] || '' }
    function block(cls, icon, title, body) { return h('div', { class: 'ex-block ' + cls }, h('h4', null, icon ? UI.icon(icon, 15) : null, title), body) }
    var box = h('div', { class: 'explain' })
    box.appendChild(h('div', { class: 'verdict ' + (ok ? 'good' : chose(a) ? 'bad' : 'skip'), role: 'status' },
      h('span', { class: 'mark ' + (ok ? 'ok' : chose(a) ? 'no' : 'skip') }, UI.icon(ok ? 'check' : chose(a) ? 'x' : 'more', 14)),
      ok ? 'Correct' : chose(a) ? 'Not quite. You chose ' + LETTERS[a] + '; the answer is ' + LETTERS[key] + '.' : 'Not answered. The answer is ' + LETTERS[key] + '.'))
    if (chose(a) && !ok) box.appendChild(block('bad', 'x', 'Why ' + LETTERS[a] + ' is not right', h('div', { class: 'ex-text', rich: why(a) })))
    box.appendChild(block('good', 'check', 'Why ' + LETTERS[key] + ' is right', h('div', { class: 'ex-text', rich: why(key).replace(/^\s*Correct\.\s*/i, '') })))
    box.appendChild(block('', 'edit', 'Work it through', h('div', { class: 'ex-text', rich: q.solution })))
    var rest = it.perm.map(function (x, pos) { return pos }).filter(function (pos) { return pos !== key && pos !== a })
    if (rest.length) {
      box.appendChild(block('', 'list', rest.length === 3 ? 'Why the other choices are wrong' : 'The other wrong choices', h('div', { class: 'ex-choices' }, rest.map(function (pos) {
        var txt = q.choices[it.perm[pos]]
        return h('div', { class: 'ex-choice' }, h('span', { class: 'letter', text: LETTERS[pos] }), h('div', { class: 'ex-text' }, txt ? h('div', { class: 'ch', rich: txt }) : null, h('div', { rich: why(pos) })))
      }))))
    }
    if (q.takeaway) box.appendChild(block('key', 'bulb', 'Remember', h('div', { class: 'ex-text', rich: q.takeaway })))
    box.appendChild(h('div', { class: 'row' },
      topic && B.notes[it.topic] ? UI.btn('Review card: ' + topic.id + ' ' + topic.name, { icon: 'book', cls: 'btn-sm', onclick: function () { App.openNote(it.topic) } }) : null,
      UI.btn('Ask Claude about this', { icon: 'spark', cls: 'btn-sm ai-only', onclick: function () { App.AI.openAsk(it, a) } })))
    return box
  }

  /** Reads a typed number such as "4.60", "-460 kJ", "1.08e-3" or "1.08 × 10^-3". */
  function parseNum(str) {
    var t = String(str === undefined || str === null ? '' : str).trim().replace(/[−–]/g, '-').replace(/,/g, '').replace(/\s+/g, '')
    var m = /^([+-]?(?:\d+\.?\d*|\.\d+))(?:(?:[x×*·]10\^?|e)([+-]?\d+))?/i.exec(t)
    if (!m) return null
    var v = parseFloat(m[1])
    if (m[2] !== undefined) v *= Math.pow(10, parseInt(m[2], 10))
    return isFinite(v) ? v : null
  }
  App.parseNum = parseNum
  /** 'ok' | 'sign' (right size, wrong sign) | 'no' | null (nothing typed) */
  function numCheck(num, typed) {
    var v = parseNum(typed)
    if (v === null) return null
    var tol = num.tol * Math.abs(num.value) + 1e-12
    if (Math.abs(v - num.value) <= tol) return 'ok'
    if (num.value !== 0 && Math.abs(-v - num.value) <= tol) return 'sign'
    return 'no'
  }
  function frqHasText(s, id) {
    var t = s.frqText[id] || {}, n = s.frqNum[id] || {}
    return Object.keys(t).some(function (k) { return String(t[k]).trim() }) || Object.keys(n).some(function (k) { return String(n[k]).trim() })
  }
  App.frqHasText = frqHasText
  /** The heading row of a free-response question: "Free response n of total" (or o.title when n is not given) and its chips. */
  function frqHead(f, n, total, title) {
    return h('div', { class: 'q-head' }, h('h2', { class: 'q-num', rich: n ? 'Free response ' + n + (total ? ' of ' + total : '') : (title || f.title) }),
      h('span', { class: 'chip', text: (f.kind === 'long' ? 'Long' : 'Short') + ' · ' + f.points + ' points' }), h('span', { class: 'chip', text: 'Unit ' + f.unit }))
  }
  function autosize(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(520, Math.max(96, ta.scrollHeight + 2)) + 'px' }
  function partHead(p) { return h('div', { class: 'frq-part-head' }, h('span', { class: 'frq-label', text: p.label }), h('span', { class: 'chip', text: p.points + (p.points === 1 ? ' point' : ' points') })) }

  /** One part of a free-response question with its answer box (and a final-answer field when the part is numeric).
      o: { text, num, onText(label, v), onNum(label, v), placeholder?, extra? (a node added under the answer box, e.g. a sketch pad) }.
      Returns the <section class="frq-part">. */
  function frqPart(f, p, o) {
    var id = 'ans-' + f.id + '-' + p.label.replace(/[^a-z0-9]/gi, '')
    var ta = h('textarea', { id: id, rows: 4, 'aria-label': 'Your answer to part ' + p.label, placeholder: o.placeholder || 'Type your answer and your reasoning. If the part asks for a drawing, sketch it on paper and describe it here.',
      oninput: function () { autosize(ta); if (o.onText) o.onText(p.label, ta.value) } })
    ta.value = (o.text && o.text[p.label]) || ''
    var numRow = null
    if (p.numeric) {
      var inp = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'Final numeric answer to part ' + p.label, placeholder: 'e.g. 4.60 or 1.2e-3', oninput: function () { if (o.onNum) o.onNum(p.label, inp.value) } })
      inp.value = (o.num && o.num[p.label]) || ''
      numRow = h('div', { class: 'frq-num' }, h('span', { text: 'Final answer' }), inp, p.numeric.unit ? h('span', { class: 'read', rich: p.numeric.unit }) : null)
    }
    setTimeout(function () { autosize(ta) }, 0)
    return h('section', { class: 'frq-part' }, partHead(p),
      h('div', { class: 'read', rich: p.prompt }),
      p.figures && p.figures.length ? Fig.renderAll(p.figures) : null,
      h('div', { class: 'frq-answer' }, ta, numRow, o.extra || null))
  }

  /** A free-response question with answer boxes. o: { frq, n, total, title?, text, num, onText(label, v), onNum(label, v), placeholder?, extra?(part) → node } */
  App.renderFrq = function (o) {
    var f = o.frq, wrap = h('div', { class: 'q' })
    wrap.appendChild(frqHead(f, o.n, o.total, o.title))
    wrap.appendChild(h('div', { class: 'read', rich: f.intro }))
    if (f.figures && f.figures.length) wrap.appendChild(Fig.renderAll(f.figures))
    f.parts.forEach(function (p) { wrap.appendChild(frqPart(f, p, { text: o.text, num: o.num, onText: o.onText, onNum: o.onNum, placeholder: o.placeholder, extra: o.extra ? o.extra(p) : null })) })
    return wrap
  }

  /** The line under a typed final answer saying whether it matches (chip with icon and words), or null when nothing was typed. */
  function numLine(p, typed) {
    if (!p.numeric || !String(typed === undefined || typed === null ? '' : typed).trim()) return null
    var chk = numCheck(p.numeric, typed)
    return h('p', { class: 'row' }, h('span', { class: 'chip ' + (chk === 'ok' ? 'chip-good' : chk === 'sign' ? 'chip-warn' : 'chip-bad') }, UI.icon(chk === 'ok' ? 'check' : 'x', 13),
      chk === 'ok' ? 'Final answer matches' : chk === 'sign' ? 'Right size, wrong sign' : 'Final answer does not match'),
      h('span', { class: 'fine' }, 'You entered ' + String(typed).trim() + ' ', p.numeric.unit ? h('span', { rich: p.numeric.unit }) : null))
  }
  /** The model answer of a part as a disclosure (open unless open === false). */
  function modelAnswer(p, open) {
    return h('details', { class: 'disclose', open: open !== false }, h('summary', { text: 'Model answer' }), h('div', { class: 'disclose-body' }, h('div', { class: 'ex-text', rich: p.model }), p.modelFigures && p.modelFigures.length ? Fig.renderAll(p.modelFigures) : null))
  }
  /** The common errors of a part as a closed disclosure, or null when the part has none. */
  function commonErrors(p) {
    return p.errors ? h('details', { class: 'disclose' }, h('summary', { text: 'Common errors on this part' }), h('div', { class: 'disclose-body' }, h('div', { class: 'ex-text', rich: p.errors }))) : null
  }

  /** Where the answers and marks of one free-response question live. A test keeps them in the session; the FRQ tab keeps
      them in an App.frqWork document. Both give the same interface:
      { text() → {label: string}, num() → {label: string}, score() → {label: [bool]} | null (null = left out of the score),
        setScore(v | null), ai() → Claude's suggested marks | null, setAi(v), persist() (save now) } */
  App.frqRec = {
    fromSession: function (s, id) {
      return {
        text: function () { return s.frqText[id] || {} },
        num: function () { return s.frqNum[id] || {} },
        score: function () { return s.frqScore[id] || null },
        setScore: function (v) { if (v) s.frqScore[id] = v; else delete s.frqScore[id] },
        ai: function () { return (s.frqAi && s.frqAi[id]) || null },
        setAi: function (v) { s.frqAi = s.frqAi || {}; s.frqAi[id] = v },
        persist: function () { if (S().session === s) App.saveSession(0); else App.saveAttempt(s) }
      }
    },
    fromWork: function (w, save) {
      return {
        text: function () { return w.text || (w.text = {}) },
        num: function () { return w.num || (w.num = {}) },
        score: function () { return w.score || null },
        setScore: function (v) { w.score = v || null },
        ai: function () { return w.ai || null },
        setAi: function (v) { w.ai = v },
        persist: function () { if (save) save() }
      }
    }
  }

  /** A scoring card for one free-response question.
      o: { id, session | rec (an App.frqRec record), n? (number in the test; without it the heading is the title), onChange(),
           showQuestion (default true: a disclosure with the question and its data) } */
  App.renderFrqScore = function (o) {
    var f = S().B.frq[o.id], rec = o.rec || App.frqRec.fromSession(o.session, o.id), text = rec.text(), num = rec.num()
    var label = o.n ? 'Free response ' + o.n : f.title
    var chip = h('span', { class: 'chip' }), card = h('section', { class: 'card frq-score', 'aria-label': 'Scoring for ' + (o.n ? 'free response ' + o.n : Rich.plain(f.title)) }), boxes = []
    function included() { return !!rec.score() }
    function include(on) {
      if (on) { var sc = rec.score() || {}; f.parts.forEach(function (p) { if (!Array.isArray(sc[p.label])) sc[p.label] = p.rubric.map(function () { return false }) }); rec.setScore(sc) }
      else rec.setScore(null)
    }
    function total() { var sc = rec.score(), t = 0; if (sc) f.parts.forEach(function (p) { p.rubric.forEach(function (r, k) { if (sc[p.label] && sc[p.label][k]) t += r.pts }) }); return t }
    function sync() {
      var on = included()
      chip.className = 'chip ' + (on ? 'chip-accent' : '')
      chip.textContent = on ? total() + ' / ' + f.points + ' points' : 'Left out of your score'
      boxes.forEach(function (b) { b.cb.disabled = !on; b.cb.checked = on && !!(rec.score()[b.label] || [])[b.k] })
      segOn.setAttribute('aria-checked', on ? 'true' : 'false'); segOff.setAttribute('aria-checked', on ? 'false' : 'true')
    }
    function changed() { sync(); if (o.onChange) o.onChange() }
    var segOn = h('button', { type: 'button', class: 'seg-b', role: 'radio', text: 'Score it', onclick: function () { include(true); changed() } })
    var segOff = h('button', { type: 'button', class: 'seg-b', role: 'radio', text: 'Leave it out', onclick: function () { include(false); changed() } })
    card.appendChild(h('div', { class: 'row' }, h('h3', { style: { flex: '1 1 240px' }, rich: o.n ? label + ' · ' + f.title : label }), chip))
    card.appendChild(h('div', { class: 'row', style: { 'margin-top': '10px' } }, h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Count this question' }, segOn, segOff),
      UI.btn('Check my answers with Claude', { icon: 'spark', cls: 'btn-sm ai-only', onclick: function (ev) { App.AI.gradeRec(rec, o.id, aiBoxes, ev.currentTarget, function () { changed() }) } })))
    if (o.showQuestion !== false) card.appendChild(h('details', { class: 'disclose', style: { 'margin-top': '14px' } }, h('summary', { text: 'The question and its data' }),
      h('div', { class: 'disclose-body' }, h('div', { class: 'read', rich: f.intro }), f.figures && f.figures.length ? Fig.renderAll(f.figures) : null)))
    var aiBoxes = {}
    f.parts.forEach(function (p) {
      var mine = String(text[p.label] || '').trim()
      var rub = h('ul', { class: 'rubric' }, p.rubric.map(function (r, k) {
        var cb = h('input', { type: 'checkbox', onchange: function () { include(true); rec.score()[p.label][k] = cb.checked; changed() } })
        boxes.push({ cb: cb, label: p.label, k: k })
        return h('li', null, h('label', { class: 'check' }, cb, h('span', null, h('span', { class: 'pts', text: r.pts + (r.pts === 1 ? ' point  ' : ' points  ') }), h('span', { class: 'ex-text', rich: r.criterion }))))
      }))
      var ai = aiBoxes[p.label] = h('div', { hidden: true })
      card.appendChild(h('section', { class: 'frq-part' }, partHead(p),
        h('div', { class: 'read', rich: p.prompt }),
        p.figures && p.figures.length ? Fig.renderAll(p.figures) : null,
        h('div', { class: 'stack', style: { 'margin-top': '12px' } },
          h('div', null, h('h4', { class: 'fine', text: 'Your answer' }), h('div', { class: 'yours' + (mine ? '' : ' empty'), text: mine || 'Nothing typed for this part.' }), numLine(p, num[p.label]), o.yours ? o.yours(p) : null),
          h('div', null, h('h4', { class: 'fine', style: { 'margin-bottom': '6px' }, text: 'Scoring guideline: tick each point you earned' }), rub),
          ai,
          modelAnswer(p),
          commonErrors(p))))
    })
    if (rec.ai()) App.AI.showGradeRec(rec, o.id, aiBoxes, function () { changed() })
    sync()
    return card
  }

  /** Reusable pieces for the tabs. See the API notes; none of these change what the test runner does. */
  App.render = {
    LETTERS: LETTERS,
    question: function (o) { return App.renderQuestion(o) },
    explain: function (o) { return App.renderExplain(o) },
    frq: function (o) { return App.renderFrq(o) },
    frqHead: frqHead,
    frqPart: frqPart,
    frqScore: function (o) { return App.renderFrqScore(o) },
    numCheck: numCheck,
    parseNum: parseNum,
    numLine: numLine,
    modelAnswer: modelAnswer,
    commonErrors: commonErrors,
    autosize: autosize,
    /** Claude's second opinion on one free-response record: aiGrade(rec, id, boxes {label: element}, button, onApply). */
    aiGrade: function (rec, id, boxes, button, onApply) { return App.AI.gradeRec(rec, id, boxes, button, onApply) },
    aiShow: function (rec, id, boxes, onApply) { return App.AI.showGradeRec(rec, id, boxes, onApply) }
  }

  // ---------- the top bar and clock ----------
  function makeBar(s, sec, o) {
    var hide = !!App.pref('hideTimer')
    var label = h('span', { class: 'num' })
    var timer = h('button', { type: 'button', class: 'btn btn-ghost timer', title: 'Show or hide the clock', onclick: function () { hide = !hide; App.pref('hideTimer', hide); tick() } }, UI.icon('clock'), label)
    var sect = h('span'), prog = h('i')
    var el = h('div', { class: 'exam-bar' },
      h('div', { class: 'exam-bar-in' },
        h('div', { class: 'exam-id' }, h('b', { text: s.title }), sect),
        h('div', { class: 'exam-tools' }, timer,
          UI.btn('Reference', { kind: 'ghost', icon: 'book', title: 'Periodic table and equations', onclick: UI.openReference }),
          UI.btn('Calculator', { kind: 'ghost', icon: 'calc', title: 'Calculator', onclick: UI.openCalculator }),
          o.onPause ? UI.btn('Pause', { kind: 'ghost', icon: 'pause', title: 'Pause the clock', onclick: o.onPause }) : null,
          UI.btn('', { kind: 'ghost', icon: 'more', aria: 'More options', title: 'Save and exit, or end the test', onclick: o.onMore }))),
      h('div', { class: 'prog', role: 'progressbar', 'aria-label': 'Progress through this section', 'aria-valuemin': '0', 'aria-valuemax': '100' }, prog))
    function tick() {
      var used = s.el[sec] || 0, limit = s.timed ? s.minutes[sec] * 60 : 0, left = limit - used
      timer.classList.toggle('low', !!limit && left < 300 && left >= 0)
      timer.classList.toggle('over', !!limit && left < 0)
      label.textContent = hide ? 'Clock hidden' : limit ? (left >= 0 ? UI.fmtTime(left) + ' left' : UI.fmtTime(-left) + ' over') : UI.fmtTime(used)
    }
    tick()
    return { el: el, tick: tick, section: function (t) { sect.textContent = t }, progress: function (frac) { var p = Math.round(frac * 100); prog.style.width = p + '%'; prog.parentNode.setAttribute('aria-valuenow', String(p)) } }
  }
  /** Runs the section clock. Returns a stop function. */
  function runClock(s, sec, o) {
    var last = Date.now(), ticks = 0
    var iv = setInterval(function () {
      var now = Date.now(), d = Math.min(2, (now - last) / 1000)
      last = now
      if (o.paused() || document.hidden) return
      s.el[sec] = (s.el[sec] || 0) + d
      if (o.each) o.each(d)
      o.bar.tick()
      if (++ticks % 25 === 0) App.saveSession(0)
      var flag = 'over_' + sec
      if (s.timed && !s[flag] && s.el[sec] >= s.minutes[sec] * 60) {
        s[flag] = true
        UI.dialog({ title: 'Time is up for this section', body: h('p', { class: 'dlg-msg', text: 'On the real exam you would have to stop here. You can submit now, or keep working: the clock will show how far over you go.' }),
          actions: [{ label: 'Keep working', value: false }, { label: 'Submit this section', kind: 'primary', value: true }] }).then(function (v) { if (v && o.onTimeUp) o.onTimeUp() })
      }
    }, 1000)
    return function () { clearInterval(iv) }
  }
  function remap(s, keep) {
    var items = [], ans = {}, times = {}, flags = {}, elim = {}, checked = {}
    keep.forEach(function (old, k) {
      items.push(s.items[old]); ans[k] = s.answers[old]
      if (s.times[old]) times[k] = s.times[old]
      if (s.flags[old]) flags[k] = 1
      if (s.elim[old]) elim[k] = s.elim[old]
      if (s.checked[old]) checked[k] = 1
    })
    s.items = items; s.answers = ans; s.times = times; s.flags = flags; s.elim = elim; s.checked = checked; s.pos = 0
  }
  function discard() { S().session = null; Store.save('session', null); App.go('home') }
  /** Ends the test now, scoring only what was answered. */
  function endNow(s) {
    var keep = []
    s.items.forEach(function (it, i) { if (given(s.answers[i])) keep.push(i) })
    remap(s, keep)
    s.frqs = s.frqs.filter(function (id) { return frqHasText(s, id) })
    s.endedEarly = true
    if (!s.items.length && !s.frqs.length) { UI.toast('Nothing was answered, so there is nothing to score.'); discard(); return }
    if (s.frqs.length) { s.stage = 'score'; App.saveSession(0); App.rerender() } else App.finish()
  }
  function moreMenu(s) {
    var handle = {}
    function item(icon, title, text, fn) {
      return h('button', { type: 'button', class: 'btn', style: { 'justify-content': 'flex-start', 'text-align': 'left', width: '100%', padding: '12px 14px' }, onclick: function () { handle.close(); fn() } },
        UI.icon(icon), h('span', null, h('b', { text: title }), h('br'), h('span', { class: 'fine', text: text })))
    }
    UI.dialog({ title: s.title, handle: handle, body: h('div', { class: 'stack' },
      item('home', 'Save and exit', 'Your answers and the clock are kept. Resume from the home screen.', function () { App.saveSession(0); App.go('home') }),
      item('chart', 'End the test and score it', 'Only the questions you answered are scored.', function () { endNow(s) }),
      item('trash', 'Discard this test', 'Delete the answers and start something else.', function () { UI.confirm('Discard this test?', 'Your answers will be deleted.', 'Discard', true).then(function (yes) { if (yes) discard() }) })) })
  }

  // ---------- stages ----------
  var MODE_LABEL = { exam: 'Exam mode', study: 'Study mode' }
  function intro(el, s) {
    var B = S().B, nL = 0, nS = 0, frqOnly = !s.items.length
    var sharedIn = s.items.some(function (it) { return it.set && Engine.sharedList(it.set) }) // the paper has a shared answer list
    s.frqs.forEach(function (id) { if (B.frq[id].kind === 'long') nL++; else nS++ })
    function row(icon, text) { return h('li', null, UI.icon(icon, 20), h('span', { text: text })) }
    var h1 = h('h1', { text: s.title })
    var page = h('div', { class: 'page page-narrow fade-in' }, h('div', { class: 'sheet' },
      h('p', { class: 'eyebrow', text: MODE_LABEL[s.mode] + (s.timed ? ' · timed' : ' · untimed') }), h1,
      h('ul', { class: 'intro-list' },
        s.items.length ? row('list', s.items.length + ' multiple-choice questions' + (s.timed ? ' in ' + UI.fmtMins(s.minutes.mcq) + (s.kind === 'classmcq' ? ' (90 seconds each).' : ', the pace of the real exam (90 seconds each).') : ', untimed.')) : null,
        s.frqs.length ? row('edit', s.frqs.length + ' free-response question' + (s.frqs.length === 1 ? '' : 's') + ' (' + [nL ? nL + ' long' : '', nS ? nS + ' short' : ''].filter(Boolean).join(', ') + '), about ' + UI.fmtMins(s.minutes.frq) + (frqOnly && s.timed ? ' on the clock' : '') + '. You score them afterwards against the scoring guideline, the way AP readers do.') : null,
        frqOnly && s.kind === 'classfrq' ? row('list', 'The units are mixed, as in your teacher\'s review packet. Show all your work: write each calculation as a chain of conversion factors with units, and give reasons in a sentence or two.') : null,
        s.kind === 'ap' ? row('list', 'Like the real AP exam: every unit of the course (' + Engine.unitsText(Engine.allUnits()) + '), with as many multiple-choice questions from each unit as the exam weights give it, and AP-style questions only. Section I, multiple choice, comes first, then Section II, free response' + (s.timed ? ', each on its own clock.' : '.') +
          (s.fill && s.fill.short && s.fill.short.length && App.fillText ? ' ' + App.fillText(s.fill) : '')) : null,
        s.kind === 'classmcq' ? row('list', 'The units are mixed, as in your teacher\'s review packet, and Unit 6 has the most questions.' + (sharedIn ? ' Where questions share one list of choices, a choice can be the answer to more than one of them, or to none.' : '')) : null,
        row('calc', 'A calculator, the periodic table and the equation sheet are available the whole time from the bar at the top.'),
        frqOnly ? row('eye', s.mode === 'exam' ? 'The scoring guidelines and model answers appear when you finish, so write every answer first.' : 'Work at your own pace. The scoring guidelines and model answers appear when you finish.')
          : s.mode === 'exam' ? row('eye', 'Answers and explanations appear after you submit. There is no penalty for guessing, so answer every question.')
          : row('eye', 'Choose an answer and press Check. You will see why your choice is right or wrong, and why each of the others is wrong, before you move on.'),
        s.branch && s.branch.length ? row('target', 'This quiz also branches into ' + s.branch.map(function (t) { return t + ' ' + (B.topic[t] ? B.topic[t].name : '') }).join(', ') + ', which your weak topics depend on.') : null),
      h('div', { class: 'row' },
        UI.btn('Begin', { kind: 'primary', cls: 'btn-lg', iconEnd: 'right', onclick: function () { s.stage = s.items.length ? 'mcq' : 'frq'; s.started = Date.now(); App.saveSession(0); App.rerender() } }),
        s.config && !s.config.ids ? UI.btn('Different questions', { icon: 'refresh', title: 'Build this test again with other questions', onclick: function () {
          var cfg = App.freshConfig(s.config, s), exam = App.build(cfg)
          if (!exam.items.length && !exam.frqs.length) return
          S().session = App.newSession(exam, cfg); App.saveSession(0); App.rerender(); UI.toast('New questions drawn.')
        } }) : null,
        h('span', { class: 'spacer' }),
        UI.btn('Not now', { kind: 'ghost', onclick: discard }))))
    el.appendChild(page)
    App.focusHead(h1)
  }

  function mcq(el, s) {
    var n = s.items.length, study = s.mode === 'study', paused = false, navOpen = false
    if (!n) { afterMcq(s); return }
    if (!(s.pos >= 0 && s.pos < n)) s.pos = 0
    var bar = makeBar(s, 'mcq', { onPause: function () { paused = !paused; draw(); }, onMore: function () { moreMenu(s) } })
    var body = h('div', { class: 'exam-body' }), foot = h('div', { class: 'exam-foot' })
    el.appendChild(bar.el); el.appendChild(body); el.appendChild(foot)

    function answered() { var c = 0; for (var i = 0; i < n; i++) if (given(s.answers[i])) c++; return c }
    function draw(focusPos) {
      var i = s.pos, it = s.items[i], done = !!s.checked[i]
      UI.clear(body)
      bar.section('Multiple choice · ' + answered() + ' of ' + n + ' answered')
      bar.progress(answered() / n)
      if (paused) {
        body.appendChild(h('div', { class: 'sheet paused' }, h('h2', { text: 'Paused' }), h('p', { class: 'muted', style: { margin: '8px 0 18px' }, text: 'The clock is stopped and the question is hidden.' }),
          UI.btn('Resume', { kind: 'primary', icon: 'play', onclick: function () { paused = false; draw() } })))
        drawFoot()
        return
      }
      var sheet = h('article', { class: 'sheet' })
      sheet.appendChild(App.renderQuestion({ item: it, items: s.items, index: i, total: n, answer: s.answers[i], reveal: study && done, elim: s.elim[i] || {}, flagged: !!s.flags[i], showMeta: study && done,
        onPick: pick, onElim: cross, onFlag: flag }))
      if (study && done) sheet.appendChild(App.renderExplain({ item: it, answer: s.answers[i] }))
      else if (study) {
        sheet.appendChild(h('div', { class: 'q-actions' },
          UI.btn('Check answer', { kind: 'primary', icon: 'check', disabled: !chose(s.answers[i]), onclick: check }),
          UI.btn('Show me the answer', { kind: 'ghost', onclick: function () { s.answers[i] = -1; check() } }),
          h('span', { class: 'kbd-hint' }, 'Keys: ', h('kbd', { text: 'A' }), '–', h('kbd', { text: 'D' }), ' choose, ', h('kbd', { text: 'Enter' }), ' check, ', h('kbd', { text: '←' }), ' ', h('kbd', { text: '→' }), ' move')))
      }
      body.appendChild(sheet)
      drawFoot()
      if (focusPos !== undefined) { var b = body.querySelector('.choice[data-pos="' + focusPos + '"]'); if (b && !b.disabled) b.focus() }
    }
    function drawFoot() {
      var i = s.pos
      UI.clear(foot)
      if (navOpen) foot.appendChild(h('div', { class: 'navgrid-wrap' }, navGrid(s, function (k) { s.pos = k; navOpen = false; App.saveSession(); draw(); g.scrollTo(0, 0) }), legend(study)))
      foot.appendChild(h('div', { class: 'exam-foot-in' },
        UI.btn('Back', { icon: 'left', disabled: i === 0 || paused, onclick: function () { go(-1) } }),
        UI.btn((i + 1) + ' of ' + n, { icon: 'grid', kind: 'ghost', cls: navOpen ? 'btn-on' : '', title: 'Show all questions', aria: 'Question ' + (i + 1) + ' of ' + n + '. Show all questions', onclick: function () { navOpen = !navOpen; drawFoot() } }),
        h('span', { class: 'spacer' }),
        UI.btn(i === n - 1 ? 'Review' : 'Next', { kind: 'primary', iconEnd: 'right', disabled: paused, onclick: function () { go(1) } })))
    }
    function pick(pos) {
      var i = s.pos
      if (paused || (study && s.checked[i]) || pos < 0 || pos > 3) return
      s.answers[i] = pos
      if (s.elim[i]) delete s.elim[i][pos]
      App.saveSession()
      draw(pos)
    }
    function cross(pos) {
      var i = s.pos, e = s.elim[i] = s.elim[i] || {}
      if (e[pos]) delete e[pos]; else { e[pos] = 1; if (s.answers[i] === pos) delete s.answers[i] }
      App.saveSession()
      draw()
    }
    function flag() { var i = s.pos; if (s.flags[i]) delete s.flags[i]; else s.flags[i] = 1; App.saveSession(); draw() }
    function check() {
      var i = s.pos
      if (!given(s.answers[i])) { UI.toast('Choose an answer first.'); return }
      s.checked[i] = 1
      App.saveSession(0)
      draw()
      var v = body.querySelector('.verdict')
      if (v && v.scrollIntoView) v.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }
    function go(d) {
      if (paused) return
      var k = s.pos + d
      if (k < 0) return
      if (k >= n) { s.stage = 'check'; App.saveSession(0); App.rerender(); return }
      s.pos = k
      App.saveSession()
      draw()
      g.scrollTo(0, 0)
    }
    function onKey(ev) {
      if (UI.layerOpen() || paused || ev.metaKey || ev.ctrlKey || ev.altKey) return
      var t = ev.target, tag = t && t.tagName, k = ev.key
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (k >= '1' && k <= '4') pick(+k - 1)
      else if (/^[a-d]$/i.test(k)) pick('abcd'.indexOf(k.toLowerCase()))
      else if (k === 'ArrowRight') go(1)
      else if (k === 'ArrowLeft') go(-1)
      else if (k === 'f' || k === 'F') flag()
      else if (k === 'Enter' && study) {
        // On a link or a button Enter does what that control does, except on the choice that is already picked: a letter key
        // leaves the focus there, and "A–D choose, Enter check" must still check the answer.
        var onPicked = tag === 'BUTTON' && t.classList.contains('choice') && t.getAttribute('aria-pressed') === 'true'
        if ((tag === 'BUTTON' && !onPicked) || tag === 'A' || tag === 'SUMMARY') return
        if (s.checked[s.pos]) go(1); else check()
      }
      else return
      ev.preventDefault()
    }
    document.addEventListener('keydown', onKey)
    var stop = runClock(s, 'mcq', { bar: bar, paused: function () { return paused }, each: function (d) { var i = s.pos; if (!(study && s.checked[i])) s.times[i] = (s.times[i] || 0) + d },
      onTimeUp: function () { s.stage = 'check'; App.saveSession(0); App.rerender() } })
    S().cleanup = function () { stop(); document.removeEventListener('keydown', onKey); if (S().session === s) App.saveSession(0) }
    draw()
  }
  function navGrid(s, onGo) {
    var study = s.mode === 'study'
    return h('div', { class: 'navgrid' }, s.items.map(function (it, i) {
      var a = s.answers[i], done = study && s.checked[i], ok = done && a === Engine.keyPos(it)
      var cls = 'nq' + (i === s.pos ? ' cur' : '') + (done ? (ok ? ' ok' : ' no') : given(a) ? ' ans' : '') + (s.flags[i] ? ' flag' : '')
      return h('button', { type: 'button', class: cls, text: String(i + 1), 'aria-label': 'Question ' + (i + 1) + (done ? (ok ? ', correct' : ', missed') : given(a) ? ', answered' : ', not answered') + (s.flags[i] ? ', flagged' : ''), onclick: function () { onGo(i) } })
    }))
  }
  function legend(study) {
    return h('div', { class: 'legend' }, h('span', null, h('i', { class: 'l-ans' }), 'Answered'), h('span', null, h('i'), 'Not answered'), h('span', null, h('i', { class: 'l-flag' }), 'Flagged'),
      study ? h('span', { text: 'Green and red show checked answers.' }) : null)
  }
  function afterMcq(s) {
    if (s.frqs.length) { s.stage = 'frqintro'; App.saveSession(0); App.rerender() } else if (s.items.length) App.finish(); else discard()
  }

  function check(el, s) {
    var n = s.items.length, blank = 0, flagged = 0
    for (var i = 0; i < n; i++) { if (!given(s.answers[i])) blank++; if (s.flags[i]) flagged++ }
    var h1 = h('h1', { text: 'Review your answers' })
    function back(k) { s.pos = k; s.stage = 'mcq'; App.saveSession(0); App.rerender() }
    function submit() {
      function doIt() {
        if (s.mode === 'study' && blank) { var keep = []; s.items.forEach(function (it, k) { if (given(s.answers[k])) keep.push(k) }); remap(s, keep) }
        afterMcq(s)
      }
      if (blank === n) { UI.toast('Answer at least one question first.'); return }
      if (blank) UI.confirm('Submit with ' + blank + ' unanswered?', s.mode === 'exam' ? 'Unanswered questions are scored as wrong, as on the real exam, where a guess can only help.' : 'Unanswered questions are left out of this quiz and stay in the pool for later.', 'Submit', false).then(function (yes) { if (yes) doIt() })
      else doIt()
    }
    el.appendChild(h('div', { class: 'page page-narrow fade-in' }, h('div', { class: 'sheet stack' },
      h('p', { class: 'eyebrow', text: s.title + ' · multiple choice' }), h1,
      h('div', { class: 'row' }, h('span', { class: 'chip chip-accent', text: (n - blank) + ' of ' + n + ' answered' }), blank ? h('span', { class: 'chip chip-warn', text: blank + ' unanswered' }) : null, flagged ? h('span', { class: 'chip', text: flagged + ' flagged' }) : null,
        s.timed ? h('span', { class: 'chip', text: UI.fmtTime(s.el.mcq || 0) + ' used of ' + UI.fmtMins(s.minutes.mcq) }) : null),
      h('p', { class: 'muted', text: 'Choose a number to go back to that question.' }),
      navGrid(s, back), legend(s.mode === 'study'),
      h('div', { class: 'row', style: { 'margin-top': '10px' } },
        UI.btn('Back to the questions', { icon: 'left', onclick: function () { back(Math.min(s.pos, n - 1)) } }), h('span', { class: 'spacer' }),
        UI.btn(s.frqs.length ? 'Submit and go to free response' : 'Submit and see results', { kind: 'primary', cls: 'btn-lg', iconEnd: 'right', onclick: submit })))))
    App.focusHead(h1)
  }

  function frqIntro(el, s) {
    var h1 = h('h1', { text: 'Free response' })
    function row(icon, text) { return h('li', null, UI.icon(icon, 20), h('span', { text: text })) }
    el.appendChild(h('div', { class: 'page page-narrow fade-in' }, h('div', { class: 'sheet' },
      h('p', { class: 'eyebrow', text: s.title + ' · section II' }), h1,
      h('ul', { class: 'intro-list' },
        row('edit', s.frqs.length + ' question' + (s.frqs.length === 1 ? '' : 's') + ', about ' + UI.fmtMins(s.minutes.frq) + (s.timed ? ' on the clock.' : ' at exam pace.')),
        row('list', 'Show your work and give reasons, as you would on paper. Type your reasoning in the boxes. For a drawing or a graph, sketch it on paper and describe it in a sentence.'),
        row('check', 'When you finish, you compare each answer with the scoring guideline and tick the points you earned. That comparison is where most of the learning happens.')),
      h('div', { class: 'row' },
        UI.btn('Begin free response', { kind: 'primary', cls: 'btn-lg', iconEnd: 'right', onclick: function () { s.stage = 'frq'; s.fpos = 0; App.saveSession(0); App.rerender() } }),
        h('span', { class: 'spacer' }),
        UI.btn('Skip free response this time', { kind: 'ghost', onclick: function () { s.frqs = []; s.skippedFrq = true; if (s.items.length) App.finish(); else discard() } })))))
    App.focusHead(h1)
  }

  function frq(el, s) {
    var B = S().B, k = s.frqs.length, paused = false
    if (!k) { App.finish(); return }
    if (!(s.fpos >= 0 && s.fpos < k)) s.fpos = 0
    var bar = makeBar(s, 'frq', { onPause: function () { paused = !paused; draw() }, onMore: function () { moreMenu(s) } })
    var body = h('div', { class: 'exam-body' }), foot = h('div', { class: 'exam-foot' })
    el.appendChild(bar.el); el.appendChild(body); el.appendChild(foot)
    function draw() {
      var i = s.fpos, id = s.frqs[i], f = B.frq[id]
      UI.clear(body); UI.clear(foot)
      bar.section('Free response · question ' + (i + 1) + ' of ' + k)
      bar.progress((i + 1) / k)
      if (paused) {
        body.appendChild(h('div', { class: 'sheet paused' }, h('h2', { text: 'Paused' }), h('p', { class: 'muted', style: { margin: '8px 0 18px' }, text: 'The clock is stopped and the question is hidden.' }),
          UI.btn('Resume', { kind: 'primary', icon: 'play', onclick: function () { paused = false; draw() } })))
      } else {
        body.appendChild(h('article', { class: 'sheet' }, App.renderFrq({ frq: f, n: i + 1, total: k, text: s.frqText[id], num: s.frqNum[id],
          onText: function (label, v) { (s.frqText[id] = s.frqText[id] || {})[label] = v; App.saveSession(1500) },
          onNum: function (label, v) { (s.frqNum[id] = s.frqNum[id] || {})[label] = v; App.saveSession(1500) } })))
      }
      foot.appendChild(h('div', { class: 'exam-foot-in' },
        UI.btn('Previous question', { icon: 'left', disabled: i === 0 || paused, onclick: function () { move(-1) } }),
        h('span', { class: 'spacer' }),
        i < k - 1 ? UI.btn('Next question', { kind: 'primary', iconEnd: 'right', disabled: paused, onclick: function () { move(1) } })
          : UI.btn('Finish and score', { kind: 'primary', iconEnd: 'right', disabled: paused, onclick: finish })))
    }
    function move(d) { s.fpos = Math.max(0, Math.min(k - 1, s.fpos + d)); App.saveSession(0); draw(); g.scrollTo(0, 0) }
    function finish() { s.stage = 'score'; App.saveSession(0); App.rerender() }
    var stop = runClock(s, 'frq', { bar: bar, paused: function () { return paused }, onTimeUp: finish })
    S().cleanup = function () { stop(); if (S().session === s) App.saveSession(0) }
    draw()
  }

  function score(el, s) {
    var h1 = h('h1', { text: 'Score your free response' }), sum = h('span', { class: 'chip chip-accent' })
    // Questions with something written start out counted; blank ones start out left out.
    if (!s.scoreInit) {
      s.scoreInit = true
      s.frqs.forEach(function (id) { if (frqHasText(s, id) && !s.frqScore[id]) { var sc = s.frqScore[id] = {}; S().B.frq[id].parts.forEach(function (p) { sc[p.label] = p.rubric.map(function () { return false }) }) } })
    }
    function totals() {
      var pts = 0, max = 0, zero = []
      s.frqs.forEach(function (id, i) {
        var sc = s.frqScore[id], f = S().B.frq[id], t = 0
        if (!sc) return
        f.parts.forEach(function (p) { p.rubric.forEach(function (r, k) { if (sc[p.label] && sc[p.label][k]) t += r.pts }) })
        pts += t; max += f.points
        if (!t) zero.push(i + 1)
      })
      return { pts: pts, max: max, zero: zero }
    }
    function refresh() { var t = totals(); sum.textContent = t.max ? t.pts + ' of ' + t.max + ' points so far' : 'No question is being counted'; App.saveSession(1200) }
    var page = h('div', { class: 'page page-narrow fade-in' })
    page.appendChild(h('header', { class: 'hero' }, h('p', { class: 'eyebrow', text: s.title + ' · scoring' }), h1,
      h('p', { class: 'lede', text: 'Compare each answer with the scoring guideline and tick every point you earned. Be as strict as an AP reader: a point counts only when your answer shows everything the guideline asks for.' })))
    var list = h('div', { class: 'stack', style: { 'margin-top': '22px' } })
    s.frqs.forEach(function (id, i) { list.appendChild(App.renderFrqScore({ session: s, id: id, n: i + 1, onChange: refresh })) })
    page.appendChild(list)
    page.appendChild(h('div', { class: 'card row', style: { 'margin-top': '18px', position: 'sticky', bottom: '10px' } }, sum, h('span', { class: 'spacer' }),
      !s.endedEarly ? UI.btn('Back to my answers', { icon: 'left', onclick: function () { s.stage = 'frq'; App.saveSession(0); App.rerender() } }) : null,
      UI.btn('See my results', { kind: 'primary', cls: 'btn-lg', iconEnd: 'right', onclick: function () {
        var t = totals()
        if (t.zero.length) UI.confirm('No points ticked on question ' + t.zero.join(', ') + '?', 'A counted question with nothing ticked scores zero. Choose “Leave it out” on a question you did not attempt.', 'Yes, continue', false).then(function (yes) { if (yes) App.finish() })
        else App.finish()
      } })))
    el.appendChild(page)
    refresh()
    App.focusHead(h1)
  }

  var STAGES = { intro: intro, mcq: mcq, check: check, frqintro: frqIntro, frq: frq, score: score }
  App.views.exam = function (el) {
    var s = S().session
    if (!s) { App.go('home'); return }
    ;(STAGES[s.stage] || intro)(el, s)
  }
})(window)
