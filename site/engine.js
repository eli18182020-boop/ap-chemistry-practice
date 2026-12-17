/* Exam assembly, scoring and analysis. Pure logic with no DOM, so it can be tested in Node.
   An exam is a list of blocks; a block is one question or a set of 2–3 questions that share a stimulus. */
(function (g) {
  'use strict'
  var B = null
  var DAY = 86400000
  var HIGH_YIELD = ['1.3', '1.5', '1.7', '2.5', '2.7', '3.1', '3.4', '3.7', '4.2', '4.5', '4.6', '5.2', '5.3', '5.8', '6.4', '6.6', '6.8',
    '7.4', '7.7', '7.9', '7.11', '8.3', '8.5', '8.9', '9.3', '9.5', '9.9', '9.11']
  var SKILLS = { calc: 'Calculation', concept: 'Concepts', data: 'Data and graphs', model: 'Models and diagrams', lab: 'Lab reasoning', justify: 'Justifying a claim' }
  var PRESETS = {
    // the semester final: always Units 1–6 (SEMESTER_UNITS), whatever the course scope
    full: { title: 'Full practice final', nMcq: 60, long: 3, short: 3, blurb: 'Every topic in Units 1–6 at least once, plus six free-response questions (one per unit), for the semester final.' },
    // the real exam's shape over every unit: the number from each unit follows the AP unit weights (apUnitMix), AP style only
    ap: { title: 'Full AP exam', nMcq: 60, long: 3, short: 4, blurb: 'The real exam over all nine units: Section I has 60 multiple-choice questions in 90 minutes, as many from each unit as the AP exam weights give it; Section II has 7 free-response questions (3 long, 4 short) in 105 minutes. AP-style questions only.' },
    // half and quick draw from the course scope (courseUnits): Units 1–6 by default, or the full course
    half: { title: 'Half-length exam', nMcq: 30, long: 1, short: 2, blurb: 'Thirty questions weighted toward your weaker topics in your course scope, plus three free-response questions.' },
    quick: { title: 'Quick check', nMcq: 15, long: 0, short: 0, blurb: 'Fifteen mixed questions from your course scope when you only have twenty minutes.' },
    'class': { title: 'Class-style test', nMcq: 23, long: 0, short: 0, blurb: 'Twenty-three questions, one point each, written the way your teacher writes tests: about two thirds on one unit and one third review.' },
    // multiple choice only; the number from each unit is CLASS_FINAL_MIX (see fillUnits)
    classmcq: { title: 'Class-style MCQ final', nMcq: 50, long: 0, short: 0, blurb: 'Fifty questions from Units 1–6, written the way your teacher writes the semester MCQ review: short stems, quick calculations, EXCEPT and NOT questions, and questions that share one list of choices.' },
    // free response only; long and short give the time estimate (the questions themselves come from pickClassFrqs)
    classfrq: { title: 'Class-style FRQ final', nMcq: 0, long: 2, short: 6, blurb: 'Free-response questions from Units 1–6, mixed together and written the way your teacher writes the semester FRQ review: numbered parts, calculations that build on the answer before, and "show all work."' }
  }
  var CLASS_FRQ = { n: 8, long: 2, maxLong: 3 } // the class-style FRQ final: 8 questions, 2 long when there is a choice, never more than 3
  // The class-style MCQ final: questions per unit. It follows the teacher's 50-question review, which weights the unit taught last
  // most (about 10/10/8/2/4/16), softened so that every unit is practised. CLASS_FINAL_SHARED: shared-answer-list sets per paper.
  var CLASS_FINAL_MIX = { 1: 9, 2: 9, 3: 8, 4: 4, 5: 6, 6: 14 }
  var CLASS_FINAL_SHARED = 2
  // The student's semester final covers Units 1–6: the default course scope, the Full practice final and the class-style finals.
  var SEMESTER_UNITS = [1, 2, 3, 4, 5, 6]
  // Course scope (state.prefs.courseScope): which units the Quick check, the Half-length exam, Build your own's defaults and
  // Adaptive's "all topics" choice draw from. 'semester' (the default) is Units 1–6; 'full' is every unit in the bank.
  var SCOPES = { semester: 'Semester', full: 'Full course' }

  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
  function shuffle(arr, r) { var c = arr.slice(); for (var i = c.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = c[i]; c[i] = c[j]; c[j] = t } return c }
  function weighted(list, w, r) { var tot = 0, i; for (i = 0; i < list.length; i++) tot += w(list[i]); var x = r() * tot; for (i = 0; i < list.length; i++) { x -= w(list[i]); if (x <= 0) return list[i] } return list[list.length - 1] }
  function unitOf(topic) { return +String(topic).split('.')[0] }
  /** Every unit number in the bank, in course order. */
  function allUnits() { return B ? B.units.map(function (u) { return u.unit }) : SEMESTER_UNITS.slice() }
  /** The units of a course scope ('semester' or 'full'): the semester's units the bank has, or every unit. */
  function scopeUnits(scope) { var all = allUnits(); return scope === 'full' ? all : all.filter(function (u) { return SEMESTER_UNITS.indexOf(u) >= 0 }) }
  /** The student's course scope: 'full' when chosen in Practice, otherwise 'semester' (also for old saves and unknown values). */
  function courseScope(state) { return state && state.prefs && state.prefs.courseScope === 'full' ? 'full' : 'semester' }
  function courseUnits(state) { return scopeUnits(courseScope(state)) }
  /** "Unit 3", "Units 1–6" (a run), "Units 1, 3 and 5" (gaps) or "" for none. */
  function unitsText(units) {
    var u = (units || []).map(Number).filter(function (x, i, a) { return x > 0 && a.indexOf(x) === i }).sort(function (a, b) { return a - b })
    if (!u.length) return ''
    if (u.length === 1) return 'Unit ' + u[0]
    if (u[u.length - 1] - u[0] === u.length - 1) return 'Units ' + u[0] + '–' + u[u.length - 1]
    return 'Units ' + u.slice(0, -1).join(', ') + ' and ' + u[u.length - 1]
  }
  /** The label of a course scope, e.g. "Semester · Units 1–6". */
  function scopeLabel(scope) { scope = scope === 'full' ? 'full' : 'semester'; return SCOPES[scope] + ' · ' + unitsText(scopeUnits(scope)) }

  /** data: { topics: {units, topics}, mcq, sets, frq, notes } */
  function init(data) {
    B = { units: data.topics.units, topics: data.topics.topics, topic: {}, q: {}, byTopic: {}, also: {}, sets: {}, setQs: {}, frq: {}, frqByUnit: {}, notes: {}, mcqCount: data.mcq.length }
    B.topics.forEach(function (t) { B.topic[t.id] = t; B.byTopic[t.id] = []; B.also[t.id] = [] })
    data.sets.forEach(function (s) { B.sets[s.id] = s; B.setQs[s.id] = [] })
    data.mcq.forEach(function (q) {
      B.q[q.id] = q
      if (B.byTopic[q.topic]) B.byTopic[q.topic].push(q)
      ;(q.also || []).forEach(function (t) { if (B.also[t]) B.also[t].push(q) })
      if (q.set && B.setQs[q.set]) B.setQs[q.set].push(q.id)
    })
    B.units.forEach(function (u) { B.frqByUnit[u.unit] = [] })
    data.frq.forEach(function (f) { B.frq[f.id] = f; if (B.frqByUnit[f.unit]) B.frqByUnit[f.unit].push(f) })
    data.notes.forEach(function (n) { B.notes[n.topic] = n })
    return B
  }
  function gens(topic) { return g.Gen ? g.Gen.forTopic(topic) : [] }
  /** True when a topic has something a test can ask: a bank question (style 'ap' leaves out class-style ones), a generator, or a
      standalone question from another topic that also tests it. Units 7–9 can be empty or partial while their questions are written. */
  function hasContent(topic, style) {
    var ok = function (q) { return style !== 'ap' || q.style !== 'class' }
    return (B.byTopic[topic] || []).some(ok) || gens(topic).length > 0 || (B.also[topic] || []).some(function (q) { return !q.set && ok(q) })
  }
  /** How many questions a unit has: bank questions plus generators (style 'ap' leaves out class-style ones). 0 = nothing to ask yet. */
  function unitCount(unit, style) {
    var n = 0
    B.topics.forEach(function (t) { if (t.unit === unit) n += (B.byTopic[t.id] || []).filter(function (q) { return style !== 'ap' || q.style !== 'class' }).length + gens(t.id).length })
    return n
  }
  /** The AP exam's weight of each unit as a fraction: the midpoint of the range in topics.json ("18–22%" → 20), normalised.
      A unit without a readable weight counts as the average of the others. Returns { unit: fraction }. */
  function apWeights() {
    var mid = {}, tot = 0, known = 0
    B.units.forEach(function (u) {
      var m = /([\d.]+)\s*[–-]\s*([\d.]+)/.exec(String(u.weight || '')), v = m ? (+m[1] + +m[2]) / 2 : +String(u.weight || '').replace('%', '')
      if (v > 0) { mid[u.unit] = v; tot += v; known++ }
    })
    var avg = known ? tot / known : 1, out = {}, sum = 0
    B.units.forEach(function (u) { if (!mid[u.unit]) mid[u.unit] = avg; sum += mid[u.unit] })
    B.units.forEach(function (u) { out[u.unit] = mid[u.unit] / sum })
    return out
  }
  /** Multiple-choice questions per unit for a Full AP exam of n questions (default 60): each unit's share of n by the AP weights
      (apWeights), rounded by largest remainders, so every unit gets at least the whole part of its share and the counts add up
      to n. Ties go to the heavier unit, then the earlier one. Returns { unit: count }. */
  function apUnitMix(n) {
    n = n > 0 ? Math.floor(n) : 60
    var w = apWeights(), mix = {}, given = 0
    var rest = B.units.map(function (u) { var x = n * w[u.unit]; mix[u.unit] = Math.floor(x); given += mix[u.unit]; return { unit: u.unit, r: x - Math.floor(x), w: w[u.unit] } })
    rest.sort(function (a, b) { return b.r - a.r || b.w - a.w || a.unit - b.unit })
    for (var i = 0; given < n; i++, given++) mix[rest[i % rest.length].unit]++
    return mix
  }
  /** True when a set is a shared answer list (the teacher's "one list of choices, several phrases" form): two or more questions
      that all offer the same four choices (text, not figures) in the same order, each with "ordered": true so the list is never shuffled. */
  function sharedList(setId) {
    var ids = B.setQs[setId] || [], first = ids.length > 1 && B.q[ids[0]] ? B.q[ids[0]].choices.join('\u0001') : null
    return first !== null && first.replace(/\u0001/g, '') !== '' && ids.every(function (id) { var q = B.q[id]; return !!q && q.ordered === true && q.choices.join('\u0001') === first })
  }

  // ---------- what the student has done so far ----------
  /** The long-term record. adaptive: the Adaptive tab (see emptyAdaptive); frqLog: { frqId: [attempt] } (see logFrq);
      frqDraft: { frqId: time a draft was started } for free-response work kept in its own "frqw-<id>" document;
      asked: { topicId: { n (questions asked in the Ask Claude tab that were about this topic), last (ms) } } (see noteAsked);
      topics: { topicId: { a, c, recent, last (day), lastMiss, fa, fc, and the course tracker's tn, tc, tk, at (see trackInit) } }. */
  function emptyState() { return { v: 1, seen: {}, frqSeen: {}, topics: {}, history: [], seq: 1, prefs: {}, adaptive: emptyAdaptive(), frqLog: {}, frqDraft: {}, asked: {} } }

  // ---------- topics the student asked Claude about (the Ask Claude tab targets practice on them) ----------
  var TOPIC_ID = /^[1-9]\.\d{1,2}$/
  function isTopicId(t) { return typeof t === 'string' && (B && B.topic ? !!B.topic[t] : TOPIC_ID.test(t)) }
  /** Repairs a saved state.asked (old or damaged saves): keeps { topicId: { n ≥ 1 (whole number), last ≥ 0 } } for well-formed topic ids. */
  function normalizeAsked(a) {
    var out = {}
    if (!a || typeof a !== 'object' || Array.isArray(a)) return out
    Object.keys(a).forEach(function (t) {
      var r = a[t]
      if (!TOPIC_ID.test(t) || !r || typeof r !== 'object') return
      var n = Math.floor(+r.n), last = +r.last
      out[t] = { n: isFinite(n) && n > 0 ? n : 1, last: isFinite(last) && last > 0 ? last : 0 }
    })
    return out
  }
  /** Combines two asked records (a stored one and one from a visit that could not reach the database): per topic the larger
      count and the later time. Returns a new object. */
  function mergeAsked(a, b) {
    var out = normalizeAsked(a), o = normalizeAsked(b)
    Object.keys(o).forEach(function (t) {
      var x = out[t], y = o[t]
      out[t] = x ? { n: Math.max(x.n, y.n), last: Math.max(x.last, y.last) } : y
    })
    return out
  }
  /** Counts one question asked about these topics (ids the bank does not know are skipped, duplicates count once).
      Returns the topic ids that were counted. */
  function noteAsked(state, topicIds, now) {
    if (!state.asked || typeof state.asked !== 'object' || Array.isArray(state.asked)) state.asked = {}
    now = now || Date.now()
    var done = []
    ;(Array.isArray(topicIds) ? topicIds : [topicIds]).forEach(function (t) {
      if (!isTopicId(t) || done.indexOf(t) >= 0 || done.length >= 8) return
      var r = state.asked[t] || (state.asked[t] = { n: 0, last: 0 })
      r.n = (r.n || 0) + 1
      r.last = Math.max(r.last || 0, now)
      done.push(t)
    })
    return done
  }
  /** Recent-weighted mastery of a topic, 0–1, or null when it has never been attempted. */
  function mastery(ts) {
    if (!ts || !ts.recent || !ts.recent.length) return null
    var s = 0
    for (var i = 0; i < ts.recent.length; i++) s += ts.recent[i]
    return (s + 1) / (ts.recent.length + 2)
  }
  function level(m, n) { return m === null ? 'new' : m < 0.5 ? 'weak' : (m < 0.75 || n < 2) ? 'shaky' : 'strong' }
  function topicStats(state) {
    return B.topics.map(function (t) {
      var ts = state.topics[t.id] || {}, m = mastery(ts), n = (ts.recent || []).length
      return { id: t.id, unit: t.unit, name: t.name, related: t.related || [], a: ts.a || 0, c: ts.c || 0, m: m, level: level(m, n), fa: ts.fa || 0, fc: ts.fc || 0, lastMiss: ts.lastMiss || 0, last: ts.last || 0 }
    })
  }
  /** How much a topic needs practice, 0–1 (never attempted counts as high). */
  function need(st) { return st.m === null ? 0.8 : 1 - st.m }

  // ---------- choosing questions ----------
  var DIFF = { standard: { 1: 1, 2: 1.3, 3: 1 }, easier: { 1: 2, 2: 1.2, 3: 0.35 }, harder: { 1: 0.35, 2: 1.2, 3: 2 } }

  function makeCtx(state, config, r) {
    var avoid = {} // id -> position in config.avoid, from 1 (a larger number was drawn more recently)
    ;(config.avoid || []).forEach(function (id, i) { avoid[id] = i + 1 })
    return { state: state, r: r, used: {}, usedGen: {}, diff: DIFF[config.difficulty] || DIFF.standard, genShare: config.genShare === undefined ? 0.18 : config.genShare, blocks: [], count: 0, n: config.nMcq, perTopic: {}, seq: state.seq || 1,
      units: config.units || null, quota: null, style: config.style || 'mixed', classFirst: !!config.classFirst, avoid: avoid, noShared: false }
  }
  function tier(ctx, q) { var s = ctx.state.seen[q.id]; return !s || !s.n ? 0 : s.lastOk === false ? 1 : 2 }
  function addBlock(ctx, block) {
    ctx.blocks.push(block)
    block.items.forEach(function (it) { ctx.count++; ctx.perTopic[it.topic] = (ctx.perTopic[it.topic] || 0) + 1; if (!it.gen) ctx.used[it.id] = 1 })
  }
  function bankItem(ctx, q) {
    var s = ctx.state.seen[q.id], perm = [0, 1, 2, 3]
    if (s && s.n && !q.ordered) perm = shuffle(perm, ctx.r)
    return { id: q.id, topic: q.topic, unit: q.unit, perm: perm }
  }
  function genItem(ctx, def) {
    var seed = (ctx.seq++) * 7919 + Math.floor(ctx.r() * 7919), q = g.Gen.make(def.id, seed)
    ctx.usedGen[def.id] = (ctx.usedGen[def.id] || 0) + 1
    return { id: q.id, gen: def.id, seed: seed, topic: q.topic, unit: unitOf(q.topic), perm: [0, 1, 2, 3], q: q }
  }
  /** A set brings 2–3 questions at once. It fits when the questions that do not fill a still-needed topic can use spare slots. */
  function setFits(ctx, setId) {
    var ids = B.setQs[setId].filter(function (id) { return !ctx.used[id] }), gain = 0, tmp = {}, demand = 0, t
    if (ctx.units && ids.some(function (id) { return ctx.units.indexOf(B.q[id].unit) < 0 })) return false
    if (!ctx.quota) return ids.length <= ctx.n - ctx.count
    ids.forEach(function (id) { var tp = B.q[id].topic; if ((ctx.perTopic[tp] || 0) + (tmp[tp] || 0) < (ctx.quota[tp] || 0)) gain++; tmp[tp] = (tmp[tp] || 0) + 1 })
    for (t in ctx.quota) demand += Math.max(0, ctx.quota[t] - (ctx.perTopic[t] || 0))
    return ids.length - gain <= ctx.n - ctx.count - demand
  }
  /** One more block for a topic, or null. opts: { conv, noSet, noGen, preferGen, onlyGen, noAlso } */
  function pickBlock(ctx, topic, opts) {
    opts = opts || {}
    var r = ctx.r, pool = (B.byTopic[topic] || []).filter(function (q) { return !ctx.used[q.id] && (!opts.conv || q.conv) })
    if (ctx.style === 'ap') pool = pool.filter(function (q) { return q.style !== 'class' })
    if (opts.noSet) pool = pool.filter(function (q) { return !q.set })
    else pool = pool.filter(function (q) { return !q.set || (!(ctx.noShared && sharedList(q.set)) && setFits(ctx, q.set)) })
    var gl = gens(topic).filter(function (d) { return !opts.conv || d.conv })
    var freshGen = gl.filter(function (d) { return !ctx.usedGen[d.id] })
    // held: not answered yet, but drawn for the paper just before this one (config.avoid); they come after the other new questions.
    // An answered question in config.avoid stays in its tier and is passed over while the tier has another (see below).
    var tiers = [[], [], []], held = []
    pool.forEach(function (q) { var tr = tier(ctx, q); if (!tr && ctx.avoid[q.id]) held.push(q); else tiers[tr].push(q) })
    var useGen = false
    if (gl.length && !opts.noGen) {
      if (opts.onlyGen || !pool.length) useGen = true
      else if (opts.preferGen) useGen = r() < 0.75
      else if (!tiers[0].length) useGen = r() < 0.6
      else useGen = r() < ctx.genShare
    }
    if (useGen) { var d = (freshGen.length ? freshGen : gl)[Math.floor(r() * (freshGen.length ? freshGen.length : gl.length))]; return { items: [genItem(ctx, d)] } }
    if (opts.onlyGen) return null
    // Order of preference, as [questions, tier]: new, new but drawn for the paper just before, missed last time, answered right.
    var order = [[tiers[0], 0], [held, 0], [tiers[1], 1], [tiers[2], 2]]
    for (var k = 0; k < order.length; k++) {
      if (!order[k][0].length) continue
      var list = order[k][0], t = order[k][1]
      // seen before: not one drawn for the paper just before (config.avoid) while there is another
      if (t > 0) { var rest = list.filter(function (x) { return !ctx.avoid[x.id] }); if (rest.length) list = rest }
      // The class-style MCQ final takes an AP-style question only when no class-style one is as new (config.classFirst).
      if (ctx.classFirst) { var cls = list.filter(function (x) { return x.style === 'class' }); if (cls.length) list = cls }
      if (t > 0) { // seen before: prefer the ones seen longest ago
        list = list.slice().sort(function (a, b) { return (ctx.state.seen[a.id].last || 0) - (ctx.state.seen[b.id].last || 0) }).slice(0, Math.max(t === 1 ? 1 : 2, Math.ceil(list.length / 2)))
      }
      // A class-style test strongly prefers the questions written in the teacher's format.
      var q = weighted(list, function (x) { return (ctx.diff[x.difficulty] || 1) * (ctx.style === 'class' ? (x.style === 'class' ? 6 : 1) : 1) }, r)
      if (q.set) return { set: q.set, items: B.setQs[q.set].filter(function (id) { return !ctx.used[id] }).map(function (id) { return bankItem(ctx, B.q[id]) }) }
      return { items: [bankItem(ctx, q)] }
    }
    if (!opts.conv && !opts.noAlso) { // nothing left under this topic: a question from another topic that also exercises it
      var alt = (B.also[topic] || []).filter(function (q) { return !ctx.used[q.id] && !q.set && (!ctx.units || ctx.units.indexOf(q.unit) >= 0) })
      if (alt.length) return { items: [bankItem(ctx, alt[Math.floor(r() * alt.length)])] }
    }
    return null
  }

  /** How many questions each topic gets. Returns { topic: count }. */
  function quotas(config, state, r) {
    var allowed = B.topics.filter(function (t) { return config.units.indexOf(t.unit) >= 0 && (!config.topics || config.topics.indexOf(t.id) >= 0) })
    // Topics with nothing to ask (a unit whose questions are still being written) get no places, so their share goes to the others.
    var withQ = allowed.filter(function (t) { return hasContent(t.id, config.style) })
    if (withQ.length) allowed = withQ
    var stats = {}, q = {}, n = config.nMcq
    topicStats(state).forEach(function (s) { stats[s.id] = s })
    if (!allowed.length || !(n > 0)) return q // no multiple choice asked for (free response only)
    function score(t) { return need(stats[t.id]) + (HIGH_YIELD.indexOf(t.id) >= 0 ? 0.15 : 0) + r() * 0.25 }
    if (n >= allowed.length) {
      allowed.forEach(function (t) { q[t.id] = 1 })
      var extra = n - allowed.length
      if (extra > 0 && q['6.4']) { q['6.4']++; extra-- } // room for the specific heat unit-conversion questions
      var order = allowed.slice().sort(function (a, b) { return score(b) - score(a) })
      for (var i = 0; extra > 0; i++, extra--) q[order[i % order.length].id]++
      return q
    }
    // Fewer questions than topics: share them among the units by size, then take the neediest topics of each unit.
    var byUnit = {}
    allowed.forEach(function (t) { (byUnit[t.unit] = byUnit[t.unit] || []).push(t) })
    var us = Object.keys(byUnit), share = {}, given = 0
    us.forEach(function (u) { share[u] = Math.max(1, Math.floor(n * byUnit[u].length / allowed.length)); given += share[u] })
    var rest = us.slice().sort(function (a, b) { return (n * byUnit[b].length / allowed.length) % 1 - (n * byUnit[a].length / allowed.length) % 1 })
    for (var k = 0; given < n; k++, given++) share[rest[k % rest.length]]++
    for (k = 0; given > n; k++) { var u = rest[rest.length - 1 - (k % rest.length)]; if (share[u] > 1) { share[u]--; given-- } if (k > 50) break }
    us.forEach(function (u2) {
      var list = byUnit[u2].slice().sort(function (a, b) { return score(b) - score(a) })
      if (+u2 === 6 && n >= 10) { var i64 = list.findIndex(function (t) { return t.id === '6.4' }); if (i64 > 0) list.unshift(list.splice(i64, 1)[0]) }
      for (var j = 0; j < share[u2]; j++) { var t = list[j % list.length]; q[t.id] = (q[t.id] || 0) + 1 }
    })
    return q
  }

  function fillTopics(ctx, quota, config) {
    var topics = shuffle(Object.keys(quota), ctx.r), t
    ctx.quota = quota
    // The specific heat (6.4) unit-conversion guarantee: one generated with new numbers, one from the bank
    // (only into places the topic still has: a set placed before this call may have taken them, see fillUnits).
    function room64() { return (ctx.perTopic['6.4'] || 0) < quota['6.4'] }
    if (quota['6.4'] && config.conv !== false) {
      var b1 = room64() ? pickBlock(ctx, '6.4', { conv: true, onlyGen: true }) : null
      if (b1) { b1.keep = true; addBlock(ctx, b1) }
      if ((quota['6.4'] > 1 || !b1) && room64()) { var b2 = pickBlock(ctx, '6.4', { conv: true, noSet: true, noGen: true }); if (b2) { b2.keep = true; addBlock(ctx, b2) } }
    }
    topics.forEach(function (tp) {
      var guard = 0
      while ((ctx.perTopic[tp] || 0) < quota[tp] && guard++ < 6) {
        var b = pickBlock(ctx, tp)
        if (!b) break
        addBlock(ctx, b)
      }
    })
    // Top up (a topic ran out) or trim (more questions than asked for).
    var stats = {}, guard2 = 0
    topicStats(ctx.state).forEach(function (st) { stats[st.id] = st })
    while (ctx.count < ctx.n && guard2++ < 400) {
      var cand = shuffle(Object.keys(quota), ctx.r).sort(function (x, y) { return (ctx.perTopic[x] || 0) - (ctx.perTopic[y] || 0) || need(stats[y]) - need(stats[x]) })
      var added = false
      for (var i = 0; i < cand.length && !added; i++) { var blk = pickBlock(ctx, cand[i]); if (blk && blk.items.length <= ctx.n - ctx.count) { addBlock(ctx, blk); added = true } }
      if (!added) break
    }
    guard2 = 0
    while (ctx.count > ctx.n && guard2++ < 100) {
      var over = [], spare = []
      ctx.blocks.forEach(function (b, k) {
        if (b.set || b.keep || b.items.length !== 1) return
        t = b.items[0].topic
        if ((ctx.perTopic[t] || 0) > (quota[t] || 0)) over.push(k); else if ((ctx.perTopic[t] || 0) > 1) spare.push(k)
      })
      var from = over.length ? over : spare
      if (!from.length) break
      var gone = ctx.blocks.splice(from[Math.floor(ctx.r() * from.length)], 1)[0].items[0]
      ctx.count--; ctx.perTopic[gone.topic]--
    }
  }

  // ---------- a set number of questions from each unit (the class-style MCQ final) ----------
  /** The settings of a test that takes a set number of questions from each unit: config.unitMix = { unit: count }. Kind
      'classmcq' (the class-style MCQ final) defaults to CLASS_FINAL_MIX, class style with class-style questions before AP-style
      ones (classFirst), few generated questions and CLASS_FINAL_SHARED shared-answer-list sets. nMcq and units follow the mix. */
  function mixConfig(config) {
    var src = config.unitMix || (config.kind === 'ap' ? apUnitMix(config.nMcq || PRESETS.ap.nMcq) : CLASS_FINAL_MIX), mix = {}, n = 0
    B.units.forEach(function (u) { var k = Math.floor(+src[u.unit]); if (k > 0) { mix[u.unit] = k; n += k } })
    // The Full AP exam: AP-style questions only, no shared-answer-list sets (sharedSets 0), and a unit that runs short of
    // questions passes its places to the other units (fillShort) instead of leaving the paper short.
    var base = config.kind === 'classmcq' ? { style: 'class', genShare: 0.08, classFirst: true, sharedSets: CLASS_FINAL_SHARED }
      : config.kind === 'ap' ? { style: 'ap', sharedSets: 0, fillShort: true, frqUnits: allUnits() } : {}
    return Object.assign(base, config, { unitMix: mix, nMcq: n, units: Object.keys(mix).map(Number) })
  }
  /** The shared-answer-list sets of a paper (see sharedList): up to config.sharedSets, at most one per unit and only where the
      unit's number leaves room for the set and one more question. Sets not answered yet come first, then sets drawn for the paper
      just before (config.avoid), then the ones answered longest ago; among equals, the set answered the fewest times (answers
      are dated by the day, so papers taken on one day tie), then the unit with the most questions.
      Returns { unit: block }. */
  function planShared(ctx, config) {
    var out = {}, left = config.sharedSets || 0, mix = config.unitMix
    if (!(left > 0)) return out
    function unit(s) { return B.q[B.setQs[s][0]].unit }
    // 0: not answered and not drawn before; below 1: drawn for a paper just before but not answered (the one drawn longest ago
    // first); from 2: answered, by the day; from 1e6: answered and drawn for a paper just before.
    function age(s) {
      var a = 0, cap = (config.avoid || []).length + 1
      B.setQs[s].forEach(function (id) { var e = ctx.state.seen[id], av = ctx.avoid[id] || 0; a = Math.max(a, e && e.n ? (av ? 1e6 + av : 2 + (e.last || 0)) : av / cap) })
      return a
    }
    function times(s) { var n = 0; B.setQs[s].forEach(function (id) { var e = ctx.state.seen[id]; n += (e && e.n) || 0 }); return n }
    var cand = Object.keys(B.setQs).filter(function (s) {
      var qs = B.setQs[s].map(function (id) { return B.q[id] })
      return sharedList(s) && mix[qs[0].unit] > qs.length && qs.every(function (q) { return q.unit === qs[0].unit && (ctx.style !== 'ap' || q.style !== 'class') })
    })
    shuffle(cand, ctx.r).sort(function (a, b) { return age(a) - age(b) || times(a) - times(b) || mix[unit(b)] - mix[unit(a)] }).forEach(function (s) {
      if (left > 0 && !out[unit(s)]) { out[unit(s)] = { set: s, keep: true, items: B.setQs[s].map(function (id) { return bankItem(ctx, B.q[id]) }) }; left-- }
    })
    return out
  }
  /** Fills a test unit by unit: config.unitMix[unit] questions from each unit, spread over that unit's topics as in any other
      test (quotas, fillTopics), so sets stay whole and count toward their unit's number. The planned shared-answer-list sets
      (planShared) go in first and no other one is drawn. A question of such a set takes a place its topic was owed, or else a
      place of the topic with the most places (then the least need). Topic 6.4 always keeps one place, for the generated
      unit-conversion question that fillTopics guarantees, and gives a place up only when no other topic can. */
  function fillUnits(ctx, config, state, r) {
    var mix = config.unitMix, all = [], total = 0, stats = {}, shared = planShared(ctx, config), short = []
    topicStats(state).forEach(function (s) { stats[s.id] = s })
    ctx.noShared = config.sharedSets !== undefined
    config.units.forEach(function (u) {
      var quota = quotas(Object.assign({}, config, { units: [u], topics: null, nMcq: mix[u] }), state, r), have = {}
      ctx.blocks = []; ctx.count = 0; ctx.n = mix[u]; ctx.units = [u]
      if (shared[u]) {
        shared[u].items.forEach(function (it) { have[it.topic] = (have[it.topic] || 0) + 1 })
        Object.keys(have).forEach(function (tp) {
          for (var extra = have[tp] - (tp === '6.4' ? Math.max(0, (quota[tp] || 0) - 1) : quota[tp] || 0); extra > 0; extra--) {
            var give = Object.keys(quota).filter(function (t) { return quota[t] > (have[t] || 0) }).sort(function (a, b) { return (a === '6.4') - (b === '6.4') || quota[b] - quota[a] || need(stats[a]) - need(stats[b]) })[0]
            if (give && --quota[give] === 0) delete quota[give]
            quota[tp] = (quota[tp] || 0) + 1
          }
        })
        addBlock(ctx, shared[u])
      }
      fillTopics(ctx, quota, config)
      if (ctx.count < mix[u]) short.push({ unit: u, want: mix[u], got: ctx.count })
      all = all.concat(ctx.blocks); total += ctx.count
    })
    ctx.blocks = all; ctx.count = total; ctx.n = config.nMcq; ctx.units = config.units
    if (config.fillShort && short.length) {
      var before = ctx.count
      fillShort(ctx, config, state)
      ctx.fill = { short: short, filled: ctx.count - before }
    }
  }
  /** Tops up a test filled unit by unit (fillUnits) when some units had fewer questions than their number: the remaining places
      go one block at a time to the unit furthest below its share of the paper (by unitMix) that still has a question to give,
      each time to its topic with the fewest questions so far (then the greatest need). */
  function fillShort(ctx, config, state) {
    var mix = config.unitMix, per = {}, dead = {}, stats = {}, guard = 0
    topicStats(state).forEach(function (s) { stats[s.id] = s })
    config.units.forEach(function (u) { per[u] = 0 })
    ctx.blocks.forEach(function (b) { b.items.forEach(function (it) { per[it.unit] = (per[it.unit] || 0) + 1 }) })
    while (ctx.count < ctx.n && guard++ < 400) {
      var units = config.units.filter(function (u) { return !dead[u] }).sort(function (a, b) { return per[a] / mix[a] - per[b] / mix[b] || mix[b] - mix[a] })
      if (!units.length) break
      var u = units[0], blk = null
      var tps = shuffle(B.topics.filter(function (t) { return t.unit === u }).map(function (t) { return t.id }), ctx.r)
        .sort(function (x, y) { return (ctx.perTopic[x] || 0) - (ctx.perTopic[y] || 0) || need(stats[y]) - need(stats[x]) })
      for (var i = 0; i < tps.length && !blk; i++) { var b = pickBlock(ctx, tps[i]); if (b && b.items.length <= ctx.n - ctx.count) blk = b }
      if (!blk) { dead[u] = 1; continue }
      addBlock(ctx, blk)
      blk.items.forEach(function (it) { per[it.unit] = (per[it.unit] || 0) + 1 })
    }
  }

  function frqTries(state, id) { var s = state.frqSeen[id]; return s ? s.n || 0 : 0 }
  function frqLast(state, id) { var s = state.frqSeen[id]; return s ? s.last || 0 : 0 }
  /** Free-response questions in rotation order: least attempted first, then the one attempted longest ago. The list is shuffled
      first, so questions that tie come in a random (seeded) order. first(f) → number: a higher one ranks ahead of both. */
  function rankFrqs(list, state, r, first) {
    return shuffle(list, r).sort(function (a, b) {
      if (first) { var d = first(b) - first(a); if (d) return d }
      return frqTries(state, a.id) - frqTries(state, b.id) || frqLast(state, a.id) - frqLast(state, b.id)
    })
  }
  function pickFrqs(config, state, r) {
    var nLong = config.long || 0, nShort = config.short || 0, out = []
    if (config.frqIds) return config.frqIds.filter(function (id, i) { return B.frq[id] && config.frqIds.indexOf(id) === i }) // these exact questions, in this order
    if (!nLong && !nShort) return out
    function fresh(f) { return frqTries(state, f.id) }
    // AP-format finals and "AP exam style only" use AP-style free response; a class-style choice uses the teacher's style
    // (the Class-style FRQ final picks its own questions with pickClassFrqs and passes frqIds).
    var fstyle = config.frqStyle || (config.style === 'ap' || config.kind === 'full' || config.kind === 'half' || config.kind === 'ap' ? 'ap' : config.style === 'class' ? 'class' : null)
    function styleOk(f) { return fstyle === 'ap' ? f.style !== 'class' : fstyle === 'class' ? f.style === 'class' : true }
    var wantTopics = config.frqTopics || null
    function rank(list) {
      return rankFrqs(list, state, r, wantTopics ? function (f) { return f.topics.filter(function (t) { return wantTopics.indexOf(t) >= 0 }).length } : null)
    }
    var units = shuffle(config.frqUnits || config.units, r), usedUnits = {}
    // Units that have had the least free-response practice go first.
    units.sort(function (a, b) { return unitFrqCount(state, a) - unitFrqCount(state, b) })
    function take(kind, count) {
      var guard = 0
      while (count > 0 && guard++ < 40) {
        var us = units.filter(function (u) { return !usedUnits[u] })
        if (!us.length) { usedUnits = {}; us = units }
        var best = null
        us.forEach(function (u) {
          var c = rank((B.frqByUnit[u] || []).filter(function (f) { return f.kind === kind && styleOk(f) && out.indexOf(f.id) < 0 }))[0]
          if (c && (!best || fresh(c) < fresh(best))) best = c
        })
        if (!best) { // no question of this kind is left in the unused units: try any unit
          var anyUnit = [].concat.apply([], units.map(function (u) { return B.frqByUnit[u] || [] })).filter(function (f) { return f.kind === kind && out.indexOf(f.id) < 0 })
          best = rank(anyUnit.filter(styleOk))[0] || (fstyle === 'class' ? rank(anyUnit)[0] : null) // no class-style one left: any style
          if (!best) break
        }
        out.push(best.id); usedUnits[best.unit] = 1; count--
      }
    }
    take('long', nLong); take('short', nShort)
    return out.sort(function (a, b) { return B.frq[a].unit - B.frq[b].unit || (B.frq[a].kind === 'long' ? -1 : 1) })
  }
  function unitFrqCount(state, u) { var n = 0; (B.frqByUnit[u] || []).forEach(function (f) { if (state.frqSeen[f.id]) n += state.frqSeen[f.id].n }); return n }

  // ---------- the class-style FRQ final ----------
  /** The free-response questions of a class-style FRQ final (preset 'classfrq'), put together like the teacher's semester FRQ
      review. One question from each unit that has any, least practised units first: a class-style one ("style": "class",
      short before long), else that unit's AP-style one (short before long). The rest of the n places go to class-style
      questions first, long ones until there are opts.long, spread over the units. Never more than opts.maxLong long questions.
      Within each choice the least attempted question comes first, then the one attempted longest ago (rankFrqs), and an id
      in opts.avoid only when nothing else fits. Finally a seeded shuffle mixes the units (see mixUnits), since the teacher's
      packet is not grouped by unit. opts: { n (8), long (2), maxLong (3), units ([1–6]), avoid: [ids, e.g. the questions just
      drawn], pool: [free-response records to choose from instead of the bank's] } (units defaults to SEMESTER_UNITS: the teacher's
      semester final). Needs no DOM; deterministic for a given
      state, seed and options. Returns question ids in the order to ask them (fewer than n only when nothing else fits within maxLong). */
  function pickClassFrqs(state, seed, opts) {
    opts = opts || {}
    var r = rng(seed === undefined ? Date.now() : seed), n = opts.n > 0 ? opts.n : CLASS_FRQ.n
    var target = opts.long >= 0 ? opts.long : CLASS_FRQ.long, cap = opts.maxLong >= 0 ? opts.maxLong : CLASS_FRQ.maxLong
    var pool = opts.pool || Object.keys(B.frq).map(function (id) { return B.frq[id] })
    var units = opts.units || SEMESTER_UNITS, byUnit = {}, unitOfId = {}, avoid = {}
    pool.forEach(function (f) { if (units.indexOf(f.unit) >= 0) { (byUnit[f.unit] = byUnit[f.unit] || []).push(f); unitOfId[f.id] = f.unit } })
    ;(opts.avoid || []).forEach(function (id) { avoid[id] = 1 })
    var out = [], nLong = 0, perUnit = {}
    function isClass(f) { return f.style === 'class' }
    function isLong(f) { return f.kind === 'long' }
    function free(f) { return out.indexOf(f.id) < 0 && (!isLong(f) || nLong < cap) }
    function rank(list) { return rankFrqs(list, state, r, function (f) { return avoid[f.id] ? 0 : 1 }) }
    function add(f) { out.push(f.id); perUnit[f.unit] = (perUnit[f.unit] || 0) + 1; if (isLong(f)) nLong++ }
    function tried(u) { var k = 0; byUnit[u].forEach(function (f) { k += frqTries(state, f.id) }); return k }
    // one from each unit
    shuffle(Object.keys(byUnit).map(Number), r).sort(function (a, b) { return tried(a) - tried(b) }).forEach(function (u) {
      if (out.length >= n) return
      var left = byUnit[u].filter(free)
      var tiers = [[true, false], [true, true], [false, false], [false, true]]
      for (var t = 0; t < tiers.length; t++) {
        var list = left.filter(function (f) { return isClass(f) === tiers[t][0] && isLong(f) === tiers[t][1] })
        if (list.length) { add(rank(list)[0]); return }
      }
    })
    // the rest: class style first, then long or short (long while fewer than opts.long), then the units with fewest so far
    while (out.length < n) {
      var cand = []
      Object.keys(byUnit).forEach(function (u) { byUnit[u].forEach(function (f) { if (free(f)) cand.push(f) }) })
      if (!cand.length) break
      var wantLong = nLong < target
      add(rank(cand).sort(function (a, b) {
        return ((isClass(a) ? 0 : 1) - (isClass(b) ? 0 : 1)) || ((isLong(a) === wantLong ? 0 : 1) - (isLong(b) === wantLong ? 0 : 1)) || ((perUnit[a.unit] || 0) - (perUnit[b.unit] || 0))
      })[0])
    }
    return mixUnits(out, function (id) { return unitOfId[id] }, r)
  }
  /** A seeded shuffle of questions that mixes the units: no two questions from one unit side by side when that can be avoided,
      and (with three or more questions) not in unit order. unit(id) → the question's unit. */
  function mixUnits(ids, unit, r) {
    var best = ids.slice(), bestBad = Infinity
    for (var t = 0; t < 60 && bestBad > 0; t++) {
      var o = shuffle(ids, r), bad = 0, sorted = true
      for (var i = 1; i < o.length; i++) { if (unit(o[i]) === unit(o[i - 1])) bad++; if (unit(o[i]) < unit(o[i - 1])) sorted = false }
      if (o.length > 2 && sorted) bad += 0.5
      if (bad < bestBad) { best = o; bestBad = bad }
    }
    return best
  }

  /** Builds an exam. config: { kind, title, units, topics?, nMcq, long, short, difficulty, order, mode, timed, focus?, ids?, convDrill?, frqIds?, unitMix?, avoid? }
      units defaults to the course scope (courseUnits). Kind 'ap' (the Full AP exam) takes apUnitMix(nMcq) questions from each unit,
      AP style only, with no shared-answer-list sets; a unit that is short gives its places to the others (exam.fill says so).
      nMcq 0 (or missing) gives no multiple choice; frqIds picks exactly those free-response questions.
      unitMix { unit: count } takes exactly that many questions from each unit (see mixConfig; kind 'classmcq' has it by default).
      avoid: [bank ids drawn for the paper before]: one of them that has not been answered is drawn only after the other new questions. */
  function buildExam(config, state, seed) {
    if ((config.kind === 'classmcq' || config.kind === 'ap' || config.unitMix) && !config.ids) config = mixConfig(config)
    var r = rng(seed === undefined ? Date.now() : seed), ctx = makeCtx(state, config, r), quota
    // without units: the student's course scope (Units 1–6 unless the full course is chosen)
    config = Object.assign({ units: courseUnits(state), difficulty: 'standard', order: 'mixed', mode: 'exam', timed: true, long: 0, short: 0 }, config)
    // The AP-format finals leave out the teacher's shared-answer-list sets, a form the AP exam does not use.
    if (config.kind === 'full' || config.kind === 'half' || config.kind === 'ap') ctx.noShared = true
    if (config.ids) { // retry: these exact questions, with choices re-shuffled (a question from a set keeps its stimulus)
      config.ids.forEach(function (id) {
        var q = B.q[id]
        if (q) { var it = bankItem(ctx, q); if (!q.ordered) it.perm = shuffle([0, 1, 2, 3], r); if (q.set && B.sets[q.set]) it.set = q.set; addBlock(ctx, { items: [it] }) }
        else if (/^g\./.test(id) && g.Gen) { var def = g.Gen.get(id.split('.')[1]); if (def) addBlock(ctx, { items: [genItem(ctx, def)] }) } // a generated question comes back with new numbers
      })
      ctx.n = ctx.count
    } else if (config.convDrill) {
      var convTopics = ['6.4', '6.4', '6.4', '6.5', '6.6', '6.4', '3.4', '6.4', '3.7', '6.6', '6.4', '4.6', '3.12', '6.5', '6.4'], k = 0, guard = 0
      while (ctx.count < config.nMcq && guard++ < 80) {
        var b = pickBlock(ctx, convTopics[k++ % convTopics.length], { conv: true, preferGen: true, noSet: true })
        if (b) addBlock(ctx, b)
      }
    } else if (config.focus) {
      quota = config.focus
      ctx.n = config.nMcq = Object.keys(quota).reduce(function (t, key) { return t + quota[key] }, 0)
      ctx.genShare = 0.35
      fillTopics(ctx, quota, { conv: false })
    } else if (config.unitMix) {
      // Like the teacher's semester review: a set number of questions from each unit, mixed in the order of the paper.
      fillUnits(ctx, config, state, r)
    } else if (config.classUnit) {
      // Like a test from class: about two thirds on one unit, the rest review from the units before it.
      var cu = config.classUnit, before = allUnits().filter(function (u) { return u < cu }), n1 = before.length ? Math.round(config.nMcq * 2 / 3) : config.nMcq
      quota = quotas(Object.assign({}, config, { units: [cu], topics: null, nMcq: n1 }), state, r)
      if (config.nMcq - n1 > 0) { var q2 = quotas(Object.assign({}, config, { units: before, topics: null, nMcq: config.nMcq - n1 }), state, r); Object.keys(q2).forEach(function (t) { quota[t] = (quota[t] || 0) + q2[t] }) }
      ctx.units = before.concat([cu])
      fillTopics(ctx, quota, config)
    } else {
      quota = quotas(config, state, r)
      fillTopics(ctx, quota, config)
    }
    var blocks = ctx.blocks
    if (config.order === 'unit') blocks = blocks.slice().sort(function (a, b) { return a.items[0].unit - b.items[0].unit || parseFloat(a.items[0].topic.split('.')[1]) - parseFloat(b.items[0].topic.split('.')[1]) })
    else if (!config.ids) blocks = shuffle(blocks, r)
    var items = []
    blocks.forEach(function (b) { b.items.forEach(function (it) { if (b.set) it.set = b.set; items.push(it) }) })
    var frqs = pickFrqs(config, state, r), nLong = 0, nShort = 0
    frqs.forEach(function (id) { if (B.frq[id].kind === 'long') nLong++; else nShort++ })
    return {
      kind: config.kind || 'custom', title: config.title || 'Practice exam', mode: config.mode, timed: !!config.timed, order: config.order,
      items: items, frqs: frqs, seq: ctx.seq,
      minutes: { mcq: Math.ceil(items.length * 1.5), frq: nLong * 23 + nShort * 9 },
      branch: config.branch || null,
      // a Full AP exam whose units did not all have enough questions: { short: [{ unit, want, got }], filled (places given to other units) }
      fill: ctx.fill || null
    }
  }

  // ---------- scoring ----------
  function question(item) { return item.q || B.q[item.id] || null }
  /** The 0-based displayed position of the correct choice for an exam item. */
  function keyPos(item) { var q = question(item); return item.perm.indexOf(q.answer) }
  function tally(map, key, ok) { var e = map[key] || (map[key] = { n: 0, c: 0 }); e.n++; if (ok) e.c++ }
  function frqMax(f) { return f.points }
  /** session: { items, frqs, answers:{i: pos}, times:{i: secs}, frqScore:{id:{label:[bool…]}} } */
  function score(session) {
    var res = { mcq: { n: session.items.length, correct: 0, blank: 0 }, per: [], byUnit: {}, byTopic: {}, bySkill: {}, byDiff: {}, frq: { max: 0, pts: 0, scored: 0, n: session.frqs.length, per: {} }, secs: 0 }
    session.items.forEach(function (it, i) {
      var q = question(it), a = session.answers[i], blank = a === undefined || a === null, ok = !blank && it.perm[a] === q.answer, secs = (session.times && session.times[i]) || 0
      res.per.push({ ok: ok, blank: blank, chosen: blank ? null : it.perm[a], secs: secs })
      if (ok) res.mcq.correct++
      if (blank) res.mcq.blank++
      res.secs += secs
      tally(res.byUnit, it.unit, ok); tally(res.byTopic, it.topic, ok); tally(res.bySkill, q.skill, ok); tally(res.byDiff, q.difficulty, ok)
    })
    session.frqs.forEach(function (id) {
      var f = B.frq[id], fr = frqPoints(f, (session.frqScore || {})[id])
      res.frq.per[id] = fr
      res.frq.max += fr.max
      if (fr.scored) { res.frq.pts += fr.pts; res.frq.scored++ }
    })
    res.mcq.pct = res.mcq.n ? res.mcq.correct / res.mcq.n : null
    var scoredMax = 0
    session.frqs.forEach(function (id) { if (res.frq.per[id].scored) scoredMax += res.frq.per[id].max })
    res.frq.scoredMax = scoredMax
    res.frq.pct = scoredMax ? res.frq.pts / scoredMax : null
    // The AP exam weights the two sections equally.
    res.pct = res.mcq.pct !== null && res.frq.pct !== null ? (res.mcq.pct + res.frq.pct) / 2 : res.mcq.pct !== null ? res.mcq.pct : res.frq.pct
    res.ap = apBand(res.pct)
    return res
  }
  /** A rough AP-scale reading of a composite percentage (cut scores differ every year). */
  function apBand(p) { if (p === null || p === undefined) return null; return p >= 0.72 ? 5 : p >= 0.58 ? 4 : p >= 0.42 ? 3 : p >= 0.27 ? 2 : 1 }
  /** Points for one free-response question from its rubric marks { label: [bool per rubric line] }.
      Returns { pts, max, scored (every part has marks), parts: { label: { pts, max, topic } }, perPart: [pts in part order], unit }. */
  function frqPoints(f, marks) {
    var parts = {}, perPart = [], pts = 0, done = !!marks && f.parts.every(function (p) { return Array.isArray(marks[p.label]) })
    f.parts.forEach(function (p) {
      var m = (marks && marks[p.label]) || [], got = 0
      p.rubric.forEach(function (rb, k) { if (m[k]) got += rb.pts })
      parts[p.label] = { pts: got, max: p.points, topic: p.topic }
      perPart.push(got)
      pts += got
    })
    return { pts: pts, max: frqMax(f), scored: done, parts: parts, perPart: perPart, unit: f.unit }
  }

  // ---------- recording (shared by tests and the practice tabs) ----------
  /** The course tracker's own answer counts in a topic record (site/track.js reads them; nothing else does). The older fields
      a, c and recent count a question left blank in a timed test as a miss, which is right for "what to work on" but says nothing
      about what the student knows, so the tracker keeps its own: tn (answers given, blanks left out; a scored free-response part
      counts as one answer), tc (of those, right: a part right when it earned every point), tk (the latest up to 8, 1 right,
      0 wrong, 0.5 a part with some points) and at (ms of the latest answer). A record saved before these existed starts them from
      a, c and recent (blanks in those cannot be told apart any more). */
  function trackInit(ts) {
    if (Array.isArray(ts.tk)) return ts
    ts.tk = Array.isArray(ts.recent) ? ts.recent.slice(-8) : []
    ts.tn = Math.max(ts.a || 0, ts.tk.length)
    ts.tc = Math.min(ts.tn, ts.c || 0)
    return ts
  }
  function trackAnswer(ts, v, now) {
    trackInit(ts)
    ts.tn++; if (v === 1) ts.tc++
    ts.tk.push(v); if (ts.tk.length > 8) ts.tk.shift()
    if (now) ts.at = now
  }
  /** One multiple-choice answer into state.seen and the topic statistics. Returns the seen key.
      orig: the chosen choice as an index into the question's own choices (perm-independent), or null/-1 for blank or "show me".
      A bank question answered wrong keeps it as seen[id].la (-1 = blank) until it is answered right, so a results page can say
      which wrong answer was chosen and why it is wrong (question(…).rationales[la]).
      blank: the question was left unanswered in a timed test (it still counts as a miss in a, c and recent, but not for the
      tracker, see trackInit); now: ms of the answer (for the tracker's "last seen"). */
  function recordAnswer(state, it, ok, day, orig, blank, now) {
    var key = it.gen ? 'g.' + it.gen : it.id, s = state.seen[key] || (state.seen[key] = { n: 0, c: 0 })
    s.n++; if (ok) s.c++; s.last = day; s.lastOk = ok
    if (!it.gen) { if (ok) delete s.la; else s.la = typeof orig === 'number' && orig >= 0 ? orig : -1 }
    var ts = state.topics[it.topic] || (state.topics[it.topic] = { a: 0, c: 0, recent: [] })
    if (!Array.isArray(ts.recent)) ts.recent = []
    trackInit(ts) // before a and recent change, so an older record starts its tracker counts from what came before
    ts.a++; if (ok) ts.c++; else ts.lastMiss = day
    ts.last = day
    ts.recent.push(ok ? 1 : 0); if (ts.recent.length > 8) ts.recent.shift()
    if (!blank) trackAnswer(ts, ok ? 1 : 0, now || day * DAY)
    return key
  }
  /** A free-response question was attempted. */
  function markFrqSeen(state, id, day) { var s = state.frqSeen[id] || (state.frqSeen[id] = { n: 0 }); s.n++; s.last = day; return s }
  /** Folds the points of one scored free-response question (fr from frqPoints) into frqSeen and the topic statistics. */
  function foldFrqScore(state, id, fr, day, now) {
    var s = state.frqSeen[id] || (state.frqSeen[id] = { n: 1 })
    s.pts = fr.pts; s.max = fr.max
    Object.keys(fr.parts).forEach(function (label) {
      var p = fr.parts[label], ts = state.topics[p.topic] || (state.topics[p.topic] = { a: 0, c: 0, recent: [] })
      if (!Array.isArray(ts.recent)) ts.recent = []
      trackAnswer(ts, p.pts === p.max ? 1 : p.pts > 0 ? 0.5 : 0, now || day * DAY)
      ts.fa = (ts.fa || 0) + p.max; ts.fc = (ts.fc || 0) + p.pts
      // A free-response part counts toward mastery like one question: right when it earned every point.
      ts.recent.push(p.pts === p.max ? 1 : p.pts > 0 ? 0.5 : 0); if (ts.recent.length > 8) ts.recent.shift()
      if (p.pts < p.max) ts.lastMiss = day
      ts.last = day
    })
  }
  var FRQ_LOG_CAP = 10
  /** Appends a scored attempt to state.frqLog[id] (newest last, at most 10). att: the test attempt id when it came from a test. */
  function logFrq(state, id, fr, now, att) {
    var log = state.frqLog || (state.frqLog = {}), list = log[id] || (log[id] = [])
    var e = { at: now, pts: fr.pts, max: fr.max, perPart: fr.perPart.slice() }
    if (att) e.att = att
    list.push(e)
    if (list.length > FRQ_LOG_CAP) list.splice(0, list.length - FRQ_LOG_CAP)
    return e
  }
  /** Records one multiple-choice answer given outside a test (a practice tab): state.seen and the topic statistics change
      exactly as for a test answer, but no history entry is added and the test in progress is not touched.
      pos: the displayed choice (0–3), -1 for "show me the answer" (counts as a miss), null/undefined for not answered (nothing recorded).
      ok: optional; worked out from the item when omitted. Returns { key, ok, topic, secs } or null. */
  function recordOne(state, item, pos, ok, secs, now) {
    if (pos === undefined || pos === null || !item) return null
    var q = question(item)
    if (!q) return null
    if (ok === undefined || ok === null) ok = pos >= 0 && item.perm[pos] === q.answer
    now = now || Date.now()
    var key = recordAnswer(state, item, !!ok, Math.floor(now / DAY), pos >= 0 ? item.perm[pos] : -1, false, now)
    return { key: key, ok: !!ok, topic: item.topic, secs: secs || 0 }
  }
  /** Records a free-response question done outside a test (the FRQ tab), the same way a test does: frqSeen (n, last, pts,
      max), the topic statistics of each part, and one entry in state.frqLog[id]. No history entry.
      marks: { label: [bool per rubric line] } (a part without marks counts 0), or null to record an attempt that was not scored.
      Returns { entry (the log entry, or null), fr (see frqPoints) } or null for an unknown id. */
  function recordFrq(state, id, marks, now) {
    var f = B.frq[id]
    if (!f) return null
    now = now || Date.now()
    var day = Math.floor(now / DAY)
    markFrqSeen(state, id, day)
    if (!marks) return { entry: null, fr: null }
    var full = {}
    f.parts.forEach(function (p) { full[p.label] = p.rubric.map(function (r, k) { return !!(marks[p.label] && marks[p.label][k]) }) })
    var fr = frqPoints(f, full)
    foldFrqScore(state, id, fr, day, now)
    return { entry: logFrq(state, id, fr, now), fr: fr }
  }

  /** Folds a finished session into the long-term record. Returns the history entry. Its units list is [unit, right, asked,
      left blank] per unit (the blank count was added for the course tracker; older entries have three numbers). */
  function record(state, session, res, now) {
    now = now || Date.now()
    var day = Math.floor(now / DAY), blanks = {}
    session.items.forEach(function (it, i) {
      var p = res.per[i]
      if (p.blank) blanks[it.unit] = (blanks[it.unit] || 0) + 1
      if (p.blank && session.mode !== 'exam') return // an unanswered study question was simply not attempted
      recordAnswer(state, it, p.ok, day, p.chosen, p.blank, now)
    })
    session.frqs.forEach(function (id) { markFrqSeen(state, id, day) })
    foldFrq(state, session, res, now)
    state.seq = Math.max(state.seq || 1, session.seq || 1) + 1
    var entry = { id: session.id, at: now, kind: session.kind, title: session.title, mode: session.mode, n: res.mcq.n, c: res.mcq.correct, fp: res.frq.pts, fm: res.frq.scoredMax, fn: res.frq.n, pct: res.pct, ap: res.ap, secs: res.secs,
      units: Object.keys(res.byUnit).map(function (u) { return [+u, res.byUnit[u].c, res.byUnit[u].n, blanks[u] || 0] }) }
    state.history.push(entry)
    if (state.history.length > 150) state.history.splice(0, state.history.length - 150)
    return entry
  }

  /** Adds the free-response points that have been scored since the last call (scores can be entered later from the
      results page) and refreshes the history entry of this attempt. */
  function foldFrq(state, session, res, now) {
    now = now || Date.now()
    var day = Math.floor(now / DAY)
    session.frqFolded = session.frqFolded || {}
    session.frqs.forEach(function (id) {
      var fr = res.frq.per[id]
      if (!state.frqSeen[id]) state.frqSeen[id] = { n: 1 }
      if (!fr.scored || session.frqFolded[id]) return
      session.frqFolded[id] = true
      foldFrqScore(state, id, fr, day, now)
      logFrq(state, id, fr, now, session.id) // the per-question attempt log also shows free response scored in a test
    })
    state.history.forEach(function (e) { if (e.id === session.id) { e.fp = res.frq.pts; e.fm = res.frq.scoredMax; e.pct = res.pct; e.ap = res.ap } })
  }

  // ---------- analysis and follow-up quizzes ----------
  function analyze(state, res) {
    var stats = topicStats(state), missedNow = {}
    if (res) Object.keys(res.byTopic).forEach(function (t) { var e = res.byTopic[t]; if (e.c < e.n) missedNow[t] = e.n - e.c })
    if (res) Object.keys(res.frq.per).forEach(function (id) { var fr = res.frq.per[id]; if (fr.scored) Object.keys(fr.parts).forEach(function (l) { var p = fr.parts[l]; if (p.pts < p.max) missedNow[p.topic] = (missedNow[p.topic] || 0) + 0.5 }) })
    stats.forEach(function (s) { s.missedNow = missedNow[s.id] || 0; s.priority = need(s) + (s.missedNow ? 0.35 + 0.1 * Math.min(2, s.missedNow) : 0) + (HIGH_YIELD.indexOf(s.id) >= 0 ? 0.05 : 0) })
    var weak = stats.filter(function (s) { return s.missedNow > 0 || s.level === 'weak' || (s.level === 'shaky' && s.a > 0) }).sort(function (a, b) { return b.priority - a.priority })
    var units = B.units.map(function (u) {
      var list = stats.filter(function (s) { return s.unit === u.unit }), tried = list.filter(function (s) { return s.m !== null }), a = 0, c = 0
      list.forEach(function (s) { a += s.a; c += s.c })
      return { unit: u.unit, name: u.name, a: a, c: c, pct: a ? c / a : null, mastery: tried.length ? tried.reduce(function (t, s) { return t + s.m }, 0) / tried.length : null, covered: tried.length, topics: list.length, weak: list.filter(function (s) { return weak.indexOf(s) >= 0 }).length }
    })
    return { topics: stats, weak: weak, units: units, untried: stats.filter(function (s) { return s.m === null }) }
  }
  function names(list, k) { return list.slice(0, k).map(function (s) { return s.name }).join(', ') + (list.length > k ? ', and more' : '') }
  /** Follow-up quizzes that branch out from the weak topics into the topics connected to them. */
  function recommend(state, res) {
    var an = analyze(state, res), out = [], byId = {}
    an.topics.forEach(function (s) { byId[s.id] = s })
    function focusFor(list, perTopic, branchMax) {
      var focus = {}, branch = []
      list.forEach(function (s, i) { focus[s.id] = perTopic + (i < 2 && (s.missedNow >= 2 || s.level === 'weak') ? 1 : 0) })
      // Branch out: the topics each weak topic builds on or feeds into, weakest first.
      var rel = {}
      list.forEach(function (s) { s.related.forEach(function (t) { if (!focus[t] && byId[t]) rel[t] = (rel[t] || 0) + 1 }) })
      Object.keys(rel).sort(function (a, b) { return rel[b] - rel[a] || need(byId[b]) - need(byId[a]) }).slice(0, branchMax).forEach(function (t) { focus[t] = 1; branch.push(t) })
      return { focus: focus, branch: branch }
    }
    function frqTopicsOf(list) { return list.map(function (s) { return s.id }) }
    if (an.weak.length) {
      var top = an.weak.slice(0, 4), f = focusFor(top, 2, 3)
      out.push({ key: 'fix', title: 'Fix-it quiz', detail: names(top, 3), why: 'New questions on the ' + (top.length === 1 ? 'topic' : top.length + ' topics') + ' that cost you the most points, plus the topics they connect to.',
        config: { kind: 'followup', title: 'Fix-it quiz', focus: f.focus, branch: f.branch, short: 1, long: 0, frqTopics: frqTopicsOf(top), frqUnits: uniq(top.map(function (s) { return s.unit })), mode: 'study', timed: false } })
      var perUnit = {}
      an.weak.forEach(function (s) { (perUnit[s.unit] = perUnit[s.unit] || []).push(s) })
      Object.keys(perUnit).sort(function (a, b) { return perUnit[b].length - perUnit[a].length || sum(perUnit[b]) - sum(perUnit[a]) }).slice(0, 3).forEach(function (u) {
        var list = perUnit[u].slice(0, 4)
        if (list.length < 2 && an.weak.length > 3) return
        var f2 = focusFor(list, 2, 3), unit = B.units.filter(function (x) { return x.unit === +u })[0]
        out.push({ key: 'unit' + u, title: 'Unit ' + u + ' deep dive', detail: names(list, 3), why: unit.name + ': the weak spots in this unit and the ideas they depend on, with one free-response question.',
          config: { kind: 'followup', title: 'Unit ' + u + ' deep dive', focus: f2.focus, branch: f2.branch, short: 1, long: 0, frqTopics: frqTopicsOf(list), frqUnits: [+u], mode: 'study', timed: false } })
      })
    }
    var missedIds = Object.keys(state.seen).filter(function (id) { return state.seen[id].lastOk === false && (B.q[id] || /^g\./.test(id)) })
    if (missedIds.length >= 3) out.push({ key: 'retry', title: 'Second chance', detail: missedIds.length + ' questions you missed', why: 'The questions you got wrong, with the choices in a new order (and new numbers where the question is generated). Getting them right now is what makes the fix stick.',
      config: { kind: 'retry', title: 'Second chance', ids: shuffle(missedIds, rng(missedIds.length * 31 + (state.seq || 1))).slice(0, 20), mode: 'study', timed: false } })
    // untried topics in the course scope that have something to ask (Units 7–9 may still be empty)
    var cu = courseUnits(state), gaps = an.untried.filter(function (s) { return cu.indexOf(s.unit) >= 0 && hasContent(s.id) })
    if (gaps.length && an.untried.length < B.topics.length) {
      var un = gaps.slice(0, 12), fq = {}
      un.forEach(function (s) { fq[s.id] = 1 })
      out.push({ key: 'gaps', title: 'Topics you have not seen yet', detail: names(un, 3), why: 'One question on each topic that has not come up in your practice so far.', config: { kind: 'followup', title: 'Untested topics', focus: fq, mode: 'study', timed: false } })
    }
    out.push({ key: 'conv', title: 'Specific heat and unit-conversion drill', detail: 'kg ↔ g, J ↔ kJ, cal ↔ J, per gram ↔ per mole', why: 'Ten calculation questions with new numbers every time, built around the unit conversions that most often cost points in thermochemistry.',
      config: { kind: 'followup', title: 'Unit-conversion drill', convDrill: true, nMcq: 10, mode: 'study', timed: false } })
    return { analysis: an, quizzes: out }
  }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i }) }
  function sum(list) { return list.reduce(function (t, s) { return t + s.priority }, 0) }

  // ---------- topic status for the practice tabs ----------
  /** The topic of a state.seen key: a bank id, or 'g.<generator>' (also accepts 'g.<generator>.<seed>'). */
  function seenTopic(key) {
    if (B.q[key]) return B.q[key].topic
    var m = /^g\.([^.]+)/.exec(String(key))
    if (m && g.Gen) { var d = g.Gen.get(m[1]); return d ? d.topic : null }
    return null
  }
  /** The state.seen key of a question id: 'g.<gen>.<seed>' → 'g.<gen>'; a bank id stays as it is. */
  function seenKey(id) { var m = /^g\.([^.]+)/.exec(String(id)); return m ? 'g.' + m[1] : String(id) }
  /** Per topic, each question counted once by its latest answer: { topic: { n, ok, miss: [seen keys answered wrong last time] } } */
  function latestByTopic(state) {
    var out = {}
    Object.keys(state.seen).forEach(function (k) {
      var s = state.seen[k], t
      if (!s || !s.n || !(t = seenTopic(k))) return
      var r = out[t] || (out[t] = { n: 0, ok: 0, miss: [] })
      r.n++
      if (s.lastOk) r.ok++; else r.miss.push(k)
    })
    return out
  }
  var STATUS = { strong: { label: 'Strong', cls: 'chip-good' }, solid: { label: 'Mostly solid', cls: 'chip-good' }, shaky: { label: 'Shaky', cls: 'chip-warn' },
    needs: { label: 'Needs work', cls: 'chip-bad' }, few: { label: 'Not enough answers yet', cls: '' } }
  /** 100% Strong, 80%+ Mostly solid, 50%+ Shaky, below Needs work; under 2 answers: not enough answers yet. */
  function statusOf(n, ok) { if (!(n >= 2)) return 'few'; var p = ok / n; return p === 1 ? 'strong' : p >= 0.8 ? 'solid' : p >= 0.5 ? 'shaky' : 'needs' }
  /** One row per topic in course order: topicStats fields plus n (questions answered), ok (right on the latest try), pct (or null),
      miss (seen keys whose latest answer was wrong), status ('strong'|'solid'|'shaky'|'needs'|'few'), label and cls (chip class). */
  function topicLevels(state) {
    var lat = latestByTopic(state)
    return topicStats(state).map(function (st) {
      var l = lat[st.id] || { n: 0, ok: 0, miss: [] }, k = statusOf(l.n, l.ok)
      st.n = l.n; st.ok = l.ok; st.pct = l.n ? l.ok / l.n : null; st.miss = l.miss; st.status = k; st.label = STATUS[k].label; st.cls = STATUS[k].cls
      return st
    })
  }

  // ---------- one question at a time (practice outside a test) ----------
  /** Rebuilds an item from a stored id: a bank id, 'g.<gen>.<seed>' (the same numbers again) or 'g.<gen>' (new numbers; advances
      state.seq). opts: { perm: [saved order], shuffle: true (new order for a bank question) }. Returns null when the id no longer exists. */
  function itemFor(id, state, opts) {
    opts = opts || {}
    var q = B.q[id], perm = [0, 1, 2, 3]
    if (opts.perm && opts.perm.length === 4 && opts.perm.slice().sort().join('') === '0123') perm = opts.perm.slice()
    if (q) {
      if (!opts.perm && opts.shuffle && !q.ordered) perm = shuffle(perm, rng((Date.now() ^ (Math.random() * 4294967296)) >>> 0))
      var it = { id: q.id, topic: q.topic, unit: q.unit, perm: perm }
      if (q.set && B.sets[q.set]) it.set = q.set
      return it
    }
    var m = /^g\.([^.]+)(?:\.(\d+))?$/.exec(String(id))
    if (!m || !g.Gen || !g.Gen.get(m[1])) return null
    var seed = m[2] !== undefined ? +m[2] : (state.seq = (state.seq || 1) + 1) * 7919 + Math.floor(Math.random() * 7919)
    var gq = g.Gen.make(m[1], seed)
    return { id: gq.id, gen: m[1], seed: seed, topic: gq.topic, unit: unitOf(gq.topic), perm: perm, q: gq }
  }
  /** A compact copy of an item for saving ({ id, perm } plus set, repeat, focus when present); unpackItem rebuilds it. */
  function packItem(it) { var p = { id: it.id, perm: it.perm.slice() }; ['set', 'repeat', 'focus'].forEach(function (k) { if (it[k]) p[k] = it[k] }); return p }
  function unpackItem(p, state) {
    if (!p || !p.id) return null
    var it = itemFor(p.id, state, { perm: p.perm })
    if (it) { if (p.repeat) it.repeat = p.repeat; if (p.focus) it.focus = p.focus }
    return it
  }
  /** One question for practice outside a test, in the same shape as a test item (renderQuestion and renderExplain take it).
      opts: { topic (default: the topic that needs it most), level (1–3 target difficulty, default 2), exclude: [ids shown recently,
      oldest first; 'g.<gen>.<seed>' or 'g.<gen>' also keeps that generator out], preferUnseen (default true), allowGen (default true),
      allowSets (default false: standalone questions only), genShare (default 0.25), style ('ap' leaves out class-style questions), seed }.
      Never returns an excluded question while another exists; when everything is excluded, the one excluded longest ago comes back.
      A set question has item.set; Engine.bank().sets[item.set] is its shared stimulus, which renderQuestion draws by itself.
      A question borrowed from another topic that also tests this one has item.focus = the topic asked for.
      Uses state.seq for generator seeds and advances it, so save the state afterwards. Returns null only when nothing fits. */
  function pickOne(state, opts) {
    opts = opts || {}
    var r = rng(opts.seed !== undefined ? opts.seed : (Math.random() * 4294967296) >>> 0)
    var topic = opts.topic
    if (!topic || !B.topic[topic]) { // the topic that needs it most among those with questions, with a little randomness
      var ranked0 = topicStats(state).filter(function (s) { return hasContent(s.id, opts.style) }).map(function (s) { return { id: s.id, k: need(s) + r() * 0.3 } }).sort(function (a, b) { return b.k - a.k })
      if (!ranked0.length) return null
      topic = ranked0[0].id
    }
    var level = opts.level >= 1 && opts.level <= 3 ? opts.level : 2, preferUnseen = opts.preferUnseen !== false
    var ex = {}, exGen = {}
    ;(opts.exclude || []).forEach(function (id, i) { ex[id] = i + 1; var m = /^g\.([^.]+)/.exec(String(id)); if (m) exGen[m[1]] = Math.max(exGen[m[1]] || 0, i + 1) })
    function bankScore(q) {
      var s = state.seen[q.id], tierN = !preferUnseen ? 0 : !s || !s.n ? 0 : s.lastOk === false ? 1 : 2
      return (ex[q.id] ? 1e4 + ex[q.id] * 1000 : 0) + tierN * 100 + Math.abs((q.difficulty || 2) - level) * 10 + r() * 5
    }
    var pool = (B.byTopic[topic] || []).filter(function (q) { return (opts.allowSets || !q.set) && (opts.style !== 'ap' || q.style !== 'class') })
    var ranked = pool.map(function (q) { return { q: q, s: bankScore(q) } }).sort(function (a, b) { return a.s - b.s })
    var best = ranked[0] || null
    var gl = opts.allowGen === false || !g.Gen ? [] : gens(topic)
    if (gl.length) {
      var freshBank = best && best.s < 100 // an unseen, not excluded bank question is available
      var useGen = !best || best.s >= 1000 || !freshBank || r() < (opts.genShare === undefined ? 0.25 : opts.genShare)
      if (useGen) {
        var gr = gl.map(function (d) { var s = state.seen['g.' + d.id]; return { d: d, s: (exGen[d.id] ? 1e4 + exGen[d.id] * 1000 : 0) + (s ? Math.min(5, s.n) * 20 : 0) + Math.abs((d.difficulty || 2) - level) * 10 + r() * 5 } }).sort(function (a, b) { return a.s - b.s })
        // a generator that was shown just now only wins over a bank question that was also shown just now
        if (!best || gr[0].s < 1000 || best.s >= 1000) {
          var d = gr[0].d, seed = (state.seq = (state.seq || 1) + 1) * 7919 + Math.floor(r() * 7919), gq = g.Gen.make(d.id, seed)
          return { id: gq.id, gen: d.id, seed: seed, topic: gq.topic, unit: unitOf(gq.topic), perm: [0, 1, 2, 3], q: gq }
        }
      }
    }
    if ((!best || best.s >= 1000) && opts.allowAlso !== false) { // nothing new under this topic: a question from another topic that also tests it
      var alt = (B.also[topic] || []).filter(function (q) { return !q.set && !ex[q.id] && (opts.style !== 'ap' || q.style !== 'class') })
      if (alt.length) {
        var a = alt.map(function (q) { return { q: q, s: bankScore(q) } }).sort(function (x, y) { return x.s - y.s })[0]
        var ai = bankItem({ state: state, r: r }, a.q)
        ai.focus = topic
        return ai
      }
    }
    if (!best) return null
    var it = bankItem({ state: state, r: r }, best.q)
    if (best.q.set) it.set = best.q.set
    return it
  }

  // ---------- adaptive practice: per-topic streaks, levels and a queue of missed questions ----------
  var ADAPT = { need: 3, missCap: 40, idsCap: 8 }
  /** state.adaptive: { v, n (answers given in the tab, the clock for dueAt), ok (right), scope (last scope), wk (sticky weak list),
      tp: { topic: { streak, level 1–3, lastAsked (n when last asked, -1 never), mastered, askedIds [recent ids, ≤8], n, c, best } },
      miss: [{ id (bank id, 'g.<gen>.<seed>' or 'g.<gen>'), topic, dueAt (n), stage 0|1, src? ('t' = missed outside the tab) }] (≤40) }.
      Other keys a tab adds inside state.adaptive are kept as they are. */
  function emptyAdaptive() { return { v: 1, n: 0, ok: 0, scope: 'all', tp: {}, miss: [] } }
  function int(x, d) { x = Math.floor(+x); return isFinite(x) ? x : d }
  /** Repairs a saved adaptive record (old or damaged saves). Needs no bank, so it can run before the bank loads. */
  function normalizeAdaptive(a) {
    if (!a || typeof a !== 'object' || Array.isArray(a)) a = emptyAdaptive()
    a.v = 1
    a.n = Math.max(0, int(a.n, 0)); a.ok = Math.max(0, Math.min(a.n, int(a.ok, 0)))
    if (typeof a.scope !== 'string' || !a.scope) a.scope = 'all'
    if (a.wk !== undefined && !Array.isArray(a.wk)) delete a.wk
    if (Array.isArray(a.wk)) a.wk = a.wk.filter(function (t) { return typeof t === 'string' }).slice(0, 80)
    if (!a.tp || typeof a.tp !== 'object' || Array.isArray(a.tp)) a.tp = {}
    Object.keys(a.tp).forEach(function (t) {
      var r = a.tp[t]
      if (!r || typeof r !== 'object') { delete a.tp[t]; return }
      r.streak = Math.max(0, int(r.streak, 0)); r.level = Math.max(1, Math.min(3, int(r.level, 1))); r.lastAsked = int(r.lastAsked, -1)
      r.mastered = !!r.mastered; r.n = Math.max(0, int(r.n, 0)); r.c = Math.max(0, Math.min(r.n, int(r.c, 0))); r.best = Math.max(r.streak, int(r.best, 0))
      r.askedIds = Array.isArray(r.askedIds) ? r.askedIds.filter(function (x) { return typeof x === 'string' }).slice(-ADAPT.idsCap) : []
    })
    a.miss = (Array.isArray(a.miss) ? a.miss : []).filter(function (e) { return e && typeof e.id === 'string' && typeof e.topic === 'string' }).map(function (e) {
      var o = { id: e.id, topic: e.topic, dueAt: int(e.dueAt, 0), stage: e.stage >= 1 ? 1 : 0 }
      if (e.src === 't') o.src = 't'
      return o
    }).slice(-ADAPT.missCap)
    return a
  }
  function adaptState(state) { return state.adaptive && state.adaptive.tp ? state.adaptive : (state.adaptive = normalizeAdaptive(state.adaptive)) }
  /** The adaptive record of a topic, created on first use. The starting level is 2 when the student already has 3+ answers there
      with 80%+ right on the latest try, otherwise 1. */
  function adaptTopic(state, t) {
    var A = adaptState(state), rec = A.tp[t]
    if (!rec) {
      var l = latestByTopic(state)[t]
      rec = A.tp[t] = { streak: 0, level: l && l.n >= 3 && l.ok / l.n >= 0.8 ? 2 : 1, lastAsked: -1, mastered: false, askedIds: [], n: 0, c: 0, best: 0 }
    }
    return rec
  }
  function isRightNow(state, id) { var s = state.seen[seenKey(id)]; return !!(s && s.lastOk === true) }
  /** True when the topic has a missed question in the queue that has not been answered right since. */
  function adaptOwed(state, t) { return adaptState(state).miss.some(function (e) { return e.topic === t && !isRightNow(state, e.id) }) }
  function capMiss(A) { while (A.miss.length > ADAPT.missCap) { var i = A.miss.findIndex(function (e) { return e.src === 't' }); A.miss.splice(i < 0 ? 0 : i, 1) } }
  function exists(id) { if (B.q[id]) return true; var m = /^g\.([^.]+)/.exec(String(id)); return !!(m && g.Gen && g.Gen.get(m[1])) }
  /** The topics in a scope: 'all' (every topic in the course scope, see courseUnits), 'u<unit>' (any unit), 'weak' (topics with a
      question whose latest answer is wrong, in any unit; a topic stays until it is mastered) or one topic id. Returns { list, note }
      where note is '' | 'no-weak' (nothing is wrong right now) | 'no-results' (nothing answered yet); both notes fall back to the
      course scope's topics. Updates state.adaptive.wk for the weak scope. */
  function adaptList(state, scope) {
    var A = adaptState(state), all = B.topics.map(function (t) { return t.id }), m = /^u(\d+)$/.exec(scope || '')
    var cu = courseUnits(state), course = all.filter(function (t) { return cu.indexOf(B.topic[t].unit) >= 0 })
    if (!course.length) course = all
    if (m) { var u = all.filter(function (t) { return B.topic[t].unit === +m[1] }); return { list: u.length ? u : course, note: '' } }
    if (scope === 'weak') {
      var lat = latestByTopic(state), old = Array.isArray(A.wk) ? A.wk : []
      A.wk = all.filter(function (t) { return (lat[t] && lat[t].miss.length) || (old.indexOf(t) >= 0 && !(A.tp[t] && A.tp[t].mastered)) })
      if (!A.wk.length) return { list: course, note: Object.keys(state.seen).length ? 'no-weak' : 'no-results' }
      return { list: A.wk.slice(), note: '' }
    }
    if (scope && B.topic[scope]) return { list: [scope], note: '' }
    return { list: course, note: '' }
  }
  /** Brings misses from tests and other tabs into the queue: a question whose latest answer is wrong comes back (one right answer
      clears it, staggered 2 apart) and reopens its topic; queued test misses that have since been answered right drop off. Run it
      each time the tab opens. Returns the number of questions added or moved up. */
  function adaptSync(state) {
    var A = adaptState(state), seen = state.seen, k = 0
    function reopen(t) { var T = A.tp[t]; if (T) { T.streak = 0; T.mastered = false } }
    A.miss = A.miss.filter(function (e) { return exists(e.id) && !(e.src === 't' && isRightNow(state, e.id)) })
    A.miss.forEach(function (e) { // waiting for its second check here, then missed somewhere else
      var s = seen[seenKey(e.id)]
      if (e.src === 't' || e.stage < 1 || !s || s.lastOk !== false) return
      e.src = 't'; e.dueAt = A.n + 1 + 2 * k++; reopen(e.topic)
    })
    var have = {}
    A.miss.forEach(function (e) { have[e.id] = 1; have[seenKey(e.id)] = 1 })
    Object.keys(seen).forEach(function (key) {
      var s = seen[key], t
      if (!s || s.lastOk !== false || have[key] || A.miss.length >= ADAPT.missCap || !(t = seenTopic(key))) return
      A.miss.push({ id: key, topic: t, dueAt: A.n + 1 + 2 * k++, stage: 1, src: 't' }); reopen(t)
    })
    Object.keys(A.tp).forEach(function (t) { if (A.tp[t].mastered && adaptOwed(state, t)) A.tp[t].mastered = false })
    return k
  }
  function topicOrder(t) { for (var i = 0; i < B.topics.length; i++) if (B.topics[i].id === t) return i; return 999 }
  /** The next topic: not mastered (any, with free), not the one just asked when there is a choice, least recently asked first,
      then lowest accuracy (untried counts as 60%), then course order. */
  function adaptPickTopic(state, list, free, prev) {
    var A = adaptState(state), lat = latestByTopic(state)
    var open = list.filter(function (t) { return free || !(A.tp[t] && A.tp[t].mastered) })
    if (!open.length) return null
    var cand = open.length > 1 ? open.filter(function (t) { return t !== prev }) : open
    function last(t) { return A.tp[t] ? A.tp[t].lastAsked : -1 }
    function acc(t) { var l = lat[t]; return l && l.n ? l.ok / l.n : 0.6 }
    return cand.slice().sort(function (a, b) { return last(a) - last(b) || acc(a) - acc(b) || topicOrder(a) - topicOrder(b) })[0]
  }
  /** What to ask next. opts: { list (topic ids, default all), free (keep practising mastered topics), prev (topic just asked),
      lastId (item id just asked), lastOk, allowSets, allowGen, seed }.
      Returns { kind: 'repeat', entry, topic, item } (item.repeat = entry id) | { kind: 'fresh', topic, item } | { kind: 'done' }.
      item.focus is the topic being practised. Order: a due repeat from another topic; the owed repeat of a topic that already has
      3 in a row; with no open topic (or the same topic again) the earliest repeat; otherwise a fresh question at the topic's level. */
  function adaptNext(state, opts) {
    opts = opts || {}
    var A = adaptState(state), list = opts.list && opts.list.length ? opts.list : B.topics.map(function (t) { return t.id }), prev = opts.prev || null, last = opts.lastId || null
    function inList(e) { return list.indexOf(e.topic) >= 0 }
    for (var guard = 0; guard < 60; guard++) {
      var mine = A.miss.filter(function (e) { return e.id !== last && inList(e) }).sort(function (a, b) { return a.dueAt - b.dueAt })
      var t = adaptPickTopic(state, list, opts.free, prev), T = t ? A.tp[t] : null
      var pool = t ? mine.filter(function (e) { return e.dueAt <= A.n }) : mine
      var rp = pool.filter(function (e) { return e.topic !== prev })[0] || null
      if (!rp && T && !T.mastered && T.streak >= ADAPT.need) rp = mine.filter(function (e) { return e.topic === t && !isRightNow(state, e.id) })[0] || null
      if (!rp && (!t || t === prev)) rp = pool[0] || null
      if (!rp && !t) {
        var j = A.miss.findIndex(function (e) { return e.id === last && inList(e) }) // only the question just answered is left
        if (j >= 0) { if (opts.lastOk) A.miss.splice(j, 1); else rp = A.miss[j] }
      }
      if (rp) {
        var it = itemFor(rp.id, state, { shuffle: true })
        if (!it) { A.miss.splice(A.miss.indexOf(rp), 1); continue }
        it.repeat = rp.id; it.focus = rp.topic
        return { kind: 'repeat', entry: rp, topic: rp.topic, item: it }
      }
      if (!t) return { kind: 'done' }
      var rec = adaptTopic(state, t), held = A.miss.map(function (e) { return e.id })
      var item = pickOne(state, { topic: t, level: rec.level, exclude: rec.askedIds.concat(held, last ? [last] : []), allowSets: !!opts.allowSets, allowGen: opts.allowGen !== false, seed: opts.seed })
      if (!item) return { kind: 'done', empty: t }
      item.focus = item.focus || t
      return { kind: 'fresh', topic: t, item: item }
    }
    return { kind: 'done' }
  }
  /** Records an answer given in the Adaptive tab: recordOne (state.seen, topic statistics; no history) plus the streak, level,
      mastery and miss queue of the topic being practised (opts.topic, else item.focus, else item.topic).
      pos: displayed choice, -1 = shown the answer (a miss). opts: { list, free (to decide whether a repeat needs a second check), ok, secs, now }.
      Fresh right: streak +1, level +1 (max 3). Wrong: streak 0, level −1 (min 1), the question is queued again 3 answers later.
      Repeat right: first time it comes back again 8 answers later (stage 1), second time (or a test miss) it leaves the queue.
      A topic is mastered at 3 fresh right in a row with no missed question still owed; a miss un-masters it.
      Returns { ok, repeat, cleared, justMastered, mastered, streak, level, need: 3, owed, topic, key, secs (opts.secs, or 0) } or null when pos is empty. */
  function adaptRecord(state, item, pos, opts) {
    opts = opts || {}
    var A = adaptState(state), t = opts.topic || item.focus || item.topic, T = adaptTopic(state, t)
    var r1 = recordOne(state, item, pos, opts.ok, opts.secs, opts.now)
    if (!r1) return null
    var ok = r1.ok, rid = item.repeat || item.id, ri = A.miss.findIndex(function (e) { return e.id === rid }), rep = ri >= 0
    A.n++; T.n++; T.lastAsked = A.n
    if (ok) { A.ok++; T.c++ }
    T.askedIds = T.askedIds.filter(function (x) { return x !== item.id }).concat([item.id]).slice(-ADAPT.idsCap)
    var cleared = false, justMastered = false
    if (ok && rep) {
      if (!T.mastered && T.streak >= ADAPT.need && !adaptOwed(state, t)) { T.mastered = true; justMastered = true }
      var e = A.miss[ri], list = opts.list
      var more = !list || opts.free || list.some(function (x) { return !(A.tp[x] && A.tp[x].mastered) }) || A.miss.some(function (x) { return x !== e && list.indexOf(x.topic) >= 0 })
      if (e.stage >= 1 || !more) { A.miss.splice(ri, 1); cleared = true } else { e.stage = 1; e.dueAt = A.n + 8 }
    } else if (ok) {
      T.streak++; T.level = Math.min(3, T.level + 1)
      if (!T.mastered && T.streak >= ADAPT.need && !adaptOwed(state, t)) { T.mastered = true; justMastered = true }
    } else {
      T.streak = 0; T.mastered = false; T.level = Math.max(1, T.level - 1)
      if (rep) { A.miss[ri].stage = 0; A.miss[ri].dueAt = A.n + 3; delete A.miss[ri].src } else { A.miss.push({ id: item.id, topic: t, dueAt: A.n + 3, stage: 0 }); capMiss(A) }
    }
    T.best = Math.max(T.best || 0, T.streak)
    return { ok: ok, repeat: rep, cleared: cleared, justMastered: justMastered, mastered: T.mastered, streak: T.streak, level: T.level, need: ADAPT.need, owed: adaptOwed(state, t), topic: t, key: r1.key, secs: r1.secs }
  }

  g.Engine = { init: init, bank: function () { return B }, PRESETS: PRESETS, SKILLS: SKILLS, emptyState: emptyState, buildExam: buildExam, pickClassFrqs: pickClassFrqs, CLASS_FRQ: CLASS_FRQ, question: question, keyPos: keyPos, score: score, record: record, foldFrq: foldFrq,
    // units and the course scope (Units 1–6 for the semester final, or the full course), the Full AP exam's unit weights
    HIGH_YIELD: HIGH_YIELD, SEMESTER_UNITS: SEMESTER_UNITS, SCOPES: SCOPES, allUnits: allUnits, scopeUnits: scopeUnits, courseScope: courseScope, courseUnits: courseUnits,
    scopeLabel: scopeLabel, unitsText: unitsText, hasContent: hasContent, unitCount: unitCount, apWeights: apWeights, apUnitMix: apUnitMix,
    CLASS_FINAL_MIX: CLASS_FINAL_MIX, CLASS_FINAL_SHARED: CLASS_FINAL_SHARED, sharedList: sharedList,
    analyze: analyze, recommend: recommend, topicStats: topicStats, mastery: mastery, apBand: apBand, rng: rng, shuffle: shuffle,
    // practice outside a test (the Adaptive, FRQ, Study guide and Results tabs)
    pickOne: pickOne, recordOne: recordOne, itemFor: itemFor, packItem: packItem, unpackItem: unpackItem,
    frqPoints: frqPoints, recordFrq: recordFrq, FRQ_LOG_CAP: FRQ_LOG_CAP,
    topicLevels: topicLevels, latestByTopic: latestByTopic, statusOf: statusOf, STATUS: STATUS, seenTopic: seenTopic, seenKey: seenKey,
    emptyAdaptive: emptyAdaptive, normalizeAdaptive: normalizeAdaptive, ADAPT: ADAPT, adaptTopic: adaptTopic, adaptList: adaptList, adaptSync: adaptSync,
    adaptNext: adaptNext, adaptRecord: adaptRecord, adaptOwed: adaptOwed,
    // the Ask Claude tab
    normalizeAsked: normalizeAsked, mergeAsked: mergeAsked, noteAsked: noteAsked }
})(typeof window !== 'undefined' ? window : globalThis)
