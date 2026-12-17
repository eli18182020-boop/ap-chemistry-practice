/* The results screen: scores, what they say, weak topics, follow-up quizzes, and a review of every question. */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI.h, Engine = g.Engine, Store = g.Store, Rich = g.Rich
  var App = g.App = g.App || {}
  App.views = App.views || {}
  var LETTERS = 'ABCD'
  var DIFF = { 1: 'Straightforward', 2: 'Exam level', 3: 'Challenging' }
  function given(a) { return a !== undefined && a !== null }

  function stat(k, v, small, sub, cls) {
    return h('div', { class: 'stat' + (cls ? ' ' + cls : '') }, h('span', { class: 'k', text: k }), h('span', { class: 'v' }, v, small ? h('small', { text: small }) : null), h('span', { class: 's', text: sub || '' }))
  }
  /** An AP estimate only means something for a test that is long enough and spans most of the course. The class-style MCQ final is
      long enough, but its questions and unit mix follow the teacher's final review, not the AP exam: like the 23-question
      class-style test (too short for one), it shows its score as a percentage with no AP estimate. A retry holds only the
      questions that were missed, so it has none either. */
  function apEligible(res, s) { return !(s && (s.kind === 'classmcq' || s.kind === 'retry')) && Object.keys(res.byUnit).length >= 4 && (res.mcq.n >= 30 || (res.mcq.n >= 15 && res.frq.scored > 0)) }
  /** What a Full AP exam did when some units had too few questions for their AP weight: exam.fill = { short: [{ unit, want, got }],
      filled }. E.g. "Unit 8 had 2 of its 9 questions, so 7 places went to the other units." */
  function fillText(fill) {
    var parts = fill.short.map(function (x) { return 'Unit ' + x.unit + ' had ' + (x.got ? x.got + ' of its ' + x.want : 'none of its ' + x.want) + ' questions' })
    var want = 0, got = 0
    fill.short.forEach(function (x) { want += x.want; got += x.got })
    return 'Not every unit had enough questions yet for its AP weight: ' + parts.join(', ') + '. ' + (fill.filled ? fill.filled + ' place' + (fill.filled === 1 ? ' went' : 's went') + ' to the other units instead' : 'The other units had no questions to spare either') + (fill.filled < want - got ? ', so the test has fewer questions than planned.' : '.')
  }
  App.fillText = fillText
  function unitName(u) { var x = App.S.B.units.filter(function (y) { return y.unit === +u })[0]; return x ? x.name : '' }

  /** Free-response points per unit over the scored questions: [{ unit, pts, max, n }] in unit order. */
  function frqByUnit(s, res) {
    var by = {}
    s.frqs.forEach(function (id) {
      var fr = res.frq.per[id]
      if (!fr || !fr.scored) return
      var e = by[fr.unit] || (by[fr.unit] = { unit: fr.unit, pts: 0, max: 0, n: 0 })
      e.pts += fr.pts; e.max += fr.max; e.n++
    })
    return Object.keys(by).map(function (u) { return by[u] }).sort(function (a, b) { return a.unit - b.unit })
  }
  /** Plain sentences about what the numbers show. */
  function insights(s, res) {
    var out = [], units = Object.keys(res.byUnit).map(function (u) { var e = res.byUnit[u]; return { u: +u, n: e.n, c: e.c, p: e.c / e.n } }).filter(function (x) { return x.n >= 2 })
    if (units.length >= 2) {
      var hi = units.slice().sort(function (a, b) { return b.p - a.p || b.n - a.n })[0], lo = units.slice().sort(function (a, b) { return a.p - b.p || b.n - a.n })[0]
      if (hi.u !== lo.u && hi.p > lo.p) out.push('Strongest: Unit ' + hi.u + ' (' + hi.c + ' of ' + hi.n + '). Most to gain: Unit ' + lo.u + ', ' + unitName(lo.u) + ' (' + lo.c + ' of ' + lo.n + ').')
    }
    var skills = Object.keys(res.bySkill).map(function (k) { var e = res.bySkill[k]; return { k: k, n: e.n, c: e.c, p: e.c / e.n } }).filter(function (x) { return x.n >= 3 }).sort(function (a, b) { return a.p - b.p })
    if (skills.length >= 2 && res.mcq.pct !== null && skills[0].p < res.mcq.pct - 0.12) out.push((Engine.SKILLS[skills[0].k] || skills[0].k) + ' questions cost you the most: ' + skills[0].c + ' of ' + skills[0].n + ' right.')
    var d1 = res.byDiff[1], d3 = res.byDiff[3]
    if (d1 && d3 && d1.n >= 3 && d3.n >= 3) {
      if (d1.c / d1.n < 0.7) out.push('You missed ' + (d1.n - d1.c) + ' of the ' + d1.n + ' straightforward questions. Those are the fastest points to win back.')
      else if (d3.c / d3.n < 0.5) out.push('You handled the straightforward questions (' + d1.c + ' of ' + d1.n + ') and lost most ground on the challenging ones (' + d3.c + ' of ' + d3.n + ').')
    }
    var fu = res.mcq.n ? [] : frqByUnit(s, res).filter(function (e) { return e.max > 0 })
    if (fu.length >= 2) {
      var fhi = fu.slice().sort(function (a, b) { return b.pts / b.max - a.pts / a.max })[0], flo = fu.slice().sort(function (a, b) { return a.pts / a.max - b.pts / b.max })[0]
      if (fhi.unit !== flo.unit && fhi.pts / fhi.max > flo.pts / flo.max) out.push('Strongest free response: Unit ' + fhi.unit + ' (' + fhi.pts + ' of ' + fhi.max + ' points). Most to gain: Unit ' + flo.unit + ', ' + unitName(flo.unit) + ' (' + flo.pts + ' of ' + flo.max + ').')
    }
    if (res.mcq.blank && s.mode === 'exam') out.push('You left ' + res.mcq.blank + ' blank. On the real exam a guess can only help, so never leave a bubble empty.')
    if (res.mcq.n >= 5 && (s.el && s.el.mcq)) {
      var per = s.el.mcq / res.mcq.n, limit = s.minutes ? s.minutes.mcq * 60 : 0
      if (s.timed && limit && s.el.mcq > limit + 30) out.push('You went ' + UI.fmtMins(Math.ceil((s.el.mcq - limit) / 60)) + ' over the time limit for multiple choice. Practice moving on after about 90 seconds and coming back.')
      else if (per < 45 && res.mcq.pct !== null && res.mcq.pct < 0.7) out.push('You averaged ' + Math.round(per) + ' seconds per question, and the exam allows 90. Using that time to check units and signs would likely catch some of these.')
      var slow = 0, slowMiss = 0
      res.per.forEach(function (p) { if (p.secs > 150) { slow++; if (!p.ok) slowMiss++ } })
      if (slow >= 3 && slowMiss / slow > 0.6) out.push(slow + ' questions took you more than two and a half minutes, and you missed ' + slowMiss + ' of them. When a question stalls, flag it, guess, and move on.')
    }
    return out
  }

  function summaryText(s, res, an) {
    var B = App.S.B, L = []
    L.push('AP Chemistry final practice: ' + s.title + ' (' + (s.mode === 'study' ? 'study mode' : 'exam mode') + ', ' + UI.fmtDate(s.finished || s.updated || Date.now()) + ')')
    if (res.mcq.n) L.push('Multiple choice: ' + res.mcq.correct + '/' + res.mcq.n + ' (' + UI.pct(res.mcq.pct) + ')')
    if (res.frq.scored) L.push('Free response: ' + res.frq.pts + '/' + res.frq.scoredMax + ' (' + UI.pct(res.frq.pct) + ')')
    if (apEligible(res, s) && res.ap) L.push('Rough AP estimate: ' + res.ap)
    if (Object.keys(res.byUnit).length) L.push('By unit: ' + Object.keys(res.byUnit).map(function (u) { return 'U' + u + ' ' + res.byUnit[u].c + '/' + res.byUnit[u].n }).join(', '))
    var fu = frqByUnit(s, res)
    if (!res.mcq.n && fu.length) L.push('Free response by unit: ' + fu.map(function (e) { return 'U' + e.unit + ' ' + e.pts + '/' + e.max }).join(', '))
    var weak = an.weak.filter(function (t) { return t.missedNow > 0 }).slice(0, 10)
    if (weak.length) L.push('Topics to work on: ' + weak.map(function (t) { var e = res.byTopic[t.id]; return t.id + ' ' + t.name + (e ? ' (' + e.c + '/' + e.n + ')' : '') }).join('; '))
    var missed = []
    s.items.forEach(function (it, i) { if (!res.per[i].ok) { var q = Engine.question(it); missed.push(it.topic + ' ' + (Engine.SKILLS[q.skill] || q.skill).toLowerCase()) } })
    if (missed.length) L.push('Missed questions (topic, type): ' + missed.join('; '))
    return L.join('\n')
  }
  function coachPrompt(s, res, an) {
    // the units the test covered (a Full AP exam: the whole course; the semester final: Units 1–6)
    var covered = Engine.unitsText(Object.keys(res.byUnit).concat(s.frqs.map(function (id) { return App.S.B.frq[id] ? App.S.B.frq[id].unit : 0 })))
    var B = App.S.B, L = ['You are an AP Chemistry teacher. A student preparing for ' + (s.kind === 'ap' ? 'the AP Chemistry exam (all nine units)' : 'an AP Chemistry exam') + ' just finished a practice test' + (covered ? ' on ' + covered : '') + '. From the data below, write a short study plan.',
      'Do three things: (1) name the two or three patterns behind the mistakes (for example unit conversions, signs, reading graphs, confusing two ideas), citing the topics; (2) list what to study next, in priority order, with one concrete action each; (3) end with one sentence of honest encouragement. Keep it under 230 words.', '', summaryText(s, res, an), '', 'Details of each missed multiple-choice question:']
    var count = 0
    s.items.forEach(function (it, i) {
      var p = res.per[i], q = Engine.question(it)
      if (p.ok || count >= 18) return
      count++
      var t = B.topic[it.topic]
      L.push('- ' + it.topic + ' ' + (t ? t.name : '') + ' [' + q.skill + ', difficulty ' + q.difficulty + ']: ' + (p.blank || p.chosen === undefined ? 'left blank.' : 'the mistake behind the chosen answer: ' + App.AI.plain(q.rationales[p.chosen]).slice(0, 260)) + ' Key idea: ' + App.AI.plain(q.takeaway).slice(0, 200))
    })
    Object.keys(res.frq.per).forEach(function (id) {
      var fr = res.frq.per[id]
      if (!fr.scored) return
      var lost = Object.keys(fr.parts).filter(function (l) { return fr.parts[l].pts < fr.parts[l].max }).map(function (l) { return l + ' (topic ' + fr.parts[l].topic + ')' })
      L.push('- Free response "' + Rich.plain(B.frq[id].title) + '": ' + fr.pts + '/' + fr.max + (lost.length ? ', lost points on ' + lost.join(', ') : ''))
    })
    return L.join('\n')
  }

  function scoring(el, s) {
    var h1 = h('h1', { text: 'Free-response scoring' })
    var page = h('div', { class: 'page page-narrow fade-in' })
    page.appendChild(h('header', { class: 'hero' }, h('p', { class: 'eyebrow', text: s.title }), h1,
      h('p', { class: 'lede', text: 'Tick each point you earned against the scoring guideline. Your results update when you save.' })))
    var list = h('div', { class: 'stack', style: { 'margin-top': '22px' } })
    s.frqs.forEach(function (id, i) { list.appendChild(App.renderFrqScore({ session: s, id: id, n: i + 1 })) })
    page.appendChild(list)
    page.appendChild(h('div', { class: 'card row', style: { 'margin-top': '18px', position: 'sticky', bottom: '10px' } }, h('span', { class: 'spacer' }),
      UI.btn('Save and return to results', { kind: 'primary', cls: 'btn-lg', onclick: function () {
        var res = Engine.score(s), before = App.Track ? App.Track.snapshot() : null
        Engine.foldFrq(App.S.state, s, res)
        if (before) { // free-response points scored now can make more topics learned: added to the attempt's tracker note
          var gn = App.Track.gains(before), was = s.track || { topics: [], units: [] }
          s.track = { topics: was.topics.concat(gn.topics.filter(function (t) { return was.topics.indexOf(t) < 0 })), units: was.units.concat(gn.units.filter(function (u) { return was.units.indexOf(u) < 0 })) }
        }
        App.saveAttempt(s)
        App.S.arg = {}
        App.rerender()
      } })))
    el.appendChild(page)
    App.focusHead(h1)
  }

  App.views.results = function (el, arg) {
    var st = App.S, s = st.last, B = st.B
    if (!s) {
      var lastId = st.state.kept[st.state.kept.length - 1]
      if (!lastId) { App.go('home'); return }
      el.appendChild(h('div', { class: 'page loading' }, h('div', null, h('div', { class: 'spinner' }), h('p', { text: 'Loading your last results…' }))))
      Store.read('att-' + lastId).then(function (att) { if (att && App.usable(att)) { st.last = att; if (st.view === 'results') App.rerender() } else if (st.view === 'results') App.go('home') })
      return
    }
    if (!App.usable(s)) { st.last = null; App.go('home'); return }
    if (arg && arg.scoring) { scoring(el, s); return }

    var res = Engine.score(s), rec = Engine.recommend(st.state, res), an = rec.analysis
    var page = h('div', { class: 'page fade-in' }), h1 = h('h1', { text: s.title })
    page.appendChild(h('header', { class: 'hero' }, h('p', { class: 'eyebrow', text: 'Results · ' + UI.fmtDate(s.finished || s.updated || Date.now()) + ' · ' + (s.mode === 'study' ? 'study mode' : 'exam mode') + (s.endedEarly ? ' · ended early' : '') }), h1))

    // score tiles
    var tiles = h('div', { class: 'score-tiles' })
    if (res.mcq.n) tiles.appendChild(stat('Multiple choice', String(res.mcq.correct), ' / ' + res.mcq.n, UI.pct(res.mcq.pct) + (res.mcq.blank ? ' · ' + res.mcq.blank + ' unanswered' : '')))
    if (res.frq.n) {
      var unscored = res.frq.n - res.frq.scored
      tiles.appendChild(res.frq.scored ? stat('Free response', String(res.frq.pts), ' / ' + res.frq.scoredMax, UI.pct(res.frq.pct) + (unscored ? ' · ' + unscored + ' not scored' : ''))
        : stat('Free response', '—', '', 'Not scored yet'))
    }
    if (res.mcq.n && s.el && s.el.mcq > 5) tiles.appendChild(stat('Time on multiple choice', UI.fmtTime(s.el.mcq), '', Math.round(s.el.mcq / res.mcq.n) + ' s per question · the exam allows 90 s'))
    if (!res.mcq.n && res.frq.n && s.el && s.el.frq > 5) tiles.appendChild(stat('Time on free response', UI.fmtTime(s.el.frq), '', s.minutes && s.minutes.frq ? 'suggested ' + UI.fmtMins(s.minutes.frq) + ' at exam pace' : ''))
    if (apEligible(res, s) && res.ap) tiles.appendChild(stat('Rough AP estimate', String(res.ap), ' of 5', UI.pct(res.pct) + ' of the points', 'stat-ap'))
    else if (res.pct !== null && res.mcq.n) tiles.appendChild(stat('Overall', UI.pct(res.pct), '', s.kind === 'classmcq' ? 'In your teacher\'s format' : s.kind === 'retry' ? 'A retry of missed questions, no AP estimate' : Object.keys(res.byUnit).length >= 4 ? 'Too short for an AP estimate' : 'Take a mixed test for an AP estimate', 'stat-ap'))
    page.appendChild(tiles)
    if (!res.mcq.n && res.frq.n) page.appendChild(h('p', { class: 'fine', style: { 'margin-top': '8px' }, text: 'No AP estimate for this test: the AP exam counts multiple choice and free response equally, so free response alone cannot give one.' }))
    if (s.kind === 'classmcq' && res.mcq.n) page.appendChild(h('p', { class: 'fine', style: { 'margin-top': '8px' }, text: 'No AP estimate for this test: its questions and unit mix follow your teacher\'s final review, not the AP exam. Take a full or half-length practice final for an estimate.' }))
    // a Full AP exam whose units did not all have enough questions yet (Units 7–9 while they are being written)
    if (s.fill && s.fill.short && s.fill.short.length) page.appendChild(h('p', { class: 'note fill-note', style: { 'margin-top': '10px' }, text: fillText(s.fill) }))
    if (apEligible(res, s) && res.ap) page.appendChild(h('p', { class: 'fine', style: { 'margin-top': '8px' }, text: 'The estimate weights the two sections equally and uses cut-offs typical of released exams (about 72% for a 5, 58% for a 4, 42% for a 3). Real cut-offs change every year, and self-scored free response is only as strict as you were.' }))

    // the course tracker: topics (and units) this attempt made learned (worked out when it was finished, App.finish)
    var gain = App.Track && s.track ? App.Track.gainNote(s.track) : null
    if (gain) page.appendChild(gain)

    // actions
    var missedIds = []
    s.items.forEach(function (it, i) { if (!res.per[i].ok) missedIds.push(it.id) })
    var coachBox = h('div', { hidden: true, style: { 'margin-top': '14px' } })
    page.appendChild(h('div', { class: 'row', style: { 'margin-top': '18px' } },
      missedIds.length ? UI.btn(missedIds.length > 40 ? 'Retry 40 of the ' + missedIds.length + ' I missed' : 'Retry the ' + missedIds.length + ' I missed', { kind: 'primary', icon: 'refresh', onclick: function () { App.start({ kind: 'retry', title: 'Retry: ' + s.title, ids: missedIds.slice(0, 40), mode: 'study', timed: false }) } }) : null,
      s.config && !s.config.ids ? UI.btn('New version of this test', { icon: 'play', title: 'Same settings, different questions', onclick: function () { App.start(App.freshConfig(s.config, s)) } }) : null,
      UI.btn('Copy summary', { icon: 'copy', title: 'Copy a text summary of these results', onclick: function () { copy(summaryText(s, res, an)) } }),
      UI.btn('Study plan from Claude', { icon: 'spark', cls: 'ai-only', onclick: function (ev) { App.AI.coach(coachPrompt(s, res, an), coachBox, ev.currentTarget) } })))
    page.appendChild(coachBox)

    // what this says
    var notes = insights(s, res)
    if (notes.length) page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'h-says' }, h('div', { class: 'section-head' }, h('h2', { id: 'h-says', text: 'What this says' })),
      h('ul', { class: 'list' }, notes.map(function (t) { return h('li', null, h('span', { text: t })) }))))

    // breakdowns
    if (res.mcq.n) {
      var unitRows = Object.keys(res.byUnit).sort().map(function (u) { var e = res.byUnit[u]; return { label: 'Unit ' + u, sub: unitName(u), frac: e.c / e.n, text: e.c + ' / ' + e.n, note: UI.pct(e.c / e.n) } })
      var skillRows = Object.keys(res.bySkill).map(function (k) { var e = res.bySkill[k]; return { label: Engine.SKILLS[k] || k, frac: e.c / e.n, text: e.c + ' / ' + e.n, note: UI.pct(e.c / e.n) } })
      var diffRows = Object.keys(res.byDiff).sort().map(function (k) { var e = res.byDiff[k]; return { label: DIFF[k] || k, frac: e.c / e.n, text: e.c + ' / ' + e.n, note: UI.pct(e.c / e.n) } })
      page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'h-break' }, h('div', { class: 'section-head' }, h('h2', { id: 'h-break', text: 'Multiple choice by unit and question type' }), h('p', { text: 'Questions right out of questions asked.' })),
        h('div', { class: 'grid grid-2' },
          h('div', { class: 'card' }, h('h3', { style: { 'margin-bottom': '8px' }, text: 'By unit' }), App.unitBars(unitRows)),
          h('div', { class: 'card' }, h('h3', { style: { 'margin-bottom': '8px' }, text: 'By question type' }), App.unitBars(skillRows), h('h3', { style: { margin: '16px 0 8px' }, text: 'By difficulty' }), App.unitBars(diffRows)))))
    }

    var fUnits = res.mcq.n ? [] : frqByUnit(s, res)
    if (fUnits.length) {
      page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'h-fbreak' }, h('div', { class: 'section-head' }, h('h2', { id: 'h-fbreak', text: 'Free response by unit' }), h('p', { text: 'Points earned out of points possible on the questions you scored.' })),
        h('div', { class: 'card' }, App.unitBars(fUnits.map(function (e) { return { label: 'Unit ' + e.unit, sub: unitName(e.unit), frac: e.max ? e.pts / e.max : null, text: e.pts + ' / ' + e.max, note: e.max ? UI.pct(e.pts / e.max) : '' } })))))
    }

    // what to work on
    var weak = an.weak.filter(function (t) { return t.missedNow > 0 }).concat(an.weak.filter(function (t) { return !(t.missedNow > 0) })).slice(0, 8)
    if (weak.length) {
      page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'h-weak' }, h('div', { class: 'section-head' }, h('h2', { id: 'h-weak', text: 'What to work on' }), h('p', { text: 'Ordered by how many points each topic is costing you.' })),
        h('ul', { class: 'weak-list' }, weak.map(function (t) {
          var e = res.byTopic[t.id], why = []
          if (e && e.c < e.n) why.push('Missed ' + (e.n - e.c) + ' of ' + e.n + ' multiple-choice question' + (e.n === 1 ? '' : 's') + ' here')
          if (t.missedNow > 0 && (!e || e.c === e.n || t.missedNow % 1)) why.push('lost points on a free-response part')
          // a topic can be weak from free-response parts alone (no multiple-choice answers there yet)
          if (!why.length) why.push(t.a ? 'Still shaky from earlier tests (' + t.c + ' of ' + t.a + ' right overall)' : t.fa ? 'Still shaky from earlier free response (' + t.fc + ' of ' + t.fa + ' points overall)' : 'Still shaky from earlier practice')
          return h('li', { class: 'weak' },
            h('div', null, h('span', { class: 'tid', text: t.id }), h('b', { text: t.name }), ' ', App.levelChip(t.level)),
            h('div', { class: 'why', text: why.join('; ') + '.' }),
            h('div', { class: 'acts' }, h('a', { class: 'btn btn-sm', href: '#learn-' + t.id, 'aria-label': 'Learn it, the full lesson: ' + t.id + ' ' + t.name }, UI.icon('bulb'), h('span', { text: 'Learn it' })),
              B.notes[t.id] ? UI.btn('Review card', { cls: 'btn-sm', icon: 'book', onclick: function () { App.openNote(t.id) } }) : null,
              UI.btn('Practice', { cls: 'btn-sm', icon: 'target', onclick: function () { App.start(App.topicConfig(t.id)) } })))
        }))))
    }

    // follow-up quizzes
    page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'h-next2' }, h('div', { class: 'section-head' }, h('h2', { id: 'h-next2', text: 'Your next quizzes' }), h('p', { text: 'Built from these results. Each one branches into the topics your weak spots depend on.' })),
      h('div', { class: 'grid grid-cards' }, rec.quizzes.map(function (q, i) { return App.quizCard(q, i === 0 && q.key === 'fix') }))))

    // takeaways from the missed questions
    var seenTake = {}, takes = []
    s.items.forEach(function (it, i) { var q = Engine.question(it); if (!res.per[i].ok && q.takeaway && !seenTake[q.takeaway]) { seenTake[q.takeaway] = 1; takes.push({ topic: it.topic, text: q.takeaway }) } })
    if (takes.length) {
      var shown = 8, ul = h('ul', { class: 'list' })
      var more = takes.length > shown ? UI.btn('Show all ' + takes.length, { cls: 'btn-sm', onclick: function () { shown = takes.length; drawTakes(); more.hidden = true } }) : null
      var drawTakes = function () { UI.clear(ul); takes.slice(0, shown).forEach(function (t) { ul.appendChild(h('li', null, h('span', { class: 'chip', text: t.topic }), h('span', { class: 'grow ex-text', rich: t.text }))) }) }
      drawTakes()
      page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'h-take' }, h('div', { class: 'section-head' }, h('h2', { id: 'h-take', text: 'Remember these' }), h('p', { text: 'The one-line lesson from each question you missed.' })), ul, more ? h('div', { style: { 'margin-top': '10px' } }, more) : null))
    }

    // free response
    if (s.frqs.length) {
      page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'h-frq' }, h('div', { class: 'section-head' }, h('h2', { id: 'h-frq', text: 'Free response' }),
        UI.btn(res.frq.scored < res.frq.n ? 'Score free response' : 'Open scoring and model answers', { kind: res.frq.scored < res.frq.n ? 'primary' : '', icon: 'edit', onclick: function () { App.S.arg = { scoring: true }; App.rerender() } })),
        h('ul', { class: 'list' }, s.frqs.map(function (id, i) {
          var f = B.frq[id], fr = res.frq.per[id]
          var lost = fr.scored ? Object.keys(fr.parts).filter(function (l) { return fr.parts[l].pts < fr.parts[l].max }) : []
          return h('li', null, h('div', { class: 'grow' }, h('div', { class: 'title', rich: 'Free response ' + (i + 1) + ' · ' + f.title }),
            h('div', { class: 'fine', text: 'Unit ' + f.unit + ' · ' + (f.kind === 'long' ? 'long' : 'short') + (f.style === 'class' ? ' · class style' : '') + (fr.scored ? (lost.length ? ' · points lost on ' + lost.join(', ') : ' · full marks') : '') })),
            fr.scored ? h('span', { class: 'chip ' + (fr.pts / fr.max >= 0.7 ? 'chip-good' : fr.pts / fr.max >= 0.4 ? 'chip-warn' : 'chip-bad'), text: fr.pts + ' / ' + fr.max }) : h('span', { class: 'chip', text: 'Not scored' }))
        }))))
    }

    // every question
    if (res.mcq.n) {
      var counts = { all: res.mcq.n, missed: 0, blank: 0, flagged: 0, right: 0 }
      res.per.forEach(function (p, i) { if (p.ok) counts.right++; else if (p.blank) counts.blank++; else counts.missed++; if (s.flags && s.flags[i]) counts.flagged++ })
      var filter = counts.missed + counts.blank ? 'missed' : 'all', fbar = h('div', { class: 'filters', role: 'group', 'aria-label': 'Filter questions' }), listEl = h('div')
      var FILTERS = [['missed', 'Missed', counts.missed + counts.blank], ['all', 'All', counts.all], ['right', 'Correct', counts.right], ['flagged', 'Flagged', counts.flagged]]
      var drawList = function () {
        UI.clear(fbar); UI.clear(listEl)
        FILTERS.forEach(function (f) {
          if (!f[2] && f[0] !== 'all') return
          fbar.appendChild(h('button', { type: 'button', class: 'btn btn-sm' + (filter === f[0] ? ' btn-on' : ''), 'aria-pressed': filter === f[0] ? 'true' : 'false', text: f[1] + ' (' + f[2] + ')', onclick: function () { filter = f[0]; drawList() } }))
        })
        s.items.forEach(function (it, i) {
          var p = res.per[i], a = s.answers[i]
          if (filter === 'missed' && p.ok) return
          if (filter === 'right' && !p.ok) return
          if (filter === 'flagged' && !(s.flags && s.flags[i])) return
          var t = B.topic[it.topic], key = Engine.keyPos(it), body = h('div', { class: 'rev-body' }), filled = false
          var d = h('details', { class: 'rev', ontoggle: function () {
            if (!d.open || filled) return
            filled = true
            body.appendChild(App.renderQuestion({ item: it, items: s.items, index: i, answer: a, reveal: true, showMeta: true }))
            if (p.secs >= 1) body.appendChild(h('p', { class: 'fine', style: { 'margin-top': '10px' }, text: 'Time on this question: ' + UI.fmtTime(p.secs) }))
            body.appendChild(App.renderExplain({ item: it, answer: a }))
          } },
            h('summary', null, h('span', { class: 'n', text: String(i + 1) }),
              h('span', { class: 'mark ' + (p.ok ? 'ok' : p.blank || !(a >= 0) ? 'skip' : 'no'), role: 'img', 'aria-label': p.ok ? 'Correct' : p.blank ? 'Not answered' : 'Missed' }, UI.icon(p.ok ? 'check' : p.blank || !(a >= 0) ? 'more' : 'x', 14)),
              h('span', { class: 't', text: it.topic + ' ' + (t ? t.name : '') }),
              h('span', { class: 'fine num', text: p.ok ? LETTERS[key] : (given(a) && a >= 0 ? 'You ' + LETTERS[a] + ' · answer ' + LETTERS[key] : 'Answer ' + LETTERS[key]) })), body)
          listEl.appendChild(d)
        })
      }
      drawList()
      page.appendChild(h('section', { class: 'section', 'aria-labelledby': 'h-rev' }, h('div', { class: 'section-head' }, h('h2', { id: 'h-rev', text: 'Every question, explained' }), h('p', { text: 'Open a question to see why each choice is right or wrong.' })), fbar, listEl))
    }

    page.appendChild(h('div', { class: 'row', style: { 'margin-top': '28px' } }, h('a', { class: 'btn', href: '#home' }, UI.icon('home'), h('span', { text: 'Home' })), h('a', { class: 'btn btn-ghost', href: '#history', text: 'All finished tests' })))
    page.appendChild(App.footer())
    el.appendChild(page)
    App.focusHead(h1)
  }

  function copy(text) {
    function fallback() {
      var ta = h('textarea', { rows: 10, readonly: true, 'data-autofocus': true })
      ta.value = text
      UI.dialog({ title: 'Results summary', body: h('div', { class: 'stack' }, h('p', { class: 'dlg-msg', text: 'Select the text and copy it.' }), ta) })
      setTimeout(function () { try { ta.select() } catch (e) {} }, 50)
    }
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) { fallback(); return }
      navigator.clipboard.writeText(text).then(function () { UI.toast('Summary copied. Paste it into a chat to ask for more practice on these topics.') }, fallback)
    } catch (e) { fallback() }
  }
})(window)
