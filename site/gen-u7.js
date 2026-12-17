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
        takeaway: 'Compute Q exactly like K; if Q < K the net reaction goes right, if Q > K it goes left, and if Q = K the mixture is at equilibrium.'.replace('Q < K', 'Q &lt; K').replace('Q > K', 'Q &gt; K')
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
      var x = xmax * h.step(0.15, 0.8, 0.01), m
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
      function add(v, why) { pool.push({ text: h.sig(v, 3), v: v, why: why }) }
      // initial instead of equilibrium values for the reactants
      var kInit = Kfrom(function (s) { return isP[s[0]] ? cOf(s) : init[s[0]] / V })
      add(kInit, 'This uses the initial ' + (mode === 'moles' ? 'concentrations' : qty + 's') + ' of the reactants with the equilibrium value' + (rx.p.length > 1 ? 's' : '') + ' of the product' + (rx.p.length > 1 ? 's' : '') + '. ' + Ksym + ' must be calculated entirely from equilibrium values, so the amounts that reacted have to be subtracted first.')
      // every species changes by the same amount as the measured one (mole ratio ignored)
      if (all.some(function (s) { return s[1] !== meas[1] })) {
        var same = {}, ok = true
        all.forEach(function (s) { var a = isP[s[0]] ? dm : init[s[0]] - dm; if (a <= 0) ok = false; same[s[0]] = a / V })
        if (ok) add(Kfrom(function (s) { return same[s[0]] }), 'This gives every species the same change as ' + name + ', ' + DM + ' ' + u + ', ignoring the coefficients. The changes are in the mole ratio of the balanced equation: with ' + (meas[1] > 1 ? meas[1] + '<i>x</i>' : '<i>x</i>') + ' = ' + DM + ' ' + u + ' for ' + name + ', <i>x</i> = ' + XS + ' ' + u + ' and each species changes by its coefficient times <i>x</i>.')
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
      var given = rx.r.map(function (s) { return g3(init[s[0]]) + ' ' + u + ' ' + E(s[0]) }), gv = given.length > 1 ? given.slice(0, -1).join(', ') + ' and ' + given[given.length - 1] : given[0]
      var none = rx.p.map(function (s) { return E(s[0]) }).join(' or ')
      var stem
      if (mode === 'conc') stem = '<p>' + E(rx.eq) + '</p><p>A reaction mixture that initially contains ' + gv.replace(/ M /g, ' M ') + ' and no ' + none + ' is allowed to reach equilibrium in a sealed vessel at a certain temperature. At equilibrium, [' + name + '] = ' + g3(m) + ' M. What is the value of ' + Ksym + ' at this temperature?</p>'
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
        solution: '<p>ICE table (' + u + '): the changes are ' + chg + '. ' + findX + '.</p><p>Equilibrium amounts: ' + eqs + '.</p>' + conv + '<p>' + Ksym + ' = ' + expr + ' = ' + subTxt(cOf) + ' = ' + K3 + '.</p>',
        takeaway: 'Use the one measured change to find x, get every other change from the coefficients, and put only equilibrium concentrations (mol/L) or pressures into K.'
      }
    }
  })
})(typeof window !== 'undefined' ? window : globalThis)
