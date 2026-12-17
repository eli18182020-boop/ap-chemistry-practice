/* Unit 7 generators (equilibrium): Q versus K, K from an ICE table, manipulating K, equilibrium concentrations with the
   small-x approximation or a perfect square, Ksp and molar solubility, the common-ion effect, and Le Châtelier's principle. */
(function (g) {
  'use strict'
  var Gen = g.Gen

  // ---- shared helpers ----
  /** Markup for a formula or an equation typed plainly: "SO4^2−(aq)" (charges after ^, coefficients before a space). */
  function E(s) { return String(s).replace(/\^(\d*[+−])/g, '<sup>$1</sup>').replace(/([A-Za-z\)])(\d+)/g, '$1<sub>$2</sub>') }
  function sup(n) { return n === 1 ? '' : '<sup>' + n + '</sup>' }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1) }
  /** Keeps the wrong choices whose values differ by more than tol (relative) from the key and from each other. */
  function apart(cv, pool, tol) {
    var out = []
    pool.forEach(function (w) {
      if (!w || typeof w.v !== 'number' || !isFinite(w.v) || w.v === 0) return
      function near(x) { return Math.abs(w.v - x) <= tol * Math.max(Math.abs(x), Math.abs(w.v)) }
      if (near(cv) || out.some(function (k) { return near(k.v) })) return
      out.push(w)
    })
    return out
  }
  function prod(list, f) { return list.reduce(function (a, x) { return a * f(x) }, 1) }
  function sum(list, f) { return list.reduce(function (a, x) { return a + f(x) }, 0) }
  /** A random number between 10^lo and 10^hi, uniform in log, rounded to n significant figures. */
  function logPick(h, lo, hi, n) { return h.roundSig(Math.pow(10, lo + (hi - lo) * h.int(0, 1000) / 1000), n) }

  // ---- 7.10 Q versus K ----
  // r, p: [species, coefficient]; lk: range of log10 K "at a certain temperature"; water: a gaseous H2O that students tend to drop.
  var QK_RX = [
    { eq: 'N2(g) + 3 H2(g) ⇌ 2 NH3(g)', r: [['N2', 1], ['H2', 3]], p: [['NH3', 2]], lk: [-2, 0] },
    { eq: '2 SO2(g) + O2(g) ⇌ 2 SO3(g)', r: [['SO2', 2], ['O2', 1]], p: [['SO3', 2]], lk: [1, 2.7] },
    { eq: 'H2(g) + I2(g) ⇌ 2 HI(g)', r: [['H2', 1], ['I2', 1]], p: [['HI', 2]], lk: [1.4, 1.9] },
    { eq: 'PCl5(g) ⇌ PCl3(g) + Cl2(g)', r: [['PCl5', 1]], p: [['PCl3', 1], ['Cl2', 1]], lk: [-2, 0.3] },
    { eq: 'N2O4(g) ⇌ 2 NO2(g)', r: [['N2O4', 1]], p: [['NO2', 2]], lk: [-2.4, -0.3] },
    { eq: 'CO(g) + H2O(g) ⇌ CO2(g) + H2(g)', r: [['CO', 1], ['H2O', 1]], p: [['CO2', 1], ['H2', 1]], lk: [-0.3, 0.7], water: 'H2O' },
    { eq: '2 NOCl(g) ⇌ 2 NO(g) + Cl2(g)', r: [['NOCl', 2]], p: [['NO', 2], ['Cl2', 1]], lk: [-3, -1.5] },
    { eq: 'N2(g) + O2(g) ⇌ 2 NO(g)', r: [['N2', 1], ['O2', 1]], p: [['NO', 2]], lk: [-3.5, -2] },
    { eq: 'CH4(g) + H2O(g) ⇌ CO(g) + 3 H2(g)', r: [['CH4', 1], ['H2O', 1]], p: [['CO', 1], ['H2', 3]], lk: [-1, 0.7], water: 'H2O' },
    { eq: '2 NO(g) + Br2(g) ⇌ 2 NOBr(g)', r: [['NO', 2], ['Br2', 1]], p: [['NOBr', 2]], lk: [0.5, 2] },
    { eq: 'CO(g) + 2 H2(g) ⇌ CH3OH(g)', r: [['CO', 1], ['H2', 2]], p: [['CH3OH', 1]], lk: [0, 1.5] }
  ]
  /** [X] or P_X, with its exponent; kind 'c' or 'p'. */
  function term(sp, n, kind) {
    var t = kind === 'p' ? '<i>P</i><sub>' + E(sp) + '</sub>' : '[' + E(sp) + ']'
    return n > 1 ? (kind === 'p' ? '(' + t + ')' : t) + sup(n) : t
  }
  function ratioTxt(num, den, many) { return num + '/' + (many ? '(' + den + ')' : den) }

  Gen.define({
    id: 'u7-q-vs-k', topic: '7.10', also: ['7.3'], skill: 'calc', difficulty: 2, title: 'Reaction quotient Q compared with K: value of Q and direction of the net reaction',
    make: function (h) {
      var rx = h.pick(QK_RX), kind = h.chance(0.5) ? 'c' : 'p', atEq = h.chance(0.2), all = rx.r.concat(rx.p)
      var unit = kind === 'c' ? ' M' : ' atm', K, val = {}, Q, tries
      function Qof(v) { return prod(rx.p, function (s) { return Math.pow(v[s[0]], s[1]) }) / prod(rx.r, function (s) { return Math.pow(v[s[0]], s[1]) }) }
      for (tries = 0; tries < 60; tries++) {
        K = logPick(h, rx.lk[0], rx.lk[1], 3)
        var dirT = h.chance(0.5) ? 1 : -1, f = atEq ? 1 : h.step(2.5, 12, 0.5), target = dirT > 0 ? K / f : K * f
        var solve = h.pick(all), v = {}
        all.forEach(function (s) { v[s[0]] = kind === 'c' ? h.step(0.05, 0.95, 0.05) : h.step(0.2, 4, 0.1) })
        // solve for the chosen species so that Q is near the target, then round it to three significant figures
        var isP = rx.p.indexOf(solve) >= 0, rest
        v[solve[0]] = 1
        rest = Qof(v)
        var need = Math.pow(isP ? target / rest : rest / target, 1 / solve[1])
        if (!(need >= 0.002 && need <= (kind === 'c' ? 3 : 9))) continue
        v[solve[0]] = h.roundSig(need, 3)
        val = v; Q = Qof(v)
        if (atEq) { K = h.roundSig(Q, 3); break }
        if (Math.abs(Math.log(Q / K)) > Math.log(2.2)) break
      }
      if (tries >= 60) return null
      var KS = h.sig(K, 3), dir = atEq ? 0 : (Q < K ? 1 : -1)
      var Ksym = '<i>K</i><sub>' + kind + '</sub>', Qsym = '<i>Q</i><sub>' + kind + '</sub>'
      var DIR = { '1': 'the net reaction proceeds to the right', '-1': 'the net reaction proceeds to the left', '0': 'the mixture is already at equilibrium' }
      function choice(x, d) { return Qsym + ' = ' + h.sig(x, 3) + ', so ' + DIR[d] }
      function g3(x) { return h.sig(x, 3) }
      function dirOf(x) { return x < K ? 1 : -1 }
      var expr = ratioTxt(rx.p.map(function (s) { return term(s[0], s[1], kind) }).join(''), rx.r.map(function (s) { return term(s[0], s[1], kind) }).join(''), rx.r.length > 1)
      function sub(list, pw) { return list.map(function (s) { return '(' + g3(val[s[0]]) + ')' + (pw ? sup(s[1]) : '') }).join('') }
      var subst = sub(rx.p, true) + ' / ' + (rx.r.length > 1 ? '[' + sub(rx.r, true) + ']' : sub(rx.r, true))
      var cmp = dir === 0 ? Qsym + ' = ' + Ksym : dir > 0 ? Qsym + ' &lt; ' + Ksym : Qsym + ' &gt; ' + Ksym
      function rule(x) { return x < K ? 'a value below ' + Ksym + ' = ' + KS + ' would mean a net reaction to the right' : 'a value above ' + Ksym + ' = ' + KS + ' would mean a net reaction to the left' }
      var pool = [], hasCoef = all.some(function (s) { return s[1] > 1 })
      function push(x, why) {
        if (Math.abs(Math.log(x / K)) < Math.log(1.1)) return // too close to K for the direction to be clear
        pool.push({ text: choice(x, dirOf(x)), v: x, why: why })
      }
      push(1 / Q, 'This puts the reactants over the products, which gives 1/' + Qsym + '; ' + rule(1 / Q) + '. ' + Qsym + ' has the same form as ' + Ksym + ': products over reactants, ' + expr + '.')
      if (hasCoef) {
        var qn = prod(rx.p, function (s) { return val[s[0]] }) / prod(rx.r, function (s) { return val[s[0]] })
        push(qn, 'This leaves out the exponents. Each concentration must be raised to the power of its coefficient in the balanced equation, ' + expr + '; without them the ratio is ' + g3(qn) + ', and ' + rule(qn) + '.')
        var qm = prod(rx.p, function (s) { return s[1] * val[s[0]] }) / prod(rx.r, function (s) { return s[1] * val[s[0]] })
        var big = all.filter(function (s) { return s[1] > 1 })[0], bv = g3(val[big[0]])
        push(qm, 'This multiplies each ' + (kind === 'c' ? 'concentration' : 'pressure') + ' by its coefficient instead of raising it to that power (for example ' + big[1] + ' × ' + bv + ' instead of (' + bv + ')' + sup(big[1]) + '), which gives ' + g3(qm) + '. Coefficients become exponents in ' + Qsym + '.')
      }
      if (rx.r.length > 1 || rx.p.length > 1) {
        var qa = sum(rx.p, function (s) { return Math.pow(val[s[0]], s[1]) }) / sum(rx.r, function (s) { return Math.pow(val[s[0]], s[1]) })
        push(qa, 'This adds the terms on each side instead of multiplying them, giving ' + g3(qa) + '. In ' + Qsym + ' the terms for the different ' + (rx.p.length > 1 ? 'products' : 'reactants') + ' are multiplied together: ' + expr + '.')
      }
      if (rx.water) {
        var qw = Q * val[rx.water]
        push(qw, 'This leaves H<sub>2</sub>O out of the expression, as if it were a pure liquid. Here the water is a gas, H<sub>2</sub>O(g), so its ' + (kind === 'c' ? 'concentration' : 'partial pressure') + ', ' + g3(val[rx.water]) + unit + ', belongs in the denominator.')
      }
      pool = apart(Q, pool, 0.03)
      if (pool.length < 4) {
        var qx = prod(all, function (s) { return Math.pow(val[s[0]], s[1]) })
        pool = apart(Q, pool.concat(Math.abs(Math.log(qx / K)) >= Math.log(1.1) ? [{ text: choice(qx, dirOf(qx)), v: qx, why: 'This multiplies the reactant terms into the numerator along with the product terms instead of dividing by them. ' + Qsym + ' is a ratio, products over reactants: ' + expr + '.' }] : []), 0.03)
      }
      var up = h.chance(0.5) ? 1 + 1e-9 : 1 - 1e-9
      if (dir !== 0) pool.push({ text: choice(Q, -dir), v: Q * up, why: 'The value of ' + Qsym + ' is right, but the direction rule is reversed. Because ' + cmp + ' (' + g3(Q) + ' versus ' + KS + '), the ratio of products to reactants is too ' + (dir > 0 ? 'small, so the net reaction forms more products (to the right)' : 'large, so the net reaction forms more reactants (to the left)') + ' until ' + Qsym + ' = ' + Ksym + '.' })
      else pool.push({ text: choice(Q, 1), v: Q * up, why: 'The value of ' + Qsym + ' is right, and it equals ' + Ksym + '. A reaction does not keep going toward products until the reactants run out: once ' + Qsym + ' = ' + Ksym + ', the forward and reverse rates are equal and there is no net change.' })
      var what = kind === 'c' ? 'concentrations' : 'partial pressures'
      var data = all.map(function (s) { return (kind === 'c' ? '[' + E(s[0]) + ']' : '<i>P</i><sub>' + E(s[0]) + '</sub>') + ' = ' + g3(val[s[0]]) + unit }).join(', ')
      var concl = dir === 0 ? 'Since ' + Qsym + ' = ' + Ksym + ', the mixture is already at equilibrium: the forward and reverse rates are equal and the amounts do not change.'
        : dir > 0 ? 'Since ' + g3(Q) + ' &lt; ' + KS + ', the ratio of products to reactants is smaller than at equilibrium, so the net reaction proceeds to the right, forming products until ' + Qsym + ' = ' + Ksym + '.'
          : 'Since ' + g3(Q) + ' &gt; ' + KS + ', the ratio of products to reactants is larger than at equilibrium, so the net reaction proceeds to the left, forming reactants until ' + Qsym + ' = ' + Ksym + '.'
      return {
        stem: '<p>' + E(rx.eq) + '</p><p>At a certain temperature, ' + Ksym + ' = ' + KS + ' for the reaction represented by the equation. A ' + (kind === 'c' ? 'sealed flask' : 'rigid container') + ' at this temperature contains a mixture of the gases with the following ' + what + ': ' + data + '.</p><p>Which of the following gives the value of ' + Qsym + ' for the mixture and correctly predicts whether the mixture is at equilibrium or, if not, the direction of the net reaction?</p>',
        correct: { text: choice(Q, dir), v: Q, why: Qsym + ' = ' + expr + ' = ' + g3(Q) + ', and ' + (dir === 0 ? 'this equals ' + Ksym + ', so there is no net change.' : cmp + ', so the net reaction proceeds to the ' + (dir > 0 ? 'right, toward products.' : 'left, toward reactants.')) },
        wrong: pool,
        solution: '<p>Write ' + Qsym + ' like ' + Ksym + ', products over reactants with each term raised to its coefficient, and substitute the ' + what + ' of the mixture:</p><p>' + Qsym + ' = ' + expr + ' = ' + subst + ' = ' + g3(Q) + '.</p><p>' + concl + '</p>',
        takeaway: 'Compute Q exactly like K: Q &lt; K means a net reaction to the right, Q &gt; K to the left, and Q = K means equilibrium.'
      }
    }
  })

  // ---- 7.4 K from initial amounts and one equilibrium amount (ICE table) ----
  var ICE_RX = [
    { eq: 'H2(g) + I2(g) ⇌ 2 HI(g)', r: [['H2', 1], ['I2', 1]], p: [['HI', 2]] },
    { eq: 'N2(g) + 3 H2(g) ⇌ 2 NH3(g)', r: [['N2', 1], ['H2', 3]], p: [['NH3', 2]] },
    { eq: '2 SO2(g) + O2(g) ⇌ 2 SO3(g)', r: [['SO2', 2], ['O2', 1]], p: [['SO3', 2]] },
    { eq: 'PCl5(g) ⇌ PCl3(g) + Cl2(g)', r: [['PCl5', 1]], p: [['PCl3', 1], ['Cl2', 1]] },
    { eq: 'N2O4(g) ⇌ 2 NO2(g)', r: [['N2O4', 1]], p: [['NO2', 2]] },
    { eq: '2 NOCl(g) ⇌ 2 NO(g) + Cl2(g)', r: [['NOCl', 2]], p: [['NO', 2], ['Cl2', 1]] },
    { eq: 'CO(g) + 2 H2(g) ⇌ CH3OH(g)', r: [['CO', 1], ['H2', 2]], p: [['CH3OH', 1]] },
    { eq: '2 HI(g) ⇌ H2(g) + I2(g)', r: [['HI', 2]], p: [['H2', 1], ['I2', 1]] },
    { eq: '2 NO(g) + Br2(g) ⇌ 2 NOBr(g)', r: [['NO', 2], ['Br2', 1]], p: [['NOBr', 2]] },
    { eq: 'CO(g) + H2O(g) ⇌ CO2(g) + H2(g)', r: [['CO', 1], ['H2O', 1]], p: [['CO2', 1], ['H2', 1]] },
    { eq: '2 H2S(g) ⇌ 2 H2(g) + S2(g)', r: [['H2S', 2]], p: [['H2', 2], ['S2', 1]] }
  ]

  Gen.define({
    id: 'u7-k-from-ice', topic: '7.4', also: ['7.3'], skill: 'calc', difficulty: 2, title: 'K from initial amounts and one measured equilibrium amount (ICE table)',
    make: function (h) {
      var rx = h.pick(ICE_RX), mode = h.pick(['conc', 'conc', 'moles', 'moles', 'press']), all = rx.r.concat(rx.p)
      var kind = mode === 'press' ? 'p' : 'c', V = mode === 'moles' ? h.pick([0.250, 0.500, 2.00, 2.50, 4.00, 5.00]) : 1
      var u = mode === 'conc' ? 'M' : mode === 'moles' ? 'mol' : 'atm'
      var init = {}, isP = {}
      rx.r.forEach(function (s) { init[s[0]] = mode === 'press' ? h.step(0.5, 5, 0.1) : h.step(0.2, 2, 0.1) })
      rx.p.forEach(function (s) { init[s[0]] = 0; isP[s[0]] = 1 })
      var meas = h.pick(all), xmax = Math.min.apply(null, rx.r.map(function (s) { return init[s[0]] / s[1] }))
      var x = xmax * h.step(0.12, 0.55, 0.01), m
      if (isP[meas[0]]) { m = h.roundSig(meas[1] * x, 3); x = m / meas[1] } else { m = h.roundSig(init[meas[0]] - meas[1] * x, 3); x = (init[meas[0]] - m) / meas[1] }
      // amounts (in the stated unit) at equilibrium, then the concentrations or pressures that go into K
      function eqAmt(s, xx, sign) { return isP[s[0]] ? s[1] * xx : init[s[0]] + (sign || -1) * s[1] * xx }
      function Kfrom(get) { return prod(rx.p, function (s) { return Math.pow(get(s), s[1]) }) / prod(rx.r, function (s) { return Math.pow(get(s), s[1]) }) }
      var amt = {}
      all.forEach(function (s) { amt[s[0]] = eqAmt(s, x) })
      if (all.some(function (s) { return amt[s[0]] <= 0 })) return null
      function cOf(s) { return amt[s[0]] / V }
      var K = Kfrom(cOf)
      // A student who rounds each equilibrium value to three significant figures must get the same answer.
      if (h.sig(Kfrom(function (s) { return h.roundSig(cOf(s), 3) }), 3) !== h.sig(K, 3)) return null
      if (K < 1e-4 || K > 1e5) return null
      function g3(v) { return h.sig(v, 3) }
      var Ksym = '<i>K</i><sub>' + kind + '</sub>', qty = kind === 'p' ? 'partial pressure' : 'concentration'
      function T(s) { return term(s[0], s[1], kind) }
      var expr = ratioTxt(rx.p.map(T).join(''), rx.r.map(T).join(''), rx.r.length > 1)
      function subTxt(get) {
        function side(list) { return list.map(function (s) { return '(' + g3(get(s)) + ')' + sup(s[1]) }).join('') }
        return side(rx.p) + ' / ' + (rx.r.length > 1 ? '[' + side(rx.r) + ']' : side(rx.r))
      }
      var name = E(meas[0]), dm = Math.abs(meas[1] * x), DM = g3(dm), XS = g3(x)
      var pool = []
      function add(v, why) { if (isFinite(v) && v > 0) pool.push({ text: h.sig(v, 3), v: v, why: why }) }
      // initial instead of equilibrium values for the reactants
      var kInit = Kfrom(function (s) { return isP[s[0]] ? cOf(s) : init[s[0]] / V })
      add(kInit, 'This uses the initial ' + (mode === 'moles' ? 'concentration' : qty) + (rx.r.length > 1 ? 's of the reactants' : ' of the reactant') + ' with the equilibrium value' + (rx.p.length > 1 ? 's' : '') + ' of the product' + (rx.p.length > 1 ? 's' : '') + '. ' + Ksym + ' must be calculated entirely from equilibrium values, so the amounts that reacted have to be subtracted first.')
      // every species changes by the same amount as the measured one (mole ratio ignored)
      if (all.some(function (s) { return s[1] !== meas[1] })) {
        var same = {}, ok = true
        all.forEach(function (s) { var a = isP[s[0]] ? dm : init[s[0]] - dm; if (a <= 0) ok = false; same[s[0]] = a / V })
        if (ok) add(Kfrom(function (s) { return same[s[0]] }), 'This gives every species the same change as ' + name + ', ' + DM + ' ' + u + ', ignoring the coefficients. The changes are in the mole ratio of the balanced equation: ' + (meas[1] > 1 ? 'with ' + meas[1] + '<i>x</i> = ' + DM + ' ' + u + ' for ' + name + ', <i>x</i> = ' + XS + ' ' + u + ',' : 'the change for ' + name + ' is <i>x</i> = ' + XS + ' ' + u + ',') + ' and each species changes by its coefficient times <i>x</i>.')
      }
      function wrongIce(chg, keepMeas) {
        var out = {}, ok = true
        all.forEach(function (s) { var a = s === meas && keepMeas ? m : isP[s[0]] ? chg(s) : init[s[0]] - chg(s); if (!(a > 0)) ok = false; out[s[0]] = a / V })
        return ok ? Kfrom(function (s) { return out[s[0]] }) : NaN
      }
      if (meas[1] > 1) {
        // x set equal to the measured change, without dividing by the coefficient of the measured species
        add(wrongIce(function (s) { return s[1] * dm }, true), 'This takes <i>x</i> to be the whole change in ' + name + ', ' + DM + ' ' + u + ', and then multiplies it by the other coefficients. The coefficient of ' + name + ' is ' + meas[1] + ', so ' + meas[1] + '<i>x</i> = ' + DM + ' ' + u + ' and <i>x</i> = ' + XS + ' ' + u + '.')
        // x found correctly, but every other species changes by x instead of its coefficient times x
        var oth = all.filter(function (s) { return s !== meas && s[1] > 1 })[0]
        if (oth) add(wrongIce(function (s) { return x }, true), 'This finds <i>x</i> = ' + XS + ' ' + u + ' correctly but then changes every other species by <i>x</i> itself. Each change is the coefficient times <i>x</i>; for example, ' + E(oth[0]) + ' changes by ' + oth[1] + ' × ' + XS + ' = ' + g3(oth[1] * x) + ' ' + u + '.')
      }
      if (isP[meas[0]] && meas[1] > 1) {
        // (2x)^2 written correctly, but the measured concentration substituted for x
        add(wrongIce(function (s) { return s[1] * m }, false), 'This writes the equilibrium value of ' + name + ' as ' + meas[1] + '<i>x</i> but then substitutes the measured ' + g3(m) + ' ' + u + ' for <i>x</i>. The measured value is ' + meas[1] + '<i>x</i> itself, so <i>x</i> = ' + g3(m) + ' ÷ ' + meas[1] + ' = ' + XS + ' ' + u + '.')
      }
      if (all.some(function (s) { return s[1] !== meas[1] })) {
        // mole ratio used upside down: change = (measured change) × (coefficient of measured ÷ coefficient of the species)
        add(wrongIce(function (s) { return dm * meas[1] / s[1] }, true), 'This uses the mole ratios upside down, dividing by each species’ coefficient instead of multiplying by it. From <i>x</i> = ' + XS + ' ' + u + ', a species with coefficient <i>n</i> changes by <i>n</i> × ' + XS + ' ' + u + '.')
      }
      // the change row of the ICE table used in place of the equilibrium row
      add(Kfrom(function (s) { return s[1] * x / V }), 'This puts the changes (the C row of the ICE table) into the expression for the reactants instead of their equilibrium values. Each reactant’s equilibrium value is its initial value minus the change, for example ' + E(rx.r[0][0]) + ': ' + g3(init[rx.r[0][0]]) + ' − ' + g3(rx.r[0][1] * x) + ' = ' + g3(amt[rx.r[0][0]]) + ' ' + u + '.')
      if (mode === 'moles') add(Kfrom(function (s) { return amt[s[0]] * V }), 'This multiplies each number of moles by the volume, ' + g3(V) + ' L, instead of dividing by it. Molarity is moles per liter, so [X] = mol ÷ ' + g3(V) + ' L.')
      if (!isP[meas[0]]) {
        // the equilibrium value of the measured reactant read as the amount that reacted
        add(wrongIce(function (s) { return s[1] * m / meas[1] }, false), 'This treats ' + g3(m) + ' ' + u + ', the equilibrium value of ' + name + ', as the amount of ' + name + ' that reacted. The amount that reacted is the initial value minus the equilibrium value, ' + g3(init[meas[0]]) + ' − ' + g3(m) + ' = ' + DM + ' ' + u + '.')
      }
      if (all.some(function (s) { return s[1] > 1 })) {
        var kn = prod(rx.p, cOf) / prod(rx.r, cOf)
        add(kn, 'This uses the right equilibrium values but leaves out the exponents. Each term in ' + Ksym + ' = ' + expr + ' is raised to the power of its coefficient in the balanced equation.')
      }
      add(1 / K, 'This is reactants over products, the reciprocal of ' + Ksym + '. The equilibrium expression puts the products in the numerator: ' + Ksym + ' = ' + expr + '.')
      var kSign = Kfrom(function (s) { return eqAmt(s, x, 1) / V })
      add(kSign, 'This adds the change to the reactants instead of subtracting it. Reactants are used up as the products form, so each reactant’s equilibrium value is its initial value minus its coefficient times <i>x</i> = ' + XS + ' ' + u + '.')
      if (mode === 'moles') add(Kfrom(function (s) { return amt[s[0]] }), 'This puts the numbers of moles into the expression without dividing by the volume. ' + Ksym + ' uses molar concentrations, so each equilibrium amount must be divided by ' + g3(V) + ' L first.')
      var K3 = g3(K)
      function andList(a) { return a.length > 2 ? a.slice(0, -1).join(', ') + ', and ' + a[a.length - 1] : a.join(' and ') }
      var given = rx.r.map(function (s) { return g3(init[s[0]]) + ' ' + u + ' ' + E(s[0]) }), gv = andList(given)
      var none = rx.p.map(function (s) { return E(s[0]) }).join(' or ')
      var stem
      if (mode === 'conc') stem = '<p>' + E(rx.eq) + '</p><p>A reaction mixture that initially contains ' + andList(given.concat(['no ' + none])) + ' is allowed to reach equilibrium in a sealed vessel at a certain temperature. At equilibrium, [' + name + '] = ' + g3(m) + ' M. What is the value of ' + Ksym + ' at this temperature?</p>'
      else if (mode === 'moles') stem = '<p>' + E(rx.eq) + '</p><p>' + cap(gv) + ' are placed in an evacuated ' + g3(V) + ' L rigid container, which contains no ' + none + ' at first. When equilibrium is reached at a certain temperature, the container holds ' + g3(m) + ' mol of ' + name + '. What is the value of ' + Ksym + ' at this temperature?</p>'
      else stem = '<p>' + E(rx.eq) + '</p><p>An evacuated rigid container is filled with ' + rx.r.map(function (s) { return E(s[0]) + ' at a partial pressure of ' + g3(init[s[0]]) + ' atm' }).join(' and ') + '. No ' + none + ' is present at first. When equilibrium is reached at a constant temperature, the partial pressure of ' + name + ' is ' + g3(m) + ' atm. What is the value of ' + Ksym + ' at this temperature?</p>'
      if (mode === 'moles') stem = stem.replace(' are placed', rx.r.length > 1 ? ' are placed' : ' is placed')
      var chg = all.map(function (s) { return E(s[0]) + ' ' + (isP[s[0]] ? '+' : '−') + (s[1] > 1 ? s[1] : '') + '<i>x</i>' }).join(', ')
      var eqs = all.map(function (s) { return E(s[0]) + ' ' + g3(amt[s[0]]) + ' ' + u }).join(', ')
      var findX = isP[meas[0]] ? name + ' starts at 0 and ends at ' + g3(m) + ' ' + u + ', so ' + (meas[1] > 1 ? meas[1] + '<i>x</i>' : '<i>x</i>') + ' = ' + g3(m) + ' ' + u + (meas[1] > 1 ? ' and <i>x</i> = ' + XS + ' ' + u : '')
        : name + ' falls from ' + g3(init[meas[0]]) + ' to ' + g3(m) + ' ' + u + ', so ' + (meas[1] > 1 ? meas[1] + '<i>x</i>' : '<i>x</i>') + ' = ' + DM + ' ' + u + (meas[1] > 1 ? ' and <i>x</i> = ' + XS + ' ' + u : '')
      var conv = mode === 'moles' ? '<p>Divide by the volume to get concentrations: ' + all.map(function (s) { return '[' + E(s[0]) + '] = ' + g3(cOf(s)) + ' M' }).join(', ') + '.</p>' : ''
      return {
        stem: stem,
        correct: { text: K3, v: K, why: 'The measured change in ' + name + ' gives <i>x</i> = ' + XS + ' ' + u + ', the other changes follow from the coefficients, and the equilibrium ' + (kind === 'p' ? 'pressures' : 'concentrations') + ' in ' + Ksym + ' = ' + expr + ' give ' + K3 + '.' },
        wrong: apart(K, pool, 0.03),
        solution: '<p>ICE table (' + u + '): the changes are ' + chg + '. ' + findX + '.</p><p>Equilibrium values: ' + eqs + '.</p>' + conv + '<p>' + Ksym + ' = ' + expr + ' = ' + subTxt(cOf) + ' = ' + K3 + '.</p>',
        takeaway: 'Use the one measured change to find x, get every other change from the coefficients, and put only equilibrium concentrations (mol/L) or pressures into K.'
      }
    }
  })
  // ---- 7.6 manipulating K: reversing, multiplying coefficients, adding reactions ----
  var KM_RX = [
    { r: [[1, 'N2(g)'], [3, 'H2(g)']], p: [[2, 'NH3(g)']], lk: [-2, 0] },
    { r: [[2, 'SO2(g)'], [1, 'O2(g)']], p: [[2, 'SO3(g)']], lk: [1, 2.7] },
    { r: [[1, 'H2(g)'], [1, 'I2(g)']], p: [[2, 'HI(g)']], lk: [1.4, 1.9] },
    { r: [[1, 'N2O4(g)']], p: [[2, 'NO2(g)']], lk: [-2.4, -0.3] },
    { r: [[2, 'NO(g)'], [1, 'O2(g)']], p: [[2, 'NO2(g)']], lk: [3, 6] },
    { r: [[1, 'N2(g)'], [1, 'O2(g)']], p: [[2, 'NO(g)']], lk: [-4, -2] },
    { r: [[1, 'PCl3(g)'], [1, 'Cl2(g)']], p: [[1, 'PCl5(g)']], lk: [0, 2] },
    { r: [[2, 'H2S(g)']], p: [[2, 'H2(g)'], [1, 'S2(g)']], lk: [-6, -4] },
    { r: [[1, 'CO(g)'], [1, 'Cl2(g)']], p: [[1, 'COCl2(g)']], lk: [1, 3] },
    { r: [[2, 'NOBr(g)']], p: [[2, 'NO(g)'], [1, 'Br2(g)']], lk: [-2, -0.5] },
    { r: [[1, 'CO(g)'], [2, 'H2(g)']], p: [[1, 'CH3OH(g)']], lk: [0, 1.5] }
  ]
  // Pairs of reactions and targets [equation, multiple of reaction 1, multiple of reaction 2] (each checked by hand).
  var KM_PAIRS = [
    { e1: 'N2(g) + O2(g) ⇌ 2 NO(g)', l1: [-4, -2], e2: '2 NO(g) + O2(g) ⇌ 2 NO2(g)', l2: [3, 6],
      t: [['N2(g) + 2 O2(g) ⇌ 2 NO2(g)', 1, 1], ['½ N2(g) + O2(g) ⇌ NO2(g)', 0.5, 0.5], ['2 NO2(g) ⇌ N2(g) + 2 O2(g)', -1, -1]] },
    { e1: '2 NO(g) + O2(g) ⇌ 2 NO2(g)', l1: [3, 6], e2: 'N2O4(g) ⇌ 2 NO2(g)', l2: [-2.4, -0.3],
      t: [['2 NO(g) + O2(g) ⇌ N2O4(g)', 1, -1], ['N2O4(g) ⇌ 2 NO(g) + O2(g)', -1, 1]] },
    { e1: 'H2(g) + Br2(g) ⇌ 2 HBr(g)', l1: [2, 4], e2: 'H2(g) + Cl2(g) ⇌ 2 HCl(g)', l2: [4, 6],
      t: [['2 HBr(g) + Cl2(g) ⇌ 2 HCl(g) + Br2(g)', -1, 1], ['HBr(g) + ½ Cl2(g) ⇌ HCl(g) + ½ Br2(g)', -0.5, 0.5]] },
    { e1: 'CH4(g) + H2O(g) ⇌ CO(g) + 3 H2(g)', l1: [-1, 1], e2: 'CO(g) + H2O(g) ⇌ CO2(g) + H2(g)', l2: [-0.3, 0.7],
      t: [['CH4(g) + 2 H2O(g) ⇌ CO2(g) + 4 H2(g)', 1, 1], ['CO2(g) + 4 H2(g) ⇌ CH4(g) + 2 H2O(g)', -1, -1], ['CH4(g) + CO2(g) ⇌ 2 CO(g) + 2 H2(g)', 1, -1]] },
    { e1: 'C(s) + CO2(g) ⇌ 2 CO(g)', l1: [-1, 1], e2: 'CO(g) + Cl2(g) ⇌ COCl2(g)', l2: [0, 2],
      t: [['C(s) + CO2(g) + 2 Cl2(g) ⇌ 2 COCl2(g)', 1, 2]] },
    { e1: '2 SO2(g) + O2(g) ⇌ 2 SO3(g)', l1: [3, 5], e2: '2 NO(g) + O2(g) ⇌ 2 NO2(g)', l2: [1, 3],
      t: [['SO2(g) + NO2(g) ⇌ SO3(g) + NO(g)', 0.5, -0.5], ['2 SO2(g) + 2 NO2(g) ⇌ 2 SO3(g) + 2 NO(g)', 1, -1]] }
  ]
  // Weak acids HA ⇌ H+ + A− with Ka at 25°C (author guide, section 10).
  var KM_ACIDS = [['HF', 'F^−', 6.8e-4], ['HNO2', 'NO2^−', 4.5e-4], ['HCOOH', 'HCOO^−', 1.8e-4], ['C6H5COOH', 'C6H5COO^−', 6.3e-5], ['CH3COOH', 'CH3COO^−', 1.8e-5], ['HOCl', 'OCl^−', 3.0e-8]]
  /** Coefficient text: 1 → "", ½ → "½ ", 1.5 → "3/2 ", 2 → "2 ". */
  function coefTxt(c) { return c === 1 ? '' : c === 0.5 ? '½ ' : c % 1 ? (2 * c) + '/2 ' : c + ' ' }
  function scaledEq(rx, f) {
    var a = Math.abs(f), L = f > 0 ? rx.r : rx.p, R = f > 0 ? rx.p : rx.r
    function side(list) { return list.map(function (t) { return coefTxt(t[0] * a) + E(t[1]) }).join(' + ') }
    return side(L) + ' ⇌ ' + side(R)
  }
  function nTxt(n) { return n === 0.5 ? '½' : n === -0.5 ? '−½' : h0fix(n) }
  function h0fix(n) { return String(n).replace('-', '−') }

  Gen.define({
    id: 'u7-k-manip', topic: '7.6', skill: 'calc', difficulty: 2, title: 'K for a reversed or rescaled reaction, or for the sum of two reactions',
    make: function (h) {
      var mode = h.pick(['one', 'one', 'two', 'two', 'acid'])
      function s2(x) { return h.sig(x, 2) }
      var K1, K2, a1, a2, stem, target, pre
      if (mode === 'one') {
        var rx = h.pick(KM_RX), n = h.pick([2, 3, 0.5, -2, -0.5, 2, 0.5, -2]), K = logPick(h, rx.lk[0], rx.lk[1], 2), KS = s2(K)
        var cv = Math.pow(K, n), a = Math.abs(n), inv = n < 0, pool = []
        var how = (inv ? 'reversed' : '') + (inv && a !== 1 ? ' and ' : '') + (a === 1 ? '' : a === 0.5 ? 'with all coefficients halved' : 'with all coefficients multiplied by ' + a)
        // an equilibrium constant is never zero or negative, so a choice like that would be eliminated on sight
        function add(v, why) { if (isFinite(v) && v > 0) pool.push({ text: s2(v), v: v, why: why }) }
        var rule = (inv ? 'reversing the reaction inverts K' : '') + (inv ? ', and ' : '') + (a === 0.5 ? 'halving the coefficients takes the square root' : 'multiplying the coefficients by ' + a + ' raises K to the power ' + a) + ', so <i>K</i>′ = <i>K</i><sup>' + nTxt(n) + '</sup>'
        add(K, 'This keeps the original value of K. K belongs to the reaction exactly as written: ' + rule + ' = ' + s2(cv) + '.')
        add(inv ? 1 / (a * K) : a * K, 'This ' + (a === 0.5 ? 'divides K by 2 (multiplies it by ½)' : 'multiplies K by ' + a) + (inv ? ' before inverting it' : '') + ', the way ΔH is scaled. Equilibrium constants are not scaled by multiplying: ' + rule + '.')
        add(Math.pow(K, (inv ? -1 : 1) / a), 'This ' + (a === 0.5 ? 'squares K instead of taking its square root' : 'takes the ' + (a === 2 ? 'square' : 'cube') + ' root of K instead of raising it to the power ' + a) + (inv ? ' (the inversion is right)' : '') + '. When the coefficients are multiplied by <i>n</i>, K is raised to the power <i>n</i>: ' + rule + '.')
        if (inv) {
          add(Math.pow(K, a), 'This ' + (a === 0.5 ? 'takes the square root' : 'squares K') + ' but forgets that the reaction is also reversed. A reversed reaction has the reciprocal equilibrium constant: ' + rule + '.')
        } else {
          add(Math.pow(K, -a), 'This also inverts K, but the reaction is not reversed: reactants and products stay on the same sides. Only the coefficients change, so <i>K</i>′ = <i>K</i><sup>' + nTxt(n) + '</sup> = ' + s2(cv) + '.')
        }
        var pw = a === 0.5 ? '√' : ''
        return {
          stem: '<p>At a certain temperature, the equilibrium constant for the following reaction is <i>K</i> = ' + KS + '.</p><p>' + scaledEq(rx, 1) + '</p><p>What is the value of the equilibrium constant, <i>K</i>′, for the following reaction at the same temperature?</p><p>' + scaledEq(rx, n) + '</p>',
          correct: { text: s2(cv), v: cv, why: 'The new equation is the original ' + how + '; ' + rule + ' = (' + KS + ')<sup>' + nTxt(n) + '</sup> = ' + s2(cv) + '.' },
          wrong: apart(cv, pool, 0.05),
          solution: '<p>Compare the two equations. The new one is the original ' + how + '.</p><p>' + (inv ? 'Reversing a reaction makes K the reciprocal: products and reactants trade places in the expression. ' : '') + (a === 1 ? '' : 'Multiplying every coefficient by ' + (a === 0.5 ? '½' : a) + ' raises every term in the expression, and therefore K, to the power ' + (a === 0.5 ? '½' : a) + '. ') + 'So <i>K</i>′ = <i>K</i><sup>' + nTxt(n) + '</sup> = (' + KS + ')<sup>' + nTxt(n) + '</sup> = ' + s2(cv) + '.</p>',
          takeaway: 'Reversing a reaction inverts K, and multiplying the coefficients by n raises K to the power n; K is never multiplied by n or given a minus sign.'
        }
      }
      var e1, e2, n1 = '<i>K</i><sub>1</sub>', n2 = '<i>K</i><sub>2</sub>'
      if (mode === 'two') {
        var pr = h.pick(KM_PAIRS), tg = h.pick(pr.t)
        e1 = pr.e1; e2 = pr.e2; target = tg[0]; a1 = tg[1]; a2 = tg[2]
        K1 = logPick(h, pr.l1[0], pr.l1[1], 2); K2 = logPick(h, pr.l2[0], pr.l2[1], 2)
        pre = 'At a certain temperature, the equilibrium constants for two reactions are'
      } else {
        var two = h.sample(KM_ACIDS, 2), A = two[0], B = h.chance(0.5) ? null : two[1]
        e1 = A[0] + '(aq) ⇌ H^+(aq) + ' + A[1] + '(aq)'; K1 = A[2]
        if (B) { e2 = B[0] + '(aq) ⇌ H^+(aq) + ' + B[1] + '(aq)'; K2 = B[2]; target = A[0] + '(aq) + ' + B[1] + '(aq) ⇌ ' + A[1] + '(aq) + ' + B[0] + '(aq)' }
        else { e2 = 'NH4^+(aq) ⇌ NH3(aq) + H^+(aq)'; K2 = 5.6e-10; target = A[0] + '(aq) + NH3(aq) ⇌ ' + A[1] + '(aq) + NH4^+(aq)' }
        a1 = 1; a2 = -1
        if (h.chance(0.3)) { target = target.split(' ⇌ ').reverse().join(' ⇌ '); a1 = -1; a2 = 1 }
        pre = 'The acid-dissociation equilibria and their constants at 25°C are'
      }
      var K1S = s2(K1), K2S = s2(K2), cv2 = Math.pow(K1, a1) * Math.pow(K2, a2), pool2 = []
      function p(k, a) { return Math.pow(k, a) }
      function stepTxt(nm, a) { return a === 1 ? nm : nm + '<sup>' + nTxt(a) + '</sup>' }
      function what(a, i) { var b = Math.abs(a); return 'reaction ' + i + (a < 0 ? ' reversed' : '') + (b === 1 ? '' : b === 0.5 ? (a < 0 ? ' and' : '') + ' with its coefficients halved' : (a < 0 ? ' and' : '') + ' multiplied by ' + b) }
      var combo = stepTxt(n1, a1) + ' × ' + stepTxt(n2, a2), recipe = 'The target is ' + what(a1, 1) + ' plus ' + what(a2, 2)
      function add2(v, why) { if (isFinite(v) && v > 0) pool2.push({ text: s2(v), v: v, why: why }) }
      add2(p(K1, a1) + p(K2, a2), 'This adjusts each K correctly but then adds them (' + s2(p(K1, a1)) + ' + ' + s2(p(K2, a2)) + '). When reactions are added, their equilibrium constants are multiplied: <i>K</i> = ' + combo + '.')
      function hs(a, ks, first) { var b = Math.abs(a); return (a < 0 ? (first ? '−' : ' − ') : (first ? '' : ' + ')) + (b === 1 ? '' : (b === 0.5 ? '½' : b) + ' × ') + ks }
      add2(a1 * K1 + a2 * K2, 'This treats K like ΔH in Hess’s law, multiplying each K by its coefficient and adding or subtracting (' + hs(a1, K1S, true) + hs(a2, K2S, false) + '). For equilibrium constants, adding reactions multiplies K values, reversing inverts K, and a coefficient becomes an exponent.')
      if (a1 < 0 || a2 < 0) add2(p(K1, Math.abs(a1)) * p(K2, Math.abs(a2)), 'This combines the two K values without inverting ' + (a1 < 0 && a2 < 0 ? 'them, although both reactions are reversed' : 'the one for the reversed reaction') + '. Writing a reaction backward makes its equilibrium constant the reciprocal, so <i>K</i> = ' + combo + '.')
      if ((a1 < 0) !== (a2 < 0)) add2(p(K1, -a1) * p(K2, -a2), 'This reverses the wrong reaction, which gives the reciprocal of the right answer. Line the equations up with the target: ' + recipe.charAt(0).toLowerCase() + recipe.slice(1) + ', so <i>K</i> = ' + combo + '.')
      else if (a1 < 0) {
        add2(p(K1, a1) * p(K2, -a2), 'This inverts K for reaction 1 but not for reaction 2, although both reactions must be reversed to match the target. Each reversed reaction contributes the reciprocal of its K: <i>K</i> = ' + combo + '.')
        add2(p(K1, -a1) * p(K2, a2), 'This inverts K for reaction 2 but not for reaction 1, although both reactions must be reversed to match the target. Each reversed reaction contributes the reciprocal of its K: <i>K</i> = ' + combo + '.')
      } else add2(p(K1, a1) / p(K2, a2), 'This divides the K values instead of multiplying them. Neither reaction is reversed, and adding two reactions multiplies their equilibrium constants: <i>K</i> = ' + combo + '.')
      if (Math.abs(a1) !== 1 || Math.abs(a2) !== 1) {
        add2(p(Math.abs(a1) * K1, Math.sign(a1)) * p(Math.abs(a2) * K2, Math.sign(a2)), 'This multiplies a K by the factor applied to its reaction’s coefficients instead of using that factor as an exponent. Multiplying coefficients by <i>n</i> raises K to the power <i>n</i>: <i>K</i> = ' + combo + '.')
        add2(p(K1, Math.sign(a1) / Math.abs(a1)) * p(K2, Math.sign(a2) / Math.abs(a2)), 'This uses the inverse power (a square root where a square belongs, or the reverse). Multiplying the coefficients by <i>n</i> raises K to the power <i>n</i>, so <i>K</i> = ' + combo + '.')
      }
      var line = function (e, nm, ks) { return E(e) + ' &nbsp;&nbsp;&nbsp;&nbsp; ' + nm + ' = ' + ks }
      return {
        difficulty: Math.abs(a1) !== 1 || Math.abs(a2) !== 1 ? 3 : 2,
        stem: '<p>' + pre + ' shown below.</p><p>' + line(e1, n1, K1S) + '<br>' + line(e2, n2, K2S) + '</p><p>What is the value of <i>K</i> for the following reaction at the same temperature?</p><p>' + E(target) + '</p>',
        correct: { text: s2(cv2), v: cv2, why: recipe + ', so <i>K</i> = ' + combo + ' = ' + s2(cv2) + '.' },
        wrong: apart(cv2, pool2, 0.05),
        solution: '<p>' + recipe + '; adding those two equations and canceling the species that appear on both sides gives the target equation.</p><p>Reversing a reaction inverts its K, multiplying its coefficients by <i>n</i> raises its K to the power <i>n</i>, and adding reactions multiplies their K values:</p><p><i>K</i> = ' + combo + ' = ' + (a1 === 1 ? K1S : '(' + K1S + ')<sup>' + nTxt(a1) + '</sup>') + ' × ' + (a2 === 1 ? K2S : '(' + K2S + ')<sup>' + nTxt(a2) + '</sup>') + ' = ' + s2(cv2) + '.</p>',
        takeaway: 'When equations are added, multiply their K values; first invert K for any reversed equation and raise it to the power of any multiplying factor.'
      }
    }
  })
  // ---- 7.7 equilibrium concentrations: small-x approximation and perfect squares ----
  var SX_DISS = [{ r: 'PCl5', p: ['PCl3', 'Cl2'], lk: [-5, -3] }, { r: 'COCl2', p: ['CO', 'Cl2'], lk: [-6, -3.5] }, { r: 'SO2Cl2', p: ['SO2', 'Cl2'], lk: [-5, -3] }]
  var SX_DIMER = [{ r: 'N2O4', p: 'NO2', lk: [-4, -2.7] }, { r: 'Cl2', p: 'Cl', lk: [-8, -5] }, { r: 'Br2', p: 'Br', lk: [-7, -4] }, { r: 'I2', p: 'I', lk: [-6, -3.5] }]
  // 2 AB ⇌ A2 + B2 with log10 K for the decomposition as written (kd), or A2 + B2 ⇌ 2 AB started from equal amounts (kf).
  var SX_SQ = [{ ab: 'HI', a: 'H2', b: 'I2', kd: [-1.85, -1.6], kf: [1.6, 1.85] }, { ab: 'IBr', a: 'I2', b: 'Br2', kd: [-2.3, -1.9] },
    { ab: 'BrCl', a: 'Br2', b: 'Cl2', kd: [-1, -0.7] }, { ab: 'NO', a: 'N2', b: 'O2', kf: [-4, -2] }]
  var SX_REV = [{ p: 'COCl2', r: ['CO', 'Cl2'], lk: [3, 6] }, { p: 'PCl5', r: ['PCl3', 'Cl2'], lk: [2.7, 5] }, { p: 'SO2Cl2', r: ['SO2', 'Cl2'], lk: [3, 5] }]

  Gen.define({
    id: 'u7-small-x', topic: '7.7', also: ['7.4'], skill: 'calc', difficulty: 3, title: 'Equilibrium concentration from K and initial amounts (small-x approximation or perfect square)',
    make: function (h) {
      var type = h.pick(['diss', 'diss', 'common', 'dimer', 'dimer', 'square', 'square', 'square', 'reverse', 'reverse'])
      function s2(x) { return h.sig(x, 2) }
      function M(x) { return s2(x) + ' M' }
      var pool = [], cv, stem, sol, take, K, KS, c0, C0, why, small = '', ask
      function add(v, w) { if (isFinite(v) && v > 0) pool.push({ text: M(v), v: v, why: w }) }
      function pickC0() { return h.chance(0.4) ? h.step(1.2, 2.5, 0.1) : h.step(0.1, 0.9, 0.05) }
      function smallNote(sp) { return ' Assume that the change in the concentration of ' + sp + ' is small compared with its initial concentration.' }
      var tries
      if (type === 'diss' || type === 'common' || type === 'reverse') {
        var d = type === 'reverse' ? h.pick(SX_REV) : h.pick(SX_DISS), R = type === 'reverse' ? d.p : d.r, P = type === 'reverse' ? d.r : d.p
        var moles = type !== 'common' && h.chance(0.35), V = moles ? h.pick([0.500, 2.00, 4.00, 5.00]) : 1, n0, b = 0, x, Kd
        for (tries = 0; tries < 40; tries++) {
          K = logPick(h, d.lk[0], d.lk[1], 2); Kd = type === 'reverse' ? 1 / K : K
          n0 = moles ? h.step(0.2, 2, 0.1) : pickC0(); c0 = n0 / V
          // mol ÷ L must come out exactly at two significant figures, so the printed molarity is the one used for the key
          if (moles && Math.abs(h.roundSig(c0, 2) - c0) > 1e-9 * c0) continue
          if (type === 'common') b = h.step(0.1, 0.8, 0.05)
          x = type === 'common' ? Kd * c0 / b : Math.sqrt(Kd * c0)
          if (x / c0 < 0.05 && (!b || x / b < 0.05) && x > 1e-9) break
        }
        if (tries >= 40) return null
        KS = s2(K); C0 = s2(c0)
        var q = h.chance(0.5) ? 0 : 1, X = E(P[q]), Y = E(P[1 - q]), Rn = E(R), eqTxt = type === 'reverse' ? E(P[0] + '(g) + ' + P[1] + '(g) ⇌ ' + R + '(g)') : E(R + '(g) ⇌ ' + P[0] + '(g) + ' + P[1] + '(g)')
        if (type === 'common') { X = E(P[0]); Y = E(P[1]) }
        var KdS = type === 'reverse' ? '1/' + KS + ' = ' + h.sig(Kd, 3) : KS
        var start = moles ? h.sig(n0, 2) + ' mol of ' + Rn + ' is placed in an evacuated ' + h.sig(V, 3) + ' L rigid container' : 'A sealed container initially holds ' + C0 + ' M ' + Rn + (type === 'common' ? ' and ' + s2(b) + ' M ' + Y : ' and no ' + E(P[0]) + ' or ' + E(P[1]))
        stem = '<p>' + eqTxt + ' &nbsp;&nbsp;&nbsp;&nbsp; <i>K</i><sub>c</sub> = ' + KS + '</p><p>At a certain temperature the reaction represented by the equation has the equilibrium constant shown. ' + start + (moles ? ', which contains no ' + E(P[0]) + ' or ' + E(P[1]) + ' at first' : '') + ', and the system reaches equilibrium at this temperature.' + smallNote(Rn) + (type === 'common' ? ' (It is also small compared with the initial concentration of ' + Y + '.)' : '') + ' What is the equilibrium concentration of ' + X + '?</p>'
        cv = x
        var setup = type === 'reverse' ? 'The container starts with only ' + Rn + ', so the reaction runs in reverse: ' + E(R + '(g) ⇌ ' + P[0] + '(g) + ' + P[1] + '(g)') + ', with <i>K</i> = 1/' + KS + ' = ' + h.sig(Kd, 3) + '.' : ''
        var conv = moles ? ' The initial concentration is ' + h.sig(n0, 2) + ' mol ÷ ' + h.sig(V, 3) + ' L = ' + C0 + ' M.' : ''
        if (type === 'common') {
          sol = '<p>ICE table (M): ' + Rn + ' ' + C0 + ' − <i>x</i>, ' + X + ' <i>x</i>, ' + Y + ' ' + s2(b) + ' + <i>x</i>. With <i>x</i> small, ' + Rn + ' ≈ ' + C0 + ' M and ' + Y + ' ≈ ' + s2(b) + ' M.</p><p><i>K</i><sub>c</sub> = [' + X + '][' + Y + ']/[' + Rn + '] ≈ <i>x</i>(' + s2(b) + ')/' + C0 + ' = ' + KS + ', so <i>x</i> = (' + KS + ')(' + C0 + ')/' + s2(b) + ' = ' + M(x) + ', which is less than 5% of ' + C0 + ' M, so the approximation holds.</p>'
          add(Math.sqrt(K * c0), 'This ignores the ' + s2(b) + ' M of ' + Y + ' present at the start and solves <i>x</i><sup>2</sup>/' + C0 + ' = ' + KS + '. The initial ' + Y + ' stays in the expression: <i>x</i>(' + s2(b) + ')/' + C0 + ' = ' + KS + '.')
          add(K * b / c0, 'This puts the two concentrations on the wrong sides when solving, <i>x</i> = ' + KS + ' × ' + s2(b) + ' ÷ ' + C0 + '. From <i>x</i>(' + s2(b) + ')/' + C0 + ' = ' + KS + ', <i>x</i> = ' + KS + ' × ' + C0 + ' ÷ ' + s2(b) + '.')
          add(K * c0 * b, 'This multiplies by the initial ' + Y + ' instead of dividing by it. Solving <i>x</i>(' + s2(b) + ')/' + C0 + ' = ' + KS + ' for <i>x</i> gives ' + KS + ' × ' + C0 + ' ÷ ' + s2(b) + '.')
          add(K / b, 'This leaves the ' + Rn + ' concentration out of the expression, as if it were 1 M. ' + Rn + ' is a gas and belongs in the denominator at ' + C0 + ' M.')
          add(b + x, 'This is the equilibrium concentration of ' + Y + ', ' + s2(b) + ' + <i>x</i>, not of ' + X + '. ' + X + ' starts at zero, so its equilibrium concentration is <i>x</i> itself.')
          take = 'When a product is present at the start, keep its initial concentration in K; with x small, x = K × [reactant] ÷ [product]₀.'.replace('₀', '<sub>0</sub>')
        } else {
          var kk = type === 'reverse' ? h.sig(Kd, 3) : KS
          sol = '<p>' + (setup + conv + ' ').replace(/^ +/, '') + 'ICE table (M): ' + Rn + ' ' + C0 + ' − <i>x</i>, ' + E(P[0]) + ' <i>x</i>, ' + E(P[1]) + ' <i>x</i>. Because <i>K</i> is small, ' + C0 + ' − <i>x</i> ≈ ' + C0 + '.</p><p><i>x</i><sup>2</sup>/' + C0 + ' = ' + kk + ', so <i>x</i> = √(' + kk + ' × ' + C0 + ') = ' + M(x) + '. This is less than 5% of ' + C0 + ' M, so the approximation is justified, and [' + X + '] = <i>x</i>.</p>'
          add(Kd * c0, 'This forgets the square root. Setting up <i>x</i><sup>2</sup>/' + C0 + ' = ' + kk + ' gives <i>x</i><sup>2</sup> = ' + s2(Kd * c0) + '; the concentration is the square root of that number.')
          add(Math.sqrt(Kd / c0), 'This divides <i>K</i> by the initial concentration. From <i>x</i><sup>2</sup>/' + C0 + ' = ' + kk + ', <i>x</i><sup>2</sup> = ' + kk + ' × ' + C0 + ': the concentration multiplies <i>K</i>.')
          add(Math.sqrt(Kd), 'This takes the square root of <i>K</i> alone, as if the initial concentration were 1 M. The denominator of the expression is ' + C0 + ' M, so <i>x</i> = √(' + kk + ' × ' + C0 + ').')
          add(c0 - x, 'This is the equilibrium concentration of ' + Rn + ', ' + C0 + ' − <i>x</i>, not of ' + X + '. ' + X + ' starts at zero, so its equilibrium concentration is <i>x</i>.')
          if (moles) add(Math.sqrt(Kd * n0), 'This uses the number of moles, ' + h.sig(n0, 2) + ' mol, as if it were the concentration. <i>K</i><sub>c</sub> needs molarity: ' + h.sig(n0, 2) + ' mol ÷ ' + h.sig(V, 3) + ' L = ' + C0 + ' M.')
          if (type === 'reverse') {
            add(Math.sqrt(K * c0), 'This uses <i>K</i> = ' + KS + ' for the reaction as it actually runs. The container starts with ' + Rn + ', so the reaction proceeds in reverse, and its equilibrium constant is 1/' + KS + '.')
            add(Math.sqrt(1 / (K * c0)), 'This inverts <i>K</i> correctly but then divides it by the initial concentration. From <i>x</i><sup>2</sup>/' + C0 + ' = 1/' + KS + ', <i>x</i><sup>2</sup> = ' + C0 + '/' + KS + '.')
          }
          take = type === 'reverse' ? 'When a mixture starts with only the product, write the reaction in reverse with K′ = 1/K, then apply the small-x approximation.' : 'With K small, replace (initial − x) by the initial value, solve x<sup>2</sup> = K × initial, and check that x is under 5% of it.'
        }
      } else if (type === 'dimer') {
        var dd = h.pick(SX_DIMER), A2 = E(dd.r), A = E(dd.p), x2
        for (tries = 0; tries < 40; tries++) {
          K = logPick(h, dd.lk[0], dd.lk[1], 2); c0 = pickC0(); x2 = Math.sqrt(K * c0) / 2
          if (x2 / c0 < 0.05) break
        }
        if (tries >= 40) return null
        KS = s2(K); C0 = s2(c0); cv = 2 * x2
        stem = '<p>' + E(dd.r + '(g) ⇌ 2 ' + dd.p + '(g)') + ' &nbsp;&nbsp;&nbsp;&nbsp; <i>K</i><sub>c</sub> = ' + KS + '</p><p>At a certain temperature the reaction represented by the equation has the equilibrium constant shown. A sealed container initially holds ' + C0 + ' M ' + A2 + ' and no ' + A + ', and the system reaches equilibrium at this temperature.' + smallNote(A2) + ' What is the equilibrium concentration of ' + A + '?</p>'
        sol = '<p>ICE table (M): ' + A2 + ' ' + C0 + ' − <i>x</i>, ' + A + ' 2<i>x</i>. Because <i>K</i> is small, ' + C0 + ' − <i>x</i> ≈ ' + C0 + '.</p><p>(2<i>x</i>)<sup>2</sup>/' + C0 + ' = ' + KS + ', so 4<i>x</i><sup>2</sup> = ' + h.sig(K * c0, 3) + ' and <i>x</i> = ' + h.sig(x2, 3) + ' M (less than 5% of ' + C0 + ' M). Then [' + A + '] = 2<i>x</i> = ' + M(cv) + '.</p>'
        add(2 * Math.sqrt(K * c0), 'This writes the ' + A + ' term as <i>x</i><sup>2</sup> instead of (2<i>x</i>)<sup>2</sup>, which gives <i>x</i> = ' + M(Math.sqrt(K * c0)) + ', and then doubles it. Each ' + A2 + ' that reacts makes two ' + A + ', so the term is (2<i>x</i>)<sup>2</sup> = 4<i>x</i><sup>2</sup>.')
        add(x2, 'This is <i>x</i>, the amount of ' + A2 + ' that reacts. The question asks for [' + A + '], which is 2<i>x</i>.')
        add(K * c0 / 2, 'This forgets the square root: from 4<i>x</i><sup>2</sup> = ' + s2(K * c0) + ' it takes <i>x</i> = ' + s2(K * c0 / 4) + ' and doubles it. <i>x</i><sup>2</sup> = ' + s2(K * c0 / 4) + ', so <i>x</i> is the square root of that number.')
        add(Math.sqrt(K / c0), 'This divides <i>K</i> by the initial concentration. From (2<i>x</i>)<sup>2</sup>/' + C0 + ' = ' + KS + ', (2<i>x</i>)<sup>2</sup> = ' + KS + ' × ' + C0 + ': the concentration multiplies <i>K</i>.')
        add(Math.sqrt(K), 'This takes the square root of <i>K</i> alone, as if [' + A2 + '] were 1 M. The denominator of the expression is ' + C0 + ' M, so (2<i>x</i>)<sup>2</sup> = ' + KS + ' × ' + C0 + '.')
        add(c0 - x2, 'This is the equilibrium concentration of ' + A2 + ', ' + C0 + ' − <i>x</i>. The question asks for [' + A + '] = 2<i>x</i>.')
        take = 'Write each change with its coefficient (2x for a product with coefficient 2), square the whole term, and report the species the question asks for.'
      } else {
        // perfect squares: no approximation needed
        var sq = h.pick(SX_SQ), dec = sq.kd && (!sq.kf || h.chance(0.6)), AB = E(sq.ab), A2s = E(sq.a), B2s = E(sq.b)
        c0 = h.chance(0.5) ? h.step(0.1, 0.95, 0.05) : h.step(1, 2, 0.1); C0 = s2(c0)
        var formEq = E(sq.a + '(g) + ' + sq.b + '(g) ⇌ 2 ' + sq.ab + '(g)'), decEq = E('2 ' + sq.ab + '(g) ⇌ ' + sq.a + '(g) + ' + sq.b + '(g)')
        if (dec) {
          // start with AB only; the decomposition constant Kd is given directly or as 1/K for the formation reaction
          var Kd2 = logPick(h, sq.kd[0], sq.kd[1], 2), asForm = h.chance(0.4), Kg = asForm ? h.roundSig(1 / Kd2, 2) : Kd2
          Kd2 = asForm ? 1 / Kg : Kg
          K = Kg; KS = s2(Kg)
          var r = Math.sqrt(Kd2), xs = c0 * r / (1 + 2 * r), askAB = h.chance(0.6)
          cv = askAB ? c0 - 2 * xs : xs
          ask = askAB ? AB : A2s
          stem = '<p>' + (asForm ? formEq : decEq) + ' &nbsp;&nbsp;&nbsp;&nbsp; <i>K</i><sub>c</sub> = ' + KS + '</p><p>At a certain temperature the reaction represented by the equation has the equilibrium constant shown. A sealed container initially holds ' + C0 + ' M ' + AB + ' and no ' + A2s + ' or ' + B2s + ', and the system reaches equilibrium at this temperature. What is the equilibrium concentration of ' + ask + '?</p>'
          var KdTxt = asForm ? '1/' + KS + ' = ' + h.sig(Kd2, 3) : KS
          sol = '<p>' + (asForm ? 'The container starts with only ' + AB + ', so the reaction runs as ' + decEq + ', with <i>K</i> = 1/' + KS + ' = ' + h.sig(Kd2, 3) + '. ' : '') + 'ICE table (M): ' + AB + ' ' + C0 + ' − 2<i>x</i>, ' + A2s + ' <i>x</i>, ' + B2s + ' <i>x</i>.</p><p><i>x</i><sup>2</sup>/(' + C0 + ' − 2<i>x</i>)<sup>2</sup> = ' + h.sig(Kd2, 3) + ' is a perfect square: <i>x</i>/(' + C0 + ' − 2<i>x</i>) = √' + h.sig(Kd2, 3) + ' = ' + h.sig(r, 3) + ', so <i>x</i> = ' + h.sig(r, 3) + ' × ' + C0 + '/(1 + 2 × ' + h.sig(r, 3) + ') = ' + (askAB ? h.sig(xs, 3) + ' M. [' + AB + '] = ' + C0 + ' − 2<i>x</i> = ' + M(cv) + '.' : M(xs) + '. [' + A2s + '] = <i>x</i>.') + '</p>'
          var xa = c0 * r / (1 + r), xb = c0 * Kd2 / (1 + 2 * Kd2), xc = c0 * r
          function val(xx) { return askAB ? c0 - 2 * xx : xx }
          add(val(xa), 'This writes the equilibrium concentration of ' + AB + ' as ' + C0 + ' − <i>x</i>. Two ' + AB + ' are used for each ' + A2s + ' formed, so [' + AB + '] = ' + C0 + ' − 2<i>x</i>' + (askAB ? '' : ' and <i>x</i> = ' + M(xs)) + '.')
          add(val(xb), 'This forgets to take the square root of <i>K</i>: it solves <i>x</i>/(' + C0 + ' − 2<i>x</i>) = ' + h.sig(Kd2, 3) + '. Taking the square root of both sides of the perfect square gives ' + h.sig(r, 3) + ' on the right.')
          if (2 * r > 0.1 && xc < c0 / 2) add(val(xc), 'This drops 2<i>x</i> from ' + C0 + ' − 2<i>x</i> as if <i>x</i> were small, giving <i>x</i> = ' + h.sig(r, 3) + ' × ' + C0 + '. Here 2<i>x</i> is ' + h.fix(200 * xs / c0, 0) + '% of the initial concentration, far from negligible; solving the perfect square exactly needs no approximation.')
          if (askAB) { add(xs, 'This is <i>x</i>, the equilibrium concentration of ' + A2s + '. The question asks for [' + AB + '] = ' + C0 + ' − 2<i>x</i>.'); add(c0 - xs, 'This subtracts only <i>x</i> from the initial ' + AB + '. The coefficient of ' + AB + ' is 2, so its concentration falls by 2<i>x</i>: ' + C0 + ' − 2(' + s2(xs) + ').') }
          else { add(c0 - 2 * xs, 'This is the equilibrium concentration of ' + AB + ', ' + C0 + ' − 2<i>x</i>. The question asks for [' + A2s + '] = <i>x</i>.'); add(2 * xs, 'This doubles <i>x</i>, as if the coefficient of ' + AB + ' applied to ' + A2s + '. Each ' + A2s + ' formed uses two ' + AB + ', but [' + A2s + '] itself is <i>x</i>.') }
          if (asForm) { var R2 = Math.sqrt(Kg), xw = c0 * R2 / (1 + 2 * R2); add(val(xw), 'This uses <i>K</i> = ' + KS + ' without inverting it. The container starts with ' + AB + ', so the reaction that occurs is the reverse of the one written, with <i>K</i> = 1/' + KS + '.') }
          take = 'When K = x<sup>2</sup>/(c − 2x)<sup>2</sup>, take the square root of both sides instead of approximating; two AB are used per A<sub>2</sub> formed.'
        } else {
          // start with equal concentrations of A2 and B2; the formation constant is given
          K = logPick(h, sq.kf[0], sq.kf[1], 2); KS = s2(K)
          var rr = Math.sqrt(K), xf = c0 * rr / (2 + rr), askP = h.chance(0.65)
          cv = askP ? 2 * xf : c0 - xf
          ask = askP ? AB : A2s
          stem = '<p>' + formEq + ' &nbsp;&nbsp;&nbsp;&nbsp; <i>K</i><sub>c</sub> = ' + KS + '</p><p>At a certain temperature the reaction represented by the equation has the equilibrium constant shown. A sealed container initially holds ' + C0 + ' M ' + A2s + ', ' + C0 + ' M ' + B2s + ', and no ' + AB + ', and the system reaches equilibrium at this temperature. What is the equilibrium concentration of ' + ask + '?</p>'
          sol = '<p>ICE table (M): ' + A2s + ' ' + C0 + ' − <i>x</i>, ' + B2s + ' ' + C0 + ' − <i>x</i>, ' + AB + ' 2<i>x</i>.</p><p>(2<i>x</i>)<sup>2</sup>/(' + C0 + ' − <i>x</i>)<sup>2</sup> = ' + KS + ' is a perfect square: 2<i>x</i>/(' + C0 + ' − <i>x</i>) = √' + KS + ' = ' + h.sig(rr, 3) + ', so <i>x</i> = ' + h.sig(rr, 3) + ' × ' + C0 + '/(2 + ' + h.sig(rr, 3) + ') = ' + h.sig(xf, 3) + ' M.' + (askP ? ' [' + AB + '] = 2<i>x</i> = ' + M(cv) + '.' : ' [' + A2s + '] = ' + C0 + ' − <i>x</i> = ' + M(cv) + '.') + '</p>'
          var xA = c0 * rr / (1 + rr), xB = c0 * K / (2 + K)
          function val2(xx) { return askP ? 2 * xx : c0 - xx }
          add(val2(xA), 'This writes the ' + AB + ' term as <i>x</i><sup>2</sup> instead of (2<i>x</i>)<sup>2</sup>. Two ' + AB + ' form for each ' + A2s + ' used, so [' + AB + '] = 2<i>x</i> and the square root of <i>K</i> equals 2<i>x</i>/(' + C0 + ' − <i>x</i>).')
          add(val2(xB), 'This forgets to take the square root of <i>K</i>: it solves 2<i>x</i>/(' + C0 + ' − <i>x</i>) = ' + KS + '. Taking the square root of both sides of the perfect square gives ' + h.sig(rr, 3) + ' on the right.')
          if (askP) { add(xf, 'This is <i>x</i>, the amount of ' + A2s + ' that reacts. Each ' + A2s + ' that reacts forms two ' + AB + ', so [' + AB + '] = 2<i>x</i>.'); add(c0 - xf, 'This is the equilibrium concentration of ' + A2s + ' (or ' + B2s + '), ' + C0 + ' − <i>x</i>. The question asks for [' + AB + '] = 2<i>x</i>.') }
          else { add(2 * xf, 'This is the equilibrium concentration of ' + AB + ', 2<i>x</i>. The question asks for [' + A2s + '] = ' + C0 + ' − <i>x</i>.'); add(xf, 'This is <i>x</i>, the amount of ' + A2s + ' that reacts, not the amount that remains. [' + A2s + '] = ' + C0 + ' − <i>x</i>.'); add(c0 - 2 * xf, 'This subtracts 2<i>x</i> from the initial ' + A2s + '. The coefficient of ' + A2s + ' is 1, so it falls by <i>x</i>; the 2 belongs to ' + AB + '.') }
          take = 'When the starting amounts make K a perfect square, take the square root of both sides and solve the linear equation; no approximation is needed.'
        }
      }
      return {
        stem: stem,
        correct: { text: M(cv), v: cv, why: type === 'square' ? 'Taking the square root of both sides of the perfect-square expression gives a linear equation in <i>x</i>, and the concentration asked for follows from the ICE table.' : 'The ICE table with the small-<i>x</i> approximation gives this value, and <i>x</i> is less than 5% of the initial concentration, so the approximation holds.' },
        wrong: apart(cv, pool, 0.05),
        solution: sol,
        takeaway: take
      }
    }
  })
  // ---- 7.11 Ksp and molar solubility ----
  // Salts with Ksp at 25°C (author guide section 10, plus a few standard table values): a cations and b anions per formula unit.
  var KSP_SALTS = [
    { f: 'AgCl', c: 'Ag^+', an: 'Cl^−', a: 1, b: 1, k: 1.8e-10 }, { f: 'AgBr', c: 'Ag^+', an: 'Br^−', a: 1, b: 1, k: 5.0e-13 },
    { f: 'AgI', c: 'Ag^+', an: 'I^−', a: 1, b: 1, k: 8.3e-17 }, { f: 'BaSO4', c: 'Ba^2+', an: 'SO4^2−', a: 1, b: 1, k: 1.1e-10 },
    { f: 'CaCO3', c: 'Ca^2+', an: 'CO3^2−', a: 1, b: 1, k: 3.4e-9 }, { f: 'PbSO4', c: 'Pb^2+', an: 'SO4^2−', a: 1, b: 1, k: 2.5e-8 },
    { f: 'SrSO4', c: 'Sr^2+', an: 'SO4^2−', a: 1, b: 1, k: 3.4e-7 }, { f: 'BaCrO4', c: 'Ba^2+', an: 'CrO4^2−', a: 1, b: 1, k: 1.2e-10 },
    { f: 'CaF2', c: 'Ca^2+', an: 'F^−', a: 1, b: 2, k: 3.9e-11 }, { f: 'PbI2', c: 'Pb^2+', an: 'I^−', a: 1, b: 2, k: 9.8e-9 },
    { f: 'Mg(OH)2', c: 'Mg^2+', an: 'OH^−', a: 1, b: 2, k: 5.6e-12 }, { f: 'PbCl2', c: 'Pb^2+', an: 'Cl^−', a: 1, b: 2, k: 1.7e-5 },
    { f: 'Ca(OH)2', c: 'Ca^2+', an: 'OH^−', a: 1, b: 2, k: 5.0e-6 }, { f: 'SrF2', c: 'Sr^2+', an: 'F^−', a: 1, b: 2, k: 4.3e-9 },
    { f: 'BaF2', c: 'Ba^2+', an: 'F^−', a: 1, b: 2, k: 1.8e-7 },
    { f: 'Ag2CrO4', c: 'Ag^+', an: 'CrO4^2−', a: 2, b: 1, k: 1.1e-12 }, { f: 'Ag2CO3', c: 'Ag^+', an: 'CO3^2−', a: 2, b: 1, k: 8.5e-12 },
    { f: 'Ag2SO4', c: 'Ag^+', an: 'SO4^2−', a: 2, b: 1, k: 1.2e-5 }
  ]
  /** "Ca^2+(aq) + 2 F^−(aq)" for a salt. */
  function ionsTxt(sl) { return E((sl.a > 1 ? sl.a + ' ' : '') + sl.c + '(aq) + ' + (sl.b > 1 ? sl.b + ' ' : '') + sl.an + '(aq)') }
  function kspExpr(sl) { return '[' + E(sl.c) + ']' + sup(sl.a) + '[' + E(sl.an) + ']' + sup(sl.b) }

  Gen.define({
    id: 'u7-ksp-solubility', topic: '7.11', skill: 'calc', difficulty: 2, title: 'Molar solubility from Ksp, Ksp from solubility (mol/L or g/L), for 1:1, 1:2 and 2:1 salts',
    make: function (h) {
      var mode = h.pick(['s', 's', 'ksp', 'ksp', 'gl', 'sgl'])
      var one = KSP_SALTS.filter(function (x) { return x.a + x.b === 2 }), three = KSP_SALTS.filter(function (x) { return x.a + x.b === 3 })
      var sl = h.pick(h.chance(mode === 's' || mode === 'sgl' ? 0.4 : 0.3) ? one : three), F = E(sl.f), t = sl.a + sl.b === 3
      var M = h.roundSig(h.mm(sl.f), 4), MS = h.sig(M, 4)
      function s2(x) { return h.sig(x, 2) }
      function s3(x) { return h.sig(x, 3) }
      // the ion with coefficient 2 (for 1:2 and 2:1 salts)
      var two = t ? (sl.a === 2 ? E(sl.c) : E(sl.an)) : '', oneIon = t ? (sl.a === 2 ? E(sl.an) : E(sl.c)) : ''
      var eq = F + '(s) ⇌ ' + ionsTxt(sl), expr = kspExpr(sl)
      var form = t ? (sl.a === 2 ? '(2<i>s</i>)<sup>2</sup>(<i>s</i>)' : '(<i>s</i>)(2<i>s</i>)<sup>2</sup>') + ' = 4<i>s</i><sup>3</sup>' : '(<i>s</i>)(<i>s</i>) = <i>s</i><sup>2</sup>'
      var setup = F + '(s) ⇌ ' + ionsTxt(sl) + '. If <i>s</i> mol/L dissolves, ' + (t ? '[' + oneIon + '] = <i>s</i> and [' + two + '] = 2<i>s</i>' : '[' + E(sl.c) + '] = [' + E(sl.an) + '] = <i>s</i>') + ', so <i>K</i><sub>sp</sub> = ' + expr + ' = ' + form + '.'
      var pool = []
      function addTo(list, v, why, unit) { if (isFinite(v) && v > 0) list.push({ text: s2(v) + (unit || ''), v: v, why: why }) }
      var KspT = '<i>K</i><sub>sp</sub>'
      /** Wrong molar solubilities from a given Ksp value k (shown as KS): [value, why]. */
      function sMistakes(k, KS) {
        if (!t) return [
          [k, 'This forgets the square root. ' + KspT + ' = <i>s</i><sup>2</sup>, so <i>s</i> = √' + KS + ', not ' + KS + ' itself.'],
          [k / 2, 'This writes ' + KspT + ' as the sum [' + E(sl.c) + '] + [' + E(sl.an) + '] = 2<i>s</i>. ' + KspT + ' is the product of the ion concentrations: ' + KspT + ' = <i>s</i><sup>2</sup>.'],
          [Math.cbrt(k / 4), 'This uses ' + KspT + ' = 4<i>s</i><sup>3</sup>, which belongs to a salt with three ions per formula unit. ' + F + ' gives one ' + E(sl.c) + ' and one ' + E(sl.an) + ', so ' + KspT + ' = <i>s</i><sup>2</sup>.'],
          [2 * Math.sqrt(k), 'This is the total concentration of dissolved ions, [' + E(sl.c) + '] + [' + E(sl.an) + '] = 2<i>s</i>. The molar solubility is the amount of ' + F + ' that dissolves per liter, <i>s</i> = √' + KS + '.'],
          [Math.cbrt(k), 'This takes the cube root of ' + KspT + '. For a 1:1 salt ' + KspT + ' = <i>s</i><sup>2</sup>, so the square root is needed.']
        ]
        return [
          [Math.sqrt(k), 'This treats ' + F + ' like a 1:1 salt, ' + KspT + ' = <i>s</i><sup>2</sup>. ' + F + ' releases one ' + oneIon + ' and two ' + two + ', so ' + KspT + ' = (<i>s</i>)(2<i>s</i>)<sup>2</sup> = 4<i>s</i><sup>3</sup>.'],
          [Math.cbrt(k), 'This writes ' + KspT + ' = <i>s</i><sup>3</sup>, forgetting that [' + two + '] = 2<i>s</i> must be squared: (2<i>s</i>)<sup>2</sup> = 4<i>s</i><sup>2</sup>, so ' + KspT + ' = 4<i>s</i><sup>3</sup>.'],
          [Math.cbrt(k / 2), 'This writes (2<i>s</i>)<sup>2</sup> as 2<i>s</i><sup>2</sup>, which gives ' + KspT + ' = 2<i>s</i><sup>3</sup>. Squaring 2<i>s</i> squares the 2 as well: (2<i>s</i>)<sup>2</sup> = 4<i>s</i><sup>2</sup>.'],
          [Math.sqrt(k / 2), 'This uses [' + two + '] = 2<i>s</i> without squaring it, ' + KspT + ' = (<i>s</i>)(2<i>s</i>) = 2<i>s</i><sup>2</sup>. Each concentration is raised to the power of its coefficient: ' + KspT + ' = (<i>s</i>)(2<i>s</i>)<sup>2</sup> = 4<i>s</i><sup>3</sup>.'],
          [2 * Math.cbrt(k / 4), 'This is [' + two + '] = 2<i>s</i>, the concentration of ' + two + ' in the saturated solution. The molar solubility of ' + F + ' is <i>s</i> itself.'],
          [Math.sqrt(k / 4), 'This takes a square root where a cube root is needed. From ' + KspT + ' = 4<i>s</i><sup>3</sup>, <i>s</i> = ∛(' + KS + '/4).']
        ]
      }
      /** Wrong Ksp values from a molar solubility s (shown as SS). */
      function kMistakes(x, SS) {
        if (!t) return [
          [x, 'This sets ' + KspT + ' equal to the molar solubility. Each ion is at ' + SS + ' M, and ' + KspT + ' is their product: (' + SS + ')<sup>2</sup>.'],
          [2 * x, 'This adds the two ion concentrations, ' + SS + ' + ' + SS + '. ' + KspT + ' is the product of the ion concentrations, not their sum: (' + SS + ')<sup>2</sup>.'],
          [4 * x * x * x, 'This uses ' + KspT + ' = 4<i>s</i><sup>3</sup>, which belongs to a salt with three ions per formula unit. ' + F + ' gives one ' + E(sl.c) + ' and one ' + E(sl.an) + ', so ' + KspT + ' = <i>s</i><sup>2</sup>.'],
          [2 * x * x, 'This multiplies <i>s</i><sup>2</sup> by 2 because there are two ions. Each ion concentration is simply <i>s</i>, and ' + KspT + ' = [' + E(sl.c) + '][' + E(sl.an) + '] = <i>s</i><sup>2</sup>.']
        ]
        return [
          [x * x * x, 'This writes ' + KspT + ' = <i>s</i><sup>3</sup>, leaving out the factor 4. [' + two + '] = 2<i>s</i>, and (2<i>s</i>)<sup>2</sup> = 4<i>s</i><sup>2</sup>.'],
          [2 * x * x * x, 'This writes (2<i>s</i>)<sup>2</sup> as 2<i>s</i><sup>2</sup>. Squaring 2<i>s</i> squares the 2 as well, so ' + KspT + ' = 4<i>s</i><sup>3</sup>.'],
          [x * x, 'This treats ' + F + ' like a 1:1 salt, ' + KspT + ' = <i>s</i><sup>2</sup>. It releases one ' + oneIon + ' and two ' + two + ', so ' + KspT + ' = (<i>s</i>)(2<i>s</i>)<sup>2</sup> = 4<i>s</i><sup>3</sup>.'],
          [2 * x * x, 'This uses [' + two + '] = 2<i>s</i> without squaring it: (<i>s</i>)(2<i>s</i>) = 2<i>s</i><sup>2</sup>. The ' + two + ' concentration is raised to the power 2, its coefficient.'],
          [4 * x * x, 'This includes only the ' + two + ' term, (2<i>s</i>)<sup>2</sup>, and leaves out [' + oneIon + '] = <i>s</i>. ' + KspT + ' contains both ions: (<i>s</i>)(2<i>s</i>)<sup>2</sup> = 4<i>s</i><sup>3</sup>.']
        ]
      }
      function kOf(x) { return t ? 4 * x * x * x : x * x }
      function sOf(k) { return t ? Math.cbrt(k / 4) : Math.sqrt(k) }
      var KS = s2(sl.k), KR = /×/.test(KS) ? '(' + KS + ')' : KS, cv, stem, sol, take
      if (mode === 's' || mode === 'sgl') {
        var sv = sOf(sl.k), gl = sv * M
        if (mode === 's') {
          cv = sv
          sMistakes(sl.k, KS).forEach(function (m) { addTo(pool, m[0], m[1], ' M') })
          stem = '<p>The value of ' + KspT + ' for ' + F + ' is ' + KS + ' at 25°C. What is the molar solubility of ' + F + ' in pure water at 25°C?</p>'
          sol = '<p>' + setup + '</p><p>' + (t ? '4<i>s</i><sup>3</sup> = ' + KS + ', so <i>s</i> = ∛(' + KS + '/4) = ' + s2(sv) + ' M.' : '<i>s</i><sup>2</sup> = ' + KS + ', so <i>s</i> = √' + KS + ' = ' + s2(sv) + ' M.') + '</p>'
          take = 'Write K<sub>sp</sub> in terms of <i>s</i> using each ion’s coefficient (1:1 gives <i>s</i><sup>2</sup>; 1:2 or 2:1 gives 4<i>s</i><sup>3</sup>), then take the matching root.'
          return { stem: stem, correct: { text: s2(cv) + ' M', v: cv, why: KspT + ' = ' + form + ' for ' + F + ', so <i>s</i> = ' + (t ? '∛(' + KS + '/4)' : '√' + KR) + '.' }, wrong: apart(cv, pool, 0.05), solution: sol, takeaway: take }
        }
        if (h.sig(h.roundSig(sv, 3) * M, 2) !== h.sig(gl, 2)) return null
        cv = gl
        sMistakes(sl.k, KS).forEach(function (m) { addTo(pool, m[0] * M, m[1] + ' (The conversion with ' + MS + ' g/mol is right; the error is in the molar solubility.)', ' g/L') })
        addTo(pool, sv, 'This is the molar solubility in mol/L. To get grams per liter, multiply by the molar mass: ' + s3(sv) + ' mol/L × ' + MS + ' g/mol.', ' g/L')
        addTo(pool, sv / M, 'This divides the molar solubility by the molar mass. Moles are converted to grams by multiplying: ' + s3(sv) + ' mol/L × ' + MS + ' g/mol.', ' g/L')
        stem = '<p>The value of ' + KspT + ' for ' + F + ' (molar mass ' + MS + ' g/mol) is ' + KS + ' at 25°C. What is the solubility of ' + F + ' in pure water at 25°C, in grams per liter?</p>'
        sol = '<p>' + setup + '</p><p>' + (t ? '<i>s</i> = ∛(' + KS + '/4)' : '<i>s</i> = √' + KS) + ' = ' + s3(sv) + ' mol/L.</p><p>Solubility in g/L = ' + s3(sv) + ' mol/L × ' + MS + ' g/mol = ' + s2(gl) + ' g/L.</p>'
        return { stem: stem, correct: { text: s2(cv) + ' g/L', v: cv, why: 'The molar solubility from ' + KspT + ' = ' + form + ' is ' + s3(sv) + ' mol/L, and multiplying by ' + MS + ' g/mol gives grams per liter.' }, wrong: apart(cv, pool, 0.05), solution: sol,
          takeaway: 'Find the molar solubility from K<sub>sp</sub> first, then multiply by the molar mass to get grams per liter.' }
      }
      // Ksp from a measured solubility, in mol/L or g/L
      var sTrue = sOf(sl.k), sm, gG, GS
      if (mode === 'ksp') { sm = h.roundSig(sTrue * (0.9 + 0.2 * h.int(0, 10) / 10), 2) }
      else { gG = h.roundSig(sTrue * M * (0.9 + 0.2 * h.int(0, 10) / 10), 2); GS = s2(gG); sm = gG / M }
      if (mode === 'gl' && h.sig(kOf(h.roundSig(sm, 3)), 2) !== h.sig(kOf(sm), 2)) return null
      cv = kOf(sm)
      var SS = mode === 'ksp' ? s2(sm) : s3(sm)
      kMistakes(sm, SS).forEach(function (m) { addTo(pool, m[0], m[1]) })
      if (mode === 'gl') {
        addTo(pool, kOf(gG), 'This puts the solubility in grams per liter, ' + GS + ' g/L, straight into the ' + KspT + ' expression. Ion concentrations must be in mol/L: ' + GS + ' g/L ÷ ' + MS + ' g/mol = ' + SS + ' mol/L.')
        addTo(pool, kOf(gG * M), 'This multiplies the grams per liter by the molar mass. Grams are converted to moles by dividing: ' + GS + ' g/L ÷ ' + MS + ' g/mol = ' + SS + ' mol/L.')
      }
      stem = mode === 'ksp'
        ? '<p>The molar solubility of ' + F + ' in pure water at 25°C is ' + SS + ' mol/L. What is the value of ' + KspT + ' for ' + F + ' at 25°C?</p>'
        : '<p>A saturated solution of ' + F + ' (molar mass ' + MS + ' g/mol) in pure water at 25°C contains ' + GS + ' g of dissolved ' + F + ' per liter of solution. What is the value of ' + KspT + ' for ' + F + ' at 25°C?</p>'
      sol = (mode === 'gl' ? '<p>Convert the solubility to mol/L: <i>s</i> = ' + GS + ' g/L ÷ ' + MS + ' g/mol = ' + SS + ' mol/L.</p>' : '') + '<p>' + setup + '</p><p>' + KspT + ' = ' + (t ? '4(' + SS + ')<sup>3</sup>' : '(' + SS + ')<sup>2</sup>') + ' = ' + s2(cv) + '.</p>'
      return { stem: stem, correct: { text: s2(cv), v: cv, why: (mode === 'gl' ? 'With <i>s</i> = ' + SS + ' mol/L, ' : '') + KspT + ' = ' + form + ' gives this value.' }, wrong: apart(cv, pool, 0.05), solution: sol,
        takeaway: (mode === 'gl' ? 'Convert g/L to mol/L first; then write' : 'Write') + ' each ion concentration as its coefficient times <i>s</i> and raise it to that coefficient in K<sub>sp</sub>.' }
    }
  })
  // ---- 7.12 common-ion effect ----
  // Soluble sources of each ion: [formula, ions of that kind per formula unit, note]. sub2: the formula has a 2 on the OTHER ion.
  var CI_DONORS = {
    'Cl^−': [['NaCl', 1], ['KCl', 1], ['CaCl2', 2, 'sol'], ['MgCl2', 2, 'sol'], ['BaCl2', 2, 'sol']],
    'Br^−': [['NaBr', 1], ['KBr', 1]], 'I^−': [['KI', 1], ['NaI', 1]], 'F^−': [['NaF', 1], ['KF', 1]],
    'OH^−': [['NaOH', 1], ['Ba(OH)2', 2, 'sol']], 'Ag^+': [['AgNO3', 1]],
    'SO4^2−': [['Na2SO4', 1, 'sub2'], ['K2SO4', 1, 'sub2']], 'CrO4^2−': [['K2CrO4', 1, 'sub2'], ['Na2CrO4', 1, 'sub2']],
    'CO3^2−': [['Na2CO3', 1, 'sub2'], ['K2CO3', 1, 'sub2']],
    'Ba^2+': [['Ba(NO3)2', 1, 'sub2'], ['BaCl2', 1, 'sol2']], 'Ca^2+': [['Ca(NO3)2', 1, 'sub2'], ['CaCl2', 1, 'sol2']],
    'Pb^2+': [['Pb(NO3)2', 1, 'sub2']], 'Mg^2+': [['Mg(NO3)2', 1, 'sub2'], ['MgCl2', 1, 'sol2']], 'Sr^2+': [['Sr(NO3)2', 1, 'sub2']]
  }
  // Donors that cannot be dissolved at every listed concentration at 25°C (Ba(OH)2 saturates near 0.27 M, Ba(NO3)2 near 0.39 M).
  var CI_MAXC = { 'Ba(OH)2': 0.20, 'Ba(NO3)2': 0.30 }
  var CI_SALTS = ['AgCl', 'AgBr', 'BaSO4', 'CaCO3', 'PbSO4', 'CaF2', 'PbI2', 'Mg(OH)2', 'PbCl2', 'SrF2', 'Ag2CrO4', 'Ag2CO3']

  Gen.define({
    id: 'u7-common-ion', topic: '7.12', also: ['7.11'], skill: 'calc', difficulty: 3, title: 'Molar solubility of a slightly soluble salt in a solution that contains a common ion',
    make: function (h) {
      var sl = KSP_SALTS.filter(function (x) { return x.f === h.pick(CI_SALTS) })[0]
      if (!sl) return null
      var onCat = h.chance(0.5), ion = onCat ? sl.c : sl.an, other = onCat ? sl.an : sl.c
      var list = CI_DONORS[ion]
      if (!list) return null
      var dn = h.pick(list), k = dn[1], n = onCat ? sl.a : sl.b, m = onCat ? sl.b : sl.a, Ksp = sl.k
      // stoichiometric notes are tested below; the common ion must stay essentially unchanged (n·s under 5% of it)
      var c, C, sv, tries
      for (tries = 0; tries < 30; tries++) {
        c = h.pick([0.010, 0.020, 0.025, 0.050, 0.10, 0.15, 0.20, 0.25, 0.30, 0.40, 0.50].filter(function (v) { return v <= (CI_MAXC[dn[0]] || 1) })); C = k * c
        sv = Math.pow(Ksp / Math.pow(C, n), 1 / m) / m
        if (n * sv < 0.05 * C) break
      }
      if (tries >= 30) return null
      function s2(x) { return h.sig(x, 2) }
      var F = E(sl.f), X = E(ion), Y = E(other), D = E(dn[0]), CS = s2(c), CC = s2(C), KS = s2(Ksp), KspT = '<i>K</i><sub>sp</sub>'
      var pool = []
      function add(v, why) { if (isFinite(v) && v > 0) pool.push({ text: s2(v) + ' M', v: v, why: why }) }
      function solve(Cx, nn, mm, div) { return Math.pow(Ksp / Math.pow(Cx, nn), 1 / mm) / (div === undefined ? mm : div) }
      var Yterm = m > 1 ? '(' + m + '<i>s</i>)' + sup(m) : '<i>s</i>', Xterm = n > 1 ? '(' + CC + ')' + sup(n) : '(' + CC + ')'
      var setupEq = KspT + ' = [' + (onCat ? X : Y) + ']' + sup(onCat ? n : m) + '[' + (onCat ? Y : X) + ']' + sup(onCat ? m : n)
      var subst = onCat ? Xterm + Yterm : Yterm + Xterm
      var s0 = Math.pow(Ksp / (Math.pow(sl.a, sl.a) * Math.pow(sl.b, sl.b)), 1 / (sl.a + sl.b))
      add(s0, 'This is the solubility in pure water, which ignores the ' + CC + ' M ' + X + ' already in solution. The common ion stays in the ' + KspT + ' expression and pushes the dissolving equilibrium to the left, so the solubility is much lower.')
      if (n > 1) add(solve(C, 1, m), 'This leaves out the exponent on [' + X + ']. Its coefficient in the dissolving equation is ' + n + ', so the term is (' + CC + ')' + sup(n) + ', not ' + CC + '.')
      if (n > 1) add(solve(n * C, n, m), 'This multiplies the ' + X + ' concentration by its coefficient before squaring it, as if the salt supplied the ' + n + '. The ' + X + ' comes almost entirely from ' + D + ', so [' + X + '] = ' + CC + ' M and the term is (' + CC + ')' + sup(n) + '.')
      if (m > 1) {
        add(solve(C, n, m, 1), 'This writes [' + Y + '] as <i>s</i> instead of ' + m + '<i>s</i>. Each formula unit of ' + F + ' releases ' + m + ' ' + Y + ', so the term is (' + m + '<i>s</i>)' + sup(m) + ' = ' + Math.pow(m, m) + '<i>s</i>' + sup(m) + '.')
        add(Ksp / (m * Math.pow(C, n)), 'This uses ' + m + '<i>s</i> for [' + Y + '] but does not square it, so ' + KspT + ' = ' + m + '<i>s</i> × ' + Xterm + '. The concentration of ' + Y + ' is raised to the power of its coefficient: (' + m + '<i>s</i>)' + sup(m) + '.')
        add(m * sv, 'This is the concentration of ' + Y + ', ' + m + '<i>s</i>. The molar solubility of ' + F + ' is <i>s</i>, the amount of the salt that dissolves per liter.')
      }
      if (k > 1) add(solve(c, n, m), 'This takes [' + X + '] to be ' + CS + ' M, the concentration of ' + D + '. Each formula unit of ' + D + ' supplies ' + k + ' ' + X + ', so [' + X + '] = ' + k + ' × ' + CS + ' = ' + CC + ' M.')
      if (dn[2] === 'sub2') add(solve(2 * c, n, m), 'This doubles the ' + X + ' concentration because of the subscript 2 in ' + D + '. That 2 belongs to the other ion; each ' + D + ' supplies only one ' + X + ', so [' + X + '] = ' + CC + ' M.')
      if (n === 1 && m === 1) add(Math.sqrt(Ksp / C), 'This takes a square root, as in the pure-water calculation where ' + KspT + ' = <i>s</i><sup>2</sup>. Here only [' + Y + '] equals <i>s</i>, so ' + KspT + ' = (' + CC + ')<i>s</i> and <i>s</i> = ' + KS + ' ÷ ' + CC + ' with no root.')
      if (n === 1) add(solve(C, 2, m), 'This squares the ' + X + ' concentration, as if the square from the pure-water expression carried over. ' + X + ' has a coefficient of 1 in the dissolving equation, so its term is ' + CC + ', not (' + CC + ')<sup>2</sup>.')
      add(Math.pow(Ksp * Math.pow(C, n), 1 / m) / m, 'This multiplies ' + KspT + ' by the ' + X + ' term instead of dividing by it. Solving ' + KspT + ' = ' + subst + ' for <i>s</i> puts ' + Xterm + ' in the denominator.')
      var note = dn[2] === 'sol' || dn[2] === 'sol2' ? ' (' + D + ' is a soluble salt)' : ''
      var solveTxt = m > 1 ? Math.pow(m, m) + '<i>s</i>' + sup(m) + ' = ' + KS + ' ÷ ' + Xterm + ', so <i>s</i> = ' + (m === 2 ? '½√(' + KS + ' ÷ ' + Xterm + ')' : '') : '<i>s</i> = ' + KS + ' ÷ ' + Xterm
      return {
        stem: '<p>The value of ' + KspT + ' for ' + F + ' is ' + KS + ' at 25°C. What is the molar solubility of ' + F + ' at 25°C in a ' + CS + ' M solution of ' + D + note + '? Assume that the amount of ' + F + ' that dissolves does not change the ' + X + ' concentration appreciably.</p>',
        correct: { text: s2(sv) + ' M', v: sv, why: 'With [' + X + '] = ' + CC + ' M from the ' + D + ', ' + KspT + ' = ' + subst + ' = ' + KS + ' gives <i>s</i> = ' + s2(sv) + ' M, far below the solubility in pure water.' },
        wrong: apart(sv, pool, 0.05),
        solution: '<p>' + D + ' is fully dissociated, so [' + X + '] = ' + (k > 1 ? k + ' × ' + CS + ' = ' : '') + CC + ' M before any ' + F + ' dissolves. If <i>s</i> mol/L of ' + F + ' dissolves, [' + Y + '] = ' + (m > 1 ? m + '<i>s</i>' : '<i>s</i>') + ' and [' + X + '] = ' + CC + ' + ' + (n > 1 ? n + '<i>s</i>' : '<i>s</i>') + ' ≈ ' + CC + ' M.</p><p>' + setupEq + ': ' + KS + ' = ' + subst + '. ' + solveTxt + ' = ' + s2(sv) + ' M. (In pure water the solubility would be ' + s2(s0) + ' M.)</p>',
        takeaway: 'Put the common-ion concentration from the soluble salt into K<sub>sp</sub> (with its coefficient as the exponent) and solve for s; K<sub>sp</sub> itself does not change.'
      }
    }
  })
  // ---- 7.9 Le Châtelier's principle ----
  // ΔH° from the ΔH°f values in the author guide where available; s: species that are pure solids.
  var LC_RX = [
    { eq: 'N2(g) + 3 H2(g) ⇌ 2 NH3(g)', dH: -92, r: ['N2', 'H2'], p: ['NH3'], ng: [4, 2] },
    { eq: '2 SO2(g) + O2(g) ⇌ 2 SO3(g)', dH: -198, r: ['SO2', 'O2'], p: ['SO3'], ng: [3, 2] },
    { eq: 'N2O4(g) ⇌ 2 NO2(g)', dH: 57, r: ['N2O4'], p: ['NO2'], ng: [1, 2] },
    { eq: 'PCl5(g) ⇌ PCl3(g) + Cl2(g)', dH: 88, r: ['PCl5'], p: ['PCl3', 'Cl2'], ng: [1, 2] },
    { eq: 'H2(g) + I2(g) ⇌ 2 HI(g)', dH: -9.4, r: ['H2', 'I2'], p: ['HI'], ng: [2, 2] },
    { eq: 'CO(g) + 3 H2(g) ⇌ CH4(g) + H2O(g)', dH: -206, r: ['CO', 'H2'], p: ['CH4', 'H2O'], ng: [4, 2] },
    { eq: 'CaCO3(s) ⇌ CaO(s) + CO2(g)', dH: 178, r: ['CaCO3'], p: ['CaO', 'CO2'], ng: [0, 1], s: ['CaCO3', 'CaO'] },
    { eq: 'C(s) + H2O(g) ⇌ CO(g) + H2(g)', dH: 131, r: ['C', 'H2O'], p: ['CO', 'H2'], ng: [1, 2], s: ['C'] },
    { eq: 'CO(g) + H2O(g) ⇌ CO2(g) + H2(g)', dH: -41, r: ['CO', 'H2O'], p: ['CO2', 'H2'], ng: [2, 2] },
    { eq: 'N2(g) + O2(g) ⇌ 2 NO(g)', dH: 181, r: ['N2', 'O2'], p: ['NO'], ng: [2, 2] },
    { eq: '2 NO(g) + O2(g) ⇌ 2 NO2(g)', dH: -114, r: ['NO', 'O2'], p: ['NO2'], ng: [3, 2] },
    { eq: 'CO(g) + 2 H2(g) ⇌ CH3OH(g)', dH: -91, r: ['CO', 'H2'], p: ['CH3OH'], ng: [3, 1] }
  ]

  Gen.define({
    id: 'u7-lechatelier', topic: '7.9', also: ['7.10'], skill: 'concept', difficulty: 2, title: 'Le Châtelier: direction of shift, amount of a species and the value of K after a stress',
    make: function (h) {
      var rx = h.pick(LC_RX), solids = rx.s || [], all = rx.r.concat(rx.p)
      var gases = all.filter(function (x) { return solids.indexOf(x) < 0 })
      var stresses = ['add', 'add', 'remove', 'compress', 'expand', 'heat', 'cool', 'heat', 'cool', 'inert', 'cat'].concat(solids.length ? ['solid', 'solid'] : [])
      var st = h.pick(stresses), Z = null
      if (st === 'add' || st === 'remove') Z = h.pick(gases)
      if (st === 'solid') Z = h.pick(solids)
      function side(x) { return rx.p.indexOf(x) >= 0 ? 1 : -1 }
      function st8(x) { return E(x) + (solids.indexOf(x) >= 0 ? '(s)' : '(g)') }
      var dn = rx.ng[1] - rx.ng[0], endo = rx.dH > 0, few = dn < 0 ? 1 : dn > 0 ? -1 : 0
      var sc, kc
      if (st === 'add') { sc = -side(Z); kc = 0 } else if (st === 'remove') { sc = side(Z); kc = 0 }
      else if (st === 'compress') { sc = few; kc = 0 } else if (st === 'expand') { sc = -few; kc = 0 }
      else if (st === 'heat') { sc = endo ? 1 : -1; kc = sc } else if (st === 'cool') { sc = endo ? -1 : 1; kc = sc }
      else { sc = 0; kc = 0 }
      var mode = h.chance(0.5) ? 'shift' : 'amount', Y = null
      if (mode === 'amount') { var cand = all.filter(function (x) { return x !== Z }); Y = h.pick(cand.filter(function (x) { return solids.indexOf(x) < 0 }).length && h.chance(0.8) ? cand.filter(function (x) { return solids.indexOf(x) < 0 }) : cand) }
      var DIRW = { '1': 'to the right', '-1': 'to the left' }, KW = { '1': 'increases', '-1': 'decreases', '0': 'does not change' }
      function txt(sv, kv) {
        if (mode === 'shift') return (sv === 0 ? 'The equilibrium does not shift' : 'The equilibrium shifts ' + DIRW[sv]) + ', and the value of <i>K</i> ' + KW[kv] + '.'
        var a = sv * side(Y)
        return 'The amount of ' + st8(Y) + ' ' + (a === 0 ? 'does not change' : a > 0 ? 'increases' : 'decreases') + ', and the value of <i>K</i> ' + KW[kv] + '.'
      }
      var heat = endo ? 'a reactant' : 'a product', dHs = (rx.dH > 0 ? '+' : '−') + Math.abs(rx.dH)
      var n0 = rx.ng[0], n1 = rx.ng[1], molTxt = n0 + ' mol of gas on the left and ' + n1 + ' mol on the right'
      var cands = []
      function c(sv, kv, why) { cands.push({ sv: sv, kv: kv, why: why }) }
      var Zs = Z ? st8(Z) : '', Qdir = Z ? ((st === 'add') === (side(Z) < 0) ? 'smaller' : 'larger') : ''
      if (st === 'add' || st === 'remove') {
        var verb = st === 'add' ? 'Adding' : 'Removing'
        c(sc, sc, 'The direction of the shift is correct, but K does not change. ' + verb + ' ' + Zs + ' changes Q, not K; at constant temperature K keeps the same value and the system shifts until Q equals it again.')
        c(-sc, 0, 'This runs Le Châtelier’s principle backward. ' + verb + ' ' + Zs + ' makes Q ' + Qdir + ' than K, so the net reaction goes ' + DIRW[sc] + ', ' + (st === 'add' ? 'using up part of the added ' : 'replacing part of the removed ') + Zs + '.')
        c(0, 0, 'K is indeed unchanged, but the equilibrium still shifts. ' + verb + ' ' + Zs + ' makes Q ' + Qdir + ' than K, so the mixture is no longer at equilibrium and the net reaction goes ' + DIRW[sc] + ' until Q = K.')
        c(0, sc, 'This treats the change in Q as a change in K. K depends only on temperature; ' + verb.toLowerCase() + ' ' + Zs + ' makes Q ' + Qdir + ' than K, and the amounts shift ' + DIRW[sc] + ' to restore Q = K.')
      } else if (st === 'compress' || st === 'expand') {
        var cw = st === 'compress' ? 'Decreasing' : 'Increasing'
        if (dn !== 0) {
          c(-sc, 0, 'This shifts toward the side with ' + (st === 'compress' ? 'more' : 'fewer') + ' moles of gas. ' + cw + ' the volume ' + (st === 'compress' ? 'raises' : 'lowers') + ' the partial pressures of all the gases, and the system shifts toward the side with ' + (st === 'compress' ? 'fewer' : 'more') + ' moles of gas (' + molTxt + ').')
          c(sc, sc, 'The direction of the shift is correct, but K does not change. A volume change at constant temperature changes Q, not K.')
          c(0, 0, 'K is unchanged, but the equilibrium does shift. With ' + molTxt + ', changing the volume changes the numerator and denominator of Q by different factors, so Q no longer equals K.')
          c(0, sc, 'This treats the change in Q as a change in K. Only temperature changes K; the volume change makes Q ≠ K, and the system shifts ' + DIRW[sc] + ' toward the side with ' + (st === 'compress' ? 'fewer' : 'more') + ' moles of gas.')
        } else {
          var up = st === 'compress' ? 1 : -1
          c(up, 0, 'This assumes that ' + (st === 'compress' ? 'compressing a mixture always favors the products' : 'expanding a mixture always favors the reactants') + '. Here there are ' + molTxt + ', so the volume change multiplies the numerator and denominator of Q by the same factor and Q still equals K.')
          c(-up, 0, 'This predicts a shift although both sides have the same number of moles of gas (' + molTxt + '). The volume change affects the numerator and denominator of Q equally, so there is no shift.')
          c(0, up, 'This lets the pressure change alter K. At constant temperature K does not change, and with ' + molTxt + ' Q is unchanged too.')
          c(up, up, 'This treats a pressure change like a temperature change that alters K and favors one side. K depends only on temperature, and with ' + molTxt + ' Q still equals K, so nothing shifts.')
        }
      } else if (st === 'heat' || st === 'cool') {
        var raise = st === 'heat'
        c(sc, 0, 'The direction of the shift is correct, but a temperature change is the one stress that changes K. For ' + (endo ? 'an endothermic' : 'an exothermic') + ' reaction K ' + (endo ? 'increases' : 'decreases') + ' as the temperature rises, so here K ' + KW[kc] + '.')
        c(-sc, -sc, 'This puts heat on the wrong side. ΔH° is ' + (endo ? 'positive, so heat is a reactant' : 'negative, so heat is a product') + '; ' + (raise ? 'adding' : 'removing') + ' heat shifts the equilibrium ' + DIRW[sc] + ' and K ' + KW[kc] + '.')
        c(0, 0, 'This assumes that temperature affects only the rates. ' + (raise ? 'Heating' : 'Cooling') + ' changes the forward and reverse rates by different amounts, so K ' + KW[kc] + ' and the equilibrium shifts ' + DIRW[sc] + '.')
        c(0, kc, 'This changes K without changing the amounts. Once K changes, the old amounts give Q ≠ K, so the equilibrium must shift ' + DIRW[sc] + '.')
      } else if (st === 'inert') {
        if (few) c(few, 0, 'This assumes that the higher total pressure pushes the equilibrium toward fewer moles of gas. At constant volume the added argon does not change the partial pressures (or concentrations) of the reacting gases, so Q still equals K.')
        c(1, 0, 'This assumes that the added gas speeds up the forward reaction. Argon does not react and does not appear in Q; at constant volume the partial pressures of the reacting gases are unchanged, so there is no shift.')
        c(-1, 0, 'This treats the added argon like an added product that pushes the equilibrium back. Argon is not part of the reaction and does not appear in Q, so Q still equals K.')
        c(0, 1, 'This lets the higher total pressure change K. Only temperature changes K, and at constant volume the partial pressures of the reacting gases do not change.')
      } else if (st === 'cat') {
        c(1, 0, 'This assumes that a catalyst speeds up only the forward reaction. A catalyst lowers the activation energy of the forward and reverse reactions equally, so equilibrium is reached sooner but its position does not change.')
        c(1, 1, 'This assumes that a catalyst makes the products more favored and increases K. A catalyst changes neither ΔH° nor the relative stability of reactants and products, so K is unchanged.')
        c(-1, 0, 'This assumes that a catalyst speeds up the reverse reaction more. It provides a new pathway for both directions, lowering both activation energies by the same amount, so there is no net shift.')
        c(0, 1, 'This assumes that a catalyst changes K. K depends only on temperature; a catalyst only helps the system reach the same equilibrium faster.')
      } else {
        var t = -side(Z)
        c(t, 0, 'This treats the solid like a gas whose concentration rises. A pure solid is left out of Q and K, so adding more ' + Zs + ' does not change Q and there is no shift.')
        c(t, t, 'This treats the added solid as if it changed both the position of equilibrium and K. A pure solid does not appear in Q or K, so neither changes.')
        c(-t, 0, 'This predicts a shift toward the side that contains ' + Zs + '. Adding a substance never shifts an equilibrium toward itself, and a pure solid does not even appear in Q, so adding it changes nothing.')
        c(0, 1, 'This lets the extra solid change K. K depends only on temperature, and a pure solid is not part of the expression.')
      }
      if (mode === 'amount' && (st === 'compress' || st === 'expand') && sc * side(Y) !== (st === 'compress' ? 1 : -1)) {
        var a2 = st === 'compress' ? 1 : -1
        cands.push({ a: a2, kv: 0, why: 'This confuses concentration with amount. ' + (st === 'compress' ? 'Compressing raises the concentration of every gas' : 'Expanding lowers the concentration of every gas') + ', but the number of moles of ' + st8(Y) + ' changes only through the shift, which goes ' + (sc === 0 ? 'nowhere here' : DIRW[sc]) + '.' })
      }
      var rightTxt = txt(sc, kc), seen = {}, wrong = []
      seen[rightTxt] = 1
      cands.forEach(function (w) {
        var t2 = w.a !== undefined ? 'The amount of ' + st8(Y) + ' ' + (w.a > 0 ? 'increases' : 'decreases') + ', and the value of <i>K</i> ' + KW[w.kv] + '.' : txt(w.sv, w.kv)
        if (seen[t2]) return
        seen[t2] = 1
        var map = ''
        if (mode === 'amount' && w.a === undefined) map = ' (' + (w.sv === 0 ? 'With no shift, the amount of ' + E(Y) + ' would stay the same.' : 'A shift ' + DIRW[w.sv] + ' would ' + (w.sv * side(Y) > 0 ? 'increase' : 'decrease') + ' the amount of ' + E(Y) + '.') + ')'
        wrong.push({ text: t2, why: w.why + map })
      })
      // stem
      var cont = st === 'compress' || st === 'expand' ? 'a cylinder fitted with a movable piston' : 'a closed rigid container'
      var stress = {
        add: 'Additional ' + Zs + ' is injected into the container while the temperature is held constant.',
        remove: 'Some of the ' + Zs + ' is removed from the container while the temperature is held constant.',
        compress: 'The piston is pushed in, decreasing the volume, while the temperature is held constant.',
        expand: 'The piston is pulled out, increasing the volume, while the temperature is held constant.',
        heat: 'The temperature of the container is increased.', cool: 'The temperature of the container is decreased.',
        inert: 'Argon gas, which does not react with any of the substances, is added to the container while the temperature is held constant.',
        cat: 'A catalyst for the reaction is added to the container while the temperature is held constant.',
        solid: 'Additional ' + Zs + ' is added to the container while the temperature is held constant. (The volume of the added solid is negligible.)'
      }[st]
      var q = mode === 'shift' ? 'Which of the following correctly describes the shift in the equilibrium, if any, and the value of the equilibrium constant, <i>K</i>, after equilibrium is reestablished?'
        : 'Which of the following correctly describes the amount (in moles) of ' + st8(Y) + ' and the value of the equilibrium constant, <i>K</i>, after equilibrium is reestablished, compared with the original equilibrium?'
      // solution
      var why1
      if (st === 'add' || st === 'remove') why1 = (st === 'add' ? 'Adding ' : 'Removing ') + Zs + ', ' + (side(Z) < 0 ? 'a reactant' : 'a product') + ', makes Q ' + Qdir + ' than K. The net reaction proceeds ' + DIRW[sc] + ' until Q = K again. K depends only on temperature, so it does not change.'
      else if (st === 'compress' || st === 'expand') why1 = (st === 'compress' ? 'Decreasing the volume raises' : 'Increasing the volume lowers') + ' the partial pressure of every gas. ' + (dn === 0 ? 'With ' + molTxt + ', the numerator and denominator of Q change by the same factor, so Q still equals K and there is no shift.' : 'With ' + molTxt + ', Q no longer equals K, and the system shifts toward the side with ' + (st === 'compress' ? 'fewer' : 'more') + ' moles of gas, ' + DIRW[sc] + '.') + ' At constant temperature K does not change.'
      else if (st === 'heat' || st === 'cool') why1 = 'ΔH° = ' + dHs + ' kJ/mol<sub>rxn</sub>, so heat acts as ' + heat + '. ' + (st === 'heat' ? 'Adding' : 'Removing') + ' heat shifts the equilibrium ' + DIRW[sc] + '. Because the temperature changed, K itself changes: K of ' + (endo ? 'an endothermic' : 'an exothermic') + ' reaction ' + (endo ? 'increases' : 'decreases') + ' as the temperature rises, so here K ' + KW[kc] + '.'
      else if (st === 'inert') why1 = 'At constant volume, the added argon raises the total pressure but leaves the number of moles and the volume available to each reacting gas unchanged, so their partial pressures and Q do not change. Q still equals K: no shift, and K is unchanged.'
      else if (st === 'cat') why1 = 'A catalyst lowers the activation energies of the forward and reverse reactions by the same amount, so both rates increase by the same factor. Equilibrium is reached sooner, but the equilibrium amounts and K are unchanged.'
      else why1 = 'A pure solid does not appear in Q or K, because its concentration is constant. Adding ' + Zs + ' therefore leaves Q equal to K: there is no shift, and K does not change.'
      var why2 = mode === 'amount' ? ' ' + E(Y) + ' is ' + (side(Y) > 0 ? 'a product' : 'a reactant') + (sc === 0 ? ', so its amount does not change.' : ', so the shift ' + DIRW[sc] + (sc * side(Y) > 0 ? ' increases' : ' decreases') + ' its amount.') : ''
      return {
        stem: '<p>' + E(rx.eq) + ' &nbsp;&nbsp;&nbsp;&nbsp; Δ<i>H</i>° = ' + dHs + ' kJ/mol<sub>rxn</sub></p><p>The reaction represented by the equation is at equilibrium in ' + cont + '. ' + stress + ' ' + q + '</p>',
        correct: { text: rightTxt, why: why1 + why2 },
        wrong: wrong,
        solution: '<p>Le Châtelier’s principle: a system at equilibrium responds to a stress by shifting in the direction that partly offsets it, and only a change in temperature changes the value of K.</p><p>' + why1 + why2 + '</p>',
        takeaway: {
          add: 'Adding or removing a reactant or product changes Q, not K; the system shifts until Q = K again.', remove: 'Adding or removing a reactant or product changes Q, not K; the system shifts until Q = K again.',
          compress: 'A volume change shifts the equilibrium toward fewer (compression) or more (expansion) moles of gas, and does nothing if both sides have equal moles; K is unchanged.',
          expand: 'A volume change shifts the equilibrium toward fewer (compression) or more (expansion) moles of gas, and does nothing if both sides have equal moles; K is unchanged.',
          heat: 'Treat heat as a reactant (endothermic) or a product (exothermic); temperature is the only stress that changes K.', cool: 'Treat heat as a reactant (endothermic) or a product (exothermic); temperature is the only stress that changes K.',
          inert: 'An inert gas added at constant volume leaves every partial pressure, Q and K unchanged, so there is no shift.',
          cat: 'A catalyst speeds up both directions equally: equilibrium comes sooner, but the amounts and K do not change.',
          solid: 'Pure solids and liquids are left out of Q and K, so adding more of one causes no shift.'
        }[st]
      }
    }
  })
})(typeof window !== 'undefined' ? window : globalThis)
