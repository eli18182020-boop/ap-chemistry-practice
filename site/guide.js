/* Study guide tab (#guide): the key points of every topic in Units 1–9 on one readable, printable page, modelled on the physics
   page's Study guide. Fixed cards (how to use the page, the AP exam, class tests, writing free-response answers) frame one card
   per unit. Each unit card is built from the verified review cards in data/notes.json: per topic the first sentence of the
   summary, every must-know point and the equations (worked examples stay in the review card), then a "Practise this topic" link
   (#adaptive-<topic>) and a "Review card" button (App.openNote). One common mistake per topic, deduplicated, fills the unit's
   traps box. Weak topics (the Results tab's "What you need to work on" list, see weakMap) get the same status chip and counts
   as on Results, and "Show only my weak topics" hides the rest.
   Routes: #guide (top), #guide-u<unit> (arg.unit: scroll to that unit), #guide-<topicId> (arg.topic and its arg.unit: scroll to
   that topic); an id the bank does not have arrives as arg.unknown. Nothing here writes to the saved state.
   The DOM-free text helpers are App.Guide.*; the view is App.views.guide. Styles (screen and print) are in guide.css.
   Class name note: never use the class "topic" here (the Topics view's tests count .topic elements). */
(function (g) {
  'use strict'
  var UI = g.UI, h = UI.h, Engine = g.Engine
  var App = g.App = g.App || {}
  App.views = App.views || {}

  var weakOnly = false // "Show only my weak topics": kept while the page stays open (it survives the Jump-to links), not saved

  // ---------- text helpers (no DOM) ----------
  function plain(src) { return g.Rich ? g.Rich.plain(src) : String(src == null ? '' : src).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }
  function wordCount(src) { var p = plain(src); return p ? p.split(' ').length : 0 }
  function sid(id) { return String(id).replace(/\./g, '-') }
  /** The first sentence of a rich-text string, tags kept (a sentence ends at . ! or ? followed by a space and a capital,
      a bracket, a quotation mark or a tag; "vs." and "e.g." do not end one). */
  function firstSentence(src) {
    var s = String(src == null ? '' : src), re = /[.!?](?:<\/(?:sub|sup|i|b|em|strong)>)*(\s+)(?=[A-Z(\[“"<])/g, m
    while ((m = re.exec(s))) {
      if (/(?:\bvs|\be\.g|\bi\.e|\bapprox)$/i.test(s.slice(0, m.index))) continue
      return s.slice(0, m.index + m[0].length - m[1].length)
    }
    return s
  }
  /** True when every inline tag opened in the string is also closed in it. */
  function balanced(s) {
    return ['sub', 'sup', 'i', 'b', 'em', 'strong'].every(function (t) {
      var open = (s.match(new RegExp('<' + t + '>', 'g')) || []).length, close = (s.match(new RegExp('</' + t + '>', 'g')) || []).length
      return open === close
    })
  }
  /** Splits a review-card formula into { label, eq, note }: a short lead label ("Coulomb's law: "), the equation itself, and a
      closing gloss in parentheses or after ", where" / ", with". Each part keeps its own complete tags; when a split would cut a
      tag pair, that part is left whole. Nothing is reworded. */
  function splitFormula(src) {
    var s = String(src == null ? '' : src), label = '', note = '', m
    m = /^([^=<>:]{2,40}):\s+/.exec(s)
    if (m && !/[=≈∝→⇌]/.test(m[1])) { label = m[1]; s = s.slice(m[0].length) }
    if (/\)$/.test(s)) {
      var depth = 0, i
      for (i = s.length - 1; i >= 0; i--) {
        var c = s.charAt(i)
        if (c === ')') depth++
        else if (c === '(' && --depth === 0) break
      }
      var head = i > 1 ? s.slice(0, i - 1) : ''
      if (i > 1 && s.charAt(i - 1) === ' ' && !/[=+−\-×÷/·≈∝,;:]$/.test(head.trim()) && balanced(head) && balanced(s.slice(i))) { note = s.slice(i); s = head.trim() }
    } else if ((m = /,\s+(?:where|with)\s/.exec(s)) && balanced(s.slice(0, m.index)) && balanced(s.slice(m.index + 1))) {
      note = s.slice(m.index + 1).trim(); s = s.slice(0, m.index)
    }
    return { label: label, eq: s, note: note }
  }
  /** The equations of a review card for the guide: every formula except the worked examples ("Example: …"). */
  // worked examples ("Example: …", "Example (weak base): …", "Example concentration cell: …") stay in the review card
  function guideFormulas(note) { return (note && note.formulas || []).filter(function (f) { return !/^\s*Examples?\b[^:]{0,60}:/i.test(plain(f)) }) }
  /** How alike two mistakes are: the share of the shorter one's words (4+ letters) that the other also uses. */
  function overlap(a, b) {
    var A = {}, B = {}, na = 0, nb = 0, both = 0
    ;(plain(a).toLowerCase().match(/[a-z]{4,}/g) || []).forEach(function (w) { if (!A[w]) { A[w] = 1; na++ } })
    ;(plain(b).toLowerCase().match(/[a-z]{4,}/g) || []).forEach(function (w) { if (!B[w]) { B[w] = 1; nb++; if (A[w]) both++ } })
    return na && nb ? both / Math.min(na, nb) : 0
  }
  var TRAP_WORDS = 40, TRAP_SAME = 0.5
  /** One common mistake per topic of a unit, taken verbatim from the review cards' traps: the first one of at most 40 words
      (else the shortest) that is not a near-repeat of a mistake already chosen. Returns [{ topic, text }]. */
  function unitTraps(B, unit) {
    var out = []
    B.topics.filter(function (t) { return t.unit === unit }).forEach(function (t) {
      var n = B.notes[t.id], traps = n && n.traps ? n.traps.slice() : []
      if (!traps.length) return
      var shortOnes = traps.filter(function (x) { return wordCount(x) <= TRAP_WORDS })
      var order = shortOnes.concat(traps.filter(function (x) { return shortOnes.indexOf(x) < 0 }).sort(function (a, b) { return wordCount(a) - wordCount(b) }))
      var pick = order.filter(function (x) { return !out.some(function (o) { return overlap(o.text, x) > TRAP_SAME }) })[0]
      if (pick) out.push({ topic: t.id, text: pick })
    })
    return out
  }
  /** The topics to work on: the same list as "What you need to work on" on the Results tab (App.Overview.weakTopics in
      overview.js, which loads after this file but before any view is drawn). Engine.analyze ranks the topics, and a topic stays
      on the list when the latest answer to one of its questions is wrong or its recent results are weak. Analyze alone also
      counts every "shaky" topic, including one answered right once: for a typical student almost every topic, so the filter
      would hide nothing. Returns { topicId: row from Engine.topicLevels (status, label, cls, n, ok, fa, fc, miss, level) }. */
  function weakMap(state) {
    var map = {}
    App.Overview.weakTopics(state).forEach(function (r) { map[r.id] = r })
    return map
  }
  App.Guide = { firstSentence: firstSentence, splitFormula: splitFormula, guideFormulas: guideFormulas, unitTraps: unitTraps, weakMap: weakMap, overlap: overlap, balanced: balanced }

  // ---------- fixed text ----------
  // One line per unit under its heading.
  var OVERVIEW = {
    1: 'The mole and the composition of substances and mixtures, mass spectra and photoelectron spectra, electron configurations, periodic trends explained with Coulomb’s law, and the formulas of ionic compounds.',
    2: 'The types of chemical bonds and their potential energy, ionic solids, metals and alloys, and how Lewis diagrams, resonance, formal charge, VSEPR and hybridization describe molecules.',
    3: 'Intermolecular forces and the properties of solids, liquids and gases; the ideal gas law, kinetic molecular theory and real gases; solutions, solubility and separating mixtures; and how light interacts with matter, including Beer’s law.',
    4: 'Physical and chemical changes, net ionic equations and particle diagrams of reactions, stoichiometry, titration, and the three reaction types: acid–base, redox and precipitation.',
    5: 'How fast reactions go: measuring rates, rate laws and integrated rate laws, the collision model and energy profiles, reaction mechanisms, and catalysts.',
    6: 'The energy that moves as heat in reactions and phase changes: energy diagrams, heat transfer and calorimetry, enthalpy of reaction, bond enthalpies, enthalpies of formation and Hess’s law.'
  }
  function link(href, text) { return h('a', { href: href, text: text }) }
  function lead(text) { return h('b', { text: text }) }
  function li() { return h('li', null, Array.prototype.slice.call(arguments)) }

  function howToCard() {
    return [
      li(lead('Start with one full test.'), ' In ', link('#home', 'Practice'), ', take the Full practice final in exam mode, or the Half-length exam if you are short of time. Its results mark your weak topics on this page.'),
      li(lead('Practise a little every day.'), ' Open ', link('#adaptive', 'Adaptive'), ' and choose “My weak topics”. It keeps asking about a topic until you get three in a row right, and it brings back the questions you miss.'),
      li(lead('Read the topics you are weak on.'), ' Turn on “Show only my weak topics” below, read those topics, then press “Practise this topic”, or open the review card for the exam tip and the common mistakes.'),
      li(lead('Write free-response answers.'), ' In ', link('#frq', 'FRQs'), ', answer at least one long and one short question, then tick the points you earned on the scoring guide. Be strict: a point needs the reasoning, not just the answer.'),
      li(lead('Get used to your teacher’s format.'), ' In ', link('#home', 'Practice'), ', take a Class-style test for the unit you are on.'),
      li(lead('Check where you stand every few days.'), ' ', link('#overview', 'Results'), ' shows how you are doing in every unit and topic, from tests, adaptive practice and free response.')
    ]
  }
  function examCard() {
    return [
      h('ul', { class: 'gd-list' },
        li(lead('Section I, multiple choice:'), ' 60 questions in 90 minutes, worth 50% of the score. Each question has four choices, and some come in sets that share one table, graph or experiment.'),
        li(lead('Section II, free response:'), ' 7 questions in 105 minutes, worth 50% of the score: 3 long questions worth 10 points each and 4 short questions worth 4 points each. Each question is split into lettered parts.'),
        li(lead('Two full-length tests in this app.'), ' The Full AP exam has the real exam’s shape over all nine units: 60 multiple-choice questions, as many from each unit as the exam weights give it, then 7 free-response questions. The Full practice final is for the semester final on Units 1–6: 60 multiple-choice questions and 6 free-response questions, 3 long and 3 short, one from each unit.'),
        li(lead('Check the current rules.'), ' Details that can change from year to year, such as calculator rules, exam dates and how the exam is given, are published by College Board each year. Check its current AP Chemistry exam information, or ask your teacher.')),
      h('h3', { class: 'gd-sub', text: 'Question types that keep coming up' }),
      h('p', { class: 'gd-p', text: 'AP-style questions return to the same few tasks, and the questions in this app are written in these forms:' }),
      h('ul', { class: 'gd-list' },
        li('Calculations with units: moles and molar mass, empirical formulas, gas laws, molarity and dilution, stoichiometry and limiting reactants, titrations, q = mcΔT, and ΔH from calorimetry, bond enthalpies, enthalpies of formation or Hess’s law.'),
        li('Claim-and-reason choices such as “Increases, because …”, where a wrong choice can pair the right claim with the wrong reason.'),
        li('Data questions: read a table or graph, then reason from it (initial-rate tables, concentration–time graphs, heating curves, Beer’s law calibration lines).'),
        li('Representations to read or choose: particulate diagrams, Lewis diagrams, photoelectron and mass spectra, reaction energy profiles, Maxwell–Boltzmann distributions, and potential energy versus distance curves.'),
        li('Lab questions: a procedure, the right equipment, a measurement, and how an error changes the calculated result.'),
        li('Applying one principle to a new case, such as intermolecular forces to boiling points and solubility, or the collision model to a change in temperature.'),
        li('Free-response questions built on one experiment, compound or reaction, with parts that climb from recalling a fact to explaining it.'))
    ]
  }
  function classCard() {
    return [
      h('p', { class: 'gd-p', text: 'Your teacher’s tests use a different format from the AP exam. This is the format only: the app never copies questions from your class.' }),
      h('ul', { class: 'gd-list' },
        li(lead('23 multiple-choice questions, 1 point each.'), ' Four choices and no free response.'),
        li(lead('Mostly the current unit.'), ' About two thirds of the questions are on the unit just taught and about one third review earlier units, mixed together.'),
        li(lead('Short questions, easy numbers.'), ' Stems are one or two sentences, and the arithmetic can be done without a calculator: amounts that double or halve, rates that go up two or four times.'),
        li(lead('Shuffled choices.'), ' The choices come in a random order without letters, so numbers are not listed in order.')),
      h('h3', { class: 'gd-sub', text: 'Question forms to expect' }),
      h('ul', { class: 'gd-list' },
        li('Which statement is false: four full-sentence statements, one of them wrong.'),
        li('“Does not” questions, with the negative word in bold.'),
        li('How many of the statements I–IV are correct, with numbers as the choices.'),
        li('Combinations of statements, such as “I and II only”.'),
        li('Linked questions: several questions in a row on one small data table.'),
        li('Choosing the right diagram from four, or reading information from a diagram.'),
        li('Quick calculations in one or two steps.'),
        li('One-sentence concept questions that ask for the correct explanation.')),
      h('p', { class: 'gd-p' }, 'To practise the format, take a Class-style test in ', link('#home', 'Practice'), ' and pick your unit, or set Question style to “Like my class tests” in ', link('#build', 'Build your own'), '.')
    ]
  }
  function frqCard() {
    return [
      h('ul', { class: 'gd-list' },
        li(lead('Calculate:'), ' write the setup with a unit on every number, then the result with its unit. A number with no work shown may not earn the point.'),
        li(lead('Significant figures:'), ' keep extra digits through the steps and round only the final answer, to about as many significant figures as the data have.'),
        li(lead('Label the answer:'), ' give the unit, say what it is (0.0210 mol NaCl, not just 0.0210), and include the sign of ΔH: negative for an exothermic reaction, positive for an endothermic one.'),
        li(lead('Explain or justify:'), ' state your claim first, then the evidence from the question, then the reasoning that links them at the particle level (the forces between particles, Coulombic attraction, collisions). A correct claim with no reasoning earns little.'),
        li(lead('Be specific:'), ' name the actual forces, particles or species. “Stronger IMFs” is not enough: say which forces act in each substance and why one set is stronger.'),
        li(lead('Answer each part on its own:'), ' label your work (a), (b), (c) and answer exactly what each part asks. If a later part needs an earlier answer, use yours even if you are unsure of it: scoring guides often accept an answer that is consistent with your earlier work.'),
        li(lead('Experiments and errors:'), ' say which measurement is affected, whether it comes out too high or too low, and how that changes the calculated result.'),
        li(lead('Equations and diagrams:'), ' balance atoms and charges; in a Lewis diagram show every valence electron, lone pairs included; in a particle diagram make the particle counts match the equation, excess reactant included.'),
        li(lead('One answer per part:'), ' if you change your mind, cross out the old work clearly. Two different answers to one part can cost you the point.')),
      h('p', { class: 'gd-p' }, 'Practise in ', link('#frq', 'FRQs'), ': write your answers first, then open the scoring guide.')
    ]
  }

  // ---------- drawing ----------
  function card(id, title, body) {
    return h('section', { class: 'section gd-sec', id: id, 'aria-labelledby': id + '-h' },
      h('div', { class: 'section-head' }, h('h2', { id: id + '-h', text: title })),
      h('div', { class: 'card gd-card' }, body))
  }
  /** One review-card formula: label, equation (serif) and gloss (muted). */
  function formulaItem(f) {
    var p = splitFormula(f)
    return h('li', null,
      p.label ? h('span', { class: 'gd-eq-label', text: p.label + ': ' }) : null,
      h('span', { class: 'gd-eq', rich: p.eq }),
      p.note ? h('span', { class: 'gd-eq-note', rich: ' ' + p.note }) : null)
  }
  function topicEntry(B, t, weak) {
    var n = B.notes[t.id], s = sid(t.id), full = t.id + ' ' + t.name
    var points = n ? (n.mustKnow || []) : [], eqs = guideFormulas(n)
    var acts = h('div', { class: 'gd-acts' },
      h('a', { class: 'btn btn-sm', href: '#adaptive-' + t.id }, UI.icon('target'), h('span', { text: 'Practise this topic' }), h('span', { class: 'sr-only', text: ': ' + full })),
      App.openNote && n ? (function () {
        var b = UI.btn('Review card', { cls: 'btn-sm', icon: 'book', onclick: function () { App.openNote(t.id) } })
        b.appendChild(h('span', { class: 'sr-only', text: ': ' + full }))
        return b
      })() : null)
    return h('article', { class: 'gd-entry' + (weak ? ' gd-weak' : ''), id: 'gd-' + s, 'data-topic': t.id, 'aria-labelledby': 'gd-h-' + s },
      h('div', { class: 'gd-entry-head' },
        h('h3', { id: 'gd-h-' + s }, h('span', { class: 'gd-tid', text: t.id }), ' ', h('span', { text: t.name })),
        weak ? App.Overview.weakChip(weak) : null, // the same chip and counts as the Results tab shows for this topic
        weak ? h('span', { class: 'fine num', text: [weak.n ? weak.ok + ' of ' + weak.n + ' right on the latest try' : '', weak.fa ? weak.fc + ' of ' + weak.fa + ' free-response points' : ''].filter(Boolean).join(' · ') }) : null),
      n ? h('p', { class: 'gd-lead', rich: firstSentence(n.summary) }) : h('p', { class: 'gd-lead muted', text: 'The review card for this topic is not available.' }),
      points.length ? h('ul', { class: 'gd-points' }, points.map(function (x) { return h('li', { rich: x }) })) : null,
      eqs.length ? h('div', { class: 'gd-eqs' }, h('p', { class: 'gd-eqs-h', text: eqs.length === 1 ? 'Equation' : 'Equations' }), h('ul', null, eqs.map(formulaItem))) : null,
      acts)
  }
  function trapItem(x) {
    var i = x.text.indexOf(' Fix: ')
    var body = i > 0 && balanced(x.text.slice(0, i)) ? [h('span', { rich: x.text.slice(0, i) }), ' ', h('span', { class: 'gd-fix' }, h('b', { text: 'Fix:' }), h('span', { rich: x.text.slice(i + 5) }))] : [h('span', { rich: x.text })]
    return h('li', null, h('span', { class: 'gd-tid', text: x.topic }), ' ', body)
  }
  function unitSection(B, u, weak) {
    var topics = B.topics.filter(function (t) { return t.unit === u.unit }), nWeak = topics.filter(function (t) { return weak[t.id] }).length
    var traps = unitTraps(B, u.unit)
    var id = 'gd-u' + u.unit
    var none = h('p', { class: 'gd-none muted', hidden: true, text: 'No weak topics in Unit ' + u.unit + ' right now.' })
    return h('section', { class: 'section gd-unit', id: id, 'data-unit': u.unit, 'aria-labelledby': id + '-h' },
      h('div', { class: 'unit-head gd-unit-head' },
        h('span', { class: 'unit-sym', text: App.UNIT_SYM[u.unit] || u.unit, 'aria-hidden': 'true' }),
        h('div', { class: 'gd-unit-title' },
          h('h2', { id: id + '-h', text: 'Unit ' + u.unit + ': ' + u.name }),
          h('p', { class: 'fine', text: [u.weight ? 'AP exam weight ' + u.weight : '', topics.length + ' topics', nWeak ? nWeak + ' marked weak' : ''].filter(Boolean).join(' · ') })),
        h('a', { class: 'btn btn-sm gd-unit-practise', href: '#adaptive-u' + u.unit }, UI.icon('target'), h('span', { text: 'Practise Unit ' + u.unit }))),
      h('div', { class: 'card gd-card' },
        OVERVIEW[u.unit] ? h('p', { class: 'gd-overview', text: OVERVIEW[u.unit] }) : null,
        topics.map(function (t) { return topicEntry(B, t, weak[t.id]) }),
        none,
        traps.length ? h('div', { class: 'gd-traps', role: 'note', 'aria-labelledby': id + '-traps' },
          h('h3', { id: id + '-traps', text: 'Unit ' + u.unit + ' traps' }),
          h('p', { class: 'fine', text: 'One common mistake from each topic’s review card.' }),
          h('ul', null, traps.map(trapItem))) : null))
  }
  function openReference(which) {
    var body = UI.referenceBody()
    UI.dialog({ title: 'Reference', body: body, side: true, wide: true })
    if (which === 'eq') {
      var tabs = body.querySelectorAll('[role="tab"]')
      if (tabs[1]) { tabs[1].click(); tabs[1].focus() }
    }
  }

  App.views.guide = function (el, arg) {
    var S = App.S, B = S.B, st = S.state
    var weak = weakMap(st), weakIds = B.topics.filter(function (t) { return weak[t.id] }).map(function (t) { return t.id })
    if (!weakIds.length) weakOnly = false
    if (arg.topic && weakOnly && !weak[arg.topic]) weakOnly = false // a link to one topic always shows it
    var page = h('div', { class: 'page page-narrow fade-in guide' })
    var hero = App.hero('Before the final', 'Study guide', 'The key points of every topic in ' + Engine.unitsText(Engine.allUnits()) + ', taken from the review cards, plus what to expect on the AP exam and on your class tests.')
    page.appendChild(hero.el)
    if (arg.unknown) page.appendChild(h('p', { class: 'fine gd-unknown', text: 'There is no unit or topic called “' + arg.unknown + '”, so the guide opens at the top.' }))

    // tools: the weak-topics filter, the reference dialogs, a status line
    var status = h('p', { class: 'gd-status', role: 'status', 'aria-live': 'polite' })
    var toggle = UI.btn('Show only my weak topics', { cls: 'btn-sm gd-weak-toggle', icon: 'target', disabled: !weakIds.length, onclick: function () { weakOnly = !weakOnly; applyFilter(true) } })
    toggle.setAttribute('aria-pressed', 'false')
    var tools = h('div', { class: 'gd-tools' },
      h('div', { class: 'row gd-tool-row' },
        toggle,
        h('span', { class: 'spacer' }),
        UI.btn('Equation sheet', { cls: 'btn-sm', kind: 'ghost', icon: 'calc', onclick: function () { openReference('eq') } }),
        UI.btn('Periodic table', { cls: 'btn-sm', kind: 'ghost', icon: 'grid', onclick: function () { openReference('pt') } })),
      status,
      h('p', { class: 'fine gd-print-note', text: 'To print, use your browser’s Print command: only the guide prints, with each unit starting on a new page.' }))
    page.appendChild(tools)

    // the Jump-to row (sticky)
    var jump = h('nav', { class: 'gd-jump', 'aria-label': 'Jump to a unit' },
      h('span', { class: 'gd-jump-label', 'aria-hidden': 'true' }, h('span', { class: 'gd-jl-wide', text: 'Jump to' }), h('span', { class: 'gd-jl-narrow', text: 'Unit' })),
      h('ul', null, B.units.map(function (u) {
        // a no-break space: the link is a flex box, which drops an ordinary trailing space ("Unit1")
        var a = h('a', { href: '#guide-u' + u.unit, 'aria-label': 'Unit ' + u.unit + ': ' + u.name }, h('span', { class: 'gd-jw', text: 'Unit ' }), String(u.unit))
        a.addEventListener('click', function (ev) { // the same unit again: no hashchange, so scroll here
          if (location.hash === '#guide-u' + u.unit) { ev.preventDefault(); goTo(u.unit, null) }
        })
        return h('li', null, a)
      })))
    page.appendChild(jump)

    page.appendChild(card('gd-how', 'How to use this page before the final', h('ul', { class: 'gd-list' }, howToCard())))
    page.appendChild(card('gd-exam', 'What to expect on the AP exam', examCard()))
    page.appendChild(card('gd-class', 'What to expect on your class tests', classCard()))
    B.units.forEach(function (u) { page.appendChild(unitSection(B, u, weak)) })
    page.appendChild(card('gd-frq', 'Writing free-response answers', frqCard()))
    page.appendChild(App.footer())
    el.appendChild(page)

    function applyFilter(announce) {
      toggle.setAttribute('aria-pressed', weakOnly ? 'true' : 'false')
      toggle.classList.toggle('btn-on', weakOnly)
      page.classList.toggle('gd-filtered', weakOnly)
      Array.prototype.forEach.call(page.querySelectorAll('.gd-unit'), function (sec) {
        var shown = 0
        Array.prototype.forEach.call(sec.querySelectorAll('.gd-entry'), function (e) {
          var on = !weakOnly || !!weak[e.getAttribute('data-topic')]
          e.hidden = !on
          if (on) shown++
        })
        var none = sec.querySelector('.gd-none'), traps = sec.querySelector('.gd-traps')
        if (none) none.hidden = !(weakOnly && !shown)
        if (traps) traps.hidden = weakOnly && !shown
      })
      var units = {}
      weakIds.forEach(function (t) { units[B.topic[t].unit] = 1 })
      var ul = Object.keys(units).map(Number).sort(), unitText = ul.length === 1 ? 'Unit ' + ul[0] : 'Units ' + ul.slice(0, -1).join(', ') + ' and ' + ul[ul.length - 1]
      var answered = Object.keys(st.seen).length > 0 || Object.keys(st.topics).length > 0
      var msg = !weakIds.length ? (answered ? 'No topic is marked weak right now: none of your latest answers is wrong and your recent results are not weak anywhere.'
        : 'No topics are marked weak yet. Answer questions in Practice, Adaptive or FRQs and the topics to work on are marked here.')
        : weakOnly ? 'Showing only your ' + weakIds.length + ' weak ' + (weakIds.length === 1 ? 'topic' : 'topics') + ', in ' + unitText + ': the topics listed under “What you need to work on” on the Results page.'
          : 'Showing all ' + B.topics.length + ' topics. ' + weakIds.length + ' ' + (weakIds.length === 1 ? 'is' : 'are') + ' marked weak.'
      if (announce) { status.textContent = ''; setTimeout(function () { status.textContent = msg }, 30) } else status.textContent = msg
    }
    applyFilter(false)

    /** Scrolls to a unit (or one topic in it) and moves keyboard focus to its heading. */
    function goTo(unit, topic) {
      var target = topic ? document.getElementById('gd-' + sid(topic)) : document.getElementById('gd-u' + unit)
      if (!target) return false
      var head = topic ? document.getElementById('gd-h-' + sid(topic)) : document.getElementById('gd-u' + unit + '-h')
      App.focusHead(head)
      target.scrollIntoView({ block: 'start' })
      return true
    }
    if (arg.unit || arg.topic) {
      arg.keepScroll = true
      var unit = arg.unit, topic = arg.topic
      setTimeout(function () {
        if (!page.isConnected) return // the student already moved on: leave the next view's scroll alone
        if (!goTo(unit, topic)) { App.focusHead(hero.h1); g.scrollTo(0, 0) }
      }, 0)
    } else App.focusHead(hero.h1)
  }
})(window)
