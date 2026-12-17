/* Unit 9 generators (applications of thermodynamics): ΔS° from standard entropies, ΔG° = ΔH° − TΔS° and the crossover
   temperature, ΔG° ↔ K, E°cell and ΔG° = −nFE°, Faraday's law, favorability from the signs of ΔH° and ΔS°, and cell
   potentials under nonstandard conditions. */
(function (g) {
  'use strict'
  var Gen = g.Gen

  // ---- shared helpers ----
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1) }
  /** Markup for a formula or an equation typed plainly: "Cu^2+(aq) + 2 e^−" (charges after ^, coefficients before a space). */
  function E(s) { return String(s).replace(/\^(\d*[+−])/g, '<sup>$1</sup>').replace(/([A-Za-z\)])(\d+)/g, '$1<sub>$2</sub>') }
  /** Text without markup, for figure descriptions. */
  function plainTxt(s) { return String(s).replace(/ × 10<sup>(.*?)<\/sup>/g, ' times 10 to the $1').replace(/<sup>(.*?)<\/sup>/g, '$1').replace(/<[^>]+>/g, '').replace(/−/g, '-') }
  /** Keeps the wrong choices whose values differ from the key and from each other by more than tol (relative) and abs (absolute). */
  function apart(cv, pool, tol, abs) {
    var out = []
    abs = abs || 0
    pool.forEach(function (w) {
      if (!w || typeof w.v !== 'number' || !isFinite(w.v)) return
      function near(x) { return Math.abs(w.v - x) <= Math.max(tol * Math.max(Math.abs(x), Math.abs(w.v)), abs) }
      if (near(cv) || out.some(function (k) { return near(k.v) })) return
      out.push(w)
    })
    return out
  }
  /** Keeps wrong choices whose values differ from the key and from each other by more than the factor ratio (for K values). */
  function apartLog(cv, pool, ratio) {
    var out = [], lr = Math.log(ratio)
    pool.forEach(function (w) {
      if (!w || typeof w.v !== 'number' || !isFinite(w.v) || w.v <= 0) return
      function near(x) { return Math.abs(Math.log(w.v) - Math.log(x)) <= lr }
      if (near(cv) || out.some(function (k) { return near(k.v) })) return
      out.push(w)
    })
    return out
  }
  var JMK = 'J/(mol·K)'

  // ---- 9.2 ΔS° from standard molar entropies ----
  // S° in J/(mol·K). The first block is the reference set of docs/AUTHOR_GUIDE.md section 10; the rest are standard
  // literature values (NIST / textbook appendix tables).
  var S0 = {
    'H2(g)': 130.7, 'O2(g)': 205.2, 'N2(g)': 191.6, 'H2O(l)': 70.0, 'H2O(g)': 188.8, 'CO2(g)': 213.8, 'CO(g)': 197.7, 'CH4(g)': 186.3,
    'NH3(g)': 192.8, 'NO(g)': 210.8, 'NO2(g)': 240.1, 'N2O4(g)': 304.4, 'C(s)': 5.7, 'CaCO3(s)': 91.7, 'CaO(s)': 38.1, 'NaCl(s)': 72.1,
    'SO2(g)': 248.2, 'SO3(g)': 256.8, 'C2H5OH(l)': 160.7, 'Fe(s)': 27.3, 'Fe2O3(s)': 87.4,
    'Cl2(g)': 223.1, 'HCl(g)': 186.9, 'Na(s)': 51.3, 'H2O2(l)': 109.6, 'C3H8(g)': 270.3, 'Mg(s)': 32.7, 'MgO(s)': 26.9, 'O3(g)': 238.9,
    'N2O(g)': 219.9, 'CH3OH(l)': 126.8, 'C2H6(g)': 229.6, 'C2H4(g)': 219.3
  }
  // Elements in their standard states (S° is not zero for these, unlike ΔH°f).
  var ELEM = { 'H2(g)': 1, 'O2(g)': 1, 'N2(g)': 1, 'C(s)': 1, 'Fe(s)': 1, 'Cl2(g)': 1, 'Na(s)': 1, 'Mg(s)': 1 }
  // Reactions as [coefficient, species] lists. rev: the reverse reaction is also a sensible question.
  var DS_RX = [
    { r: [[1, 'N2(g)'], [3, 'H2(g)']], p: [[2, 'NH3(g)']], rev: true },
    { r: [[2, 'SO2(g)'], [1, 'O2(g)']], p: [[2, 'SO3(g)']], rev: true },
    { r: [[1, 'CaCO3(s)']], p: [[1, 'CaO(s)'], [1, 'CO2(g)']], rev: true },
    { r: [[1, 'CH4(g)'], [2, 'O2(g)']], p: [[1, 'CO2(g)'], [2, 'H2O(l)']] },
    { r: [[1, 'CH4(g)'], [2, 'O2(g)']], p: [[1, 'CO2(g)'], [2, 'H2O(g)']] },
    { r: [[2, 'H2(g)'], [1, 'O2(g)']], p: [[2, 'H2O(l)']], rev: true },
    { r: [[2, 'H2(g)'], [1, 'O2(g)']], p: [[2, 'H2O(g)']], rev: true },
    { r: [[2, 'NO2(g)']], p: [[1, 'N2O4(g)']], rev: true },
    { r: [[1, 'N2(g)'], [1, 'O2(g)']], p: [[2, 'NO(g)']], rev: true },
    { r: [[2, 'NO(g)'], [1, 'O2(g)']], p: [[2, 'NO2(g)']], rev: true },
    { r: [[1, 'C(s)'], [1, 'O2(g)']], p: [[1, 'CO2(g)']] },
    { r: [[2, 'C(s)'], [1, 'O2(g)']], p: [[2, 'CO(g)']] },
    { r: [[2, 'CO(g)'], [1, 'O2(g)']], p: [[2, 'CO2(g)']], rev: true },
    { r: [[1, 'Fe2O3(s)'], [3, 'CO(g)']], p: [[2, 'Fe(s)'], [3, 'CO2(g)']] },
    { r: [[4, 'Fe(s)'], [3, 'O2(g)']], p: [[2, 'Fe2O3(s)']] },
    { r: [[1, 'C2H5OH(l)'], [3, 'O2(g)']], p: [[2, 'CO2(g)'], [3, 'H2O(l)']] },
    { r: [[1, 'CH4(g)'], [1, 'H2O(g)']], p: [[1, 'CO(g)'], [3, 'H2(g)']], rev: true },
    { r: [[1, 'CO(g)'], [1, 'H2O(g)']], p: [[1, 'CO2(g)'], [1, 'H2(g)']], rev: true },
    { r: [[4, 'NH3(g)'], [5, 'O2(g)']], p: [[4, 'NO(g)'], [6, 'H2O(g)']] },
    { r: [[2, 'Na(s)'], [1, 'Cl2(g)']], p: [[2, 'NaCl(s)']] },
    { r: [[1, 'H2(g)'], [1, 'Cl2(g)']], p: [[2, 'HCl(g)']], rev: true },
    { r: [[2, 'H2O2(l)']], p: [[2, 'H2O(l)'], [1, 'O2(g)']] },
    { r: [[1, 'C3H8(g)'], [5, 'O2(g)']], p: [[3, 'CO2(g)'], [4, 'H2O(l)']] },
    { r: [[1, 'C3H8(g)'], [5, 'O2(g)']], p: [[3, 'CO2(g)'], [4, 'H2O(g)']] },
    { r: [[2, 'Mg(s)'], [1, 'O2(g)']], p: [[2, 'MgO(s)']] },
    { r: [[3, 'O2(g)']], p: [[2, 'O3(g)']], rev: true },
    { r: [[2, 'N2O(g)']], p: [[2, 'N2(g)'], [1, 'O2(g)']] },
    { r: [[2, 'CH3OH(l)'], [3, 'O2(g)']], p: [[2, 'CO2(g)'], [4, 'H2O(l)']] },
    { r: [[1, 'C2H4(g)'], [1, 'H2(g)']], p: [[1, 'C2H6(g)']], rev: true },
    { r: [[1, 'CO(g)'], [2, 'H2(g)']], p: [[1, 'CH3OH(l)']] },
    { r: [[1, 'C(s)'], [2, 'H2(g)']], p: [[1, 'CH4(g)']] },
    { r: [[1, 'C(s)'], [1, 'H2O(g)']], p: [[1, 'CO(g)'], [1, 'H2(g)']], rev: true }
  ]
  function spText(sp) { return E(sp) }
  function spTable(sp) { return sp === 'C(s)' ? 'C(s, graphite)' : E(sp) }
  function eqText(rx) {
    function side(list) { return list.map(function (t) { return (t[0] > 1 ? t[0] + ' ' : '') + spText(t[1]) }).join(' + ') }
    return side(rx.r) + ' → ' + side(rx.p)
  }
  var DS_INTRO = [
    'The standard molar entropies of the substances in the reaction are given in the table below.',
    'A student is asked to find the standard entropy change for the reaction represented by the equation. Standard molar entropies at 298 K are listed in the table below.',
    'Standard molar entropy values at 298 K are given in the table below.'
  ]

  Gen.define({
    id: 'u9-delta-s', topic: '9.2', also: ['9.1'], skill: 'calc', difficulty: 2, title: 'ΔS° of a reaction from a table of standard molar entropies (coefficients, elements, phases)',
    make: function (h) {
      var base = h.pick(DS_RX), rx = base
      if (base.rev && h.chance(0.45)) rx = { r: base.p, p: base.r }
      var water = rx.r.concat(rx.p).filter(function (t) { return /^H2O\((l|g)\)$/.test(t[1]) })[0]
      var other = water ? (water[1] === 'H2O(l)' ? 'H2O(g)' : 'H2O(l)') : null
      // opts: coef 'both' | 'none' | 'prod' | 'react'; zero: elements taken as 0; swap: the other phase of water
      function val(sp, o) { if (o.zero && ELEM[sp]) return 0; if (o.swap && sp === water[1]) return S0[other]; return S0[sp] }
      function sum(list, useC, o) { return list.reduce(function (a, t) { return a + (useC ? t[0] : 1) * val(t[1], o) }, 0) }
      function useC(o, side) { var c = o.coef || 'both'; return c === 'both' || c === side }
      function dS(o) { o = o || {}; return h.clean(sum(rx.p, useC(o, 'prod'), o) - sum(rx.r, useC(o, 'react'), o)) }
      function expr(list, useCo, o) {
        return list.map(function (t) { var x = val(t[1], o), v = x === 0 ? '0' : h.fix(x, 1); return useCo && t[0] > 1 ? t[0] + '(' + v + ')' : v }).join(' + ')
      }
      function setup(o) {
        o = o || {}
        var P = expr(rx.p, useC(o, 'prod'), o), R = expr(rx.r, useC(o, 'react'), o)
        var sp = h.clean(sum(rx.p, useC(o, 'prod'), o)), sr = h.clean(sum(rx.r, useC(o, 'react'), o))
        return '[' + P + '] − [' + R + '] = ' + h.fix(sp, 1) + ' − ' + h.fix(sr, 1) + ' = ' + h.fix(dS(o), 1) + ' ' + JMK
      }
      var cv = dS(), U = ' ' + JMK
      function ch(v) { return h.fix(v, 1) + U }
      var elems = rx.r.concat(rx.p).filter(function (t) { return ELEM[t[1]] }).map(function (t) { return t[1] })
      var anyCoef = rx.r.concat(rx.p).some(function (t) { return t[0] > 1 })
      var pool = []
      if (anyCoef) pool.push({ v: dS({ coef: 'none' }), why: 'This ignores the coefficients and uses one S° value per substance: ' + setup({ coef: 'none' }) + '. S° is per mole, so each value must be multiplied by its coefficient.' })
      pool.push({ v: -cv, why: 'This subtracts the products from the reactants, ΣS°(reactants) − ΣS°(products), which gives the entropy change of the reverse reaction. ΔS° = ΣS°(products) − ΣS°(reactants), so the sign must be reversed.' })
      if (elems.length) {
        var names = elems.map(spText), list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0]
        pool.push({ v: dS({ zero: true }), why: 'This takes S° of ' + list + ' as zero, as for ΔH°<sub>f</sub> of an element: ' + setup({ zero: true }) + '. Absolute entropies of elements are not zero (' + spText(elems[0]) + ': ' + h.fix(S0[elems[0]], 1) + U + ').' })
      }
      if (water) pool.push({ v: dS({ swap: true }), why: 'This uses S° of ' + E(other) + ' (' + h.fix(S0[other], 1) + U + ') in place of ' + E(water[1]) + ' (' + h.fix(S0[water[1]], 1) + U + '): ' + setup({ swap: true }) + '. The equation shows ' + E(water[1]) + ', and a gas has a much higher entropy than a liquid.' })
      if (rx.p.some(function (t) { return t[0] > 1 })) pool.push({ v: dS({ coef: 'react' }), why: 'This multiplies the reactant entropies by their coefficients but not the product entropies: ' + setup({ coef: 'react' }) + '. Every S° value, on both sides, must be multiplied by its coefficient.' })
      if (rx.r.some(function (t) { return t[0] > 1 })) pool.push({ v: dS({ coef: 'prod' }), why: 'This multiplies the product entropies by their coefficients but not the reactant entropies: ' + setup({ coef: 'prod' }) + '. Every S° value, on both sides, must be multiplied by its coefficient.' })
      var wrong = apart(cv, pool, 0.04, 1.5).map(function (w) { return { text: ch(w.v), v: w.v, why: w.why } })
      // table: every species once, in order of appearance; both phases of water when water takes part
      var rows = [], seen = {}
      rx.r.concat(rx.p).forEach(function (t) { if (!seen[t[1]]) { seen[t[1]] = 1; rows.push(t[1]) } })
      if (water) { var at = rows.indexOf(water[1]); rows.splice(at + (h.chance(0.5) ? 1 : 0), 0, other) }
      var table = { type: 'table',
        alt: 'Standard molar entropies in joules per mole-kelvin: ' + rows.map(function (s) { return plainTxt(spTable(s)) + ' ' + h.fix(S0[s], 1) }).join('; ') + '.',
        headers: ['Substance', 'S° (' + JMK + ')'], rows: rows.map(function (s) { return [spTable(s), h.fix(S0[s], 1)] }) }
      var gasR = rx.r.reduce(function (a, t) { return a + (/\(g\)/.test(t[1]) ? t[0] : 0) }, 0), gasP = rx.p.reduce(function (a, t) { return a + (/\(g\)/.test(t[1]) ? t[0] : 0) }, 0)
      var check = ''
      if (gasP !== gasR && (gasP > gasR) === (cv > 0)) check = ' The sign makes sense: the moles of gas ' + (gasP > gasR ? 'increase' : 'decrease') + ' from ' + gasR + ' to ' + gasP + ', so the products are ' + (gasP > gasR ? 'more' : 'less') + ' dispersed.'
      var note = elems.length ? ' Elements such as ' + spText(elems[0]) + ' have nonzero standard entropies, so they are included.' : ''
      if (water) note += ' Use the value for ' + E(water[1]) + ', the phase shown in the equation.'
      return {
        stem: '<p>' + eqText(rx) + '</p><p>' + h.pick(DS_INTRO) + '</p>',
        figures: [table],
        ask: '<p>What is ΔS° for the reaction represented by the equation?</p>',
        correct: { text: ch(cv), v: cv, why: 'Each S° is multiplied by its coefficient, and the total for the reactants is subtracted from the total for the products: ' + setup() + '.' },
        wrong: wrong,
        solution: '<p>ΔS° = ΣS°(products) − ΣS°(reactants), with each S° multiplied by its coefficient in the balanced equation.' + note + '</p><p>ΔS° = ' + setup() + '.' + check + '</p>',
        takeaway: 'ΔS° = ΣnS°(products) − ΣnS°(reactants): multiply by coefficients, keep elements (their S° is not zero) and read the phase of each substance.'
      }
    }
  })
  // ---- 9.3 ΔG° = ΔH° − TΔS° and the crossover temperature ----
  // ΔH° from the ΔH°f values and ΔS° from the S° values of docs/AUTHOR_GUIDE.md (NH4NO3 dissolving and PCl5: literature values).
  // T: the temperature range (K) in which the question makes physical sense; cross: the crossover temperature is a sensible question.
  var DG_RX = [
    { eq: 'N2(g) + 3 H2(g) → 2 NH3(g)', H: -91.8, S: -198.1, T: [298, 900], cross: true },
    { eq: '2 NH3(g) → N2(g) + 3 H2(g)', H: 91.8, S: 198.1, T: [298, 900], cross: true },
    { eq: 'CaCO3(s) → CaO(s) + CO2(g)', H: 178.3, S: 160.2, T: [298, 1400], cross: true },
    { eq: '2 SO2(g) + O2(g) → 2 SO3(g)', H: -197.8, S: -188.0, T: [298, 1300], cross: true },
    { eq: '2 SO3(g) → 2 SO2(g) + O2(g)', H: 197.8, S: 188.0, T: [298, 1300], cross: true },
    { eq: '2 NO2(g) → N2O4(g)', H: -57.2, S: -175.8, T: [273, 500], cross: true },
    { eq: 'N2O4(g) → 2 NO2(g)', H: 57.2, S: 175.8, T: [273, 500], cross: true },
    { eq: 'N2(g) + O2(g) → 2 NO(g)', H: 180.6, S: 24.8, T: [298, 2500] },
    { eq: '2 H2O2(l) → 2 H2O(l) + O2(g)', H: -196.0, S: 126.0, T: [273, 363] },
    { eq: 'CH4(g) + H2O(g) → CO(g) + 3 H2(g)', H: 206.1, S: 214.7, T: [400, 1300], cross: true },
    { eq: 'CO(g) + H2O(g) → CO2(g) + H2(g)', H: -41.2, S: -42.0, T: [400, 1300], cross: true },
    { eq: '2 CO(g) + O2(g) → 2 CO2(g)', H: -566.0, S: -173.0, T: [298, 2000] },
    { eq: 'H2O(l) → H2O(g)', H: 44.0, S: 118.8, T: [273, 400], cross: true },
    { eq: 'C(s) + CO2(g) → 2 CO(g)', H: 172.5, S: 175.9, T: [298, 1400], cross: true },
    { eq: 'NH4NO3(s) → NH4^+(aq) + NO3^−(aq)', H: 25.7, S: 108.7, T: [273, 353] },
    { eq: '2 H2(g) + O2(g) → 2 H2O(l)', H: -571.6, S: -326.6, T: [273, 363] },
    { eq: 'PCl5(g) → PCl3(g) + Cl2(g)', H: 87.9, S: 170.4, T: [400, 900], cross: true },
    { eq: '4 Fe(s) + 3 O2(g) → 2 Fe2O3(s)', H: -1648.4, S: -550.0, T: [298, 1200] }
  ]
  function sgn(x, d) { return (x > 0 ? '+' : '') + h0fix(x, d) }
  function h0fix(x, d) { return Gen.util.fix(x, d) }

  Gen.define({
    id: 'u9-delta-g', topic: '9.3', skill: 'calc', difficulty: 2, conv: true, title: 'ΔG° = ΔH° − TΔS° at a stated temperature (°C or K), and the crossover temperature',
    make: function (h) {
      var cross = h.chance(0.35), rx = h.pick(cross ? DG_RX.filter(function (x) { return x.cross }) : DG_RX)
      var H = rx.H, S = rx.S, Sk = S / 1000, HS = sgn(H, 1) + ' kJ/mol', SS = sgn(S, 1) + ' ' + JMK, SKS = sgn(Sk, 4) + ' kJ/(mol·K)'
      var given = '<p>' + E(rx.eq) + '</p><p>For the reaction represented by the equation, ΔH° = ' + HS + ' and ΔS° = ' + SS + '. Assume that ΔH° and ΔS° do not change with temperature.</p>'
      if (cross) {
        var Tc = H / Sk, up = H > 0, word = up ? 'above' : 'below'
        function tx(v) { return h.sig(v, Math.abs(v) >= 1000 ? 4 : 3) + ' K' }
        var pool = [
          { v: H / S, why: 'This divides ΔH° in kJ/mol by ΔS° in J/(mol·K), ' + h.fix(H, 1) + ' ÷ ' + h.fix(S, 1) + '. The energy units must match: ΔS° = ' + SKS + ', which makes the temperature 1000 times larger.' },
          { v: Sk / H, why: 'This inverts the ratio, ΔS° ÷ ΔH°. Setting ΔG° = ΔH° − <i>T</i>ΔS° = 0 gives <i>T</i> = ΔH° ÷ ΔS°; the inverted ratio has units of K<sup>−1</sup>, not K.' },
          { v: H * 1000 / Sk, why: 'This converts both quantities the wrong way at once: ΔH° to J/mol (' + h.sig(H * 1000, 4) + ') and ΔS° to kJ/(mol·K) (' + h.fix(Sk, 4) + '). Only one of the two needs converting, so that both use the same energy unit.' },
          { v: Tc + 273, why: 'This adds 273 to the result as if it were a Celsius temperature. ΔH° ÷ ΔS° with consistent units already gives kelvins, ' + tx(Tc) + '.' }
        ]
        if (Tc - 273 > 20) pool.push({ v: Tc - 273, why: 'This is the crossover temperature converted to degrees Celsius, ' + h.fix(Tc - 273, 0) + '°C, but labeled in kelvins. ΔH° ÷ ΔS° gives kelvins directly: ' + tx(Tc) + '.' })
        var wrong = apart(Tc, pool, 0.05).map(function (w) { return { text: tx(w.v), v: w.v, why: w.why } })
        return {
          stem: given + '<p>The reaction is thermodynamically favored only at temperatures ' + (up ? 'higher' : 'lower') + ' than a certain value. What is that temperature?</p>',
          correct: { text: tx(Tc), v: Tc, why: 'At the crossover ΔG° = 0, so <i>T</i> = ΔH° ÷ ΔS° = ' + h.fix(H, 1) + ' kJ/mol ÷ ' + h.fix(Sk, 4) + ' kJ/(mol·K) = ' + tx(Tc) + '.' },
          wrong: wrong,
          solution: '<p>ΔH° and ΔS° are both ' + (up ? 'positive' : 'negative') + ', so the sign of ΔG° = ΔH° − <i>T</i>ΔS° changes at the temperature where ΔG° = 0, <i>T</i> = ΔH° ÷ ΔS°. Convert ΔS° to kJ: ' + SS + ' = ' + SKS + '.</p><p><i>T</i> = ' + h.fix(H, 1) + ' kJ/mol ÷ ' + h.fix(Sk, 4) + ' kJ/(mol·K) = ' + tx(Tc) + '.</p><p>' + (up ? 'Above this temperature −<i>T</i>ΔS° outweighs the positive ΔH°' : 'Below this temperature the negative ΔH° outweighs the positive −<i>T</i>ΔS° term') + ', so ΔG° &lt; 0 and the reaction is favored ' + word + ' ' + tx(Tc) + '.</p>',
          takeaway: 'Set ΔG° = 0 to find the crossover temperature, T = ΔH°/ΔS°, with ΔS° converted to kJ/(mol·K) so the answer comes out in kelvins.'
        }
      }
      var inC = h.chance(0.55), t, T
      if (inC) { t = h.step(Math.ceil((rx.T[0] - 273) / 5) * 5, Math.floor((rx.T[1] - 273) / 5) * 5, 5); T = t + 273 }
      else { T = h.chance(0.2) && rx.T[0] <= 298 ? 298 : h.step(Math.ceil(rx.T[0] / 10) * 10, Math.floor(rx.T[1] / 10) * 10, 10) }
      var G = H - T * Sk
      if (Math.abs(G) < 3) return null
      var TS = inC ? t + '°C' : T + ' K'
      function lab(v) { return h.sig(v, 3) + ' kJ/mol, ' + (v < 0 ? 'favored' : 'not favored') }
      var pool2 = [
        { v: H - T * S, why: 'This multiplies <i>T</i> by ΔS° in J/(mol·K), ' + h.fix(S, 1) + ', and subtracts the result from ΔH° in kJ/mol. The units do not match: ΔS° must first be converted to ' + SKS + '.' },
        { v: H + T * Sk, why: 'This adds <i>T</i>ΔS° to ΔH° instead of subtracting it: ' + h.fix(H, 1) + ' + (' + T + ')(' + h.fix(Sk, 4) + ') = ' + h.sig(H + T * Sk, 3) + ' kJ/mol. The equation is ΔG° = ΔH° − <i>T</i>ΔS°.' },
        { v: T * Sk - H, why: 'This reverses the whole expression, <i>T</i>ΔS° − ΔH°, which flips the sign of ΔG° and therefore the conclusion about favorability. The equation is ΔG° = ΔH° − <i>T</i>ΔS°.' },
        { v: G * 1000, why: 'This is ΔG° in J/mol (' + h.sig(G * 1000, 3) + ' J/mol) labeled as kJ/mol. After working in joules, the result must be divided by 1000 to give kJ/mol.' }
      ]
      if (inC) pool2.push({ v: H - t * Sk, why: 'This uses the Celsius temperature, ' + t + ', for <i>T</i>. Thermodynamic equations need kelvins: <i>T</i> = ' + t + ' + 273 = ' + T + ' K.' })
      if (T !== 298) pool2.push({ v: H - 298 * Sk, why: 'This uses 298 K because of the ° in ΔG°. The degree sign means standard pressure and concentrations, not 25°C; the question asks for ΔG° at ' + TS + ', so <i>T</i> = ' + T + ' K.' })
      var wrong2 = apart(G, pool2, 0.05, 0.6).map(function (w) { return { text: lab(w.v), v: w.v, why: w.why } })
      var Tline = inC ? '<i>T</i> = ' + t + ' + 273 = ' + T + ' K. ' : ''
      return {
        stem: given + '<p>What is ΔG° for the reaction at ' + TS + ', and is the reaction thermodynamically favored at that temperature?</p>',
        correct: { text: lab(G), v: G, why: 'ΔG° = ' + h.fix(H, 1) + ' − (' + T + ')(' + h.fix(Sk, 4) + ') = ' + h.sig(G, 3) + ' kJ/mol, with <i>T</i> in kelvins and ΔS° in kJ/(mol·K); ' + (G < 0 ? 'a negative ΔG° means the reaction is favored.' : 'a positive ΔG° means the reaction is not favored.') },
        wrong: wrong2,
        solution: '<p>Use ΔG° = ΔH° − <i>T</i>ΔS° with consistent units. ' + Tline + 'ΔS° = ' + SS + ' = ' + SKS + '.</p><p>ΔG° = ' + h.fix(H, 1) + ' kJ/mol − (' + T + ' K)(' + h.fix(Sk, 4) + ' kJ/(mol·K)) = ' + h.fix(H, 1) + ' − (' + h.sig(T * Sk, 3) + ') = ' + h.sig(G, 3) + ' kJ/mol.</p><p>ΔG° is ' + (G < 0 ? 'negative, so the reaction is thermodynamically favored' : 'positive, so the reaction is not thermodynamically favored') + ' at ' + TS + '.</p>',
        takeaway: 'In ΔG° = ΔH° − TΔS°, convert ΔS° to kJ/(mol·K) and T to kelvins; a negative ΔG° means thermodynamically favored.'
      }
    }
  })
  // ---- 9.5 ΔG° = −RT ln K ----
  // ΔG° at 298 K from the ΔG°f values of docs/AUTHOR_GUIDE.md.
  var GK_G = [
    { eq: 'N2(g) + 3 H2(g) ⇌ 2 NH3(g)', G: -32.8 }, { eq: '2 NH3(g) ⇌ N2(g) + 3 H2(g)', G: 32.8 },
    { eq: 'CO(g) + H2O(g) ⇌ CO2(g) + H2(g)', G: -28.6 }, { eq: 'N2O4(g) ⇌ 2 NO2(g)', G: 2.8 }, { eq: '2 NO2(g) ⇌ N2O4(g)', G: -2.8 },
    { eq: 'H2O(l) ⇌ H2O(g)', G: 8.5 }, { eq: '2 NO(g) + O2(g) ⇌ 2 NO2(g)', G: -70.6 }, { eq: 'CO2(g) + H2(g) ⇌ CO(g) + H2O(g)', G: 28.6 }
  ]
  // Equilibrium constants at 25°C from the reference data (K = 1/Ksp for a precipitation, Ka/Kw for a neutralization).
  var GK_K = [
    { eq: 'CH3COOH(aq) + H2O(l) ⇌ H3O^+(aq) + CH3COO^−(aq)', K: 1.8e-5, sym: 'K<sub>a</sub>' },
    { eq: 'HF(aq) + H2O(l) ⇌ H3O^+(aq) + F^−(aq)', K: 6.8e-4, sym: 'K<sub>a</sub>' },
    { eq: 'HNO2(aq) + H2O(l) ⇌ H3O^+(aq) + NO2^−(aq)', K: 4.5e-4, sym: 'K<sub>a</sub>' },
    { eq: 'HOCl(aq) + H2O(l) ⇌ H3O^+(aq) + OCl^−(aq)', K: 3.0e-8, sym: 'K<sub>a</sub>' },
    { eq: 'HCN(aq) + H2O(l) ⇌ H3O^+(aq) + CN^−(aq)', K: 6.2e-10, sym: 'K<sub>a</sub>' },
    { eq: 'NH3(aq) + H2O(l) ⇌ NH4^+(aq) + OH^−(aq)', K: 1.8e-5, sym: 'K<sub>b</sub>' },
    { eq: 'AgCl(s) ⇌ Ag^+(aq) + Cl^−(aq)', K: 1.8e-10, sym: 'K<sub>sp</sub>' },
    { eq: 'AgBr(s) ⇌ Ag^+(aq) + Br^−(aq)', K: 5.0e-13, sym: 'K<sub>sp</sub>' },
    { eq: 'BaSO4(s) ⇌ Ba^2+(aq) + SO4^2−(aq)', K: 1.1e-10, sym: 'K<sub>sp</sub>' },
    { eq: 'CaF2(s) ⇌ Ca^2+(aq) + 2 F^−(aq)', K: 3.9e-11, sym: 'K<sub>sp</sub>' },
    { eq: 'PbCl2(s) ⇌ Pb^2+(aq) + 2 Cl^−(aq)', K: 1.7e-5, sym: 'K<sub>sp</sub>' },
    { eq: '2 H2O(l) ⇌ H3O^+(aq) + OH^−(aq)', K: 1.0e-14, sym: 'K<sub>w</sub>' },
    { eq: 'Ag^+(aq) + Cl^−(aq) ⇌ AgCl(s)', K: 5.6e9, sym: '<i>K</i>' },
    { eq: 'Ba^2+(aq) + SO4^2−(aq) ⇌ BaSO4(s)', K: 9.1e9, sym: '<i>K</i>' },
    { eq: 'H3O^+(aq) + OH^−(aq) ⇌ 2 H2O(l)', K: 1.0e14, sym: '<i>K</i>' },
    { eq: 'CH3COOH(aq) + OH^−(aq) ⇌ CH3COO^−(aq) + H2O(l)', K: 1.8e9, sym: '<i>K</i>' }
  ]
  // ΔG° at 298 K (kJ/mol) for the qualitative questions.
  var GK_Q = GK_G.concat([
    { eq: 'CH4(g) + 2 O2(g) → CO2(g) + 2 H2O(l)', G: -818.1 }, { eq: 'CaCO3(s) → CaO(s) + CO2(g)', G: 131.1 },
    { eq: 'N2(g) + O2(g) → 2 NO(g)', G: 173.2 }, { eq: '2 CO(g) + O2(g) → 2 CO2(g)', G: -514.4 },
    { eq: 'CH4(g) + H2O(g) → CO(g) + 3 H2(g)', G: 141.9 }, { eq: 'AgCl(s) ⇌ Ag^+(aq) + Cl^−(aq)', G: 55.6 }
  ])
  var GK_T = [350, 400, 450, 500, 600, 700, 750, 800, 900, 1000]
  var GK_TC = [25, 50, 75, 100, 150, 200, 250, 300, 400, 500]
  /** K written with two significant figures; scientific notation outside 0.01–1000. */
  function kTxt(h, x) { return x >= 0.01 && x < 1000 ? h.sig(x, 2, 'plain') : h.sig(x, 2, 'sci') }

  Gen.define({
    id: 'u9-g-k', topic: '9.5', skill: 'calc', difficulty: 3, conv: true, title: 'ΔG° = −RT ln K: K from ΔG°, ΔG° from K, and the sign of ΔG° versus K = 1',
    make: function (h) {
      var mode = h.pick(['K', 'K', 'G', 'G', 'qual']), R = 8.314
      if (mode === 'qual') {
        // |ΔG°| ≥ 5 kJ/mol, so that K is clearly different from 1 and "reactants (or products) favored" is unambiguous.
        var q = h.chance(0.6) ? h.pick(GK_Q.filter(function (x) { return Math.abs(x.G) >= 5 })) : { eq: h.pick(['A(g) ⇌ B(g)', 'A(g) + B(g) ⇌ C(g)', '2 X(g) ⇌ Y(g)', 'X(aq) + Y(aq) ⇌ Z(aq)']), G: (h.chance(0.5) ? 1 : -1) * h.step(5.0, 95.0, 0.1) }
        var pos = q.G > 0, GS = sgn(q.G, 1) + ' kJ/mol', lnK = -q.G * 1000 / (R * 298)
        var Kq = Math.exp(lnK), Kword = Math.abs(lnK) < 690 ? kTxt(h, Kq) : '10<sup>' + Math.round(lnK / Math.LN10) + '</sup>'
        var right = pos ? '<i>K</i> &lt; 1; at equilibrium the reactants are favored over the products' : '<i>K</i> &gt; 1; at equilibrium the products are favored over the reactants'
        var wrongQ = [
          { text: pos ? '<i>K</i> &gt; 1; at equilibrium the products are favored over the reactants' : '<i>K</i> &lt; 1; at equilibrium the reactants are favored over the products', why: 'This reverses the relationship. In ΔG° = −<i>RT</i> ln <i>K</i>, a ' + (pos ? 'positive' : 'negative') + ' ΔG° requires ln <i>K</i> to be ' + (pos ? 'negative' : 'positive') + ', so <i>K</i> is ' + (pos ? 'less' : 'greater') + ' than 1.' },
          { text: '<i>K</i> is negative, because ΔG° is ' + (pos ? 'positive' : 'negative'), why: 'An equilibrium constant is a ratio of concentrations or pressures and can never be negative. The sign of ΔG° sets the sign of ln <i>K</i>, not of <i>K</i>: here ln <i>K</i> is ' + (pos ? 'negative, so 0 &lt; <i>K</i> &lt; 1' : 'positive, so <i>K</i> &gt; 1') + '.' },
          { text: pos ? '<i>K</i> &lt; 1, so the forward reaction is too slow to observe' : '<i>K</i> &gt; 1, so the forward reaction occurs rapidly', why: 'The value of <i>K</i> is right, but ΔG° and <i>K</i> describe the position of equilibrium, not the rate. How fast equilibrium is reached depends on the activation energy, which thermodynamic data do not give.' }
        ]
        if (pos) wrongQ.push({ text: '<i>K</i> = 0; no products form because the reaction is not thermodynamically favored', why: 'A positive ΔG° makes <i>K</i> small, not zero. Since <i>K</i> = e<sup>−ΔG°/<i>RT</i></sup> is always greater than 0, some products are present at equilibrium.' })
        else if (q.G > -100) wrongQ.push({ text: '<i>K</i> is infinite; the reaction goes to completion and no reactants remain', why: 'A negative ΔG° makes <i>K</i> greater than 1, but <i>K</i> = e<sup>−ΔG°/<i>RT</i></sup> is a finite number (here about ' + Kword + '), so some reactants remain at equilibrium.' })
        return {
          difficulty: 2,
          stem: '<p>' + E(q.eq) + '</p><p>At 298 K, ΔG° = ' + GS + ' for the reaction represented by the equation. Which of the following is true about the equilibrium constant, <i>K</i>, for the reaction at 298 K?</p>',
          correct: { text: right, why: 'From ΔG° = −<i>RT</i> ln <i>K</i>, a ' + (pos ? 'positive' : 'negative') + ' ΔG° means ln <i>K</i> ' + (pos ? '&lt;' : '&gt;') + ' 0, so <i>K</i> ' + (pos ? '&lt;' : '&gt;') + ' 1 and the equilibrium mixture contains more ' + (pos ? 'reactants than products' : 'products than reactants') + '.' },
          wrong: wrongQ,
          solution: '<p>ΔG° = −<i>RT</i> ln <i>K</i>, so ln <i>K</i> = −ΔG° ÷ <i>RT</i>. With ΔG° = ' + GS + ', ln <i>K</i> is ' + (pos ? 'negative and <i>K</i> is between 0 and 1' : 'positive and <i>K</i> is greater than 1') + '. Here ln <i>K</i> = −(' + sgn(q.G * 1000, 0) + ' J/mol) ÷ (8.314 J/(mol·K) × 298 K) = ' + h.fix(lnK, 1) + ', so <i>K</i> ≈ ' + Kword + '.</p><p>' + (pos ? 'Reactants are favored at equilibrium, but <i>K</i> is never zero, so some products always form.' : 'Products are favored at equilibrium, but <i>K</i> is finite, so some reactants remain.') + ' Neither ΔG° nor <i>K</i> says anything about how fast equilibrium is reached.</p>',
          takeaway: 'ΔG° < 0 ↔ K > 1 (products favored), ΔG° > 0 ↔ K < 1 (reactants favored); K is always positive and says nothing about rate.'.replace(/</g, '&lt;').replace(/>/g, '&gt;')
        }
      }
      // the temperature: 298 K for curated data, otherwise a stated temperature in K or °C
      var curated = h.chance(0.55), T, TS, tC = null
      if (curated) { if (h.chance(0.5)) { T = 298; TS = '298 K' } else { tC = 25; T = 298; TS = '25°C' } }
      else if (h.chance(0.5)) { T = h.pick(GK_T); TS = T + ' K' } else { tC = h.pick(GK_TC); T = tC + 273; TS = tC + '°C' }
      var RT = R * T
      if (mode === 'K') {
        var rx = curated ? h.pick(GK_G) : { eq: h.pick(['A(g) ⇌ 2 B(g)', 'A(g) + B(g) ⇌ C(g)', '2 X(g) ⇌ Y(g) + Z(g)', 'X(g) + 2 Y(g) ⇌ 2 Z(g)']), G: (h.chance(0.5) ? 1 : -1) * h.step(3.0, 60.0, 0.1) }
        var G = rx.G, lnK = -G * 1000 / RT, K = Math.exp(lnK), GS = sgn(G, 1) + ' kJ/mol'
        if (Math.abs(lnK) > 40 || Math.abs(lnK) < 0.4) return null
        var pool = [
          { v: Math.exp(-G / RT), why: 'This puts ΔG° into −ΔG°/<i>RT</i> in kJ/mol while <i>R</i> is in J/(mol·K), so the exponent is 1000 times too small (' + h.fix(-G / RT, 5) + ') and <i>K</i> comes out close to 1. ΔG° must be written as ' + sgn(G * 1000, 0) + ' J/mol.' },
          { v: Math.pow(10, lnK), why: 'This undoes the logarithm with 10<sup><i>x</i></sup>. The equation uses the natural logarithm, so <i>K</i> = e<sup>' + h.fix(lnK, 2) + '</sup>, not 10<sup>' + h.fix(lnK, 2) + '</sup>.' },
          { v: 1 / K, why: 'This drops the minus sign: ln <i>K</i> = −ΔG°/<i>RT</i>, so a ' + (G < 0 ? 'negative' : 'positive') + ' ΔG° gives a ' + (G < 0 ? 'positive' : 'negative') + ' ln <i>K</i> (' + h.fix(lnK, 2) + ') and <i>K</i> ' + (G < 0 ? '&gt;' : '&lt;') + ' 1. Without the sign the result is 1/<i>K</i>.' },
          { v: Math.exp(-G / (0.08206 * T)), why: 'This uses <i>R</i> = 0.08206 L·atm/(mol·K), the gas-law value, with ΔG° in kJ/mol. An energy equation needs <i>R</i> = 8.314 J/(mol·K) with ΔG° in J/mol.' }
        ]
        if (tC !== null) pool.push({ v: Math.exp(-G * 1000 / (R * tC)), why: 'This uses the Celsius temperature, ' + tC + ', for <i>T</i>. The equation needs kelvins, <i>T</i> = ' + tC + ' + 273 = ' + T + ' K.' })
        if (lnK > 0) pool.push({ v: lnK, why: 'This is ln <i>K</i> = −ΔG°/<i>RT</i> = ' + h.fix(lnK, 2) + ', not <i>K</i>. The last step is <i>K</i> = e<sup>' + h.fix(lnK, 2) + '</sup>.' })
        var wrong = apartLog(K, pool, 1.25).map(function (w) { return { text: kTxt(h, w.v), v: w.v, why: w.why } })
        var tLine = tC !== null ? ' and <i>T</i> = ' + tC + ' + 273 = ' + T + ' K' : ''
        return {
          stem: '<p>' + E(rx.eq) + '</p><p>For the reaction represented by the equation, ΔG° = ' + GS + ' at ' + TS + '. What is the value of the equilibrium constant, <i>K</i>, for the reaction at ' + TS + '?</p>',
          correct: { text: kTxt(h, K), v: K, why: 'ln <i>K</i> = −ΔG°/<i>RT</i> = −(' + sgn(G * 1000, 0) + ' J/mol) ÷ (8.314 J/(mol·K) × ' + T + ' K) = ' + h.fix(lnK, 2) + ', and <i>K</i> = e<sup>' + h.fix(lnK, 2) + '</sup>.' },
          wrong: wrong,
          solution: '<p>Rearrange ΔG° = −<i>RT</i> ln <i>K</i> to ln <i>K</i> = −ΔG°/<i>RT</i>. Use ΔG° in joules, ' + GS + ' = ' + sgn(G * 1000, 0) + ' J/mol, with <i>R</i> = 8.314 J/(mol·K)' + tLine + '.</p><p>ln <i>K</i> = −(' + sgn(G * 1000, 0) + ') ÷ (8.314 × ' + T + ') = ' + h.fix(lnK, 2) + ', so <i>K</i> = e<sup>' + h.fix(lnK, 2) + '</sup> = ' + kTxt(h, K) + '. ' + (G < 0 ? 'A negative ΔG° gives <i>K</i> &gt; 1, as expected.' : 'A positive ΔG° gives <i>K</i> &lt; 1, as expected.') + '</p>',
          takeaway: '<i>K</i> = e<sup>−ΔG°/<i>RT</i></sup> with ΔG° in J/mol, <i>R</i> = 8.314 J/(mol·K) and <i>T</i> in kelvins; check that ΔG° &lt; 0 gives <i>K</i> &gt; 1.'
        }
      }
      // mode 'G': ΔG° from K
      var kx
      if (curated) kx = h.pick(GK_K)
      else {
        var ex = h.pick([-12, -9, -7, -5, -4, -3, -2, 2, 3, 4, 5, 6, 8, 10])
        kx = { eq: h.pick(['A(g) ⇌ 2 B(g)', 'A(g) + B(g) ⇌ C(g)', '2 X(g) ⇌ Y(g) + Z(g)', 'X(aq) + Y(aq) ⇌ Z(aq)']), K: h.step(1.1, 9.9, 0.1) * Math.pow(10, ex), sym: '<i>K</i>' }
      }
      var Kv = h.roundSig(kx.K, 2), lk = Math.log(Kv), Gk = -RT * lk / 1000, KS = kTxt(h, Kv)
      if (Math.abs(lk) < 1) return null
      function gl(v) { return h.sig(v, 3) + ' kJ/mol' }
      var pool2 = [
        { v: Gk * 1000, why: 'This is ΔG° in J/mol, ' + h.sig(Gk * 1000, 3) + ' J/mol, labeled as kJ/mol. With <i>R</i> = 8.314 J/(mol·K) the product −<i>RT</i> ln <i>K</i> is in joules and must be divided by 1000.' },
        { v: -RT * Math.log10(Kv) / 1000, why: 'This uses log <i>K</i> (' + h.fix(Math.log10(Kv), 2) + ') in place of ln <i>K</i> (' + h.fix(lk, 2) + '). The equation uses the natural logarithm, which is 2.303 times the base-10 logarithm.' },
        { v: -Gk, why: 'This drops the minus sign in ΔG° = −<i>RT</i> ln <i>K</i>. Because ln(' + KS + ') is ' + (lk < 0 ? 'negative' : 'positive') + ', ΔG° must be ' + (lk < 0 ? 'positive; a <i>K</i> below 1 always means ΔG° &gt; 0' : 'negative; a <i>K</i> above 1 always means ΔG° &lt; 0') + '.' },
        { v: -0.08206 * T * lk / 1000, why: 'This uses <i>R</i> = 0.08206 L·atm/(mol·K), the gas-law value. To get an energy, use <i>R</i> = 8.314 J/(mol·K); then −<i>RT</i> ln <i>K</i> is in J/mol and dividing by 1000 gives kJ/mol.' },
        { v: Gk * 2.303, why: 'This multiplies ln <i>K</i> by 2.303 again. The factor 2.303 converts a base-10 logarithm into a natural logarithm; ln <i>K</i> = ' + h.fix(lk, 2) + ' needs no conversion.' }
      ]
      if (tC !== null) pool2.push({ v: -R * tC * lk / 1000, why: 'This uses the Celsius temperature, ' + tC + ', for <i>T</i>. The equation needs kelvins, <i>T</i> = ' + tC + ' + 273 = ' + T + ' K.' })
      var wrong2 = apart(Gk, pool2, 0.06).map(function (w) { return { text: gl(w.v), v: w.v, why: w.why } })
      return {
        stem: '<p>' + E(kx.eq) + '</p><p>For the reaction represented by the equation, ' + kx.sym + ' = ' + KS + ' at ' + TS + '. What is ΔG° for the reaction at ' + TS + '?</p>',
        correct: { text: gl(Gk), v: Gk, why: 'ΔG° = −<i>RT</i> ln <i>K</i> = −(8.314 J/(mol·K))(' + T + ' K)(' + h.fix(lk, 2) + ') = ' + h.sig(Gk * 1000, 3) + ' J/mol, which is ' + gl(Gk) + '.' },
        wrong: wrong2,
        solution: '<p>Use ΔG° = −<i>RT</i> ln <i>K</i>, with the natural logarithm and <i>R</i> = 8.314 J/(mol·K), so that the result is in joules' + (tC !== null ? ' and <i>T</i> = ' + tC + ' + 273 = ' + T + ' K' : ' and <i>T</i> = ' + T + ' K') + '. ln(' + KS + ') = ' + h.fix(lk, 2) + '.</p><p>ΔG° = −(8.314)(' + T + ')(' + h.fix(lk, 2) + ') = ' + h.sig(Gk * 1000, 3) + ' J/mol = ' + gl(Gk) + '. ' + (lk < 0 ? '<i>K</i> &lt; 1, so ΔG° is positive, as expected.' : '<i>K</i> &gt; 1, so ΔG° is negative, as expected.') + '</p>',
        takeaway: 'ΔG° = −RT ln K gives joules when R = 8.314 J/(mol·K); use the natural log, kelvins, and divide by 1000 for kJ/mol.'
      }
    }
  })
  // ---- 9.9 E°cell and ΔG° = −nFE° ----
  // Standard reduction potentials from docs/AUTHOR_GUIDE.md section 10. ox / red: [coefficient, species] in the half-reaction.
  var HALF = [
    { id: 'Au', n: 3, E: 1.50, ox: [1, 'Au^3+(aq)'], red: [1, 'Au(s)'], metal: 'gold' },
    { id: 'Cl2', n: 2, E: 1.36, ox: [1, 'Cl2(g)'], red: [2, 'Cl^−(aq)'] },
    { id: 'Br2', n: 2, E: 1.07, ox: [1, 'Br2(l)'], red: [2, 'Br^−(aq)'] },
    { id: 'Ag', n: 1, E: 0.80, ox: [1, 'Ag^+(aq)'], red: [1, 'Ag(s)'], metal: 'silver' },
    { id: 'Fe3', n: 1, E: 0.77, ox: [1, 'Fe^3+(aq)'], red: [1, 'Fe^2+(aq)'] },
    { id: 'I2', n: 2, E: 0.54, ox: [1, 'I2(s)'], red: [2, 'I^−(aq)'] },
    { id: 'Cu', n: 2, E: 0.34, ox: [1, 'Cu^2+(aq)'], red: [1, 'Cu(s)'], metal: 'copper' },
    { id: 'Pb', n: 2, E: -0.13, ox: [1, 'Pb^2+(aq)'], red: [1, 'Pb(s)'], metal: 'lead' },
    { id: 'Ni', n: 2, E: -0.25, ox: [1, 'Ni^2+(aq)'], red: [1, 'Ni(s)'], metal: 'nickel' },
    { id: 'Cd', n: 2, E: -0.40, ox: [1, 'Cd^2+(aq)'], red: [1, 'Cd(s)'], metal: 'cadmium' },
    { id: 'Fe', n: 2, E: -0.44, ox: [1, 'Fe^2+(aq)'], red: [1, 'Fe(s)'], metal: 'iron' },
    { id: 'Cr', n: 3, E: -0.74, ox: [1, 'Cr^3+(aq)'], red: [1, 'Cr(s)'], metal: 'chromium' },
    { id: 'Zn', n: 2, E: -0.76, ox: [1, 'Zn^2+(aq)'], red: [1, 'Zn(s)'], metal: 'zinc' },
    { id: 'Al', n: 3, E: -1.66, ox: [1, 'Al^3+(aq)'], red: [1, 'Al(s)'], metal: 'aluminum' },
    { id: 'Mg', n: 2, E: -2.37, ox: [1, 'Mg^2+(aq)'], red: [1, 'Mg(s)'], metal: 'magnesium' }
  ]
  function gcd(a, b) { return b ? gcd(b, a % b) : a }
  function lcm(a, b) { return a * b / gcd(a, b) }
  function term(c, sp) { return (c > 1 ? c + ' ' : '') + E(sp) }
  function halfText(x) { return term(x.ox[0], x.ox[1]) + ' + ' + (x.n > 1 ? x.n + ' ' : '') + 'e<sup>−</sup> → ' + term(x.red[0], x.red[1]) }
  /** A galvanic cell from two half-reactions: cathode c (higher E°), anode a (a metal), the balanced equation and n. */
  function cellOf(c, a) {
    var L = lcm(c.n, a.n), fc = L / c.n, fa = L / a.n
    var eq = term(fa * a.red[0], a.red[1]) + ' + ' + term(fc * c.ox[0], c.ox[1]) + ' → ' + term(fa * a.ox[0], a.ox[1]) + ' + ' + term(fc * c.red[0], c.red[1])
    return { c: c, a: a, L: L, fc: fc, fa: fa, eq: eq, E: h2(c.E - a.E) }
  }
  function h2(x) { return Math.round(x * 100) / 100 }
  function pickCell(h, metalsOnly) {
    var an = h.pick(HALF.filter(function (x) { return x.metal })), cats = HALF.filter(function (x) {
      return x.E - an.E >= 0.15 && (!metalsOnly || x.metal) && !(x.id === 'Fe3' && an.id === 'Fe')
    })
    if (!cats.length) return null
    return cellOf(h.pick(cats), an)
  }
  /** Words for a standard half-cell. */
  function halfCell(x) {
    if (x.metal) return (/^[aeiou]/.test(x.metal) ? 'an ' : 'a ') + x.metal + ' electrode in 1.0 M ' + E(x.ox[1].replace('(aq)', ''))
    if (x.id === 'Cl2') return 'a platinum electrode in 1.0 M Cl<sup>−</sup> with Cl<sub>2</sub>(g) bubbled over it at 1.0 atm'
    if (x.id === 'Fe3') return 'a platinum electrode in a solution that is 1.0 M in both Fe<sup>3+</sup> and Fe<sup>2+</sup>'
    return 'a platinum electrode in 1.0 M ' + E(x.red[1].replace('(aq)', '')) + ' that also contains ' + E(x.ox[1])
  }
  function vTxt(v) { return Gen.util.fix(v, 2) + ' V' }
  function halfTable(h, cell) {
    var rows = h.shuffle([cell.c, cell.a])
    return { type: 'table', alt: 'Standard reduction potentials at 25 degrees Celsius: ' + rows.map(function (x) { return plainTxt(halfText(x)) + ', ' + plainTxt(sgn(x.E, 2)) + ' V' }).join('; ') + '.',
      headers: ['Half-reaction', 'E° (V)'], rows: rows.map(function (x) { return [halfText(x), sgn(x.E, 2)] }) }
  }

  Gen.define({
    id: 'u9-ecell', topic: '9.9', also: ['9.8'], skill: 'calc', difficulty: 2, title: 'E°cell from standard reduction potentials, ΔG° = −nFE°, and which metal is oxidized',
    make: function (h) {
      var mode = h.pick(['E', 'E', 'G', 'G', 'ox']), cell = pickCell(h, mode === 'ox')
      if (!cell) return null
      var c = cell.c, a = cell.a, Ec = c.E, Ea = a.E, Ecell = cell.E, L = cell.L
      var table = halfTable(h, cell), EcS = sgn(Ec, 2) + ' V', EaS = sgn(Ea, 2) + ' V'
      var sub = '<i>E</i>°<sub>cell</sub> = <i>E</i>°<sub>cathode</sub> − <i>E</i>°<sub>anode</sub> = (' + EcS + ') − (' + EaS + ') = ' + vTxt(Ecell)
      var intro = '<p>A galvanic cell is built from ' + h.shuffle([halfCell(c), halfCell(a)]).join(' and ') + ', connected by a salt bridge. The standard reduction potentials of the two half-reactions at 25°C are given in the table below.</p>'
      if (mode === 'ox') {
        var Ma = E(a.red[1]), Mc = E(c.red[1]), Ia = E(a.ox[1]), Ic = E(c.ox[1])
        var cmp = Ea < 0 && Ec < 0 ? 'more negative' : 'lower'
        return {
          difficulty: 1,
          stem: intro, figures: [table],
          ask: '<p>Which species is oxidized when the cell operates, and why?</p>',
          correct: { text: Ma + ', because its half-reaction has the ' + cmp + ' reduction potential', why: 'The half-reaction with the lower E° (' + EaS + ') runs in reverse as the oxidation, ' + Ma + ' → ' + Ia + ' + ' + a.n + ' e<sup>−</sup>, so ' + Ma + ' is oxidized at the anode.' },
          wrong: [
            { text: Mc + ', because its half-reaction has the higher reduction potential', why: 'A higher reduction potential (' + EcS + ') means ' + Ic + ' is more easily <i>reduced</i>, so that half-reaction runs forward at the cathode and ' + Mc + ' is formed, not consumed.' },
            { text: Ic + ', because its half-reaction has the higher reduction potential', why: Ic + ' has the higher reduction potential, so it is the species that gains electrons: it is reduced at the cathode, not oxidized.' },
            { text: Ia + ', because its half-reaction has the ' + cmp + ' reduction potential', why: Ia + ' is the product of the oxidation, not the species oxidized. In the reverse of its half-reaction, the metal ' + Ma + ' loses electrons and becomes ' + Ia + '.' }
          ],
          solution: '<p>In a galvanic cell the half-reaction with the higher reduction potential runs as written (reduction at the cathode), and the one with the lower reduction potential runs in reverse (oxidation at the anode).</p><p>' + EcS + ' for ' + Ic + '/' + Mc + ' is higher than ' + EaS + ' for ' + Ia + '/' + Ma + ', so ' + Ic + ' is reduced and ' + Ma + ' is oxidized: ' + cell.eq + ', with ' + sub + ' &gt; 0.</p>',
          takeaway: 'The half-reaction with the higher E° is the reduction (cathode); the one with the lower E° runs backward as the oxidation (anode).'
        }
      }
      var bal = '<p>The balanced equation for the cell reaction is ' + cell.eq + '.</p>'
      var Ecoef = h2(cell.fc * Ec - cell.fa * Ea)
      if (mode === 'E') {
        var pool = [
          { v: Ec + Ea, why: 'This adds the two reduction potentials as they are listed, (' + EcS + ') + (' + EaS + '). The anode half-reaction runs in reverse, so its potential is subtracted: ' + sub + '.' },
          { v: Ea - Ec, why: 'This subtracts in the wrong order, anode minus cathode. A galvanic cell has a positive potential: ' + sub + '.' },
          { v: Ec, why: 'This takes the reduction potential of the cathode alone as the cell potential. The anode potential must also be included: ' + sub + '.' }
        ]
        if (cell.fc !== 1 || cell.fa !== 1) pool.push({ v: Ecoef, why: 'This multiplies each E° by the factor used to balance the electrons, ' + (cell.fc !== 1 ? cell.fc + '(' + EcS + ')' : '(' + EcS + ')') + ' − ' + (cell.fa !== 1 ? cell.fa + '(' + EaS + ')' : '(' + EaS + ')') + '. A potential is energy per coulomb and does not depend on how many times a half-reaction occurs.' })
        if (L > 1) pool.push({ v: L * Ecell, why: 'This multiplies the cell potential by the number of electrons transferred, ' + L + '. A potential does not scale with the amount of reaction; only ΔG° = −<i>nFE</i>° does.' })
        var wrong = apart(Ecell, pool, 0.02, 0.025).map(function (w) { return { text: vTxt(w.v), v: w.v, why: w.why } })
        return {
          stem: intro, figures: [table],
          ask: bal + '<p>What is the standard cell potential, <i>E</i>°<sub>cell</sub>?</p>',
          correct: { text: vTxt(Ecell), v: Ecell, why: 'The anode reduction potential is subtracted from the cathode reduction potential, with no coefficients: ' + sub + '.' },
          wrong: wrong,
          solution: '<p>The half-reaction with the higher E° is the reduction at the cathode: ' + halfText(c) + ' (' + EcS + '). The other runs in reverse at the anode: ' + E(a.red[1]) + ' → ' + E(a.ox[1]) + ' + ' + (a.n > 1 ? a.n + ' ' : '') + 'e<sup>−</sup>.</p><p>' + sub + '. The potentials are not multiplied by the coefficients used to balance the electrons, because E° is an intensive property.</p>',
          takeaway: 'E°cell = E°cathode − E°anode, using the reduction potentials exactly as tabulated and never multiplying them by coefficients.'.replace('E°cell', '<i>E</i>°<sub>cell</sub>').replace('E°cathode', '<i>E</i>°<sub>cathode</sub>').replace('E°anode', '<i>E</i>°<sub>anode</sub>')
        }
      }
      // mode 'G'
      var F = 96485, G = -L * F * Ecell / 1000
      function gl(v) { return h.sig(v, 3) + ' kJ/mol' }
      var pool2 = [
        { v: G * 1000, why: 'This is ΔG° in joules per mole, ' + h.sig(G * 1000, 3) + ' J/mol, labeled as kJ/mol. With F in C/mol e<sup>−</sup> and E° in V (J/C), −<i>nFE</i>° comes out in joules and must be divided by 1000.' },
        { v: -G, why: 'This leaves out the minus sign in ΔG° = −<i>nFE</i>°. A positive cell potential means the reaction is thermodynamically favored, so ΔG° must be negative.' },
        { v: -(c.n + a.n) * F * Ecell / 1000, why: 'This uses <i>n</i> = ' + c.n + ' + ' + a.n + ' = ' + (c.n + a.n) + ', the sum of the electrons in the two half-reactions as written. <i>n</i> counts the electrons transferred in the balanced equation: ' + L + ' are lost at the anode and the same ' + L + ' gained at the cathode.' },
        { v: -L * F * (Ec + Ea) / 1000, why: 'This uses the sum of the two reduction potentials, (' + EcS + ') + (' + EaS + '), as E°. The anode potential is subtracted: ' + sub + '.' }
      ]
      var nOne = c.n !== L ? c.n : a.n !== L ? a.n : 1
      pool2.push({ v: -nOne * F * Ecell / 1000, why: nOne === 1 && c.n === L && a.n === L ? 'This uses <i>n</i> = 1, as if one electron were transferred. In the balanced equation ' + L + ' electrons move from the anode to the cathode, so <i>n</i> = ' + L + '.' : 'This uses <i>n</i> = ' + nOne + ', the electrons in only one half-reaction as written. After the electrons are balanced, ' + L + ' electrons are transferred, so <i>n</i> = ' + L + '.' })
      if (Ecoef !== Ecell) pool2.push({ v: -L * F * Ecoef / 1000, why: 'This multiplies each E° by its balancing coefficient, giving E° = ' + vTxt(Ecoef) + '. Potentials are not multiplied by coefficients; E°<sub>cell</sub> = ' + vTxt(Ecell) + '.' })
      var wrong2 = apart(G, pool2, 0.04).map(function (w) { return { text: gl(w.v), v: w.v, why: w.why } })
      return {
        stem: intro, figures: [table],
        ask: bal + '<p>What is ΔG° for the cell reaction as written? (<i>F</i> = 96,485 C/mol e<sup>−</sup>)</p>',
        correct: { text: gl(G), v: G, why: 'With E°<sub>cell</sub> = ' + vTxt(Ecell) + ' and <i>n</i> = ' + L + ' mol e<sup>−</sup>, ΔG° = −(' + L + ')(96,485)(' + h.fix(Ecell, 2) + ') = ' + h.sig(G * 1000, 3) + ' J/mol = ' + gl(G) + '.' },
        wrong: wrong2,
        solution: '<p>First the cell potential: ' + sub + '. In the balanced equation ' + L + ' electrons are transferred (' + (cell.fa > 1 ? cell.fa + ' × ' : '') + a.n + ' lost at the anode, ' + (cell.fc > 1 ? cell.fc + ' × ' : '') + c.n + ' gained at the cathode), so <i>n</i> = ' + L + '.</p><p>ΔG° = −<i>nFE</i>° = −(' + L + ' mol e<sup>−</sup>)(96,485 C/mol e<sup>−</sup>)(' + h.fix(Ecell, 2) + ' J/C) = ' + h.sig(G * 1000, 3) + ' J/mol = ' + gl(G) + '. ΔG° is negative because the galvanic cell reaction is thermodynamically favored.</p>',
        takeaway: 'ΔG° = −nFE° uses n from the balanced overall equation and gives joules; divide by 1000 for kJ, and a positive E° always means a negative ΔG°.'
      }
    }
  })
  // ---- 9.11 Faraday's law ----
  // Plating baths (aqueous) and molten-salt production. salt: the compound in the cell, for the "molar mass of the salt" mistake.
  var FAR = [
    { sym: 'Ag', n: 1, salt: 'AgNO3', name: 'silver' }, { sym: 'Cu', n: 2, salt: 'CuSO4', name: 'copper' },
    { sym: 'Ni', n: 2, salt: 'NiSO4', name: 'nickel' }, { sym: 'Zn', n: 2, salt: 'ZnSO4', name: 'zinc' },
    { sym: 'Cr', n: 3, salt: 'CrCl3', name: 'chromium' }, { sym: 'Au', n: 3, salt: 'AuCl3', name: 'gold' },
    { sym: 'Sn', n: 2, salt: 'SnSO4', name: 'tin' }, { sym: 'Cd', n: 2, salt: 'CdSO4', name: 'cadmium' },
    { sym: 'Al', n: 3, salt: 'Al2O3', name: 'aluminum', molten: 'aluminum oxide, Al<sub>2</sub>O<sub>3</sub>, dissolved in molten cryolite' },
    { sym: 'Na', n: 1, salt: 'NaCl', name: 'sodium', molten: 'molten sodium chloride, NaCl' },
    { sym: 'Mg', n: 2, salt: 'MgCl2', name: 'magnesium', molten: 'molten magnesium chloride, MgCl<sub>2</sub>' },
    { sym: 'Li', n: 1, salt: 'LiCl', name: 'lithium', molten: 'molten lithium chloride, LiCl' }
  ]
  var OBJ = ['a steel key', 'a brass medal', 'a copper wire', 'a steel bolt', 'a metal spoon', 'an iron plate']

  Gen.define({
    id: 'u9-faraday', topic: '9.11', skill: 'calc', difficulty: 2, conv: true, title: 'Electrolysis and electroplating: mass deposited, time needed, or current needed (Faraday’s law)',
    make: function (h) {
      var m = h.pick(FAR), mode = h.pick(['mass', 'mass', 'time', 'current']), F = 96485, n = m.n
      var M = h.mass(m.sym), Ms = h.mm(m.salt), MS = h.fix(M, 2), MSS = h.fix(Ms, 2), sym = m.sym, ion = E(m.sym + '^' + (n > 1 ? n : '') + '+'), salt = E(m.salt)
      var half = ion + (m.molten ? '' : '(aq)') + ' + ' + (n > 1 ? n + ' ' : '') + 'e<sup>−</sup> → ' + sym + (m.molten ? '(l)' : '(s)')
      var inH = h.chance(0.4), tv = inH ? h.step(0.50, 4.00, 0.25) : h.step(10, 150, 5), ts = inH ? tv * 3600 : tv * 60
      var I = h.step(0.50, 8.00, 0.25), IS = h.sig(I, 3) + ' A', TV = inH ? h.sig(tv, 3) + ' hours' : h.fix(tv, 1) + ' minutes'
      var tconv = inH ? TV + ' × 3600 s/h = ' + h.sig(ts, 3) + ' s' : TV + ' × 60 s/min = ' + h.sig(ts, 3) + ' s'
      var where = m.molten ? 'during the electrolysis of ' + m.molten : 'from a solution of ' + salt + '(aq)'
      var FS = '(<i>F</i> = 96,485 C/mol e<sup>−</sup>)'
      function intro(what) { return m.molten ? cap(m.name) + ' metal is produced at the cathode ' + where + '. ' + what : cap(h.pick(OBJ)) + ' is electroplated with ' + m.name + ' ' + where + '. ' + what }
      function g(v) { return h.sig(v, 3) + ' g' }
      if (mode === 'mass') {
        var q = I * ts, mole = q / F, molM = mole / n, mass = molM * M
        var pool = [
          { v: mass / (inH ? 3600 : 60), why: 'This uses the time in ' + (inH ? 'hours' : 'minutes') + ', ' + h.sig(tv, 3) + ', as if it were in seconds. One ampere is one coulomb per second, so <i>q</i> = <i>It</i> needs ' + tconv + '.' },
          { v: mass * Ms / M, why: 'This uses the molar mass of ' + salt + ', ' + MSS + ' g/mol, instead of the molar mass of ' + sym + ', ' + MS + ' g/mol. Only the metal is deposited at the cathode, so the moles of ' + sym + ' are converted with ' + MS + ' g/mol.' },
          { v: q / n * M, why: 'This skips the Faraday constant and treats ' + h.sig(q, 3) + ' C as if it were ' + h.sig(q, 3) + ' mol of electrons. Coulombs become moles of electrons only after dividing by 96,485 C/mol e<sup>−</sup>: ' + h.sig(mole, 3) + ' mol e<sup>−</sup>.' },
          { v: molM / M, why: 'This divides the moles of ' + sym + ' by the molar mass instead of multiplying: mass = ' + h.sig(molM, 3) + ' mol × ' + MS + ' g/mol, not ' + h.sig(molM, 3) + ' mol ÷ ' + MS + ' g/mol.' }
        ]
        if (n > 1) {
          pool.push({ v: mass * n, why: 'This treats each mole of electrons as depositing one mole of ' + sym + '. Each ' + ion + ' ion needs ' + n + ' electrons (' + half + '), so mol ' + sym + ' = ' + h.sig(mole, 3) + ' mol e<sup>−</sup> ÷ ' + n + ' = ' + h.sig(molM, 3) + ' mol.' })
          pool.push({ v: mass * n * n, why: 'This multiplies the moles of electrons by ' + n + ' instead of dividing. Every ' + sym + ' atom takes ' + n + ' electrons, so there are fewer moles of ' + sym + ' than moles of electrons: ' + h.sig(mole, 3) + ' ÷ ' + n + ' = ' + h.sig(molM, 3) + ' mol.' })
        }
        if (inH) pool.push({ v: mass / 60, why: 'This converts hours only to minutes, ' + TV + ' × 60 = ' + h.sig(tv * 60, 3) + ' min, and uses that number as seconds. The charge in coulombs needs the time in seconds: ' + tconv + '.' })
        else {
          pool.push({ v: mass * 60, why: 'This multiplies the minutes by 3600 s, the number of seconds in an hour. Each minute is 60 s, so ' + tconv + '.' })
          pool.push({ v: mass / 3600, why: 'This divides the minutes by 60, which converts them to hours (' + h.sig(tv / 60, 3) + ' h), and then uses that number as seconds. Minutes are converted to seconds by multiplying: ' + tconv + '.' })
        }
        var wrong = apart(mass, pool, 0.04).map(function (w) { return { text: g(w.v), v: w.v, why: w.why } })
        return {
          stem: '<p>' + intro('A constant current of ' + IS + ' is passed through the cell for ' + TV + '. What mass of ' + sym + ' is ' + (m.molten ? 'produced' : 'deposited') + '? ' + FS) + '</p>',
          correct: { text: g(mass), v: mass, why: h.sig(q, 3) + ' C ÷ 96,485 C/mol e<sup>−</sup> = ' + h.sig(mole, 3) + ' mol e<sup>−</sup>; dividing by ' + n + ' e<sup>−</sup> per ' + ion + ' gives ' + h.sig(molM, 3) + ' mol ' + sym + ', which has a mass of ' + g(mass) + '.' },
          wrong: wrong,
          solution: '<p>Charge: ' + tconv + ', so <i>q</i> = <i>It</i> = (' + IS + ')(' + h.sig(ts, 3) + ' s) = ' + h.sig(q, 3) + ' C. Moles of electrons: ' + h.sig(q, 3) + ' C ÷ 96,485 C/mol e<sup>−</sup> = ' + h.sig(mole, 3) + ' mol e<sup>−</sup>.</p><p>Half-reaction at the cathode: ' + half + ', so mol ' + sym + ' = ' + h.sig(mole, 3) + ' ÷ ' + n + ' = ' + h.sig(molM, 3) + ' mol. Mass = ' + h.sig(molM, 3) + ' mol × ' + MS + ' g/mol = ' + g(mass) + '.</p>',
          takeaway: 'Coulombs (It, with t in seconds) → moles of electrons (÷ F) → moles of metal (÷ electrons per ion) → grams (× molar mass).'
        }
      }
      // time or current: the mass is given, from a realistic run (rounded to three significant figures)
      // The hidden run uses an untidy time (time mode) or current (current mode), so the key is not a suspiciously round number.
      var massG = h.roundSig((mode === 'time' ? I * h.int(400, 20000) : h.step(0.30, 9.00, 0.01) * ts) / F / n * M, 3), mole2 = massG / M * n, q2 = mole2 * F, MG = h.sig(massG, 3) + ' g'
      var step1 = MG + ' ÷ ' + MS + ' g/mol = ' + h.sig(massG / M, 3) + ' mol ' + sym + ', and ' + h.sig(massG / M, 3) + ' mol × ' + n + ' mol e<sup>−</sup>/mol = ' + h.sig(mole2, 3) + ' mol e<sup>−</sup>'
      if (mode === 'time') {
        var tS = q2 / I, U = tS >= 6000 ? 'h' : 'min', div = U === 'h' ? 3600 : 60, tA = tS / div, UN = U === 'h' ? 'hours' : 'minutes'
        function tt(v) { return h.sig(v, 3) + ' ' + UN }
        var pool2 = [
          { v: tS, why: 'This is the time in seconds, ' + h.sig(tS, 3) + ' s. The question asks for ' + UN + ', so divide by ' + div + ' s per ' + (U === 'h' ? 'hour' : 'minute') + '.' },
          { v: tA * M / Ms, why: 'This uses the molar mass of ' + salt + ', ' + MSS + ' g/mol, instead of the molar mass of ' + sym + ', ' + MS + ' g/mol. Only the metal is deposited, so ' + MG + ' corresponds to ' + h.sig(massG / M, 3) + ' mol ' + sym + '.' }
        ]
        pool2.push({ v: tA * M * M, why: 'This multiplies the mass by the molar mass instead of dividing, ' + MG + ' × ' + MS + ' g/mol, which is not a number of moles. Moles of ' + sym + ' = ' + MG + ' ÷ ' + MS + ' g/mol = ' + h.sig(massG / M, 3) + ' mol.' })
        if (U === 'min') pool2.push({ v: tS / 3600, why: 'This divides the seconds by 3600, which gives hours, and labels the result in minutes. Each minute is 60 s: ' + h.sig(tS, 3) + ' s ÷ 60 = ' + tt(tA) + '.' })
        else pool2.push({ v: tS / 60, why: 'This divides the seconds by 60, which gives minutes, not hours. An hour is 3600 s: ' + h.sig(tS, 3) + ' s ÷ 3600 = ' + tt(tA) + '.' })
        if (n > 1) {
          pool2.push({ v: tA / n, why: 'This treats one mole of electrons as depositing one mole of ' + sym + '. Each ' + ion + ' needs ' + n + ' electrons, so the charge required is ' + n + ' times the moles of ' + sym + ' times F.' })
          pool2.push({ v: tA / (n * n), why: 'This divides the moles of ' + sym + ' by ' + n + ' instead of multiplying. Each atom deposited takes ' + n + ' electrons, so mol e<sup>−</sup> = ' + n + ' × mol ' + sym + ' = ' + h.sig(mole2, 3) + ' mol.' })
        }
        var wrong2 = apart(tA, pool2, 0.04).map(function (w) { return { text: tt(w.v), v: w.v, why: w.why } })
        return {
          stem: '<p>' + intro('How long must a constant current of ' + IS + ' be passed through the cell to ' + (m.molten ? 'produce ' : 'deposit ') + MG + ' of ' + sym + '? ' + FS) + '</p>',
          correct: { text: tt(tA), v: tA, why: 'The ' + h.sig(mole2, 3) + ' mol e<sup>−</sup> needed carry ' + h.sig(q2, 3) + ' C; at ' + IS + ' this takes ' + h.sig(tS, 3) + ' s, which is ' + tt(tA) + '.' },
          wrong: wrong2,
          solution: '<p>Electrons needed (' + half + '): ' + step1 + '.</p><p>Charge: ' + h.sig(mole2, 3) + ' mol e<sup>−</sup> × 96,485 C/mol e<sup>−</sup> = ' + h.sig(q2, 3) + ' C. Time: <i>t</i> = <i>q</i>/<i>I</i> = ' + h.sig(q2, 3) + ' C ÷ ' + IS + ' = ' + h.sig(tS, 3) + ' s = ' + tt(tA) + '.</p>',
          takeaway: 'Work backward from grams to moles of metal to moles of electrons (× electrons per ion) to coulombs (× F), then t = q/I in seconds.'
        }
      }
      // mode 'current'
      var Ic = q2 / ts
      function amp(v) { return h.sig(v, 3) + ' A' }
      var pool3 = [
        { v: Ic * (inH ? 3600 : 60), why: 'This divides the charge by the time in ' + (inH ? 'hours' : 'minutes') + ', ' + h.sig(tv, 3) + ', as if it were in seconds. An ampere is a coulomb per second, so ' + tconv + '.' },
        { v: Ic * M / Ms, why: 'This uses the molar mass of ' + salt + ', ' + MSS + ' g/mol, instead of the molar mass of ' + sym + ', ' + MS + ' g/mol. Only the metal is deposited, so ' + MG + ' corresponds to ' + h.sig(massG / M, 3) + ' mol ' + sym + '.' },
        { v: mole2 / ts, why: 'This divides the moles of electrons, ' + h.sig(mole2, 3) + ' mol, by the time without converting them to coulombs. The charge is ' + h.sig(mole2, 3) + ' mol × 96,485 C/mol = ' + h.sig(q2, 3) + ' C.' }
      ]
      pool3.push({ v: Ic * M * M, why: 'This multiplies the mass by the molar mass instead of dividing, ' + MG + ' × ' + MS + ' g/mol, which is not a number of moles. Moles of ' + sym + ' = ' + MG + ' ÷ ' + MS + ' g/mol = ' + h.sig(massG / M, 3) + ' mol.' })
      if (inH) pool3.push({ v: Ic * 60, why: 'This converts hours only to minutes, ' + TV + ' × 60 = ' + h.sig(tv * 60, 3) + ' min, and divides by that number. An ampere is a coulomb per second: ' + tconv + '.' })
      else pool3.push({ v: Ic / 60, why: 'This multiplies the minutes by 3600 s, the number of seconds in an hour. Each minute is 60 s, so ' + tconv + '.' })
      if (n > 1) {
        pool3.push({ v: Ic / n, why: 'This treats one mole of electrons as depositing one mole of ' + sym + '. Each ' + ion + ' needs ' + n + ' electrons, so mol e<sup>−</sup> = ' + n + ' × ' + h.sig(massG / M, 3) + ' = ' + h.sig(mole2, 3) + ' mol.' })
        pool3.push({ v: Ic / (n * n), why: 'This divides the moles of ' + sym + ' by ' + n + ' instead of multiplying. Each atom deposited takes ' + n + ' electrons, so mol e<sup>−</sup> = ' + n + ' × mol ' + sym + ' = ' + h.sig(mole2, 3) + ' mol.' })
      }
      var wrong3 = apart(Ic, pool3, 0.04).map(function (w) { return { text: amp(w.v), v: w.v, why: w.why } })
      return {
        stem: '<p>' + intro('What constant current is needed to ' + (m.molten ? 'produce ' : 'deposit ') + MG + ' of ' + sym + ' in ' + TV + '? ' + FS) + '</p>',
        correct: { text: amp(Ic), v: Ic, why: 'The ' + h.sig(mole2, 3) + ' mol e<sup>−</sup> needed carry ' + h.sig(q2, 3) + ' C, and delivering that charge in ' + h.sig(ts, 3) + ' s requires ' + amp(Ic) + '.' },
        wrong: wrong3,
        solution: '<p>Electrons needed (' + half + '): ' + step1 + '. Charge: ' + h.sig(mole2, 3) + ' mol e<sup>−</sup> × 96,485 C/mol e<sup>−</sup> = ' + h.sig(q2, 3) + ' C.</p><p>Time in seconds: ' + tconv + '. Current: <i>I</i> = <i>q</i>/<i>t</i> = ' + h.sig(q2, 3) + ' C ÷ ' + h.sig(ts, 3) + ' s = ' + amp(Ic) + '.</p>',
        takeaway: 'Find the coulombs needed (moles of metal × electrons per ion × F), then divide by the time in seconds to get amperes.'
      }
    }
  })
  // ---- 9.3 favorability from the signs of ΔH° and ΔS° ----
  // Outcomes: all (ΔH° < 0, ΔS° > 0), never (ΔH° > 0, ΔS° < 0), high (both > 0), low (both < 0).
  var FAV_TEXT = { all: 'At all temperatures', never: 'At no temperature', high: 'Only at high temperatures', low: 'Only at low temperatures', cat: 'Only when a catalyst is present' }
  function outcome(sH, sS) { return sH < 0 ? (sS > 0 ? 'all' : 'low') : (sS > 0 ? 'high' : 'never') }
  // Why each wrong outcome is wrong when the signs are known: FAV_WHY[correct][wrong].
  var FAV_WHY = {
    high: {
      low: 'This reverses the temperature dependence. With ΔS° &gt; 0, −<i>T</i>ΔS° is negative and grows with <i>T</i>, so it outweighs the positive ΔH° only at high <i>T</i>.',
      all: 'This looks only at the positive ΔS°. The positive ΔH° opposes the change, so at low temperatures, where <i>T</i>ΔS° is small, ΔG° = ΔH° − <i>T</i>ΔS° is positive.',
      never: 'This looks only at the positive ΔH°. An endothermic process is still favored when <i>T</i>ΔS° is larger than ΔH°, which happens at high temperatures.'
    },
    low: {
      high: 'This reverses the temperature dependence. With ΔS° &lt; 0, −<i>T</i>ΔS° is positive and grows with <i>T</i>, so ΔG° stays negative only at low <i>T</i>, where ΔH° dominates.',
      all: 'This looks only at the negative ΔH°. Because ΔS° &lt; 0, the term −<i>T</i>ΔS° is positive, and at high temperatures it is larger than |ΔH°|, which makes ΔG° positive.',
      never: 'This looks only at the negative ΔS°. At low temperatures −<i>T</i>ΔS° is small, so the negative ΔH° makes ΔG° = ΔH° − <i>T</i>ΔS° negative.'
    },
    all: {
      high: 'This assumes a positive ΔS° always needs a high temperature. That holds only when ΔH° &gt; 0; here ΔH° and −<i>T</i>ΔS° are both negative, so ΔG° &lt; 0 at every temperature.',
      low: 'This assumes an exothermic process is favored only at low temperatures. That is true only when ΔS° is negative; here −<i>T</i>ΔS° is negative, so raising <i>T</i> makes ΔG° even more negative.',
      never: 'This reverses the meaning of the signs. Releasing energy (ΔH° &lt; 0) and increasing entropy (ΔS° &gt; 0) both favor a process, so ΔG° &lt; 0 at every temperature.'
    },
    never: {
      all: 'This reverses the meaning of the signs. Absorbing energy (ΔH° &gt; 0) and decreasing entropy (ΔS° &lt; 0) both oppose a process, so ΔG° &gt; 0 at every temperature.',
      high: 'This assumes heating always helps an endothermic process. With ΔS° &lt; 0, raising <i>T</i> makes −<i>T</i>ΔS° more positive, so ΔG° only gets larger.',
      low: 'This assumes cooling helps. At low temperatures ΔG° approaches the positive ΔH°, and with ΔS° &lt; 0 there is no temperature at which ΔG° &lt; 0.'
    }
  }
  var FAV_PHRASE = { all: 'is favored at all temperatures', never: 'is not favored at any temperature', high: 'is favored only at high temperatures', low: 'is favored only at low temperatures' }
  var CAT_WHY = 'This confuses thermodynamic favorability with rate. A catalyst lowers the activation energy and speeds up both directions, but it does not change ΔH°, ΔS° or ΔG°, so it cannot make a process favored.'
  // Processes whose ΔS° sign follows from the moles of gas or the phases. H: ΔH° in kJ/mol; s: sign of ΔS°; r: the reason.
  var FAV_RX = [
    { eq: '2 H2O2(l) → 2 H2O(l) + O2(g)', H: -196.0, s: 1, r: 'a gas forms from liquids' },
    { eq: 'N2(g) + 3 H2(g) → 2 NH3(g)', H: -91.8, s: -1, r: '4 mol of gas become 2 mol of gas' },
    { eq: 'CaCO3(s) → CaO(s) + CO2(g)', H: 178.3, s: 1, r: 'a gas forms from a solid' },
    { eq: 'H2O(l) → H2O(g)', H: 44.0, s: 1, r: 'a liquid becomes a gas' },
    { eq: 'H2O(l) → H2O(s)', H: -6.01, s: -1, r: 'a liquid becomes a more ordered solid' },
    { eq: '2 NO2(g) → N2O4(g)', H: -57.2, s: -1, r: '2 mol of gas become 1 mol of gas' },
    { eq: 'N2O4(g) → 2 NO2(g)', H: 57.2, s: 1, r: '1 mol of gas becomes 2 mol of gas' },
    { eq: '3 O2(g) → 2 O3(g)', H: 285.4, s: -1, r: '3 mol of gas become 2 mol of gas' },
    { eq: 'N2(g) + 2 O2(g) → 2 NO2(g)', H: 66.4, s: -1, r: '3 mol of gas become 2 mol of gas' },
    { eq: '2 SO2(g) + O2(g) → 2 SO3(g)', H: -197.8, s: -1, r: '3 mol of gas become 2 mol of gas' },
    { eq: 'PCl5(g) → PCl3(g) + Cl2(g)', H: 87.9, s: 1, r: '1 mol of gas becomes 2 mol of gas' },
    { eq: '2 NH3(g) → N2(g) + 3 H2(g)', H: 91.8, s: 1, r: '2 mol of gas become 4 mol of gas' },
    { eq: 'NH4NO3(s) → NH4^+(aq) + NO3^−(aq)', H: 25.7, s: 1, r: 'an ordered solid breaks up into ions dispersed in solution' },
    { eq: 'C3H8(g) + 5 O2(g) → 3 CO2(g) + 4 H2O(g)', H: -2043.9, s: 1, r: '6 mol of gas become 7 mol of gas' },
    { eq: '2 H2(g) + O2(g) → 2 H2O(l)', H: -571.6, s: -1, r: '3 mol of gas become a liquid' },
    { eq: '2 Mg(s) + O2(g) → 2 MgO(s)', H: -1203.2, s: -1, r: 'a gas is consumed and only a solid forms' },
    { eq: 'CO2(s) → CO2(g)', H: 25.2, s: 1, r: 'a solid becomes a gas' },
    { eq: '2 N2O(g) → 2 N2(g) + O2(g)', H: -163.2, s: 1, r: '2 mol of gas become 3 mol of gas' },
    { eq: '2 O3(g) → 3 O2(g)', H: -285.4, s: 1, r: '2 mol of gas become 3 mol of gas' },
    { eq: '2 H2O(l) + O2(g) → 2 H2O2(l)', H: 196.0, s: -1, r: 'a gas is consumed and only liquids form' },
    { eq: 'I2(s) → I2(g)', H: 62.4, s: 1, r: 'a solid becomes a gas' },
    { eq: 'H2O(g) → H2O(l)', H: -44.0, s: -1, r: 'a gas becomes a liquid' }
  ]
  var FAV_CTX = ['a certain chemical reaction', 'a reaction carried out in aqueous solution', 'a gas-phase reaction', 'a proposed industrial process', 'the reaction of two compounds, X and Y', 'the decomposition of a compound Z']

  Gen.define({
    id: 'u9-favorability', topic: '9.3', also: ['9.1', '9.4'], skill: 'concept', difficulty: 1, title: 'When is a process favored? Signs of ΔH° and ΔS° (given or predicted) and the four cases',
    make: function (h) {
      var predict = h.chance(0.5), sH, sS, stem, rx
      if (predict) {
        rx = h.pick(FAV_RX); sH = rx.H > 0 ? 1 : -1; sS = rx.s
        stem = '<p>' + E(rx.eq) + '</p><p>For the process represented by the equation, ΔH° = ' + sgn(rx.H, Math.abs(rx.H) < 10 ? 2 : 1) + ' kJ/mol. Assume that ΔH° and ΔS° do not change with temperature. Under which conditions is the process thermodynamically favored?</p>'
      } else {
        sH = h.pick([1, -1]); sS = h.pick([1, -1])
        var ctx = h.pick(FAV_CTX), withVals = h.chance(0.5)
        var hv = h.step(15, 250, 0.5) * sH, sv = h.step(20, 250, 1) * sS
        var signs = withVals ? 'ΔH° = ' + sgn(hv, 1) + ' kJ/mol and ΔS° = ' + sgn(sv, 0) + ' ' + JMK : 'ΔH° ' + (sH > 0 ? '&gt;' : '&lt;') + ' 0 and ΔS° ' + (sS > 0 ? '&gt;' : '&lt;') + ' 0'
        stem = '<p>For ' + ctx + ', ' + signs + '. Assume that ΔH° and ΔS° do not change with temperature. Under which conditions is the process thermodynamically favored?</p>'
      }
      var right = outcome(sH, sS), hWord = sH > 0 ? 'positive' : 'negative', sWord = sS > 0 ? 'positive' : 'negative'
      var sReason = predict ? 'ΔS° is ' + sWord + ' because ' + rx.r + '. ' : ''
      var wrong = ['all', 'never', 'high', 'low'].filter(function (o) { return o !== right }).map(function (o) {
        var why = FAV_WHY[right][o]
        if (predict && o === outcome(sH, -sS)) why = 'This would be right if ΔS° were ' + (sS > 0 ? 'negative' : 'positive') + ', but ' + rx.r + ', so ΔS° is ' + sWord + '. With ΔH° ' + hWord + ' and ΔS° ' + sWord + ', the process ' + FAV_PHRASE[right] + '.'
        else if (predict) why = sReason + why
        return { text: FAV_TEXT[o], why: why }
      })
      wrong.push({ text: FAV_TEXT.cat, why: CAT_WHY })
      var rule = {
        all: 'Both terms are negative (ΔH° &lt; 0 and −<i>T</i>ΔS° &lt; 0), so ΔG° &lt; 0 at every temperature.',
        never: 'Both terms are positive (ΔH° &gt; 0 and −<i>T</i>ΔS° &gt; 0), so ΔG° &gt; 0 at every temperature.',
        high: 'ΔH° &gt; 0 opposes the process and −<i>T</i>ΔS° &lt; 0 favors it; the entropy term wins only when <i>T</i> is large enough that <i>T</i>ΔS° &gt; ΔH°.',
        low: 'ΔH° &lt; 0 favors the process and −<i>T</i>ΔS° &gt; 0 opposes it; the enthalpy term wins only when <i>T</i> is small enough that |<i>T</i>ΔS°| &lt; |ΔH°|.'
      }[right]
      var short = {
        all: 'both ΔH° and −<i>T</i>ΔS° are negative, so ΔG° &lt; 0 at every temperature.',
        never: 'both ΔH° and −<i>T</i>ΔS° are positive, so ΔG° &gt; 0 at every temperature.',
        high: 'ΔG° = ΔH° − <i>T</i>ΔS° becomes negative only when <i>T</i> is high enough that <i>T</i>ΔS° &gt; ΔH°.',
        low: 'ΔG° = ΔH° − <i>T</i>ΔS° stays negative only while <i>T</i> is low enough that |<i>T</i>ΔS°| &lt; |ΔH°|.'
      }[right]
      return {
        stem: stem,
        correct: { text: FAV_TEXT[right], why: (predict ? 'ΔS° is ' + sWord + ' because ' + rx.r + ', and ΔH° is ' + hWord : 'ΔH° is ' + hWord + ' and ΔS° is ' + sWord) + ': ' + short },
        wrong: wrong,
        solution: '<p>A process is thermodynamically favored when ΔG° = ΔH° − <i>T</i>ΔS° &lt; 0.' + (predict ? ' First predict the sign of ΔS°: ' + rx.r + ', so ΔS° is ' + sWord + '. ΔH° is given as ' + hWord + '.' : ' Here ΔH° is ' + hWord + ' and ΔS° is ' + sWord + '.') + '</p><p>' + rule + ' The process ' + FAV_PHRASE[right] + '. Favorability says nothing about speed: a catalyst changes the rate, not ΔG°.</p>',
        takeaway: 'ΔH° < 0, ΔS° > 0: always; ΔH° > 0, ΔS° < 0: never; both positive: high T only; both negative: low T only.'.replace(/</g, '&lt;').replace(/>/g, '&gt;')
      }
    }
  })
  // ---- 9.10 cell potential under nonstandard conditions ----
  // Metal | metal-ion half-cells with a soluble salt of each ion; E° from docs/AUTHOR_GUIDE.md section 10.
  var NS = [
    { sym: 'Ag', n: 1, E: 0.80, salt: 'AgNO3', name: 'silver' }, { sym: 'Cu', n: 2, E: 0.34, salt: 'Cu(NO3)2', name: 'copper' },
    { sym: 'Pb', n: 2, E: -0.13, salt: 'Pb(NO3)2', name: 'lead' }, { sym: 'Ni', n: 2, E: -0.25, salt: 'Ni(NO3)2', name: 'nickel' },
    { sym: 'Cd', n: 2, E: -0.40, salt: 'Cd(NO3)2', name: 'cadmium' }, { sym: 'Fe', n: 2, E: -0.44, salt: 'FeSO4', name: 'iron' },
    { sym: 'Zn', n: 2, E: -0.76, salt: 'Zn(NO3)2', name: 'zinc' }, { sym: 'Cr', n: 3, E: -0.74, salt: 'Cr(NO3)3', name: 'chromium' }
  ]
  var NS_LOW = [0.0010, 0.010, 0.050, 0.10, 0.20, 0.50], NS_ALL = NS_LOW.concat([1.0, 1.5, 2.0])
  function nsIon(x) { return E(x.sym + '^' + (x.n > 1 ? x.n : '') + '+') }
  function br(x, p) { return '[' + nsIon(x) + ']' + (p > 1 ? '<sup>' + p + '</sup>' : '') }
  function pw(v, p) { return '(' + Gen.util.sig(v, 2) + ')' + (p > 1 ? '<sup>' + p + '</sup>' : '') }
  function qTxt(q) { return Math.abs(q - 1) < 1e-9 ? '1' : Gen.util.sig(q, 2) }
  function same1(q) { return Math.abs(q - 1) < 1e-9 }
  /** A galvanic cell from two metal half-cells: cathode c (higher E°), anode a; Q = [anode ion]^fa / [cathode ion]^fc. */
  function nsCell(h) {
    var a = h.pick(NS), cats = NS.filter(function (x) { return h2(x.E - a.E) >= 0.15 })
    if (!cats.length) return null
    var c = h.pick(cats), L = lcm(c.n, a.n), fa = L / a.n, fc = L / c.n
    var eq = term(fa, a.sym + '(s)') + ' + ' + term(fc, c.sym + '^' + (c.n > 1 ? c.n : '') + '+(aq)') + ' → ' + term(fa, a.sym + '^' + (a.n > 1 ? a.n : '') + '+(aq)') + ' + ' + term(fc, c.sym + '(s)')
    return { a: a, c: c, fa: fa, fc: fc, n: L, eq: eq, E0: h2(c.E - a.E), Qexpr: br(a, fa) + '/' + br(c, fc) }
  }
  function nsSol(h, x, conc) { return h.sig(conc, 2) + ' M ' + E(x.salt) }
  function nsFig(h, cl, ca, cc, conc) {
    var A = { electrode: cl.a.sym, solution: nsSol(h, cl.a, ca), m: cl.a }, C = { electrode: cl.c.sym, solution: nsSol(h, cl.c, cc), m: cl.c }
    var lr = h.chance(0.5) ? [A, C] : [C, A]
    function d(s) { return (/^[aeiou]/.test(s.m.name) ? 'an ' : 'a ') + s.m.name + ' electrode in ' + plainTxt(s.solution) }
    var alt = 'A galvanic cell with ' + d(lr[0]) + ' in the left beaker and ' + d(lr[1]) + ' in the right beaker, joined by a KNO3 salt bridge and connected through a voltmeter. The anode and cathode are not labeled.'
    lr.forEach(function (s) { delete s.m })
    return { type: 'cell', mode: 'galvanic', alt: alt,
      left: lr[0], right: lr[1], bridge: 'KNO<sub>3</sub>(aq)', device: 'voltmeter' }
  }
  var NERNST = '<i>E</i> = <i>E</i>° − (<i>RT</i>/<i>nF</i>) ln <i>Q</i>'

  Gen.define({
    id: 'u9-nonstandard', topic: '9.10', also: ['9.8'], skill: 'concept', difficulty: 2, title: 'Cell potential under nonstandard conditions: E versus E° from Q, a change to one half-cell, and concentration cells',
    make: function (h) {
      var mode = h.pick(['compare', 'compare', 'change', 'change', 'conc'])
      if (mode === 'conc') {
        var m = h.pick(NS.filter(function (x) { return x.sym !== 'Cr' })), dil = h.pick([0.0010, 0.010, 0.050, 0.10]), con = h.pick([0.50, 1.0, 1.5, 2.0])
        var cl = { a: m, c: m }, ion = nsIon(m), D = nsSol(h, m, dil), C = nsSol(h, m, con), Qc = dil / con, QS = qTxt(Qc), QI = qTxt(1 / Qc)
        var half = ion + '(aq) + ' + (m.n > 1 ? m.n + ' ' : '') + 'e<sup>−</sup> → ' + m.sym + '(s)'
        var rxn = m.sym + '(s) + ' + ion + '(' + h.sig(con, 2) + ' M) → ' + ion + '(' + h.sig(dil, 2) + ' M) + ' + m.sym + '(s)'
        var wrongC = [
          { text: 'The electrode in ' + C + ' is the anode, and <i>E</i> is greater than 0 V', why: 'This reverses the direction. Oxidation in the concentrated beaker would make that solution even more concentrated; for that direction <i>Q</i> = ' + h.sig(con, 2) + '/' + h.sig(dil, 2) + ' = ' + QI + ' &gt; 1, so <i>E</i> would be negative and the process is not favored.' },
          { text: 'Neither electrode is the anode, because <i>E</i> = <i>E</i>° = 0 V when both half-cells have the same half-reaction', why: 'E° is 0 V for a concentration cell, but <i>E</i> is not. The concentrations differ, so <i>Q</i> = ' + QS + ' ≠ 1 and ' + NERNST + ' gives a positive potential until the concentrations become equal.' },
          { text: 'The electrode in ' + D + ' is the anode, and <i>E</i>° for the cell is greater than 0 V because the concentrations differ', why: 'This puts the concentration effect into E°. The standard potential refers to 1 M solutions on both sides, so <i>E</i>° = ' + sgn(m.E, 2) + ' − (' + sgn(m.E, 2) + ') = 0 V; only <i>E</i>, through <i>Q</i>, depends on the concentrations.' }
        ]
        wrongC.push({ text: 'The electrode in ' + D + ' is the anode, and <i>E</i> is less than 0 V', why: 'The anode is right, but the sign is not. For the favored reaction <i>Q</i> = ' + QS + ' &lt; 1, so ln <i>Q</i> &lt; 0 and <i>E</i> = 0 − (<i>RT</i>/<i>nF</i>) ln <i>Q</i> is positive.' })
        if (m.E > 0) wrongC.push({ text: 'The electrode in ' + D + ' is the anode, and <i>E</i> equals ' + sgn(m.E, 2) + ' V, the E° of the half-reaction', why: 'This takes the tabulated reduction potential as the cell potential. Both electrodes have the same half-reaction, so <i>E</i>° for the cell is ' + sgn(m.E, 2) + ' − (' + sgn(m.E, 2) + ') = 0 V, and the voltage comes only from <i>Q</i> = ' + QS + '.' })
        return {
          stem: '<p>A student builds the concentration cell shown below at 25°C. Both electrodes are ' + m.name + ', one in ' + D + ' and the other in ' + C + '. The half-reaction in each beaker is ' + half + ' (<i>E</i>° = ' + sgn(m.E, 2) + ' V).</p>',
          figures: [nsFig(h, cl, dil, con, true)],
          ask: '<p>Which of the following correctly describes the cell as it operates?</p>',
          correct: { text: 'The electrode in ' + D + ' is the anode, and <i>E</i> is greater than 0 V', why: 'With oxidation in the dilute beaker and reduction in the concentrated beaker, <i>Q</i> = ' + h.sig(dil, 2) + '/' + h.sig(con, 2) + ' = ' + QS + ' &lt; 1, so <i>E</i> = 0 − (<i>RT</i>/<i>nF</i>) ln <i>Q</i> is positive.' },
          wrong: wrongC,
          solution: '<p>Both half-cells have the same half-reaction, so <i>E</i>° = ' + sgn(m.E, 2) + ' − (' + sgn(m.E, 2) + ') = 0 V. The voltage comes from the difference in concentration: ' + NERNST + '.</p><p>The favored direction evens out the concentrations: ' + E(rxn) + '. ' + cap(m.name) + ' is oxidized in the dilute beaker (the anode) and ' + ion + ' is reduced in the concentrated beaker. For this reaction <i>Q</i> = ' + h.sig(dil, 2) + '/' + h.sig(con, 2) + ' = ' + QS + ' &lt; 1, so ln <i>Q</i> &lt; 0 and <i>E</i> &gt; 0. <i>E</i> falls to 0 when the two concentrations become equal.</p>',
          takeaway: 'A concentration cell has E° = 0 but a positive E while the concentrations differ; the electrode in the more dilute solution is the anode.'
        }
      }
      var cl = nsCell(h)
      if (!cl) return null
      var a = cl.a, c = cl.c, fa = cl.fa, fc = cl.fc, ionA = nsIon(a), ionC = nsIon(c), E0S = sgn(cl.E0, 2) + ' V'
      var head = '<p>' + E(cl.eq) + '      <i>E</i>° = ' + E0S + '</p>'
      var Qdef = '<i>Q</i> = ' + cl.Qexpr
      if (mode === 'compare') {
        var ca, cc
        if (fa === fc && h.chance(0.2)) { ca = cc = h.pick([0.010, 0.050, 0.10, 0.50, 2.0]) }
        else { ca = h.pick(NS_ALL); cc = h.pick(NS_ALL) }
        if (ca === 1 && cc === 1) return null
        var Q = Math.pow(ca, fa) / Math.pow(cc, fc), k = same1(Q) ? 'eq' : Q < 1 ? 'gt' : 'lt'
        if (k !== 'eq' && Math.abs(Math.log10(Q)) < 0.9) return null
        var QS2 = qTxt(Q), sub = Qdef + ' = ' + pw(ca, fa) + '/' + pw(cc, fc) + ' = ' + QS2
        var CL = { gt: 'Greater than <i>E</i>°', lt: 'Less than <i>E</i>°', eq: 'Equal to <i>E</i>°' }
        function qr(q) { return ', because <i>Q</i> = ' + qTxt(q) + (same1(q) ? '' : ', which is ' + (q < 1 ? 'less' : 'greater') + ' than 1') }
        var opp = k === 'gt' ? 'lt' : 'gt', pool = []
        if (k !== 'eq') {
          pool.push({ text: CL[opp] + qr(Q), why: 'The value of <i>Q</i> is right, but the direction is reversed. In ' + NERNST + ', ' + (Q < 1 ? 'ln <i>Q</i> &lt; 0 when <i>Q</i> &lt; 1, so subtracting it makes <i>E</i> larger than' : 'ln <i>Q</i> &gt; 0 when <i>Q</i> &gt; 1, so subtracting it makes <i>E</i> smaller than') + ' <i>E</i>°.' })
          pool.push({ text: CL[opp] + qr(1 / Q), why: 'This writes <i>Q</i> upside down, with the reactant ion ' + ionC + ' in the numerator. <i>Q</i> has products over reactants: ' + sub + ', which is ' + (Q < 1 ? 'less' : 'greater') + ' than 1.' })
          pool.push({ text: CL.eq + ', because the cell potential depends only on the identities of the two half-reactions', why: 'That describes <i>E</i>°, which is fixed for a given pair of half-reactions. The measured potential <i>E</i> also depends on the concentrations through <i>Q</i>, and here <i>Q</i> = ' + QS2 + ', not 1.' })
          pool.push({ text: CL[k] + ', because the value of <i>E</i>° changes when the concentrations are not 1 M', why: 'The comparison is right but the reason is not. <i>E</i>° is defined for 1 M solutions and never changes with concentration; the measured <i>E</i> differs from it because <i>Q</i> = ' + QS2 + ' ≠ 1.' })
        } else {
          var below = ca < 1, dirW = below ? 'lower' : 'higher', also = ca === cc ? ' is also at ' : ' is at '
          pool.push({ text: (below ? CL.lt : CL.gt) + ', because the ' + dirW + ' concentration of the reactant ion ' + ionC + ' shifts the cell reaction toward the ' + (below ? 'reactants' : 'products'), why: 'This looks at only one half-cell, in the style of Le Châtelier’s principle. The product ion ' + ionA + also + h.sig(ca, 2) + ' M, and the two effects cancel: ' + sub + '.' })
          pool.push({ must: true, text: (below ? CL.gt : CL.lt) + ', because the ' + dirW + ' concentration of the product ion ' + ionA + ' shifts the cell reaction toward the ' + (below ? 'products' : 'reactants'), why: 'This looks at only one half-cell, in the style of Le Châtelier’s principle. The reactant ion ' + ionC + also + h.sig(cc, 2) + ' M, and the two effects cancel: ' + sub + '.' })
          pool.push({ text: (below ? CL.lt : CL.gt) + ', because <i>E</i>° ' + (below ? 'decreases when the solutions are diluted' : 'increases when the solutions are more concentrated'), why: '<i>E</i>° is defined for 1 M solutions and does not change with concentration. The measured <i>E</i> depends on concentrations only through <i>Q</i>, and here ' + sub + ', so <i>E</i> = <i>E</i>°.' })
          if (below) pool.push({ text: CL.lt + ', because fewer ions are available to carry the current', why: 'This confuses potential with current. Fewer ions can limit how much current flows or how long the cell lasts, but the potential depends on <i>Q</i>, and ' + sub + '.' })
        }
        if (fa !== fc) {
          var Qn = ca / cc, kn = same1(Qn) ? 'eq' : Qn < 1 ? 'gt' : 'lt'
          if (kn !== k) pool.push({ text: CL[kn] + qr(Qn), why: 'This leaves out the exponents in <i>Q</i>. The balanced equation has ' + fa + ' ' + ionA + ' and ' + fc + ' ' + ionC + ', so ' + sub + '.' })
        }
        var rightTxt = k === 'eq' ? CL.eq + qr(Q) : CL[k] + qr(Q)
        return {
          difficulty: fa !== fc ? 3 : 2,
          stem: head + '<p>A galvanic cell based on the reaction represented by the equation is built at 25°C with the concentrations shown below.</p>',
          figures: [nsFig(h, cl, ca, cc)],
          ask: '<p>How does the initial cell potential, <i>E</i>, compare with <i>E</i>°?</p>',
          correct: { text: rightTxt, why: (k === 'eq' ? 'The concentrations are not 1 M, but ' + sub + ', so ln <i>Q</i> = 0 and <i>E</i> = <i>E</i>°.' : sub + '; ' + (k === 'gt' ? 'ln <i>Q</i> &lt; 0, so <i>E</i> = <i>E</i>° − (<i>RT</i>/<i>nF</i>) ln <i>Q</i> is greater than <i>E</i>°.' : 'ln <i>Q</i> &gt; 0, so <i>E</i> = <i>E</i>° − (<i>RT</i>/<i>nF</i>) ln <i>Q</i> is less than <i>E</i>°.')) },
          wrong: pool,
          solution: '<p>Compare the reaction quotient with 1. Solids are left out of <i>Q</i>, so with the concentrations shown, ' + sub + '.</p><p>' + NERNST + ' (here <i>n</i> = ' + cl.n + '). ' + (k === 'eq' ? 'Because <i>Q</i> = 1, ln <i>Q</i> = 0 and <i>E</i> = <i>E</i>° = ' + E0S + ', even though neither solution is 1 M.' : k === 'gt' ? 'Because <i>Q</i> &lt; 1, ln <i>Q</i> is negative and <i>E</i> &gt; <i>E</i>° = ' + E0S + '. The mixture is further from equilibrium than at standard conditions, so the driving force is larger.' : 'Because <i>Q</i> &gt; 1, ln <i>Q</i> is positive and <i>E</i> &lt; <i>E</i>° = ' + E0S + '. The mixture is closer to equilibrium than at standard conditions, so the driving force is smaller.') + ' <i>E</i>° itself does not change.</p>',
          takeaway: 'Compare Q for the cell reaction with 1: Q < 1 gives E > E°, Q > 1 gives E < E°, and Q = 1 gives E = E°.'.replace(/</g, '&lt;').replace(/>/g, '&gt;')
        }
      }
      // mode 'change': the cell starts with 1.0 M solutions and one change is made to one half-cell.
      var kinds = ['conc', 'conc', 'conc', 'electrode']
      if (c.sym === 'Ag') kinds.push('ppt')
      var kind = h.pick(kinds), side = h.pick(['a', 'c']), X = side === 'a' ? a : c, ionX = nsIon(X), act, Qn2 = null, kk
      var halfName = 'the ' + X.name + ' half-cell'
      if (kind === 'conc') {
        var up = h.chance(0.35), nc = up ? h.pick([1.5, 2.0]) : h.pick([0.0010, 0.010, 0.050, 0.10, 0.50])
        if (up) act = 'Enough solid ' + E(X.salt) + ' is dissolved in ' + halfName + ' to raise [' + ionX + '] to ' + h.sig(nc, 2) + ' M.'
        else if (nc >= 0.1 && h.chance(0.5)) act = 'Water is added to ' + halfName + ' until [' + ionX + '] is ' + h.sig(nc, 2) + ' M.'
        else act = 'The 1.0 M ' + E(X.salt) + ' in ' + halfName + ' is replaced with ' + h.sig(nc, 2) + ' M ' + E(X.salt) + '.'
        Qn2 = side === 'a' ? Math.pow(nc, fa) : 1 / Math.pow(nc, fc)
        var Qsub = side === 'a' ? pw(nc, fa) + '/' + pw(1, fc) : pw(1, fa) + '/' + pw(nc, fc)
        kk = Qn2 < 1 ? 'up' : 'down'
      } else if (kind === 'ppt') {
        side = 'c'; X = c; ionX = nsIon(c)
        act = 'Solid NaCl is added to the silver half-cell, and AgCl(s) precipitates. (AgCl is only slightly soluble; <i>K</i><sub>sp</sub> = 1.8 × 10<sup>−10</sup>.)'
        kk = 'down'
      } else {
        act = 'The ' + X.name + ' electrode is replaced with a much larger ' + X.name + ' electrode.'
        kk = 'same'
      }
      var CW = { up: 'It increases', down: 'It decreases', same: 'It stays the same' }
      var qWord = kk === 'up' ? 'less' : 'greater'
      var qNow = Qn2 !== null ? ', because <i>Q</i> becomes ' + qTxt(Qn2) + ', which is ' + qWord + ' than 1' : ', because <i>Q</i> becomes ' + qWord + ' than 1'
      var qInv = Qn2 !== null ? ', because <i>Q</i> becomes ' + qTxt(1 / Qn2) + ', which is ' + (kk === 'up' ? 'greater' : 'less') + ' than 1' : ', because <i>Q</i> becomes ' + (kk === 'up' ? 'greater' : 'less') + ' than 1'
      var effect = kind === 'ppt' ? 'Precipitating AgCl lowers [Ag<sup>+</sup>], a reactant ion, below 1 M, so ' + Qdef + ' becomes greater than 1.'
        : kind === 'conc' ? 'Only [' + ionX + '] changes, so ' + Qdef + ' = ' + Qsub + ' = ' + qTxt(Qn2) + '.' : ''
      var pool2 = []
      if (kk !== 'same') {
        var ow = kk === 'up' ? 'down' : 'up'
        pool2.push({ text: CW[ow] + qNow, why: 'The change in <i>Q</i> is right, but the effect is reversed. In ' + NERNST + ', ' + (kk === 'up' ? 'a <i>Q</i> below 1 makes ln <i>Q</i> negative, so <i>E</i> rises above <i>E</i>°.' : 'a <i>Q</i> above 1 makes ln <i>Q</i> positive, so <i>E</i> falls below <i>E</i>°.') })
        pool2.push({ text: CW[ow] + qInv, why: 'This writes <i>Q</i> upside down, with the reactant ion ' + ionC + ' in the numerator. <i>Q</i> has products over reactants, ' + Qdef + ', so the change makes <i>Q</i> ' + qWord + ' than 1.' })
        pool2.push({ text: CW.same + ', because the cell potential depends only on the identities of the two half-reactions', why: 'That describes <i>E</i>°, which is fixed. The measured potential <i>E</i> also depends on the concentrations through <i>Q</i>, and the change moves <i>Q</i> away from 1.' })
        pool2.push({ text: CW.same + ', because the cell reaction shifts to restore 1.0 M ' + ionX, why: 'This applies Le Châtelier’s principle as if the cell were at equilibrium and could undo the change. A running cell is not at equilibrium; the new concentration changes <i>Q</i>, and that changes <i>E</i>.' })
        pool2.push({ text: CW[kk] + ', because <i>E</i>° for the cell ' + (kk === 'up' ? 'increases' : 'decreases'), why: 'The direction is right but the reason is not. <i>E</i>° = ' + E0S + ' is defined for 1 M solutions and does not change; <i>E</i> changes because <i>Q</i> is no longer 1.' })
      } else {
        var reactant = side === 'a'
        pool2.push({ text: (reactant ? CW.up + ', because adding more of a reactant shifts the cell reaction toward the products' : CW.down + ', because adding more of a product shifts the cell reaction toward the reactants'), why: 'This applies Le Châtelier’s principle to a solid. A pure solid does not appear in <i>Q</i> (or <i>K</i>), so the amount of ' + X.sym + '(s) has no effect on <i>Q</i> = ' + cl.Qexpr + ' or on <i>E</i>.' })
        pool2.push({ text: CW.up + ', because the larger electrode can supply or accept more electrons', why: 'This confuses the potential with the amount of charge. More metal can let the cell run longer, but the potential, energy per coulomb, depends only on E° and <i>Q</i>.' })
        pool2.push({ text: (reactant ? CW.up : CW.down) + ', because more ' + X.sym + '(s) makes <i>Q</i> ' + (reactant ? 'smaller' : 'larger') + ' than 1', why: 'This puts the solid metal into <i>Q</i>. Pure solids are left out of reaction quotients, so <i>Q</i> = ' + cl.Qexpr + ' is still 1 and <i>E</i> stays at <i>E</i>°.' })
        pool2.push({ text: CW.same + ', because the cell potential never depends on how much of any substance is present', why: 'The claim is right but the reason is not: the potential does depend on the concentrations of the ions through <i>Q</i>. It is unchanged here only because a solid does not appear in <i>Q</i>.' })
      }
      var rightC = kk === 'same' ? CW.same + ', because the solid metal does not appear in <i>Q</i>, so <i>Q</i> is still 1' : CW[kk] + qNow
      return {
        stem: head + '<p>A galvanic cell based on the reaction represented by the equation is built at 25°C with a ' + a.name + ' electrode in 1.0 M ' + E(a.salt) + ' and a ' + c.name + ' electrode in 1.0 M ' + E(c.salt) + ', connected by a salt bridge. Then one change is made:</p><p>' + act + '</p><p>Immediately after the change, how does the cell potential compare with its value before the change?</p>',
        correct: { text: rightC, why: kk === 'same' ? 'Pure solids are left out of <i>Q</i> = ' + cl.Qexpr + ', so a larger electrode leaves <i>Q</i> = 1 and <i>E</i> = <i>E</i>° = ' + E0S + '.' : effect + ' Then ' + NERNST + ' is ' + (kk === 'up' ? 'greater' : 'less') + ' than <i>E</i>°.' },
        wrong: pool2,
        solution: '<p>Before the change all ions are at 1.0 M, so ' + Qdef + ' = 1 and <i>E</i> = <i>E</i>° = ' + E0S + '. Solids are left out of <i>Q</i>.</p><p>' + (kk === 'same' ? 'A larger ' + X.name + ' electrode changes the amount of solid, which does not appear in <i>Q</i>. <i>Q</i> stays 1, so the initial potential stays ' + E0S + '; more metal only lets the cell run longer.' : effect + ' By ' + NERNST + ', ' + (kk === 'up' ? '<i>Q</i> &lt; 1 makes ln <i>Q</i> negative, so <i>E</i> increases above ' + E0S : '<i>Q</i> &gt; 1 makes ln <i>Q</i> positive, so <i>E</i> decreases below ' + E0S) + '. <i>E</i>° itself does not change.') + '</p>',
        takeaway: 'Decide how the change moves Q for the cell reaction: lowering Q raises E, raising Q lowers E, and solids or electrode size do not enter Q.'
      }
    }
  })
})(typeof window !== 'undefined' ? window : globalThis)
