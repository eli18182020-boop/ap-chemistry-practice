/* Unit 6 generators, part 2: heating curves, coffee-cup calorimetry, energy stoichiometry, bond enthalpies, enthalpies of formation,
   Hess's law, reading an energy diagram, and comparing heats in a data table. */
(function (g) {
  'use strict'
  var Gen = g.Gen
  var CU = 'J/(g·°C)', RXN = 'kJ/mol<sub>rxn</sub>'

  /** A signed number for ΔH values: "+178.3" or "−890.3". s is the already formatted text of x. */
  function signed(x, s) { return (x > 0 ? '+' : '') + s }
  /** "150" → "150." so that a whole number ending in zero shows its significant figures. */
  function dot(s) { return /^[1-9]\d0$/.test(s) ? s + '.' : s }
  /** Keeps the wrong choices that differ clearly (relative tolerance tol) from the correct value and from each other. */
  function distinct(correct, wrong, tol) {
    var out = [], texts = {}
    function near(a, b) { return Math.abs(a - b) <= tol * Math.max(Math.abs(a), Math.abs(b)) }
    texts[correct.text] = 1
    wrong.forEach(function (w) {
      if (!w || typeof w.v !== 'number' || !isFinite(w.v) || texts[w.text]) return
      if (near(w.v, correct.v) || out.some(function (o) { return near(o.v, w.v) })) return
      texts[w.text] = 1
      out.push(w)
    })
    return out
  }
  /**
   * Makes sure that the framework shows the mistake marked "must". The framework keeps a "must" choice first only among the
   * mistakes on its own side of the correct value, so at most two mistakes are left on the other side.
   */
  function withMust(h, correct, pool) {
    var m = pool.filter(function (w) { return w.must })[0]
    if (!m) return pool
    var high = m.v > correct.v
    var same = pool.filter(function (w) { return w !== m && (w.v > correct.v) === high })
    var other = h.shuffle(pool.filter(function (w) { return w !== m && (w.v > correct.v) !== high })).slice(0, 2)
    return [m].concat(same, other)
  }

  // ---------------------------------------------------------------------------------------------------------------
  // 6.5  Heating curve: temperature change(s) in J plus one phase change in kJ/mol
  // ---------------------------------------------------------------------------------------------------------------
  var LIQUIDS = [
    { name: 'ethanol', f: 'C2H6O', show: 'C<sub>2</sub>H<sub>5</sub>OH', cl: 2.44, vap: 38.6, bp: 78.4 },
    { name: 'methanol', f: 'CH4O', show: 'CH<sub>3</sub>OH', cl: 2.53, vap: 35.2, bp: 64.7 },
    { name: 'acetone', f: 'C3H6O', show: 'C<sub>3</sub>H<sub>6</sub>O', cl: 2.17, vap: 29.1, bp: 56.1 },
    { name: 'benzene', f: 'C6H6', show: 'C<sub>6</sub>H<sub>6</sub>', cl: 1.74, vap: 30.7, bp: 80.1 },
    { name: 'hexane', f: 'C6H14', show: 'C<sub>6</sub>H<sub>14</sub>', cl: 2.26, vap: 28.9, bp: 68.7 }
  ]
  var SOLIDS = [
    { name: 'benzene', f: 'C6H6', show: 'C<sub>6</sub>H<sub>6</sub>', cl: 1.74, fus: 9.87, mp: 5.5 },
    { name: 'acetic acid', f: 'C2H4O2', show: 'CH<sub>3</sub>COOH', cl: 2.05, fus: 11.7, mp: 16.6 },
    { name: 'cyclohexane', f: 'C6H12', show: 'C<sub>6</sub>H<sub>12</sub>', cl: 1.84, fus: 2.68, mp: 6.5 },
    { name: 'water', f: 'H2O', cl: 4.18, fus: 6.01, mp: 0 }
  ]

  Gen.define({
    id: 'u6-heating-curve', topic: '6.5', also: ['6.4'], skill: 'calc', difficulty: 3, conv: true, title: 'Total energy for a temperature change plus a phase change (J and kJ/mol mixed)',
    make: function (h) {
      var mode = h.pick(['ice', 'ice', 'boil', 'boil', 'steam', 'liq', 'liq', 'liq', 'melt', 'melt'])
      var m = h.step(12, 120, 0.5), Mg = h.fix(m, 1), f = 'H2O', steps, cool = false, other = null, scene, data, what = 'sample'
      function T(phase, c, lo, hi) { return { T: 1, phase: phase, c: c, lo: lo, hi: hi, dT: h.clean(hi - lo) } }
      function P(proc, dH, at) { return { P: 1, proc: proc, dH: dH, at: at } }
      function t1d(x) { return h.fix(x, 1) + '°C' }
      var FUSVAP = 'For water, the molar enthalpy of fusion is 6.01 kJ/mol and the molar enthalpy of vaporization is 40.7 kJ/mol.'
      if (mode === 'ice') {
        var tl = -h.step(5, 30, 1), th = h.step(10, 60, 1)
        steps = [T('ice', 2.03, tl, 0), P('fusion', 6.01, 0), T('liquid water', 4.18, 0, th)]
        other = { dH: 40.7, name: 'vaporization' }
        cool = h.chance(0.3)
        scene = cool ? 'liquid water at ' + t1d(th) + ' is cooled at a constant pressure of 1 atm until it has become ice at ' + t1d(tl)
          : 'ice at ' + t1d(tl) + ' is heated at a constant pressure of 1 atm until it has become liquid water at ' + t1d(th)
        data = 'The specific heat capacity of ice is 2.03 ' + CU + ', and that of liquid water is 4.18 ' + CU + '. ' + FUSVAP
      } else if (mode === 'boil') {
        var tb1 = h.step(15, 70, 1)
        steps = [T('liquid water', 4.18, tb1, 100), P('vaporization', 40.7, 100)]
        other = { dH: 6.01, name: 'fusion' }
        cool = h.chance(0.3)
        scene = cool ? 'steam at 100.0°C is cooled at a constant pressure of 1 atm until it has become liquid water at ' + t1d(tb1)
          : 'liquid water at ' + t1d(tb1) + ' is heated at a constant pressure of 1 atm until all of it has become steam at 100.0°C'
        data = 'The specific heat capacity of liquid water is 4.18 ' + CU + '. ' + FUSVAP
      } else if (mode === 'steam') {
        var ts1 = h.step(20, 80, 1), ts2 = h.step(105, 150, 5)
        steps = [T('liquid water', 4.18, ts1, 100), P('vaporization', 40.7, 100), T('steam', 2.01, 100, ts2)]
        other = { dH: 6.01, name: 'fusion' }
        cool = h.chance(0.3)
        scene = cool ? 'steam at ' + t1d(ts2) + ' is cooled at a constant pressure of 1 atm until it has become liquid water at ' + t1d(ts1)
          : 'liquid water at ' + t1d(ts1) + ' is heated at a constant pressure of 1 atm until it has become steam at ' + t1d(ts2)
        data = 'The specific heat capacity of liquid water is 4.18 ' + CU + ', and that of steam is 2.01 ' + CU + '. ' + FUSVAP
      } else if (mode === 'liq') {
        var s = h.pick(LIQUIDS), tq = h.step(15, 30, 0.5)
        f = s.f; what = s.name
        steps = [T('liquid ' + s.name, s.cl, tq, s.bp), P('vaporization', s.vap, s.bp)]
        scene = 'liquid ' + s.name + ', ' + s.show + ', at ' + t1d(tq) + ' is heated at a constant pressure of 1 atm until all of it has vaporized at its boiling point, ' + t1d(s.bp)
        data = 'The specific heat capacity of liquid ' + s.name + ' is ' + h.sig(s.cl, 3) + ' ' + CU + ', and the molar enthalpy of vaporization of ' + s.name + ' is ' + h.sig(s.vap, 3) + ' kJ/mol.'
      } else {
        var so = h.pick(SOLIDS), tm2 = h.clean(so.mp + h.step(15, 45, 0.5)), isW = so.f === 'H2O'
        f = so.f; what = isW ? 'sample' : so.name
        steps = [P('fusion', so.fus, so.mp), T(isW ? 'liquid water' : 'liquid ' + so.name, so.cl, so.mp, tm2)]
        if (isW) other = { dH: 40.7, name: 'vaporization' }
        scene = (isW ? 'ice at 0.0°C' : 'solid ' + so.name + ', ' + so.show + ', at its melting point, ' + t1d(so.mp) + ',') + ' is heated at a constant pressure of 1 atm until it has become ' + (isW ? 'liquid water' : 'liquid ' + so.name) + ' at ' + t1d(tm2)
        data = isW ? 'The specific heat capacity of liquid water is 4.18 ' + CU + '. ' + FUSVAP
          : 'The specific heat capacity of liquid ' + so.name + ' is ' + h.sig(so.cl, 3) + ' ' + CU + ', and the molar enthalpy of fusion of ' + so.name + ' is ' + h.sig(so.fus, 3) + ' kJ/mol.'
      }
      // The molar mass is printed to four significant figures (18.02 g/mol) and the moles are computed from that printed value.
      var Mfull = h.mm(f), M = h.roundSig(Mfull, 4), n = m / M, N = h.sig(n, 4)
      var Ts = steps.filter(function (x) { return x.T }), ph = steps.filter(function (x) { return x.P })[0]
      var S = 0
      Ts.forEach(function (x) { x.q = m * x.c * x.dT; S += x.q })
      var Ph = h.roundSig(n, 4) * ph.dH, total = S / 1000 + Ph
      var proc = ph.proc === 'fusion' ? (cool ? 'freezing' : 'melting') : (cool ? 'condensation' : 'vaporization')
      var verb = ph.proc === 'fusion' ? (cool ? 'freezes' : 'melts') : (cool ? 'condenses' : 'vaporizes')
      var plural = Ts.length > 1 ? 's' : '', SJ = h.sig(S, 4) + ' J', SK = h.sig(S / 1000, 4) + ' kJ', PK = h.sig(Ph, 4) + ' kJ', DH = h.sig(ph.dH, 3) + ' kJ/mol'
      // The worked solution adds the step values as printed (four significant figures); they must reproduce the key.
      var printed = Ph === 0 ? 0 : h.roundSig(Ph, 4)
      Ts.forEach(function (x) { printed += h.roundSig(x.q / 1000, 4) })
      if (h.sig(printed, 3) !== h.sig(total, 3)) return null
      // The unrounded molar mass (18.016 g/mol for water) must give the same key.
      if (h.sig(S / 1000 + m / Mfull * ph.dH, 3) !== h.sig(total, 3)) return null
      function kj(v) { return h.sig(v, 3) + ' kJ' }
      var correct = { text: kj(total), v: total, why: 'The temperature change' + plural + ' account' + (plural ? '' : 's') + ' for ' + SK + ' (from <i>mc</i>Δ<i>T</i>, converted from joules), and the ' + proc + ' of ' + N + ' mol accounts for ' + PK + '; the two are added in the same unit.' }
      var wrong = [
        { text: kj(S + Ph), v: S + Ph, why: 'This adds the ' + SJ + ' for the temperature change' + plural + ' directly to the ' + PK + ' for the ' + proc + ', although the units differ. The joules must first be divided by 1000 to give ' + SK + '.' },
        { text: kj(S / 1000 + m * ph.dH), v: S / 1000 + m * ph.dH, why: 'This multiplies the enthalpy of ' + ph.proc + ' by the mass, ' + Mg + ' g × ' + DH + '. That enthalpy is per mole, so the mass must first be converted to ' + N + ' mol.' },
        { text: kj(S / 1000), v: S / 1000, why: 'This counts only the temperature change' + plural + ', ' + SK + ', and leaves out the ' + proc + '. A phase change takes place at constant temperature but still ' + (cool ? 'releases' : 'requires') + ' energy, here ' + PK + '.' },
        { text: kj(Ph), v: Ph, why: 'This is only the energy for the ' + proc + ', ' + N + ' mol × ' + DH + '. The temperature change' + plural + ' of the sample ' + (cool ? 'release' : 'require') + (plural ? '' : 's') + ' another ' + SK + ', found with <i>mc</i>Δ<i>T</i>.' },
        { text: kj(S + Ph * 1000), v: S + Ph * 1000, why: 'This is the total in joules, ' + SJ + ' + ' + h.sig(Ph * 1000, 4) + ' J, labeled as kilojoules. A sum found in joules must be divided by 1000 J/kJ.' }
      ]
      if (Ts.length === 2) Ts.forEach(function (x, i) {
        var o = Ts[1 - i], v = (S - x.q + m * o.c * x.dT) / 1000 + Ph
        wrong.push({ text: kj(v), v: v, why: 'This uses ' + h.sig(o.c, 3) + ' ' + CU + ', the specific heat capacity of ' + o.phase + ', for the ' + x.phase + ' as well. Each phase has its own specific heat capacity; for ' + x.phase + ' it is ' + h.sig(x.c, 3) + ' ' + CU + '.' })
      })
      if (other) wrong.push({ text: kj(S / 1000 + n * other.dH), v: S / 1000 + n * other.dH, why: 'This uses the enthalpy of ' + other.name + ', ' + h.sig(other.dH, 3) + ' kJ/mol, for the phase change. The sample ' + verb + ', so the enthalpy of ' + ph.proc + ', ' + DH + ', is the one that applies.' })
      if (Ts.length === 1) {
        var x1 = Ts[0], tEnd = cool ? x1.lo : x1.hi, vT = m * x1.c * tEnd / 1000 + Ph
        wrong.push({ text: kj(vT), v: vT, why: 'This uses the final temperature, ' + t1d(tEnd) + ', as if it were the temperature change. The ' + x1.phase + ' changes temperature by ' + t1d(x1.hi) + ' − ' + t1d(x1.lo) + ' = ' + t1d(x1.dT) + '.' })
      }
      // worked solution, in the order in which the process happens
      var order = cool ? steps.slice().reverse() : steps
      var lines = order.map(function (x) {
        if (x.T) return (cool ? 'Cool' : 'Warm') + ' the ' + x.phase + ' from ' + t1d(cool ? x.hi : x.lo) + ' to ' + t1d(cool ? x.lo : x.hi) + ': <i>q</i> = <i>mc</i>Δ<i>T</i> = (' + Mg + ' g)(' + h.sig(x.c, 3) + ' ' + CU + ')(' + t1d(x.dT) + ') = ' + h.sig(x.q, 4) + ' J = ' + h.sig(x.q / 1000, 4) + ' kJ.'
        return proc.charAt(0).toUpperCase() + proc.slice(1) + ' at ' + t1d(x.at) + ': <i>n</i> = ' + Mg + ' g ÷ ' + h.sig(M, 4) + ' g/mol = ' + N + ' mol, so <i>q</i> = (' + N + ' mol)(' + DH + ') = ' + PK + (cool ? ' (' + proc + ' releases as much energy as ' + (ph.proc === 'fusion' ? 'melting' : 'vaporization') + ' absorbs).' : '.')
      })
      var sum = order.map(function (x) { return x.T ? h.sig(x.q / 1000, 4) + ' kJ' : PK }).join(' + ')
      return {
        stem: '<p>' + (/^(8|11\.|18\.)/.test(Mg) ? 'An ' : 'A ') + Mg + ' g sample of ' + scene + '. ' + data + ' What is the total amount of energy ' + (cool ? 'released' : 'absorbed') + ' by the ' + what + '?</p>',
        correct: correct,
        wrong: distinct(correct, wrong, 0.02),
        solution: lines.map(function (l) { return '<p>' + l + '</p>' }).join('') + '<p>Total energy ' + (cool ? 'released' : 'absorbed') + ' = ' + sum + ' = ' + kj(total) + '.</p>',
        takeaway: 'Treat each segment separately: <i>mc</i>Δ<i>T</i> (joules) for a temperature change, <i>n</i>Δ<i>H</i> (kilojoules) for a phase change; convert to one unit before adding.'
      }
    }
  })

  // ---------------------------------------------------------------------------------------------------------------
  // 6.6  Coffee-cup calorimetry: ΔH in kJ/mol_rxn for a neutralization or a dissolution
  // ---------------------------------------------------------------------------------------------------------------
  var NEUT = [
    { acid: 'HNO3', base: 'NaOH', salt: 'NaNO3' }, { acid: 'HCl', base: 'NaOH', salt: 'NaCl' }, { acid: 'HCl', base: 'KOH', salt: 'KCl' }, { acid: 'HNO3', base: 'KOH', salt: 'KNO3' },
    { acid: 'HBr', base: 'NaOH', salt: 'NaBr' }, { acid: 'HBr', base: 'KOH', salt: 'KBr' }, { acid: 'HI', base: 'NaOH', salt: 'NaI' },
    { acid: 'HClO4', base: 'NaOH', salt: 'NaClO4' }
  ]
  // molar enthalpies of solution at 25°C (kJ/mol); max = largest grams of salt per gram of water used, kept well below the
  // solubility at the lowest final temperature (KNO3 about 20, KCl about 30, NH4Cl about 32 g per 100 g of water near 8°C)
  var SALTS = [
    { f: 'NH4NO3', ions: 'NH<sub>4</sub><sup>+</sup>(aq) + NO<sub>3</sub><sup>−</sup>(aq)', dH: 25.7 },
    { f: 'NH4Cl', ions: 'NH<sub>4</sub><sup>+</sup>(aq) + Cl<sup>−</sup>(aq)', dH: 14.8, max: 0.25 },
    { f: 'KNO3', ions: 'K<sup>+</sup>(aq) + NO<sub>3</sub><sup>−</sup>(aq)', dH: 34.9, max: 0.13 },
    { f: 'KCl', ions: 'K<sup>+</sup>(aq) + Cl<sup>−</sup>(aq)', dH: 17.2, max: 0.22 },
    { f: 'NaOH', ions: 'Na<sup>+</sup>(aq) + OH<sup>−</sup>(aq)', dH: -44.5 },
    { f: 'KOH', ions: 'K<sup>+</sup>(aq) + OH<sup>−</sup>(aq)', dH: -57.6 },
    { f: 'CaCl2', ions: 'Ca<sup>2+</sup>(aq) + 2 Cl<sup>−</sup>(aq)', dH: -81.3 },
    { f: 'LiCl', ions: 'Li<sup>+</sup>(aq) + Cl<sup>−</sup>(aq)', dH: -37.0 }
  ]

  Gen.define({
    id: 'u6-coffee-cup', topic: '6.6', also: ['6.4'], skill: 'calc', difficulty: 3, title: 'ΔH in kJ/mol of reaction from coffee-cup calorimetry (neutralization or dissolution)',
    make: function (h) {
      var c = 4.18, neut = h.chance(0.5), ti = h.step(19, 25, 0.5), mass, dT, n, stem, lines, wrong = [], word
      var ASSUME = ' and that no heat is exchanged with the cup or the surroundings'
      var QS = '<i>q</i><sub>solution</sub>', QR = '<i>q</i><sub>rxn</sub>', MCT = '<i>q</i> = <i>mc</i>Δ<i>T</i>'
      function deg(x) { return h.fix(x, 1) + '°C' }
      var p, va, vb, ca, cb, na, nb, acidLim, nex, s, mw, ms, M
      if (neut) {
        p = h.pick(NEUT)
        va = h.pick([25, 40, 50, 60, 75, 100]); vb = h.pick([25, 40, 50, 60, 75, 100]); ca = h.pick([0.5, 0.75, 1, 1.25, 1.5, 2]); cb = h.pick([0.5, 0.75, 1, 1.25, 1.5, 2])
        na = h.clean(va * ca / 1000); nb = h.clean(vb * cb / 1000)
        if (Math.max(na, nb) / Math.min(na, nb) < 1.2) return null
        acidLim = na < nb; n = Math.min(na, nb); nex = Math.max(na, nb); mass = va + vb
        dT = Math.round(h.step(49, 58, 0.5) * 1000 * n / (mass * c) * 10) / 10
        if (dT < 3 || dT > 14.5) return null
      } else {
        // the molar mass is printed to four significant figures and the moles are computed from the printed value
        s = h.pick(SALTS); M = h.roundSig(h.mm(s.f), 4)
        mw = h.pick([50, 75, 100, 125, 150, 200]); ms = h.step(2, 16, 0.25); n = ms / M; mass = h.clean(mw + ms)
        if (s.max && ms / mw > s.max) return null
        dT = Math.round(-s.dH * (1 + h.step(-0.04, 0.04, 0.01)) * 1000 * n / (mass * c) * 10) / 10
        if (Math.abs(dT) < 2.5 || Math.abs(dT) > 15) return null
        // the unrounded molar mass must give the same key
        if (h.sig(mass * c * Math.abs(dT) / 1000 / (ms / h.mm(s.f)), Math.abs(dT) < 10 ? 2 : 3) !== h.sig(mass * c * Math.abs(dT) / 1000 / n, Math.abs(dT) < 10 ? 2 : 3)) return null
      }
      var tf = h.clean(ti + dT), aT = Math.abs(dT), sf = aT < 10 ? 2 : 3
      var q = mass * c * aT, qk = q / 1000, mag = qk / n, sign = dT > 0 ? -1 : 1, dH = sign * mag
      // The worked solution divides the printed (four-significant-figure) values; they must reproduce the key.
      if (h.sig(h.roundSig(qk, 4) / h.roundSig(n, 4), sf) !== h.sig(mag, sf)) return null
      function val(x) { return signed(x, h.sig(x, sf)) + ' ' + RXN }
      function add(v, why) { wrong.push({ text: val(v), v: v, why: why }) }
      var Q4 = h.sig(qk, 4), N = h.sig(n, neut ? 3 : 4), TI = deg(ti), TF = deg(tf), DT = deg(aT), up = dT > 0
      var correct = { text: val(dH), v: dH, why: 'The solution ' + (up ? 'gains ' : 'loses ') + Q4 + ' kJ, so ' + QR + ' = ' + signed(sign, h.sig(sign * qk, 4)) + ' kJ; dividing by the ' + N + ' mol of reaction that occurs gives a ' + (up ? 'negative' : 'positive') + ' Δ<i>H</i> because the surroundings ' + (up ? 'warmed' : 'cooled') + '.' }
      add(-dH, 'This keeps the sign of <i>q</i> for the solution. The solution ' + (up ? 'gained ' : 'lost ') + Q4 + ' kJ, so the reaction ' + (up ? 'released' : 'absorbed') + ' it: ' + QR + ' = −' + QS + ', and a process that ' + (up ? 'warms' : 'cools') + ' its surroundings has a ' + (up ? 'negative' : 'positive') + ' Δ<i>H</i>.')
      add(dH * 1000, 'This is the result in joules per mole, ' + h.sig(q, 4) + ' J ÷ ' + N + ' mol, labeled as kJ/mol. With <i>c</i> in ' + CU + ', <i>q</i> is in joules and must be divided by 1000.')
      add(sign * qk, 'This is ' + QR + ' for this one experiment, in kilojoules. Δ<i>H</i> in ' + RXN + ' is that heat divided by the ' + N + ' mol of reaction that took place.')
      add(sign * mass * c * tf / 1000 / n, 'This uses the final temperature, ' + TF + ', in place of the temperature change. Only Δ<i>T</i>, a change of ' + DT + ', belongs in ' + MCT + '.')
      add(sign * mass * c * (aT + 273) / 1000 / n, 'This adds 273 to the temperature change. A change of ' + DT + ' is also a change of ' + h.fix(aT, 1) + ' K, so nothing is added; 273 converts a temperature, not a temperature difference.')
      if (neut) {
        var A = h.f(p.acid), B = h.f(p.base), LIM = acidLim ? A : B, EX = acidLim ? B : A, vlim = acidLim ? va : vb
        var VA = h.fix(va, 1), VB = h.fix(vb, 1), CA = h.sig(ca, 3), CB = h.sig(cb, 3), NA = h.sig(na, 3), NB = h.sig(nb, 3), MASS = h.fix(mass, 1)
        add(sign * qk / nex, 'This divides by ' + h.sig(nex, 3) + ' mol, the amount of ' + EX + ', which is in excess. Only ' + N + ' mol of ' + LIM + ' is present, so only ' + N + ' mol of reaction takes place.')
        add(sign * qk / (na + nb), 'This divides by the moles of acid and base added together, ' + h.sig(na + nb, 3) + ' mol. One mole of reaction uses one mole of each, so the amount of reaction is the ' + N + ' mol of the limiting reactant, ' + LIM + '.')
        add(dH * vlim / mass, 'This uses a mass of only ' + h.fix(vlim, 1) + ' g, the ' + LIM + ' solution alone. All ' + MASS + ' g of the mixture is warmed, so the total mass belongs in ' + MCT + '.')
        word = 'reaction'
        stem = '<p>In a coffee-cup calorimeter, ' + VA + ' mL of ' + CA + ' M ' + A + '(aq) is mixed with ' + VB + ' mL of ' + CB + ' M ' + B + '(aq). Both solutions are initially at ' + TI + ', and the temperature of the mixture rises to a maximum of ' + TF + '. The reaction is represented by the equation below.</p>' +
          '<p>' + A + '(aq) + ' + B + '(aq) → ' + h.f(p.salt) + '(aq) + H<sub>2</sub>O(l)</p>' +
          '<p>Assume that the mixture has a density of 1.00 g/mL and a specific heat capacity of 4.18 ' + CU + ASSUME + '. What is Δ<i>H</i> for the reaction?</p>'
        lines = ['The mixture has a volume of ' + VA + ' mL + ' + VB + ' mL = ' + MASS + ' mL, so its mass is ' + MASS + ' g, and Δ<i>T</i> = ' + TF + ' − ' + TI + ' = ' + DT + '.',
          QS + ' = <i>mc</i>Δ<i>T</i> = (' + MASS + ' g)(4.18 ' + CU + ')(' + DT + ') = ' + h.sig(q, 4) + ' J = ' + Q4 + ' kJ, so ' + QR + ' = −' + Q4 + ' kJ.',
          'Moles: ' + A + ', ' + h.sig(va / 1000, 3) + ' L × ' + CA + ' M = ' + NA + ' mol; ' + B + ', ' + h.sig(vb / 1000, 3) + ' L × ' + CB + ' M = ' + NB + ' mol. ' + LIM + ' is limiting, so ' + N + ' mol of reaction occurs.']
      } else {
        var F = h.f(s.f), MW = h.fix(mw, 1), MS = h.fix(ms, 2), MT = h.fix(mass, 2)
        add(dH * mw / mass, 'This uses only the ' + MW + ' g of water as the mass. The dissolved solid is part of the solution whose temperature changes, so <i>m</i> = ' + MW + ' g + ' + MS + ' g = ' + MT + ' g.')
        add(dH * ms / mass, 'This uses only the ' + MS + ' g of solid as the mass in ' + MCT + '. The whole solution changes temperature, so <i>m</i> is ' + MT + ' g.')
        add(sign * qk / ms, 'This divides the heat by the mass of the solid, ' + MS + ' g, which gives kilojoules per gram. Dividing by ' + N + ' mol (' + MS + ' g ÷ ' + h.sig(M, 4) + ' g/mol) gives kilojoules per mole.')
        word = 'dissolution'
        stem = '<p>A student dissolves ' + MS + ' g of ' + F + '(s) in ' + MW + ' g of water in a coffee-cup calorimeter. The temperature of the liquid changes from ' + TI + ' to ' + TF + '. The dissolution is represented by the equation below.</p>' +
          '<p>' + F + '(s) → ' + s.ions + '</p>' +
          '<p>Assume that the mass of the solution is the mass of the water plus the mass of the solid, that the solution has a specific heat capacity of 4.18 ' + CU + ',' + ASSUME + '. What is Δ<i>H</i> for the dissolution?</p>'
        lines = ['The solution is the water plus the solid: <i>m</i> = ' + MW + ' g + ' + MS + ' g = ' + MT + ' g, and Δ<i>T</i> = ' + TF + ' − ' + TI + ' = ' + h.fix(dT, 1) + '°C.',
          QS + ' = <i>mc</i>Δ<i>T</i> = (' + MT + ' g)(4.18 ' + CU + ')(' + h.fix(dT, 1) + '°C) = ' + h.sig(-sign * q, 4) + ' J = ' + h.sig(-sign * qk, 4) + ' kJ, so ' + QR + ' = −' + QS + ' = ' + signed(sign, h.sig(sign * qk, 4)) + ' kJ.',
          '<i>n</i> = ' + MS + ' g ÷ ' + h.sig(M, 4) + ' g/mol = ' + N + ' mol of ' + F + '.']
      }
      lines.push('Δ<i>H</i> = ' + signed(sign, h.sig(sign * qk, 4)) + ' kJ ÷ ' + N + ' mol = ' + val(dH) + '.' + (sf === 2 ? ' (Two significant figures, because Δ<i>T</i> has two.)' : ''))
      return {
        stem: stem,
        correct: correct,
        wrong: distinct(correct, wrong, sf === 2 ? 0.06 : 0.02),
        solution: lines.map(function (l) { return '<p>' + l + '</p>' }).join(''),
        takeaway: 'For a ' + word + ' in a coffee cup, find <i>q</i> of the whole solution, reverse its sign, convert to kJ, and divide by the moles that reacted.'
      }
    }
  })

  // ---------------------------------------------------------------------------------------------------------------
  // 6.6  Energy stoichiometry: heat for a given mass, or mass for a given heat, from a thermochemical equation
  // ---------------------------------------------------------------------------------------------------------------
  /** "2|H2O|l" → { nu: 2, f: 'H2O', st: 'l' } */
  function species(str) { var a = str.split('|'); return { nu: +a[0], f: a[1], st: a[2] } }
  function eqSide(h, list) { return list.map(function (x) { return (x.nu === 1 ? '' : x.nu + ' ') + h.f(x.f) + '(' + x.st + ')' }).join(' + ') }
  // ΔH° values follow from the standard enthalpies of formation in the author guide.
  var THERMO = [
    { intro: 'Methane burns in oxygen according to the equation below.', r: ['1|CH4|g', '2|O2|g'], p: ['1|CO2|g', '2|H2O|l'], dH: -890.3, use: ['CH4', 'O2', 'CO2'] },
    { intro: 'Propane burns in oxygen according to the equation below.', r: ['1|C3H8|g', '5|O2|g'], p: ['3|CO2|g', '4|H2O|l'], dH: -2219.9, use: ['C3H8', 'O2', 'CO2'] },
    { intro: 'Ethanol burns in oxygen according to the equation below.', r: ['1|C2H5OH|l', '3|O2|g'], p: ['2|CO2|g', '3|H2O|l'], dH: -1366.7, use: ['C2H5OH', 'CO2', 'H2O'] },
    { intro: 'Ethane burns in oxygen according to the equation below.', r: ['2|C2H6|g', '7|O2|g'], p: ['4|CO2|g', '6|H2O|l'], dH: -3119.4, use: ['C2H6', 'CO2'] },
    { intro: 'Acetylene, C<sub>2</sub>H<sub>2</sub>, burns in oxygen according to the equation below.', r: ['2|C2H2|g', '5|O2|g'], p: ['4|CO2|g', '2|H2O|l'], dH: -2599.0, use: ['C2H2', 'O2'] },
    { intro: 'Methanol burns in oxygen according to the equation below.', r: ['2|CH3OH|l', '3|O2|g'], p: ['2|CO2|g', '4|H2O|l'], dH: -1452.8, use: ['CH3OH', 'H2O'] },
    { intro: 'Hydrogen burns in oxygen according to the equation below.', r: ['2|H2|g', '1|O2|g'], p: ['2|H2O|l'], dH: -571.6, use: ['H2', 'O2', 'H2O'] },
    { intro: 'In the thermite reaction, aluminum reacts with iron(III) oxide as represented below.', r: ['2|Al|s', '1|Fe2O3|s'], p: ['1|Al2O3|s', '2|Fe|s'], dH: -851.5, use: ['Al', 'Fe2O3', 'Fe'] },
    { intro: 'Magnesium burns in oxygen according to the equation below.', r: ['2|Mg|s', '1|O2|g'], p: ['2|MgO|s'], dH: -1203.2, use: ['Mg', 'MgO'] },
    { intro: 'Iron reacts with oxygen to form iron(III) oxide according to the equation below.', r: ['4|Fe|s', '3|O2|g'], p: ['2|Fe2O3|s'], dH: -1648.4, use: ['Fe', 'O2', 'Fe2O3'] },
    { intro: 'Ammonia is synthesized from its elements according to the equation below.', r: ['1|N2|g', '3|H2|g'], p: ['2|NH3|g'], dH: -91.8, use: ['N2', 'H2', 'NH3'] },
    { intro: 'Ammonia is oxidized by oxygen according to the equation below.', r: ['4|NH3|g', '5|O2|g'], p: ['4|NO|g', '6|H2O|g'], dH: -906.0, use: ['NH3', 'O2', 'NO'] },
    { intro: 'Sulfur dioxide is oxidized to sulfur trioxide according to the equation below.', r: ['2|SO2|g', '1|O2|g'], p: ['2|SO3|g'], dH: -197.8, use: ['SO2', 'O2', 'SO3'] },
    { intro: 'Calcium carbonate decomposes when it is heated strongly, as represented below.', r: ['1|CaCO3|s'], p: ['1|CaO|s', '1|CO2|g'], dH: 178.3, use: ['CaCO3', 'CaO', 'CO2'] },
    { intro: 'Liquid water can be decomposed into its elements by electrolysis, as represented below.', r: ['2|H2O|l'], p: ['2|H2|g', '1|O2|g'], dH: 571.6, use: ['H2O', 'H2', 'O2'] },
    { intro: 'At high temperatures nitrogen and oxygen react to form nitrogen monoxide, as represented below.', r: ['1|N2|g', '1|O2|g'], p: ['2|NO|g'], dH: 180.6, use: ['N2', 'NO'] },
    { intro: 'Methane reacts with steam according to the equation below.', r: ['1|CH4|g', '1|H2O|g'], p: ['1|CO|g', '3|H2|g'], dH: 206.1, use: ['CH4', 'H2', 'CO'] },
    { intro: 'Steam reacts with hot carbon (graphite) according to the equation below.', r: ['1|C|s', '1|H2O|g'], p: ['1|CO|g', '1|H2|g'], dH: 131.3, use: ['C', 'H2O', 'H2'] }
  ]

  Gen.define({
    id: 'u6-reaction-heat', topic: '6.6', also: ['4.5'], skill: 'calc', difficulty: 2, title: 'Heat released or absorbed by a given mass (or mass for a given heat) from a thermochemical equation',
    make: function (h) {
      var rx = h.pick(THERMO), R = rx.r.map(species), Pr = rx.p.map(species), all = R.concat(Pr)
      var xf = h.pick(rx.use), x = all.filter(function (a) { return a.f === xf })[0]
      if (!x) return null
      var isR = R.indexOf(x) >= 0, nu = x.nu, Mfull = h.mm(x.f), M = h.roundSig(Mfull, 4), X = h.f(x.f), XS = X + '(' + x.st + ')', H = Math.abs(rx.dH), exo = rx.dH < 0
      var rel = exo ? 'released' : 'absorbed', MM = h.sig(M, 4), HS = h.fix(H, 1), DHS = signed(rx.dH, h.fix(rx.dH, 1))
      var others = all.filter(function (a) { return a !== x && a.nu !== nu }), alt = others.length ? h.pick(others) : null
      var does = isR ? (R.length === 1 ? 'decomposes completely' : 'reacts completely') : 'is produced'
      var eq = '<p>' + rx.intro + '</p><p>' + eqSide(h, R) + ' → ' + eqSide(h, Pr) + '<br>Δ<i>H</i>° = ' + DHS + ' ' + RXN + '</p>'
      var per = HS + ' kJ is ' + rel + ' for every ' + (nu === 1 ? 'mole' : nu + ' mol') + ' of ' + X + ' that ' + (isR ? 'reacts' : 'forms')
      var mode = h.pick(['heat', 'heat', 'describe', 'mass', 'mass']), wrong = [], correct
      function add(v, text, why, must) { wrong.push({ text: text, v: v, why: why, must: must }) }

      if (mode === 'mass') {
        var Q = h.roundSig(H * h.step(0.2, 5, 0.1) * h.pick([0.8, 1, 1.25]), 3), QS = dot(h.sig(Q, 3)), nr = Q / H, mAns = nr * nu * M, NR = h.sig(nr, 4)
        if (Math.abs(nr - 1) < 0.02 || h.sig(h.roundSig(nr, 4) * nu * M, 3) !== h.sig(mAns, 3) || h.sig(nr * nu * Mfull, 3) !== h.sig(mAns, 3)) return null
        var gm = function (v) { return h.sig(v, 3) + ' g' }
        correct = { text: gm(mAns), v: mAns, why: QS + ' kJ ÷ ' + HS + ' kJ/mol<sub>rxn</sub> = ' + NR + ' mol of reaction, each mole of reaction involves ' + nu + ' mol of ' + X + ', and each mole of ' + X + ' has a mass of ' + MM + ' g.' }
        if (nu > 1) {
          add(nr * M, gm(nr * M), 'This treats ' + HS + ' kJ as the heat for 1 mol of ' + X + '. In the equation as written that heat goes with ' + nu + ' mol of ' + X + ', so ' + NR + ' mol of reaction involves ' + h.sig(nr * nu, 4) + ' mol of ' + X + '.')
          add(nr / nu * M, gm(nr / nu * M), 'This divides the ' + NR + ' mol of reaction by the coefficient ' + nu + '. Each mole of reaction involves ' + nu + ' mol of ' + X + ', so the moles of reaction must be multiplied by ' + nu + '.')
        }
        if (nu > 1) add(nr * nu * nu * M, gm(nr * nu * nu * M), 'This applies the coefficient twice: ' + NR + ' mol of reaction × ' + nu + ' already gives ' + h.sig(nr * nu, 4) + ' mol of ' + X + ', and multiplying by ' + nu + ' again counts each mole of ' + X + ' ' + nu + ' times.')
        add(Q * 1000 / H * nu * M, gm(Q * 1000 / H * nu * M), 'This changes the heat to joules, ' + h.sig(Q * 1000, 3) + ' J, but divides by Δ<i>H</i>° in kilojoules per mole of reaction. Both must be in kilojoules: ' + QS + ' kJ ÷ ' + HS + ' kJ/mol<sub>rxn</sub> = ' + NR + ' mol<sub>rxn</sub>.')
        add(nr * nu, gm(nr * nu), 'This is the number of moles of ' + X + ', ' + h.sig(nr * nu, 4) + ' mol, labeled as grams. It must still be multiplied by the molar mass, ' + MM + ' g/mol.')
        add(nr * nu / M, gm(nr * nu / M), 'This divides the ' + h.sig(nr * nu, 4) + ' mol of ' + X + ' by the molar mass. Moles are converted to grams by multiplying by ' + MM + ' g/mol.')
        add(H / Q * nu * M, gm(H / Q * nu * M), 'This divides Δ<i>H</i>° by the heat, ' + HS + ' ÷ ' + QS + ', which inverts the ratio. The moles of reaction are the heat divided by the heat per mole of reaction, ' + QS + ' kJ ÷ ' + HS + ' kJ/mol<sub>rxn</sub>.')
        if (alt) {
          var AF = h.f(alt.f), altR = R.indexOf(alt) >= 0
          add(nr * alt.nu * M, gm(nr * alt.nu * M), 'This uses ' + alt.nu + ', the coefficient of ' + AF + ', with the molar mass of ' + X + '. Each mole of reaction involves ' + nu + ' mol of ' + X + '.')
          var MA = h.roundSig(h.mm(alt.f), 4)
          add(nr * alt.nu * MA, gm(nr * alt.nu * MA), 'This is the mass of ' + AF + ' that ' + (altR ? 'reacts' : 'forms') + ', ' + NR + ' mol<sub>rxn</sub> × ' + alt.nu + ' × ' + h.sig(MA, 4) + ' g/mol. The question asks for ' + X + ': ' + nu + ' mol per mole of reaction, ' + MM + ' g/mol.')
        }
        return {
          stem: eq + '<p>What mass of ' + XS + ' ' + (isR ? 'reacts' : 'is produced') + ' when ' + QS + ' kJ of heat is ' + rel + ' by the reaction?</p>',
          correct: correct,
          wrong: distinct(correct, wrong, 0.02),
          solution: '<p>Δ<i>H</i>° belongs to the equation as written: ' + per + '.</p><p>Moles of reaction: ' + QS + ' kJ ÷ ' + HS + ' kJ/mol<sub>rxn</sub> = ' + NR + ' mol<sub>rxn</sub>.</p><p>Moles of ' + X + ': ' + NR + ' mol<sub>rxn</sub> × ' + nu + ' mol ' + X + '/mol<sub>rxn</sub> = ' + h.sig(nr * nu, 4) + ' mol.</p><p>Mass: ' + h.sig(nr * nu, 4) + ' mol × ' + MM + ' g/mol = ' + gm(mAns) + '.</p>',
          takeaway: 'Treat the heat as one more quantity in the balanced equation: |Δ<i>H</i>| kJ goes with the coefficient of each substance, in moles.'
        }
      }

      var kg = h.chance(0.3), m, MS
      if (kg) { var mk = h.step(0.25, 5, 0.05); m = h.clean(mk * 1000); MS = h.sig(mk, 3) + ' kg' } else { m = h.roundSig(M * h.step(0.15, 4, 0.01), 3); MS = dot(h.sig(m, 3)) + ' g' }
      var n = m / M, q = n / nu * H, N = h.sig(n, 4), G = dot(h.sig(m, 3)) + ' g'
      if (h.sig(h.roundSig(n, 4) / nu * H, 3) !== h.sig(q, 3) || h.sig(m / Mfull / nu * H, 3) !== h.sig(q, 3)) return null
      var tail = mode === 'describe' ? ' kJ of heat is ' + rel : ' kJ'
      function kj(v) { return h.sig(v, 3) + tail }
      correct = { text: kj(q), v: q, why: (mode === 'describe' ? 'Δ<i>H</i>° is ' + (exo ? 'negative' : 'positive') + ', so heat is ' + rel + '. ' : '') + G + ' is ' + N + ' mol of ' + X + ', and ' + per + ': (' + N + ' mol)(' + HS + ' kJ ÷ ' + nu + ' mol) = ' + h.sig(q, 3) + ' kJ.' }
      if (nu > 1) {
        add(n * H, kj(n * H), 'This multiplies the ' + N + ' mol of ' + X + ' by ' + HS + ' kJ, as if that heat went with 1 mol of ' + X + '. In the equation as written it goes with ' + nu + ' mol of ' + X + ', so the heat per mole of ' + X + ' is ' + HS + ' kJ ÷ ' + nu + '.')
        add(n * nu * H, kj(n * nu * H), 'This multiplies by the coefficient ' + nu + ' instead of dividing by it. ' + HS + ' kJ goes with ' + nu + ' mol of ' + X + ', so each mole of ' + X + ' accounts for ' + HS + ' kJ ÷ ' + nu + '.')
        add(n / nu / nu * H, kj(n / nu / nu * H), 'This divides by the coefficient ' + nu + ' twice, once to turn ' + N + ' mol of ' + X + ' into ' + h.sig(h.roundSig(n, 4) / nu, 4) + ' mol of reaction and again on ' + HS + ' kJ. Each mole of reaction goes with the full ' + HS + ' kJ.')
      }
      add(m / nu * H, kj(m / nu * H), 'This uses the mass in grams, ' + dot(h.sig(m, 3)) + ', as if it were a number of moles. The mass must first be divided by the molar mass, ' + MM + ' g/mol, to give ' + N + ' mol.')
      add(M / m / nu * H, kj(M / m / nu * H), 'This finds the moles as ' + MM + ' ÷ ' + dot(h.sig(m, 3)) + ', molar mass divided by mass. The number of moles is the mass divided by the molar mass, ' + N + ' mol.')
      if (kg) add(n / 1000 / nu * H, kj(n / 1000 / nu * H), 'This divides ' + MS.replace(' kg', '') + ' by the molar mass without converting kilograms to grams. Molar mass is in grams per mole, so the mass must be written as ' + G + '.')
      if (alt) add(n / alt.nu * H, kj(n / alt.nu * H), 'This uses ' + alt.nu + ', the coefficient of ' + h.f(alt.f) + ', with the moles of ' + X + '. The given amount is of ' + X + ', and ' + per + '.')
      var pool = distinct(correct, wrong, 0.02)
      // same amount, opposite direction. Its value differs by a hair only for the ordering: "absorbed" is always listed just
      // before "released", so the position within the pair never reveals which of the two is correct.
      if (mode === 'describe') pool.unshift({ text: h.sig(q, 3) + ' kJ of heat is ' + (exo ? 'absorbed' : 'released'), v: q * (exo ? 1 - 1e-9 : 1 + 1e-9), must: true, why: 'The amount is right, but the direction is reversed. Δ<i>H</i>° is ' + (exo ? 'negative' : 'positive') + ', which means that the reaction ' + (exo ? 'releases heat to' : 'absorbs heat from') + ' the surroundings.' })
      return {
        stem: eq + '<p>' + (mode === 'describe' ? 'Which of the following describes the heat transferred when ' : 'How much heat is ' + rel + ' when ') + MS + ' of ' + XS + ' ' + does + '?</p>',
        correct: correct,
        wrong: withMust(h, correct, pool),
        solution: '<p>Δ<i>H</i>° belongs to the equation as written: ' + per + '.' + (exo ? '' : ' The positive sign means that heat is absorbed.') + '</p><p>' + (kg ? MS + ' = ' + G + '. ' : '') + '<i>n</i> = ' + G + ' ÷ ' + MM + ' g/mol = ' + N + ' mol of ' + X + '.</p><p><i>q</i> = ' + N + ' mol ' + X + ' × (' + HS + ' kJ ÷ ' + nu + ' mol ' + X + ') = ' + h.sig(q, 3) + ' kJ ' + rel + '.</p>',
        takeaway: 'Δ<i>H</i> is per mole of reaction as written, so convert mass to moles and divide by that substance’s coefficient before multiplying by Δ<i>H</i>.'
      }
    }
  })

  // ---------------------------------------------------------------------------------------------------------------
  // 6.7  Bond enthalpies: estimate ΔH, or find one bond enthalpy from ΔH
  // ---------------------------------------------------------------------------------------------------------------
  var BE = { 'H–H': 436, 'C–H': 413, 'C–C': 347, 'C=C': 614, 'C≡C': 839, 'C–O': 358, 'C=O': 799, 'O–H': 463, 'O=O': 495, 'N≡N': 941, 'N–H': 391,
    'Cl–Cl': 242, 'H–Cl': 431, 'H–F': 567, 'F–F': 155, 'Br–Br': 193, 'H–Br': 366, 'C–Cl': 339 }
  // diatomic elements: students often give them no bond enthalpy, confusing it with ΔH°f = 0
  var ELEM = { H2: 1, Cl2: 1, F2: 1, Br2: 1, O2: 1, N2: 1 }
  function bondLabel(b) { return b === 'C=O' ? 'C=O (in CO<sub>2</sub>)' : b }
  // bonds in one molecule; "show" is a structural formula where the molecular formula would not show the bonding
  var MOL = {
    H2: { b: { 'H–H': 1 } }, Cl2: { b: { 'Cl–Cl': 1 } }, F2: { b: { 'F–F': 1 } }, Br2: { b: { 'Br–Br': 1 } }, O2: { b: { 'O=O': 1 } }, N2: { b: { 'N≡N': 1 } },
    HCl: { b: { 'H–Cl': 1 } }, HF: { b: { 'H–F': 1 } }, HBr: { b: { 'H–Br': 1 } }, NH3: { b: { 'N–H': 3 } }, H2O: { b: { 'O–H': 2 } }, CO2: { b: { 'C=O': 2 } },
    CH4: { b: { 'C–H': 4 } }, CH3Cl: { b: { 'C–H': 3, 'C–Cl': 1 } }, CH2Cl2: { b: { 'C–H': 2, 'C–Cl': 2 } },
    C2H4: { show: 'H<sub>2</sub>C=CH<sub>2</sub>', b: { 'C=C': 1, 'C–H': 4 } }, C2H6: { show: 'H<sub>3</sub>C–CH<sub>3</sub>', b: { 'C–C': 1, 'C–H': 6 } },
    C2H2: { show: 'HC≡CH', b: { 'C≡C': 1, 'C–H': 2 } }, C3H8: { show: 'H<sub>3</sub>C–CH<sub>2</sub>–CH<sub>3</sub>', b: { 'C–C': 2, 'C–H': 8 } },
    C2H4Cl2: { show: 'ClH<sub>2</sub>C–CH<sub>2</sub>Cl', b: { 'C–C': 1, 'C–H': 4, 'C–Cl': 2 } }, C2H5Cl: { show: 'H<sub>3</sub>C–CH<sub>2</sub>Cl', b: { 'C–C': 1, 'C–H': 5, 'C–Cl': 1 } },
    C2H5OH: { show: 'H<sub>3</sub>C–CH<sub>2</sub>–OH', b: { 'C–C': 1, 'C–H': 5, 'C–O': 1, 'O–H': 1 } }, CH3OH: { show: 'H<sub>3</sub>C–OH', b: { 'C–H': 3, 'C–O': 1, 'O–H': 1 } }
  }
  // gas-phase reactions, "coefficient formula"
  var BONDRX = [
    ['1 H2 + 1 Cl2', '2 HCl'], ['1 H2 + 1 F2', '2 HF'], ['1 H2 + 1 Br2', '2 HBr'], ['1 N2 + 3 H2', '2 NH3'], ['2 H2 + 1 O2', '2 H2O'],
    ['1 CH4 + 1 Cl2', '1 CH3Cl + 1 HCl'], ['1 CH4 + 2 Cl2', '1 CH2Cl2 + 2 HCl'], ['1 CH4 + 2 O2', '1 CO2 + 2 H2O'],
    ['1 C2H4 + 1 H2', '1 C2H6'], ['1 C2H2 + 2 H2', '1 C2H6'], ['1 C2H2 + 1 H2', '1 C2H4'], ['1 C2H4 + 1 Cl2', '1 C2H4Cl2'], ['1 C2H4 + 1 HCl', '1 C2H5Cl'],
    ['1 C2H4 + 1 H2O', '1 C2H5OH'], ['1 C2H6 + 1 Cl2', '1 C2H5Cl + 1 HCl'], ['1 C2H4 + 3 O2', '2 CO2 + 2 H2O'], ['2 C2H6 + 7 O2', '4 CO2 + 6 H2O'],
    ['2 CH3OH + 3 O2', '2 CO2 + 4 H2O'], ['1 C3H8 + 5 O2', '3 CO2 + 4 H2O'], ['2 C2H2 + 5 O2', '4 CO2 + 2 H2O'], ['4 HCl + 1 O2', '2 H2O + 2 Cl2'],
    ['2 NH3 + 3 Cl2', '1 N2 + 6 HCl'], ['2 NH3', '1 N2 + 3 H2'], ['2 H2O', '2 H2 + 1 O2'], ['1 C2H6', '1 C2H4 + 1 H2'], ['2 HCl', '1 H2 + 1 Cl2'],
    ['2 HBr', '1 H2 + 1 Br2'], ['2 HF', '1 H2 + 1 F2'], ['1 C2H5OH', '1 C2H4 + 1 H2O']
  ]

  Gen.define({
    id: 'u6-bond-enthalpy', topic: '6.7', skill: 'calc', difficulty: 2, title: 'ΔH estimated from average bond enthalpies (or one bond enthalpy from ΔH)',
    make: function (h) {
      var rx = h.pick(BONDRX)
      function side(str) { return str.split(' + ').map(function (t) { var a = t.split(' '), mol = MOL[a[1]]; return { nu: +a[0], key: a[1], b: mol.b, show: mol.show || h.f(a[1]) } }) }
      var R = side(rx[0]), P = side(rx[1])
      function name(sp) { return (sp.nu === 1 ? '' : sp.nu + ' ') + sp.show }
      function eqText(list) { return list.map(function (sp) { return name(sp) + '(g)' }).join(' + ') }
      /** Energy of all bonds on one side. o.skip: a bond left out; o.noCoef: species counted once; o.single: species with each kind of bond counted once; o.all1: no coefficients. */
      function total(list, o) {
        var t = 0
        list.forEach(function (sp) { var nu = (o.all1 || o.noCoef === sp) ? 1 : sp.nu; for (var b in sp.b) if (b !== o.skip) t += nu * (o.single === sp ? 1 : sp.b[b]) * BE[b] })
        return t
      }
      /** { 'C–H': 4, 'O=O': 2 } for one side, in order of appearance */
      function counts(list) { var c = {}; list.forEach(function (sp) { for (var b in sp.b) c[b] = (c[b] || 0) + sp.nu * sp.b[b] }); return c }
      function molSum(sp) { var t = 0; for (var b in sp.b) t += sp.b[b] * BE[b]; return t }
      function isMulti(sp) { for (var b in sp.b) if (sp.b[b] > 1) return true; return false }
      function multiText(sp) { var a = []; for (var b in sp.b) if (sp.b[b] > 1) a.push(sp.b[b] + ' ' + b + ' bonds'); return a.join(' and ') }
      /** "N2: 1 N≡N; 3 H2: 3 H–H" */
      function inventory(list, unknown) { return list.map(function (sp) { var a = []; for (var b in sp.b) a.push(sp.nu * sp.b[b] + ' ' + b); return name(sp) + ': ' + a.join(', ') }).join('; ') }
      /** "941 + 3(436)" (the unknown bond appears as kx) */
      function expr(c, unknown) { var a = []; for (var b in c) a.push(b === unknown ? (c[b] === 1 ? '' : c[b]) + '<i>x</i>' : (c[b] === 1 ? '' : c[b]) + (c[b] === 1 ? BE[b] : '(' + BE[b] + ')')); return a.join(' + ') }
      var cR = counts(R), cP = counts(P), B = total(R, {}), F = total(P, {}), dH = B - F
      var bonds = Object.keys(cR).concat(Object.keys(cP).filter(function (b) { return !(b in cR) }))
      var eq = '<p>' + eqText(R) + ' → ' + eqText(P) + '</p>'
      function dh(v) { return signed(v, h.fix(v, 0)) + ' ' + RXN }
      function kJ(v) { return h.fix(v, 0) + ' kJ' }
      var wrong = [], correct
      var oneSided = bonds.filter(function (b) { return !((b in cR) && (b in cP)) })

      if (h.chance(0.45) && oneSided.length) {
        // ---- find one bond enthalpy from ΔH ----
        var u = h.pick(oneSided), onR = u in cR, k = onR ? cR[u] : cP[u], list = onR ? R : P, usp = list.filter(function (sp) { return u in sp.b })[0]
        var x = BE[u], tot = k * x
        var be = function (v) { return h.fix(v, 0) + ' kJ/mol' }
        var add = function (v, why) { v = Math.round(v); if (v > 0) wrong.push({ text: be(v), v: v, why: why }) }
        var sameKnown = total(list, { skip: u }), need = onR ? dH + F - sameKnown : B - dH - sameKnown
        correct = { text: be(x), v: x, why: 'With Δ<i>H</i> ≈ bonds broken − bonds formed, the bonds ' + (onR ? 'broken' : 'formed') + ' must total ' + kJ(onR ? B : F) + ', which leaves ' + kJ(tot) + ' for the ' + (k === 1 ? 'one mole of ' + u + ' bonds.' : k + ' mol of ' + u + ' bonds, and ' + tot + ' ÷ ' + k + ' = ' + x + ' kJ/mol.') }
        var flipped = onR ? -dH + F - sameKnown : B + dH - sameKnown
        add(flipped / k, 'This reverses the relationship, setting bonds formed − bonds broken equal to ' + dh(dH).replace(' ' + RXN, ' kJ') + '. Because Δ<i>H</i> ≈ bonds broken − bonds formed, the bonds ' + (onR ? 'broken' : 'formed') + ' must total ' + kJ(onR ? B : F) + ', not ' + kJ(flipped + sameKnown) + '.')
        if (k > 1) add(tot, 'This is the energy of all ' + k + ' mol of ' + u + ' bonds in the equation, ' + kJ(tot) + '. It must be divided by ' + k + ' to give the enthalpy of one mole of ' + u + ' bonds.')
        if (usp.nu > 1 && usp.b[u] > 1) {
          add(tot / usp.nu, 'This divides ' + kJ(tot) + ' by the coefficient ' + usp.nu + ' only. Each ' + usp.show + ' molecule has ' + usp.b[u] + ' ' + u + ' bonds, so ' + usp.nu + ' mol of ' + usp.show + ' contains ' + k + ' mol of them.')
          add(tot / usp.b[u], 'This divides ' + kJ(tot) + ' by the ' + usp.b[u] + ' ' + u + ' bonds in one molecule but ignores the coefficient ' + usp.nu + '. The equation has ' + k + ' mol of ' + u + ' bonds.')
        }
        add((onR ? F - sameKnown : B - sameKnown) / k, 'This sets the energy of the bonds broken equal to the energy of the bonds formed, as if Δ<i>H</i> were zero. The difference between the two totals must equal ' + dh(dH) + '.')
        R.concat(P).forEach(function (sp) {
          var inR = R.indexOf(sp) >= 0, others = Object.keys(sp.b).filter(function (b) { return b !== u })
          // a smaller total on the unknown's own side raises what the unknown bonds must supply; on the other side it lowers it
          var sgn = (inR === onR) ? 1 : -1
          if (ELEM[sp.key] && sp !== usp) {
            var fe = sp.nu * molSum(sp)
            add((need + sgn * fe) / k, 'This leaves out the bonds in ' + name(sp) + ', as if an element had no bond enthalpy. An element in its standard state has Δ<i>H</i>°<sub>f</sub> = 0, but ' + (inR ? 'breaking' : 'forming') + ' its bonds still ' + (inR ? 'absorbs ' : 'releases ') + kJ(fe) + '.')
          } else if (inR !== onR) {
            // a compound on the other side of the equation forgotten altogether
            var fo = sp.nu * molSum(sp)
            if ((need - fo) / k >= 100) add((need - fo) / k, 'This leaves out the bonds in ' + name(sp) + ' on the other side of the equation. Those bonds are ' + (inR ? 'broken' : 'formed') + ' too and must be counted: ' + (sp.nu === 1 ? '' : sp.nu + ' × ' + molSum(sp) + ' = ') + kJ(fo) + '.')
          }
          if (!others.length) return
          var full = 0, once = 0, single = 0
          others.forEach(function (b) { full += sp.nu * sp.b[b] * BE[b]; once += sp.b[b] * BE[b]; single += sp.nu * BE[b] })
          // in the molecule that holds the unknown bond the same slip also changes how many unknown bonds are counted
          var isU = sp === usp, kOnce = isU ? k - sp.nu * sp.b[u] + sp.b[u] : k, kSingle = isU ? k - sp.nu * sp.b[u] + sp.nu : k
          if (sp.nu > 1) add((need + sgn * (full - once)) / kOnce, 'This ignores the coefficient ' + sp.nu + ' of ' + sp.show + ' and counts the bonds of only one molecule' + (isU ? ', so it uses ' + kOnce + ' ' + u + ' bond' + (kOnce === 1 ? '' : 's') + ' instead of ' + k : '') + '. With ' + sp.nu + ' mol of ' + sp.show + ', its ' + (isU ? 'other ' : '') + 'bonds contribute ' + kJ(full) + ', not ' + kJ(once) + '.')
          if (full !== single && others.some(function (b) { return sp.b[b] > 1 })) add((need + sgn * (full - single)) / kSingle, 'This counts each kind of bond in ' + sp.show + ' only once per molecule. Each ' + sp.show + ' molecule has ' + multiText({ b: sp.b }) + '.')
        })
        var cU = onR ? cR : cP
        // Most slips here add bonds, so the true value is often the smallest choice. Questions with no smaller distractor
        // are drawn less often, so that "pick the smallest" does not work as a strategy.
        var pool = distinct(correct, wrong, 0.02)
        if (!pool.some(function (w) { return w.v < x }) && h.chance(0.6)) return null
        var rows = bonds.map(function (b) { return [bondLabel(b), b === u ? '?' : String(BE[b])] })
        var KX = (k === 1 ? '' : k) + '<i>x</i>', simple = KX + (sameKnown ? ' + ' + sameKnown : ''), raw = expr(cU, u), sideTxt = raw === simple ? raw : raw + ' = ' + simple
        return {
          stem: '<p>The gas-phase reaction represented below has Δ<i>H</i> = ' + dh(dH) + '. The table gives average bond enthalpies for the bonds involved, except for the ' + u + ' bond.</p>' + eq,
          figures: [{ type: 'table', alt: 'Table of average bond enthalpies in kJ/mol: ' + bonds.map(function (b) { return b === u ? b + ' not given' : (b === 'C=O' ? 'C=O in CO2' : b) + ' ' + BE[b] }).join('; ') + '.', headers: ['Bond', 'Average bond enthalpy (kJ/mol)'], rows: rows }],
          ask: '<p>Based on this information, what is the average bond enthalpy of the ' + u + ' bond?</p>',
          correct: correct,
          wrong: pool,
          solution: '<p>Δ<i>H</i> ≈ Σ(bonds broken) − Σ(bonds formed). Let <i>x</i> be the ' + u + ' bond enthalpy.</p>' +
            '<p>Bonds broken (' + inventory(R) + '): ' + (onR ? sideTxt : expr(cR, u) + ' = ' + B + ' kJ') + '.</p>' +
            '<p>Bonds formed (' + inventory(P) + '): ' + (onR ? expr(cP, u) + ' = ' + F + ' kJ' : sideTxt) + '.</p>' +
            '<p>' + h.fix(dH, 0) + ' = ' + (onR ? '(' + simple + ') − ' + F : B + ' − (' + simple + ')') + ', so ' + (k === 1 ? '' : KX + ' = ' + tot + ' and ') + '<i>x</i> = ' + x + ' kJ/mol.</p>',
          takeaway: 'Write Δ<i>H</i> ≈ bonds broken − bonds formed with every bond counted (bonds per molecule × coefficient), then solve for the unknown.'
        }
      }

      // ---- estimate ΔH ----
      function addH(v, why) { wrong.push({ text: dh(v), v: v, why: why }) }
      correct = { text: dh(dH), v: dH, why: 'Breaking the bonds of the reactants absorbs ' + kJ(B) + ', forming the bonds of the products releases ' + kJ(F) + ', and ' + B + ' − ' + F + ' = ' + h.fix(dH, 0) + ' kJ.' }
      addH(-dH, 'This subtracts in the wrong order, bonds formed minus bonds broken: ' + F + ' − ' + B + ' = ' + h.fix(-dH, 0) + ' kJ. Breaking bonds absorbs energy and forming bonds releases it, so Δ<i>H</i> ≈ ' + B + ' − ' + F + '.')
      addH(B, 'This is only the energy absorbed in breaking the bonds of the reactants, ' + kJ(B) + '. The ' + kJ(F) + ' released when the bonds of the products form must be subtracted.')
      addH(-F, 'This is only the energy released when the bonds of the products form, ' + kJ(F) + ', written as a negative value. The ' + kJ(B) + ' absorbed in breaking the bonds of the reactants must be added.')
      addH(-(B + F), 'This treats bond breaking as if it released energy and adds both totals as releases, −(' + B + ' + ' + F + '). Breaking bonds always absorbs energy; only forming bonds releases it.')
      var done = { r1: 0, p1: 0, r2: 0, p2: 0 }
      R.concat(P).forEach(function (sp) {
        var inR = R.indexOf(sp) >= 0, ms = molSum(sp), sideWord = inR ? 'broken' : 'formed'
        if (sp.nu > 1 && !done[inR ? 'r1' : 'p1']) {
          done[inR ? 'r1' : 'p1'] = 1
          var v1 = inR ? total(R, { noCoef: sp }) - F : B - total(P, { noCoef: sp })
          addH(v1, 'This ignores the coefficient ' + sp.nu + ' of ' + sp.show + ' and counts the bonds of only one molecule. With ' + sp.nu + ' mol of ' + sp.show + ', the bonds ' + sideWord + ' in it total ' + sp.nu + ' × ' + ms + ' = ' + kJ(sp.nu * ms) + '.')
        }
        if (isMulti(sp) && !done[inR ? 'r2' : 'p2']) {
          done[inR ? 'r2' : 'p2'] = 1
          var v2 = inR ? total(R, { single: sp }) - F : B - total(P, { single: sp })
          addH(v2, 'This counts each kind of bond in ' + sp.show + ' only once per molecule. Each ' + sp.show + ' molecule has ' + multiText(sp) + ', and all of them are ' + sideWord + '.')
        }
      })
      R.concat(P).forEach(function (sp) {
        if (!ELEM[sp.key]) return
        var inR = R.indexOf(sp) >= 0, fe = sp.nu * molSum(sp)
        addH(inR ? B - fe - F : B - (F - fe), 'This leaves out the bonds in ' + name(sp) + ', as if an element had no bond enthalpy. An element in its standard state has Δ<i>H</i>°<sub>f</sub> = 0, but ' + (inR ? 'breaking' : 'forming') + ' its bonds still ' + (inR ? 'absorbs ' : 'releases ') + kJ(fe) + '.')
      })
      var all1 = total(R, { all1: 1 }) - total(P, { all1: 1 })
      addH(all1, 'This uses each molecule only once, ignoring every coefficient in the equation. The number of bonds broken or formed is the number of bonds in the molecule times its coefficient.')
      return {
        stem: '<p>A gas-phase reaction is represented by the equation below. Average bond enthalpies are given in the table.</p>' + eq,
        figures: [{ type: 'table', alt: 'Table of average bond enthalpies in kJ/mol: ' + bonds.map(function (b) { return (b === 'C=O' ? 'C=O in CO2' : b) + ' ' + BE[b] }).join('; ') + '.', headers: ['Bond', 'Average bond enthalpy (kJ/mol)'], rows: bonds.map(function (b) { return [bondLabel(b), String(BE[b])] }) }],
        ask: '<p>Based on the bond enthalpies in the table, which of the following is the best estimate of Δ<i>H</i> for the reaction as written?</p>',
        correct: correct,
        wrong: distinct(correct, wrong, 0.02),
        solution: '<p>Δ<i>H</i> ≈ Σ(enthalpies of bonds broken) − Σ(enthalpies of bonds formed), counting every bond in every molecule and using the coefficients.</p>' +
          '<p>Bonds broken (' + inventory(R) + '): ' + expr(cR) + ' = ' + kJ(B) + ' absorbed.</p>' +
          '<p>Bonds formed (' + inventory(P) + '): ' + expr(cP) + ' = ' + kJ(F) + ' released.</p>' +
          '<p>Δ<i>H</i> ≈ ' + B + ' kJ − ' + F + ' kJ = ' + dh(dH) + ', so the reaction is ' + (dH < 0 ? 'exothermic: the bonds formed are stronger in total than the bonds broken.' : 'endothermic: the bonds broken are stronger in total than the bonds formed.') + '</p>',
        takeaway: 'Δ<i>H</i> ≈ bonds broken − bonds formed; count bonds per molecule times the coefficient, and remember that breaking bonds always absorbs energy.'
      }
    }
  })

  // ---------------------------------------------------------------------------------------------------------------
  // 6.8  Standard enthalpies of formation: ΔH°rxn, or one ΔH°f from ΔH°rxn
  // ---------------------------------------------------------------------------------------------------------------
  var HF = { 'H2O(l)': -285.8, 'H2O(g)': -241.8, 'CO2(g)': -393.5, 'CO(g)': -110.5, 'CH4(g)': -74.8, 'C2H6(g)': -84.7, 'C3H8(g)': -103.8, 'C2H4(g)': 52.3,
    'C2H2(g)': 226.7, 'CH3OH(l)': -238.7, 'C2H5OH(l)': -277.7, 'NH3(g)': -45.9, 'NO(g)': 90.3, 'NO2(g)': 33.2, 'SO2(g)': -296.8, 'SO3(g)': -395.7, 'HCl(g)': -92.3,
    'CaCO3(s)': -1206.9, 'CaO(s)': -635.1, 'Fe2O3(s)': -824.2, 'Al2O3(s)': -1675.7, 'MgO(s)': -601.6, 'H2O2(l)': -187.8 }
  // a form of an element that is NOT its standard state (a table row that tempts students to give the element a nonzero value)
  var NONSTANDARD = { O2: { f: 'O3', st: 'g', v: 142.7 }, H2: { f: 'H', st: 'g', v: 218.0 }, Cl2: { f: 'Cl', st: 'g', v: 121.3 }, N2: { f: 'N', st: 'g', v: 472.7 }, C: { f: 'C', st: 'g', v: 716.7 } }
  var FORMRX = [
    [['1|CH4|g', '2|O2|g'], ['1|CO2|g', '2|H2O|l']], [['1|CH4|g', '2|O2|g'], ['1|CO2|g', '2|H2O|g']], [['1|C3H8|g', '5|O2|g'], ['3|CO2|g', '4|H2O|l']],
    [['1|C2H5OH|l', '3|O2|g'], ['2|CO2|g', '3|H2O|l']], [['2|C2H6|g', '7|O2|g'], ['4|CO2|g', '6|H2O|l']], [['1|C2H4|g', '3|O2|g'], ['2|CO2|g', '2|H2O|l']],
    [['2|C2H2|g', '5|O2|g'], ['4|CO2|g', '2|H2O|l']], [['2|CH3OH|l', '3|O2|g'], ['2|CO2|g', '4|H2O|l']], [['4|NH3|g', '5|O2|g'], ['4|NO|g', '6|H2O|g']],
    [['4|NH3|g', '3|O2|g'], ['2|N2|g', '6|H2O|g']], [['2|NO|g', '1|O2|g'], ['2|NO2|g']], [['2|SO2|g', '1|O2|g'], ['2|SO3|g']], [['1|CaCO3|s'], ['1|CaO|s', '1|CO2|g']],
    [['2|Al|s', '1|Fe2O3|s'], ['1|Al2O3|s', '2|Fe|s']], [['3|Mg|s', '1|Fe2O3|s'], ['3|MgO|s', '2|Fe|s']], [['1|Fe2O3|s', '3|CO|g'], ['2|Fe|s', '3|CO2|g']],
    [['2|CO|g', '1|O2|g'], ['2|CO2|g']], [['1|CO|g', '1|H2O|g'], ['1|CO2|g', '1|H2|g']], [['1|CH4|g', '1|H2O|g'], ['1|CO|g', '3|H2|g']], [['1|C2H4|g', '1|H2|g'], ['1|C2H6|g']],
    [['1|C2H2|g', '2|H2|g'], ['1|C2H6|g']], [['1|C2H2|g', '1|H2|g'], ['1|C2H4|g']], [['2|H2O2|l'], ['2|H2O|l', '1|O2|g']], [['1|H2O2|l', '1|H2|g'], ['2|H2O|l']],
    [['2|Mg|s', '1|CO2|g'], ['2|MgO|s', '1|C|s']], [['4|HCl|g', '1|O2|g'], ['2|H2O|g', '2|Cl2|g']], [['1|CO|g', '2|H2|g'], ['1|CH3OH|l']],
    [['1|C2H4|g', '1|H2O|l'], ['1|C2H5OH|l']], [['1|C|s', '1|H2O|g'], ['1|CO|g', '1|H2|g']], [['1|C|s', '1|CO2|g'], ['2|CO|g']]
  ]

  Gen.define({
    id: 'u6-formation', topic: '6.8', skill: 'calc', difficulty: 2, title: 'ΔH° of reaction from standard enthalpies of formation (or one ΔH°f from ΔH° of reaction)',
    make: function (h) {
      var rx = h.pick(FORMRX), R = rx[0].map(species), P = rx[1].map(species), all = R.concat(P)
      all.forEach(function (x) { x.key = x.f + '(' + x.st + ')'; x.el = !(x.key in HF); x.hf = x.el ? 0 : HF[x.key]; x.show = h.f(x.f) + '(' + x.st + ')'; x.inR = R.indexOf(x) >= 0 })
      var comps = all.filter(function (x) { return !x.el }), els = all.filter(function (x) { return x.el })
      function s1(v) { return signed(v, h.fix(v, 1)) }
      function par(v) { return '(' + s1(v) + ')' }
      /** Σ ν·ΔH°f for one side. o.skip: species left out; o.all1: coefficients ignored; o.over: { key: value } replacements; o.one: species whose coefficient is ignored. */
      function sum(list, o) {
        var t = 0
        list.forEach(function (x) { if (x === o.skip) return; var v = o.over && (x.key in o.over) ? o.over[x.key] : x.hf; t += ((o.all1 || o.one === x) ? 1 : x.nu) * v })
        return h.clean(t)
      }
      var Ps = sum(P, {}), Rs = sum(R, {}), dH = h.clean(Ps - Rs)
      var eq = '<p>' + eqSide(h, R) + ' → ' + eqSide(h, P) + '</p>'
      // one extra table row (sometimes): a nonstandard form of an element in the reaction, or water in the other physical state
      var unknownMode = h.chance(0.45), u = unknownMode ? h.pick(comps) : null
      var decoys = []
      els.forEach(function (x) { if (NONSTANDARD[x.f]) decoys.push({ kind: 'el', x: x, d: NONSTANDARD[x.f] }) })
      comps.forEach(function (x) { if (x.f === 'H2O' && x !== u) decoys.push({ kind: 'water', x: x, d: { f: 'H2O', st: x.st === 'l' ? 'g' : 'l', v: HF[x.st === 'l' ? 'H2O(g)' : 'H2O(l)'] } }) })
      var decoy = decoys.length && h.chance(0.75) ? h.pick(decoys) : null
      var rows = comps.filter(function (x) { return x !== u }).map(function (x) { return [x.show, s1(x.hf)] })
      if (decoy) { decoy.show = h.f(decoy.d.f) + '(' + decoy.d.st + ')'; rows.splice(h.int(0, rows.length), 0, [decoy.show, s1(decoy.d.v)]) }
      var table = { type: 'table', alt: 'Table of standard enthalpies of formation in kJ/mol: ' + rows.map(function (r) { return r[0].replace(/<[^>]+>/g, '') + ' ' + r[1] }).join('; ') + '.', headers: ['Substance', 'Δ<i>H</i>°<sub>f</sub> (kJ/mol)'], rows: rows }
      function over(d) { var o = {}; o[d.x.key] = d.d.v; return o }
      var elNote = els.length ? ' ' + els.map(function (x) { return x.show }).join(' and ') + (els.length > 1 ? ' are elements in their standard states, so their Δ<i>H</i>°<sub>f</sub> values are zero.' : ' is an element in its standard state, so its Δ<i>H</i>°<sub>f</sub> is zero.') : ''
      function terms(list, unknown) { return list.map(function (x) { var c = x.nu === 1 ? '' : x.nu; return x === unknown ? c + '<i>x</i>' : c + (x.el ? '(0)' : par(x.hf)) }).join(' + ') }
      var wrong = [], correct
      var RULE = 'Δ<i>H</i>° = ΣΔ<i>H</i>°<sub>f</sub>(products) − ΣΔ<i>H</i>°<sub>f</sub>(reactants)'

      if (unknownMode) {
        var nu = u.nu, x = u.hf, Po = sum(P, { skip: u }), Ro = sum(R, { skip: u })
        // ν·x = need
        var needOf = function (dHv, p, r) { return u.inR ? p - r - dHv : dHv - p + r }
        var need = needOf(dH, Po, Ro), val = function (v) { return s1(v) + ' kJ/mol' }
        var add = function (v, why) { v = h.clean(Math.round(v * 10) / 10); wrong.push({ text: val(v), v: v, why: why }) }
        var US = u.show, sameKnown = u.inR ? Ro : Po, otherTot = u.inR ? Ps : Rs
        correct = { text: val(x), v: x, why: 'Products minus reactants must equal ' + s1(dH) + ' kJ: with the other values in place, ' + (nu === 1 ? '' : nu + ' mol of ') + US + ' must contribute ' + s1(need) + ' kJ' + (nu === 1 ? '.' : ', and ' + s1(need) + ' ÷ ' + nu + ' = ' + s1(x) + ' kJ/mol.') }
        add(needOf(-dH, Po, Ro) / nu, 'This subtracts in the wrong order, setting reactants minus products equal to ' + s1(dH) + ' kJ. The relationship is products minus reactants, which changes the value needed for ' + US + '.')
        if (nu > 1) add(need, 'This is the contribution of all ' + nu + ' mol of ' + US + ' in the equation, ' + s1(need) + ' kJ. A standard enthalpy of formation is per mole, so it must be divided by ' + nu + '.')
        add(-x, 'This treats ' + US + ' as a ' + (u.inR ? 'product' : 'reactant') + ', which reverses the sign of its term. In the equation ' + US + ' is a ' + (u.inR ? 'reactant, so its term is subtracted.' : 'product, so its term is added.'))
        add(needOf(dH, sum(P, { skip: u, all1: 1 }), sum(R, { skip: u, all1: 1 })) / nu, 'This uses the Δ<i>H</i>°<sub>f</sub> of each of the other substances only once. Each value must be multiplied by the coefficient of that substance in the balanced equation.')
        add(dH / nu, 'This reports Δ<i>H</i>° of the reaction' + (nu === 1 ? '' : ' divided by ' + nu) + ' as the enthalpy of formation. Δ<i>H</i>°<sub>rxn</sub> equals a Δ<i>H</i>°<sub>f</sub> only when the reaction forms one mole of the compound from its elements.')
        if (decoy) add(needOf(dH, sum(P, { skip: u, over: over(decoy) }), sum(R, { skip: u, over: over(decoy) })) / nu, decoy.kind === 'el'
          ? 'This gives ' + decoy.x.show + ' the value listed for ' + decoy.show + ', ' + s1(decoy.d.v) + ' kJ/mol. ' + decoy.show + ' is not in the reaction, and ' + decoy.x.show + ' is an element in its standard state, so its Δ<i>H</i>°<sub>f</sub> is zero.'
          : 'This uses the value for ' + decoy.show + ', ' + s1(decoy.d.v) + ' kJ/mol. The equation shows ' + decoy.x.show + ', whose Δ<i>H</i>°<sub>f</sub> is ' + s1(decoy.x.hf) + ' kJ/mol.')
        var KX = (nu === 1 ? '' : nu) + '<i>x</i>', uSide = KX + (sameKnown ? ' + ' + par(sameKnown) : '')
        return {
          stem: '<p>The reaction represented below has Δ<i>H</i>° = ' + s1(dH) + ' ' + RXN + '. The table gives standard enthalpies of formation, Δ<i>H</i>°<sub>f</sub>, but not that of ' + US + '.</p>' + eq,
          figures: [table],
          ask: '<p>Based on this information, what is the standard enthalpy of formation of ' + US + '?</p>',
          correct: correct,
          wrong: distinct(correct, wrong, 0.015),
          solution: '<p>' + RULE + ', with each value multiplied by its coefficient.' + elNote + ' Let <i>x</i> be Δ<i>H</i>°<sub>f</sub> of ' + US + '.</p>' +
            '<p>Products: ' + terms(P, u) + (u.inR ? ' = ' + s1(Ps) + ' kJ' : '') + '. Reactants: ' + terms(R, u) + (u.inR ? '' : ' = ' + s1(Rs) + ' kJ') + '.</p>' +
            '<p>' + s1(dH) + ' = ' + (u.inR ? par(Ps) + ' − [' + uSide + ']' : '[' + uSide + '] − ' + par(Rs)) + ', so ' + (nu === 1 ? '' : KX + ' = ' + s1(need) + ' and ') + '<i>x</i> = ' + val(x) + '.</p>',
          takeaway: 'Write products minus reactants with every coefficient, put zero for elements in their standard states, and then solve for the one unknown Δ<i>H</i>°<sub>f</sub>.'
        }
      }

      function dh(v) { return s1(v) + ' ' + RXN }
      function addH(v, why) { v = h.clean(v); wrong.push({ text: dh(v), v: v, why: why }) }
      correct = { text: dh(dH), v: dH, why: 'The products total ' + s1(Ps) + ' kJ and the reactants total ' + s1(Rs) + ' kJ when each Δ<i>H</i>°<sub>f</sub> is multiplied by its coefficient, and ' + par(Ps) + ' − ' + par(Rs) + ' = ' + s1(dH) + ' kJ.' }
      addH(-dH, 'This subtracts in the wrong order, reactants minus products: ' + par(Rs) + ' − ' + par(Ps) + ' = ' + s1(-dH) + ' kJ. The definition is products minus reactants.')
      var P1 = sum(P, { all1: 1 }), R1 = sum(R, { all1: 1 })
      addH(P1 - R1, 'This uses each Δ<i>H</i>°<sub>f</sub> only once, ' + par(P1) + ' − ' + par(R1) + ', ignoring the coefficients. Each value must be multiplied by the number of moles of that substance in the balanced equation.')
      if (Rs !== 0) {
        addH(Ps + Rs, 'This adds the reactant total instead of subtracting it: ' + par(Ps) + ' + ' + par(Rs) + ' = ' + s1(Ps + Rs) + ' kJ. Subtracting ' + par(Rs) + ' ' + (Rs < 0 ? 'raises' : 'lowers') + ' the result by ' + h.fix(Math.abs(Rs), 1) + ' kJ.')
        addH(Ps, 'This is only the total for the products, ' + s1(Ps) + ' kJ. The total for the reactants, ' + s1(Rs) + ' kJ, must be subtracted; only elements in their standard states contribute zero.')
      }
      var big = comps.filter(function (x) { return x.nu > 1 }).sort(function (a, b) { return b.nu - a.nu })[0]
      if (big) addH(sum(P, { one: big }) - sum(R, { one: big }), 'This uses the Δ<i>H</i>°<sub>f</sub> of ' + big.show + ' only once. The equation has ' + big.nu + ' mol of ' + big.show + ', which contributes ' + big.nu + par(big.hf) + ' = ' + s1(big.nu * big.hf) + ' kJ.')
      if (decoy) addH(sum(P, { over: over(decoy) }) - sum(R, { over: over(decoy) }), decoy.kind === 'el'
        ? 'This gives ' + decoy.x.show + ' the value listed for ' + decoy.show + ', ' + s1(decoy.d.v) + ' kJ/mol. ' + decoy.show + ' is not in the reaction, and ' + decoy.x.show + ' is an element in its standard state, so its Δ<i>H</i>°<sub>f</sub> is zero.'
        : 'This uses the value for ' + decoy.show + ', ' + s1(decoy.d.v) + ' kJ/mol. The equation shows ' + decoy.x.show + ', whose Δ<i>H</i>°<sub>f</sub> is ' + s1(decoy.x.hf) + ' kJ/mol.')
      return {
        stem: '<p>A reaction is represented by the equation below. Standard enthalpies of formation, Δ<i>H</i>°<sub>f</sub>, are given in the table.</p>' + eq,
        figures: [table],
        ask: '<p>Based on the information in the table, what is the value of Δ<i>H</i>° for the reaction?</p>',
        correct: correct,
        wrong: distinct(correct, wrong, 0.015),
        solution: '<p>' + RULE + ', with each value multiplied by its coefficient.' + elNote + '</p>' +
          '<p>Products: ' + terms(P) + ' = ' + s1(Ps) + ' kJ.</p><p>Reactants: ' + terms(R) + ' = ' + s1(Rs) + ' kJ.</p>' +
          '<p>Δ<i>H</i>° = ' + par(Ps) + ' − ' + par(Rs) + ' = ' + dh(dH) + '.</p>',
        takeaway: 'Δ<i>H</i>° = Σ<i>n</i>Δ<i>H</i>°<sub>f</sub>(products) − Σ<i>n</i>Δ<i>H</i>°<sub>f</sub>(reactants); use every coefficient, and zero for elements in their standard states.'
      }
    }
  })

  // ---------------------------------------------------------------------------------------------------------------
  // 6.9  Hess's law: combine two or three thermochemical equations (reverse, multiply, halve)
  // ---------------------------------------------------------------------------------------------------------------
  /** "2 CO(g) + O2(g) > 2 CO2(g) | -566.0" → { c: { 'CO(g)': -2, 'O2(g)': -1, 'CO2(g)': 2 }, order: [...], dH: -566 } */
  function hessEq(str) {
    var a = str.split(' | '), c = {}, order = []
    a[0].split(' > ').forEach(function (sd, i) { sd.split(' + ').forEach(function (t) { var m = /^(\d+) (.+)$/.exec(t), key = m ? m[2] : t; c[key] = (i ? 1 : -1) * (m ? +m[1] : 1); order.push(key) }) })
    return { c: c, order: order, dH: +a[1] }
  }
  // Every ΔH° is consistent with the standard enthalpies of formation in the author guide, so any combination is consistent.
  // "m" are the factors that turn the listed equations into the (lowest-terms) target; the generator then varies how each
  // equation is presented (reversed, or written per mole with a coefficient of ½) and the size of the target.
  var HESS = [
    { order: ['C(s)', 'CO(g)', 'O2(g)', 'CO2(g)'],
      eqs: ['C(s) + O2(g) > CO2(g) | -393.5', '2 CO(g) + O2(g) > 2 CO2(g) | -566.0', '2 C(s) + O2(g) > 2 CO(g) | -221.0'],
      probs: [{ use: [0, 1], m: [2, -1] }, { use: [0, 1], m: [1, -1] }, { use: [2, 0], m: [1, -1] }, { use: [0, 2], m: [2, -1] }, { use: [2, 1], m: [0.5, 0.5] }] },
    { order: ['N2(g)', 'NO(g)', 'O2(g)', 'NO2(g)', 'N2O4(g)'],
      eqs: ['N2(g) + O2(g) > 2 NO(g) | 180.6', '2 NO(g) + O2(g) > 2 NO2(g) | -114.2', 'N2(g) + 2 O2(g) > 2 NO2(g) | 66.4', '2 NO2(g) > N2O4(g) | -57.2', 'N2(g) + 2 O2(g) > N2O4(g) | 9.2'],
      probs: [{ use: [0, 1], m: [1, 1] }, { use: [2, 0], m: [1, -1] }, { use: [2, 1], m: [1, -1] }, { use: [0, 1, 3], m: [1, 1, 1] }, { use: [4, 3], m: [1, -1] }, { use: [2, 3], m: [1, 1] }, { use: [4, 3, 0], m: [1, -1, -1] }] },
    { order: ['S(s)', 'SO2(g)', 'O2(g)', 'SO3(g)'],
      eqs: ['S(s) + O2(g) > SO2(g) | -296.8', '2 SO2(g) + O2(g) > 2 SO3(g) | -197.8', '2 S(s) + 3 O2(g) > 2 SO3(g) | -791.4'],
      probs: [{ use: [0, 1], m: [2, 1] }, { use: [2, 0], m: [1, -2] }, { use: [2, 1], m: [0.5, -0.5] }] },
    { order: ['H2(g)', 'H2O2(l)', 'O2(g)', 'H2O(l)', 'H2O(g)'],
      eqs: ['2 H2(g) + O2(g) > 2 H2O(l) | -571.6', 'H2(g) + O2(g) > H2O2(l) | -187.8', '2 H2O2(l) > 2 H2O(l) + O2(g) | -196.0', 'H2O(l) > H2O(g) | 44.0', '2 H2(g) + O2(g) > 2 H2O(g) | -483.6'],
      probs: [{ use: [0, 1], m: [1, -2] }, { use: [0, 2], m: [0.5, -0.5] }, { use: [1, 2], m: [2, 1] }, { use: [0, 3], m: [1, 2] }, { use: [4, 0], m: [0.5, -0.5] }, { use: [4, 3], m: [1, -2] }] },
    { order: ['C(s)', 'H2(g)', 'CH4(g)', 'C2H2(g)', 'C2H4(g)', 'C2H6(g)', 'C3H8(g)', 'CH3OH(l)', 'O2(g)', 'CO2(g)', 'H2O(l)'],
      eqs: ['C(s) + O2(g) > CO2(g) | -393.5', '2 H2(g) + O2(g) > 2 H2O(l) | -571.6', 'CH4(g) + 2 O2(g) > CO2(g) + 2 H2O(l) | -890.3', 'C2H4(g) + 3 O2(g) > 2 CO2(g) + 2 H2O(l) | -1410.9',
        '2 C2H2(g) + 5 O2(g) > 4 CO2(g) + 2 H2O(l) | -2599.0', '2 C2H6(g) + 7 O2(g) > 4 CO2(g) + 6 H2O(l) | -3119.4', 'C3H8(g) + 5 O2(g) > 3 CO2(g) + 4 H2O(l) | -2219.9', '2 CH3OH(l) + 3 O2(g) > 2 CO2(g) + 4 H2O(l) | -1452.8'],
      probs: [{ use: [0, 1, 2], m: [1, 1, -1] }, { use: [0, 1, 3], m: [2, 1, -1] }, { use: [0, 1, 4], m: [2, 0.5, -0.5] }, { use: [0, 1, 6], m: [3, 2, -1] }, { use: [0, 1, 7], m: [2, 2, -1] },
        { use: [4, 1, 5], m: [0.5, 1, -0.5], order: ['C2H2(g)', 'H2(g)', 'C2H6(g)'] }, { use: [4, 1, 3], m: [0.5, 0.5, -1], order: ['C2H2(g)', 'H2(g)', 'C2H4(g)'] }] },
    { order: ['C(s)', 'CO(g)', 'H2O(g)', 'CO2(g)', 'H2(g)', 'O2(g)'],
      eqs: ['2 C(s) + O2(g) > 2 CO(g) | -221.0', '2 H2(g) + O2(g) > 2 H2O(g) | -483.6', '2 CO(g) + O2(g) > 2 CO2(g) | -566.0', 'C(s) + O2(g) > CO2(g) | -393.5'],
      probs: [{ use: [0, 1], m: [0.5, -0.5] }, { use: [2, 1], m: [0.5, -0.5] }, { use: [3, 1], m: [1, -1] }] },
    { order: ['Al(s)', 'Mg(s)', 'Fe2O3(s)', 'CO2(g)', 'O2(g)', 'Al2O3(s)', 'MgO(s)', 'Fe(s)', 'C(s)'],
      eqs: ['4 Al(s) + 3 O2(g) > 2 Al2O3(s) | -3351.4', '4 Fe(s) + 3 O2(g) > 2 Fe2O3(s) | -1648.4', '2 Mg(s) + O2(g) > 2 MgO(s) | -1203.2', 'C(s) + O2(g) > CO2(g) | -393.5'],
      probs: [{ use: [0, 1], m: [0.5, -0.5] }, { use: [2, 3], m: [1, -1] }] }
  ]

  Gen.define({
    id: 'u6-hess', topic: '6.9', skill: 'calc', difficulty: 3, title: 'Hess’s law: ΔH of a target equation from equations that must be reversed and/or multiplied',
    make: function (h) {
      var sys = h.pick(HESS), prob = h.pick(sys.probs), base = prob.use.map(function (i) { return hessEq(sys.eqs[i]) })
      function sp(key) { var m = /^(.+)\((\w+)\)$/.exec(key); return h.f(m[1]) + '(' + m[2] + ')' }
      function coef(v) { v = Math.abs(v); return v === 1 ? '' : (v === 0.5 ? '½ ' : v + ' ') }
      function gcd(a, b) { return b ? gcd(b, a % b) : a }
      /** Coefficients must be whole numbers in lowest terms; the only fraction allowed is ½ in front of O2, N2 or H2 (a "per mole" equation). */
      function valid(c) {
        var keys = Object.keys(c), vals = keys.map(function (k) { return Math.abs(c[k]) }), ints = vals.filter(function (v) { return v === Math.round(v) })
        if (keys.some(function (k) { var v = Math.abs(c[k]); return v > 8 || (v !== Math.round(v) && !(v === 0.5 && /^(O2|N2|H2)\(g\)$/.test(k))) })) return false
        if (ints.length === vals.length) return vals.reduce(gcd) === 1
        return ints.indexOf(1) >= 0
      }
      function oneDecimal(v) { return Math.abs(v * 10 - Math.round(v * 10)) < 1e-6 }
      function scaled(e, p) { var c = {}; e.order.forEach(function (k) { c[k] = h.clean(e.c[k] * p) }); return { c: c, order: e.order, dH: h.clean(e.dH * p) } }
      function render(c, order) {
        var r = order.filter(function (k) { return c[k] < 0 }), p = order.filter(function (k) { return c[k] > 0 })
        function sd(l) { return l.map(function (k) { return coef(c[k]) + sp(k) }).join(' + ') }
        return sd(r) + ' → ' + sd(p)
      }
      var OK = [0.5, 1, 2, 3], given, k, target, found = false
      for (var attempt = 0; attempt < 80 && !found; attempt++) {
        var ps = base.map(function () { var r = h.int(1, 100); return r <= 50 ? 1 : r <= 65 ? -1 : r <= 92 ? 0.5 : -0.5 }), s = h.chance(0.25) ? 0.5 : 1
        given = base.map(function (e, i) { return scaled(e, ps[i]) })
        if (!given.every(function (e) { return valid(e.c) && oneDecimal(e.dH) })) continue
        k = prob.m.map(function (m, i) { return h.clean(s * m / ps[i]) })
        if (!k.every(function (v, i) { return OK.indexOf(Math.abs(v)) >= 0 && oneDecimal(v * given[i].dH) })) continue
        target = {}
        given.forEach(function (e, i) { e.order.forEach(function (key) { target[key] = h.clean((target[key] || 0) + k[i] * e.c[key]) }) })
        Object.keys(target).forEach(function (key) { if (Math.abs(target[key]) < 1e-9) delete target[key] })
        if (!valid(target)) continue
        var ops = 0
        k.forEach(function (v) { if (v < 0) ops++; if (Math.abs(v) !== 1) ops++ })
        if (ops < 2 && !(ops === 1 && h.chance(0.2))) continue
        found = true
      }
      if (!found) return null
      function s1(v) { return signed(v, h.fix(v, 1)) }
      function dh(v) { return s1(v) + ' ' + RXN }
      function mult(v) { v = Math.abs(v); return v === 0.5 ? '½' : String(v) }
      var n = given.length, term = k.map(function (v, i) { return h.clean(v * given[i].dH) }), ans = h.clean(term.reduce(function (a, b) { return a + b }, 0))
      /** the Δ<i>H</i> that results when equation j is used with factor f instead of k[j] */
      function alt(j, f) { return h.clean(ans - term[j] + f * given[j].dH) }
      /** a substance of the target that appears in equation i and in no other given equation */
      function keyOf(i) {
        var keys = given[i].order.filter(function (key) { return (key in target) && given.every(function (e, j) { return j === i || !(key in e.c) }) })
        if (!keys.length) return null
        var key = keys[0], t = target[key], gv = given[i].c[key]
        return { t: coef(t) + sp(key), g: coef(gv) + sp(key), tSide: t < 0 ? 'reactant' : 'product', gSide: gv < 0 ? 'reactant' : 'product', name: sp(key) }
      }
      function op(i) { var v = k[i], a = []; if (v < 0) a.push('reverse equation ' + (i + 1)); if (Math.abs(v) !== 1) a.push((v < 0 ? 'multiply it by ' : 'multiply equation ' + (i + 1) + ' by ') + mult(v)); return a.length ? a.join(' and ') : 'use equation ' + (i + 1) + ' as written' }
      function calc(i) { var v = k[i], d = given[i].dH; return v === 1 ? 'Δ<i>H</i> = ' + s1(d) + ' kJ' : 'Δ<i>H</i> = ' + (v < 0 ? '−' : '') + (Math.abs(v) === 1 ? '' : mult(v)) + '(' + s1(d) + ' kJ) = ' + s1(term[i]) + ' kJ' }
      function desc(i) { var v = k[i], a = Math.abs(v); return 'equation ' + (i + 1) + (v < 0 ? ' reversed' + (a !== 1 ? ' and multiplied by ' + mult(v) : '') : (a !== 1 ? ' multiplied by ' + mult(v) : ' used as written')) }
      /** a substance of equation i that is not in the target and so has to cancel */
      function cancels(i) { var l = given[i].order.filter(function (key) { return !(key in target) }); return l.length ? sp(l[0]) : null }
      var parts = k.map(function (v, i) { return desc(i) })
      var correct = { text: dh(ans), v: ans, why: 'With ' + parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] + ', the equations add up to the target, and the adjusted Δ<i>H</i> values add up to ' + s1(ans) + ' kJ.' }
      var wrong = []
      function add(v, why) { if (oneDecimal(v)) wrong.push({ text: dh(v), v: v, why: why }) }
      k.forEach(function (v, i) {
        var e = i + 1, key = keyOf(i), a = Math.abs(v), d = given[i].dH
        if (v < 0) add(alt(i, a), 'This uses equation ' + e + ' in the direction given, a term of ' + s1(a * d) + ' kJ. ' + (key ? 'The target has ' + key.name + ' as a ' + key.tSide + ', but equation ' + e + ' has it as a ' + key.gSide + ', so the equation' : 'Equation ' + e) + ' must be reversed, which makes its term ' + s1(term[i]) + ' kJ.')
        if (a !== 1) add(alt(i, v < 0 ? -1 : 1), 'This does not multiply Δ<i>H</i> of equation ' + e + ' by ' + mult(v) + ', leaving a term of ' + s1((v < 0 ? -1 : 1) * d) + ' kJ. ' + (key ? 'The target has ' + key.t + ' where equation ' + e + ' has ' + key.g + ', so the' : 'The') + ' equation and its Δ<i>H</i> must both be multiplied by ' + mult(v) + ': ' + s1(term[i]) + ' kJ.')
        if (a === 0.5) add(alt(i, v * 4), 'This doubles Δ<i>H</i> of equation ' + e + ' where it should be halved. ' + (key ? 'Equation ' + e + ' has ' + key.g + ' but the target has only ' + key.t + ', so the' : 'The') + ' equation is multiplied by ½, giving ' + s1(term[i]) + ' kJ.')
        if (a === 2) add(alt(i, v / 4), 'This halves Δ<i>H</i> of equation ' + e + ' where it should be doubled. ' + (key ? 'Equation ' + e + ' has ' + key.g + ' but the target has ' + key.t + ', so the' : 'The') + ' equation is multiplied by 2, giving ' + s1(term[i]) + ' kJ.')
        if (v > 0) add(alt(i, -v), 'This reverses equation ' + e + ', which changes its term to ' + s1(-term[i]) + ' kJ. ' + (key ? 'Equation ' + e + ' already has ' + key.name + ' as a ' + key.gSide + ', as the target does, so it' : 'Equation ' + e) + ' is used in the direction given.')
      })
      var plainSum = h.clean(given.reduce(function (a, e) { return a + e.dH }, 0))
      add(plainSum, 'This adds the Δ<i>H</i> values exactly as given: ' + given.map(function (e) { return '(' + s1(e.dH) + ')' }).join(' + ') + ' = ' + s1(plainSum) + ' kJ. The equations must first be reversed or multiplied so that they add up to the target equation.')
      add(-ans, 'This is Δ<i>H</i> for the reverse of the target reaction, because every equation was arranged in the opposite direction. Reversing a reaction changes the sign of Δ<i>H</i>.')
      var lines = k.map(function (v, i) {
        var key = keyOf(i)
        var gone = cancels(i)
        return (key ? 'The target has ' + key.t + ' as a ' + key.tSide + ', and equation ' + (i + 1) + ' has ' + key.g + ' as a ' + key.gSide + ', so ' : (gone ? 'So that ' + gone + ', which is not in the target, cancels, ' : 'For the remaining substances to cancel, ')) + op(i) + ': ' + calc(i) + '.'
      })
      return {
        stem: '<p>The enthalpy changes of ' + (n === 2 ? 'two' : 'three') + ' reactions are given below.</p><p>' +
          given.map(function (e, i) { return 'Equation ' + (i + 1) + ': ' + render(e.c, e.order) + '&nbsp;&nbsp;&nbsp;&nbsp;Δ<i>H</i>° = ' + dh(e.dH) }).join('<br>') +
          '</p><p>Based on these data, what is Δ<i>H</i>° for the reaction represented below?</p><p>' + render(target, prob.order || sys.order) + '</p>',
        correct: correct,
        wrong: distinct(correct, wrong, 0.015),
        solution: '<p>Arrange the given equations so that they add up to the target; whatever is done to an equation is done to its Δ<i>H</i>.</p>' +
          lines.map(function (l) { return '<p>' + l + '</p>' }).join('') +
          '<p>Everything that is not in the target cancels when the adjusted equations are added, so Δ<i>H</i>° = ' + term.map(function (t) { return '(' + s1(t) + ')' }).join(' + ') + ' = ' + dh(ans) + '.</p>',
        takeaway: 'Reversing an equation changes the sign of Δ<i>H</i>, and multiplying an equation multiplies Δ<i>H</i>; adjust first, then add.'
      }
    }
  })

  // ---------------------------------------------------------------------------------------------------------------
  // 6.2  Reading an energy diagram: ΔH, ΔH of the reverse reaction, exothermic or endothermic
  // ---------------------------------------------------------------------------------------------------------------
  /** The spacing of the numbered gridlines that the profile figure draws for energies from lo to hi (same rule as site/fig.js). */
  function profileStep(lo, hi) {
    var raw = (hi - lo) / 5, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag
  }

  Gen.define({
    id: 'u6-profile-read', topic: '6.2', skill: 'model', difficulty: 1, title: 'Energy diagram: ΔH with its sign, ΔH of the reverse reaction, exothermic or endothermic',
    make: function (h) {
      // energies that all lie on numbered gridlines, so that they can be read exactly
      var R, Pr, TS, exo = h.chance(0.5), ok = false
      for (var t = 0; t < 40 && !ok; t++) {
        var u = h.pick([10, 20, 20, 50]), low = u * h.int(1, 4), D = u * h.int(1, 5), bar = u * h.int(1, 4)
        R = exo ? low + D : low; Pr = exo ? low : low + D; TS = low + D + bar
        var st = profileStep(low, TS)
        ok = [R, Pr, TS].every(function (e) { return e % st === 0 }) && bar !== D
      }
      if (!ok) return null
      var L = h.sample(['A', 'B', 'C', 'D', 'E', 'G', 'J', 'L', 'M', 'Q', 'R', 'T', 'X', 'Y', 'Z'], 4), a = L[0], b = L[1], c = L[2], d = L[3]
      var tpl = h.pick([
        [a + ' + ' + b, c], [a + ' + ' + b, c + ' + ' + d], [a + '<sub>2</sub> + ' + b + '<sub>2</sub>', '2 ' + a + b], [a, b + ' + ' + c],
        ['2 ' + a, a + '<sub>2</sub>'], [a + b + ' + ' + c, a + ' + ' + b + c]
      ])
      var rT = tpl[0], pT = tpl[1], eq = rT + ' → ' + pT, rev = pT + ' → ' + rT
      function plainText(s) { return s.replace(/<[^>]+>/g, '') }
      var dH = Pr - R, Ef = TS - R, Er = TS - Pr, size = Math.abs(dH)
      var fig = { type: 'profile', alt: 'Energy profile with a numbered energy axis: reactants ' + plainText(rT) + ' at ' + R + ' kJ/mol, a single peak at ' + TS + ' kJ/mol, products ' + plainText(pT) + ' at ' + Pr + ' kJ/mol',
        yLabel: 'Potential energy (kJ/mol)', showValues: true, path: [{ e: R, label: rT }, { ts: TS }, { e: Pr, label: pT }] }
      var stem = '<p>The energy diagram for the one-step reaction ' + eq + ' is shown below.</p>'
      function val(v) { return signed(v, h.fix(v, 0)) + ' ' + RXN }
      var wrong = [], correct
      function add(v, why) { wrong.push({ text: val(v), v: v, why: why }) }
      var mode = h.pick(['dH', 'dH', 'reverse', 'reverse', 'classify'])

      if (mode === 'classify') {
        var kind = exo ? 'Exothermic' : 'Endothermic', other = exo ? 'Endothermic' : 'Exothermic'
        var real = 'the products are ' + size + ' kJ/mol ' + (exo ? 'lower' : 'higher') + ' in energy than the reactants'
        var barrier = exo ? 'the peak is ' + Ef + ' kJ/mol higher in energy than the reactants' : 'the products are ' + Er + ' kJ/mol lower in energy than the peak'
        var right = exo ? 'warmer' : 'cooler', opp = exo ? 'cooler' : 'warmer'
        return {
          stem: stem, figures: [fig],
          ask: '<p>Which of the following correctly classifies the reaction and describes what happens to the temperature of the surroundings as the reaction takes place?</p>',
          correct: { text: kind + ', because ' + real + '; the surroundings become ' + right, why: 'The products lie ' + size + ' kJ/mol ' + (exo ? 'below' : 'above') + ' the reactants (' + Pr + ' − ' + R + ' = ' + h.fix(dH, 0) + ' kJ/mol), so the reacting system ' + (exo ? 'releases energy to' : 'absorbs energy from') + ' the surroundings, which become ' + right + '.' },
          wrong: [
            { text: kind + ', because ' + real + '; the surroundings become ' + opp, why: 'The classification is right, but the surroundings are confused with the system. The system ' + (exo ? 'loses' : 'gains') + ' ' + size + ' kJ/mol, so the surroundings ' + (exo ? 'gain' : 'lose') + ' that energy and become ' + right + ', not ' + opp + '.' },
            { text: other + ', because ' + barrier + '; the surroundings become ' + right, why: 'This reads the ' + (exo ? 'climb to the peak (the activation energy, ' + Ef + ' kJ/mol)' : 'drop from the peak to the products (' + Er + ' kJ/mol)') + ' as the energy change of the reaction. Only the reactants (' + R + ' kJ/mol) and the products (' + Pr + ' kJ/mol) decide whether a reaction is exothermic or endothermic.' },
            { text: other + ', because ' + real + '; the surroundings become ' + opp, why: 'The levels are compared correctly, but the conclusion is reversed. Products ' + (exo ? 'lower' : 'higher') + ' in energy than the reactants mean that energy is ' + (exo ? 'released' : 'absorbed') + ', which is ' + kind.toLowerCase() + ' and makes the surroundings ' + right + '.' }
          ],
          solution: '<p>Read the two levels from the axis: the reactants are at ' + R + ' kJ/mol and the products are at ' + Pr + ' kJ/mol, so Δ<i>H</i> = ' + Pr + ' − ' + R + ' = ' + val(dH) + '.</p>' +
            '<p>A ' + (exo ? 'negative' : 'positive') + ' Δ<i>H</i> means that the system ' + (exo ? 'releases' : 'absorbs') + ' energy: the reaction is ' + kind.toLowerCase() + '. That energy is ' + (exo ? 'transferred to' : 'taken from') + ' the surroundings, so their temperature ' + (exo ? 'rises' : 'falls') + '.</p>' +
            '<p>The peak at ' + TS + ' kJ/mol sets the activation energy (' + Ef + ' kJ/mol); it affects the rate, not the sign of Δ<i>H</i>.</p>',
          takeaway: 'Compare only reactants and products: products lower means exothermic and warmer surroundings; products higher means endothermic and cooler surroundings.'
        }
      }

      var note = 'The peak at ' + TS + ' kJ/mol sets the activation energies (' + Ef + ' kJ/mol forward, ' + Er + ' kJ/mol reverse) and plays no part in Δ<i>H</i>.'
      if (mode === 'dH') {
        correct = { text: val(dH), v: dH, why: 'Δ<i>H</i> is the energy of the products minus the energy of the reactants, ' + Pr + ' − ' + R + ' = ' + h.fix(dH, 0) + ' kJ/mol; the products are ' + (exo ? 'lower, so the value is negative.' : 'higher, so the value is positive.') }
        add(-dH, 'This has the right size but the wrong sign: it is reactants minus products, ' + R + ' − ' + Pr + '. The products are ' + (exo ? 'lower' : 'higher') + ' in energy than the reactants, so Δ<i>H</i> is ' + (exo ? 'negative' : 'positive') + '.')
        add(Ef, 'This is the activation energy, the climb from the reactants to the peak, ' + TS + ' − ' + R + ' = ' + Ef + ' kJ/mol. Δ<i>H</i> compares only the reactants and the products.')
        add(-Er, 'This is the drop from the peak to the products, ' + Pr + ' − ' + TS + ' = ' + h.fix(-Er, 0) + ' kJ/mol. Δ<i>H</i> is measured from the reactants, because the peak is not the state in which the reaction starts.')
        add(Er, 'This is the peak minus the products, ' + TS + ' − ' + Pr + ' = ' + Er + ' kJ/mol, the activation energy of the reverse reaction. Δ<i>H</i> is products minus reactants and does not involve the peak.')
        add(-Ef, 'This is the reactants minus the peak, ' + R + ' − ' + TS + ' = ' + h.fix(-Ef, 0) + ' kJ/mol, the activation energy with its sign reversed. Δ<i>H</i> compares only the products with the reactants; the peak plays no part.')
        add(Pr, 'This is the energy of the products as read from the axis, ' + Pr + ' kJ/mol, not a change in energy. Δ<i>H</i> is the difference between the products and the reactants.')
        return {
          stem: stem, figures: [fig],
          ask: '<p>Based on the diagram, what is the enthalpy change, Δ<i>H</i>, for the reaction ' + eq + '?</p>',
          correct: correct, wrong: distinct(correct, wrong, 1e-9),
          solution: '<p>Δ<i>H</i> depends only on where the reaction starts and where it ends: Δ<i>H</i> = <i>E</i><sub>products</sub> − <i>E</i><sub>reactants</sub>.</p>' +
            '<p>Read the two levels from the axis: the reactants are at ' + R + ' kJ/mol and the products are at ' + Pr + ' kJ/mol, so Δ<i>H</i> = ' + Pr + ' − ' + R + ' = ' + val(dH) + '.</p>' +
            '<p>The products lie ' + (exo ? 'below' : 'above') + ' the reactants, so energy is ' + (exo ? 'released (exothermic).' : 'absorbed (endothermic).') + ' ' + note + '</p>',
          takeaway: 'Δ<i>H</i> = energy of products − energy of reactants; the height of the peak gives the activation energy, not Δ<i>H</i>.'
        }
      }
      var rdH = -dH
      correct = { text: val(rdH), v: rdH, why: 'The reverse reaction starts at ' + Pr + ' kJ/mol and ends at ' + R + ' kJ/mol, so Δ<i>H</i> = ' + R + ' − ' + Pr + ' = ' + h.fix(rdH, 0) + ' kJ/mol, the forward value with its sign changed.' }
      add(dH, 'This is Δ<i>H</i> for the forward reaction, ' + Pr + ' − ' + R + ' = ' + h.fix(dH, 0) + ' kJ/mol. The reverse reaction starts at ' + Pr + ' kJ/mol and ends at ' + R + ' kJ/mol, so its Δ<i>H</i> has the opposite sign.')
      add(Er, 'This is the activation energy of the reverse reaction, the climb from ' + Pr + ' kJ/mol to the peak at ' + TS + ' kJ/mol. Δ<i>H</i> compares only the starting state and the final state.')
      add(Ef, 'This is the activation energy of the forward reaction, ' + TS + ' − ' + R + ' = ' + Ef + ' kJ/mol. Δ<i>H</i> of the reverse reaction is the final level minus the starting level, ' + R + ' − ' + Pr + '.')
      add(-Ef, 'This is the drop from the peak to the final state of the reverse reaction, ' + R + ' − ' + TS + ' = ' + h.fix(-Ef, 0) + ' kJ/mol. Δ<i>H</i> is measured from the state in which the reaction starts, at ' + Pr + ' kJ/mol, not from the peak.')
      add(-Er, 'This is the starting level of the reverse reaction minus the peak, ' + Pr + ' − ' + TS + ' = ' + h.fix(-Er, 0) + ' kJ/mol, the reverse activation energy with its sign reversed. Δ<i>H</i> of the reverse reaction is its final level minus its starting level, ' + R + ' − ' + Pr + '.')
      add(R, 'This is the energy of the final state of the reverse reaction as read from the axis, ' + R + ' kJ/mol, not a change in energy. Δ<i>H</i> is that level minus the starting level, ' + Pr + ' kJ/mol.')
      return {
        stem: stem, figures: [fig],
        ask: '<p>Based on the diagram, what is the enthalpy change, Δ<i>H</i>, for the reverse reaction, ' + rev + '?</p>',
        correct: correct, wrong: distinct(correct, wrong, 1e-9),
        solution: '<p>Δ<i>H</i> is the energy of the final state minus the energy of the initial state. For the reverse reaction the initial state is ' + pT + ' (' + Pr + ' kJ/mol) and the final state is ' + rT + ' (' + R + ' kJ/mol).</p>' +
          '<p>Δ<i>H</i><sub>reverse</sub> = ' + R + ' − ' + Pr + ' = ' + val(rdH) + '. This is the forward value, ' + val(dH) + ', with the sign changed: the reverse reaction ' + (exo ? 'climbs to a higher level and absorbs energy.' : 'ends at a lower level and releases energy.') + '</p>' +
          '<p>' + note + '</p>',
        takeaway: 'Reversing a reaction swaps the initial and final states, so Δ<i>H</i> keeps its size and changes its sign.'
      }
    }
  })

  // ---------------------------------------------------------------------------------------------------------------
  // 6.4  Comparing heat for four samples from a data table with masses in g and kg
  // ---------------------------------------------------------------------------------------------------------------
  var HEATSUB = [
    { n: 'water', c: 4.18, liq: true }, { n: 'ethanol', c: 2.44, liq: true }, { n: 'aluminum', c: 0.897 }, { n: 'iron', c: 0.449 },
    { n: 'copper', c: 0.385 }, { n: 'silver', c: 0.235, small: true }, { n: 'lead', c: 0.128 }, { n: 'nickel', c: 0.444 }, { n: 'zinc', c: 0.388 },
    { n: 'granite', c: 0.790 }, { n: 'glass', c: 0.840 }
  ]
  /** The sample with the largest (most) or smallest value of f, if it beats the next one by the factor margin; otherwise null. */
  function extreme(S, f, most, margin) {
    var s = S.slice().sort(function (a, b) { return most ? f(b) - f(a) : f(a) - f(b) }), a = f(s[0]), b = f(s[1])
    return (most ? a >= b * margin : a * margin <= b) ? s[0] : null
  }

  Gen.define({
    id: 'u6-compare-heat', topic: '6.4', skill: 'data', difficulty: 2, conv: true, title: 'Compare the heat of four samples from a table with masses in g and kg (greatest, smallest or ratio)',
    make: function (h) {
      var mode = h.pick(['most', 'least', 'ratio']), heating = h.chance(0.6), most = mode === 'most'
      var verb = heating ? 'absorbs' : 'releases', verbed = heating ? 'absorbed' : 'released', change = heating ? 'increase' : 'decrease'
      function Q(x) { return h.sig(x, 3, 'plain') + ' J' }
      function grams(s) { return dot(h.sig(s.mg, 3, 'plain')) + ' g' }
      function calc(s) { return grams(s) + ' × ' + s.ct + ' ' + CU + ' × ' + s.dTt + '°C = ' + Q(s.q) }
      function rawCalc(s) { return s.mt + ' × ' + s.ct + ' × ' + s.dTt + ' = ' + h.sig(s.raw, 3, 'plain') }
      function name(s) { return 'Sample ' + s.i }
      function inGrams(s) { return s.kg ? s.mt + ' kg = ' + grams(s) : grams(s) }
      var fq = function (s) { return s.q }, fraw = function (s) { return s.raw }, fc = function (s) { return s.sub.c }

      var S, T, U, C, Z, zKind, X, Y, r, found = false
      for (var t = 0; t < 400 && !found; t++) {
        var subs = h.sample(HEATSUB, 4), flags = h.shuffle(h.pick([[1, 0, 0, 0], [1, 1, 0, 0], [1, 1, 0, 0], [1, 1, 1, 0]]))
        S = subs.map(function (sub, i) {
          var kg = !!flags[i] && !sub.small
          var m = kg ? h.clean(h.step(0.10, 2.50, 0.05)) : (sub.small ? h.step(25, 250, 25) : h.step(25, 950, 25))
          var dT = h.int(10, sub.liq ? 40 : 60), mg = kg ? Math.round(m * 1000) : m
          return { i: i + 1, sub: sub, kg: kg, m: m, mg: mg, mt: kg ? h.sig(m, 3) : dot(h.sig(m, 3)), ct: h.sig(sub.c, 3), dT: dT, dTt: h.fix(dT, 1), q: mg * sub.c * dT, raw: m * sub.c * dT }
        })
        if (!S.some(function (s) { return s.kg }) || S.every(function (s) { return s.kg })) continue
        if (mode === 'ratio') {
          var pair = h.shuffle(S.slice()).slice(0, 2)
          X = pair[0]; Y = pair[1]
          if (X.kg === Y.kg) continue
          // usually the larger heat over the smaller one; sometimes the other way round (a ratio below 1), so that the
          // upside-down ratio is not always the smallest choice
          if ((X.q < Y.q) !== h.chance(0.35)) { var sw = X; X = Y; Y = sw }
          r = X.q / Y.q
          if (Math.max(r, 1 / r) < 1.3 || Math.max(r, 1 / r) > 25) continue
          // a student who rounds each heat to three significant figures first must get the same ratio
          if (h.sig(h.roundSig(X.q, 3) / h.roundSig(Y.q, 3), 3) !== h.sig(r, 3)) continue
          found = true
        } else {
          T = extreme(S, fq, most, 1.25); U = extreme(S, fraw, most, 1.15); C = extreme(S, fc, most, 1.1)
          if (!T || !U || !C || U === T || C === T || C === U) continue
          Z = S.filter(function (s) { return s !== T && s !== U && s !== C })[0]
          var kinds = [
            ['dT', function (s) { return s.dT }], ['mass', function (s) { return s.mg }],
            ['mdT', function (s) { return s.mg * s.dT }], ['cdT', function (s) { return s.sub.c * s.dT }]
          ].filter(function (k) { return extreme(S, k[1], most, 1.1) === Z })
          if (!kinds.length) continue
          zKind = (kinds[0][0] === 'dT' || kinds[0][0] === 'mass') ? kinds[0][0] : h.pick(kinds)[0]
          found = true
        }
      }
      if (!found) return null

      var names = S.map(function (s) { return s.sub.n })
      var stem = '<p>' + (heating ? 'A student heats four samples: ' : 'A student lets four warm samples cool: ') + names.slice(0, 3).join(', ') + ' and ' + names[3] +
        '. The table below lists the mass, the specific heat capacity and the temperature ' + change + ' of each sample. No sample changes phase.</p>'
      var fig = { type: 'table',
        alt: 'Table of four samples. ' + S.map(function (s) { return name(s) + ': ' + s.sub.n + ', mass ' + s.mt + (s.kg ? ' kg' : ' g') + ', specific heat capacity ' + s.ct + ' J/(g·°C), temperature ' + change + ' ' + s.dTt + '°C' }).join('. ') + '.',
        headers: ['Sample', 'Substance', 'Mass', 'Specific heat capacity (' + CU + ')', 'Temperature ' + change + ' (°C)'],
        rows: S.map(function (s) { return [String(s.i), s.sub.n, s.mt + (s.kg ? ' kg' : ' g'), s.ct, s.dTt] }) }

      if (mode === 'ratio') {
        var rr = X.raw / Y.raw, kgS = X.kg ? X : Y
        function times(v) { return h.sig(v, 3) + ' times' }
        var correct = { text: times(r), v: r, why: 'With both masses in grams (' + kgS.mt + ' kg = ' + grams(kgS) + '), ' + name(X) + ' ' + verb + ' ' + calc(X) + ' and ' + name(Y) + ' ' + verb + ' ' + calc(Y) + '; ' + Q(X.q) + ' ÷ ' + Q(Y.q) + ' = ' + h.sig(r, 3) + '.' }
        var wrong = [
          { text: times(rr), v: rr, must: true, why: 'The masses were used as printed, without changing ' + kgS.mt + ' kg to ' + grams(kgS) + ': (' + rawCalc(X) + ') ÷ (' + rawCalc(Y) + ') = ' + h.sig(rr, 3) + '. The two masses must be in the same unit before the heats are compared.' },
          { text: times(1 / r), v: 1 / r, why: 'This is the ratio upside down, the heat of ' + name(Y) + ' divided by the heat of ' + name(X) + ': ' + Q(Y.q) + ' ÷ ' + Q(X.q) + ' = ' + h.sig(1 / r, 3) + '.' },
          { text: times(X.mg * X.dT / (Y.mg * Y.dT)), v: X.mg * X.dT / (Y.mg * Y.dT), why: 'This leaves out the specific heat capacities: (' + grams(X) + ' × ' + X.dTt + '°C) ÷ (' + grams(Y) + ' × ' + Y.dTt + '°C) = ' + h.sig(X.mg * X.dT / (Y.mg * Y.dT), 3) + '. The substances differ, ' + X.ct + ' and ' + Y.ct + ' ' + CU + ', so each heat needs its own <i>c</i>.' },
          { text: times(X.mg * X.sub.c / (Y.mg * Y.sub.c)), v: X.mg * X.sub.c / (Y.mg * Y.sub.c), why: 'This leaves out the temperature changes: (' + grams(X) + ' × ' + X.ct + ') ÷ (' + grams(Y) + ' × ' + Y.ct + ') = ' + h.sig(X.mg * X.sub.c / (Y.mg * Y.sub.c), 3) + '. The samples change by ' + X.dTt + '°C and ' + Y.dTt + '°C, so each heat needs its own Δ<i>T</i>.' },
          { text: times(X.sub.c * X.dT / (Y.sub.c * Y.dT)), v: X.sub.c * X.dT / (Y.sub.c * Y.dT), why: 'This leaves out the masses: (' + X.ct + ' × ' + X.dTt + ') ÷ (' + Y.ct + ' × ' + Y.dTt + ') = ' + h.sig(X.sub.c * X.dT / (Y.sub.c * Y.dT), 3) + '. The samples have different masses, ' + grams(X) + ' and ' + grams(Y) + ', so each heat needs its own <i>m</i>.' },
          { text: times(X.sub.c / Y.sub.c), v: X.sub.c / Y.sub.c, why: 'This compares only the specific heat capacities, ' + X.ct + ' ÷ ' + Y.ct + ' = ' + h.sig(X.sub.c / Y.sub.c, 3) + '. The heat also depends on the mass and the temperature change of each sample, <i>q</i> = <i>mc</i>Δ<i>T</i>.' }
        ]
        var pool = distinct(correct, wrong, 0.04)
        if (pool.length < 3 || !pool[0].must) return null
        pool = withMust(h, correct, pool)
        return {
          stem: stem, figures: [fig],
          ask: '<p>The quantity of heat ' + verbed + ' by ' + name(X) + ' is how many times the quantity of heat ' + verbed + ' by ' + name(Y) + '?</p>',
          correct: correct, wrong: pool,
          solution: '<p>For each sample <i>q</i> = <i>mc</i>Δ<i>T</i>. The specific heat capacities are per gram, so every mass must be in grams: ' + kgS.mt + ' kg × (1000 g/1 kg) = ' + grams(kgS) + '.</p>' +
            '<p>' + name(X) + ': <i>q</i> = ' + calc(X) + '.<br>' + name(Y) + ': <i>q</i> = ' + calc(Y) + '.</p>' +
            '<p>Ratio: ' + Q(X.q) + ' ÷ ' + Q(Y.q) + ' = ' + h.sig(r, 3) + ', so ' + name(X) + ' ' + verb + ' ' + h.sig(r, 3) + ' times as much heat as ' + name(Y) + '. The other two samples are not needed.</p>',
          takeaway: 'Before comparing heats with <i>q</i> = <i>mc</i>Δ<i>T</i>, put every mass in the unit of the specific heat capacity (grams).'
        }
      }

      var big = most ? 'greatest' : 'smallest', large = most ? 'largest' : 'smallest', cmp = most ? 'less than' : 'more than'
      var tail = ' ' + cmp + ' the ' + Q(T.q) + ' of ' + name(T) + '.'
      function choice(s) { return name(s) + ' (' + s.sub.n + ')' }
      var zWhy = {
        dT: name(Z) + ' has the ' + large + ' temperature change, ' + Z.dTt + '°C, but the heat also depends on the mass and the specific heat capacity: ' + calc(Z) + ',' + tail,
        mass: name(Z) + ' has the ' + large + ' mass, ' + inGrams(Z) + ', but the heat also depends on the specific heat capacity and the temperature change: ' + calc(Z) + ',' + tail,
        mdT: name(Z) + ' has the ' + large + ' product of mass and temperature change, ' + grams(Z) + ' × ' + Z.dTt + '°C, but that leaves out the specific heat capacity: ' + calc(Z) + ',' + tail,
        cdT: name(Z) + ' has the ' + large + ' product of specific heat capacity and temperature change, ' + Z.ct + ' × ' + Z.dTt + ', but that leaves out the mass: ' + calc(Z) + ',' + tail
      }[zKind]
      return {
        stem: stem, figures: [fig],
        ask: '<p>Which sample ' + verbed + ' the ' + big + ' quantity of heat?</p>',
        correct: { text: choice(T), v: T.i, why: 'With every mass in grams' + (T.kg ? ' (' + T.mt + ' kg = ' + grams(T) + ')' : '') + ', ' + name(T) + ' ' + verb + ' ' + calc(T) + ', the ' + big + ' of the four values of <i>mc</i>Δ<i>T</i>.' },
        wrong: [
          { text: choice(U), v: U.i, why: 'This comes from multiplying the masses as printed, without changing kilograms to grams: ' + rawCalc(U) + ' for ' + name(U) + ' and ' + rawCalc(T) + ' for ' + name(T) + '. With every mass in grams, ' + name(U) + ' ' + verb + ' ' + Q(U.q) + ',' + tail },
          { text: choice(C), v: C.i, why: name(C) + ' has the ' + large + ' specific heat capacity, ' + C.ct + ' ' + CU + ', but the heat also depends on the mass and the temperature change: ' + calc(C) + ',' + tail },
          { text: choice(Z), v: Z.i, why: zWhy }
        ],
        solution: '<p>For each sample <i>q</i> = <i>mc</i>Δ<i>T</i>. The specific heat capacities are per gram, so the masses given in kilograms are first changed to grams (1 kg = 1000 g).</p>' +
          '<p>' + S.map(function (s) { return name(s) + ': ' + calc(s) }).join('<br>') + '</p>' +
          '<p>' + name(T) + ' ' + verb + ' the ' + big + ' quantity of heat, ' + Q(T.q) + '. No single column decides the answer: the mass, the specific heat capacity and the temperature change all count.</p>',
        takeaway: 'Compare heats with the full product <i>mc</i>Δ<i>T</i>, with every mass in grams, not with any single column of the table.'
      }
    }
  })
})(typeof window !== 'undefined' ? window : globalThis)
