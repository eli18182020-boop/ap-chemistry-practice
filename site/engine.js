/* Exam assembly, scoring and analysis. Pure logic with no DOM, so it can be tested in Node.
   An exam is a list of blocks; a block is one question or a set of 2–3 questions that share a stimulus. */
(function (g) {
  'use strict'
  var B = null
  var DAY = 86400000
  var HIGH_YIELD = ['1.3', '1.5', '1.7', '2.5', '2.7', '3.1', '3.4', '3.7', '4.2', '4.5', '4.6', '5.2', '5.3', '5.8', '6.4', '6.6', '6.8']
  var SKILLS = { calc: 'Calculation', concept: 'Concepts', data: 'Data and graphs', model: 'Models and diagrams', lab: 'Lab reasoning', justify: 'Justifying a claim' }
  var PRESETS = {
    full: { title: 'Full practice final', nMcq: 60, long: 3, short: 3, blurb: 'Every topic in Units 1–6 at least once, plus six free-response questions (one per unit).' },
    half: { title: 'Half-length exam', nMcq: 30, long: 1, short: 2, blurb: 'Thirty questions weighted toward your weaker topics, plus three free-response questions.' },
    quick: { title: 'Quick check', nMcq: 15, long: 0, short: 0, blurb: 'Fifteen mixed questions when you only have twenty minutes.' },
    'class': { title: 'Class-style test', nMcq: 23, long: 0, short: 0, blurb: 'Twenty-three questions, one point each, written the way your teacher writes tests: about two thirds on one unit and one third review.' }
  }

  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
  function shuffle(arr, r) { var c = arr.slice(); for (var i = c.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = c[i]; c[i] = c[j]; c[j] = t } return c }
  function weighted(list, w, r) { var tot = 0, i; for (i = 0; i < list.length; i++) tot += w(list[i]); var x = r() * tot; for (i = 0; i < list.length; i++) { x -= w(list[i]); if (x <= 0) return list[i] } return list[list.length - 1] }
  function unitOf(topic) { return +String(topic).split('.')[0] }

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

  // ---------- what the student has done so far ----------
  function emptyState() { return { v: 1, seen: {}, frqSeen: {}, topics: {}, history: [], seq: 1, prefs: {} } }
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
    return { state: state, r: r, used: {}, usedGen: {}, diff: DIFF[config.difficulty] || DIFF.standard, genShare: config.genShare === undefined ? 0.18 : config.genShare, blocks: [], count: 0, n: config.nMcq, perTopic: {}, seq: state.seq || 1,
      units: config.units || null, quota: null, style: config.style || 'mixed' }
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
    else pool = pool.filter(function (q) { return !q.set || setFits(ctx, q.set) })
    var gl = gens(topic).filter(function (d) { return !opts.conv || d.conv })
    var freshGen = gl.filter(function (d) { return !ctx.usedGen[d.id] })
    var tiers = [[], [], []]
    pool.forEach(function (q) { tiers[tier(ctx, q)].push(q) })
    var useGen = false
    if (gl.length && !opts.noGen) {
      if (opts.onlyGen || !pool.length) useGen = true
      else if (opts.preferGen) useGen = r() < 0.75
      else if (!tiers[0].length) useGen = r() < 0.6
      else useGen = r() < ctx.genShare
    }
    if (useGen) { var d = (freshGen.length ? freshGen : gl)[Math.floor(r() * (freshGen.length ? freshGen.length : gl.length))]; return { items: [genItem(ctx, d)] } }
    if (opts.onlyGen) return null
    for (var t = 0; t < 3; t++) {
      if (!tiers[t].length) continue
      var list = tiers[t]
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
    var stats = {}, q = {}, n = config.nMcq
    topicStats(state).forEach(function (s) { stats[s.id] = s })
    if (!allowed.length) return q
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
    // The specific heat (6.4) unit-conversion guarantee: one generated with new numbers, one from the bank.
    if (quota['6.4'] && config.conv !== false) {
      var b1 = pickBlock(ctx, '6.4', { conv: true, onlyGen: true })
      if (b1) { b1.keep = true; addBlock(ctx, b1) }
      if (quota['6.4'] > 1 || !b1) { var b2 = pickBlock(ctx, '6.4', { conv: true, noSet: true, noGen: true }); if (b2) { b2.keep = true; addBlock(ctx, b2) } }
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

  function pickFrqs(config, state, r) {
    var nLong = config.long || 0, nShort = config.short || 0, out = []
    if (!nLong && !nShort) return out
    function fresh(f) { var s = state.frqSeen[f.id]; return s ? s.n : 0 }
    var wantTopics = config.frqTopics || null
    function rank(list) {
      return shuffle(list, r).sort(function (a, b) {
        if (wantTopics) { var oa = a.topics.filter(function (t) { return wantTopics.indexOf(t) >= 0 }).length, ob = b.topics.filter(function (t) { return wantTopics.indexOf(t) >= 0 }).length; if (oa !== ob) return ob - oa }
        return fresh(a) - fresh(b)
      })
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
          var c = rank((B.frqByUnit[u] || []).filter(function (f) { return f.kind === kind && out.indexOf(f.id) < 0 }))[0]
          if (c && (!best || fresh(c) < fresh(best))) best = c
        })
        if (!best) { // no question of this kind is left in the unused units: try any unit
          best = rank([].concat.apply([], units.map(function (u) { return B.frqByUnit[u] || [] })).filter(function (f) { return f.kind === kind && out.indexOf(f.id) < 0 }))[0]
          if (!best) break
        }
        out.push(best.id); usedUnits[best.unit] = 1; count--
      }
    }
    take('long', nLong); take('short', nShort)
    return out.sort(function (a, b) { return B.frq[a].unit - B.frq[b].unit || (B.frq[a].kind === 'long' ? -1 : 1) })
  }
  function unitFrqCount(state, u) { var n = 0; (B.frqByUnit[u] || []).forEach(function (f) { if (state.frqSeen[f.id]) n += state.frqSeen[f.id].n }); return n }

  /** Builds an exam. config: { kind, title, units, topics?, nMcq, long, short, difficulty, order, mode, timed, focus?, ids?, convDrill? } */
  function buildExam(config, state, seed) {
    var r = rng(seed === undefined ? Date.now() : seed), ctx = makeCtx(state, config, r), quota
    config = Object.assign({ units: [1, 2, 3, 4, 5, 6], difficulty: 'standard', order: 'mixed', mode: 'exam', timed: true, long: 0, short: 0 }, config)
    if (config.ids) { // retry: these exact questions, with choices re-shuffled
      config.ids.forEach(function (id) {
        var q = B.q[id]
        if (q) { var it = bankItem(ctx, q); if (!q.ordered) it.perm = shuffle([0, 1, 2, 3], r); addBlock(ctx, { items: [it] }) }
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
    } else if (config.classUnit) {
      // Like a test from class: about two thirds on one unit, the rest review from the units before it.
      var cu = config.classUnit, before = [1, 2, 3, 4, 5, 6].filter(function (u) { return u < cu }), n1 = before.length ? Math.round(config.nMcq * 2 / 3) : config.nMcq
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
      branch: config.branch || null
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
      var f = B.frq[id], sc = (session.frqScore || {})[id], pts = 0, done = !!sc && f.parts.every(function (p) { return Array.isArray(sc[p.label]) }), parts = {}
      f.parts.forEach(function (p) {
        var marks = (sc && sc[p.label]) || [], got = 0
        p.rubric.forEach(function (rb, k) { if (marks[k]) got += rb.pts })
        parts[p.label] = { pts: got, max: p.points, topic: p.topic }
        pts += got
      })
      res.frq.per[id] = { pts: pts, max: frqMax(f), scored: done, parts: parts, unit: f.unit }
      res.frq.max += frqMax(f)
      if (done) { res.frq.pts += pts; res.frq.scored++ }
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

  /** Folds a finished session into the long-term record. Returns the history entry. */
  function record(state, session, res, now) {
    now = now || Date.now()
    var day = Math.floor(now / DAY)
    session.items.forEach(function (it, i) {
      var p = res.per[i]
      if (p.blank && session.mode !== 'exam') return // an unanswered study question was simply not attempted
      var key = it.gen ? 'g.' + it.gen : it.id, s = state.seen[key] || (state.seen[key] = { n: 0, c: 0 })
      s.n++; if (p.ok) s.c++; s.last = day; s.lastOk = p.ok
      var ts = state.topics[it.topic] || (state.topics[it.topic] = { a: 0, c: 0, recent: [] })
      ts.a++; if (p.ok) ts.c++; else ts.lastMiss = day
      ts.last = day
      ts.recent.push(p.ok ? 1 : 0); if (ts.recent.length > 8) ts.recent.shift()
    })
    session.frqs.forEach(function (id) { var s = state.frqSeen[id] || (state.frqSeen[id] = { n: 0 }); s.n++; s.last = day })
    foldFrq(state, session, res, now)
    state.seq = Math.max(state.seq || 1, session.seq || 1) + 1
    var entry = { id: session.id, at: now, kind: session.kind, title: session.title, mode: session.mode, n: res.mcq.n, c: res.mcq.correct, fp: res.frq.pts, fm: res.frq.scoredMax, fn: res.frq.n, pct: res.pct, ap: res.ap, secs: res.secs,
      units: Object.keys(res.byUnit).map(function (u) { return [+u, res.byUnit[u].c, res.byUnit[u].n] }) }
    state.history.push(entry)
    if (state.history.length > 150) state.history.splice(0, state.history.length - 150)
    return entry
  }

  /** Adds the free-response points that have been scored since the last call (scores can be entered later from the
      results page) and refreshes the history entry of this attempt. */
  function foldFrq(state, session, res, now) {
    var day = Math.floor((now || Date.now()) / DAY)
    session.frqFolded = session.frqFolded || {}
    session.frqs.forEach(function (id) {
      var fr = res.frq.per[id], s = state.frqSeen[id] || (state.frqSeen[id] = { n: 1 })
      if (!fr.scored || session.frqFolded[id]) return
      session.frqFolded[id] = true
      s.pts = fr.pts; s.max = fr.max
      Object.keys(fr.parts).forEach(function (label) {
        var p = fr.parts[label], ts = state.topics[p.topic] || (state.topics[p.topic] = { a: 0, c: 0, recent: [] })
        ts.fa = (ts.fa || 0) + p.max; ts.fc = (ts.fc || 0) + p.pts
        // A free-response part counts toward mastery like one question: right when it earned every point.
        ts.recent.push(p.pts === p.max ? 1 : p.pts > 0 ? 0.5 : 0); if (ts.recent.length > 8) ts.recent.shift()
        if (p.pts < p.max) ts.lastMiss = day
        ts.last = day
      })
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
    if (an.untried.length && an.untried.length < B.topics.length) {
      var un = an.untried.slice(0, 12), fq = {}
      un.forEach(function (s) { fq[s.id] = 1 })
      out.push({ key: 'gaps', title: 'Topics you have not seen yet', detail: names(un, 3), why: 'One question on each topic that has not come up in your practice so far.', config: { kind: 'followup', title: 'Untested topics', focus: fq, mode: 'study', timed: false } })
    }
    out.push({ key: 'conv', title: 'Specific heat and unit-conversion drill', detail: 'kg ↔ g, J ↔ kJ, cal ↔ J, per gram ↔ per mole', why: 'Ten calculation questions with new numbers every time, built around the unit conversions that most often cost points in thermochemistry.',
      config: { kind: 'followup', title: 'Unit-conversion drill', convDrill: true, nMcq: 10, mode: 'study', timed: false } })
    return { analysis: an, quizzes: out }
  }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i }) }
  function sum(list) { return list.reduce(function (t, s) { return t + s.priority }, 0) }

  g.Engine = { init: init, bank: function () { return B }, PRESETS: PRESETS, SKILLS: SKILLS, emptyState: emptyState, buildExam: buildExam, question: question, keyPos: keyPos, score: score, record: record, foldFrq: foldFrq,
    analyze: analyze, recommend: recommend, topicStats: topicStats, mastery: mastery, apBand: apBand, rng: rng, shuffle: shuffle }
})(typeof window !== 'undefined' ? window : globalThis)
