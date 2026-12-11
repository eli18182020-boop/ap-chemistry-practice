/* Unit 5 generators (kinetics): initial rates, first-order half-life, integrated rate laws, relative rates, units of k,
   mechanisms and rate laws, and multistep energy profiles. */
(function (g) {
  'use strict'
  var Gen = g.Gen

  // ---- shared helpers ----
  var ORD = ['zero', 'first', 'second', 'third', 'fourth', 'fifth']
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1) }
  /** Markup for a formula or an equation typed plainly: "S2O8^2−(aq) + 3 I^−(aq)" (charges after ^, coefficients before a space). */
  function E(s) { return String(s).replace(/\^(\d*[+−])/g, '<sup>$1</sup>').replace(/([A-Za-z\)])(\d+)/g, '$1<sub>$2</sub>') }
  function sup(n) { return n === 1 ? '' : '<sup>' + n + '</sup>' }
  /** Units of a rate constant of the given overall order, with time unit t: M<sup>−1</sup>·s<sup>−1</sup> for order 2. */
  function kUnit(order, t) {
    var p = 1 - order
    return (p === 0 ? '' : p === 1 ? 'M·' : 'M<sup>' + (p < 0 ? '−' + (-p) : p) + '</sup>·') + t + '<sup>−1</sup>'
  }
  /** rate = k[A]^m[B]^n from [[markup, order], …]; terms of order zero are left out. */
  function lawText(terms) {
    return 'rate = <i>k</i>' + terms.filter(function (t) { return t[1] > 0 }).map(function (t) { return '[' + t[0] + ']' + sup(t[1]) }).join('')
  }
  /** Text without markup, for figure descriptions. */
  function plainTxt(s) { return String(s).replace(/ × 10<sup>(.*?)<\/sup>/g, ' times 10 to the $1').replace(/<[^>]+>/g, '') }
  /** Keeps the wrong choices whose values differ by more than tol (relative) from the key and from each other. */
  function apart(cv, pool, tol, positive) {
    var out = []
    pool.forEach(function (w) {
      if (!w || typeof w.v !== 'number' || !isFinite(w.v) || (positive && w.v <= 0)) return
      function near(x) { return Math.abs(w.v - x) <= tol * Math.max(Math.abs(x), Math.abs(w.v)) }
      if (near(cv) || out.some(function (k) { return near(k.v) })) return
      out.push(w)
    })
    return out
  }

  // ---- 5.2 method of initial rates ----
  // Real reactions with their experimentally determined rate laws: [A, B], coefficients c, orders o.
  var IR_REAL = [
    { eq: '2 NO(g) + O2(g) → 2 NO2(g)', A: 'NO', B: 'O2', c: [2, 1], o: [2, 1], gas: true },
    { eq: '2 NO(g) + 2 H2(g) → N2(g) + 2 H2O(g)', A: 'NO', B: 'H2', c: [2, 2], o: [2, 1], gas: true },
    { eq: 'NO2(g) + CO(g) → NO(g) + CO2(g)', A: 'NO2', B: 'CO', c: [1, 1], o: [2, 0], gas: true },
    { eq: '2 NO(g) + Cl2(g) → 2 NOCl(g)', A: 'NO', B: 'Cl2', c: [2, 1], o: [2, 1], gas: true },
    { eq: '2 NO(g) + Br2(g) → 2 NOBr(g)', A: 'NO', B: 'Br2', c: [2, 1], o: [2, 1], gas: true },
    { eq: '2 NO2(g) + F2(g) → 2 NO2F(g)', A: 'NO2', B: 'F2', c: [2, 1], o: [1, 1], gas: true },
    { eq: 'H2(g) + I2(g) → 2 HI(g)', A: 'H2', B: 'I2', c: [1, 1], o: [1, 1], gas: true },
    { eq: 'NO(g) + O3(g) → NO2(g) + O2(g)', A: 'NO', B: 'O3', c: [1, 1], o: [1, 1], gas: true },
    { eq: '2 NO2(g) + O3(g) → N2O5(g) + O2(g)', A: 'NO2', B: 'O3', c: [2, 1], o: [1, 1], gas: true },
    { eq: 'H2(g) + 2 ICl(g) → I2(g) + 2 HCl(g)', A: 'H2', B: 'ICl', c: [1, 2], o: [1, 1], gas: true },
    { eq: 'CH3Br(aq) + OH^−(aq) → CH3OH(aq) + Br^−(aq)', A: 'CH3Br', B: 'OH^−', c: [1, 1], o: [1, 1] },
    { eq: '(CH3)3CBr(aq) + OH^−(aq) → (CH3)3COH(aq) + Br^−(aq)', A: '(CH3)3CBr', B: 'OH^−', c: [1, 1], o: [1, 0] },
    { eq: 'S2O8^2−(aq) + 3 I^−(aq) → 2 SO4^2−(aq) + I3^−(aq)', A: 'S2O8^2−', B: 'I^−', c: [1, 3], o: [1, 1] },
    { eq: '2 ClO2(aq) + 2 OH^−(aq) → ClO3^−(aq) + ClO2^−(aq) + H2O(l)', A: 'ClO2', B: 'OH^−', c: [2, 2], o: [2, 1] },
    { eq: 'NH4^+(aq) + NO2^−(aq) → N2(g) + 2 H2O(l)', A: 'NH4^+', B: 'NO2^−', c: [1, 1], o: [1, 1] },
    { eq: '2 HgCl2(aq) + C2O4^2−(aq) → 2 Cl^−(aq) + 2 CO2(g) + Hg2Cl2(s)', A: 'HgCl2', B: 'C2O4^2−', c: [2, 1], o: [1, 2] },
    { eq: 'C2H4Br2(aq) + 3 I^−(aq) → C2H4(g) + 2 Br^−(aq) + I3^−(aq)', A: 'C2H4Br2', B: 'I^−', c: [1, 3], o: [1, 1] }
  ]
  var IR_GEN = [
    { eq: 'A(g) + B(g) → C(g)', A: 'A', B: 'B', c: [1, 1], gas: true }, { eq: 'A(g) + 2 B(g) → C(g)', A: 'A', B: 'B', c: [1, 2], gas: true },
    { eq: '2 A(g) + B(g) → 2 C(g)', A: 'A', B: 'B', c: [2, 1], gas: true }, { eq: '2 X(g) + Y(g) → Z(g)', A: 'X', B: 'Y', c: [2, 1], gas: true },
    { eq: 'X(g) + Y(g) → 2 Z(g)', A: 'X', B: 'Y', c: [1, 1], gas: true }, { eq: 'X(aq) + 2 Y(aq) → Z(aq)', A: 'X', B: 'Y', c: [1, 2] },
    { eq: 'X(aq) + 3 Y(aq) → 2 Z(aq)', A: 'X', B: 'Y', c: [1, 3] }, { eq: 'A(aq) + B(aq) → C(aq) + D(aq)', A: 'A', B: 'B', c: [1, 1] },
    { eq: '2 A(aq) + B(aq) → C(aq)', A: 'A', B: 'B', c: [2, 1] }, { eq: '2 Q(aq) + 2 R(aq) → T(aq)', A: 'Q', B: 'R', c: [2, 2] }
  ]
  var IR_INTRO = [
    'The initial rate of the reaction represented by the equation was measured in several trials at a constant temperature. The data are shown in the table below.',
    'A student measured the initial rate of the reaction represented by the equation for different initial concentrations of the reactants, keeping the temperature constant. The results are shown in the table below.',
    'To study the kinetics of the reaction represented by the equation, a chemist recorded the initial rate for several sets of initial concentrations at one temperature. The data are shown in the table below.'
  ]

  Gen.define({
    id: 'u5-initial-rates', topic: '5.2', skill: 'data', difficulty: 2, title: 'Method of initial rates: orders, rate law, value of k, predicted rate',
    make: function (h) {
      var real = h.chance(0.55), rx = h.pick(real ? IR_REAL : IR_GEN)
      var o = real ? rx.o : h.pick([[1, 1], [1, 2], [2, 1], [0, 1], [1, 0], [2, 0], [0, 2], [2, 2], [1, 2], [2, 1]])
      var mode = h.pick(['law', 'law', 'order', 'k', 'k', 'predict', 'predict'])
      var f = [h.pick([2, 3]), h.pick([2, 3])], chain = h.chance(0.4), bFirst = h.chance(0.5), four = mode !== 'predict' && h.chance(0.5)
      var concs = rx.gas ? [0.0020, 0.0040, 0.0050, 0.010, 0.012, 0.015, 0.020, 0.025, 0.030, 0.040] : [0.010, 0.020, 0.030, 0.040, 0.050, 0.10, 0.12, 0.15, 0.20, 0.25, 0.30]
      var c1 = [h.pick(concs), h.pick(concs)]
      // rows hold the multipliers of [A] and [B] relative to trial 1
      var rows = [[1, 1]], pair = [null, null], first = bFirst ? 1 : 0, second = 1 - first, r2 = [1, 1], r3 = [1, 1]
      r2[first] = f[first]; rows.push(r2); pair[first] = [1, 2]
      if (chain) { r3[first] = f[first]; r3[second] = f[second]; pair[second] = [2, 3] } else { r3[second] = f[second]; pair[second] = [1, 3] }
      rows.push(r3)
      function has(x) { return rows.some(function (q) { return q[0] === x[0] && q[1] === x[1] }) }
      if (four) {
        var extra = h.shuffle([[f[0], f[1]], [2 * f[0], 1], [1, 2 * f[1]], [f[0], 1], [1, f[1]]]).filter(function (x) { return !has(x) })[0]
        rows.push(extra)
      }
      var gm = null
      if (mode === 'predict') { gm = h.shuffle([[2, 2], [3, 2], [2, 3], [4, 2], [2, 4], [3, 3], [0.5, 2], [2, 0.5], [4, 1], [1, 4], [0.5, 3], [3, 0.5], [4, 3], [3, 4]]).filter(function (x) { return !has(x) })[0] }
      function mult(x) { return Math.pow(x[0], o[0]) * Math.pow(x[1], o[1]) }
      if (gm && rows.some(function (x) { return Math.abs(mult(x) - mult(gm)) < 1e-9 })) return null
      function exact3(x) { return Math.abs(h.roundSig(x, 3) - x) <= 1e-9 * Math.abs(x) }
      var e10 = h.int(-6, -3), mants = h.shuffle([1.2, 1.5, 1.6, 1.8, 2, 2.4, 2.5, 3, 3.2, 3.6, 4, 4.5, 4.8, 5, 6, 6.4, 7.2, 7.5, 8]), r1 = 0
      for (var mi = 0; mi < mants.length && !r1; mi++) {
        var cand = h.clean(mants[mi] * Math.pow(10, e10))
        if (rows.concat(gm ? [gm] : []).every(function (x) { return exact3(h.clean(cand * mult(x))) })) r1 = cand
      }
      if (!r1) return null
      var a = E(rx.A), b = E(rx.B), nm = [a, b]
      function cs(x) { return h.sig(x, 3) }
      function rs(x) { return h.sig(x, 3, 'sci') }
      function num(x) { return String(h.clean(x)) }
      var conc = rows.map(function (x) { return [h.clean(c1[0] * x[0]), h.clean(c1[1] * x[1])] }), rate = rows.map(function (x) { return h.clean(r1 * mult(x)) })
      var table = { type: 'table',
        alt: 'Initial-rate data for ' + rows.length + ' trials. ' + rows.map(function (x, i) { return 'Trial ' + (i + 1) + ': ' + cs(conc[i][0]) + ' M ' + plainTxt(a) + ', ' + cs(conc[i][1]) + ' M ' + plainTxt(b) + ', initial rate ' + plainTxt(rs(rate[i])) + ' M/s.' }).join(' '),
        headers: ['Trial', 'Initial [' + a + '] (M)', 'Initial [' + b + '] (M)', 'Initial rate (M/s)'],
        rows: rows.map(function (x, i) { return [String(i + 1), cs(conc[i][0]), cs(conc[i][1]), rs(rate[i])] }) }
      var stem = '<p>' + E(rx.eq) + '</p><p>' + h.pick(IR_INTRO) + '</p>'

      function word(k) { return k === 2 ? 'doubles' : 'triples' }
      function rf(i) { return Math.pow(f[i], o[i]) }
      function trials(i) { return 'trial ' + pair[i][0] + ' to trial ' + pair[i][1] }
      /** "second order in NO (rate × 4 when [NO] × 2, trials 1 and 2)" */
      function ev(i) { return ORD[o[i]] + ' order in ' + nm[i] + ' (rate × ' + num(rf(i)) + ' when [' + nm[i] + '] × ' + f[i] + ', trials ' + pair[i][0] + ' and ' + pair[i][1] + ')' }
      /** Why exponent p on reactant i is wrong. */
      function expl(i, p) {
        var X = nm[i]
        if (o[i] === 0) return '[' + X + '] ' + word(f[i]) + ' from ' + trials(i) + ', yet the rate stays at ' + rs(rate[pair[i][0] - 1]) + ' M/s, so the reaction is zero order in ' + X + ' and [' + X + '] does not belong in the rate law.'
        if (p === 0) return 'When only [' + X + '] changes (' + trials(i) + '), the rate is multiplied by ' + num(rf(i)) + ', so the rate does depend on [' + X + ']: the reaction is ' + ORD[o[i]] + ' order in ' + X + '.'
        return 'An exponent of ' + p + ' on [' + X + '] would multiply the rate by ' + num(Math.pow(f[i], p)) + ' when [' + X + '] ' + word(f[i]) + ', but from ' + trials(i) + ' the rate is multiplied by ' + num(rf(i)) + ', so the reaction is ' + ORD[o[i]] + ' order in ' + X + '.'
      }
      function step(i) {
        var X = nm[i], Y = nm[1 - i], t = pair[i]
        return 'From trial ' + t[0] + ' to trial ' + t[1] + ', [' + X + '] ' + word(f[i]) + ' while [' + Y + '] stays the same, and the rate ' + (o[i] === 0 ? 'does not change' : 'is multiplied by ' + num(rf(i)) + (o[i] === 2 ? ' = ' + f[i] + '<sup>2</sup>' : '')) + ', so the reaction is ' + ORD[o[i]] + ' order in ' + X + '.'
      }
      var law = lawText([[a, o[0]], [b, o[1]]]), total = o[0] + o[1]
      var orders = '<p>Compare trials in which only one concentration changes. ' + step(first) + ' ' + step(second) + '</p>'

      if (mode === 'law') {
        var alt = function (x) { return x === 0 ? [1, 2] : x === 1 ? [2, 0] : [1, 0] }, seen = {}, wrongL = []
        seen[o[0] + ',' + o[1]] = 1
        var addLaw = function (pa, pb, kind) {
          var key = pa + ',' + pb, why
          if (seen[key] || (pa === 0 && pb === 0)) return
          seen[key] = 1
          var bad = [pa !== o[0], pb !== o[1]], summary = 'The data show that the reaction is ' + ev(0) + ' and ' + ev(1) + '.'
          if (kind === 'coef') why = 'This uses the coefficients of the balanced equation as the exponents, but orders can be found only from experiment. ' + (bad[0] && bad[1] ? summary : expl(bad[0] ? 0 : 1, bad[0] ? pa : pb))
          else if (kind === 'swap') why = 'This gives each reactant the order that belongs to the other one. ' + summary
          else if (bad[0] && bad[1]) why = 'Both exponents are misread. ' + summary
          else {
            var i = bad[0] ? 0 : 1, p = i === 0 ? pa : pb
            var lead = o[i] === 0 ? 'This includes a reactant only because it appears in the equation. ' : p === 0 ? 'This leaves out a reactant that does affect the rate. '
              : p > o[i] ? 'This raises a concentration to too high a power. ' : 'This treats the rate as directly proportional to a concentration when it depends on the square of that concentration. '
            why = lead + expl(i, p)
          }
          wrongL.push({ text: lawText([[a, pa], [b, pb]]), why: why })
        }
        addLaw(rx.c[0], rx.c[1], 'coef'); addLaw(o[1], o[0], 'swap')
        addLaw(alt(o[0])[0], o[1]); addLaw(o[0], alt(o[1])[0]); addLaw(alt(o[0])[0], alt(o[1])[0]); addLaw(alt(o[0])[1], o[1]); addLaw(o[0], alt(o[1])[1])
        return { stem: stem, figures: [table], ask: '<p>Which of the following is the rate law for the reaction that is consistent with the data in the table?</p>',
          correct: { text: law, why: 'The reaction is ' + ev(0) + ' and ' + ev(1) + '.' }, wrong: wrongL,
          solution: orders + '<p>Each order becomes the exponent of that concentration (a zero-order reactant does not appear), so the rate law is ' + law + '. The coefficients of the balanced equation are not used.</p>',
          takeaway: 'Find each order from two trials in which only that reactant’s concentration changes; never read orders from the coefficients.' }
      }

      if (mode === 'order') {
        var ti = h.int(0, 1), X = nm[ti], other = 1 - ti, wrongO = []
        ;[0, 1, 2, 3].forEach(function (p) {
          if (p === o[ti]) return
          var lead = p === rx.c[ti] ? 'This is the coefficient of ' + X + ' in the balanced equation, which does not determine the order. '
            : p === o[other] ? 'This is the order with respect to ' + nm[other] + ', which comes from trials ' + pair[other][0] + ' and ' + pair[other][1] + ', where only [' + nm[other] + '] changes. '
            : p === total ? 'This is the overall order of the reaction, not the order with respect to ' + X + ' alone. ' : ''
          var body = p === 0 ? expl(ti, 0) : o[ti] === 0 ? '[' + X + '] ' + word(f[ti]) + ' from ' + trials(ti) + ' while [' + nm[other] + '] is constant, yet the rate stays at ' + rs(rate[pair[ti][0] - 1]) + ' M/s; a rate that ignores [' + X + '] means zero order in ' + X + '.'
            : 'A ' + ORD[p] + '-order dependence would multiply the rate by ' + num(Math.pow(f[ti], p)) + ' when [' + X + '] ' + word(f[ti]) + '; from ' + trials(ti) + ' the rate is multiplied by ' + num(rf(ti)) + '.'
          wrongO.push({ text: cap(ORD[p]) + ' order', v: p, why: lead + body })
        })
        return { stem: stem, figures: [table], ask: '<p>Based on the data in the table, what is the order of the reaction with respect to ' + X + '?</p>',
          correct: { text: cap(ORD[o[ti]]) + ' order', v: o[ti], why: 'From ' + trials(ti) + ', [' + X + '] ' + word(f[ti]) + ' while [' + nm[other] + '] is constant, and the rate ' + (o[ti] === 0 ? 'does not change' : 'is multiplied by ' + num(rf(ti)) + (o[ti] === 2 ? ', the square of ' + f[ti] : ', the same factor')) + '.' },
          wrong: wrongO,
          solution: '<p>To find the order in ' + X + ', compare two trials in which [' + X + '] changes and [' + nm[other] + '] does not. ' + step(ti) + '</p><p>In general, if the concentration is multiplied by a factor <i>f</i> and the rate is multiplied by <i>f</i><sup><i>n</i></sup>, the order is <i>n</i>: here ' + f[ti] + '<sup>' + o[ti] + '</sup> = ' + num(rf(ti)) + '. The coefficient of ' + X + ' in the balanced equation plays no part.</p>',
          takeaway: 'Order = the power to which the concentration factor must be raised to give the rate factor, with the other concentrations held constant.' }
      }

      var A1 = c1[0], B1 = c1[1], den = Math.pow(A1, o[0]) * Math.pow(B1, o[1]), k = r1 / den, U = kUnit(total, 's')
      function denTxt(pa, pb) { var d = (pa ? '(' + cs(A1) + ' M)' + sup(pa) : '') + (pb ? '(' + cs(B1) + ' M)' + sup(pb) : ''); return pa && pb ? '[' + d + ']' : d }
      if (mode === 'k') {
        var kv = function (x, unit) { return h.sig(x, 3) + ' ' + unit }, pool = []
        if (rx.c[0] !== o[0] || rx.c[1] !== o[1]) pool.push({ text: kv(r1 / (Math.pow(A1, rx.c[0]) * Math.pow(B1, rx.c[1])), kUnit(rx.c[0] + rx.c[1], 's')), v: r1 / (Math.pow(A1, rx.c[0]) * Math.pow(B1, rx.c[1])),
          why: 'This divides the rate by ' + denTxt(rx.c[0], rx.c[1]) + ', using the coefficients of the balanced equation as the orders. The data give the rate law ' + law + ', so the divisor is ' + denTxt(o[0], o[1]) + '.' })
        if (!(o[0] === 1 && o[1] === 1)) pool.push({ text: kv(r1 / (A1 * B1), kUnit(2, 's')), v: r1 / (A1 * B1),
          why: 'This divides the rate by ' + denTxt(1, 1) + ', as if the reaction were first order in each reactant. The data give ' + law + ', so the divisor must be ' + denTxt(o[0], o[1]) + '.' })
        pool.push({ text: kv(r1 * den, U), v: r1 * den, why: 'This multiplies the rate of trial 1 by ' + denTxt(o[0], o[1]) + '. Solving ' + law + ' for <i>k</i> requires dividing the rate by the concentration terms.' })
        if (o[0] > 0 && o[1] > 0) pool.push({ text: kv(r1 / Math.pow(A1, o[0]), kUnit(o[0], 's')), v: r1 / Math.pow(A1, o[0]),
          why: 'This divides the rate only by ' + denTxt(o[0], 0) + ' and leaves out [' + b + ']. The reaction is also ' + ORD[o[1]] + ' order in ' + b + ', so the divisor is ' + denTxt(o[0], o[1]) + '.' })
        pool.push({ text: kv(den / r1, U), v: den / r1, why: 'This is the concentration terms divided by the rate, ' + denTxt(o[0], o[1]) + ' ÷ ' + rs(r1) + ' M/s, which is 1/<i>k</i>. The rate belongs in the numerator.' })
        if (o[0] !== o[1]) pool.push({ text: kv(r1 / (Math.pow(A1, o[1]) * Math.pow(B1, o[0])), U), v: r1 / (Math.pow(A1, o[1]) * Math.pow(B1, o[0])),
          why: 'This divides by ' + denTxt(o[1], o[0]) + ', with the two exponents exchanged. The reaction is ' + ORD[o[0]] + ' order in ' + a + ' and ' + ORD[o[1]] + ' order in ' + b + '.' })
        pool.push({ text: kv(rate[1] / den, U), v: rate[1] / den, why: 'This combines the rate of trial 2, ' + rs(rate[1]) + ' M/s, with the concentrations of trial 1. The rate and the concentrations must come from the same trial.' })
        pool = apart(k, pool, 0.02, true)
        var up = h.chance(0.5)
        pool.push(up ? { text: kv(k, kUnit(total + 1, 's')), v: k * (1 + 1e-9), why: 'The number is right but the units are not. Dividing M/s by M' + sup(total) + ' leaves ' + U + '; these units would belong to a reaction that is ' + ORD[total + 1] + ' order overall.' }
          : { text: kv(k, kUnit(total - 1, 's')), v: k * (1 - 1e-9), why: 'The number is right but the units are not. Dividing M/s by M' + sup(total) + ' leaves ' + U + '; these units would belong to a reaction that is ' + ORD[total - 1] + ' order overall.' })
        return { stem: stem, figures: [table], ask: '<p>Based on the data in the table, what is the value of the rate constant, <i>k</i>, for the reaction at this temperature?</p>',
          correct: { text: kv(k, U), v: k, why: 'The data give ' + law + ', and with the values of trial 1, <i>k</i> = ' + rs(r1) + ' M/s ÷ ' + denTxt(o[0], o[1]) + ', whose units reduce to ' + U + '.' },
          wrong: pool,
          solution: orders + '<p>The rate law is ' + law + '. Solve for <i>k</i> with the data of any trial, for example trial 1: <i>k</i> = rate ÷ ' + (o[0] && o[1] ? '(' : '') + (o[0] ? '[' + a + ']' + sup(o[0]) : '') + (o[1] ? '[' + b + ']' + sup(o[1]) : '') + (o[0] && o[1] ? ')' : '') + ' = ' + rs(r1) + ' M/s ÷ ' + denTxt(o[0], o[1]) + ' = ' + kv(k, U) + '.</p><p>Units: (M/s) ÷ M' + sup(total) + ' = ' + U + '.</p>',
          takeaway: 'Determine the orders first, then solve the rate law for k with one trial; the units of k follow from the overall order.' }
      }

      // mode 'predict'
      var An = h.clean(A1 * gm[0]), Bn = h.clean(B1 * gm[1]), rNew = r1 * mult(gm), poolP = []
      function fac(pa, pb) { return Math.pow(gm[0], pa) * Math.pow(gm[1], pb) }
      function pw(x, p) { return p === 1 ? num(x) : (x % 1 ? '(' + num(x) + ')' : num(x)) + sup(p) }
      function facTxt(pa, pb) { return [pa ? pw(gm[0], pa) : '', pb ? pw(gm[1], pb) : ''].filter(Boolean).join(' × ') }
      /** "2<sup>2</sup> × 3 = 12", or just "3" when nothing has to be worked out. */
      function facEq(pa, pb) { var t = facTxt(pa, pb), v = num(fac(pa, pb)); return t === v ? v : t + ' = ' + v }
      function rv(x) { return rs(x) + ' M/s' }
      var rel = '[' + a + '] is ' + num(gm[0]) + ' times and [' + b + '] is ' + num(gm[1]) + ' times its value in trial 1'
      if (!(o[0] === 1 && o[1] === 1)) poolP.push({ text: rv(r1 * fac(1, 1)), v: r1 * fac(1, 1), why: 'This multiplies the rate of trial 1 by ' + facEq(1, 1) + ', as if the reaction were first order in each reactant. With the orders from the data the factor is ' + facEq(o[0], o[1]) + '.' })
      if (rx.c[0] !== o[0] || rx.c[1] !== o[1]) poolP.push({ text: rv(r1 * fac(rx.c[0], rx.c[1])), v: r1 * fac(rx.c[0], rx.c[1]), why: 'This uses the coefficients of the balanced equation as the orders, giving a factor of ' + facEq(rx.c[0], rx.c[1]) + '. The orders from the data give ' + facEq(o[0], o[1]) + '.' })
      if (o[0] !== o[1]) poolP.push({ text: rv(r1 * fac(o[1], o[0])), v: r1 * fac(o[1], o[0]), why: 'This applies each order to the wrong reactant, giving a factor of ' + facEq(o[1], o[0]) + '. The reaction is ' + ORD[o[0]] + ' order in ' + a + ' and ' + ORD[o[1]] + ' order in ' + b + '.' })
      if (o[0] > 0 && o[1] > 0) {
        poolP.push({ text: rv(r1 * fac(o[0], 0)), v: r1 * fac(o[0], 0), why: 'This accounts only for the change in [' + a + '] (factor ' + num(fac(o[0], 0)) + '). The change in [' + b + '] multiplies the rate by a further ' + num(fac(0, o[1])) + '.' })
        poolP.push({ text: rv(r1 * fac(0, o[1])), v: r1 * fac(0, o[1]), why: 'This accounts only for the change in [' + b + '] (factor ' + num(fac(0, o[1])) + '). The change in [' + a + '] multiplies the rate by a further ' + num(fac(o[0], 0)) + '.' })
        poolP.push({ text: rv(r1 * (fac(o[0], 0) + fac(0, o[1]))), v: r1 * (fac(o[0], 0) + fac(0, o[1])), why: 'This adds the two factors, ' + num(fac(o[0], 0)) + ' + ' + num(fac(0, o[1])) + '. The concentration terms in a rate law are multiplied, so the factors multiply: ' + num(fac(o[0], 0)) + ' × ' + num(fac(0, o[1])) + ' = ' + num(mult(gm)) + '.' })
      } else {
        var z = o[0] === 0 ? 0 : 1
        poolP.push({ text: rv(r1 * mult(gm) * gm[z]), v: r1 * mult(gm) * gm[z], why: 'This also multiplies by ' + num(gm[z]) + ' for the change in [' + nm[z] + ']. The reaction is zero order in ' + nm[z] + ', so changing [' + nm[z] + '] has no effect on the rate.' })
        poolP.push({ text: rv(r1 * gm[1 - z]), v: r1 * gm[1 - z], why: 'This multiplies the rate of trial 1 by ' + num(gm[1 - z]) + ', the factor by which [' + nm[1 - z] + '] changes, without applying the order. The reaction is ' + ORD[o[1 - z]] + ' order in ' + nm[1 - z] + ', so the factor is ' + num(mult(gm)) + '.' })
      }
      poolP.push({ text: rv(r1 / mult(gm)), v: r1 / mult(gm), why: 'This divides the rate of trial 1 by ' + num(mult(gm)) + ' instead of multiplying by it. Because ' + rel + ', the rate changes by the factor ' + facEq(o[0], o[1]) + '.' })
      poolP.push({ text: rv(r1), v: r1, why: 'This is the rate of trial 1. The new concentrations differ from those of trial 1, so the rate changes by the factor ' + facEq(o[0], o[1]) + '.' })
      return { stem: stem, figures: [table], ask: '<p>In another trial at the same temperature, the initial concentrations are [' + a + '] = ' + cs(An) + ' M and [' + b + '] = ' + cs(Bn) + ' M. What is the initial rate of the reaction in this trial?</p>',
        correct: { text: rv(rNew), v: rNew, why: 'The data give ' + law + '; ' + rel + ', so the rate is ' + rs(r1) + ' M/s × ' + facTxt(o[0], o[1]) + '.' },
        wrong: apart(rNew, poolP, 0.02, true),
        solution: orders + '<p>The rate law is ' + law + '. In the new trial ' + rel + ', so the rate is the rate of trial 1 times ' + facEq(o[0], o[1]) + ': ' + rs(r1) + ' M/s × ' + num(mult(gm)) + ' = ' + rv(rNew) + '. (Finding <i>k</i> = ' + h.sig(k, 3) + ' ' + U + ' from trial 1 and substituting the new concentrations gives the same result.)</p>',
        takeaway: 'Once the orders are known, scale a measured rate by each concentration factor raised to its order.' }
    }
  })

  // ---- 5.3 first-order half-life ----
  // [name, half-life as printed, unit, unit in a rate constant]
  var ISOTOPES = [
    ['iodine-131', '8.02', 'days', 'day'], ['cobalt-60', '5.27', 'years', 'yr'], ['strontium-90', '28.8', 'years', 'yr'], ['cesium-137', '30.1', 'years', 'yr'],
    ['carbon-14', '5730', 'years', 'yr'], ['hydrogen-3', '12.3', 'years', 'yr'], ['phosphorus-32', '14.3', 'days', 'day'], ['technetium-99m', '6.01', 'hours', 'h'],
    ['radon-222', '3.82', 'days', 'day'], ['sodium-24', '15.0', 'hours', 'h'], ['fluorine-18', '1.83', 'hours', 'h'], ['polonium-210', '138', 'days', 'day'],
    ['iron-59', '44.5', 'days', 'day'], ['gold-198', '2.70', 'days', 'day'], ['americium-241', '432', 'years', 'yr'], ['iodine-125', '59.4', 'days', 'day'],
    ['krypton-85', '10.8', 'years', 'yr'], ['chromium-51', '27.7', 'days', 'day'], ['xenon-133', '5.25', 'days', 'day'], ['copper-64', '12.7', 'hours', 'h'],
    ['cobalt-57', '272', 'days', 'day'], ['iridium-192', '73.8', 'days', 'day'], ['carbon-11', '20.4', 'minutes', 'min'], ['nitrogen-13', '9.97', 'minutes', 'min']
  ]
  // First-order reactions: [reactant, equation, description]
  var FIRST = [
    ['N2O5', '2 N2O5(g) → 4 NO2(g) + O2(g)', 'decomposition of N2O5(g)'], ['H2O2', '2 H2O2(aq) → 2 H2O(l) + O2(g)', 'decomposition of H2O2(aq)'],
    ['SO2Cl2', 'SO2Cl2(g) → SO2(g) + Cl2(g)', 'decomposition of SO2Cl2(g)'], ['CH3NC', 'CH3NC(g) → CH3CN(g)', 'isomerization of CH3NC(g)'],
    ['C2H5Cl', 'C2H5Cl(g) → C2H4(g) + HCl(g)', 'decomposition of C2H5Cl(g)'], ['CH3N2CH3', 'CH3N2CH3(g) → C2H6(g) + N2(g)', 'decomposition of CH3N2CH3(g)'],
    ['C4H8', 'C4H8(g) → 2 C2H4(g)', 'decomposition of cyclobutane, C4H8(g),'], ['C3H6', 'C3H6(g) → CH3CHCH2(g)', 'isomerization of cyclopropane, C3H6(g), to propene']
  ]

  Gen.define({
    id: 'u5-half-life', topic: '5.3', skill: 'calc', difficulty: 2, title: 'First-order half-life: amount remaining, time required, k ↔ half-life',
    make: function (h) {
      var radio = h.chance(0.55), mode = h.pick(['remain', 'remain', 'time', 'time', 'kt']), n = h.int(2, 5), pw2 = Math.pow(2, n), frac = 1 / pw2
      var T, Ts, dec, unit, ku, X, lead, what, iso, fo
      if (radio) {
        iso = h.pick(ISOTOPES); T = Number(iso[1]); Ts = iso[1]; dec = (iso[1].split('.')[1] || '').length; unit = iso[2]; ku = iso[3]; X = iso[0]
      } else {
        fo = h.pick(FIRST); unit = h.pick(['s', 'min']); ku = unit; T = h.step(12, 96, 0.5); dec = 1; Ts = h.fix(T, 1); X = E(fo[0])
      }
      var kU = ku + '<sup>−1</sup>', HL = '<i>t</i><sub>½</sub>'
      function s3(x) { return h.sig(x, 3) }
      function pct(x) { return String(h.clean(x * 100)) + '%' }

      if (mode === 'remain') {
        var t = h.clean(n * T), ts = h.fix(t, dec), mu, a0, A0, decayed = radio && n <= 3 && h.chance(0.3), noun
        if (radio) { mu = h.pick(['mg', 'μg']); a0 = h.step(8, 96, 4); noun = 'mass' } else { mu = 'M'; a0 = h.step(0.04, 0.96, 0.04); noun = 'concentration' }
        A0 = s3(a0)
        var val = function (x) { return (x === 0 ? '0' : s3(x)) + ' ' + mu }
        var count = 'The elapsed time is ' + ts + ' ' + unit + ' ÷ ' + Ts + ' ' + unit + ' = ' + n + ' half-lives'
        var st = radio
          ? '<p>' + cap(X) + ' decays by a first-order process with a half-life of ' + Ts + ' ' + unit + '. A sample initially contains ' + A0 + ' ' + mu + ' of ' + X + '. What mass of ' + X + (decayed ? ' has decayed after ' : ' remains in the sample after ') + ts + ' ' + unit + '?</p>'
          : '<p>' + E(fo[1]) + '</p><p>At a certain temperature, the ' + E(fo[2]) + ' represented by the equation is a first-order reaction with a half-life of ' + Ts + ' ' + unit + '. If the initial concentration of ' + X + ' is ' + A0 + ' M, what is the concentration of ' + X + ' after ' + ts + ' ' + unit + '?</p>'
        var rem = a0 * frac, gone = a0 - rem, cv = decayed ? gone : rem, pool
        if (!decayed) pool = [
          { text: val(rem / 2), v: rem / 2, why: 'This halves the ' + noun + ' ' + (n + 1) + ' times. ' + count + ', so the ' + noun + ' is halved only ' + n + ' times: ' + A0 + ' ' + mu + ' ÷ ' + pw2 + '.' },
          { text: val(a0 * Math.exp(-n)), v: a0 * Math.exp(-n), why: 'This evaluates ' + A0 + ' ' + mu + ' × e<sup>−' + n + '</sup>, which takes the rate constant to be 1/' + HL + '. Because <i>k</i> = 0.693/' + HL + ', the fraction left after ' + n + ' half-lives is (1/2)<sup>' + n + '</sup> = 1/' + pw2 + '.' },
          { text: val(0), v: 0, why: 'This assumes that half of the original amount, ' + val(a0 / 2) + ', is lost in every half-life, so that nothing is left after two half-lives. In a first-order process each half-life removes half of what remains at that time.' },
          { text: val(rem * 2), v: rem * 2, why: 'This halves the ' + noun + ' only ' + (n - 1) + ' time' + (n > 2 ? 's' : '') + '. ' + count + ', so the ' + noun + ' is halved ' + n + ' times: ' + A0 + ' ' + mu + ' ÷ ' + pw2 + '.' },
          { text: val(a0 / (2 * n)), v: a0 / (2 * n), why: 'This divides by 2 × ' + n + ' = ' + 2 * n + '. Halving ' + n + ' times in a row divides by 2<sup>' + n + '</sup> = ' + pw2 + ', not by ' + 2 * n + '.' },
          { text: val(a0 / n), v: a0 / n, why: 'This divides the initial ' + noun + ' by the number of half-lives, ' + n + '. Each half-life divides the ' + noun + ' by 2, so ' + n + ' half-lives divide it by 2<sup>' + n + '</sup> = ' + pw2 + '.' },
          { text: val(gone), v: gone, why: 'This is the amount that has ' + (radio ? 'decayed' : 'reacted') + ', ' + A0 + ' − ' + s3(rem) + ' = ' + val(gone) + '. The question asks for the amount that is left.' }
        ]
        else pool = [
          { text: val(rem), v: rem, why: 'This is the mass that remains after ' + n + ' half-lives, ' + A0 + ' ' + mu + ' ÷ ' + pw2 + '. The mass that has decayed is the rest of the sample, ' + A0 + ' − ' + s3(rem) + ' = ' + val(gone) + '.' },
          { text: val(a0 * (1 - 2 * frac)), v: a0 * (1 - 2 * frac), why: 'This allows for only ' + (n - 1) + ' half-li' + (n > 2 ? 'ves' : 'fe') + '. ' + count + ', so 1/' + pw2 + ' of the sample remains and ' + pct(1 - frac) + ' of it has decayed.' },
          { text: val(a0 * (1 - 1 / n)), v: a0 * (1 - 1 / n), why: 'This takes the fraction remaining after ' + n + ' half-lives to be 1/' + n + '. Each half-life halves what is left, so the fraction remaining is (1/2)<sup>' + n + '</sup> = 1/' + pw2 + '.' },
          { text: val(a0 * (1 - frac / 2)), v: a0 * (1 - frac / 2), why: 'This allows for ' + (n + 1) + ' half-lives. ' + count + ', so 1/' + pw2 + ' of the sample remains and ' + pct(1 - frac) + ' of it has decayed.' },
          { text: val(a0), v: a0, why: 'This assumes that half of the original mass, ' + val(a0 / 2) + ', decays in every half-life, so that the whole sample is gone after two half-lives. Each half-life removes only half of what remains at that time.' },
          { text: val(a0 * (1 - Math.exp(-n))), v: a0 * (1 - Math.exp(-n)), why: 'This takes the fraction remaining to be e<sup>−' + n + '</sup>, which uses 1/' + HL + ' as the rate constant. Because <i>k</i> = 0.693/' + HL + ', the fraction remaining after ' + n + ' half-lives is (1/2)<sup>' + n + '</sup> = 1/' + pw2 + '.' }
        ]
        return { stem: st,
          correct: { text: val(cv), v: cv, why: count + ', so the fraction remaining is (1/2)<sup>' + n + '</sup> = 1/' + pw2 + (decayed ? ', which leaves ' + val(rem) + '; the rest of the ' + A0 + ' ' + mu + ' has decayed.' : ', and ' + A0 + ' ' + mu + ' ÷ ' + pw2 + ' gives this value.') },
          wrong: apart(cv, pool, 0.02),
          solution: '<p>For a first-order process the half-life is constant, so count half-lives: ' + ts + ' ' + unit + ' ÷ ' + Ts + ' ' + unit + ' = ' + n + ' half-lives.</p><p>Each half-life leaves half of what was present at its start, so the fraction remaining is (1/2)<sup>' + n + '</sup> = 1/' + pw2 + '. Amount remaining = ' + A0 + ' ' + mu + ' × 1/' + pw2 + ' = ' + val(rem) + '.' + (decayed ? ' Mass decayed = ' + A0 + ' ' + mu + ' − ' + val(rem) + ' = ' + val(gone) + '.' : '') + '</p>',
          takeaway: 'For first-order decay, divide the elapsed time by the half-life and halve the amount that many times: fraction left = (1/2) to the power n.' }
      }

      if (mode === 'time') {
        var giveK = h.chance(0.4), kR = h.roundSig(0.693 / T, 3), Th = giveK ? 0.693 / kR : T, phr = n <= 4 ? h.pick(['left', 'gone', 'fromto']) : h.pick(['left', 'fromto']), q, b0, B0, B1, bu
        if (radio) { bu = h.pick(['mg', 'μg']); b0 = h.step(16, 96, 8) } else { bu = 'M'; b0 = h.step(0.08, 0.96, 0.08) }
        B0 = s3(b0) + ' ' + bu; B1 = s3(b0 * frac) + ' ' + bu
        if (phr === 'left') q = radio ? 'How much time is required for the mass of ' + X + ' in a sample to fall to ' + pct(frac) + ' of its initial value?' : 'How much time is required for the concentration of ' + X + ' to fall to ' + pct(frac) + ' of its initial value?'
        else if (phr === 'gone') q = radio ? 'How much time is required for ' + pct(1 - frac) + ' of the ' + X + ' in a sample to decay?' : 'How much time is required for ' + pct(1 - frac) + ' of the ' + X + ' initially present to react?'
        else q = radio ? 'How much time is required for the mass of ' + X + ' in a sample to decrease from ' + B0 + ' to ' + B1 + '?' : 'How much time is required for the concentration of ' + X + ' to decrease from ' + B0 + ' to ' + B1 + '?'
        var given = giveK ? 'a rate constant of ' + s3(kR) + ' ' + kU : 'a half-life of ' + Ts + ' ' + unit
        var st2 = radio ? '<p>The radioactive decay of ' + X + ' is a first-order process with ' + given + '. ' + q + '</p>'
          : '<p>' + E(fo[1]) + '</p><p>At a certain temperature, the ' + E(fo[2]) + ' represented by the equation is a first-order reaction with ' + given + '. ' + q + '</p>'
        // With k given, the half-life is shown to 4 significant figures so that n × (shown half-life) rounds to the key.
        var tv = function (x) { return s3(x) + ' ' + unit }, ths = giveK ? h.sig(Th, 4) : Ts, tc = n * Th
        if (giveK && s3(n * h.roundSig(Th, 4)) !== s3(tc)) return null
        var fracTxt = phr === 'fromto' ? 'The amount falls to ' + s3(b0 * frac) + ' ÷ ' + s3(b0) + ' = 1/' + pw2 + ' of its initial value' : phr === 'gone' ? 'When ' + pct(1 - frac) + ' has ' + (radio ? 'decayed' : 'reacted') + ', ' + pct(frac) + ' = 1/' + pw2 + ' remains' : 'A fraction of ' + pct(frac) + ' is 1/' + pw2
        var halves = '1/' + pw2 + ' = (1/2)<sup>' + n + '</sup>', poolT = [
          { text: tv((n - 1) * Th), v: (n - 1) * Th, why: 'This is ' + (n - 1) + ' half-li' + (n > 2 ? 'ves' : 'fe') + ', after which 1/' + pw2 / 2 + ' of the original amount would remain. Reaching ' + halves + ' takes ' + n + ' half-lives of ' + ths + ' ' + unit + '.' },
          { text: tv(2 * (1 - frac) * Th), v: 2 * (1 - frac) * Th, why: 'This assumes a constant rate of loss of 50% per half-life, so that losing ' + pct(1 - frac) + ' would take ' + String(h.clean(2 * (1 - frac))) + ' half-lives. In a first-order process each half-life removes half of what is left, so ' + n + ' half-lives are needed.' },
          { text: tv((n + 1) * Th), v: (n + 1) * Th, why: 'This is ' + (n + 1) + ' half-lives, after which only 1/' + pw2 * 2 + ' of the original amount would remain. Reaching ' + halves + ' takes ' + n + ' half-lives of ' + ths + ' ' + unit + '.' },
          { text: tv(pw2 * Th), v: pw2 * Th, why: 'This multiplies the half-life by ' + pw2 + ', the factor by which the amount decreases. A decrease by a factor of ' + pw2 + ' = 2<sup>' + n + '</sup> takes ' + n + ' successive halvings, so ' + n + ' half-lives.' }
        ]
        if (giveK) {
          poolT.push({ text: tv(n / kR), v: n / kR, why: 'This uses 1/<i>k</i> = ' + s3(1 / kR) + ' ' + unit + ' as the half-life. The half-life of a first-order process is 0.693/<i>k</i> = ' + ths + ' ' + unit + ', and ' + n + ' half-lives are needed.' })
          poolT.push({ text: tv(Th), v: Th, why: 'This is a single half-life, 0.693/<i>k</i>, after which one-half of the original amount remains. Reaching ' + halves + ' takes ' + n + ' half-lives.' })
        } else {
          poolT.push({ text: tv((1 - frac) * Th), v: (1 - frac) * Th, why: 'This multiplies the half-life by the fraction that is lost, ' + String(h.clean(1 - frac)) + '. The time is found by counting halvings: ' + halves + ', so ' + n + ' half-lives are needed.' })
          poolT.push({ text: tv(n * Th / 0.693), v: n * Th / 0.693, why: 'This divides ' + n + ' half-lives by 0.693. The factor 0.693 relates the half-life to the rate constant and is not needed when the half-life itself is given: the time is ' + n + ' × ' + ths + ' ' + unit + '.' })
        }
        return { stem: st2,
          correct: { text: tv(tc), v: tc, why: fracTxt + ', and ' + halves + ', so ' + n + ' half-lives of ' + ths + ' ' + unit + ' are needed.' },
          wrong: apart(tc, poolT, 0.02),
          solution: (giveK ? '<p>First find the half-life: ' + HL + ' = 0.693/<i>k</i> = 0.693 ÷ ' + s3(kR) + ' ' + kU + ' = ' + ths + ' ' + unit + '.</p>' : '') + '<p>' + fracTxt + '. Because the half-life of a first-order process is constant, count the halvings: ' + halves + ', so ' + n + ' half-lives must pass.</p><p>Time = ' + n + ' × ' + ths + ' ' + unit + ' = ' + tv(tc) + '.' + (giveK ? ' (The integrated rate law gives the same result: <i>t</i> = ln(' + pw2 + ')/<i>k</i>.)' : '') + '</p>',
          takeaway: 'Write the fraction remaining as a power of one-half; the exponent is the number of half-lives that have passed.' }
      }

      // mode 'kt': k from the half-life, or the half-life from k
      var toK = h.chance(0.5), proc = radio ? 'radioactive decay of ' + X : E(fo[2]), head = radio ? '<p>' : '<p>' + E(fo[1]) + '</p><p>At a certain temperature, '
      if (toK) {
        var kc = 0.693 / T, kv = function (x) { return s3(x) + ' ' + kU }
        return { stem: head + (radio ? 'The ' : 'the ') + proc + (radio ? ' is a first-order process with a half-life of ' + Ts + ' ' + unit + '. What is the rate constant for the decay?</p>' : ' represented by the equation is a first-order reaction with a half-life of ' + Ts + ' ' + unit + '. What is the rate constant, <i>k</i>, for the reaction at this temperature?</p>'),
          correct: { text: kv(kc), v: kc, why: 'For a first-order process <i>k</i> = 0.693/' + HL + ' = 0.693 ÷ ' + Ts + ' ' + unit + '.' },
          wrong: apart(kc, [
            { text: kv(0.5 / T), v: 0.5 / T, why: 'This divides 0.5 by the half-life, using the fraction one-half in place of ln 2 = 0.693. The relation is <i>k</i> = 0.693/' + HL + ' = 0.693 ÷ ' + Ts + ' ' + unit + '.' },
            { text: kv(0.301 / T), v: 0.301 / T, why: 'This uses 0.301, the base-10 logarithm of 2. The half-life relation comes from the natural logarithm, ln 2 = 0.693, so <i>k</i> = 0.693 ÷ ' + Ts + ' ' + unit + '.' },
            { text: kv(1 / T), v: 1 / T, why: 'This is 1 ÷ ' + Ts + ' ' + unit + '; the factor 0.693 was left out. For a first-order process <i>k</i> = 0.693/' + HL + '.' },
            { text: kv(1 / (0.693 * T)), v: 1 / (0.693 * T), why: 'This is 1 ÷ (0.693 × ' + Ts + ' ' + unit + '), which puts 0.693 in the denominator. In <i>k</i> = 0.693/' + HL + ' the 0.693 is in the numerator.' },
            { text: kv(0.693 * T), v: 0.693 * T, why: 'This multiplies 0.693 by the half-life. The relation ' + HL + ' = 0.693/<i>k</i> rearranges to <i>k</i> = 0.693 ÷ ' + Ts + ' ' + unit + '; a product would not have units of ' + kU + '.' },
            { text: kv(T / 0.693), v: T / 0.693, why: 'This is the half-life divided by 0.693, the reciprocal of the correct ratio. The relation ' + HL + ' = 0.693/<i>k</i> rearranges to <i>k</i> = 0.693 ÷ ' + Ts + ' ' + unit + '.' }
          ], 0.02),
          solution: '<p>For a first-order process the half-life and the rate constant are related by ' + HL + ' = 0.693/<i>k</i>, where 0.693 = ln 2.</p><p>Rearranging, <i>k</i> = 0.693/' + HL + ' = 0.693 ÷ ' + Ts + ' ' + unit + ' = ' + kv(kc) + '. The units are reciprocal time because the half-life is a time.</p>',
          takeaway: 'For first-order processes k = 0.693 ÷ half-life, with units of reciprocal time.' }
      }
      var kG = radio ? h.roundSig(0.693 / T, 3) : h.roundSig(0.693 / T, 2), KG = s3(kG), hc = 0.693 / kG, hv = function (x) { return s3(x) + ' ' + unit }
      return { stem: head + (radio ? 'The ' : 'the ') + proc + (radio ? ' is a first-order process with a rate constant of ' + KG + ' ' + kU + '. What is the half-life of ' + X + '?</p>' : ' represented by the equation is a first-order reaction with a rate constant of ' + KG + ' ' + kU + '. What is the half-life of the reaction at this temperature?</p>'),
        correct: { text: hv(hc), v: hc, why: 'For a first-order process ' + HL + ' = 0.693/<i>k</i> = 0.693 ÷ ' + KG + ' ' + kU + '.' },
        wrong: apart(hc, [
          { text: hv(0.5 / kG), v: 0.5 / kG, why: 'This divides 0.5 by the rate constant, using the fraction one-half in place of ln 2 = 0.693. The relation is ' + HL + ' = 0.693/<i>k</i> = 0.693 ÷ ' + KG + ' ' + kU + '.' },
          { text: hv(0.301 / kG), v: 0.301 / kG, why: 'This uses 0.301, the base-10 logarithm of 2. The half-life relation comes from the natural logarithm, ln 2 = 0.693, so ' + HL + ' = 0.693 ÷ ' + KG + ' ' + kU + '.' },
          { text: hv(0.693 * kG), v: 0.693 * kG, why: 'This multiplies 0.693 by the rate constant. The half-life is 0.693 divided by <i>k</i>; a product of 0.693 and ' + KG + ' ' + kU + ' would not have units of time.' },
          { text: hv(kG / 0.693), v: kG / 0.693, why: 'This is the rate constant divided by 0.693, the reciprocal of the correct ratio. The half-life is 0.693 ÷ ' + KG + ' ' + kU + '.' },
          { text: hv(1 / kG), v: 1 / kG, why: 'This is 1 ÷ ' + KG + ' ' + kU + '; the factor 0.693 was left out. For a first-order process ' + HL + ' = 0.693/<i>k</i>.' },
          { text: hv(1 / (0.693 * kG)), v: 1 / (0.693 * kG), why: 'This is 1 ÷ (0.693 × ' + KG + ' ' + kU + '), which puts 0.693 in the denominator. In ' + HL + ' = 0.693/<i>k</i> the 0.693 is in the numerator.' }
        ], 0.02),
        solution: '<p>For a first-order process the half-life depends only on the rate constant: ' + HL + ' = 0.693/<i>k</i>, where 0.693 = ln 2.</p><p>' + HL + ' = 0.693 ÷ ' + KG + ' ' + kU + ' = ' + hv(hc) + '. The half-life does not depend on the starting amount, which is why none is given.</p>',
        takeaway: 'For first-order processes half-life = 0.693 ÷ k, whatever the starting amount.' }
    }
  })

  // ---- 5.3 integrated rate laws from a data table ----
  // Reactions with their real orders in the reactant that is followed; ctx is added after "took place".
  var INT_RX = [
    { o: 0, sp: 'NH3', eq: '2 NH3(g) → N2(g) + 3 H2(g)', ctx: ' on a hot tungsten surface' },
    { o: 0, sp: 'N2O', eq: '2 N2O(g) → 2 N2(g) + O2(g)', ctx: ' on a hot platinum surface' },
    { o: 0, sp: 'HI', eq: '2 HI(g) → H2(g) + I2(g)', ctx: ' on a hot gold surface' },
    { o: 1, sp: 'N2O5', eq: '2 N2O5(g) → 4 NO2(g) + O2(g)' }, { o: 1, sp: 'H2O2', eq: '2 H2O2(aq) → 2 H2O(l) + O2(g)' },
    { o: 1, sp: 'SO2Cl2', eq: 'SO2Cl2(g) → SO2(g) + Cl2(g)' }, { o: 1, sp: 'CH3NC', eq: 'CH3NC(g) → CH3CN(g)' },
    { o: 1, sp: 'C2H5Cl', eq: 'C2H5Cl(g) → C2H4(g) + HCl(g)' }, { o: 1, sp: 'C4H8', eq: 'C4H8(g) → 2 C2H4(g)' },
    { o: 2, sp: 'NO2', eq: '2 NO2(g) → 2 NO(g) + O2(g)' }, { o: 2, sp: 'HI', eq: '2 HI(g) → H2(g) + I2(g)', ctx: ' in the gas phase' },
    { o: 2, sp: 'NOBr', eq: '2 NOBr(g) → 2 NO(g) + Br2(g)' }, { o: 2, sp: 'NOCl', eq: '2 NOCl(g) → 2 NO(g) + Cl2(g)' },
    { o: 2, sp: 'C4H6', eq: '2 C4H6(g) → C8H12(g)' }, { o: 2, sp: 'C2F4', eq: '2 C2F4(g) → C4F8(g)' }
  ]
  var INT_GEN = [{ sp: 'A', eq: 'A(g) → B(g) + C(g)' }, { sp: 'X', eq: 'X(aq) → Y(aq) + Z(aq)' }, { sp: 'A', eq: '2 A(g) → B(g)' }, { sp: 'R', eq: 'R(aq) → 2 P(aq)' }, { sp: 'X', eq: 'X(g) → 2 Y(g)' }]

  Gen.define({
    id: 'u5-integrated', topic: '5.3', also: ['5.2'], skill: 'data', difficulty: 3, title: 'Order, k or a later concentration from a table of [A], ln[A] and 1/[A]',
    make: function (h) {
      var real = h.chance(0.6), rx = h.pick(real ? INT_RX : INT_GEN), o = real ? rx.o : h.int(0, 2), mode = h.pick(['order', 'k', 'k', 'conc', 'conc'])
      var tu = h.pick(['s', 's', 'min']), dt = tu === 's' ? h.pick([10, 20, 25, 50, 100, 200, 500]) : h.pick([2, 5, 10, 20]), tot = 4 * dt
      function exact3(x) { return Math.abs(h.roundSig(x, 3) - x) <= 1e-9 * Math.abs(x) }
      var A = [], L = [], U = [], k, i, a0
      if (o === 0) {
        a0 = h.pick([0.100, 0.200, 0.250, 0.400, 0.500, 0.800, 1.00]); var d = h.pick([0.08, 0.10, 0.12, 0.125, 0.14])
        for (i = 0; i < 5; i++) A.push(h.clean(a0 * (1 - d * i)))
        if (!A.every(exact3)) return null
        k = h.clean(a0 * d / dt)
      } else if (o === 1) {
        a0 = h.pick([0.100, 0.200, 0.250, 0.400, 0.500, 0.800, 1.00]); var x = h.step(0.15, 0.30, 0.01), L0 = Math.round(Math.log(a0) * 1000) / 1000
        for (i = 0; i < 5; i++) { L.push(h.clean(L0 - x * i)); A.push(Math.exp(L[i])) }
        k = h.clean(x / dt)
      } else {
        var u0 = h.pick([1.00, 1.25, 2.00, 2.50, 4.00, 5.00, 10.0]), gq = h.pick([0.2, 0.25, 0.3, 0.4, 0.5])
        for (i = 0; i < 5; i++) { U.push(h.clean(u0 * (1 + gq * i))); A.push(1 / U[i]) }
        if (!U.every(exact3)) return null
        k = h.clean(u0 * gq / dt)
      }
      if (!exact3(k)) return null
      if (o !== 1) L = A.map(function (v) { return Math.log(v) })
      if (o !== 2) U = A.map(function (v) { return 1 / v })
      // numbers as printed in the table
      var Ad = A.map(function (v) { return h.roundSig(v, 3) }), Ld = L.map(function (v) { return Math.round(v * 1000) / 1000 }), Ud = U.map(function (v) { return h.roundSig(v, 3) })
      var As = A.map(function (v) { return h.sig(v, 3) }), Ls = L.map(function (v) { return h.fix(v, 3) }), Us = U.map(function (v) { return h.sig(v, 3) })
      var X = E(rx.sp), col = ['[' + X + ']', 'ln[' + X + ']', '1/[' + X + ']'], cu = [' M', '', ' M<sup>−1</sup>'], T = function (j) { return h.fix(j * dt, 0) }
      var table = { type: 'table',
        alt: 'Table of time, concentration of ' + plainTxt(X) + ', its natural logarithm and its reciprocal. ' + A.map(function (v, j) { return 'At ' + T(j) + ' ' + tu + ': ' + As[j] + ' M, ln ' + Ls[j] + ', reciprocal ' + Us[j] + ' per M.' }).join(' '),
        headers: ['Time (' + tu + ')', col[0] + ' (M)', col[1], col[2] + ' (M<sup>−1</sup>)'],
        rows: A.map(function (v, j) { return [T(j), As[j], Ls[j], Us[j]] }) }
      var stem = '<p>' + E(rx.eq) + '</p><p>' + h.pick([
        'The concentration of ' + X + ' was measured every ' + dt + ' ' + tu + ' as the reaction represented by the equation took place' + (rx.ctx || '') + ' at a constant temperature. The data, with the calculated values of ' + col[1] + ' and ' + col[2] + ', are shown in the table below.',
        'A chemist followed the reaction represented by the equation' + (rx.ctx || '') + ' at a constant temperature by measuring the concentration of ' + X + ' every ' + dt + ' ' + tu + '. The table below shows the data and the calculated values of ' + col[1] + ' and ' + col[2] + '.',
        'In a kinetics experiment at a constant temperature, the reaction represented by the equation was carried out' + (rx.ctx || '') + ' and the concentration of ' + X + ' was recorded every ' + dt + ' ' + tu + '. The data are shown in the table below, with the calculated values of ' + col[1] + ' and ' + col[2] + '.'
      ]) + '</p>'
      // change of column j over interval n (1–4), as a positive number printed like the column
      function decs(a, b) { return Math.min((a.split('.')[1] || '').length, (b.split('.')[1] || '').length) }
      function chg(j, n) { return j === 0 ? h.fix(Ad[n - 1] - Ad[n], decs(As[n - 1], As[n])) : j === 1 ? h.fix(Ld[n - 1] - Ld[n], 3) : h.fix(Ud[n] - Ud[n - 1], decs(Us[n - 1], Us[n])) }
      var verb = ['decreases', 'decreases', 'increases']
      function uneven(j) { return col[j] + ' changes by ' + chg(j, 1) + cu[j] + ' in the first interval and by ' + chg(j, 4) + cu[j] + ' in the last' }
      var even = col[o] + ' ' + verb[o] + ' by ' + chg(o, 1) + cu[o] + ' in every ' + dt + '-' + tu + ' interval'
      var KU = [kUnit(0, tu), kUnit(1, tu), kUnit(2, tu)], plotOf = ['[' + X + '] versus time', 'ln[' + X + '] versus time', '1/[' + X + '] versus time']
      var ident = '<p>Look for the column that changes by a constant amount in equal time intervals: ' + even + ', while ' + uneven((o + 1) % 3) + ' and ' + uneven((o + 2) % 3) + '. A linear plot of ' + plotOf[o] + ' means the reaction is ' + ORD[o] + ' order in ' + X + '.</p>'

      if (mode === 'order') {
        var desc = [0, 1, 2].map(function (j) { return col[j] + ' ' + verb[j] + ' by the same amount in each time interval' }), wr = []
        ;[0, 1, 2].forEach(function (p) {
          if (p === o) return
          wr.push({ text: cap(ORD[p]) + ' order, because ' + desc[p], why: 'A constant change in ' + col[p] + ' would mean ' + ORD[p] + ' order, but ' + uneven(p) + ', so that column is not linear in time. The column with a constant change is ' + col[o] + '.' })
          wr.push({ text: cap(ORD[p]) + ' order, because ' + desc[o], why: 'The observation is true: ' + even + '. But a linear plot of ' + plotOf[o] + ' identifies a ' + ORD[o] + '-order reaction; ' + ORD[p] + ' order would require ' + col[p] + ' to change by a constant amount.' })
          wr.push({ text: cap(ORD[o]) + ' order, because ' + desc[p], why: 'The reaction is ' + ORD[o] + ' order, but this evidence is false: ' + uneven(p) + '. What identifies the order is the constant change of ' + chg(o, 1) + cu[o] + ' in ' + col[o] + '.' })
        })
        return { difficulty: 2, stem: stem, figures: [table], ask: '<p>Which of the following gives the order of the reaction with respect to ' + X + ' and correct evidence for it from the table?</p>',
          correct: { text: cap(ORD[o]) + ' order, because ' + desc[o], why: 'Only ' + col[o] + ' changes by a constant amount (' + chg(o, 1) + cu[o] + ' in every ' + dt + '-' + tu + ' interval), and a linear plot of ' + plotOf[o] + ' is the signature of a ' + ORD[o] + '-order reaction.' },
          wrong: wr,
          solution: ident + '<p>The three tests are: [A] versus time is linear for zero order, ln[A] versus time is linear for first order, and 1/[A] versus time is linear for second order. Only one of the three columns can change by equal steps for a given set of data.</p>',
          takeaway: 'Equal steps in [A] mean zero order, equal steps in ln[A] mean first order, and equal steps in 1/[A] mean second order.' }
      }

      var mA = (Ad[0] - Ad[4]) / tot, mL = (Ld[0] - Ld[4]) / tot, mU = (Ud[4] - Ud[0]) / tot, mag = [mA, mL, mU]
      var first = [As[0], Ls[0], Us[0]], last = [As[4], Ls[4], Us[4]]
      function kv(v, unit) { return h.sig(v, 3) + ' ' + unit }
      var kLine = 'The slope of the line is ' + (o === 2 ? '' : '−') + chg(o, 1) + cu[o] + ' ÷ ' + dt + ' ' + tu + ' = ' + (o === 2 ? '' : '−') + kv(k, KU[o]) + ', and ' + (o === 2 ? 'for second order the slope is +<i>k</i>' : 'for ' + ORD[o] + ' order the slope is −<i>k</i>') + ', so <i>k</i> = ' + kv(k, KU[o]) + '.'
      if (mode === 'k') {
        var pool = [], step1 = Number(chg(o, 1).replace('−', '-'))
        if (o < 2) pool.push({ text: kv(-k, KU[o]), v: -k, why: 'This is the slope of the plot of ' + plotOf[o] + ', which is negative because ' + col[o] + ' falls. For ' + ORD[o] + ' order the slope equals −<i>k</i>, so the rate constant is the positive value ' + kv(k, KU[o]) + '.' })
        ;[0, 1, 2].forEach(function (j) {
          if (j === o) return
          pool.push({ text: kv(mag[j], KU[j]), v: mag[j], why: 'This is the average change in ' + col[j] + ' per ' + tu + ' over the table (from ' + first[j] + ' to ' + last[j] + ' in ' + tot + ' ' + tu + '). But ' + uneven(j) + ', so the reaction is not ' + ORD[j] + ' order; the column with a constant slope is ' + col[o] + '.' })
        })
        pool.push({ text: kv(4 * k, KU[o]), v: 4 * k, why: 'This divides the total change in ' + col[o] + ' over the table (from ' + first[o] + ' to ' + last[o] + ') by a single interval of ' + dt + ' ' + tu + '. That change took ' + tot + ' ' + tu + '.' })
        pool.push({ text: kv(k / 4, KU[o]), v: k / 4, why: 'This divides the change in ' + col[o] + ' during one interval, ' + chg(o, 1) + cu[o] + ', by the total time of ' + tot + ' ' + tu + '. One interval lasts only ' + dt + ' ' + tu + '.' })
        pool.push({ text: kv(step1, KU[o]), v: step1, why: 'This is the change in ' + col[o] + ' during one interval, not divided by time. The slope is that change divided by the length of the interval, ' + dt + ' ' + tu + '.' })
        pool = apart(k, pool, 0.03)
        var wu = h.pick([0, 1, 2].filter(function (j) { return j !== o }))
        pool.push({ text: kv(k, KU[wu]), v: k * (1 + (wu > o ? 1e-9 : -1e-9)), why: 'The number is right but the units are not: ' + KU[wu] + ' belongs to a ' + ORD[wu] + '-order rate constant. The slope of ' + plotOf[o] + ' has units of ' + (o === 0 ? 'M/' + tu : o === 1 ? '1/' + tu + ' (a logarithm has no units)' : 'M<sup>−1</sup>/' + tu) + ', which is ' + KU[o] + '.' })
        return { stem: stem, figures: [table], ask: '<p>Based on the data in the table, what is the value of the rate constant, <i>k</i>, for the reaction at this temperature?</p>',
          correct: { text: kv(k, KU[o]), v: k, why: 'In the table, ' + even + ', so the reaction is ' + ORD[o] + ' order and <i>k</i> is the size of the slope of ' + plotOf[o] + ', ' + chg(o, 1) + cu[o] + ' ÷ ' + dt + ' ' + tu + '.' },
          wrong: pool,
          solution: ident + '<p>' + kLine + '</p>',
          takeaway: 'Find the column that changes linearly with time; the size of its slope is k, and its units give the units of k.' }
      }

      // mode 'conc': concentration at a later time
      var m = o === 0 ? h.pick([5, 6]) : h.pick([6, 8, 10]), t = m * dt, TS = h.fix(t, 0)
      var model = [function (tt) { return Ad[0] - mA * tt }, function (tt) { return Math.exp(Ld[0] - mL * tt) }, function (tt) { return 1 / (Ud[0] + mU * tt) }]
      var cv = model[o](t), cvS = h.sig(cv, 3), val = function (v) { return h.sig(v, 3) + ' M' }, poolC = []
      ;[0, 1, 2].forEach(function (j) {
        if (j === o) return
        poolC.push({ text: val(model[j](t)), v: model[j](t), why: 'This extends the ' + col[j] + ' column as if it changed at a constant rate, which is a ' + ORD[j] + '-order treatment. But ' + uneven(j) + '; the column that is linear in time is ' + col[o] + '.' })
      })
      poolC.push({ text: val(model[o](t - dt)), v: model[o](t - dt), why: 'This is the concentration at ' + h.fix(t - dt, 0) + ' ' + tu + ', one ' + dt + '-' + tu + ' interval before the time asked for. From the last row of the table (' + T(4) + ' ' + tu + ') to ' + TS + ' ' + tu + ' is ' + (m - 4) + ' more intervals.' })
      poolC.push({ text: val(model[o](t + dt)), v: model[o](t + dt), why: 'This is the concentration at ' + h.fix(t + dt, 0) + ' ' + tu + ', one ' + dt + '-' + tu + ' interval after the time asked for. From the last row of the table (' + T(4) + ' ' + tu + ') to ' + TS + ' ' + tu + ' is ' + (m - 4) + ' more intervals.' })
      if (o !== 0) poolC.push({ text: val(Ad[4] - (Ad[3] - Ad[4]) * (m - 4)), v: Ad[4] - (Ad[3] - Ad[4]) * (m - 4), why: 'This continues the last decrease in the table, ' + chg(0, 4) + ' M per interval, for ' + (m - 4) + ' more intervals. The decrease in ' + col[0] + ' keeps getting smaller as the reactant is used up; only ' + col[o] + ' changes by a constant amount.' })
      if (o === 0) poolC.push({ text: val(Ad[0] + mA * t), v: Ad[0] + mA * t, why: 'This adds <i>kt</i> to the initial concentration instead of subtracting it, which gives more ' + X + ' than at the start. The reactant is consumed: ' + col[0] + ' = ' + As[0] + ' M − <i>kt</i>.' })
      if (o === 1) poolC.push({ text: val(Math.exp(Ld[0] + mL * t)), v: Math.exp(Ld[0] + mL * t), why: 'This adds <i>kt</i> to ' + col[1] + ' instead of subtracting it, which gives more ' + X + ' than at the start. The reactant is consumed: ' + col[1] + ' = ' + Ls[0] + ' − <i>kt</i>.' })
      if (o === 2) poolC.push({ text: val(Ud[0] + mU * t), v: Ud[0] + mU * t, why: 'This is the value of ' + col[2] + ' at ' + TS + ' ' + tu + ', ' + h.sig(Ud[0] + mU * t, 3) + ' M<sup>−1</sup>, labeled as a concentration. The concentration is the reciprocal of that number.' })
      poolC.push({ text: val(Ad[0] - cv), v: Ad[0] - cv, why: 'This is the concentration of ' + X + ' that has reacted by ' + TS + ' ' + tu + ', ' + As[0] + ' M − ' + cvS + ' M. The question asks for the concentration that remains.' })
      var work = o === 0 ? col[0] + ' = ' + col[0] + '<sub>0</sub> − <i>kt</i> = ' + As[0] + ' M − (' + kv(k, KU[0]) + ')(' + TS + ' ' + tu + ') = ' + cvS + ' M.'
        : o === 1 ? col[1] + ' = ' + col[1] + '<sub>0</sub> − <i>kt</i> = ' + Ls[0] + ' − (' + kv(k, KU[1]) + ')(' + TS + ' ' + tu + ') = ' + h.fix(Ld[0] - mL * t, 3) + ', so ' + col[0] + ' = e<sup>' + h.fix(Ld[0] - mL * t, 3) + '</sup> = ' + cvS + ' M.'
        : col[2] + ' = ' + col[2] + '<sub>0</sub> + <i>kt</i> = ' + Us[0] + ' M<sup>−1</sup> + (' + kv(k, KU[2]) + ')(' + TS + ' ' + tu + ') = ' + h.sig(Ud[0] + mU * t, 3) + ' M<sup>−1</sup>, so ' + col[0] + ' = 1 ÷ ' + h.sig(Ud[0] + mU * t, 3) + ' M<sup>−1</sup> = ' + cvS + ' M.'
      return { stem: stem, figures: [table], ask: '<p>If the reaction continues under the same conditions, what will the concentration of ' + X + ' be at a time of ' + TS + ' ' + tu + '?</p>',
        correct: { text: val(cv), v: cv, why: 'Only ' + col[o] + ' changes by a constant amount (' + chg(o, 1) + cu[o] + ' per interval), so the reaction is ' + ORD[o] + ' order; continuing that column to ' + TS + ' ' + tu + (o === 0 ? '' : ' and converting back to a concentration') + ' gives this value.' },
        wrong: apart(cv, poolC, 0.03, true),
        solution: ident + '<p>' + kLine + '</p><p>' + work + '</p>',
        takeaway: 'Identify the order from the linear column, then use that integrated rate law, and only that one, to extrapolate.' }
    }
  })

  // ---- 5.1 relative rates from the balanced equation ----
  // Terms are [coefficient, formula, state]; only (g) and (aq) species are used in the question.
  var REL = [
    { L: [[2, 'N2O5', 'g']], R: [[4, 'NO2', 'g'], [1, 'O2', 'g']] },
    { L: [[1, 'N2', 'g'], [3, 'H2', 'g']], R: [[2, 'NH3', 'g']] },
    { L: [[4, 'NH3', 'g'], [5, 'O2', 'g']], R: [[4, 'NO', 'g'], [6, 'H2O', 'g']] },
    { L: [[2, 'H2O2', 'aq']], R: [[2, 'H2O', 'l'], [1, 'O2', 'g']], mol: true },
    { L: [[2, 'NO', 'g'], [1, 'O2', 'g']], R: [[2, 'NO2', 'g']] },
    { L: [[2, 'SO2', 'g'], [1, 'O2', 'g']], R: [[2, 'SO3', 'g']] },
    { L: [[2, 'C2H6', 'g'], [7, 'O2', 'g']], R: [[4, 'CO2', 'g'], [6, 'H2O', 'g']] },
    { L: [[1, 'C3H8', 'g'], [5, 'O2', 'g']], R: [[3, 'CO2', 'g'], [4, 'H2O', 'g']] },
    { L: [[2, 'NOCl', 'g']], R: [[2, 'NO', 'g'], [1, 'Cl2', 'g']] },
    { L: [[4, 'HBr', 'g'], [1, 'O2', 'g']], R: [[2, 'Br2', 'g'], [2, 'H2O', 'g']] },
    { L: [[2, 'O3', 'g']], R: [[3, 'O2', 'g']] },
    { L: [[4, 'PH3', 'g']], R: [[1, 'P4', 'g'], [6, 'H2', 'g']] },
    { L: [[2, 'NO', 'g'], [2, 'H2', 'g']], R: [[1, 'N2', 'g'], [2, 'H2O', 'g']] },
    { L: [[1, 'CH4', 'g'], [2, 'O2', 'g']], R: [[1, 'CO2', 'g'], [2, 'H2O', 'g']] },
    { L: [[2, 'N2O', 'g']], R: [[2, 'N2', 'g'], [1, 'O2', 'g']] },
    { L: [[2, 'C4H10', 'g'], [13, 'O2', 'g']], R: [[8, 'CO2', 'g'], [10, 'H2O', 'g']] },
    { L: [[4, 'NO2', 'g'], [1, 'O2', 'g']], R: [[2, 'N2O5', 'g']] },
    { L: [[2, 'NO2', 'g'], [1, 'F2', 'g']], R: [[2, 'NO2F', 'g']] },
    { L: [[1, 'BrO3^−', 'aq'], [5, 'Br^−', 'aq'], [6, 'H^+', 'aq']], R: [[3, 'Br2', 'aq'], [3, 'H2O', 'l']] },
    { L: [[1, 'S2O8^2−', 'aq'], [3, 'I^−', 'aq']], R: [[2, 'SO4^2−', 'aq'], [1, 'I3^−', 'aq']] },
    { L: [[3, 'ClO^−', 'aq']], R: [[1, 'ClO3^−', 'aq'], [2, 'Cl^−', 'aq']] },
    { L: [[2, 'H2S', 'g'], [3, 'O2', 'g']], R: [[2, 'SO2', 'g'], [2, 'H2O', 'g']] },
    { L: [[1, 'H2', 'g'], [2, 'ICl', 'g']], R: [[1, 'I2', 'g'], [2, 'HCl', 'g']] }
  ]
  function relTerm(t) { return (t[0] > 1 ? t[0] + ' ' : '') + E(t[1]) + '(' + t[2] + ')' }

  Gen.define({
    id: 'u5-relative-rates', topic: '5.1', skill: 'calc', difficulty: 1, title: 'Rates of consumption and formation related by coefficients',
    make: function (h) {
      var rx = h.pick(REL), eq = rx.L.map(relTerm).join(' + ') + ' → ' + rx.R.map(relTerm).join(' + ')
      var sp = rx.L.map(function (t) { return { c: t[0], m: E(t[1]), st: t[2], re: true } }).concat(rx.R.map(function (t) { return { c: t[0], m: E(t[1]), st: t[2], re: false } })).filter(function (x) { return x.st !== 'l' && x.st !== 's' })
      var pairs = []
      sp.forEach(function (a) { sp.forEach(function (b) { if (a !== b && a.c !== b.c) pairs.push([a, b]) }) })
      var pr = h.pick(pairs), G = pr[0], T = pr[1], ratio = T.c / G.c, third = sp.filter(function (x) { return x !== G && x !== T && x.c !== T.c })[0]
      var mode = rx.mol ? 'plain' : h.pick(['plain', 'plain', 'plain', 'signed', 'signed', 'avg']), u = rx.mol ? 'mol/s' : h.pick(['M/s', 'M/s', 'M/min'])
      function verb(x) { return x.re ? 'consumed' : 'formed' }
      function s3(x) { return h.sig(x, 3) }
      var rel = 'The equation shows that ' + G.c + ' mol of ' + G.m + ' ' + (G.re ? 'react' : 'form') + ' for every ' + T.c + ' mol of ' + T.m + ' that ' + (T.re ? 'react' : 'form')
      var fr = T.c + '/' + G.c, inv = G.c + '/' + T.c

      if (mode === 'plain') {
        var r = h.int(10, 99) * Math.pow(10, h.int(-5, -3)), R = s3(r), val = function (x) { return s3(x) + ' ' + u }, cv = r * ratio
        var pool = [
          { text: val(r / ratio), v: r / ratio, why: 'This multiplies the given rate by ' + inv + ', the mole ratio upside down. ' + rel + ', so the rate for ' + T.m + ' is ' + R + ' ' + u + ' × ' + fr + '.' },
          { text: val(r), v: r, why: 'This assumes that every species changes at the same rate. ' + rel + ', so the two rates differ by the factor ' + fr + '.' }
        ]
        if (G.c !== 1) pool.push({ text: val(r * T.c), v: r * T.c, why: 'This multiplies the given rate by the coefficient of ' + T.m + ', ' + T.c + ', without dividing by the coefficient of ' + G.m + ', ' + G.c + '. The conversion factor is the ratio ' + fr + '.' })
        if (T.c !== 1) pool.push({ text: val(r / G.c), v: r / G.c, why: 'This divides the given rate by the coefficient of ' + G.m + ', ' + G.c + ', but does not multiply by the coefficient of ' + T.m + ', ' + T.c + '. The conversion factor is the ratio ' + fr + '.' })
        if (G.c !== 1) pool.push({ text: val(r * G.c), v: r * G.c, why: 'This multiplies the given rate by ' + G.c + ', the coefficient of ' + G.m + ' itself. The coefficient of the given species goes in the denominator of the mole ratio, ' + fr + '.' })
        if (T.c !== 1) pool.push({ text: val(r / T.c), v: r / T.c, why: 'This divides the given rate by ' + T.c + ', the coefficient of ' + T.m + '. The coefficient of the species asked about goes in the numerator of the mole ratio, ' + fr + '.' })
        if (third) pool.push({ text: val(r * third.c / G.c), v: r * third.c / G.c, why: 'This uses the coefficient of ' + third.m + ', ' + third.c + ', where the coefficient of ' + T.m + ', ' + T.c + ', is needed. The result is the rate for ' + third.m + ', not for ' + T.m + '.' })
        return { stem: '<p>' + eq + '</p><p>At a certain instant during the reaction represented by the equation, ' + G.m + ' is being ' + verb(G) + ' at a rate of ' + R + ' ' + u + '. What is the rate at which ' + T.m + ' is being ' + verb(T) + ' at that instant?</p>',
          correct: { text: val(cv), v: cv, why: rel + ', so the rate for ' + T.m + ' is ' + R + ' ' + u + ' × ' + fr + '.' },
          wrong: apart(cv, pool, 0.01, true),
          solution: '<p>Rates of change of different species in the same reaction are related by the coefficients of the balanced equation. ' + rel + '.</p><p>Rate for ' + T.m + ' = ' + R + ' ' + u + ' of ' + G.m + ' × (' + T.c + ' mol ' + T.m + ' ÷ ' + G.c + ' mol ' + G.m + ') = ' + val(cv) + '. The species with the larger coefficient always changes faster.</p>',
          takeaway: 'Convert one species’ rate to another’s with the mole ratio: coefficient wanted over coefficient given.' }
      }

      if (mode === 'signed') {
        var r2 = h.int(10, 99) * Math.pow(10, h.int(-5, -3)), sg = G.re ? -1 : 1, stt = T.re ? -1 : 1, cs = stt * r2 * ratio
        var sv = function (x) { return (x < 0 ? '−' : '+') + s3(Math.abs(x)) + ' ' + u }, D = function (x) { return 'Δ[' + x.m + ']/Δ<i>t</i>' }
        var role = T.m + ' is a ' + (T.re ? 'reactant, so its concentration decreases and ' + D(T) + ' is negative' : 'product, so its concentration increases and ' + D(T) + ' is positive')
        var poolS = [
          { text: sv(-cs), v: -cs, why: 'The size is right but the sign is not. ' + role + '.' },
          { text: sv(stt * r2 / ratio), v: stt * r2 / ratio, why: 'This multiplies ' + s3(r2) + ' ' + u + ' by ' + inv + ', the mole ratio upside down. ' + rel + ', so the factor is ' + fr + '.' },
          { text: sv(sg * r2), v: sg * r2, why: 'This copies the value given for ' + G.m + '. ' + rel + ', so the size changes by the factor ' + fr + '; and ' + role + '.' }
        ]
        if (sg !== stt) poolS.push({ text: sv(stt * r2), v: stt * r2, why: 'The sign is right, but the size is the one given for ' + G.m + '. ' + rel + ', so the size changes by the factor ' + fr + '.' })
        if (G.c !== 1) poolS.push({ text: sv(stt * r2 * T.c), v: stt * r2 * T.c, why: 'This multiplies by the coefficient of ' + T.m + ', ' + T.c + ', without dividing by the coefficient of ' + G.m + ', ' + G.c + '. The conversion factor is the ratio ' + fr + '.' })
        if (T.c !== 1) poolS.push({ text: sv(stt * r2 / G.c), v: stt * r2 / G.c, why: 'This divides by the coefficient of ' + G.m + ', ' + G.c + ', but does not multiply by the coefficient of ' + T.m + ', ' + T.c + '. The conversion factor is the ratio ' + fr + '.' })
        return { stem: '<p>' + eq + '</p><p>At a certain instant during the reaction represented by the equation, the concentration of ' + G.m + ' is changing at the rate ' + D(G) + ' = ' + sv(sg * r2) + '. What is the value of ' + D(T) + ' at that instant?</p>',
          correct: { text: sv(cs), v: cs, why: rel + ', so the size is ' + s3(r2) + ' ' + u + ' × ' + fr + '; ' + role + '.' },
          wrong: apart(cs, poolS, 0.01),
          solution: '<p>Size: ' + rel.charAt(0).toLowerCase() + rel.slice(1) + ', so the concentration of ' + T.m + ' changes ' + fr + ' as fast as that of ' + G.m + ': ' + s3(r2) + ' ' + u + ' × ' + fr + ' = ' + s3(r2 * ratio) + ' ' + u + '.</p><p>Sign: ' + role + '. Therefore ' + D(T) + ' = ' + sv(cs) + '. (' + G.m + ' is a ' + (G.re ? 'reactant' : 'product') + ', which is why its rate of change was given as ' + (G.re ? 'negative' : 'positive') + '.)</p>',
          takeaway: 'Reactant concentrations fall (negative Δ[ ]/Δt) and product concentrations rise (positive); the sizes are in the ratio of the coefficients.' }
      }

      // mode 'avg': average rate from a concentration change, then the mole ratio
      var dc = h.step(0.02, 0.16, 0.01), c1 = G.re ? h.clean(h.step(0.2, 0.9, 0.05)) : h.step(0.05, 0.3, 0.05), c2 = h.clean(G.re ? c1 - dc : c1 + dc), dtm = h.step(10, 120, 5)
      var C1 = h.fix(c1, 3), C2 = h.fix(c2, 3), DC = h.fix(dc, 3), DT = s3(dtm), tu = u === 'M/min' ? 'min' : 's', base = dc / dtm, ca = base * ratio, av = function (x) { return s3(x) + ' ' + u }
      var poolA = [
        { text: av(base), v: base, why: 'This is the average rate for ' + G.m + ', ' + DC + ' M ÷ ' + DT + ' ' + tu + '. ' + rel + ', so the rate for ' + T.m + ' is that value times ' + fr + '.' },
        { text: av(base / ratio), v: base / ratio, why: 'This multiplies the rate for ' + G.m + ', ' + s3(base) + ' ' + u + ', by ' + inv + ', the mole ratio upside down. ' + rel + ', so the factor is ' + fr + '.' },
        { text: av(dc * ratio), v: dc * ratio, why: 'This is the change in the concentration of ' + T.m + ', ' + DC + ' M × ' + fr + ', which is not a rate. A rate is a change in concentration divided by the time it takes, ' + DT + ' ' + tu + '.' },
        { text: av(c2 / dtm * ratio), v: c2 / dtm * ratio, why: 'This divides the final concentration, ' + C2 + ' M, by ' + DT + ' ' + tu + ' and then applies the ratio ' + fr + '. A rate uses the change in concentration, ' + DC + ' M, not the concentration itself.' },
        { text: av(c1 / dtm * ratio), v: c1 / dtm * ratio, why: 'This divides the initial concentration, ' + C1 + ' M, by ' + DT + ' ' + tu + ' and then applies the ratio ' + fr + '. A rate uses the change in concentration, ' + DC + ' M, not the concentration itself.' }
      ]
      if (G.c !== 1) poolA.push({ text: av(base * T.c), v: base * T.c, why: 'This multiplies the rate for ' + G.m + ' by the coefficient of ' + T.m + ', ' + T.c + ', without dividing by the coefficient of ' + G.m + ', ' + G.c + '. The conversion factor is ' + fr + '.' })
      if (T.c !== 1) poolA.push({ text: av(base / G.c), v: base / G.c, why: 'This divides the rate for ' + G.m + ' by its coefficient, ' + G.c + ', but does not multiply by the coefficient of ' + T.m + ', ' + T.c + '. The conversion factor is ' + fr + '.' })
      return { difficulty: 2, stem: '<p>' + eq + '</p><p>As the reaction represented by the equation proceeds, the concentration of ' + G.m + ' ' + (G.re ? 'decreases' : 'increases') + ' from ' + C1 + ' M to ' + C2 + ' M in ' + DT + ' ' + tu + '. What is the average rate of ' + (T.re ? 'consumption' : 'formation') + ' of ' + T.m + ' during this time?</p>',
        correct: { text: av(ca), v: ca, why: 'The average rate for ' + G.m + ' is ' + DC + ' M ÷ ' + DT + ' ' + tu + ' = ' + s3(base) + ' ' + u + ', and multiplying by the mole ratio ' + fr + ' converts it to the rate for ' + T.m + '.' },
        wrong: apart(ca, poolA, 0.015, true),
        solution: '<p>Average rate for ' + G.m + ' = change in concentration ÷ time = (' + (G.re ? C1 + ' M − ' + C2 : C2 + ' M − ' + C1) + ' M) ÷ ' + DT + ' ' + tu + ' = ' + DC + ' M ÷ ' + DT + ' ' + tu + ' = ' + s3(base) + ' ' + u + '.</p><p>' + rel + ', so the rate for ' + T.m + ' = ' + s3(base) + ' ' + u + ' × ' + fr + ' = ' + av(ca) + '.</p>',
        takeaway: 'An average rate is Δ(concentration) ÷ Δ(time); convert between species with the ratio of their coefficients.' }
    }
  })

  // ---- 5.2 units of the rate constant ----
  // Rate laws: equation, terms [[species, order] …], coefficients of the reactants, optional setting.
  var KU_RX = INT_RX.map(function (x) { return { eq: x.eq, t: x.o ? [[x.sp, x.o]] : [], zero: x.o ? null : x.sp, cs: [Number(/^(\d+) /.exec(x.eq) ? /^(\d+) /.exec(x.eq)[1] : 1)], ctx: x.ctx } })
    .concat(IR_REAL.map(function (x) { return { eq: x.eq, t: [[x.A, x.o[0]], [x.B, x.o[1]]].filter(function (q) { return q[1] > 0 }), cs: x.c } }))
  function invUnit(order, t) { var p = order - 1; return (p === 0 ? '' : p === 1 ? 'M·' : 'M<sup>' + (p < 0 ? '−' + (-p) : p) + '</sup>·') + t }
  var KU_TEMP = ['25°C', '35°C', '45°C', '300 K', '350 K', '400 K', '500 K', '600 K']
  var KU_TEMP_AQ = ['25°C', '35°C', '45°C', '300 K', '350 K']   // aqueous solutions stay below the boiling point of water

  Gen.define({
    id: 'u5-k-units', topic: '5.2', skill: 'concept', difficulty: 1, title: 'Units of the rate constant ↔ overall order',
    make: function (h) {
      var mode = h.pick(['units', 'units', 'units', 'order', 'law']), t = h.pick(['s', 's', 'min', 'h'])
      function U(p) { return kUnit(p, t) }
      function fromRate(p) { return '(M/' + t + ') ÷ M' + sup(p) + ' = ' + U(p) }

      if (mode === 'units') {
        var rx = h.pick(KU_RX), terms = rx.t.map(function (q) { return [E(q[0]), q[1]] }), o = terms.reduce(function (a, q) { return a + q[1] }, 0), law = lawText(terms)
        var exps = terms.map(function (q) { return q[1] }), sumTxt = exps.length > 1 ? exps.join(' + ') + ' = ' + o : String(o)
        var correctWhy = o === 0 ? 'The rate law is rate = <i>k</i> with no concentration term, so <i>k</i> has the same units as the rate, M/' + t + ', written ' + U(0) + '.'
          : 'The exponents in the rate law add up to ' + sumTxt + ', so <i>k</i> = rate ÷ (concentration)' + sup(o) + ' has units of ' + fromRate(o) + '.'
        var fix = o === 0 ? 'Here rate = <i>k</i>, so <i>k</i> has the units of the rate, ' + U(0) + '.' : 'Here the overall order is ' + sumTxt + ', so the units are ' + fromRate(o) + '.'
        var seen = {}, wrong = [], add = function (text, why) { if (text === U(o) || seen[text]) return; seen[text] = 1; wrong.push({ text: text, why: why }) }
        var csum = rx.cs.reduce(function (a, b) { return a + b }, 0), mx = Math.max.apply(null, exps.concat([0]))
        if (csum !== o && csum <= 4) add(U(csum), 'This adds the coefficients of the reactants in the balanced equation (' + rx.cs.join(' + ') + ' = ' + csum + ') and treats the sum as the overall order. The order comes from the exponents in the rate law. ' + fix)
        if (exps.length > 1 && mx !== o) add(U(mx), 'This uses only the largest exponent in the rate law, ' + mx + ', instead of the sum of the exponents. ' + fix)
        if (exps.length > 1 && exps.length !== o) add(U(exps.length), 'This counts the concentration terms in the rate law (' + exps.length + ') instead of adding their exponents. ' + fix)
        add(U(o + 1), o === 0 ? 'Units of reciprocal time alone belong to a first-order rate constant, where M/' + t + ' is divided by M. ' + fix : 'This divides by M' + sup(o) + ' but forgets that the rate itself contains M: it treats the rate as if its units were 1/' + t + '. ' + fix)
        if (o !== 0) add(U(0), 'These are the units of the rate, not of the rate constant. The rate must be divided by the concentration terms to obtain <i>k</i>. ' + fix)
        if (o !== 1) add(U(1), 'Reciprocal time alone is correct only for a first-order rate constant. ' + fix)
        var t2 = h.pick(['s', 'min', 'h'].filter(function (x) { return x !== t }))
        add(kUnit(o, t2), 'The power of M is right, but the time unit is not. The rate is measured in M/' + t + ', so <i>k</i> must contain ' + t + '<sup>−1</sup>, not ' + t2 + '<sup>−1</sup>.')
        add(invUnit(o, t), 'This is the reciprocal of the correct units, which comes from dividing the concentration terms by the rate. Solving the rate law for <i>k</i> puts the rate in the numerator. ' + fix)
        return { stem: '<p>' + E(rx.eq) + '</p><p>The rate law for the reaction represented by the equation' + (rx.ctx ? ', carried out' + rx.ctx + ',' : '') + ' is ' + law + (o === 0 ? ' (the reaction is zero order in ' + E(rx.zero) + ')' : '') + '. If the rate of the reaction is measured in M/' + t + ', what are the units of the rate constant, <i>k</i>?</p>',
          correct: { text: U(o), why: correctWhy }, wrong: wrong,
          solution: '<p>Solve the rate law for <i>k</i> and carry the units along. The rate has units of M/' + t + ' and every concentration has units of M.</p><p>' + (o === 0 ? 'With ' + law + ' there is no concentration term to divide by, so <i>k</i> has the units of the rate: ' + U(0) + '.' : 'The exponents add up to an overall order of ' + sumTxt + ', so <i>k</i> = rate ÷ (concentration terms) has units of ' + fromRate(o) + '.') + ' In general the units of <i>k</i> are M<sup>1 − <i>n</i></sup>·' + t + '<sup>−1</sup> for overall order <i>n</i>.</p>',
          takeaway: 'Units of k = (M/time) ÷ M to the overall order: M·s⁻¹, s⁻¹, M⁻¹·s⁻¹ and M⁻²·s⁻¹ for orders 0 to 3.'.replace(/⁻¹/g, '<sup>−1</sup>').replace(/⁻²/g, '<sup>−2</sup>') }
      }

      var o2 = h.int(0, 3), kval = h.sig(h.int(11, 98) / 10 * Math.pow(10, h.int(-4, 2)), 2)
      function general(p) { return 'A ' + ORD[p] + '-order rate constant has units of ' + fromRate(p) + '.' }
      if (mode === 'order') {
        var ctx = h.pick(['a certain reaction', 'a gas-phase reaction', 'a reaction in aqueous solution', 'the decomposition of a compound X', 'the reaction between two compounds, A and B,'])
        var temp = h.pick(/aqueous/.test(ctx) ? KU_TEMP_AQ : KU_TEMP), wr = []
        ;[0, 1, 2, 3].forEach(function (p) {
          if (p === o2) return
          var lead = (o2 >= 2 && p === o2 - 1) ? 'This reads the exponent on M in the units, −' + (o2 - 1) + ', as an order of ' + (o2 - 1) + ', ignoring its sign. The rate itself contributes one M, so for overall order <i>n</i> the units contain M<sup>1 − <i>n</i></sup>; M<sup>−' + (o2 - 1) + '</sup> means <i>n</i> = ' + o2 + '.'
            : p === 1 ? 'Every rate constant contains reciprocal time, so ' + t + '<sup>−1</sup> does not by itself mean first order. ' + general(1) + ' The given units ' + (o2 === 0 ? 'also contain M' : 'also contain M<sup>' + (o2 === 2 ? '−1' : '−2') + '</sup>') + '.'
            : p === 0 ? 'A zero-order rate constant has the same units as the rate, ' + U(0) + ', because rate = <i>k</i>. The given units, ' + U(o2) + ', are different.'
            : general(p) + ' The given units are ' + U(o2) + ', which correspond to an overall order of ' + o2 + '.'
          wr.push({ text: cap(ORD[p]) + ' order', v: p, why: lead })
        })
        return { stem: '<p>At ' + temp + ', the rate constant for ' + ctx + ' is ' + kval + ' ' + U(o2) + '. What is the overall order of the reaction?</p>',
          correct: { text: cap(ORD[o2]) + ' order', v: o2, why: 'For overall order <i>n</i>, <i>k</i> = rate ÷ (concentration)<sup><i>n</i></sup> has units of M<sup>1 − <i>n</i></sup>·' + t + '<sup>−1</sup>; the units ' + U(o2) + ' match <i>n</i> = ' + o2 + '.' },
          wrong: wr,
          solution: '<p>The units of a rate constant reveal the overall order. Because rate = <i>k</i> × (concentration)<sup><i>n</i></sup>, the units of <i>k</i> are (M/' + t + ') ÷ M<sup><i>n</i></sup> = M<sup>1 − <i>n</i></sup>·' + t + '<sup>−1</sup>.</p><p>Compare with the given units, ' + U(o2) + ': the power of M is ' + (1 - o2 === 0 ? '0 (no M appears)' : h.fix(1 - o2, 0)) + ', so 1 − <i>n</i> = ' + h.fix(1 - o2, 0) + ' and <i>n</i> = ' + o2 + '. The reaction is ' + ORD[o2] + ' order overall. For reference, orders 0, 1, 2 and 3 give ' + U(0) + ', ' + U(1) + ', ' + U(2) + ' and ' + U(3) + '.</p>',
          takeaway: 'The power of M in the units of k equals 1 minus the overall order.' }
      }

      // mode 'law': which rate law fits the units of k
      var gx = h.pick(IR_GEN), a = gx.A, b = gx.B, temp = h.pick(gx.gas ? KU_TEMP : KU_TEMP_AQ)
      var laws = [[[[a, 0], [b, 0]]], [[[a, 1], [b, 0]], [[a, 0], [b, 1]]], [[[a, 1], [b, 1]], [[a, 2], [b, 0]], [[a, 0], [b, 2]]], [[[a, 2], [b, 1]], [[a, 1], [b, 2]]], [[[a, 2], [b, 2]]]]
      var right = h.pick(laws[o2]), wl = []
      laws.forEach(function (list, p) {
        if (p === o2) return
        list.forEach(function (lw) {
          wl.push({ text: lawText(lw), why: (o2 >= 2 && p === o2 - 1 ? 'This takes the order from the exponent on M in the units, −' + (o2 - 1) + ', ignoring its sign and the M that the rate itself contributes. ' : '') + 'This rate law is ' + ORD[p] + ' order overall, so its rate constant would have units of ' + fromRate(p) + ', not ' + U(o2) + '.' })
        })
      })
      return { difficulty: 2, stem: '<p>' + E(gx.eq) + '</p><p>At ' + temp + ', the rate constant for the reaction represented by the equation is ' + kval + ' ' + U(o2) + '. Which of the following rate laws is consistent with the units of the rate constant?</p>',
        correct: { text: lawText(right), why: 'This rate law is ' + ORD[o2] + ' order overall, and a ' + ORD[o2] + '-order rate constant has units of ' + (o2 === 0 ? 'the rate itself, ' + U(0) : fromRate(o2)) + '.' },
        wrong: wl,
        solution: '<p>The units of <i>k</i> fix the overall order, whatever the coefficients of the equation are. For overall order <i>n</i>, <i>k</i> = rate ÷ (concentration)<sup><i>n</i></sup>, so its units are (M/' + t + ') ÷ M<sup><i>n</i></sup> = M<sup>1 − <i>n</i></sup>·' + t + '<sup>−1</sup>.</p><p>The given units are ' + U(o2) + ', so 1 − <i>n</i> = ' + h.fix(1 - o2, 0) + ' and <i>n</i> = ' + o2 + '. The only rate law offered whose exponents add up to ' + o2 + ' is ' + lawText(right) + '.</p>',
        takeaway: 'Add the exponents of a rate law to get the overall order n; the units of k must then be M to the power (1 − n) per unit time.' }
    }
  })

  // ---- 5.8 proposed mechanisms: predicted rate law, intermediate, catalyst, overall equation ----
  // Each step is [reactants, products, kind]; kind is 's' slow, 'f' fast or 'e' fast equilibrium. An 'e' step is always
  // step 1, forms exactly one intermediate (coefficient 1) and is followed by the slow step 2, which uses that intermediate once.
  // ph is the state of every species that is not listed in st.
  var MECH = [
    { ph: 'g', steps: [['2 NO2', 'NO3 + NO', 's'], ['NO3 + CO', 'NO2 + CO2', 'f']] },
    { ph: 'g', steps: [['NO2 + F2', 'NO2F + F', 's'], ['NO2 + F', 'NO2F', 'f']] },
    { ph: 'g', steps: [['NO + F2', 'NOF + F', 's'], ['NO + F', 'NOF', 'f']] },
    { ph: 'g', steps: [['NO2 + Cl2', 'NO2Cl + Cl', 's'], ['NO2 + Cl', 'NO2Cl', 'f']] },
    { ph: 'g', steps: [['H2 + ICl', 'HI + HCl', 's'], ['HI + ICl', 'I2 + HCl', 'f']] },
    { ph: 'g', steps: [['NO2 + O3', 'NO3 + O2', 's'], ['NO3 + NO2', 'N2O5', 'f']] },
    { ph: 'g', steps: [['NO2Cl', 'NO2 + Cl', 's'], ['NO2Cl + Cl', 'NO2 + Cl2', 'f']] },
    { ph: 'g', steps: [['N2O', 'N2 + O', 's'], ['N2O + O', 'N2 + O2', 'f']] },
    { ph: 'g', steps: [['2 NO2', 'NO3 + NO', 's'], ['NO3', 'NO + O2', 'f']] },
    // Ozone-destruction cycles: in the stratosphere the second step (with the scarce O atoms) is the slow one. That slow step
    // contains an intermediate that no fast equilibrium accounts for, so these two are never used for a rate-law question.
    { ph: 'g', noLaw: true, steps: [['O3 + Cl', 'ClO + O2', 'f'], ['ClO + O', 'Cl + O2', 's']] },
    { ph: 'g', noLaw: true, steps: [['O3 + NO', 'NO2 + O2', 'f'], ['NO2 + O', 'NO + O2', 's']] },
    { ph: 'aq', steps: [['(CH3)3CBr', '(CH3)3C^+ + Br^−', 's'], ['(CH3)3C^+ + OH^−', '(CH3)3COH', 'f']] },
    { ph: 'aq', st: { H2O: 'l', O2: 'g' }, steps: [['H2O2 + I^−', 'H2O + IO^−', 's'], ['H2O2 + IO^−', 'H2O + O2 + I^−', 'f']] },
    { ph: 'aq', steps: [['Ce^4+ + Mn^2+', 'Ce^3+ + Mn^3+', 's'], ['Ce^4+ + Mn^3+', 'Ce^3+ + Mn^4+', 'f'], ['Mn^4+ + Tl^+', 'Tl^3+ + Mn^2+', 'f']] },
    { ph: 'g', steps: [['2 NO', 'N2O2', 'e'], ['N2O2 + O2', '2 NO2', 's']] },
    { ph: 'g', steps: [['NO + O2', 'NO3', 'e'], ['NO3 + NO', '2 NO2', 's']] },
    { ph: 'g', steps: [['2 NO', 'N2O2', 'e'], ['N2O2 + H2', 'N2O + H2O', 's'], ['N2O + H2', 'N2 + H2O', 'f']] },
    { ph: 'g', steps: [['NO + Br2', 'NOBr2', 'e'], ['NOBr2 + NO', '2 NOBr', 's']] },
    { ph: 'g', steps: [['NO + Cl2', 'NOCl2', 'e'], ['NOCl2 + NO', '2 NOCl', 's']] },
    { ph: 'aq', st: { H2O: 'l', CO: 'g' }, steps: [['HCOOH + H^+', 'HCOOH2^+', 'e'], ['HCOOH2^+', 'HCO^+ + H2O', 's'], ['HCO^+', 'CO + H^+', 'f']] },
    { ph: 'aq', st: { H2O: 'l' }, steps: [['CH3OH + H^+', 'CH3OH2^+', 'e'], ['CH3OH2^+ + Br^−', 'CH3Br + H2O', 's']] }
  ]
  // Generic templates: a, b, c reactants; m, n intermediates; p, q products; x catalyst. Letters are assigned in order of appearance.
  var MECH_GEN = [
    [['a + b', 'm + p', 's'], ['m + b', 'q', 'f']],
    [['a', 'm + p', 's'], ['m + b', 'q', 'f']],
    [['2 a', 'm', 's'], ['m + b', 'p', 'f']],
    [['a + b', 'm', 's'], ['m + b', 'n + p', 'f'], ['n + c', 'q', 'f']],
    [['a + x', 'm + p', 's'], ['m + b', 'q + x', 'f']],
    [['a + b', 'm', 'e'], ['m + b', 'p', 's']],
    [['2 a', 'm', 'e'], ['m + b', 'p + q', 's']],
    [['a + b', 'm', 'e'], ['m + c', 'n + p', 's'], ['n + c', 'q', 'f']],
    [['a + x', 'm', 'e'], ['m + b', 'p + x', 's']]
  ]
  var MECH_FAM = [['A', 'B', 'C', 'D', 'E', 'F', 'G'], ['X', 'Y', 'Z', 'Q', 'R', 'T', 'L'], ['D', 'E', 'G', 'J', 'L', 'M', 'Q']]
  var NUMW = ['zero', 'one', 'two', 'three', 'four']
  function andList(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] }
  /** Parses the steps and follows every species: where it is consumed and formed, its net change and its role. */
  function mechParse(steps, ph, st) {
    var order = [], info = {}
    function side(str, i, key) {
      return str.split(' + ').map(function (tok) {
        var m = /^(\d+) (.+)$/.exec(tok), s = m ? m[2] : tok, n = m ? Number(m[1]) : 1
        if (!info[s]) { info[s] = { cons: [], form: [], net: 0, c: 0, f: 0, st: (st && st[s]) || ph }; order.push(s) }
        info[s][key].push({ i: i, n: n })
        if (key === 'form') { info[s].net += n; info[s].f += n } else { info[s].net -= n; info[s].c += n }
        return { s: s, n: n }
      })
    }
    var S = steps.map(function (x, i) { var L = side(x[0], i, 'cons'), R = side(x[1], i, 'form'); return { L: L, R: R, kind: x[2] } })
    order.forEach(function (s) {
      var q = info[s]
      q.role = q.net < 0 ? (q.f ? 'mixed' : 'reactant') : q.net > 0 ? 'product' : q.form[0].i < q.cons[0].i ? 'inter' : 'cat'
    })
    return { steps: S, order: order, info: info }
  }

  Gen.define({
    id: 'u5-mechanism', topic: '5.8', also: ['5.7', '5.9'], skill: 'justify', difficulty: 3, title: 'Proposed mechanisms: predicted rate law, intermediate, catalyst, overall equation',
    make: function (h) {
      var M, ph, noLaw = false
      if (h.chance(0.35)) {
        var fam = h.pick(MECH_FAM), map = {}, used = 0
        var sub = function (str) { return str.replace(/[a-z]/g, function (ch) { if (!map[ch]) map[ch] = fam[used++]; return map[ch] }) }
        ph = h.pick(['g', 'g', 'aq'])
        M = mechParse(h.pick(MECH_GEN).map(function (x) { var l = sub(x[0]), r = sub(x[1]); return [l, r, x[2]] }), ph)
      } else { var rm = h.pick(MECH); ph = rm.ph; noLaw = !!rm.noLaw; M = mechParse(rm.steps, ph, rm.st) }
      var I = M.info, S = M.steps, n = S.length, nW = NUMW[n]
      function term(t, st) { return (t.n > 1 ? t.n + ' ' : '') + E(t.s) + (st ? '(' + I[t.s].st + ')' : '') }
      function sideT(list, st) { return list.map(function (t) { return term(t, st) }).join(' + ') }
      function stepEq(i, st) { return sideT(S[i].L, st) + (S[i].kind === 'e' ? ' ⇌ ' : ' → ') + sideT(S[i].R, st) }
      function names(a) { return andList(a.map(function (s) { return E(s) })) }
      function inSteps(a) { return (a.length > 1 ? 'steps ' : 'step ') + andList(a.map(function (x) { return String(x.i + 1) })) }
      var KIND = { s: 'slow', f: 'fast', e: 'fast equilibrium' }
      var mechP = '<p>' + S.map(function (s, i) { return 'Step ' + (i + 1) + ': ' + stepEq(i, true) + ' (' + KIND[s.kind] + ')' }).join('<br>') + '</p>'
      var reac = [], prod = [], sumL = [], sumR = [], inters = [], cats = [], both = []
      M.order.forEach(function (s) {
        var q = I[s]
        if (q.c) sumL.push({ s: s, n: q.c })
        if (q.f) sumR.push({ s: s, n: q.f })
        if (q.net < 0) reac.push({ s: s, n: -q.net })
        if (q.net > 0) prod.push({ s: s, n: q.net })
        if (q.role === 'inter') inters.push(s)
        if (q.role === 'cat') cats.push(s)
        if (q.c && q.f) both.push(s)
      })
      var overall = sideT(reac, true) + ' → ' + sideT(prod, true), slow = 0
      S.forEach(function (s, i) { if (s.kind === 's') slow = i })
      var preEq = S[0].kind === 'e', im = preEq ? S[0].R[0].s : ''
      // exponents of a rate law as { species: order }
      function ord(list) { var o = {}; list.forEach(function (t) { o[t.s] = (o[t.s] || 0) + t.n }); return o }
      function merge(a, b) { var r = {}, s; for (s in a) r[s] = a[s]; for (s in b) r[s] = (r[s] || 0) + b[s]; return r }
      function without(a, list) { var r = {}, s; for (s in a) if (list.indexOf(s) < 0) r[s] = a[s]; return r }
      function once(a) { var r = {}, s; for (s in a) r[s] = 1; return r }
      /** Concentration terms of a rate law; by default in the order in which the species appear in the mechanism. */
      function conc(o, by) { return (by || M.order).filter(function (s) { return o[s] > 0 }).map(function (s) { return '[' + E(s) + ']' + sup(o[s]) }).join('') }
      function law(o, by) { return 'rate = <i>k</i>' + conc(o, by) }
      function inOrder(list) { return list.map(function (t) { return t.s }) }
      var oSlow = ord(S[slow].L), o0 = ord(S[0].L), bySlow = inOrder(S[slow].L)
      if (preEq && (slow !== 1 || S[0].R.length !== 1 || S[0].R[0].n !== 1 || oSlow[im] !== 1)) return null
      var oRight = preEq ? merge(without(oSlow, [im]), o0) : oSlow, right = law(oRight)
      /** Where a species is consumed and formed. swap = true gives the pattern of the opposite kind of species (a false statement). */
      function pattern(s, swap) {
        var q = I[s]
        if (!q.f) return 'it is consumed in ' + inSteps(q.cons) + ' and is not formed in any step'
        if (!q.c) return 'it is formed in ' + inSteps(q.form) + ' and is not consumed in any step'
        var formedFirst = q.role === 'inter', a = inSteps(formedFirst ? q.form : q.cons), b = inSteps(formedFirst ? q.cons : q.form)
        return formedFirst !== !!swap ? 'it is formed in ' + a + ' and consumed in ' + b : 'it is consumed in ' + a + ' and formed again in ' + b
      }
      var where = ph === 'g' ? 'in the gas phase' : 'in aqueous solution'
      var plainStem = '<p>' + h.pick([
        'A reaction that takes place ' + where + ' is proposed to occur by the following ' + nW + '-step mechanism.',
        'The following ' + nW + '-step mechanism has been proposed for a reaction that takes place ' + where + '.',
        'A chemist proposes the following ' + nW + '-step mechanism for a reaction that takes place ' + where + '.'
      ]) + '</p>' + mechP
      var mode = h.pick(cats.length ? ['law', 'law', 'law', 'cat', 'cat', 'inter', 'overall'] : ['law', 'law', 'law', 'law', 'inter', 'overall', 'overall'])
      if (noLaw && mode === 'law') mode = h.pick(['cat', 'inter', 'overall'])
      // Rate-law questions assume either a slow first step or a fast equilibrium (step 1) followed by the slow step 2.
      if (mode === 'law' && !preEq && slow !== 0) return null

      if (mode === 'law') {
        var kS = '<i>k</i><sub>' + (slow + 1) + '</sub>', k1 = '<i>k</i><sub>1</sub>', km1 = '<i>k</i><sub>−1</sub>', IM = E(im)
        var withCat = cats.length ? ' in the presence of ' + andList(cats.map(function (s) { return E(s) + '(' + I[s].st + ')' })) : ''
        var stemL = '<p>' + overall + '</p><p>' + h.pick([
          'The following ' + nW + '-step mechanism has been proposed for the reaction represented by the equation' + withCat + '.',
          'A chemist proposes that the reaction represented by the equation' + (withCat ? ', carried out' + withCat + ',' : '') + ' occurs by the following ' + nW + '-step mechanism.',
          'The reaction represented by the equation' + (withCat ? ', carried out' + withCat + ',' : '') + ' is thought to occur by the ' + nW + '-step mechanism shown below.'
        ]) + '</p>' + mechP + '<p>Which of the following gives the rate law that is consistent with the mechanism, written without the concentration of any intermediate, and a valid justification for it?</p>'
        var pool = [], coefO = ord(reac), missing = reac.filter(function (t) { return !oRight[t.s] }).map(function (t) { return t.s })
        // same = true keeps a choice whose rate law is the correct one but whose reason is not valid
        var add = function (o, reason, why, same, by) { var lw = law(o, by); if (!conc(o) || (law(o) === right && !same)) return; pool.push({ law: law(o), text: lw + ', because ' + reason, why: why }) }
        add(coefO, 'the exponents in a rate law are the coefficients of the reactants in the overall equation',
          law(coefO) === right ? 'The rate law is right, but the justification is not valid. Exponents are never taken from the coefficients of an overall equation; they agree here only because, in this mechanism, all of the reactant particles of the overall equation have reacted by the end of the slow step.'
            : 'This takes the exponents from the coefficients of the overall equation. A rate law cannot be read from an overall equation; it comes from the mechanism, and ' + (preEq ? 'the slow step together with the equilibrium in step 1' : 'the slow first step') + ' gives ' + right + '.', true)
        var oAll = {}
        S.forEach(function (s) { oAll = merge(oAll, ord(s.L)) })
        var ai = inters.filter(function (s) { return oAll[s] })
        add(oAll, 'every species that reacts in any step of the mechanism appears in the rate law',
          'This multiplies together the reactants of ' + (n === 2 ? 'both steps' : 'all ' + nW + ' steps') + '. Only the slow step' + (preEq ? ' and the fast equilibrium before it affect' : ' affects') + ' the rate, and ' + names(ai) + (ai.length > 1 ? ' are intermediates' : ' is an intermediate') + ', which the rate law asked for cannot contain.')
        if (missing.length) {
          var oMiss = {}, many = missing.length > 1
          missing.forEach(function (s) { oMiss[s] = 1 })
          add(merge(oRight, oMiss), 'every reactant in the overall equation must appear in the rate law of the reaction',
            names(missing) + (many ? ' are reactants' : ' is a reactant') + ' of the overall reaction, but ' + (many ? 'they react only in fast steps that follow' : 'it reacts only in step ' + (I[missing[0]].cons[0].i + 1) + ', a fast step that follows') + ' the slow step. Changing ' + (many ? 'their concentrations' : '[' + E(missing[0]) + ']') + ' therefore does not change the rate: the reaction is zero order in ' + names(missing) + '.')
        }
        var cl = cats.filter(function (s) { return oRight[s] })
        if (cl.length) add(without(oRight, cl), names(cl) + ' is a catalyst, and a catalyst is regenerated, so it cannot appear in a rate law',
          'A catalyst can appear in a rate law. ' + E(cl[0]) + ' is a reactant in ' + (preEq ? 'step 1, whose equilibrium sets the concentration of ' + IM : 'the slow step') + ', so the rate is proportional to [' + E(cl[0]) + '] even though ' + E(cl[0]) + ' is regenerated in step ' + (I[cl[0]].form[0].i + 1) + '.')
        var cText, cWhy, sol, take
        if (preEq) {
          add(o0, 'step 1 comes first, and the first step of a mechanism sets the rate of the reaction',
            'This is the rate law of the forward reaction of step 1 alone. Step 1 is fast and reversible, so it does not limit the rate; the slow step 2, with rate = ' + kS + conc(oSlow, bySlow) + ', does, which leads to ' + right + '.')
          add(oSlow, 'step 2 is the slow step, and the slow step alone gives the rate law of the reaction',
            'This is the rate law of the slow step, but it still contains ' + IM + ', an intermediate. The equilibrium in step 1 makes [' + IM + '] proportional to ' + conc(o0) + ', and substituting gives ' + right + '.', false, bySlow)
          add(without(oSlow, [im]), IM + ' is an intermediate, so it is simply left out of the rate law of the slow step',
            'An intermediate cannot just be deleted from the rate law of the slow step, rate = ' + kS + conc(oSlow, bySlow) + '. Its concentration is replaced by using the equilibrium in step 1, which makes [' + IM + '] proportional to ' + conc(o0) + ' and gives ' + right + '.')
          if (S[0].L.some(function (t) { return t.n > 1 })) add(merge(without(oSlow, [im]), once(o0)), 'the rate of the slow step is ' + kS + conc(oSlow, bySlow) + ', and the equilibrium in step 1 makes [' + IM + '] proportional to ' + conc(once(o0)),
            'The rate of the slow step is right, but the substitution is not. Step 1 is ' + stepEq(0) + ', so ' + k1 + conc(o0) + ' = ' + km1 + '[' + IM + '] and [' + IM + '] is proportional to ' + conc(o0) + ', not to ' + conc(once(o0)) + '.')
          cText = right + ', because the rate of the slow step is ' + kS + conc(oSlow, bySlow) + ', and the equilibrium in step 1 makes [' + IM + '] proportional to ' + conc(o0)
          cWhy = 'The slow step gives rate = ' + kS + conc(oSlow, bySlow) + ', and equal forward and reverse rates in step 1 give ' + k1 + conc(o0) + ' = ' + km1 + '[' + IM + ']; substituting for [' + IM + '] gives ' + right + '.'
          sol = '<p>The slow step, step 2, limits the rate: rate = ' + kS + conc(oSlow, bySlow) + '. ' + IM + ' is an intermediate (formed in step 1, consumed in step 2), so its concentration must be replaced.</p><p>Step 1 is a fast equilibrium, so its forward and reverse rates are equal: ' + k1 + conc(o0) + ' = ' + km1 + '[' + IM + '], which gives [' + IM + '] = (' + k1 + '/' + km1 + ')' + conc(o0) + '.</p><p>Substituting into the rate law of the slow step gives ' + right + ', where <i>k</i> = ' + k1 + kS + '/' + km1 + '.' + (cl.length ? ' The catalyst ' + E(cl[0]) + ' appears because it is a reactant in step 1.' : '') + ' The coefficients of the overall equation are not used.</p>'
          take = 'For a fast equilibrium followed by a slow step, write the rate law of the slow step and replace the intermediate by setting forward rate = reverse rate.'
        } else {
          var oLast = ord(S[n - 1].L), li = inters.filter(function (s) { return oLast[s] }), L0 = S[0].L, two = L0.filter(function (t) { return t.n > 1 })[0]
          add(oLast, 'the final products are formed in step ' + n + ', so the reactants of that step set the rate',
            'This is the rate law of step ' + n + ', a fast step that follows the slow step, so it does not limit the rate.' + (li.length ? ' It also contains ' + names(li) + ', an intermediate.' : '') + ' The slow step 1 gives ' + right + '.', false, inOrder(S[n - 1].L))
          if (two) add(once(oSlow), 'step 1 is the slow step, and each species that reacts in it appears once in the rate law',
            'Step 1 is the slow step, but ' + NUMW[two.n] + ' ' + E(two.s) + ' react in it. In the rate law of an elementary step the exponent of each reactant is its coefficient in that step, so the rate depends on [' + E(two.s) + ']' + sup(two.n) + '.')
          var collide = L0.length === 1 ? (L0[0].n === 1 ? 'one ' + E(L0[0].s) + ' reacts by itself' : NUMW[L0[0].n] + ' ' + E(L0[0].s) + ' react with each other')
            : L0.every(function (t) { return t.n === 1 }) && L0.length === 2 ? 'one ' + E(L0[0].s) + ' reacts with one ' + E(L0[1].s) : andList(L0.map(function (t) { return NUMW[t.n] + ' ' + E(t.s) })) + ' react together'
          cText = right + ', because step 1 is the slow step, and the exponents are the coefficients of the reactants in that step'
          cWhy = 'Step 1 is the slow step and comes first, so the reaction has the rate law of that elementary step, in which ' + collide + '.'
          sol = '<p>The rate of a multistep reaction is limited by its slowest step, and the rate law of an elementary step is written from that step: the coefficient of each reactant in the step is its exponent.</p><p>Here the slow step is step 1, ' + stepEq(0, true) + ', in which ' + collide + ', so ' + right + '. Because it is the first step, it contains no intermediate.'
            + (missing.length ? ' ' + names(missing) + (missing.length > 1 ? ' react' : ' reacts') + ' only after the slow step, so the reaction is zero order in ' + names(missing) + '.' : '')
            + (cl.length ? ' The catalyst ' + E(cl[0]) + ' is a reactant in the slow step, so its concentration appears in the rate law.' : '') + ' The coefficients of the overall equation are not used.</p>'
          take = 'When the first step of a mechanism is slow, the rate law of the reaction is the rate law of that step; reactants of later fast steps do not appear.'
        }
        var seen = {}, wrongL = []
        h.shuffle(pool).forEach(function (w) { if (seen[w.law]) return; seen[w.law] = 1; wrongL.push({ text: w.text, why: w.why }) })
        return { difficulty: preEq ? 3 : 2, stem: stemL, correct: { text: cText, why: cWhy }, wrong: wrongL, solution: sol, takeaway: take }
      }

      if (mode === 'inter' || mode === 'cat') {
        var isInt = mode === 'inter', T = isInt ? h.pick(inters) : cats[0], q = I[T], TM = E(T), kindW = isInt ? 'an intermediate' : 'a catalyst', wrongR = []
        var tf = inSteps(q.form), tc = inSteps(q.cons), keep = isInt ? cats[0] : h.pick(inters)   // the distractor of the opposite kind is always shown
        M.order.forEach(function (s) {
          var r = I[s].role, X = E(s), w
          if (s === T || r === (isInt ? 'inter' : 'cat')) return
          if (r === 'cat') w = X + ' is consumed first (' + inSteps(I[s].cons) + ') and regenerated later (' + inSteps(I[s].form) + '), which is the pattern of a catalyst. An intermediate is the reverse: formed in one step and consumed in a later one.'
          else if (r === 'inter') w = X + ' is formed first (' + inSteps(I[s].form) + ') and consumed later (' + inSteps(I[s].cons) + '), which is the pattern of an intermediate. A catalyst is the reverse: present at the start, consumed, and regenerated in a later step.'
          else if (r === 'mixed') w = X + ' is consumed before it is formed again, the reverse of an intermediate. It is also a net reactant: ' + NUMW[I[s].c] + ' ' + X + ' are consumed but only ' + NUMW[I[s].f] + ' is formed, so ' + X + ' stays in the overall equation.'
          else if (r === 'reactant') w = isInt ? X + ' is consumed but never formed, so it does not cancel when the steps are added: it is a reactant of the overall reaction. An intermediate must first be formed in one of the steps.'
            : X + ' is consumed but never formed again, so it is used up: it is a reactant of the overall reaction. A catalyst is regenerated in a later step and is not used up.'
          else w = isInt ? X + ' is formed but never consumed, so it does not cancel when the steps are added: it is a product of the overall reaction. An intermediate is used up in a later step.'
            : X + ' is formed but never consumed, so it is a product of the overall reaction. A catalyst is present at the start, reacts in an early step and is regenerated later.'
          wrongR.push(s === keep ? { text: X + ', because ' + pattern(s), why: w, must: true } : { text: X + ', because ' + pattern(s), why: w })
        })
        wrongR.push({ text: TM + ', because ' + pattern(T, true), must: true, why: isInt ? 'The species is right, but the reason is false: ' + TM + ' is formed in ' + tf + ' and then consumed in ' + tc + '. A species that is consumed first and formed again later would be a catalyst, not an intermediate.'
          : 'The species is right, but the reason is false: ' + TM + ' is consumed in ' + tc + ' and then formed again in ' + tf + '. A species that is formed first and consumed later would be an intermediate, not a catalyst.' })
        var others = inters.filter(function (s) { return s !== T })
        var solR = isInt
          ? '<p>Follow each species through the steps. ' + TM + ' is formed in ' + tf + ' and consumed in ' + tc + ', so it cancels when the steps are added and is absent from the overall equation, ' + overall + '. A species that is formed in one step and consumed in a later step is an intermediate.' + (others.length ? ' (' + names(others) + ' is an intermediate as well.)' : '') + '</p><p>'
            + (cats.length ? 'By contrast, ' + E(cats[0]) + ' is consumed in ' + inSteps(I[cats[0]].cons) + ' and regenerated in ' + inSteps(I[cats[0]].form) + ': consumed first and re-formed later, which makes it a catalyst.' : 'The species that remain in the overall equation are reactants or products. A catalyst would also cancel, but in the opposite order: consumed first and regenerated later.') + '</p>'
          : '<p>Follow each species through the steps. ' + TM + ' is consumed in ' + tc + ' and formed again in ' + tf + ', so it cancels when the steps are added and is absent from the overall equation, ' + overall + '. A species that is present at the start, consumed in an early step and regenerated later is a catalyst.</p><p>By contrast, ' + names(inters) + (inters.length > 1 ? ' are' : ' is') + ' formed first and consumed later, the pattern of an intermediate. The species that remain in the overall equation are reactants or products.</p>'
        return { difficulty: 2, stem: plainStem + '<p>Which of the following identifies ' + kindW + ' in the mechanism and gives a valid justification?</p>',
          correct: { text: TM + ', because ' + pattern(T), why: isInt ? TM + ' is formed in ' + tf + ' and consumed in ' + tc + ', so it cancels when the steps are added; a species that is formed first and used up later is an intermediate.'
            : TM + ' is consumed in ' + tc + ' and regenerated in ' + tf + ', so it cancels when the steps are added; a species that is used first and re-formed later is a catalyst.' },
          wrong: wrongR, solution: solR,
          takeaway: 'An intermediate is formed in one step and consumed in a later one; a catalyst is consumed first and regenerated later; neither appears in the overall equation.' }
      }

      // mode 'overall': the sum of the steps
      var sumEq = sideT(sumL, true) + ' → ' + sideT(sumR, true), wrongO = [], allSteps = n === 2 ? 'both steps' : 'all ' + nW + ' steps'
      both.sort(function (a, b) { return (I[a].net !== 0) - (I[b].net !== 0) })   // species that cancel completely come first
      var cancel = andList(both.map(function (s) { var a = Math.min(I[s].c, I[s].f); return I[s].net === 0 ? E(s) : NUMW[a] + ' ' + E(s) }))
      var detail = both.map(function (s) {
        var x = I[s]
        return x.role === 'inter' ? E(s) + ', an intermediate (formed in ' + inSteps(x.form) + ', consumed in ' + inSteps(x.cons) + ')'
          : x.role === 'cat' ? E(s) + ', a catalyst (consumed in ' + inSteps(x.cons) + ', regenerated in ' + inSteps(x.form) + ')'
          : NUMW[Math.min(x.c, x.f)] + ' of the ' + NUMW[Math.max(x.c, x.f)] + ' ' + E(s)
      }).join('; ')
      wrongO.push({ text: sumEq + ', because the overall equation shows every species that reacts or forms in any of the steps',
        why: 'This adds the steps but cancels nothing. ' + names(both) + (both.length > 1 ? ' appear' : ' appears') + ' on both sides of the sum; canceling ' + cancel + ' leaves ' + overall + '.' })
      var alone = function (i, reason, lead) {
        var hasI = inters.filter(function (s) { return S[i].L.concat(S[i].R).some(function (t) { return t.s === s }) })
        wrongO.push({ text: stepEq(i, true).replace(' ⇌ ', ' → ') + ', because ' + reason,
          why: 'This is step ' + (i + 1) + ' alone' + (hasI.length ? ', and it contains ' + names(hasI) + ', ' + (hasI.length > 1 ? 'intermediates' : 'an intermediate') : '') + '. ' + lead + 'The overall equation is the sum of ' + allSteps + ', in which ' + cancel + (both.length > 1 ? ' cancel' : ' cancels') + '.' })
      }
      alone(slow, 'the slow step is the rate-determining step and therefore represents the overall reaction', 'The slow step sets the rate of the reaction, not its stoichiometry. ')
      if (slow !== n - 1) alone(n - 1, 'the last step is the one in which the final products are formed', '')
      if (slow !== 0) alone(0, 'the first step shows the species that are present when the reaction begins', '')
      if (cats.length) {
        var ct = cats.map(function (s) { return { s: s, n: 1 } })
        wrongO.push({ text: sideT(reac.concat(ct), true) + ' → ' + sideT(prod.concat(ct), true) + ', because a catalyst takes part in the reaction and so is shown on both sides of the overall equation',
          why: names(inters) + (inters.length > 1 ? ' were' : ' was') + ' canceled, but the catalyst ' + E(cats[0]) + ' was not. ' + E(cats[0]) + ' is consumed in ' + inSteps(I[cats[0]].cons) + ' and regenerated in ' + inSteps(I[cats[0]].form) + ', so it appears on both sides of the sum and cancels as well.' })
      }
      var big = reac.filter(function (t) { return t.n > 1 })[0], bigP = prod.filter(function (t) { return t.n > 1 })[0], bg = big || bigP
      if (bg) {
        var one = function (list) { return list.map(function (t) { return { s: t.s, n: 1 } }) }
        wrongO.push({ text: sideT(one(reac), true) + ' → ' + sideT(one(prod), true) + ', because each reactant and each product is written once, in whichever steps it appears',
          why: 'This lists each species once and ignores how many times it reacts or forms. Adding the steps and canceling ' + cancel + ' leaves ' + NUMW[bg.n] + ' ' + E(bg.s) + ' on the ' + (big ? 'reactant' : 'product') + ' side, so the coefficient of ' + E(bg.s) + ' is ' + bg.n + '.' })
      }
      return { difficulty: 2, stem: plainStem + '<p>Which of the following gives the balanced equation for the overall reaction and a valid justification for it?</p>',
        correct: { text: overall + ', because this is what remains when the steps are added and the species on both sides are canceled',
          why: 'Adding the ' + nW + ' steps gives ' + sumEq + ', and canceling ' + cancel + ' from both sides leaves this equation.' },
        wrong: wrongO,
        solution: '<p>The overall equation is the sum of the elementary steps. Adding the reactants and the products of ' + allSteps + ' gives ' + sumEq + '.</p><p>Cancel what appears on both sides: ' + detail + '. What remains is ' + overall + '.</p><p>Neither an intermediate nor a catalyst appears in an overall equation, and no single step, not even the slow one, represents the overall reaction.</p>',
        takeaway: 'Add the steps and cancel every species that appears on both sides; intermediates and catalysts never appear in the overall equation.' }
    }
  })

  // ---- 5.10 reading energy profiles (one to three steps, with or without a catalyzed pathway) ----
  // Hypothetical reactions only: the energies are random, so no real reaction is named.
  var PROF_EQ = ['A(g) + B(g) → C(g) + D(g)', 'A(g) + B(g) → C(g)', 'A(g) → B(g) + C(g)', 'A(g) → B(g)', '2 A(g) → B(g) + C(g)', 'A(aq) + B(aq) → C(aq)',
    'A(aq) → B(aq) + C(aq)', 'X(g) + Y(g) → Z(g)', 'X(g) → Y(g) + Z(g)', '2 X(g) → Y(g)', 'X(g) + Y(g) → 2 Z(g)', 'X(aq) + Y(aq) → Z(aq) + W(aq)', 'X(aq) → Y(aq)',
    'Q(g) + R(g) → T(g)', 'D(g) + E(g) → G(g)', 'R(g) → P(g)']
  /** The tick values the app puts on the energy axis (same rule as niceTicks(lo, hi, 5) in site/fig.js). */
  function profTicks(lo, hi) {
    var raw = (hi - lo) / 5, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag, step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag, t = []
    for (var v = Math.floor(lo / step + 1e-9) * step; v <= Math.ceil(hi / step - 1e-9) * step + step * 1e-6; v += step) t.push(+v.toPrecision(12))
    return { step: step, ticks: t }
  }

  Gen.define({
    id: 'u5-profile', topic: '5.10', also: ['5.6', '5.11'], skill: 'model', difficulty: 2, title: 'Energy profiles: activation energies, steps and intermediates, slow step, effect of a catalyst',
    make: function (h) {
      var mode = h.pick(['eaf', 'eaf', 'ear', 'count', 'count', 'rds', 'rds', 'cat', 'cat'])
      var shape = mode === 'eaf' ? h.pick(['one', 'onecat', 'two', 'two']) : mode === 'ear' ? h.pick(['one', 'one', 'onecat']) : mode === 'count' ? h.pick(['one', 'two', 'two', 'three', 'three', 'cat2', 'cat2']) : mode === 'rds' ? 'two' : 'onecat'
      // Energies are whole numbers of grid units (u kJ/mol) so that every level and peak lies on a labeled gridline.
      var u = h.pick([5, 10, 10, 20, 20, 50]), wide = u === 10 || u === 20, base = h.int(1, 2)
      var N = shape === 'one' || shape === 'onecat' ? h.int(4, 6) : shape === 'three' ? (wide ? h.int(6, 7) : 6) : h.int(5, wide ? 7 : 6)
      var lv = null, lv2 = null, t, r, p, i1, i2, t1, t2, t3
      if (shape === 'one' || shape === 'onecat' || shape === 'cat2') {
        var hiLevel = h.int(1, shape === 'one' ? N - 1 : N - 2)
        lv = h.chance(0.6) ? [hiLevel, N, 0] : [0, N, hiLevel]
        if (shape === 'onecat') lv2 = [lv[0], h.int(hiLevel + 1, N - 1), lv[2]]
        if (shape === 'cat2') {
          for (t = 0; t < 60 && !lv2; t++) {
            i1 = h.int(1, N - 2); t1 = h.int(Math.max(lv[0], i1) + 1, N - 1); t2 = h.int(Math.max(i1, lv[2]) + 1, N - 1)
            if (i1 !== lv[0] && i1 !== lv[2]) lv2 = [lv[0], t1, i1, t2, lv[2]]
          }
          if (!lv2) return null
        }
      } else if (shape === 'two') {
        // The step with the larger activation energy must also have the higher peak, so both ways of naming the slow step agree.
        for (t = 0; t < 120 && !lv; t++) {
          r = h.int(0, N - 2); p = h.int(0, N - 2); i1 = h.int(1, N - 1)
          t1 = h.int(Math.max(r, i1) + 1, N); t2 = h.int(Math.max(i1, p) + 1, N)
          if (r === p || Math.min(r, p) !== 0 || i1 === r || i1 === p || Math.max(t1, t2) !== N || t1 === t2 || t1 - r === t2 - i1 || (t1 - r > t2 - i1) !== (t1 > t2)) continue
          lv = [r, t1, i1, t2, p]
        }
      } else {
        for (t = 0; t < 120 && !lv; t++) {
          r = h.int(0, N - 2); p = h.int(0, N - 2); i1 = h.int(1, N - 1); i2 = h.int(1, N - 1)
          t1 = h.int(Math.max(r, i1) + 1, N); t2 = h.int(Math.max(i1, i2) + 1, N); t3 = h.int(Math.max(i2, p) + 1, N)
          if (r === p || Math.min(r, p) !== 0 || Math.max(t1, t2, t3) !== N) continue
          lv = [r, t1, i1, t2, i2, t3, p]
        }
      }
      if (!lv) return null
      var kj = function (x) { return (x + base) * u }, P1 = lv.map(kj), P2 = lv2 ? lv2.map(kj) : null, all = P2 ? P1.concat(P2) : P1
      var tk = profTicks(Math.min.apply(null, all), Math.max.apply(null, all))
      if (!all.every(function (v) { return tk.ticks.indexOf(v) >= 0 })) return null
      function n0(x) { return h.fix(x, 0) }
      function K(x) { return h.fix(x, 0) + ' kJ/mol' }
      function diff(a, b) { return n0(a) + ' − ' + n0(b) + ' = ' + K(a - b) }
      function mkPath(vals, labels) { return vals.map(function (v, i) { if (i % 2) return { ts: v }; var o = { e: v }; if (labels && labels[i / 2]) o.label = labels[i / 2]; return o }) }
      function describe(vals) {
        var L = (vals.length + 1) / 2, nth = ['first', 'second', 'third'], s = 'starts at the reactants at ' + n0(vals[0])
        for (var i = 1; i < vals.length - 1; i++) s += i % 2 ? ', rises to a ' + (L > 2 ? nth[(i - 1) / 2] + ' ' : '') + 'peak at ' + n0(vals[i]) : ', falls to a valley at ' + n0(vals[i])
        return s + ' and ends at the products at ' + n0(vals[vals.length - 1])
      }
      var labels = P1.length === 3 ? ['Reactants', 'Products'] : P1.length === 5 ? ['Reactants', mode === 'count' ? '' : 'Intermediate', 'Products'] : ['Reactants', '', '', 'Products']
      var fig = { type: 'profile', alt: 'Energy profile with a numbered energy axis in kJ/mol and gridlines every ' + n0(tk.step) + ' kJ/mol. ' + (P2 ? 'The solid curve (uncatalyzed) ' + describe(P1) + '. The dashed curve (catalyzed) ' + describe(P2) + '.' : 'The curve ' + describe(P1) + '.'),
        yLabel: 'Potential energy (kJ/mol)', showValues: true, path: mkPath(P1, labels) }
      if (P2) { fig.path2 = mkPath(P2); fig.pathLabel = 'Uncatalyzed'; fig.path2Label = 'Catalyzed' }
      var intro = P2 ? h.pick(['The energy profiles for the reaction represented by the equation with and without a catalyst are shown below.',
        'The diagram below shows the energy profile for the reaction represented by the equation along two pathways, one without a catalyst and one with a catalyst.',
        'The reaction represented by the equation is carried out without a catalyst and then with a catalyst. The energy profiles for the two pathways are shown below.'])
        : mode === 'count' ? h.pick(['The energy profile for the reaction represented by the equation is shown below.',
          'A student is given the energy profile shown below for the reaction represented by the equation.',
          'The diagram below shows how the potential energy changes as the reaction represented by the equation proceeds.'])
        : shape === 'one' ? h.pick(['The reaction represented by the equation occurs in a single elementary step. The energy profile for the reaction is shown below.',
          'The energy profile for the reaction represented by the equation, which occurs in a single elementary step, is shown below.',
          'The diagram below shows the energy profile for the reaction represented by the equation, which is a single elementary step.'])
        : h.pick(['The reaction represented by the equation occurs by a two-step mechanism. The energy profile for the reaction is shown below.',
          'The energy profile for the reaction represented by the equation, which occurs in two elementary steps, is shown below.',
          'The diagram below shows the energy profile for the reaction represented by the equation, which has a two-step mechanism.'])
      var stem = '<p>' + h.pick(PROF_EQ) + '</p><p>' + intro + '</p>'
      function num(v, why) { return { text: K(v), v: v, why: why } }

      if (mode === 'eaf' || mode === 'ear') {
        var fwd = mode === 'eaf', cv, askE, whyE, solE, takeE, poolE, easy = false
        if (shape === 'two') {
          var R = P1[0], T1 = P1[1], I = P1[2], T2 = P1[3], P = P1[4], k = h.int(1, 2)
          if (k === 1) {
            cv = T1 - R
            poolE = [
              num(T1, 'This is the energy of the first peak read directly from the axis. An activation energy is a difference: from the reactants at ' + K(R) + ' up to the first peak at ' + K(T1) + '.'),
              num(T1 - I, 'This is measured from the intermediate (' + K(I) + ') up to the first peak, ' + diff(T1, I) + ', which is the activation energy of the reverse of step 1. Step 1 starts at the reactants, at ' + K(R) + '.'),
              num(T2 - I, 'This is the activation energy of step 2, measured from the intermediate to the second peak: ' + diff(T2, I) + '. Step 1 runs from the reactants (' + K(R) + ') to the first peak (' + K(T1) + ').'),
              num(Math.abs(I - R), 'This is the energy difference between the reactants (' + K(R) + ') and the intermediate (' + K(I) + '), the energy change of step 1. The activation energy is the climb from the reactants to the first peak.'),
              num(R, 'This is the energy of the reactants read from the axis, not a difference. The activation energy of step 1 is the first peak minus this value: ' + diff(T1, R) + '.')
            ]
            if (T2 > T1) poolE.push(num(T2 - R, 'This is measured from the reactants to the second peak, ' + diff(T2, R) + '. Step 1 passes over the first peak only, which is at ' + K(T1) + '.'))
          } else {
            cv = T2 - I
            poolE = [
              num(T2, 'This is the energy of the second peak read directly from the axis. An activation energy is a difference: from the intermediate at ' + K(I) + ' up to the second peak at ' + K(T2) + '.'),
              num(T2 - P, 'This is measured from the products (' + K(P) + ') up to the second peak, ' + diff(T2, P) + ', which is the activation energy of the reverse of step 2. In the forward direction step 2 starts at the intermediate, at ' + K(I) + '.'),
              num(T1 - R, 'This is the activation energy of step 1, measured from the reactants to the first peak: ' + diff(T1, R) + '. Step 2 runs from the intermediate (' + K(I) + ') to the second peak (' + K(T2) + ').'),
              num(Math.abs(P - I), 'This is the energy difference between the intermediate (' + K(I) + ') and the products (' + K(P) + '), the energy change of step 2. The activation energy is the climb from the intermediate to the second peak.'),
              num(I, 'This is the energy of the intermediate read from the axis, not a difference. The activation energy of step 2 is the second peak minus this value: ' + diff(T2, I) + '.')
            ]
            if (T2 > R) poolE.push(num(T2 - R, 'This is measured from the reactants (' + K(R) + ') to the second peak, ' + diff(T2, R) + '. Step 2 starts at the intermediate, at ' + K(I) + ', not at the reactants.'))
          }
          var sLev = k === 1 ? R : I, sPk = k === 1 ? T1 : T2, sName = k === 1 ? 'reactants' : 'intermediate', nth = k === 1 ? 'first' : 'second'
          askE = 'Based on the profile, what is the activation energy of the ' + nth + ' step of the mechanism?'
          whyE = 'Step ' + k + ' starts at the ' + sName + ' (' + K(sLev) + ') and must reach the ' + nth + ' peak (' + K(sPk) + '), a climb of ' + diff(sPk, sLev) + '.'
          solE = '<p>Each elementary step has its own activation energy, measured from the level where that step starts up to the peak it must cross.</p><p>Step ' + k + ' starts at the ' + sName + ', at ' + K(sLev) + ' on the axis, and its peak (the ' + nth + ' peak) is at ' + K(sPk) + '.</p><p>E<sub>a</sub> = ' + K(sPk) + ' − ' + K(sLev) + ' = ' + K(cv) + '. For comparison, step ' + (3 - k) + ' has an activation energy of ' + (k === 1 ? diff(T2, I) : diff(T1, R)) + '.</p>'
          takeE = 'Measure the activation energy of each step from the level where that step begins: step 1 from the reactants, step 2 from the intermediate.'
        } else {
          var Rr = P1[0], Pp = P1[2], useCat = P2 ? h.chance(0.5) : false, Tp = useCat ? P2[1] : P1[1], To = P2 ? (useCat ? P1[1] : P2[1]) : 0
          var st = fwd ? Rr : Pp, far = fwd ? Pp : Rr, stN = fwd ? 'reactants' : 'products', farN = fwd ? 'products' : 'reactants', dirN = fwd ? 'forward' : 'reverse', othN = fwd ? 'reverse' : 'forward'
          var curve = P2 ? (useCat ? ' of the catalyzed pathway (dashed curve)' : ' of the uncatalyzed pathway (solid curve)') : ''
          cv = Tp - st; easy = !P2
          poolE = [
            num(Tp - far, 'This is measured from the ' + farN + ', ' + diff(Tp, far) + ', which is the activation energy of the ' + othN + ' reaction. The ' + dirN + ' reaction starts at the ' + stN + ', at ' + K(st) + '.'),
            num(Tp, 'This is the energy of the peak' + curve + ' read directly from the axis. An activation energy is a difference: from the ' + stN + ' at ' + K(st) + ' up to the peak at ' + K(Tp) + '.'),
            num(Math.abs(Pp - Rr), 'This is the energy difference between the reactants (' + K(Rr) + ') and the products (' + K(Pp) + '), which is the size of ΔE for the reaction. The activation energy is the climb from the ' + stN + ' to the peak.'),
            num(st, 'This is the energy of the ' + stN + ' read from the axis, not a difference. The activation energy is the peak minus this value: ' + diff(Tp, st) + '.')
          ]
          if (P2) {
            poolE.push(num(To - st, 'This is the activation energy of the ' + (useCat ? 'uncatalyzed pathway (solid curve)' : 'catalyzed pathway (dashed curve)') + ', ' + diff(To, st) + '. The question asks about the ' + (useCat ? 'catalyzed' : 'uncatalyzed') + ' pathway, whose peak is at ' + K(Tp) + '.'))
            poolE.push(num(P1[1] - P2[1], 'This is the amount by which the catalyst lowers the peak, ' + diff(P1[1], P2[1]) + ', not the height of a barrier. The barrier is measured from the ' + stN + ' (' + K(st) + ') to the peak (' + K(Tp) + ').'))
          } else poolE.push(num(far, 'This is the energy of the ' + farN + ' read from the axis. The ' + dirN + ' activation energy does not involve the ' + farN + ': it is the peak minus the ' + stN + ', ' + diff(Tp, st) + '.'))
          askE = 'Based on the profile' + (P2 ? 's' : '') + ', what is the activation energy of the ' + dirN + ' reaction' + (P2 ? (useCat ? ' when the catalyst is present?' : ' when no catalyst is present?') : '?')
          whyE = 'The ' + dirN + ' reaction starts at the ' + stN + ' (' + K(st) + ') and must reach the peak' + curve + ' (' + K(Tp) + '), a climb of ' + diff(Tp, st) + '.'
          solE = '<p>The activation energy is the energy difference between the starting point of a reaction and the top of the barrier (the transition state).</p><p>The ' + dirN + ' reaction starts at the ' + stN + ', which are at ' + K(st) + ' on the axis. The peak' + curve + ' is at ' + K(Tp) + '.</p><p>E<sub>a</sub> = ' + K(Tp) + ' − ' + K(st) + ' = ' + K(cv) + '. Measured from the ' + farN + ' instead, the same peak gives the activation energy of the ' + othN + ' reaction, ' + diff(Tp, far) + '.</p>'
          takeE = 'Activation energy = energy of the peak minus energy of the starting level: the reactants for the forward reaction, the products for the reverse reaction.'
        }
        return { difficulty: easy ? 1 : 2, stem: stem, figures: [fig], ask: '<p>' + askE + '</p>', correct: { text: K(cv), v: cv, why: whyE }, wrong: apart(cv, poolE, 0, true), solution: solE, takeaway: takeE }
      }

      if (mode === 'count') {
        var tgt = P2 || P1, nS = (tgt.length - 1) / 2, nI = nS - 1, cw = P2 ? 'dashed curve' : 'profile', seenC = {}, wrongC = []
        var pair = function (a, b) { return cap(NUMW[a]) + ' elementary step' + (a > 1 ? 's' : '') + ' and ' + (b ? NUMW[b] + ' intermediate' + (b > 1 ? 's' : '') : 'no intermediates') }
        var pkW = nS > 1 ? NUMW[nS] + ' peaks' : 'one peak', vlW = nI ? NUMW[nI] + ' valley' + (nI > 1 ? 's' : '') + ' between peaks' : 'no valley between peaks'
        var addC = function (a, b, why) { var key = a + ',' + b; if (a < 1 || b < 0 || (a === nS && b === nI) || seenC[key]) return; seenC[key] = 1; wrongC.push({ text: pair(a, b), why: why }) }
        if (P2) addC(1, 0, 'This describes the uncatalyzed pathway (solid curve), which has one peak and no valley. The catalyzed pathway (dashed curve) has two peaks with one valley between them.')
        addC(nS, nS, 'The number of steps is right, but this counts the ' + (nS > 1 ? NUMW[nS] + ' peaks as intermediates' : 'peak as an intermediate') + '. A peak is a transition state, which cannot be isolated; an intermediate is a valley between two peaks, and the ' + cw + ' has ' + vlW + '.')
        addC(nS + 1, nI, 'This counts the ' + NUMW[nS + 1] + ' levels of the ' + cw + ' (reactants, ' + (nI ? (nI > 1 ? 'valleys' : 'valley') + ', ' : '') + 'products) as steps. Each elementary step is one passage over a peak, and the ' + cw + ' has ' + pkW + '.')
        addC(nS + 1, nS, 'This counts the ' + NUMW[nS + 1] + ' levels of the ' + cw + ' as steps and the ' + (nS > 1 ? NUMW[nS] + ' peaks as intermediates' : 'peak as an intermediate') + '. Steps are counted by peaks (' + pkW + ') and intermediates by valleys (' + vlW + ').')
        if (nS > 1) {
          addC(nI, nS, 'This exchanges the two counts. The ' + cw + ' has ' + pkW + ', one for each elementary step, and ' + vlW + ', one for each intermediate.')
          addC(nS, 0, 'The number of steps is right, but the ' + (nI > 1 ? 'valleys' : 'valley') + ' between the peaks cannot be ignored. Each valley is a species that is formed in one step and consumed in the next, which is an intermediate.')
          addC(1, nI, 'This treats the change from reactants to products as a single step. Every peak is the transition state of a separate elementary step, and the ' + cw + ' has ' + pkW + '.')
        }
        if (nS > 2) addC(nI, nI, 'This counts only the valleys. The ' + NUMW[nI] + ' valleys give the number of intermediates, but steps are counted by the peaks, and the ' + cw + ' has ' + pkW + '.')
        var peaks = tgt.filter(function (v, i) { return i % 2 }), valleys = tgt.filter(function (v, i) { return i % 2 === 0 && i > 0 && i < tgt.length - 1 })
        return { difficulty: 1, stem: stem, figures: [fig],
          ask: '<p>' + (P2 ? 'Based on the profiles, how many elementary steps and how many intermediates are there in the catalyzed pathway?' : 'Based on the profile, how many elementary steps are in the mechanism of the reaction, and how many intermediates are formed?') + '</p>',
          correct: { text: pair(nS, nI), why: 'The ' + cw + ' has ' + pkW + (nS > 1 ? ', one for each elementary step, and ' : ', so there is one elementary step, and ') + (nI ? vlW + ', one for each intermediate.' : 'no valley between peaks, so no intermediate is formed.') },
          wrong: wrongC,
          solution: '<p>On an energy profile each peak is a transition state, and each elementary step passes over exactly one peak. A valley between two peaks is an intermediate: a species that is formed in one step and consumed in the next.</p><p>The ' + cw + ' has ' + pkW + ' (at ' + andList(peaks.map(n0)) + ' kJ/mol) and ' + vlW + (nI ? ' (at ' + andList(valleys.map(n0)) + ' kJ/mol)' : '') + ', so the ' + (P2 ? 'catalyzed pathway' : 'mechanism') + ' has ' + pair(nS, nI).toLowerCase() + '. The reactants and the products, at the two ends of the profile, are not intermediates.</p>',
          takeaway: 'Count the peaks to get the number of elementary steps and the valleys between peaks to get the number of intermediates.' }
      }

      if (mode === 'rds') {
        var r0 = P1[0], a1 = P1[1], m0 = P1[2], a2 = P1[3], p0 = P1[4], e1 = a1 - r0, e2 = a2 - m0, s = e1 > e2 ? 1 : 2, o = 3 - s, eS = s === 1 ? e1 : e2, eO = s === 1 ? e2 : e1
        var claim = function (step, x, rel, other, y) { return 'Step ' + step + ', because its activation energy (' + K(x) + ') is ' + rel + ' than that of step ' + other + ' (' + K(y) + ')' }
        var truth = 'Measured from the start of each step, the activation energies are ' + diff(a1, r0) + ' for step 1 and ' + diff(a2, m0) + ' for step 2'
        var wrongS = [
          { text: claim(o, eO, 'smaller', s, eS), why: 'The two activation energies are right, but the conclusion is reversed. A smaller barrier lets a larger fraction of collisions succeed, so step ' + o + ' is the faster step; the slow step is the one with the larger barrier.' },
          { text: claim(s, s === 1 ? a1 : a2, 'larger', o, s === 1 ? a2 : a1), why: 'Step ' + s + ' is the slow step, but ' + n0(a1) + ' and ' + K(a2) + ' are the energies of the two peaks, not activation energies. ' + truth + '.' },
          { text: o === 1 ? 'Step 1, because the first step of a mechanism always controls the rate of the steps that follow it' : 'Step 2, because the last step of a mechanism is the step in which the products of the reaction form',
            why: 'The position of a step in the mechanism does not decide its rate. The slow step is the one with the larger activation energy: step ' + s + ', with ' + K(eS) + ' compared with ' + K(eO) + ' for step ' + o + '.' }
        ]
        if (s === 2 && a2 - r0 !== e2) wrongS.push({ text: claim(2, a2 - r0, 'larger', 1, e1), why: 'Step 2 is the slow step, but its activation energy is not ' + K(a2 - r0) + '; that value is measured from the reactants. Step 2 starts at the intermediate (' + K(m0) + '), so its activation energy is ' + diff(a2, m0) + '.' })
        if (s === 2 && a1 > e2) wrongS.push({ text: claim(1, a1, 'larger', 2, e2), why: n0(a1) + ' kJ/mol is the energy of the first peak read from the axis, not the activation energy of step 1. Measured from the reactants (' + K(r0) + '), step 1 has ' + diff(a1, r0) + ', which is smaller than the ' + K(e2) + ' of step 2.' })
        if (s === 1 && a2 - p0 > e1) wrongS.push({ text: claim(2, a2 - p0, 'larger', 1, e1), why: n0(a2 - p0) + ' kJ/mol is measured from the products (' + K(p0) + ') up to the second peak, which is the activation energy of the reverse of step 2. In the forward direction step 2 starts at the intermediate: ' + diff(a2, m0) + ', smaller than the ' + K(e1) + ' of step 1.' })
        var d1 = m0 - r0, d2 = p0 - m0, dS = s === 1 ? d1 : d2, dO = s === 1 ? d2 : d1, sg = function (x) { return (x > 0 ? '+' : '') + K(x) }
        if (dO > dS) wrongS.push({ text: 'Step ' + o + ', because its energy change (' + sg(dO) + ') is more positive than that of step ' + s + ' (' + sg(dS) + ')',
          why: 'The energy change of a step, from where it starts to where it ends, does not determine its rate. The rate depends on the activation energy, which is larger for step ' + s + ' (' + K(eS) + ') than for step ' + o + ' (' + K(eO) + ').' })
        return { stem: stem, figures: [fig], ask: '<p>Which of the following identifies the rate-determining step of the reaction and gives a valid justification based on the profile?</p>',
          correct: { text: claim(s, eS, 'larger', o, eO), why: truth + '; the step with the larger activation energy, step ' + s + ', is the slower one.' },
          wrong: wrongS,
          solution: '<p>The larger the activation energy of an elementary step, the slower the step, and the slowest step is rate-determining. Measure each activation energy from the level where that step starts up to its peak.</p><p>Step 1 (reactants to first peak): ' + diff(a1, r0) + '.</p><p>Step 2 (intermediate to second peak): ' + diff(a2, m0) + '.</p><p>Step ' + s + ' has the larger activation energy, so it is the rate-determining step. Its peak, at ' + K(s === 1 ? a1 : a2) + ', is also the highest point on the profile.</p>',
          takeaway: 'Measure the activation energy of each step from the valley where that step starts; the step with the largest activation energy is the slow step.' }
      }

      // mode 'cat': what the catalyst changes and what it leaves alone
      var cR = P1[0], cT = P1[1], cP = P1[2], cC = P2[1], ea = cT - cR, eac = cC - cR, er = cT - cP, erc = cC - cP, low = cT - cC, dE = cP - cR
      var sgn = function (x) { return (x > 0 ? '+' : '') + K(x) }
      var lead = function (a, b) { return 'It lowers the activation energy of the forward reaction from ' + K(a) + ' to ' + K(b) }
      var same = ' and leaves ΔE of the reaction unchanged at ' + sgn(dE)
      var wrongK = [
        { text: lead(ea, eac) + ' and changes ΔE of the reaction from ' + sgn(dE) + ' to ' + sgn(dE - low), why: 'The activation energies are right, but ΔE does not change. The catalyst lowers only the peak; the reactants (' + K(cR) + ') and the products (' + K(cP) + ') are at the same energies on both curves, so ΔE = ' + n0(cP) + ' − ' + n0(cR) + ' = ' + sgn(dE) + ' either way.' },
        { text: lead(ea, eac) + ' and leaves the activation energy of the reverse reaction unchanged at ' + K(er), why: 'Both directions pass over the same peak, so lowering it lowers both barriers. The reverse activation energy, measured from the products (' + K(cP) + '), falls by the same ' + K(low) + ', from ' + K(er) + ' to ' + K(erc) + '.' },
        { text: lead(cT, cC) + same, why: n0(cT) + ' and ' + K(cC) + ' are the energies of the two peaks read from the axis. Activation energies are measured from the reactants (' + K(cR) + '): ' + diff(cT, cR) + ' without the catalyst and ' + diff(cC, cR) + ' with it.' },
        { text: lead(er, erc) + same, why: 'These values are measured from the products (' + K(cP) + '), so they are the activation energies of the reverse reaction. For the forward reaction, measured from the reactants (' + K(cR) + '), the change is from ' + K(ea) + ' to ' + K(eac) + '.' }
      ]
      if (low !== eac) wrongK.push({ text: lead(ea, low) + same, why: n0(low) + ' kJ/mol is the amount by which the barrier is lowered (' + diff(cT, cC) + '), not the new activation energy. With the catalyst the barrier is ' + diff(cC, cR) + '.' })
      return { stem: stem, figures: [fig], ask: '<p>Based on the profiles, which of the following correctly describes the effect of the catalyst on the reaction?</p>',
        correct: { text: lead(ea, eac) + same, why: 'Measured from the reactants (' + K(cR) + '), the barrier is ' + diff(cT, cR) + ' without the catalyst and ' + diff(cC, cR) + ' with it, while ΔE = ' + n0(cP) + ' − ' + n0(cR) + ' = ' + sgn(dE) + ' on both curves.' },
        wrong: wrongK,
        solution: '<p>A catalyst provides a pathway with a lower-energy transition state. It does not change the energies of the reactants or the products.</p><p>Without the catalyst (solid curve): E<sub>a</sub> = ' + diff(cT, cR) + '. With the catalyst (dashed curve): E<sub>a</sub> = ' + diff(cC, cR) + '. The reverse activation energy falls by the same ' + K(low) + ', from ' + K(er) + ' to ' + K(erc) + '.</p><p>Both curves start at ' + K(cR) + ' and end at ' + K(cP) + ', so ΔE = ' + n0(cP) + ' − ' + n0(cR) + ' = ' + sgn(dE) + ' with or without the catalyst.</p>',
        takeaway: 'A catalyst lowers the forward and reverse activation energies by the same amount and leaves ΔE of the reaction unchanged.' }
    }
  })
})(typeof window !== 'undefined' ? window : globalThis)
