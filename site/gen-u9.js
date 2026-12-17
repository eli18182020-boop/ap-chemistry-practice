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
      if (anyCoef) pool.push({ v: dS({ coef: 'none' }), why: 'This ignores the coefficients and uses one S° value per substance: ' + setup({ coef: 'none' }) + '. S° is an entropy per mole, so each value must be multiplied by the number of moles in the balanced equation.' })
      pool.push({ v: -cv, why: 'This subtracts the products from the reactants, ΣS°(reactants) − ΣS°(products), which gives the entropy change of the reverse reaction. ΔS° = ΣS°(products) − ΣS°(reactants), so the sign must be reversed.' })
      if (elems.length) {
        var names = elems.map(spText), list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0]
        pool.push({ v: dS({ zero: true }), why: 'This takes the entropy of ' + list + ' as zero, as is done for ΔH°<sub>f</sub> of an element: ' + setup({ zero: true }) + '. Absolute entropies of elements are not zero; ' + elems.map(function (e) { return spText(e) + ' has S° = ' + h.fix(S0[e], 1) + U }).join(' and ') + '.' })
      }
      if (water) pool.push({ v: dS({ swap: true }), why: 'This uses S° of ' + E(other) + ' (' + h.fix(S0[other], 1) + U + ') in place of ' + E(water[1]) + ' (' + h.fix(S0[water[1]], 1) + U + '): ' + setup({ swap: true }) + '. The equation shows ' + E(water[1]) + ', and a gas has a much higher entropy than the liquid.' })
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
})(typeof window !== 'undefined' ? window : globalThis)
