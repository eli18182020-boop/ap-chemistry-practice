/* Study guide tab (#guide): the key points of every topic in Units 1–9 on one readable, printable page, modelled on the physics
   page's Study guide. Fixed cards (how to use the page, the AP exam with its unit weights, class tests, writing free-response
   answers) frame one card per unit, built from the data (B.units), never from a fixed list of units.
   Each unit card is a one-page review of the unit:
   - its overview line, how many of its topics are learned, and what of the unit is printed on the AP equation sheet (from Ref.sheet,
     mapped to units by SHEET_UNITS), so the student knows which equations are given and which must be known by heart;
   - per topic, from the verified review cards in data/notes.json: the first sentence of the summary, every must-know point and the
     equations (worked examples stay in the review card). Each equation the topic's lesson explains carries that lesson equation's
     name (its one-line meaning) and a "Why it works" link that opens the full lesson at that equation (the student learns from why an
     equation works); then the lesson's first three "little things" (fold-out), and "Learn this topic" (#learn-<topic>, only when
     the lesson exists), "Practise this topic" (#adaptive-<topic>), "Review card" (App.openNote), and with the Daily review (recall.js)
     "Recap" (#recap-<topic>, the two-minute recap) and "Review" (#review-<topic>); each unit also has "Review this unit" (#review-go-u<unit>);
   - one common mistake per topic, deduplicated, in the unit's traps box, and the unit's key terms as a glossary (fold-out).
   The lesson parts come from data/guide.json, a small extract of the lessons written by tools/build.mjs (terms, the first three
   details, equation names and forms per topic), read once when the guide first opens. If it cannot be read (an older build), the
   unit's full lesson file data/lessons-u<unit>.json is read instead when that unit comes into view (through App.lessonUnit, the
   lesson-file cache every tab shares). Until either arrives, and for a
   topic with no lesson yet, those parts are simply absent: no link points to a lesson that does not exist.
   Progress: weak topics (the Results tab's "What you need to work on" list, see weakMap) get the same status chip and counts as on
   Results, and "Show only my weak topics" hides the rest. Each topic also gets a learning-status chip and each unit an "x of y topics
   learned" line from the course tracker (App.Track.topic / App.Track.unit, when track.js is loaded), else from the lessons marked
   learned (App.Learn.lessonState); "Show only topics I have not learned yet" hides learned topics. The two filters combine.
   The course scope chosen in Practice (Units 1–6 or 1–9) only marks where the semester's units end in the Jump-to row and in a note:
   every unit is always on the page.
   Fold-outs are buttons with aria-expanded over a [hidden] block (not <details>, whose closed content does not print); print shows
   every fold-out open and hides the buttons.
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
  var newOnly = false // "Show only topics I have not learned yet": the same
  var live = null // the open guide's progress painter, called when the lessons, answers or the tracker change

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
  /** The pieces of an equation, normalised for matching: every side of each "a = b" (also ≈ and ∝) relation, with spaces, ×, ·
      and short unit tags such as "(g)" removed. A trailing gloss in parentheses and a lead label ("Moles from mass: ") are dropped. */
  function eqSides(src) {
    var out = []
    plain(src).split(/;|,\s+(?:and|so|then|equivalently)\s+|\s+and\s+|\s+then\s+/).forEach(function (part) {
      part = part.replace(/^[^:=]{0,60}:\s+/, '').replace(/\s*\([^()]*\)\s*$/, '')
      var sides = part.split(/\s*[=≈∝]\s*/).map(function (x) { return x.replace(/\s+/g, '').replace(/[·×*]/g, '').replace(/\((?:g|mol|j|l|k|m|s)\)/gi, '').toLowerCase() }).filter(Boolean)
      if (sides.length < 2) return
      sides.forEach(function (x) { if (x.length <= 40) out.push(x) })
    })
    return out
  }
  /** The lesson equation that a review-card formula states: the index in eqs ([[name, eq]]) sharing the most sides with it (a side of
      three or more characters counts double, the same name three times), or -1 when none shares any. */
  function matchEq(formula, eqs) {
    var f = splitFormula(formula), a = eqSides(f.eq), best = -1, top = 0
    // the formula's own name: its label ("Coulomb's law: …") or a worded left side ("Percent ionization = …")
    var name = plain(f.label || (/^([^=≈∝]{4,60}?)\s*[=≈∝]/.exec(plain(f.eq)) || [])[1] || '').toLowerCase()
    ;(eqs || []).forEach(function (e, i) {
      var b = eqSides(e[1]), score = name && plain(e[0]).toLowerCase() === name ? 3 : 0
      a.forEach(function (x) { if (b.indexOf(x) >= 0) score += x.length >= 3 ? 2 : 1 })
      if (score > top) { top = score; best = i }
    })
    return best
  }
  /** A unit's key terms from its lessons: [{ term, def, topic }], one per term (the first lesson that defines it), in alphabetical
      order. lx: { topicId: { terms: [[term, def]] } } (data/guide.json's topics). */
  function glossary(B, unit, lx) {
    var seen = {}, out = []
    B.topics.forEach(function (t) {
      if (t.unit !== unit || !lx || !lx[t.id]) return
      ;(lx[t.id].terms || []).forEach(function (x) {
        var k = plain(x[0]).toLowerCase()
        if (!k || seen[k]) return
        seen[k] = 1
        out.push({ term: x[0], def: x[1], topic: t.id })
      })
    })
    return out.sort(function (a, b) { return plain(a.term).toLowerCase().localeCompare(plain(b.term).toLowerCase()) })
  }
  // Which units each line of the AP equation sheet (Ref.sheet) belongs to: [section title pattern, [equation pattern, units]...].
  // Patterns test the line's first column as plain text without spaces; the first match wins, and a line with no match is left out.
  var SHEET_UNITS = [
    [/^Atomic/, [[/^(Avogadro|Electron)/, [1]], [/./, [1, 3]]]], // photon energy: photoelectron spectra (1.6) and light (3.11–3.13)
    [/^Equilibrium/, [[/^K[cp]=/, [7]], [/./, [8]]]],
    [/^Kinetics/, [[/./, [5]]]],
    [/^Gases/, [[/^n=m/, [1, 4]], [/^Molarity/, [3, 4]], [/./, [3]]]],
    [/^Thermo/, [[/^(q=mc|ΔH)/, [6]], [/./, [9]]]],
    [/^Metric/, [[/^(1kJ|1cal|Achangeof1)/, [6]]]]
  ]
  /** The lines of the AP equation sheet for a unit: [{ section, note, eq, meaning }] (note: the section's note, on its first line only). */
  function sheetFor(unit, sheet) {
    var out = []
    ;(sheet || []).forEach(function (sec) {
      var rule = SHEET_UNITS.filter(function (r) { return r[0].test(sec.title) })[0], first = true
      if (!rule) return
      sec.rows.forEach(function (row) {
        var key = plain(row[0]).replace(/\s+/g, ''), m = rule[1].filter(function (x) { return x[0].test(key) })[0]
        if (!m || m[1].indexOf(unit) < 0) return
        out.push({ section: sec.title, note: first ? sec.note || '' : '', eq: row[0], meaning: row[1] || '' })
        first = false
      })
    })
    return out
  }
  // The course tracker's words for each status (App.Track.LABELS wins when it has one).
  var STATUS = { 'new': 'Not started', studied: 'Studied', practising: 'Practising', learned: 'Learned' }
  /** Where the student stands on a topic: { status, label, why, learned }. From the course tracker when it is loaded, else from the
      lesson marked as learned in the Learn tab. */
  function topicStatus(id) {
    var T = App.Track, r = null
    if (T && typeof T.topic === 'function') { try { r = T.topic(id) } catch (e) { r = null } }
    if (r && r.status) return { status: r.status, label: (T.LABELS && T.LABELS[r.status]) || STATUS[r.status] || r.status, why: r.why || '', learned: r.status === 'learned' }
    var ls = App.Learn && typeof App.Learn.lessonState === 'function' ? App.Learn.lessonState(id) : null, done = !!(ls && ls.done)
    return { status: done ? 'learned' : 'new', label: done ? 'Lesson learned' : '', why: done ? 'You marked this topic’s lesson as learned.' : '', learned: done }
  }
  /** How far the student is in a unit: { learned, topics, status, why }, from the course tracker or else counted with topicStatus. */
  function unitStatus(B, unit) {
    var T = App.Track, r = null
    if (T && typeof T.unit === 'function') { try { r = T.unit(unit) } catch (e) { r = null } }
    if (r && typeof r.learned === 'number') return { learned: r.learned, topics: r.topics || B.topics.filter(function (t) { return t.unit === unit }).length, status: r.status || '', why: r.why || '' }
    var ts = B.topics.filter(function (t) { return t.unit === unit }), n = ts.filter(function (t) { return topicStatus(t.id).learned }).length
    return { learned: n, topics: ts.length, status: n && n === ts.length ? 'learned' : n ? 'started' : 'new', why: '' }
  }
  App.Guide = { firstSentence: firstSentence, splitFormula: splitFormula, guideFormulas: guideFormulas, unitTraps: unitTraps, weakMap: weakMap, overlap: overlap, balanced: balanced,
    eqSides: eqSides, matchEq: matchEq, glossary: glossary, sheetFor: sheetFor, topicStatus: topicStatus, unitStatus: unitStatus }

  // ---------- fixed text ----------
  // One line per unit under its heading.
  var OVERVIEW = {
    1: 'The mole and the composition of substances and mixtures, mass spectra and photoelectron spectra, electron configurations, periodic trends explained with Coulomb’s law, and the formulas of ionic compounds.',
    2: 'The types of chemical bonds and their potential energy, ionic solids, metals and alloys, and how Lewis diagrams, resonance, formal charge, VSEPR and hybridization describe molecules.',
    3: 'Intermolecular forces and the properties of solids, liquids and gases; the ideal gas law, kinetic molecular theory and real gases; solutions, solubility and separating mixtures; and how light interacts with matter, including Beer’s law.',
    4: 'Physical and chemical changes, net ionic equations and particle diagrams of reactions, stoichiometry, titration, and the three reaction types: acid–base, redox and precipitation.',
    5: 'How fast reactions go: measuring rates, rate laws and integrated rate laws, the collision model and energy profiles, reaction mechanisms, and catalysts.',
    6: 'The energy that moves as heat in reactions and phase changes: energy diagrams, heat transfer and calorimetry, enthalpy of reaction, bond enthalpies, enthalpies of formation and Hess’s law.',
    7: 'Reversible reactions that reach dynamic equilibrium: the equilibrium constant K and the reaction quotient Q, calculating K and equilibrium concentrations, Le Châtelier’s principle, and solubility equilibria with K<sub>sp</sub> and the common-ion effect.',
    8: 'Acids and bases: pH and pOH, strong and weak acids and bases with K<sub>a</sub> and K<sub>b</sub>, acid–base reactions and titrations, how molecular structure sets acid strength, buffers and the Henderson–Hasselbalch equation, and how pH changes solubility.',
    9: 'Why reactions go: entropy, Gibbs free energy and thermodynamic favorability, thermodynamic versus kinetic control, ΔG° and K, coupled reactions, and electrochemistry: galvanic and electrolytic cells, cell potential, the Nernst equation and Faraday’s law.'
  }
  function link(href, text) { return h('a', { href: href, text: text }) }
  function lead(text) { return h('b', { text: text }) }
  function li() { return h('li', null, Array.prototype.slice.call(arguments)) }

  function howToCard() {
    return [
      li(lead('Learn a topic before you test it.'), ' Each topic below has a “Learn this topic” link once its lesson is written: the ideas from the ground up, where each equation comes from, worked examples and quick checks. ', link('#learn', 'Learn'), ' shows the whole course.'),
      li(lead('Start with one full test.'), ' In ', link('#home', 'Practice'), ', take the Full practice final (Units 1–6) or the Full AP exam (all nine units) in exam mode, or the Half-length exam if you are short of time. Its results mark your weak topics on this page.'),
      li(lead('Practise a little every day.'), ' Open ', link('#adaptive', 'Adaptive'), ' and choose “My weak topics”. It keeps asking about a topic until you get three in a row right, and it brings back the questions you miss.'),
      li(lead('Read the topics you are weak on.'), ' Turn on “Show only my weak topics” below, read those topics, then press “Practise this topic”, or open the review card for the exam tip and the common mistakes. “Show only topics I have not learned yet” works the same way for what is still new.'),
      li(lead('Come back to each unit later.'), ' Memory fades unless you pull the ideas back out. Every few days, read a unit’s key terms and equations with the meanings covered, say what each one means and why it works, then check.'),
      li(lead('Write free-response answers.'), ' In ', link('#frq', 'FRQs'), ', answer at least one long and one short question, then tick the points you earned on the scoring guide. Be strict: a point needs the reasoning, not just the answer.'),
      li(lead('Get used to your teacher’s format.'), ' In ', link('#home', 'Practice'), ', take a Class-style test for the unit you are on.'),
      li(lead('Check where you stand every few days.'), ' ', link('#overview', 'Results'), ' shows how you are doing in every unit and topic, from tests, adaptive practice and free response.')
    ]
  }
  /** The AP unit weights, with how many of the Full AP exam's 60 multiple-choice questions each unit gets in this app. */
  function weightsTable() {
    var B = App.S.B, mix = null
    try { mix = Engine.apUnitMix ? Engine.apUnitMix(60) : null } catch (e) { mix = null }
    if (!B.units.some(function (u) { return u.weight })) return null
    return h('div', { class: 'gd-weights' },
      h('h3', { class: 'gd-sub', id: 'gd-weights-h', text: 'How the multiple-choice questions are shared between the units' }),
      h('div', { class: 'gd-table-wrap' }, h('table', { class: 'gd-table', 'aria-labelledby': 'gd-weights-h' },
        h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Unit' }), h('th', { scope: 'col', class: 'num', text: 'AP exam weight' }), mix ? h('th', { scope: 'col', class: 'num', text: 'In the app’s Full AP exam' }) : null)),
        h('tbody', null, B.units.map(function (u) {
          return h('tr', null, h('th', { scope: 'row' }, h('a', { href: '#guide-u' + u.unit, text: 'Unit ' + u.unit + ': ' + u.name })), h('td', { class: 'num', text: u.weight || '–' }),
            mix ? h('td', { class: 'num', text: (mix[u.unit] || 0) + ' questions' }) : null)
        })))),
      mix ? h('p', { class: 'fine', text: 'The app takes the middle of each weight range and scales the shares to 60 questions.' }) : null)
  }
  function examCard() {
    return [
      h('ul', { class: 'gd-list' },
        li(lead('Section I, multiple choice:'), ' 60 questions in 90 minutes, worth 50% of the score. Each question has four choices, and some come in sets that share one table, graph or experiment.'),
        li(lead('Section II, free response:'), ' 7 questions in 105 minutes, worth 50% of the score: 3 long questions worth 10 points each and 4 short questions worth 4 points each. Each question is split into lettered parts.'),
        li(lead('All nine units.'), ' The exam covers every unit of the course, each with its own share of the multiple-choice questions (the unit weights below). Free-response questions can come from any unit and often combine several.'),
        li(lead('Two full-length tests in this app.'), ' The Full AP exam has the real exam’s shape: 60 multiple-choice questions in 90 minutes, as many from each unit as its weight gives it, then 7 free-response questions (3 long, 4 short) in 105 minutes. The Full practice final is for the semester final on Units 1–6: 60 multiple-choice questions and 6 free-response questions, 3 long and 3 short, one from each unit.'),
        li(lead('Check the current rules.'), ' Details that can change from year to year, such as calculator rules, exam dates and how the exam is given, are published by College Board each year. Check its current AP Chemistry exam information, or ask your teacher.')),
      weightsTable(),
      h('h3', { class: 'gd-sub', text: 'Question types that keep coming up' }),
      h('p', { class: 'gd-p', text: 'AP-style questions return to the same few tasks, and the questions in this app are written in these forms:' }),
      h('ul', { class: 'gd-list' },
        li('Calculations with units: moles and molar mass, empirical formulas, gas laws, molarity and dilution, stoichiometry and limiting reactants, titrations, q = mcΔT, ΔH from calorimetry, bond enthalpies, enthalpies of formation or Hess’s law, K and equilibrium concentrations, the pH of acids, bases and buffers, ΔG° and K, and cell potentials.'),
        li('Claim-and-reason choices such as “Increases, because …”, where a wrong choice can pair the right claim with the wrong reason.'),
        li('Data questions: read a table or graph, then reason from it (initial-rate tables, concentration–time graphs, heating curves, Beer’s law calibration lines, titration curves).'),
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
        li(lead('Shuffled choices.'), ' The choices come in a random order without letters, so numbers are not listed in order.'),
        li(lead('Which units.'), ' The class-style finals cover the semester’s Units 1–6; a single Class-style test can focus on any unit from 1 to 9.')),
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

  // ---------- the lessons' extract (data/guide.json, or the unit lesson files when it cannot be read) ----------
  var LX = { topics: null, p: null, fallback: false, units: {}, unitP: {} }
  function getJson(name) { return fetch('data/' + name + '.json').then(function (r) { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json() }) }
  /** The guide's extract of one full lesson (the same shape tools/build.mjs writes into data/guide.json). */
  function fromLesson(l) {
    return { terms: (l.terms || []).map(function (x) { return [x.term, x.def] }), details: (l.details || []).slice(0, 3), eqs: (l.equations || []).map(function (e) { return [e.name, e.eq] }) }
  }
  /** Resolves { topicId: extract } for every written lesson, or null when data/guide.json cannot be read (then loadUnitExtract). */
  function loadExtract() {
    if (LX.topics) return Promise.resolve(LX.topics)
    if (LX.fallback || typeof g.fetch !== 'function') return Promise.resolve(null)
    if (!LX.p) {
      LX.p = getJson('guide').then(function (d) { LX.topics = d && d.topics && typeof d.topics === 'object' ? d.topics : {}; return LX.topics },
        function (e) { LX.p = null; LX.fallback = true; if (g.console) console.warn('Study guide extract not loaded, reading the lessons per unit: ' + e.message); return null })
    }
    return LX.p
  }
  /** Resolves { topicId: extract } for one unit from its full lesson file ({} when the unit has no lesson file yet). */
  function loadUnitExtract(unit) {
    if (LX.units[unit]) return Promise.resolve(LX.units[unit])
    if (!LX.unitP[unit]) {
      LX.unitP[unit] = (typeof App.lessonUnit === 'function' ? App.lessonUnit(unit) : getJson('lessons-u' + unit)).then(function (list) {
        var m = {}
        ;(Array.isArray(list) ? list : []).forEach(function (l) { if (l && typeof l.topic === 'string') m[l.topic] = fromLesson(l) })
        LX.units[unit] = m
        return m
      }, function () { delete LX.unitP[unit]; return {} })
    }
    return LX.unitP[unit]
  }
  // The open guide repaints its progress marks when a lesson is marked, an answer is recorded or the tracker changes.
  if (App.on) ['learn', 'record', 'reset', 'finish', 'track'].forEach(function (ev) { App.on(ev, function () { setTimeout(function () { if (live) live() }, 0) }) })

  // ---------- drawing ----------
  function card(id, title, body) {
    return h('section', { class: 'section gd-sec', id: id, 'aria-labelledby': id + '-h' },
      h('div', { class: 'section-head' }, h('h2', { id: id + '-h', text: title })),
      h('div', { class: 'card gd-card' }, body))
  }
  var foldN = 0
  /** A fold-out: a heading (tag) holding a button with aria-expanded, and a [hidden] body. On paper the button is not printed, the
      heading shows its words (.gd-print-only) and the body is always shown. */
  function fold(tag, label, count, body, cls) {
    var id = 'gd-fold-' + (++foldN)
    var box = h('div', { id: id, class: 'gd-fold-body', hidden: true }, body)
    var btn = h('button', { type: 'button', class: 'gd-fold-btn', 'aria-expanded': 'false', 'aria-controls': id },
      UI.icon('right', 16), h('span', { class: 'gd-fold-l' }, h('span', { rich: label }), count ? h('span', { class: 'gd-fold-n', text: ' · ' + count }) : null))
    var wrap = h('div', { class: 'gd-fold' + (cls ? ' ' + cls : '') }, h(tag, { class: 'gd-fold-h' }, btn, h('span', { class: 'gd-print-only', rich: label })), box)
    btn.addEventListener('click', function () { setFold(wrap, btn.getAttribute('aria-expanded') !== 'true') })
    return wrap
  }
  function setFold(wrap, open) {
    var btn = wrap.querySelector('.gd-fold-btn'), box = wrap.querySelector('.gd-fold-body')
    btn.setAttribute('aria-expanded', open ? 'true' : 'false')
    box.hidden = !open
  }
  /** A link to a topic's lesson. target (an element id on the full lesson's page, e.g. "ln-equations" or "ln-eq-2") makes it a link to
      that place in the full lesson (#learn-<topic>-full): after the lesson has drawn, the place is scrolled into view and its heading
      focused, like the lesson's own "On this page" links. A modified click (new tab) opens the full lesson at the top. */
  function lessonLink(topicId, target, children, cls, srName) {
    var want = '#learn-' + topicId + (target ? '-full' : '')
    var a = h('a', { href: want, class: cls || null }, children, srName ? h('span', { class: 'sr-only', text: ': ' + srName }) : null)
    if (target) a.addEventListener('click', function (ev) {
      if (ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return
      ev.preventDefault()
      var until = Date.now() + 6000
      location.hash = want
      ;(function wait() {
        if (location.hash !== want || Date.now() > until) return
        var t = document.querySelector('main .page.learn #' + target)
        if (!t) { setTimeout(wait, 80); return }
        var head = t.matches('h2, h3') ? t : t.querySelector('h2, h3') || t
        App.focusHead(head)
        t.scrollIntoView({ block: 'start' })
      })()
    })
    return a
  }
  /** One review-card formula: label, equation (serif) and gloss (muted). i: its place in guideFormulas, so the lesson's name and
      "Why it works" link can be added to it once the lessons arrive. */
  function formulaItem(f, i) {
    var p = splitFormula(f)
    return h('li', { 'data-i': String(i) },
      p.label ? h('span', { class: 'gd-eq-label', text: p.label + ': ' }) : null,
      h('span', { class: 'gd-eq', rich: p.eq }),
      p.note ? h('span', { class: 'gd-eq-note', rich: ' ' + p.note }) : null)
  }
  function statusSlot() { return h('span', { class: 'gd-st-slot' }) }
  function topicEntry(B, t, weak) {
    var n = B.notes[t.id], s = sid(t.id), full = t.id + ' ' + t.name
    var points = n ? (n.mustKnow || []) : [], eqs = guideFormulas(n)
    var acts = h('div', { class: 'gd-acts' },
      h('a', { class: 'btn btn-sm', href: '#adaptive-' + t.id }, UI.icon('target'), h('span', { text: 'Practise this topic' }), h('span', { class: 'sr-only', text: ': ' + full })),
      App.openNote && n ? (function () {
        var b = UI.btn('Review card', { cls: 'btn-sm', icon: 'book', onclick: function () { App.openNote(t.id) } })
        b.appendChild(h('span', { class: 'sr-only', text: ': ' + full }))
        return b
      })() : null,
      // the Daily review (recall.js): the two-minute recap to come back to later, and the topic's review page
      App.Recall ? h('a', { class: 'btn btn-sm gd-recap', href: '#recap-' + t.id }, UI.icon('book'), h('span', { text: 'Recap' }), h('span', { class: 'sr-only', text: ': ' + full })) : null,
      App.Recall ? h('a', { class: 'btn btn-sm gd-review', href: '#review-' + t.id }, UI.icon('refresh'), h('span', { text: 'Review' }), h('span', { class: 'sr-only', text: ': ' + full })) : null)
    return h('article', { class: 'gd-entry' + (weak ? ' gd-weak' : ''), id: 'gd-' + s, 'data-topic': t.id, 'aria-labelledby': 'gd-h-' + s },
      h('div', { class: 'gd-entry-head' },
        h('h3', { id: 'gd-h-' + s }, h('span', { class: 'gd-tid', text: t.id }), ' ', h('span', { text: t.name })),
        weak ? App.Overview.weakChip(weak) : null, // the same chip and counts as the Results tab shows for this topic
        weak ? h('span', { class: 'fine num', text: [weak.n ? weak.ok + ' of ' + weak.n + ' right on the latest try' : '', weak.fa ? weak.fc + ' of ' + weak.fa + ' free-response points' : ''].filter(Boolean).join(' · ') }) : null,
        statusSlot()),
      n ? h('p', { class: 'gd-lead', rich: firstSentence(n.summary) }) : h('p', { class: 'gd-lead muted', text: 'The review card for this topic is not available yet.' }),
      points.length ? h('ul', { class: 'gd-points' }, points.map(function (x) { return h('li', { rich: x }) })) : null,
      eqs.length ? h('div', { class: 'gd-eqs' }, h('div', { class: 'gd-eqs-top' }, h('p', { class: 'gd-eqs-h', text: eqs.length === 1 ? 'Equation' : 'Equations' })), h('ul', null, eqs.map(formulaItem))) : null,
      h('div', { class: 'gd-lx-slot' }),
      acts)
  }
  /** Adds what the topic's lesson brings to its entry: "Learn this topic", the lesson's name and a "Why it works" link on each
      equation it explains (and the ones it adds), and the first three little things. x: the topic's extract, or undefined (no lesson). */
  function addLesson(B, entry, t, x) {
    if (!x || entry.getAttribute('data-lesson')) return
    entry.setAttribute('data-lesson', '1')
    var full = t.id + ' ' + t.name, acts = entry.querySelector('.gd-acts')
    acts.insertBefore(lessonLink(t.id, null, [UI.icon('play'), h('span', { text: 'Learn this topic' })], 'btn btn-sm gd-learn', full), acts.firstChild)
    var eqs = x.eqs || [], used = {}, box = entry.querySelector('.gd-eqs')
    if (eqs.length) {
      var forms = guideFormulas(B.notes[t.id])
      if (box) Array.prototype.forEach.call(box.querySelectorAll('li[data-i]'), function (li) {
        var k = matchEq(forms[+li.getAttribute('data-i')], eqs)
        if (k < 0) return
        used[k] = 1
        li.classList.add('gd-eq-has')
        if (!li.querySelector('.gd-eq-label')) li.insertBefore(h('span', { class: 'gd-eq-label', rich: eqs[k][0] + ': ' }), li.firstChild)
        li.appendChild(h('span', { class: 'gd-eq-why' }, lessonLink(t.id, 'ln-eq-' + (k + 1), [h('span', { text: 'Why it works' })], null, plain(eqs[k][0]))))
      })
      var rest = eqs.map(function (e, k) { return k }).filter(function (k) { return !used[k] })
      if (!box) { // a topic whose review card has no equation, but whose lesson explains some
        box = h('div', { class: 'gd-eqs' }, h('div', { class: 'gd-eqs-top' }, h('p', { class: 'gd-eqs-h', text: eqs.length === 1 ? 'Equation' : 'Equations' })), h('ul'))
        entry.insertBefore(box, entry.querySelector('.gd-lx-slot'))
      }
      var top = box.querySelector('.gd-eqs-top')
      top.appendChild(lessonLink(t.id, 'ln-equations', [h('span', { text: eqs.length === 1 ? 'Why it works, step by step' : 'Why each one works, step by step' })], 'gd-eqs-why', full))
      if (rest.length) {
        var list = box.querySelector('ul')
        var more = box.querySelectorAll('li[data-i]').length
        rest.forEach(function (k) {
          list.appendChild(h('li', { class: 'gd-eq-has gd-eq-lesson' }, h('span', { class: 'gd-eq-label', rich: eqs[k][0] + ': ' }), h('span', { class: 'gd-eq', rich: eqs[k][1] }),
            h('span', { class: 'gd-eq-why' }, lessonLink(t.id, 'ln-eq-' + (k + 1), [h('span', { text: 'Why it works' })], null, plain(eqs[k][0])))))
        })
        if (more) box.appendChild(h('p', { class: 'fine gd-eq-src', text: 'The last ' + (rest.length === 1 ? 'one comes' : rest.length + ' come') + ' from the lesson.' }))
      }
    }
    var d = (x.details || []).slice(0, 3)
    if (d.length) {
      entry.querySelector('.gd-lx-slot').appendChild(fold('h4', 'Little things to remember', String(d.length),
        [h('ul', { class: 'gd-details' }, d.map(function (y) { return h('li', { rich: y }) })),
          h('p', { class: 'fine gd-more-note' }, 'From the lesson. ', lessonLink(t.id, 'ln-details', [h('span', { text: 'See them all' })], null, full))], 'gd-fold-details'))
    }
  }
  function trapItem(x) {
    var i = x.text.indexOf(' Fix: ')
    var body = i > 0 && balanced(x.text.slice(0, i)) ? [h('span', { rich: x.text.slice(0, i) }), ' ', h('span', { class: 'gd-fix' }, h('b', { text: 'Fix:' }), h('span', { rich: x.text.slice(i + 5) }))] : [h('span', { rich: x.text })]
    return h('li', null, h('span', { class: 'gd-tid', text: x.topic }), ' ', body)
  }
  /** What of a unit is on the AP equation sheet, as a fold-out (or one line when nothing is). */
  function sheetBox(unit) {
    var rows = sheetFor(unit, g.Ref && g.Ref.sheet)
    if (!rows.length) return h('p', { class: 'fine gd-sheet-none', text: 'Nothing from Unit ' + unit + ' is printed on the AP equation sheet: know its equations below by heart, and why they work.' })
    return fold('h3', 'On the AP equation sheet', rows.length + (rows.length === 1 ? ' line' : ' lines'), [
      h('p', { class: 'fine', text: 'You are given these on the exam. You still need to know what each symbol means and when each one applies.' }),
      h('ul', { class: 'gd-sheet' }, rows.map(function (r) {
        return [r.note ? h('li', { class: 'gd-sheet-note', rich: r.note }) : null,
          h('li', null, h('span', { class: 'gd-eq', rich: r.eq }), r.meaning ? h('span', { class: 'gd-eq-note', rich: ' ' + r.meaning }) : null)]
      }))], 'gd-fold-sheet')
  }
  /** The unit's key terms from its lessons, as a fold-out glossary. */
  function addGlossary(B, sec, unit, lx) {
    var slot = sec.querySelector('.gd-gloss-slot')
    if (!slot || slot.firstChild) return
    var list = glossary(B, unit, lx)
    if (!list.length) return
    slot.appendChild(fold('h3', 'Unit ' + unit + ' key terms', list.length + ' terms', [
      h('p', { class: 'fine', text: 'From the lessons, in alphabetical order. To test yourself, read a term and say what it means before you read the definition.' }),
      h('dl', { class: 'gd-gloss' }, list.map(function (x) {
        return h('div', { class: 'gd-gl' }, h('dt', null, h('span', { rich: x.term }), ' ', h('a', { class: 'gd-tid gd-gl-t', href: '#guide-' + x.topic, text: x.topic, 'aria-label': 'Topic ' + x.topic })), h('dd', { rich: x.def }))
      }))], 'gd-fold-gloss'))
  }
  function unitSection(B, u, weak) {
    var topics = B.topics.filter(function (t) { return t.unit === u.unit }), nWeak = topics.filter(function (t) { return weak[t.id] }).length
    var traps = unitTraps(B, u.unit)
    var id = 'gd-u' + u.unit
    var none = h('p', { class: 'gd-none muted', hidden: true })
    return h('section', { class: 'section gd-unit', id: id, 'data-unit': u.unit, 'aria-labelledby': id + '-h' },
      h('div', { class: 'unit-head gd-unit-head' },
        h('span', { class: 'unit-sym', text: App.UNIT_SYM[u.unit] || u.unit, 'aria-hidden': 'true' }),
        h('div', { class: 'gd-unit-title' },
          h('h2', { id: id + '-h', text: 'Unit ' + u.unit + ': ' + u.name }),
          h('p', { class: 'fine gd-unit-meta' }, h('span', { text: [u.weight ? 'AP exam weight ' + u.weight : '', topics.length + ' topics', nWeak ? nWeak + ' marked weak' : ''].filter(Boolean).join(' · ') }),
            h('span', { class: 'gd-unit-learned' })),
          h('div', { class: 'meter good gd-unit-meter', role: 'progressbar', 'aria-label': 'Unit ' + u.unit + ' topics learned', 'aria-valuemin': '0', 'aria-valuemax': String(topics.length), 'aria-valuenow': '0' }, h('i', { style: { width: '0%' } }))),
        h('div', { class: 'gd-unit-acts' },
          h('a', { class: 'btn btn-sm gd-unit-practise', href: '#adaptive-u' + u.unit }, UI.icon('target'), h('span', { text: 'Practise Unit ' + u.unit })),
          App.Recall ? h('a', { class: 'btn btn-sm gd-unit-review', href: '#review-go-u' + u.unit }, UI.icon('refresh'), h('span', { text: 'Review this unit' }), h('span', { class: 'sr-only', text: ': Unit ' + u.unit + ' in Daily review' })) : null)),
      h('div', { class: 'card gd-card' },
        OVERVIEW[u.unit] ? h('p', { class: 'gd-overview', rich: OVERVIEW[u.unit] }) : null,
        topics.length ? sheetBox(u.unit) : null,
        topics.map(function (t) { return topicEntry(B, t, weak[t.id]) }),
        topics.length ? null : h('p', { class: 'muted', text: 'This unit has no topics yet.' }),
        none,
        traps.length ? h('div', { class: 'gd-traps', role: 'note', 'aria-labelledby': id + '-traps' },
          h('h3', { id: id + '-traps', text: 'Unit ' + u.unit + ' traps' }),
          h('p', { class: 'fine', text: 'One common mistake from each topic’s review card.' }),
          h('ul', null, traps.map(trapItem))) : null,
        h('div', { class: 'gd-gloss-slot' })))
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
    var learned = {} // topicId: true when learned (painted by paintProgress)
    if (!weakIds.length) weakOnly = false
    if (arg.topic && weakOnly && !weak[arg.topic]) weakOnly = false // a link to one topic always shows it
    if (arg.topic && newOnly && topicStatus(arg.topic).learned) newOnly = false
    var page = h('div', { class: 'page page-narrow fade-in guide' })
    var hero = App.hero('Before the final', 'Study guide', 'The key points of every topic in ' + Engine.unitsText(Engine.allUnits()) + ', taken from the review cards and the lessons, plus what to expect on the AP exam and on your class tests.')
    page.appendChild(hero.el)
    if (arg.unknown) page.appendChild(h('p', { class: 'fine gd-unknown', text: 'There is no unit or topic called “' + arg.unknown + '”, so the guide opens at the top.' }))

    // tools: the two filters, the fold-outs, the reference dialogs, a status line
    var status = h('p', { class: 'gd-status', role: 'status', 'aria-live': 'polite' })
    var toggle = UI.btn('Show only my weak topics', { cls: 'btn-sm gd-weak-toggle', icon: 'target', disabled: !weakIds.length, onclick: function () { weakOnly = !weakOnly; applyFilter(true) } })
    toggle.setAttribute('aria-pressed', 'false')
    var newToggle = UI.btn('Show only topics I have not learned yet', { cls: 'btn-sm gd-new-toggle', icon: 'book', onclick: function () { newOnly = !newOnly; applyFilter(true) } })
    newToggle.setAttribute('aria-pressed', 'false')
    var allOpen = false
    var foldAll = UI.btn('Open every fold-out', { cls: 'btn-sm gd-fold-all', kind: 'ghost', icon: 'list', onclick: function () {
      allOpen = !allOpen
      Array.prototype.forEach.call(page.querySelectorAll('.gd-fold'), function (f) { setFold(f, allOpen) })
      foldAll.setAttribute('aria-pressed', allOpen ? 'true' : 'false')
      foldAll.querySelector('span').textContent = allOpen ? 'Close every fold-out' : 'Open every fold-out'
    } })
    foldAll.setAttribute('aria-pressed', 'false')
    var scopeUnits = App.courseUnits ? App.courseUnits() : Engine.allUnits(), later = Engine.allUnits().filter(function (u) { return scopeUnits.indexOf(u) < 0 })
    var tools = h('div', { class: 'gd-tools' },
      h('div', { class: 'row gd-tool-row' },
        toggle, newToggle,
        h('span', { class: 'spacer' }),
        foldAll,
        UI.btn('Equation sheet', { cls: 'btn-sm', kind: 'ghost', icon: 'calc', onclick: function () { openReference('eq') } }),
        UI.btn('Periodic table', { cls: 'btn-sm', kind: 'ghost', icon: 'grid', onclick: function () { openReference('pt') } })),
      status,
      later.length ? h('p', { class: 'fine gd-scope' }, 'Your course in ', link('#home', 'Practice'), ' is ' + Engine.unitsText(scopeUnits) + '. ' + Engine.unitsText(later) + ' follow' + (later.length === 1 ? 's' : '') + ' after ' + (scopeUnits.length === 1 ? 'it' : 'them') + ' on this page, for the AP exam.') : null,
      h('p', { class: 'fine gd-print-note', text: 'To print, use your browser’s Print command: only the guide prints, every fold-out open, with each unit starting on a new page.' }))
    page.appendChild(tools)

    // the Jump-to row (sticky); units after the course scope are set a little apart
    var jump = h('nav', { class: 'gd-jump', 'aria-label': 'Jump to a unit' },
      h('span', { class: 'gd-jump-label', 'aria-hidden': 'true' }, h('span', { class: 'gd-jl-wide', text: 'Jump to' }), h('span', { class: 'gd-jl-narrow', text: 'Unit' })),
      h('ul', null, B.units.map(function (u, i) {
        // a no-break space: the link is a flex box, which drops an ordinary trailing space ("Unit1")
        var a = h('a', { href: '#guide-u' + u.unit, 'aria-label': 'Unit ' + u.unit + ': ' + u.name }, h('span', { class: 'gd-jw', text: 'Unit\u00a0' }), String(u.unit))
        a.addEventListener('click', function (ev) { // the same unit again: no hashchange, so scroll here
          if (location.hash === '#guide-u' + u.unit) { ev.preventDefault(); goTo(u.unit, null) }
        })
        var out = later.indexOf(u.unit) >= 0, first = out && (!i || later.indexOf(B.units[i - 1].unit) < 0)
        return h('li', { class: (out ? 'gd-jump-later' : '') + (first ? ' gd-jump-gap' : '') || null }, a)
      })))
    page.appendChild(jump)

    page.appendChild(card('gd-how', 'How to use this page before the final', h('ul', { class: 'gd-list' }, howToCard())))
    page.appendChild(card('gd-exam', 'What to expect on the AP exam', examCard()))
    page.appendChild(card('gd-class', 'What to expect on your class tests', classCard()))
    B.units.forEach(function (u) { page.appendChild(unitSection(B, u, weak)) })
    page.appendChild(card('gd-frq', 'Writing free-response answers', frqCard()))
    page.appendChild(App.footer())
    el.appendChild(page)

    // ---- what the lessons add (now when the extract is read, else as it arrives) ----
    function addUnitLessons(unit, lx) {
      var sec = document.getElementById('gd-u' + unit)
      if (!sec || !lx) return
      Array.prototype.forEach.call(sec.querySelectorAll('.gd-entry'), function (e) { var t = B.topic[e.getAttribute('data-topic')]; if (t) addLesson(B, e, t, lx[t.id]) })
      addGlossary(B, sec, unit, lx)
      if (allOpen) Array.prototype.forEach.call(sec.querySelectorAll('.gd-fold'), function (f) { setFold(f, true) })
    }
    loadExtract().then(function (lx) {
      if (!page.isConnected) return
      if (lx) { B.units.forEach(function (u) { addUnitLessons(u.unit, lx) }); reJump(); return }
      // fallback: read a unit's lesson file when the unit comes near the screen (all at once where that cannot be watched)
      var want = function (unit) { loadUnitExtract(unit).then(function (m) { if (page.isConnected) { addUnitLessons(unit, m); reJump() } }) }
      if (typeof g.IntersectionObserver !== 'function') { B.units.forEach(function (u) { want(u.unit) }); return }
      var io = new g.IntersectionObserver(function (list) {
        list.forEach(function (x) { if (x.isIntersecting) { io.unobserve(x.target); want(+x.target.getAttribute('data-unit')) } })
      }, { rootMargin: '600px 0px' })
      Array.prototype.forEach.call(page.querySelectorAll('.gd-unit'), function (sec) { io.observe(sec) })
      S.cleanup = chain(S.cleanup, function () { io.disconnect() })
    })

    // ---- progress: a status chip per topic and "x of y learned" per unit ----
    function paintProgress() {
      Array.prototype.forEach.call(page.querySelectorAll('.gd-entry'), function (e) {
        var id = e.getAttribute('data-topic'), r = topicStatus(id), slot = e.querySelector('.gd-st-slot')
        learned[id] = r.learned
        e.classList.toggle('gd-learned', r.learned)
        UI.clear(slot)
        if (r.status === 'new' || !r.label) return
        // the tracker's own chip where there is one, so a status looks the same in every tab
        var c = App.Track && typeof App.Track.chip === 'function' && App.Track.LABELS && App.Track.LABELS[r.status] === r.label ? App.Track.chip(r.status) : null
        if (!c) c = h('span', { class: 'chip' + (r.learned ? ' chip-good' : ' chip-accent') }, UI.icon(r.learned ? 'check' : 'book', 13), h('span', { text: r.label }))
        c.classList.add('gd-st', 'gd-st-' + r.status)
        if (r.why) { c.setAttribute('title', r.why); c.appendChild(h('span', { class: 'sr-only', text: ': ' + r.why })) }
        slot.appendChild(c)
      })
      B.units.forEach(function (u) {
        var sec = document.getElementById('gd-u' + u.unit)
        if (!sec) return
        var r = unitStatus(B, u.unit), m = sec.querySelector('.gd-unit-meter')
        sec.querySelector('.gd-unit-learned').textContent = ' · ' + r.learned + ' of ' + r.topics + ' topics learned'
        m.setAttribute('aria-valuenow', String(r.learned)); m.setAttribute('aria-valuemax', String(r.topics))
        m.setAttribute('aria-valuetext', r.learned + ' of ' + r.topics + ' topics learned')
        m.firstChild.style.width = (r.topics ? Math.round(100 * r.learned / r.topics) : 0) + '%'
      })
    }
    live = function () { if (!page.isConnected) { live = null; return } paintProgress(); applyFilter(false) }
    S.cleanup = chain(S.cleanup, function () { live = null })

    function applyFilter(announce) {
      toggle.setAttribute('aria-pressed', weakOnly ? 'true' : 'false')
      toggle.classList.toggle('btn-on', weakOnly)
      newToggle.setAttribute('aria-pressed', newOnly ? 'true' : 'false')
      newToggle.classList.toggle('btn-on', newOnly)
      page.classList.toggle('gd-filtered', weakOnly || newOnly)
      var shownAll = 0
      Array.prototype.forEach.call(page.querySelectorAll('.gd-unit'), function (sec) {
        var shown = 0, unit = sec.getAttribute('data-unit')
        Array.prototype.forEach.call(sec.querySelectorAll('.gd-entry'), function (e) {
          var id = e.getAttribute('data-topic'), on = (!weakOnly || !!weak[id]) && (!newOnly || !learned[id])
          e.hidden = !on
          if (on) shown++
        })
        shownAll += shown
        var none = sec.querySelector('.gd-none'), traps = sec.querySelector('.gd-traps'), filtered = weakOnly || newOnly
        if (none) {
          none.hidden = !(filtered && !shown)
          none.textContent = weakOnly && newOnly ? 'No weak topic you have not learned yet in Unit ' + unit + '.' : weakOnly ? 'No weak topics in Unit ' + unit + ' right now.' : 'You have learned every topic in Unit ' + unit + '.'
        }
        if (traps) traps.hidden = filtered && !shown
        Array.prototype.forEach.call(sec.querySelectorAll('.gd-fold-sheet, .gd-sheet-none, .gd-gloss-slot'), function (x) { x.hidden = filtered && !shown })
      })
      var units = {}
      weakIds.forEach(function (t) { units[B.topic[t].unit] = 1 })
      var ul = Object.keys(units).map(Number).sort(function (a, b) { return a - b }), unitText = ul.length === 1 ? 'Unit ' + ul[0] : 'Units ' + ul.slice(0, -1).join(', ') + ' and ' + ul[ul.length - 1]
      var answered = Object.keys(st.seen).length > 0 || Object.keys(st.topics).length > 0
      var nLearned = B.topics.filter(function (t) { return learned[t.id] }).length
      var learnedText = nLearned + ' of ' + B.topics.length + ' ' + (B.topics.length === 1 ? 'topic' : 'topics') + ' learned.'
      var msg
      if (newOnly && weakOnly) msg = 'Showing ' + shownAll + ' weak ' + (shownAll === 1 ? 'topic' : 'topics') + ' you have not learned yet. ' + learnedText
      else if (newOnly) msg = 'Showing the ' + shownAll + ' ' + (shownAll === 1 ? 'topic' : 'topics') + ' you have not learned yet. ' + learnedText
      else msg = !weakIds.length ? (answered ? 'No topic is marked weak right now: none of your latest answers is wrong and your recent results are not weak anywhere.'
        : 'No topics are marked weak yet. Answer questions in Practice, Adaptive or FRQs and the topics to work on are marked here.')
        : weakOnly ? 'Showing only your ' + weakIds.length + ' weak ' + (weakIds.length === 1 ? 'topic' : 'topics') + ', in ' + unitText + ': the topics listed under “What you need to work on” on the Results page.'
          : 'Showing all ' + B.topics.length + ' topics. ' + weakIds.length + ' ' + (weakIds.length === 1 ? 'is' : 'are') + ' marked weak.'
      if (announce) { status.textContent = ''; setTimeout(function () { status.textContent = msg }, 30) } else status.textContent = msg
    }
    paintProgress()
    applyFilter(false)
    // the lesson progress (and the tracker, when there is one) is read once per visit: paint again when it arrives
    var waits = []
    if (App.Learn && typeof App.Learn.load === 'function') waits.push(App.Learn.load())
    if (App.Track && typeof App.Track.load === 'function') waits.push(App.Track.load())
    if (waits.length) Promise.all(waits).then(function () { if (live) live(); reJump() }, function () { if (live) live(); reJump() })

    var jumpAgain = null, USER_MOVES = ['wheel', 'touchstart', 'keydown', 'mousedown']
    function stopJump() { jumpAgain = null; USER_MOVES.forEach(function (t) { g.removeEventListener(t, stopJump, true) }) }
    function reJump() { if (jumpAgain && page.isConnected) jumpAgain(); else if (jumpAgain) stopJump() }
    S.cleanup = chain(S.cleanup, stopJump)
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
        if (!goTo(unit, topic)) { App.focusHead(hero.h1); g.scrollTo(0, 0); return }
        // The lessons' extract and the progress arrive a moment later and add lines above the target (opening #guide-u8 directly
        // would otherwise land in Unit 6): jump to it again each time, until the student scrolls, clicks or types.
        jumpAgain = function () { var t = document.getElementById(topic ? 'gd-' + sid(topic) : 'gd-u' + unit); if (t) t.scrollIntoView({ block: 'start' }) }
        USER_MOVES.forEach(function (t) { g.addEventListener(t, stopJump, true) })
      }, 0)
    } else App.focusHead(hero.h1)
  }
  function chain(a, b) { return a ? function () { try { a() } catch (e) {} b() } : b }
})(window)
