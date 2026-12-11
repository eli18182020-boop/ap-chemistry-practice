/* Unit 4 generators: limiting reactant, percent yield, titration, precipitate mass from mixed solutions, oxidation numbers, gas stoichiometry and redox agents. */
(function (g) {
  'use strict'
  var Gen = g.Gen

  // ---- shared helpers ----
  // A term of an equation is [coefficient, formula, state, name, charge]; name and charge are optional.
  function term(h, t) { return (t[0] > 1 ? t[0] : '') + h.f(t[1], t[4]) + (t[2] ? '(' + t[2] + ')' : '') }
  function eqn(h, L, R) { return L.map(function (t) { return term(h, t) }).join(' + ') + ' → ' + R.map(function (t) { return term(h, t) }).join(' + ') }
  /** Three significant figures for given data; a whole number that ends in zero gets a decimal point ("250." g). */
  function d3(h, x) { var s = h.sig(x, 3); return /^\d\d0$/.test(s) ? s + '.' : s }
  /** Keeps the wrong choices whose values are positive and clearly different (by more than tol) from the key and from each other. */
  function apart(cv, pool, tol) {
    var out = []
    pool.forEach(function (w) {
      if (!w || typeof w.v !== 'number' || !isFinite(w.v) || w.v <= 0) return
      if (Math.abs(w.v - cv) <= tol * Math.max(Math.abs(cv), Math.abs(w.v))) return
      if (out.some(function (k) { return Math.abs(w.v - k.v) <= tol * Math.max(Math.abs(k.v), Math.abs(w.v)) })) return
      out.push(w)
    })
    return out
  }

  /** Worked solutions print intermediate values with one guard digit (4 significant figures), each computed from the printed value
      before it, so a student who redoes the printed arithmetic gets the printed numbers. */
  function r4(h, x) { return h.roundSig(x, 4) }
  /** True when the answer recomputed from the printed intermediates has the same 3-significant-figure text as the exact answer;
      make() returns null otherwise and the framework draws new data. */
  function same3(h, exact, fromShown) { return h.sig(exact, 3) === h.sig(fromShown, 3) }

  /** tools/test-gen.mjs rejects any question whose text contains the word "NaN" (its check for a failed calculation), which the
      formula NaN3 also contains (NaNO3 does not, because a letter follows). Entries with NaN3 are kept below but are not used until that check is fixed. */
  function usable(list) { return list.filter(function (r) { return !/NaN(?![A-Za-z])/.test(JSON.stringify(r)) }) }

  // ---- 4.5 limiting reactant ----
  var LIM = [
    { L: [[2, 'Al', 's', 'aluminum'], [3, 'Cl2', 'g', 'chlorine gas']], R: [[2, 'AlCl3', 's', 'aluminum chloride']] },
    { L: [[1, 'N2', 'g', 'nitrogen gas'], [3, 'H2', 'g', 'hydrogen gas']], R: [[2, 'NH3', 'g', 'ammonia']] },
    { L: [[2, 'Mg', 's', 'magnesium'], [1, 'O2', 'g', 'oxygen gas']], R: [[2, 'MgO', 's', 'magnesium oxide']] },
    { L: [[1, 'Fe2O3', 's', 'iron(III) oxide'], [3, 'CO', 'g', 'carbon monoxide']], R: [[2, 'Fe', 's', 'iron'], [3, 'CO2', 'g', 'carbon dioxide']] },
    { L: [[4, 'NH3', 'g', 'ammonia'], [5, 'O2', 'g', 'oxygen gas']], R: [[4, 'NO', 'g', 'nitrogen monoxide'], [6, 'H2O', 'g', 'water vapor']] },
    { L: [[1, 'P4', 's', 'white phosphorus'], [6, 'Cl2', 'g', 'chlorine gas']], R: [[4, 'PCl3', 'l', 'phosphorus trichloride']] },
    { L: [[1, 'TiCl4', 'g', 'titanium(IV) chloride'], [2, 'Mg', 'l', 'magnesium']], R: [[1, 'Ti', 's', 'titanium'], [2, 'MgCl2', 'l', 'magnesium chloride']] },
    { L: [[1, 'CaC2', 's', 'calcium carbide'], [2, 'H2O', 'l', 'water']], R: [[1, 'C2H2', 'g', 'ethyne'], [1, 'Ca(OH)2', 's', 'calcium hydroxide']] },
    { L: [[1, 'SiO2', 's', 'silicon dioxide'], [3, 'C', 's', 'carbon']], R: [[1, 'SiC', 's', 'silicon carbide'], [2, 'CO', 'g', 'carbon monoxide']] },
    { L: [[2, 'Al', 's', 'aluminum'], [1, 'Fe2O3', 's', 'iron(III) oxide']], R: [[1, 'Al2O3', 's', 'aluminum oxide'], [2, 'Fe', 'l', 'iron']] },
    { L: [[1, 'CS2', 'l', 'carbon disulfide'], [3, 'O2', 'g', 'oxygen gas']], R: [[1, 'CO2', 'g', 'carbon dioxide'], [2, 'SO2', 'g', 'sulfur dioxide']] },
    { L: [[2, 'C2H6', 'g', 'ethane'], [7, 'O2', 'g', 'oxygen gas']], R: [[4, 'CO2', 'g', 'carbon dioxide'], [6, 'H2O', 'g', 'water vapor']] },
    { L: [[1, 'C3H8', 'g', 'propane'], [5, 'O2', 'g', 'oxygen gas']], R: [[3, 'CO2', 'g', 'carbon dioxide'], [4, 'H2O', 'g', 'water vapor']] },
    { L: [[3, 'Mg', 's', 'magnesium'], [1, 'N2', 'g', 'nitrogen gas']], R: [[1, 'Mg3N2', 's', 'magnesium nitride']] },
    { L: [[2, 'Fe', 's', 'iron'], [3, 'Cl2', 'g', 'chlorine gas']], R: [[2, 'FeCl3', 's', 'iron(III) chloride']] },
    { L: [[1, 'CO', 'g', 'carbon monoxide'], [2, 'H2', 'g', 'hydrogen gas']], R: [[1, 'CH3OH', 'g', 'methanol']] },
    { L: [[2, 'H2S', 'g', 'hydrogen sulfide'], [3, 'O2', 'g', 'oxygen gas']], R: [[2, 'SO2', 'g', 'sulfur dioxide'], [2, 'H2O', 'g', 'water vapor']] },
    { L: [[4, 'Al', 's', 'aluminum'], [3, 'O2', 'g', 'oxygen gas']], R: [[2, 'Al2O3', 's', 'aluminum oxide']] },
    { L: [[1, 'Cr2O3', 's', 'chromium(III) oxide'], [2, 'Al', 's', 'aluminum']], R: [[1, 'Al2O3', 's', 'aluminum oxide'], [2, 'Cr', 'l', 'chromium']] },
    { L: [[2, 'NO', 'g', 'nitrogen monoxide'], [1, 'O2', 'g', 'oxygen gas']], R: [[2, 'NO2', 'g', 'nitrogen dioxide']] },
    { L: [[2, 'SO2', 'g', 'sulfur dioxide'], [1, 'O2', 'g', 'oxygen gas']], R: [[2, 'SO3', 'g', 'sulfur trioxide']] },
    { L: [[1, 'B2O3', 's', 'boron oxide'], [3, 'Mg', 's', 'magnesium']], R: [[2, 'B', 's', 'boron'], [3, 'MgO', 's', 'magnesium oxide']] },
    { L: [[2, 'Na', 's', 'sodium'], [1, 'Cl2', 'g', 'chlorine gas']], R: [[2, 'NaCl', 's', 'sodium chloride']] },
    { L: [[2, 'Cu', 's', 'copper'], [1, 'S', 's', 'sulfur']], R: [[1, 'Cu2S', 's', 'copper(I) sulfide']] },
    { L: [[2, 'H2', 'g', 'hydrogen gas'], [1, 'O2', 'g', 'oxygen gas']], R: [[2, 'H2O', 'l', 'water']] }
  ]

  Gen.define({
    id: 'u4-limiting', topic: '4.5', skill: 'calc', difficulty: 3, title: 'Limiting reactant: theoretical yield or excess reactant left over',
    make: function (h) {
      var rx = h.pick(LIM), A = rx.L[0], B = rx.L[1], MA = h.mm(A[1]), MB = h.mm(B[1])
      var xi = h.step(6, 48, 0.5) / Math.max(A[0] * MA, B[0] * MB), r = h.step(1.25, 2.1, 0.05), aExcess = h.chance(0.5)
      var mA = h.roundSig(xi * A[0] * MA * (aExcess ? r : 1), 3), mB = h.roundSig(xi * B[0] * MB * (aExcess ? 1 : r), 3)
      var nA = mA / MA, nB = mB / MB
      if (Math.max(nA / A[0], nB / B[0]) / Math.min(nA / A[0], nB / B[0]) < 1.18) return null
      var aLim = nA / A[0] < nB / B[0]
      var Lr = aLim ? A : B, Er = aLim ? B : A, mL = aLim ? mA : mB, mE = aLim ? mB : mA, ML = aLim ? MA : MB, ME = aLim ? MB : MA, nL = mL / ML, nE = mE / ME
      var l = Lr[0], e = Er[0], fL = h.f(Lr[1]), fE = h.f(Er[1]), sML = h.sig(ML, 4), sME = h.sig(ME, 4), smL = d3(h, mL), smE = d3(h, mE)
      var equation = '<p>' + eqn(h, rx.L, rx.R) + '</p>'
      var intro = '<p>A reaction vessel initially contains ' + d3(h, mA) + ' g of ' + A[3] + ', ' + h.f(A[1]) + ', and ' + d3(h, mB) + ' g of ' + B[3] + ', ' + h.f(B[1]) + ', which react according to the equation shown below.</p>' + equation
      // printed intermediates (4 significant figures, each from the printed value before it)
      var dML = r4(h, ML), dME = r4(h, ME), dnL = r4(h, mL / dML), dnE = r4(h, mE / dME), s4nL = h.sig(dnL, 4), s4nE = h.sig(dnE, 4)
      var molesLine = smL + ' g ' + fL + ' ÷ ' + sML + ' g/mol = ' + s4nL + ' mol ' + fL + ' and ' + smE + ' g ' + fE + ' ÷ ' + sME + ' g/mol = ' + s4nE + ' mol ' + fE
      var needE = nL * e / l, dneedE = r4(h, dnL * e / l) // moles of the excess reactant that react
      var whyLim = 'All of the ' + fL + ' would need ' + s4nL + ' mol × ' + e + '/' + l + ' = ' + h.sig(dneedE, 4) + ' mol ' + fE + ', and ' + s4nE + ' mol is available, so ' + fL + ' is used up first and is the limiting reactant.'
      // why a student might take the excess reactant as limiting
      var lure = mE < mL ? ' because it has the smaller mass (' + smE + ' g compared with ' + smL + ' g)' : nE < nL ? ' because it has fewer moles (' + h.sig(nE, 3) + ' mol compared with ' + h.sig(nL, 3) + ' mol)' : ''

      if (h.chance(0.55)) {
        var P = h.pick(rx.R), p = P[0], MP = h.mm(P[1]), fP = h.f(P[1]), sMP = h.sig(MP, 4)
        var nP = nL * p / l, y = nP * MP, yE = nE * p / e * MP, U = ' g'
        var dnP = r4(h, dnL * p / l), dnPE = r4(h, dnE * p / e), s4nP = h.sig(dnP, 4), s4nPE = h.sig(dnPE, 4)
        if (!same3(h, y, dnP * r4(h, MP))) return null
        var wrong = [
          { text: h.sig(yE, 3) + U, v: yE, must: true, why: 'This is the mass of ' + fP + ' that ' + smE + ' g of ' + fE + ' could form, ' + h.sig(nE * p / e, 3) + ' mol. Treating ' + fE + ' as limiting' + lure + ' is the error: the ' + fL + ' runs out after only ' + h.sig(nP, 3) + ' mol of ' + fP + ' has formed.' },
          { text: h.sig(mA + mB, 3) + U, v: mA + mB, why: 'This adds the two reactant masses, ' + d3(h, mA) + ' g + ' + d3(h, mB) + ' g. Mass is conserved, but some ' + fE + ' is left over' + (rx.R.length > 1 ? ' and ' + fP + ' is not the only product' : '') + ', so the reactant masses do not all end up in the ' + fP + '.' },
          { text: h.sig(nP, 3) + U, v: nP, why: 'This is the number of moles of ' + fP + ' that form, ' + h.sig(nP, 3) + ' mol, not a mass. It still has to be multiplied by the molar mass of ' + fP + ', ' + sMP + ' g/mol.' }
        ]
        if (p !== l) {
          wrong.push({ text: h.sig(nL * MP, 3) + U, v: nL * MP, why: 'This assumes that 1 mol of ' + fL + ' forms 1 mol of ' + fP + ': ' + h.sig(nL, 3) + ' mol × ' + sMP + ' g/mol. The coefficients give ' + p + ' mol ' + fP + ' for every ' + l + ' mol ' + fL + ', so the mole ratio ' + p + '/' + l + ' must be applied.' })
          wrong.push({ text: h.sig(nL * l / p * MP, 3) + U, v: nL * l / p * MP, why: 'This multiplies the ' + h.sig(nL, 3) + ' mol of ' + fL + ' by ' + l + '/' + p + ', the mole ratio upside down. The coefficient of the substance wanted, ' + fP + ', goes on top: ' + p + '/' + l + '.' })
          wrong.push({ text: h.sig(mL * p / l, 3) + U, v: mL * p / l, why: 'This applies the coefficient ratio ' + p + '/' + l + ' directly to the ' + smL + ' g of ' + fL + '. Coefficients compare moles, not grams, so the mass must be converted to moles before the ratio is used.' })
        }
        if (l > 1) wrong.push({ text: h.sig(y / l, 3) + U, v: y / l, why: 'This divides the mass of ' + fL + ' by ' + l + ' × ' + sML + ' g/mol, as if the coefficient were part of the molar mass. A molar mass is for 1 mol; the coefficient is used only in the mole ratio.' })
        wrong.push({ text: h.sig(y + yE, 3) + U, v: y + yE, why: 'This adds the mass of ' + fP + ' that each reactant could form on its own, ' + h.sig(y, 3) + ' g + ' + h.sig(yE, 3) + ' g. Both reactants are needed for every formula unit of product, so only the smaller amount can form.' })
        return {
          stem: intro + '<p>What is the theoretical yield of ' + P[3] + ', ' + fP + '?</p>',
          correct: { text: h.sig(y, 3) + U, v: y, why: fL + ' is the limiting reactant, because ' + s4nL + ' mol of it can form only ' + s4nP + ' mol of ' + fP + ' while the ' + fE + ' could form ' + s4nPE + ' mol; ' + s4nP + ' mol × ' + sMP + ' g/mol gives this mass.' },
          wrong: apart(y, wrong, 0.04),
          solution: '<p>Convert each mass to moles: ' + molesLine + '.</p><p>Find the amount of ' + fP + ' each could form: ' + s4nL + ' mol ' + fL + ' × ' + p + '/' + l + ' = ' + s4nP + ' mol, and ' + s4nE + ' mol ' + fE + ' × ' + p + '/' + e + ' = ' + s4nPE + ' mol. The smaller amount is the most that can form, so ' + fL + ' is the limiting reactant.</p><p>Theoretical yield = ' + s4nP + ' mol × ' + sMP + ' g/mol = ' + h.sig(y, 3) + ' g of ' + fP + '.</p>',
          takeaway: 'Convert both reactants to moles, find how much product each could form, and base the yield on the smaller amount.'
        }
      }

      // Leftover masses are differences, so they are reported to the decimal place of the given masses.
      function dec(x) { return x >= 100 ? 0 : x >= 10 ? 1 : x >= 1 ? 2 : 3 }
      function rnd(x, d) { return +h.fix(x, d).replace('−', '-') }
      var dE = dec(mE), dL = dec(mL), used = rnd(needE * ME, dE), left = h.clean(mE - used), sUsed = h.fix(used, dE), sLeft = h.fix(left, dE)
      if (rnd(dneedE * dME, dE) !== used) return null
      function ch(lim, other, grams) { return lim + ' is limiting, and ' + grams + ' g of ' + other + ' remains unreacted.' }
      var nums = [
        { v: rnd(mE - mL, dE), why: 'The limiting reactant is right, but this subtracts the two masses, ' + smE + ' g − ' + smL + ' g. The reactants are not consumed gram for gram; the ' + h.sig(nL, 3) + ' mol of ' + fL + ' consumes ' + h.sig(needE, 3) + ' mol of ' + fE + ', which is ' + sUsed + ' g.' },
        { v: used, why: 'The limiting reactant is right, but ' + sUsed + ' g is the mass of ' + fE + ' that reacts, not the mass that remains. It must be subtracted from the ' + smE + ' g that was present at the start.' }
      ]
      if (e !== l) {
        nums.push({ v: rnd(mE - nL * ME, dE), why: 'The limiting reactant is right, but this assumes that ' + fL + ' and ' + fE + ' react in a 1-to-1 mole ratio, so that ' + h.sig(nL, 3) + ' mol of ' + fE + ' is consumed. The equation requires ' + e + ' mol ' + fE + ' for every ' + l + ' mol ' + fL + ', which is ' + h.sig(needE, 3) + ' mol.' })
        nums.push({ v: rnd(mE - nL * l / e * ME, dE), why: 'The limiting reactant is right, but the mole ratio is upside down: ' + h.sig(nL, 3) + ' mol × ' + l + '/' + e + ' was used for the ' + fE + ' consumed. The coefficient of ' + fE + ' goes on top, giving ' + h.sig(needE, 3) + ' mol consumed.' })
      }
      var pool = apart(left, nums, 0.08).map(function (w) { return { text: ch(fL, fE, h.fix(w.v, dE)), why: w.why } })
      var needL = rnd(nE * l / e * ML, dL), short = h.clean(needL - mL), diff = h.clean(mL - mE) // needL: mass of the limiting reactant that all of the excess reactant would require
      function far(a, b) { return Math.abs(a - b) > 0.08 * Math.max(Math.abs(a), Math.abs(b)) }
      if (far(short, left)) pool.push({ text: ch(fE, fL, h.fix(short, dL)), why: 'Using up all ' + smE + ' g of ' + fE + ' would require ' + h.fix(needL, dL) + ' g of ' + fL + ', which is ' + h.fix(short, dL) + ' g more than is present. That shortfall shows that ' + fL + ' runs out first; it is not a leftover mass of ' + fL + '.' })
      pool.push({ text: ch(fE, fL, sLeft), why: 'The roles are reversed. The ' + sLeft + ' g that remains is ' + fE + ', the excess reactant; ' + fL + ' is completely consumed. Choosing ' + fE + ' as limiting' + lure + ' ignores the mole ratio in the equation.' })
      if (diff > 0 && far(diff, left) && far(diff, short)) pool.push({ text: ch(fE, fL, h.fix(diff, Math.min(dE, dL))), why: 'This picks ' + fE + ' as limiting because it has the smaller mass and then subtracts the masses, ' + smL + ' g − ' + smE + ' g. Reactants are compared in moles through the coefficients: ' + h.sig(nL, 3) + ' mol of ' + fL + ' needs ' + h.sig(needE, 3) + ' mol of ' + fE + '.' })
      return {
        stem: intro + '<p>Which of the following identifies the limiting reactant and gives the mass of the other reactant that remains when the reaction is complete?</p>',
        correct: { text: ch(fL, fE, sLeft), why: whyLim + ' The reaction consumes ' + sUsed + ' g of ' + fE + ', which leaves ' + smE + ' g − ' + sUsed + ' g.' },
        wrong: pool,
        solution: '<p>Convert each mass to moles: ' + molesLine + '.</p><p>' + whyLim + '</p><p>Mass of ' + fE + ' consumed = ' + h.sig(dneedE, 4) + ' mol × ' + sME + ' g/mol = ' + sUsed + ' g. Mass remaining = ' + smE + ' g − ' + sUsed + ' g = ' + sLeft + ' g of ' + fE + '.</p>',
        takeaway: 'Identify the limiting reactant in moles using the coefficients, then subtract the mass of excess reactant consumed from the mass that was present.'
      }
    }
  })

  // ---- 4.5 percent yield ----
  // g: index of the reactant whose mass is given; p: index of the product; ex: the reactant in excess (none for a decomposition).
  var PY = [
    { L: [[1, 'Fe2O3', 's', 'iron(III) oxide'], [3, 'CO', 'g']], R: [[2, 'Fe', 's', 'iron'], [3, 'CO2', 'g']], g: 0, p: 0, ex: 'carbon monoxide' },
    { L: [[1, 'CaCO3', 's', 'calcium carbonate']], R: [[1, 'CaO', 's', 'calcium oxide'], [1, 'CO2', 'g']], g: 0, p: 0 },
    { L: [[1, 'C7H6O3', 's', 'salicylic acid'], [1, 'C4H6O3', 'l']], R: [[1, 'C9H8O4', 's', 'aspirin'], [1, 'HC2H3O2', 'l']], g: 0, p: 0, ex: 'acetic anhydride' },
    { L: [[1, 'N2', 'g', 'nitrogen gas'], [3, 'H2', 'g']], R: [[2, 'NH3', 'g', 'ammonia']], g: 0, p: 0, ex: 'hydrogen gas' },
    { L: [[1, 'CuO', 's', 'copper(II) oxide'], [1, 'H2', 'g']], R: [[1, 'Cu', 's', 'copper'], [1, 'H2O', 'g']], g: 0, p: 0, ex: 'hydrogen gas' },
    { L: [[2, 'NaHCO3', 's', 'sodium hydrogen carbonate']], R: [[1, 'Na2CO3', 's', 'sodium carbonate'], [1, 'H2O', 'g'], [1, 'CO2', 'g']], g: 0, p: 0 },
    { L: [[1, 'WO3', 's', 'tungsten(VI) oxide'], [3, 'H2', 'g']], R: [[1, 'W', 's', 'tungsten'], [3, 'H2O', 'g']], g: 0, p: 0, ex: 'hydrogen gas' },
    { L: [[1, 'SiO2', 's', 'silicon dioxide'], [2, 'C', 's']], R: [[1, 'Si', 'l', 'silicon'], [2, 'CO', 'g']], g: 0, p: 0, ex: 'carbon' },
    { L: [[1, 'TiCl4', 'g', 'titanium(IV) chloride'], [2, 'Mg', 'l']], R: [[1, 'Ti', 's', 'titanium'], [2, 'MgCl2', 'l']], g: 0, p: 0, ex: 'magnesium' },
    { L: [[1, 'CO', 'g', 'carbon monoxide'], [2, 'H2', 'g']], R: [[1, 'CH3OH', 'g', 'methanol']], g: 0, p: 0, ex: 'hydrogen gas' },
    { L: [[2, 'ZnS', 's', 'zinc sulfide'], [3, 'O2', 'g']], R: [[2, 'ZnO', 's', 'zinc oxide'], [2, 'SO2', 'g']], g: 0, p: 0, ex: 'oxygen gas' },
    { L: [[1, 'P4', 's', 'white phosphorus'], [6, 'Cl2', 'g']], R: [[4, 'PCl3', 'l', 'phosphorus trichloride']], g: 0, p: 0, ex: 'chlorine gas' },
    { L: [[1, 'C2H4', 'g', 'ethene'], [1, 'H2O', 'g']], R: [[1, 'C2H5OH', 'g', 'ethanol']], g: 0, p: 0, ex: 'steam' },
    { L: [[1, 'CaO', 's', 'calcium oxide'], [3, 'C', 's']], R: [[1, 'CaC2', 's', 'calcium carbide'], [1, 'CO', 'g']], g: 0, p: 0, ex: 'carbon' },
    { L: [[2, 'Al', 's', 'aluminum'], [3, 'Br2', 'l']], R: [[2, 'AlBr3', 's', 'aluminum bromide']], g: 0, p: 0, ex: 'bromine' },
    { L: [[4, 'NH3', 'g', 'ammonia'], [5, 'O2', 'g']], R: [[4, 'NO', 'g', 'nitrogen monoxide'], [6, 'H2O', 'g']], g: 0, p: 0, ex: 'oxygen gas' },
    { L: [[2, 'KClO3', 's', 'potassium chlorate']], R: [[2, 'KCl', 's', 'potassium chloride'], [3, 'O2', 'g', 'oxygen gas']], g: 0, p: 1 },
    { L: [[3, 'Mg', 's', 'magnesium'], [1, 'N2', 'g']], R: [[1, 'Mg3N2', 's', 'magnesium nitride']], g: 0, p: 0, ex: 'nitrogen gas' },
    { L: [[1, 'Cr2O3', 's', 'chromium(III) oxide'], [2, 'Al', 's']], R: [[1, 'Al2O3', 's'], [2, 'Cr', 'l', 'chromium']], g: 0, p: 1, ex: 'aluminum' },
    { L: [[3, 'H2', 'g'], [1, 'N2', 'g', 'nitrogen gas']], R: [[2, 'NH3', 'g', 'ammonia']], g: 1, p: 0, ex: 'hydrogen gas' },
    { L: [[2, 'SO2', 'g', 'sulfur dioxide'], [1, 'O2', 'g']], R: [[2, 'SO3', 'g', 'sulfur trioxide']], g: 0, p: 0, ex: 'oxygen gas' }
  ]

  Gen.define({
    id: 'u4-percent-yield', topic: '4.5', skill: 'calc', difficulty: 2, title: 'Percent yield, expected actual yield, or reactant needed for a stated yield',
    make: function (h) {
      var rx = h.pick(PY), X = rx.L[rx.g], P = rx.R[rx.p], x = X[0], p = P[0], MX = h.mm(X[1]), MP = h.mm(P[1])
      var fX = h.f(X[1]), fP = h.f(P[1]), sMX = h.sig(MX, 4), sMP = h.sig(MP, 4), equation = '<p>' + eqn(h, rx.L, rx.R) + '</p>'
      var mode = h.pick(['percent', 'percent', 'actual', 'actual', 'needed'])
      var m = h.roundSig(h.step(2, 60, 0.25), 3), sm = d3(h, m), n = m / MX, nP = n * p / x, theo = nP * MP
      var ratioNote = 'The equation gives ' + p + ' mol ' + fP + ' for every ' + x + ' mol ' + fX
      // printed intermediates (4 significant figures, each from the printed value before it)
      var dMX = r4(h, MX), dMP = r4(h, MP), dn = r4(h, m / dMX), dnP = r4(h, dn * p / x), dtheo = r4(h, dnP * dMP), s4theo = h.sig(dtheo, 4)
      var theoLine = sm + ' g ' + fX + ' ÷ ' + sMX + ' g/mol = ' + h.sig(dn, 4) + ' mol ' + fX + '; ' + h.sig(dn, 4) + ' mol × ' + p + '/' + x + ' = ' + h.sig(dnP, 4) + ' mol ' + fP + '; ' + h.sig(dnP, 4) + ' mol × ' + sMP + ' g/mol = ' + s4theo + ' g ' + fP
      var wrong, U = ' g'

      if (mode === 'percent') {
        var act = h.roundSig(theo * h.step(28, 93, 0.5) / 100, 3), sa = d3(h, act), pct = act / theo * 100
        if (pct > 97 || !same3(h, pct, act / dtheo * 100)) return null
        wrong = [
          { text: h.sig(100 - pct, 3) + '%', v: 100 - pct, why: 'This is the percentage of the theoretical yield that was <i>not</i> obtained, (' + h.sig(theo, 3) + ' g − ' + sa + ' g) ÷ ' + h.sig(theo, 3) + ' g. Percent yield is the actual yield divided by the theoretical yield.' },
          { text: h.sig(theo / act * 100, 3) + '%', v: theo / act * 100, why: 'This divides the theoretical yield, ' + h.sig(theo, 3) + ' g, by the actual yield, ' + sa + ' g. The actual yield goes on top, and a percent yield cannot be greater than 100% for a pure product.' },
          { text: h.sig(act / m * 100, 3) + '%', v: act / m * 100, why: 'This divides the mass of ' + fP + ' obtained by the mass of ' + fX + ' used, ' + sa + ' g ÷ ' + sm + ' g. The comparison must be with the theoretical yield of ' + fP + ', ' + h.sig(theo, 3) + ' g, found by stoichiometry.' }
        ]
        if (p !== x) {
          wrong.push({ text: h.sig(act / (n * MP) * 100, 3) + '%', v: act / (n * MP) * 100, why: 'This uses a theoretical yield of ' + h.sig(n * MP, 3) + ' g, found by assuming that 1 mol of ' + fX + ' forms 1 mol of ' + fP + '. ' + ratioNote + ', so the theoretical yield is ' + h.sig(theo, 3) + ' g.' })
          wrong.push({ text: h.sig(act / (n * x / p * MP) * 100, 3) + '%', v: act / (n * x / p * MP) * 100, why: 'This uses a theoretical yield of ' + h.sig(n * x / p * MP, 3) + ' g, found with the mole ratio upside down (' + x + '/' + p + '). ' + ratioNote + ', so the ratio is ' + p + '/' + x + ' and the theoretical yield is ' + h.sig(theo, 3) + ' g.' })
        }
        if (x > 1) wrong.push({ text: h.sig(pct * x, 3) + '%', v: pct * x, why: 'This uses a theoretical yield of ' + h.sig(theo / x, 3) + ' g, found by dividing the mass of ' + fX + ' by ' + x + ' × ' + sMX + ' g/mol. The coefficient is not part of the molar mass; it belongs only in the mole ratio.' })
        // Several choices above 100% would give the answer away, so at most one is offered.
        var over = false
        wrong = apart(pct, wrong, 0.04).filter(function (w) { if (w.v <= 100) return true; if (over || w.v > 200) return false; over = true; return true })
        return {
          stem: '<p>In an experiment, ' + sm + ' g of ' + X[3] + ', ' + fX + ', ' + (rx.ex ? 'is allowed to react with excess ' + rx.ex : 'is decomposed by heating') + ', and ' + sa + ' g of ' + P[3] + ', ' + fP + ', is obtained. The reaction is represented by the equation shown below.</p>' + equation + '<p>What is the percent yield of ' + fP + '?</p>',
          correct: { text: h.sig(pct, 3) + '%', v: pct, why: 'The theoretical yield from ' + sm + ' g of ' + fX + ' is ' + s4theo + ' g of ' + fP + ', and ' + sa + ' g ÷ ' + s4theo + ' g × 100 gives this percent yield.' },
          wrong: wrong,
          solution: '<p>Find the theoretical yield: ' + theoLine + '.</p><p>Percent yield = actual yield ÷ theoretical yield × 100 = ' + sa + ' g ÷ ' + s4theo + ' g × 100 = ' + h.sig(pct, 3) + '%.</p>',
          takeaway: 'Percent yield compares the mass actually obtained with the theoretical yield from stoichiometry, never with the mass of reactant.'
        }
      }

      var py = h.step(45, 95, 0.5), sp = h.sig(py, 3) + '%', fr = py / 100, cond = '<p>Under certain conditions, the reaction represented by the equation shown below has a percent yield of ' + sp + '.</p>' + equation
      if (mode === 'actual') {
        var a = theo * fr
        if (!same3(h, a, dtheo * fr)) return null
        wrong = [
          { text: h.sig(theo, 3) + U, v: theo, why: 'This is the theoretical yield, the mass of ' + fP + ' that would form if the yield were 100%. Only ' + sp + ' of it is obtained, so it must be multiplied by ' + h.sig(fr, 3) + '.' },
          { text: h.sig(theo / fr, 3) + U, v: theo / fr, why: 'This divides the theoretical yield, ' + h.sig(theo, 3) + ' g, by ' + h.sig(fr, 3) + '. The actual yield is smaller than the theoretical yield, so the theoretical yield must be multiplied by ' + h.sig(fr, 3) + '.' },
          { text: h.sig(theo * (1 - fr), 3) + U, v: theo * (1 - fr), why: 'This is the mass of ' + fP + ' that is <i>not</i> obtained, ' + h.sig(100 - py, 3) + '% of the theoretical yield of ' + h.sig(theo, 3) + ' g. The mass obtained is ' + sp + ' of the theoretical yield.' },
          { text: h.sig(m * fr, 3) + U, v: m * fr, why: 'This takes ' + sp + ' of the mass of ' + fX + ', ' + sm + ' g. The percent yield applies to the theoretical yield of ' + fP + ', ' + h.sig(theo, 3) + ' g, which comes from the mole ratio and the molar masses.' },
          { text: h.sig(nP * fr, 3) + U, v: nP * fr, why: 'This is the number of moles of ' + fP + ' expected, ' + h.sig(nP, 3) + ' mol × ' + h.sig(fr, 3) + ', not a mass. It must still be multiplied by the molar mass of ' + fP + ', ' + sMP + ' g/mol.' }
        ]
        if (p !== x) {
          wrong.push({ text: h.sig(n * MP * fr, 3) + U, v: n * MP * fr, why: 'This assumes that 1 mol of ' + fX + ' forms 1 mol of ' + fP + ', which gives a theoretical yield of ' + h.sig(n * MP, 3) + ' g. ' + ratioNote + ', so the theoretical yield is ' + h.sig(theo, 3) + ' g.' })
          wrong.push({ text: h.sig(n * x / p * MP * fr, 3) + U, v: n * x / p * MP * fr, why: 'This uses the mole ratio upside down (' + x + '/' + p + '), which gives a theoretical yield of ' + h.sig(n * x / p * MP, 3) + ' g. ' + ratioNote + ', so the theoretical yield is ' + h.sig(theo, 3) + ' g.' })
        }
        if (x > 1) wrong.push({ text: h.sig(a / x, 3) + U, v: a / x, why: 'This divides the mass of ' + fX + ' by ' + x + ' × ' + sMX + ' g/mol, as if the coefficient were part of the molar mass. The coefficient belongs only in the mole ratio, so the theoretical yield is ' + h.sig(theo, 3) + ' g.' })
        return {
          stem: cond + '<p>What mass of ' + P[3] + ', ' + fP + ', is expected when ' + sm + ' g of ' + X[3] + ', ' + fX + ', ' + (rx.ex ? 'reacts with excess ' + rx.ex : 'is decomposed by heating') + ' under these conditions?</p>',
          correct: { text: h.sig(a, 3) + U, v: a, why: 'The theoretical yield from ' + sm + ' g of ' + fX + ' is ' + s4theo + ' g of ' + fP + ', and ' + sp + ' of that mass, ' + s4theo + ' g × ' + h.sig(fr, 3) + ', is expected.' },
          wrong: apart(a, wrong, 0.04),
          solution: '<p>Find the theoretical yield: ' + theoLine + '.</p><p>Actual yield = theoretical yield × (percent yield ÷ 100) = ' + s4theo + ' g × ' + h.sig(fr, 3) + ' = ' + h.sig(a, 3) + ' g of ' + fP + '.</p>',
          takeaway: 'Find the theoretical yield by stoichiometry first, then multiply it by the percent yield written as a decimal.'
        }
      }

      // mode "needed": mass of reactant required to obtain a target mass of product
      var t = h.roundSig(h.step(4, 50, 0.25), 3), st = d3(h, t), tTheo = t / fr, nPt = tTheo / MP, nXt = nPt * x / p, need = nXt * MX
      var dtT = r4(h, t / fr), dnPt = r4(h, dtT / dMP), dnXt = r4(h, dnPt * x / p), s4tT = h.sig(dtT, 4), s4nPt = h.sig(dnPt, 4), s4nXt = h.sig(dnXt, 4)
      if (!same3(h, need, dnXt * dMX)) return null
      wrong = [
        { text: h.sig(need * fr, 3) + U, v: need * fr, why: 'This is the mass of ' + fX + ' that would give ' + st + ' g of ' + fP + ' if the yield were 100%. Because only ' + sp + ' of the theoretical yield is obtained, more reactant is needed: the reaction must be planned for ' + h.sig(tTheo, 3) + ' g of ' + fP + '.' },
        { text: h.sig(need * fr * fr, 3) + U, v: need * fr * fr, why: 'This multiplies the ' + st + ' g of ' + fP + ' by ' + h.sig(fr, 3) + ' before the stoichiometry. The theoretical yield must be larger than the mass actually obtained, so ' + st + ' g is divided by ' + h.sig(fr, 3) + ' to give ' + h.sig(tTheo, 3) + ' g.' },
        { text: h.sig(tTheo, 3) + U, v: tTheo, why: 'This is the theoretical yield of ' + fP + ' that the reaction must be planned for, ' + st + ' g ÷ ' + h.sig(fr, 3) + '. It still has to be converted to moles of ' + fP + ', then to moles and grams of ' + fX + '.' },
        { text: h.sig(nPt * p / x * MX, 3) + U, v: nPt * p / x * MX, why: 'This uses the mole ratio upside down (' + p + '/' + x + ') when converting moles of ' + fP + ' to moles of ' + fX + '. ' + ratioNote + ', so ' + h.sig(nPt, 3) + ' mol ' + fP + ' requires ' + h.sig(nXt, 3) + ' mol ' + fX + '.' },
        { text: h.sig(nPt * MX, 3) + U, v: nPt * MX, why: 'This assumes that 1 mol of ' + fP + ' comes from 1 mol of ' + fX + '. ' + ratioNote + ', so ' + h.sig(nPt, 3) + ' mol ' + fP + ' requires ' + h.sig(nXt, 3) + ' mol ' + fX + '.' },
        tTheo / MX * x / p * MP > 5 * need ? null : { text: h.sig(tTheo / MX * x / p * MP, 3) + U, v: tTheo / MX * x / p * MP, why: 'This uses the two molar masses in each other’s place: the mass of ' + fP + ' was divided by ' + sMX + ' g/mol and the moles of ' + fX + ' were multiplied by ' + sMP + ' g/mol. Each substance must be paired with its own molar mass.' }
      ]
      if (x > 1) wrong.push({ text: h.sig(need * x, 3) + U, v: need * x, why: 'This multiplies the moles of ' + fX + ' by ' + x + ' × ' + sMX + ' g/mol, as if the coefficient were part of the molar mass. The coefficient was already used in the mole ratio; the molar mass of ' + fX + ' is ' + sMX + ' g/mol.' })
      wrong = apart(need, wrong, 0.04)
      if (!wrong.some(function (w) { return w.v > need })) return null
      return {
        difficulty: 3,
        stem: cond + '<p>What mass of ' + X[3] + ', ' + fX + ', must ' + (rx.ex ? 'react with excess ' + rx.ex : 'be decomposed') + ' under these conditions to obtain ' + st + ' g of ' + P[3] + ', ' + fP + '?</p>',
        correct: { text: h.sig(need, 3) + U, v: need, why: 'The reaction must be planned for a theoretical yield of ' + st + ' g ÷ ' + h.sig(fr, 3) + ' = ' + s4tT + ' g of ' + fP + ', which is ' + s4nPt + ' mol and requires ' + s4nXt + ' mol of ' + fX + '.' },
        wrong: wrong,
        solution: '<p>Only ' + sp + ' of the theoretical yield is obtained, so the theoretical yield must be ' + st + ' g ÷ ' + h.sig(fr, 3) + ' = ' + s4tT + ' g of ' + fP + '.</p><p>' + s4tT + ' g ÷ ' + sMP + ' g/mol = ' + s4nPt + ' mol ' + fP + '; ' + s4nPt + ' mol × ' + x + '/' + p + ' = ' + s4nXt + ' mol ' + fX + '; ' + s4nXt + ' mol × ' + sMX + ' g/mol = ' + h.sig(need, 3) + ' g of ' + fX + '.</p>',
        takeaway: 'When the yield is below 100%, divide the mass of product wanted by the yield (as a decimal) before working back to the reactant.'
      }
    }
  })

  // ---- 4.6 titration ----
  // k: index (in L) of the solution of known concentration; u: index of the solution whose concentration is found.
  // kSol / uSol: formula of the solution when it differs from the reacting species (KMnO4 supplies MnO4−).
  // flask: 'u' when the unknown is the sample in the flask (the usual case), 'k' when a standard sample is used to standardize the titrant.
  var H2O = [1, 'H2O', 'l']
  var TIT = [
    { L: [[1, 'HCl', 'aq'], [1, 'NaOH', 'aq']], R: [[1, 'NaCl', 'aq'], H2O], u: 0, k: 1, c: [0.05, 0.25, 0.005] },
    { L: [[1, 'HCl', 'aq'], [1, 'NaOH', 'aq']], R: [[1, 'NaCl', 'aq'], H2O], u: 1, k: 0, c: [0.05, 0.25, 0.005] },
    { L: [[1, 'HNO3', 'aq'], [1, 'KOH', 'aq']], R: [[1, 'KNO3', 'aq'], H2O], u: 0, k: 1, c: [0.05, 0.25, 0.005] },
    { L: [[1, 'HNO3', 'aq'], [1, 'KOH', 'aq']], R: [[1, 'KNO3', 'aq'], H2O], u: 1, k: 0, c: [0.05, 0.25, 0.005] },
    { L: [[1, 'HC2H3O2', 'aq'], [1, 'NaOH', 'aq']], R: [[1, 'NaC2H3O2', 'aq'], H2O], u: 0, k: 1, c: [0.05, 0.25, 0.005] },
    { L: [[1, 'H2SO4', 'aq'], [2, 'NaOH', 'aq']], R: [[1, 'Na2SO4', 'aq'], [2, 'H2O', 'l']], u: 0, k: 1, c: [0.05, 0.25, 0.005] },
    { L: [[1, 'H2SO4', 'aq'], [2, 'NaOH', 'aq']], R: [[1, 'Na2SO4', 'aq'], [2, 'H2O', 'l']], u: 1, k: 0, c: [0.05, 0.25, 0.005] },
    { L: [[1, 'Ba(OH)2', 'aq'], [2, 'HCl', 'aq']], R: [[1, 'BaCl2', 'aq'], [2, 'H2O', 'l']], u: 0, k: 1, c: [0.05, 0.25, 0.005] },
    { L: [[1, 'Ba(OH)2', 'aq'], [2, 'HCl', 'aq']], R: [[1, 'BaCl2', 'aq'], [2, 'H2O', 'l']], u: 1, k: 0, c: [0.02, 0.1, 0.005] },
    { L: [[1, 'H2SO4', 'aq'], [2, 'KOH', 'aq']], R: [[1, 'K2SO4', 'aq'], [2, 'H2O', 'l']], u: 0, k: 1, c: [0.05, 0.25, 0.005] },
    { redox: true, L: [[1, 'MnO4', 'aq', '', '−'], [5, 'Fe', 'aq', '', '2+'], [8, 'H', 'aq', '', '+']], R: [[1, 'Mn', 'aq', '', '2+'], [5, 'Fe', 'aq', '', '3+'], [4, 'H2O', 'l']], u: 1, k: 0, kSol: 'KMnO4', c: [0.01, 0.04, 0.0025] },
    { redox: true, L: [[2, 'MnO4', 'aq', '', '−'], [5, 'H2C2O4', 'aq'], [6, 'H', 'aq', '', '+']], R: [[2, 'Mn', 'aq', '', '2+'], [10, 'CO2', 'g'], [8, 'H2O', 'l']], u: 1, k: 0, kSol: 'KMnO4', c: [0.01, 0.04, 0.0025] },
    { redox: true, L: [[2, 'MnO4', 'aq', '', '−'], [5, 'H2C2O4', 'aq'], [6, 'H', 'aq', '', '+']], R: [[2, 'Mn', 'aq', '', '2+'], [10, 'CO2', 'g'], [8, 'H2O', 'l']], u: 0, k: 1, uSol: 'KMnO4', flask: 'k', c: [0.025, 0.1, 0.0025] },
    { redox: true, L: [[2, 'MnO4', 'aq', '', '−'], [5, 'H2O2', 'aq'], [6, 'H', 'aq', '', '+']], R: [[2, 'Mn', 'aq', '', '2+'], [5, 'O2', 'g'], [8, 'H2O', 'l']], u: 1, k: 0, kSol: 'KMnO4', c: [0.01, 0.04, 0.0025] },
    { redox: true, L: [[1, 'Cr2O7', 'aq', '', '2−'], [6, 'Fe', 'aq', '', '2+'], [14, 'H', 'aq', '', '+']], R: [[2, 'Cr', 'aq', '', '3+'], [6, 'Fe', 'aq', '', '3+'], [7, 'H2O', 'l']], u: 1, k: 0, kSol: 'K2Cr2O7', c: [0.01, 0.04, 0.0025] }
  ]

  Gen.define({
    id: 'u4-titration', topic: '4.6', also: ['4.5'], skill: 'calc', difficulty: 2, conv: true, title: 'Concentration from titration data (mL volumes, 1:1 to 5:2 mole ratios)',
    make: function (h) {
      var sy = h.pick(TIT), K = sy.L[sy.k], Un = sy.L[sy.u], k = K[0], u = Un[0], Ck, Vf, Vb, Cu, tries = 0
      do {
        Ck = h.step(sy.c[0], sy.c[1], sy.c[2]); Vf = h.pick([10, 20, 25, 25, 25, 50]); Vb = h.step(11, 40, 0.05)
        var Vk0 = sy.flask === 'k' ? Vf : Vb, Vu0 = sy.flask === 'k' ? Vb : Vf
        Cu = Ck * Vk0 / Vu0 * u / k
      } while ((Cu < 0.012 || Cu > 1.2 || Math.abs(Vf - Vb) < 1.5) && ++tries < 40)
      if (tries >= 40) return null
      var Vk = sy.flask === 'k' ? Vf : Vb, Vu = sy.flask === 'k' ? Vb : Vf, nK = Ck * Vk / 1000, nU = nK * u / k
      var spK = h.f(K[1], K[4]), spU = h.f(Un[1], Un[4]), solK = (sy.kSol ? h.f(sy.kSol) : spK) + '(aq)', solU = (sy.uSol ? h.f(sy.uSol) : spU) + '(aq)'
      var sCk = h.sig(Ck, 3), sVk = h.fix(Vk, 2), sVu = h.fix(Vu, 2), sVf = h.fix(Vf, 2), sVb = h.fix(Vb, 2), LK = h.sig(Vk / 1000, 4), LU = h.sig(Vu / 1000, 4), U = ' M'
      var equation = '<p>' + eqn(h, sy.L, sy.R) + '</p>', stem, askWhat
      if (sy.flask === 'k') {
        stem = '<p>To standardize a solution of ' + solU + ', a student titrates an acidified ' + sVf + ' mL sample of ' + sCk + ' M ' + solK + ' with the ' + solU + '. The end point is reached after ' + sVb + ' mL of the ' + solU + ' has been added. The reaction is represented by the equation shown below.</p>' + equation + '<p>What is the concentration of the ' + solU + '?</p>'
      } else if (sy.redox) {
        stem = '<p>A ' + sVf + ' mL sample of a solution that contains ' + solU + ' is acidified and then titrated with ' + sCk + ' M ' + solK + '. The end point is reached after ' + sVb + ' mL of the ' + solK + ' has been added. The reaction is represented by the equation shown below.</p>' + equation + '<p>What is the concentration of ' + spU + ' in the original ' + sVf + ' mL sample?</p>'
      } else {
        stem = '<p>A ' + sVf + ' mL sample of ' + solU + ' of unknown concentration is titrated with ' + sCk + ' M ' + solK + '. The equivalence point is reached after ' + sVb + ' mL of the ' + solK + ' has been added. The reaction is represented by the equation shown below.</p>' + equation + '<p>What is the concentration of the ' + solU + '?</p>'
      }
      // printed intermediates (4 significant figures, each from the printed value before it)
      var dnK = r4(h, nK), dnU = r4(h, dnK * u / k), s4nK = h.sig(dnK, 4), s4nU = h.sig(dnU, 4)
      if (!same3(h, Cu, dnU / (Vu / 1000))) return null
      var molK = sCk + ' M × ' + LK + ' L = ' + s4nK + ' mol ' + spK
      var wrong = []
      if (u !== k) {
        wrong.push({ text: h.sig(Cu * k / u, 3) + U, v: Cu * k / u, why: 'This treats the reaction as 1 to 1, as in <i>M</i><sub>1</sub><i>V</i><sub>1</sub> = <i>M</i><sub>2</sub><i>V</i><sub>2</sub>, so that ' + h.sig(nK, 3) + ' mol of ' + spU + ' would react. The equation shows ' + u + ' mol ' + spU + ' for every ' + k + ' mol ' + spK + ', so the moles must be multiplied by ' + u + '/' + k + '.' })
        wrong.push({ text: h.sig(Cu * k / u * k / u, 3) + U, v: Cu * k / u * k / u, why: 'This multiplies the ' + h.sig(nK, 3) + ' mol of ' + spK + ' by ' + k + '/' + u + ', the mole ratio upside down. The coefficient of the substance being found, ' + spU + ', goes on top: ' + u + '/' + k + '.' })
      }
      wrong.push({ text: h.sig(Ck * Vu / Vk * u / k, 3) + U, v: Ck * Vu / Vk * u / k, why: 'This uses the two volumes in each other’s place: ' + sCk + ' M was multiplied by ' + sVu + ' mL and the result divided by ' + sVk + ' mL. The ' + sCk + ' M ' + solK + ' must be paired with its own volume, ' + sVk + ' mL, to find the moles of ' + spK + '.' })
      wrong.push({ text: h.sig(Ck * u / k, 3) + U, v: Ck * u / k, why: (u !== k ? 'This applies the mole ratio ' + u + '/' + k + ' directly to the concentration ' + sCk + ' M and ignores the volumes. The ratio compares moles' : 'This assumes that the two solutions have the same concentration at the equivalence point. It is the moles that are equal there') + '; because the volumes, ' + sVk + ' mL and ' + sVu + ' mL, are different, the moles must be found from <i>M</i> × <i>V</i> first.' })
      wrong.push({ text: h.sig(Cu * 10, 3) + U, v: Cu * 10, why: 'This converts ' + sVk + ' mL to ' + h.sig(Vk / 100, 4) + ' L, a decimal-place error that makes the moles of ' + spK + ' ten times too large. One milliliter is 0.001 L, so ' + sVk + ' mL is ' + LK + ' L and the moles of ' + spK + ' are ' + h.sig(nK, 3) + ' mol.' })
      wrong.push({ text: h.sig(nU / ((Vf + Vb) / 1000), 3) + U, v: nU / ((Vf + Vb) / 1000), why: 'This divides the ' + h.sig(nU, 3) + ' mol of ' + spU + ' by the total volume of the mixture, ' + h.fix(Vf + Vb, 2) + ' mL. The question asks for the concentration of the ' + solU + ' itself, and its volume is ' + sVu + ' mL.' })
      wrong.push({ text: h.sig(nU / (Vk / 1000), 3) + U, v: nU / (Vk / 1000), why: 'This divides the ' + h.sig(nU, 3) + ' mol of ' + spU + ' by ' + LK + ' L, the volume of the ' + solK + '. The concentration of the ' + solU + ' is its moles divided by its own volume, ' + LU + ' L.' })
      wrong.push({ text: h.sig(nU, 3) + U, v: nU, why: 'This is the number of moles of ' + spU + ' that reacted, ' + h.sig(nU, 3) + ' mol, not a concentration. It must still be divided by the volume of the ' + solU + ' in liters, ' + LU + ' L.' })
      wrong.push({ text: h.sig(Cu / 1000, 3) + U, v: Cu / 1000, why: 'This divides the ' + h.sig(nU, 3) + ' mol of ' + spU + ' by ' + sVu + ', the volume in milliliters. Molarity is moles per liter, so the volume must be written as ' + LU + ' L.' })
      return {
        stem: stem,
        correct: { text: h.sig(Cu, 3) + U, v: Cu, why: 'The ' + solK + ' supplies ' + molK + ', which reacts with ' + s4nU + ' mol of ' + spU + (u !== k ? ' (mole ratio ' + u + '/' + k + ')' : ' (1-to-1 mole ratio)') + '; dividing by ' + LU + ' L gives this concentration.' },
        wrong: apart(Cu, wrong, 0.04),
        solution: '<p>Moles of ' + spK + ' used: ' + molK + ' (' + sVk + ' mL = ' + LK + ' L).</p><p>Moles of ' + spU + ' that reacted, from the coefficients: ' + s4nK + ' mol ' + spK + ' × ' + u + ' mol ' + spU + '/' + k + ' mol ' + spK + ' = ' + s4nU + ' mol ' + spU + '.</p><p>Concentration: ' + s4nU + ' mol ÷ ' + LU + ' L = ' + h.sig(Cu, 3) + ' M.</p>',
        takeaway: 'Convert the solution of known concentration to moles, apply the mole ratio from the balanced equation, then divide by the liters of the other solution.'
      }
    }
  })

  // ---- 4.5 solution stoichiometry: mass of precipitate ----
  // The first product is the precipitate (coefficient 1 in every equation).
  var PPT = usable([
    { L: [[1, 'AgNO3', 'aq'], [1, 'NaCl', 'aq']], R: [[1, 'AgCl', 's', 'Silver chloride'], [1, 'NaNO3', 'aq']] },
    { L: [[1, 'AgNO3', 'aq'], [1, 'KCl', 'aq']], R: [[1, 'AgCl', 's', 'Silver chloride'], [1, 'KNO3', 'aq']] },
    { L: [[1, 'Pb(NO3)2', 'aq'], [2, 'KI', 'aq']], R: [[1, 'PbI2', 's', 'Lead(II) iodide'], [2, 'KNO3', 'aq']] },
    { L: [[1, 'BaCl2', 'aq'], [1, 'Na2SO4', 'aq']], R: [[1, 'BaSO4', 's', 'Barium sulfate'], [2, 'NaCl', 'aq']] },
    { L: [[1, 'CaCl2', 'aq'], [1, 'Na2CO3', 'aq']], R: [[1, 'CaCO3', 's', 'Calcium carbonate'], [2, 'NaCl', 'aq']] },
    { L: [[2, 'AgNO3', 'aq'], [1, 'K2CrO4', 'aq']], R: [[1, 'Ag2CrO4', 's', 'Silver chromate'], [2, 'KNO3', 'aq']] },
    { L: [[3, 'CaCl2', 'aq'], [2, 'Na3PO4', 'aq']], R: [[1, 'Ca3(PO4)2', 's', 'Calcium phosphate'], [6, 'NaCl', 'aq']] },
    { L: [[1, 'Pb(NO3)2', 'aq'], [1, 'K2SO4', 'aq']], R: [[1, 'PbSO4', 's', 'Lead(II) sulfate'], [2, 'KNO3', 'aq']] },
    { L: [[1, 'AgNO3', 'aq'], [1, 'KBr', 'aq']], R: [[1, 'AgBr', 's', 'Silver bromide'], [1, 'KNO3', 'aq']] },
    { L: [[1, 'FeCl3', 'aq'], [3, 'NaOH', 'aq']], R: [[1, 'Fe(OH)3', 's', 'Iron(III) hydroxide'], [3, 'NaCl', 'aq']] },
    { L: [[1, 'CuSO4', 'aq'], [2, 'NaOH', 'aq']], R: [[1, 'Cu(OH)2', 's', 'Copper(II) hydroxide'], [1, 'Na2SO4', 'aq']] },
    { L: [[1, 'Ba(NO3)2', 'aq'], [1, 'K2CrO4', 'aq']], R: [[1, 'BaCrO4', 's', 'Barium chromate'], [2, 'KNO3', 'aq']] },
    { L: [[1, 'MgCl2', 'aq'], [2, 'NaOH', 'aq']], R: [[1, 'Mg(OH)2', 's', 'Magnesium hydroxide'], [2, 'NaCl', 'aq']] },
    { L: [[2, 'AgNO3', 'aq'], [1, 'K2CO3', 'aq']], R: [[1, 'Ag2CO3', 's', 'Silver carbonate'], [2, 'KNO3', 'aq']] },
    { L: [[3, 'AgNO3', 'aq'], [1, 'K3PO4', 'aq']], R: [[1, 'Ag3PO4', 's', 'Silver phosphate'], [3, 'KNO3', 'aq']] },
    { L: [[1, 'Pb(NO3)2', 'aq'], [1, 'K2CrO4', 'aq']], R: [[1, 'PbCrO4', 's', 'Lead(II) chromate'], [2, 'KNO3', 'aq']] },
    { L: [[1, 'BaCl2', 'aq'], [1, 'K2SO4', 'aq']], R: [[1, 'BaSO4', 's', 'Barium sulfate'], [2, 'KCl', 'aq']] }
  ])

  Gen.define({
    id: 'u4-solution-stoich', topic: '4.5', also: ['4.7'], skill: 'calc', difficulty: 3, conv: true, title: 'Mass of precipitate from two mixed solutions (limiting reactant, mL → L)',
    make: function (h) {
      var rx = h.pick(PPT), A = rx.L[0], B = rx.L[1], P = rx.R[0], MP = h.mm(P[1]), fP = h.f(P[1]), sMP = h.sig(MP, 4)
      var VA, VB, CA, CB, nA, nB, tries = 0, q
      do {
        VA = h.step(10, 80, 2.5); VB = h.step(10, 80, 2.5); CA = h.step(0.1, 0.5, 0.025); CB = h.step(0.1, 0.5, 0.025)
        nA = CA * VA / 1000; nB = CB * VB / 1000; q = (nA / A[0]) / (nB / B[0])
      } while ((q > 0.85 && q < 1.18 || q < 0.3 || q > 3.3) && ++tries < 40)
      if (tries >= 40) return null
      var aLim = q < 1, Lr = aLim ? A : B, Er = aLim ? B : A, nL = aLim ? nA : nB, nE = aLim ? nB : nA, VL = aLim ? VA : VB, VE = aLim ? VB : VA, CL = aLim ? CA : CB, CE = aLim ? CB : CA
      var l = Lr[0], e = Er[0], fL = h.f(Lr[1]), fE = h.f(Er[1]), ML = h.mm(Lr[1]), nP = nL / l, nPE = nE / e, y = nP * MP, yE = nPE * MP, U = ' g'
      var sVL = d3(h, VL), sVE = d3(h, VE), sCL = h.sig(CL, 3), sCE = h.sig(CE, 3), LL = h.sig(VL / 1000, 3), LE = h.sig(VE / 1000, 3), Vtot = VA + VB
      // printed intermediates (4 significant figures, each from the printed value before it)
      var dnL = r4(h, nL), dnE = r4(h, nE), dnP = r4(h, dnL / l), dnPE = r4(h, dnE / e), s4nL = h.sig(dnL, 4), s4nE = h.sig(dnE, 4), s4nP = h.sig(dnP, 4), s4nPE = h.sig(dnPE, 4)
      if (!same3(h, y, dnP * r4(h, MP))) return null
      var lure = CE < CL ? ' because its solution has the lower concentration' : VE < VL ? ' because its solution has the smaller volume' : nE < nL ? ' because it has fewer moles (' + h.sig(nE, 3) + ' mol compared with ' + h.sig(nL, 3) + ' mol)' : ''
      var wrong = [
        { text: h.sig(yE, 3) + U, v: yE, must: true, why: 'This is the mass of ' + fP + ' that the ' + h.sig(nE, 3) + ' mol of ' + fE + ' could form. Treating ' + fE + ' as limiting' + lure + ' is the error: the ' + h.sig(nL, 3) + ' mol of ' + fL + ' runs out after only ' + h.sig(nP, 3) + ' mol of ' + fP + ' has formed.' },
        { text: h.sig(nP, 3) + U, v: nP, why: 'This is the number of moles of ' + fP + ' that form, ' + h.sig(nP, 3) + ' mol, not a mass. It must still be multiplied by the molar mass of ' + fP + ', ' + sMP + ' g/mol.' },
        { text: h.sig(y * 1000, 3) + U, v: y * 1000, why: 'This multiplies ' + sCL + ' M by ' + sVL + ' mL without converting to liters, which gives millimoles rather than moles. Molarity is moles per liter, so the volume must be ' + LL + ' L, giving ' + h.sig(nL, 3) + ' mol of ' + fL + '.' },
        { text: h.sig(y * VL / Vtot, 3) + U, v: y * VL / Vtot, why: 'This first finds the concentration of ' + fL + ' after mixing, ' + h.sig(nL / (Vtot / 1000), 3) + ' M in ' + d3(h, Vtot) + ' mL, and then multiplies it by the original ' + sVL + ' mL. Mixing dilutes the solution but does not change the moles of ' + fL + ', ' + h.sig(nL, 3) + ' mol.' },
        { text: h.sig(y + yE, 3) + U, v: y + yE, why: 'This adds the mass of ' + fP + ' that each reactant could form on its own, ' + h.sig(y, 3) + ' g + ' + h.sig(yE, 3) + ' g. Each formula unit of ' + fP + ' needs ions from both solutions, so only the smaller amount can form.' },
        { text: h.sig(nL * ML, 3) + U, v: nL * ML, why: 'This multiplies the ' + h.sig(nL, 3) + ' mol of ' + fL + ' by the molar mass of ' + fL + ', ' + h.sig(ML, 4) + ' g/mol, which gives the mass of dissolved ' + fL + '. The mass of precipitate requires the moles and molar mass of ' + fP + ', ' + sMP + ' g/mol.' }
      ]
      if (l > 1) {
        wrong.push({ text: h.sig(nL * MP, 3) + U, v: nL * MP, why: 'This assumes that 1 mol of ' + fL + ' forms 1 mol of ' + fP + ': ' + h.sig(nL, 3) + ' mol × ' + sMP + ' g/mol. The equation requires ' + l + ' mol ' + fL + ' for each 1 mol ' + fP + ', so only ' + h.sig(nP, 3) + ' mol of ' + fP + ' forms.' })
        wrong.push({ text: h.sig(nL * l * MP, 3) + U, v: nL * l * MP, why: 'This multiplies the ' + h.sig(nL, 3) + ' mol of ' + fL + ' by ' + l + ', the mole ratio upside down. The equation requires ' + l + ' mol ' + fL + ' for each 1 mol ' + fP + ', so the moles must be divided by ' + l + '.' })
      }
      return {
        stem: '<p>A student mixes ' + d3(h, VA) + ' mL of ' + h.sig(CA, 3) + ' M ' + h.f(A[1]) + '(aq) with ' + d3(h, VB) + ' mL of ' + h.sig(CB, 3) + ' M ' + h.f(B[1]) + '(aq). ' + P[3] + ', ' + fP + ', is insoluble in water and precipitates according to the equation shown below.</p><p>' + eqn(h, rx.L, rx.R) + '</p><p>What is the maximum mass of ' + fP + '(s) that can form?</p>',
        correct: { text: h.sig(y, 3) + U, v: y, why: fL + ' is the limiting reactant: its ' + s4nL + ' mol can form ' + s4nP + ' mol of ' + fP + ', less than the ' + s4nPE + ' mol that the ' + fE + ' could form, and ' + s4nP + ' mol × ' + sMP + ' g/mol gives this mass.' },
        wrong: apart(y, wrong, 0.04),
        solution: '<p>Moles of each reactant (volumes in liters): ' + sCL + ' M × ' + LL + ' L = ' + s4nL + ' mol ' + fL + ' and ' + sCE + ' M × ' + LE + ' L = ' + s4nE + ' mol ' + fE + '.</p><p>Moles of ' + fP + ' each could form: ' + s4nL + ' mol ÷ ' + l + ' = ' + s4nP + ' mol from ' + fL + ' and ' + s4nE + ' mol ÷ ' + e + ' = ' + s4nPE + ' mol from ' + fE + '. The smaller amount forms, so ' + fL + ' is limiting.</p><p>Mass of precipitate = ' + s4nP + ' mol × ' + sMP + ' g/mol = ' + h.sig(y, 3) + ' g of ' + fP + '.</p>',
        takeaway: 'For mixed solutions, find moles as M × V in liters for both reactants, pick the limiting one with the coefficients, then convert to grams of product.'
      }
    }
  })

  // ---- 4.9 oxidation numbers ----
  // [formula, charge, name ('' when the name would give the answer away), element asked, oxidation numbers of the other elements,
  //  note for species that are exceptions to the usual rules (optional), extra distractors for those species (optional)]
  var PEROX = 'Hydrogen and the Group 1 and 2 metals keep their fixed values, so oxygen cannot be −2 here: in a peroxide each oxygen atom is −1.'
  var HYDRIDE = 'The metal keeps its fixed positive value, so hydrogen cannot be +1 here: in a metal hydride hydrogen is −1.'
  var OXN = usable([
    ['KMnO4', 0, 'potassium permanganate', 'Mn', { K: 1, O: -2 }],
    ['K2Cr2O7', 0, 'potassium dichromate', 'Cr', { K: 1, O: -2 }],
    ['H2O2', 0, 'hydrogen peroxide', 'O', { H: 1 }, PEROX, ['zero']],
    ['NaH', 0, 'sodium hydride', 'H', { Na: 1 }, HYDRIDE, ['zero', 'oxide']],
    ['SO4', -2, 'the sulfate ion', 'S', { O: -2 }],
    ['NO3', -1, 'the nitrate ion', 'N', { O: -2 }],
    ['NH4', 1, 'the ammonium ion', 'N', { H: 1 }],
    ['ClO3', -1, 'the chlorate ion', 'Cl', { O: -2 }],
    ['S2O3', -2, 'the thiosulfate ion', 'S', { O: -2 }],
    ['OF2', 0, 'oxygen difluoride', 'O', { F: -1 }, 'Fluorine is the most electronegative element, so its −1 takes priority and oxygen cannot be −2 here: it must be positive.', ['asF', 'zero']],
    ['Fe2O3', 0, '', 'Fe', { O: -2 }],
    ['MnO2', 0, 'manganese dioxide', 'Mn', { O: -2 }],
    ['CrO4', -2, 'the chromate ion', 'Cr', { O: -2 }],
    ['H3PO4', 0, 'phosphoric acid', 'P', { H: 1, O: -2 }],
    ['Na2SO3', 0, 'sodium sulfite', 'S', { Na: 1, O: -2 }],
    ['HNO2', 0, 'nitrous acid', 'N', { H: 1, O: -2 }],
    ['N2O', 0, 'dinitrogen monoxide', 'N', { O: -2 }],
    ['NO2', 0, 'nitrogen dioxide', 'N', { O: -2 }],
    ['N2H4', 0, 'hydrazine', 'N', { H: 1 }],
    ['ClO4', -1, 'the perchlorate ion', 'Cl', { O: -2 }],
    ['HClO', 0, 'hypochlorous acid', 'Cl', { H: 1, O: -2 }],
    ['ClO2', -1, 'the chlorite ion', 'Cl', { O: -2 }],
    ['CO3', -2, 'the carbonate ion', 'C', { O: -2 }],
    ['C2O4', -2, 'the oxalate ion', 'C', { O: -2 }],
    ['CH4', 0, 'methane', 'C', { H: 1 }],
    ['CO', 0, 'carbon monoxide', 'C', { O: -2 }],
    ['Cr2O3', 0, '', 'Cr', { O: -2 }],
    ['K2MnO4', 0, 'potassium manganate', 'Mn', { K: 1, O: -2 }],
    ['PCl3', 0, 'phosphorus trichloride', 'P', { Cl: -1 }],
    ['PH3', 0, 'phosphine', 'P', { H: 1 }],
    ['SO2', 0, 'sulfur dioxide', 'S', { O: -2 }],
    ['H2S', 0, 'hydrogen sulfide', 'S', { H: 1 }],
    ['SF6', 0, 'sulfur hexafluoride', 'S', { F: -1 }],
    ['CaH2', 0, 'calcium hydride', 'H', { Ca: 2 }, HYDRIDE, ['zero']],
    ['Na2O2', 0, 'sodium peroxide', 'O', { Na: 1 }, PEROX, ['zero']],
    ['BaO2', 0, 'barium peroxide', 'O', { Ba: 2 }, PEROX, ['zero']],
    ['Cu2O', 0, '', 'Cu', { O: -2 }],
    ['V2O5', 0, '', 'V', { O: -2 }],
    ['IO3', -1, 'the iodate ion', 'I', { O: -2 }],
    ['BrO3', -1, 'the bromate ion', 'Br', { O: -2 }],
    ['Hg2Cl2', 0, '', 'Hg', { Cl: -1 }],
    ['NH3', 0, 'ammonia', 'N', { H: 1 }],
    ['AsO4', -3, 'the arsenate ion', 'As', { O: -2 }],
    ['H2SO4', 0, 'sulfuric acid', 'S', { H: 1, O: -2 }],
    ['HNO3', 0, 'nitric acid', 'N', { H: 1, O: -2 }],
    ['PbO2', 0, '', 'Pb', { O: -2 }],
    ['NaClO', 0, 'sodium hypochlorite', 'Cl', { Na: 1, O: -2 }],
    ['KClO3', 0, 'potassium chlorate', 'Cl', { K: 1, O: -2 }],
    ['KNO2', 0, 'potassium nitrite', 'N', { K: 1, O: -2 }],
    ['Al2(SO4)3', 0, 'aluminum sulfate', 'S', { Al: 3, O: -2 }],
    ['Ca3(PO4)2', 0, 'calcium phosphate', 'P', { Ca: 2, O: -2 }],
    ['HCO3', -1, 'the hydrogen carbonate ion', 'C', { H: 1, O: -2 }],
    ['Cl2O7', 0, 'dichlorine heptoxide', 'Cl', { O: -2 }],
    ['NF3', 0, 'nitrogen trifluoride', 'N', { F: -1 }],
    ['LiH', 0, 'lithium hydride', 'H', { Li: 1 }, HYDRIDE, ['zero', 'oxide']],
    ['HPO4', -2, 'the hydrogen phosphate ion', 'P', { H: 1, O: -2 }],
    ['Cr2O7', -2, 'the dichromate ion', 'Cr', { O: -2 }],
    ['MnO4', -1, 'the permanganate ion', 'Mn', { O: -2 }],
    ['SO3', -2, 'the sulfite ion', 'S', { O: -2 }],
    ['NO2', -1, 'the nitrite ion', 'N', { O: -2 }],
    ['ClO', -1, 'the hypochlorite ion', 'Cl', { O: -2 }],
    ['H2C2O4', 0, 'oxalic acid', 'C', { H: 1, O: -2 }],
    ['N2O5', 0, 'dinitrogen pentoxide', 'N', { O: -2 }],
    ['VO2', 1, '', 'V', { O: -2 }],
    ['CH3OH', 0, 'methanol', 'C', { H: 1, O: -2 }]
  ])
  var OXRULE = { O: 'oxygen is −2 in most of its compounds', H: 'hydrogen is +1 when it is bonded to a nonmetal', F: 'fluorine is always −1', Cl: 'chlorine is −1 when it is the more electronegative element in the compound',
    Li: 'a Group 1 metal is always +1', Na: 'a Group 1 metal is always +1', K: 'a Group 1 metal is always +1', Ca: 'a Group 2 metal is always +2', Ba: 'a Group 2 metal is always +2', Al: 'aluminum is always +3' }
  // Familiar oxidation numbers of each element (and where it has them), which students tend to assume everywhere.
  var FAM = {
    S: [[-2, 'sulfides such as H<sub>2</sub>S'], [6, 'sulfates such as H<sub>2</sub>SO<sub>4</sub>']],
    N: [[-3, 'ammonia, NH<sub>3</sub>, and in nitrides'], [5, 'nitrates such as HNO<sub>3</sub>']],
    Cl: [[-1, 'chlorides such as NaCl'], [7, 'perchlorates such as KClO<sub>4</sub>']],
    P: [[-3, 'phosphine, PH<sub>3</sub>, and in phosphides'], [5, 'phosphates such as H<sub>3</sub>PO<sub>4</sub>']],
    C: [[-4, 'methane, CH<sub>4</sub>'], [4, 'carbon dioxide, CO<sub>2</sub>']],
    Mn: [[2, 'the common Mn<sup>2+</sup> ion'], [7, 'the permanganate ion, MnO<sub>4</sub><sup>−</sup>']],
    Cr: [[3, 'the common Cr<sup>3+</sup> ion'], [6, 'the chromate ion, CrO<sub>4</sub><sup>2−</sup>']],
    I: [[-1, 'iodides such as KI']], Br: [[-1, 'bromides such as KBr']],
    Fe: [[2, 'the common Fe<sup>2+</sup> ion']], Cu: [[2, 'the common Cu<sup>2+</sup> ion']], Pb: [[2, 'the common Pb<sup>2+</sup> ion']], Hg: [[2, 'the common Hg<sup>2+</sup> ion']],
    O: [[-2, 'most of its compounds, such as H<sub>2</sub>O']], H: [[1, 'most of its compounds, such as H<sub>2</sub>O and HCl']]
  }

  Gen.define({
    id: 'u4-oxidation-number', topic: '4.9', skill: 'concept', difficulty: 1, title: 'Oxidation number of an element in a compound or polyatomic ion',
    make: function (h) {
      var sp = h.pick(OXN), f = sp[0], q = sp[1], el = sp[3], ox = sp[4], at = h.atoms(f), n = at[el], name = g.Ref.bySym[el].name.toLowerCase()
      function on(v) { return v > 0 ? '+' + v : v < 0 ? '−' + (-v) : '0' }
      var others = 0, order = [], k
      for (k in at) if (k !== el) { if (ox[k] === undefined) throw new Error('u4-oxidation-number: no value for ' + k + ' in ' + f); others += at[k] * ox[k]; order.push(k) }
      var x = (q - others) / n
      if (x !== Math.round(x)) throw new Error('u4-oxidation-number: non-integer result for ' + f)
      var chg = q === 0 ? '' : (Math.abs(q) > 1 ? Math.abs(q) : '') + (q > 0 ? '+' : '−'), F = h.f(f, chg), sumTo = q === 0 ? '0' : on(q)
      var kind = q === 0 ? 'a neutral compound' : 'an ion with a charge of ' + Math.abs(q) + (q > 0 ? '+' : '−')
      // the sum written out in the order of the formula: (+1) + x + 4(−2) = 0
      var parts = []
      for (k in at) parts.push(k === el ? (n > 1 ? n : '') + '<i>x</i>' : (at[k] > 1 ? at[k] : '') + '(' + on(ox[k]) + ')')
      var sum = parts.join(' + ') + ' = ' + sumTo
      var total = order.map(function (e) { return (at[e] > 1 ? at[e] + ' ' + e + ' atoms' : 'one ' + e + ' atom') + ' at ' + on(ox[e]) }).join(' and the ') + ' contribute' + (order.length === 1 && at[order[0]] === 1 ? 's' : '') + ' a total of ' + on(others)
      var per = n > 1 ? ' for each of the ' + n + ' ' + el + ' atoms' : '', all = n === 2 ? 'both' : 'all ' + n
      var cand = []
      function add(v, why) { if (v === Math.round(v) && Math.abs(v) <= 14 && v !== x && !cand.some(function (c) { return c.v === v })) cand.push({ text: on(v), v: v, why: why }) }
      function familiar() { (FAM[el] || []).forEach(function (fam) { add(fam[0], 'This is the oxidation number that ' + name + ' has in ' + fam[1] + '. An oxidation number depends on the species: in ' + F + ', the ' + total + ', so ' + name + ' must be ' + on(x) + per + ' for the sum to equal ' + sumTo + '.') }) }
      if (sp[5]) familiar() // for an exception to the usual rules, the usual value is the key distractor
      if (q !== 0) add(-others / n, 'This makes the oxidation numbers add up to zero. ' + F + ' is ' + kind + ', so the oxidation numbers must add up to ' + sumTo + ': ' + sum + '.')
      if (n > 1) add(x * n, 'This is the total for ' + all + ' ' + el + ' atoms together. An oxidation number is assigned to each atom, so the total of ' + on(x * n) + ' must be divided by ' + n + '.')
      familiar()
      add(-x, 'The size is right but the sign is reversed. The ' + total + ', so ' + name + ' must contribute ' + on(x * n) + ', not ' + on(-x * n) + ', for the sum to equal ' + sumTo + '.')
      var single = q - order.reduce(function (t, e) { return t + ox[e] }, 0)
      if (order.some(function (e) { return at[e] > 1 }) || n > 1) add(single, 'This counts only one atom of each element and ignores the subscripts. In ' + F + ', the ' + total + ', and that total must be balanced by ' + (n > 1 ? n + ' ' + el + ' atoms' : 'one ' + el + ' atom') + '.')
      if (order.length > 1) {
        var first = order[0]
        add((q - (others - at[first] * ox[first])) / n, 'This leaves out the ' + (at[first] > 1 ? at[first] + ' ' + first + ' atoms, which contribute ' + on(at[first] * ox[first]) : first + ' atom, which contributes ' + on(ox[first])) + '. Every atom in the formula must be included in the sum: ' + sum + '.')
      }
      if (q !== 0) add((-q - others) / n, 'This sets the sum of the oxidation numbers equal to ' + on(-q) + ', the charge of the ion with its sign reversed. The sum must equal the actual charge, ' + sumTo + ': ' + sum + '.')
      if (n > 1) add(x * n * n, 'This multiplies the total of ' + on(x * n) + ' by the ' + n + ' ' + el + ' atoms. The total is shared among the ' + n + ' atoms, so it must be divided by ' + n + ' to give the value for each atom.')
      if (order.length === 1) add(ox[order[0]], 'This is the oxidation number of the ' + order[0] + ' atoms, not of the ' + name + '. The ' + total + ', so ' + name + ' must be ' + on(x) + per + ' for the sum to equal ' + sumTo + '.')
      ;(sp[6] || []).forEach(function (kind2) {
        if (kind2 === 'zero') add(0, 'An oxidation number of 0 belongs to an element in its elemental form, such as H<sub>2</sub> or O<sub>2</sub>. In ' + F + ' the ' + name + ' is combined with another element: the ' + total + ', so ' + name + ' must be ' + on(x) + per + '.')
        if (kind2 === 'oxide') add(-2, 'This treats the anion like an oxide ion, O<sup>2−</sup>. The ' + total + ', so the one H atom must be −1; a hydride ion, H<sup>−</sup>, has gained only one electron.')
        if (kind2 === 'asF') add(-1, 'This gives oxygen the oxidation number that belongs to fluorine. The ' + total + ', so the one O atom must be +2 for the sum to equal 0.')
      })
      // In S2O3(2−) and N2O the two atoms of the element are in different bonding positions, so the value found is an average.
      var avg = f === 'S2O3' || f === 'N2O'
      return {
        stem: '<p>What is the ' + (avg ? 'average ' : '') + 'oxidation number of ' + name + ' in ' + (sp[2] ? sp[2] + ', ' : q !== 0 ? 'the ion ' : '') + F + '?</p>',
        correct: { text: on(x), v: x, why: 'The ' + total + ', and the sum for ' + kind + ' must be ' + sumTo + ', so ' + name + ' is ' + on(x) + per + '.' },
        wrong: cand,
        solution: '<p>Assign the elements with fixed values first: ' + order.map(function (e) { return OXRULE[e] }).join(', and ') + '.' + (sp[5] ? ' ' + sp[5] : '') + '</p><p>The oxidation numbers in ' + kind + ' add up to ' + sumTo + '. With <i>x</i> for ' + name + ': ' + sum + ', so ' + (n > 1 ? n + '<i>x</i> = ' + on(x * n) + ' and ' : '') + '<i>x</i> = ' + on(x) + '.' + (avg ? ' (This is the average for the two ' + name + ' atoms.)' : '') + '</p>',
        takeaway: 'Assign the fixed oxidation numbers first, set the sum equal to the overall charge, and divide by the number of atoms of the element.'
      }
    }
  })

  // ---- 4.5 gas stoichiometry ----
  // The first reactant is the one weighed; gi: index of the gas among the products; w: the reactant in excess (none for a decomposition).
  var GAS = usable([
    { L: [[1, 'CaCO3', 's', 'calcium carbonate']], R: [[1, 'CaO', 's'], [1, 'CO2', 'g']], gi: 1 },
    { L: [[2, 'KClO3', 's', 'potassium chlorate']], R: [[2, 'KCl', 's'], [3, 'O2', 'g']], gi: 1 },
    { L: [[2, 'NaN3', 's', 'sodium azide']], R: [[2, 'Na', 's'], [3, 'N2', 'g']], gi: 1 },
    { L: [[2, 'H2O2', 'aq', 'hydrogen peroxide']], R: [[2, 'H2O', 'l'], [1, 'O2', 'g']], gi: 1, soln: true },
    { L: [[1, 'Mg', 's', 'magnesium'], [2, 'HCl', 'aq']], R: [[1, 'MgCl2', 'aq'], [1, 'H2', 'g']], gi: 1, w: 'excess hydrochloric acid' },
    { L: [[1, 'Zn', 's', 'zinc'], [2, 'HCl', 'aq']], R: [[1, 'ZnCl2', 'aq'], [1, 'H2', 'g']], gi: 1, w: 'excess hydrochloric acid' },
    { L: [[2, 'Al', 's', 'aluminum'], [6, 'HCl', 'aq']], R: [[2, 'AlCl3', 'aq'], [3, 'H2', 'g']], gi: 1, w: 'excess hydrochloric acid' },
    { L: [[2, 'HgO', 's', 'mercury(II) oxide']], R: [[2, 'Hg', 'l'], [1, 'O2', 'g']], gi: 1 },
    { L: [[2, 'Ag2O', 's', 'silver oxide']], R: [[4, 'Ag', 's'], [1, 'O2', 'g']], gi: 1 },
    { L: [[1, 'Fe', 's', 'iron'], [1, 'H2SO4', 'aq']], R: [[1, 'FeSO4', 'aq'], [1, 'H2', 'g']], gi: 1, w: 'excess sulfuric acid' },
    { L: [[1, 'MgCO3', 's', 'magnesium carbonate']], R: [[1, 'MgO', 's'], [1, 'CO2', 'g']], gi: 1 },
    { L: [[1, 'CaCO3', 's', 'calcium carbonate'], [2, 'HCl', 'aq']], R: [[1, 'CaCl2', 'aq'], [1, 'H2O', 'l'], [1, 'CO2', 'g']], gi: 2, w: 'excess hydrochloric acid' },
    { L: [[1, 'CaH2', 's', 'calcium hydride'], [2, 'H2O', 'l']], R: [[1, 'Ca(OH)2', 's'], [2, 'H2', 'g']], gi: 1, w: 'excess water' },
    { L: [[2, 'Na', 's', 'sodium'], [2, 'H2O', 'l']], R: [[2, 'NaOH', 'aq'], [1, 'H2', 'g']], gi: 1, w: 'excess water' },
    { L: [[1, 'NaHCO3', 's', 'sodium hydrogen carbonate'], [1, 'HCl', 'aq']], R: [[1, 'NaCl', 'aq'], [1, 'H2O', 'l'], [1, 'CO2', 'g']], gi: 2, w: 'excess hydrochloric acid' },
    { L: [[2, 'KNO3', 's', 'potassium nitrate']], R: [[2, 'KNO2', 's'], [1, 'O2', 'g']], gi: 1 },
    { L: [[2, 'Al', 's', 'aluminum'], [3, 'H2SO4', 'aq']], R: [[1, 'Al2(SO4)3', 'aq'], [3, 'H2', 'g']], gi: 1, w: 'excess sulfuric acid' },
    { L: [[2, 'Li', 's', 'lithium'], [2, 'H2O', 'l']], R: [[2, 'LiOH', 'aq'], [1, 'H2', 'g']], gi: 1, w: 'excess water' }
  ])

  Gen.define({
    id: 'u4-gas-stoich', topic: '4.5', also: ['3.4'], skill: 'calc', difficulty: 3, conv: true, title: 'Gas stoichiometry: volume of gas from a mass of reactant, or mass needed for a gas volume',
    make: function (h) {
      var rx = h.pick(GAS), X = rx.L[0], G = rx.R[rx.gi], r = X[0], gc = G[0], MX = h.mm(X[1]), MG = h.mm(G[1]), fX = h.f(X[1]), fG = h.f(G[1]), sMX = h.sig(MX, 4)
      var t = h.step(15, 35, 0.5), T = h.clean(t + 273), sT = h.fix(T, 1), st = h.fix(t, 1), torr = h.chance(0.35), R = h.R
      // The pressure in atm is printed to 3 significant figures (1.035 shows as 1.04), so the calculation uses the printed value.
      var Pt = h.step(700, 790, 1), Pa = h.roundSig(h.step(0.9, 1.1, 0.005), 3), P = torr ? Pt / 760 : Pa, sP = h.sig(P, torr ? 4 : 3), dP = torr ? r4(h, P) : P, cond = st + '°C and ' + (torr ? h.sig(Pt, 3) + ' torr' : sP + ' atm')
      var equation = '<p>' + eqn(h, rx.L, rx.R) + '</p>', kelvin = st + '°C + 273 = ' + sT + ' K', pLine = torr ? ' and ' + h.sig(Pt, 3) + ' torr × (1 atm/760 torr) = ' + sP + ' atm' : ''
      var ratioNote = 'The equation gives ' + gc + ' mol ' + fG + ' for every ' + r + ' mol ' + fX, wrong

      if (h.chance(0.55)) {
        var m = h.roundSig(h.step(0.5, 12, 0.05), 3), sm = d3(h, m), nX = m / MX, nG = nX * gc / r, V = nG * R * T / P, U = ' L'
        if (V < 0.15 || V > 15) return null
        var dnX = r4(h, m / r4(h, MX)), dnG = r4(h, dnX * gc / r), s4nX = h.sig(dnX, 4), s4nG = h.sig(dnG, 4)
        if (!same3(h, V, dnG * R * T / dP)) return null
        wrong = [
          { text: h.sig(nG * R * t / P, 3) + U, v: nG * R * t / P, must: true, why: 'This uses the Celsius temperature, ' + st + ', in <i>PV</i> = <i>nRT</i>. Gas-law temperatures must be in kelvins: ' + kelvin + '.' },
          { text: h.sig(nG * 22.4, 3) + U, v: nG * 22.4, why: 'This multiplies the ' + h.sig(nG, 3) + ' mol of ' + fG + ' by 22.4 L/mol, the molar volume at STP. The gas is measured at ' + cond + ', not at 273 K and 1 atm, so <i>V</i> = <i>nRT</i>/<i>P</i> must be used.' },
          { text: h.sig(m * gc / r * R * T / P, 3) + U, v: m * gc / r * R * T / P, why: 'This puts the mass, ' + sm + ' g, into the calculation as if it were moles of ' + fX + '. The mass must first be divided by the molar mass, ' + sMX + ' g/mol, to give ' + h.sig(nX, 3) + ' mol.' },
          { text: h.sig(m / MG * R * T / P, 3) + U, v: m / MG * R * T / P, why: 'This divides the ' + sm + ' g of ' + fX + ' by the molar mass of ' + fG + ', ' + h.sig(MG, 4) + ' g/mol. The mass given is the mass of ' + fX + ', so its own molar mass, ' + sMX + ' g/mol, and the mole ratio must be used.' },
          { text: h.sig(V * 8.314 / R, 3) + U, v: V * 8.314 / R, why: 'This uses <i>R</i> = 8.314 J/(mol·K) with the pressure in atmospheres. For a volume in liters and a pressure in atm, <i>R</i> = 0.08206 L·atm/(mol·K) is the value whose units cancel.' }
        ]
        if (torr) wrong.push({ text: h.sig(nG * R * T / Pt, 3) + U, v: nG * R * T / Pt, why: 'This divides by ' + h.sig(Pt, 3) + ', the pressure in torr, while using <i>R</i> = 0.08206 L·atm/(mol·K). The pressure must be converted to ' + sP + ' atm (or <i>R</i> = 62.36 L·torr/(mol·K) used).' })
        else wrong.push({ text: h.sig(nG * R * T * P, 3) + U, v: nG * R * T * P, why: 'This multiplies by the pressure, ' + sP + ' atm, where it should divide. Solving <i>PV</i> = <i>nRT</i> for volume gives <i>V</i> = <i>nRT</i>/<i>P</i>.' })
        if (r !== gc) {
          wrong.push({ text: h.sig(nX * R * T / P, 3) + U, v: nX * R * T / P, why: 'This assumes that 1 mol of ' + fX + ' forms 1 mol of ' + fG + ', so that <i>n</i> = ' + h.sig(nX, 3) + ' mol. ' + ratioNote + ', so <i>n</i> = ' + h.sig(nG, 3) + ' mol of ' + fG + '.' })
          wrong.push({ text: h.sig(nX * r / gc * R * T / P, 3) + U, v: nX * r / gc * R * T / P, why: 'This multiplies the ' + h.sig(nX, 3) + ' mol of ' + fX + ' by ' + r + '/' + gc + ', the mole ratio upside down. ' + ratioNote + ', so the ratio is ' + gc + '/' + r + '.' })
        }
        if (r > 1) wrong.push({ text: h.sig(V / r, 3) + U, v: V / r, why: 'This divides the mass of ' + fX + ' by ' + r + ' × ' + sMX + ' g/mol, as if the coefficient were part of the molar mass. The coefficient belongs only in the mole ratio, ' + gc + '/' + r + '.' })
        return {
          stem: '<p>' + (rx.soln ? 'A catalyst is added to a solution that contains ' + sm + ' g of ' + X[3] + ', ' + fX + ', which then decomposes completely' : 'A ' + sm + ' g sample of ' + X[3] + ', ' + fX + ', ' + (rx.w ? 'reacts completely with ' + rx.w : 'is heated until it decomposes completely')) + ' according to the equation shown below.</p>' + equation + '<p>What volume of ' + fG + '(g), measured at ' + cond + ', is produced?</p>',
          correct: { text: h.sig(V, 3) + U, v: V, why: 'The ' + sm + ' g of ' + fX + ' is ' + s4nX + ' mol, which forms ' + s4nG + ' mol of ' + fG + '; <i>V</i> = <i>nRT</i>/<i>P</i> with <i>T</i> = ' + sT + ' K and <i>P</i> = ' + sP + ' atm gives this volume.' },
          wrong: apart(V, wrong, 0.04),
          solution: '<p>Moles of ' + fX + ': ' + sm + ' g ÷ ' + sMX + ' g/mol = ' + s4nX + ' mol. Moles of ' + fG + ': ' + s4nX + ' mol × ' + gc + '/' + r + ' = ' + s4nG + ' mol.</p><p>Convert the conditions: ' + kelvin + pLine + '.</p><p><i>V</i> = <i>nRT</i>/<i>P</i> = (' + s4nG + ' mol)(0.08206 L·atm/(mol·K))(' + sT + ' K) ÷ ' + sP + ' atm = ' + h.sig(V, 3) + ' L.</p>',
          takeaway: 'In gas stoichiometry, go from grams to moles of reactant to moles of gas, then use PV = nRT with kelvins and units that match R.'
        }
      }

      // mass of reactant needed for a required volume of gas
      var VL = h.step(0.25, 6, 0.05), inmL = VL < 1 && h.chance(0.7), sV = inmL ? d3(h, VL * 1000) + ' mL' : h.fix(VL, 2) + ' L', sVL = h.sig(VL, 3)
      var n = P * VL / (R * T), nXn = n * r / gc, need = nXn * MX, Ug = ' g'
      var dn = r4(h, dP * VL / (R * T)), dnXn = r4(h, dn * r / gc), s4n = h.sig(dn, 4), s4nXn = h.sig(dnXn, 4)
      if (!same3(h, need, dnXn * r4(h, MX))) return null
      wrong = [
        { text: h.sig(need * T / t, 3) + Ug, v: need * T / t, must: true, why: 'This uses the Celsius temperature, ' + st + ', in <i>PV</i> = <i>nRT</i>. Gas-law temperatures must be in kelvins: ' + kelvin + '.' },
        { text: h.sig(VL / 22.4 * r / gc * MX, 3) + Ug, v: VL / 22.4 * r / gc * MX, why: 'This divides the volume by 22.4 L/mol, the molar volume at STP. The gas is measured at ' + cond + ', not at 273 K and 1 atm, so <i>n</i> = <i>PV</i>/<i>RT</i> must be used, which gives ' + h.sig(n, 3) + ' mol.' },
        { text: h.sig(nXn, 3) + Ug, v: nXn, why: 'This is the number of moles of ' + fX + ' needed, ' + h.sig(nXn, 3) + ' mol, not a mass. It must still be multiplied by the molar mass of ' + fX + ', ' + sMX + ' g/mol.' },
        { text: h.sig(n * MG, 3) + Ug, v: n * MG, why: 'This multiplies the ' + h.sig(n, 3) + ' mol of ' + fG + ' by the molar mass of ' + fG + ', which gives the mass of gas produced. The question asks for the mass of ' + fX + ', which needs the mole ratio and ' + sMX + ' g/mol.' },
        { text: h.sig(need * R / 8.314, 3) + Ug, v: need * R / 8.314, why: 'This uses <i>R</i> = 8.314 J/(mol·K) with the pressure in atmospheres and the volume in liters. With those units, <i>R</i> = 0.08206 L·atm/(mol·K) is the value whose units cancel.' }
      ]
      if (inmL) wrong.push({ text: h.sig(need * 1000, 3) + Ug, v: need * 1000, why: 'This puts the volume into <i>PV</i> = <i>nRT</i> as ' + d3(h, VL * 1000) + ' without converting milliliters to liters. With <i>R</i> = 0.08206 L·atm/(mol·K) the volume must be ' + sVL + ' L.' })
      if (torr) wrong.push({ text: h.sig(need * 760, 3) + Ug, v: need * 760, why: 'This uses ' + h.sig(Pt, 3) + ', the pressure in torr, with <i>R</i> = 0.08206 L·atm/(mol·K). The pressure must be converted to ' + sP + ' atm (or <i>R</i> = 62.36 L·torr/(mol·K) used).' })
      if (r !== gc) {
        wrong.push({ text: h.sig(n * MX, 3) + Ug, v: n * MX, why: 'This assumes that 1 mol of ' + fX + ' forms 1 mol of ' + fG + '. ' + ratioNote + ', so ' + h.sig(n, 3) + ' mol of ' + fG + ' requires ' + h.sig(nXn, 3) + ' mol of ' + fX + '.' })
        wrong.push({ text: h.sig(n * gc / r * MX, 3) + Ug, v: n * gc / r * MX, why: 'This multiplies the ' + h.sig(n, 3) + ' mol of ' + fG + ' by ' + gc + '/' + r + ', the mole ratio upside down. ' + ratioNote + ', so the moles of ' + fG + ' are multiplied by ' + r + '/' + gc + '.' })
      }
      if (r > 1) wrong.push({ text: h.sig(need * r, 3) + Ug, v: need * r, why: 'This multiplies the moles of ' + fX + ' by ' + r + ' × ' + sMX + ' g/mol, as if the coefficient were part of the molar mass. The coefficient was already used in the mole ratio.' })
      return {
        stem: '<p>A student needs ' + sV + ' of ' + fG + '(g), measured at ' + cond + ', from the reaction represented by the equation shown below.</p>' + equation + '<p>What mass of ' + X[3] + ', ' + fX + ', must ' + (rx.w ? 'react completely with ' + rx.w : 'decompose completely') + ' to produce this volume of gas?</p>',
        correct: { text: h.sig(need, 3) + Ug, v: need, why: '<i>n</i> = <i>PV</i>/<i>RT</i> with <i>P</i> = ' + sP + ' atm, <i>V</i> = ' + sVL + ' L and <i>T</i> = ' + sT + ' K gives ' + s4n + ' mol of ' + fG + ', which requires ' + s4nXn + ' mol of ' + fX + ' at ' + sMX + ' g/mol.' },
        wrong: apart(need, wrong, 0.04),
        solution: '<p>Convert the conditions: ' + kelvin + pLine + (inmL ? ', and ' + d3(h, VL * 1000) + ' mL = ' + sVL + ' L' : '') + '.</p><p>Moles of ' + fG + ': <i>n</i> = <i>PV</i>/<i>RT</i> = (' + sP + ' atm)(' + sVL + ' L) ÷ [(0.08206 L·atm/(mol·K))(' + sT + ' K)] = ' + s4n + ' mol.</p><p>Moles of ' + fX + ': ' + s4n + ' mol × ' + r + '/' + gc + ' = ' + s4nXn + ' mol. Mass: ' + s4nXn + ' mol × ' + sMX + ' g/mol = ' + h.sig(need, 3) + ' g of ' + fX + '.</p>',
        takeaway: 'Use PV = nRT (kelvins, liters, atm) to find moles of gas, apply the mole ratio, then convert moles of reactant to grams.'
      }
    }
  })

  // ---- 4.9 redox: species oxidized / reduced, oxidizing / reducing agent ----
  // o: the reactant that is oxidized, r: the reactant that is reduced: { i: index in L, el: element, a: oxidation number in the reactant,
  //    b: oxidation number in the product, p: index (or indexes) in R of the product that contains the element }.
  // s (optional): a reactant in which no oxidation number changes: { i, el, on, fake: a tempting but wrong final value, p }.
  var Hp = [8, 'H', 'aq', '', '+']
  var RDX = [
    { L: [[1, 'Zn', 's'], [1, 'Cu', 'aq', '', '2+']], R: [[1, 'Zn', 'aq', '', '2+'], [1, 'Cu', 's']], o: { i: 0, el: 'Zn', a: 0, b: 2, p: 0 }, r: { i: 1, el: 'Cu', a: 2, b: 0, p: 1 } },
    { L: [[1, 'Mg', 's'], [2, 'H', 'aq', '', '+']], R: [[1, 'Mg', 'aq', '', '2+'], [1, 'H2', 'g']], o: { i: 0, el: 'Mg', a: 0, b: 2, p: 0 }, r: { i: 1, el: 'H', a: 1, b: 0, p: 1 } },
    { L: [[2, 'Al', 's'], [3, 'Cu', 'aq', '', '2+']], R: [[2, 'Al', 'aq', '', '3+'], [3, 'Cu', 's']], o: { i: 0, el: 'Al', a: 0, b: 3, p: 0 }, r: { i: 1, el: 'Cu', a: 2, b: 0, p: 1 } },
    { L: [[1, 'Cu', 's'], [2, 'Ag', 'aq', '', '+']], R: [[1, 'Cu', 'aq', '', '2+'], [2, 'Ag', 's']], o: { i: 0, el: 'Cu', a: 0, b: 2, p: 0 }, r: { i: 1, el: 'Ag', a: 1, b: 0, p: 1 } },
    { L: [[1, 'Cl2', 'g'], [2, 'Br', 'aq', '', '−']], R: [[2, 'Cl', 'aq', '', '−'], [1, 'Br2', 'l']], o: { i: 1, el: 'Br', a: -1, b: 0, p: 1 }, r: { i: 0, el: 'Cl', a: 0, b: -1, p: 0 } },
    { L: [[1, 'MnO4', 'aq', '', '−'], [5, 'Fe', 'aq', '', '2+'], Hp], R: [[1, 'Mn', 'aq', '', '2+'], [5, 'Fe', 'aq', '', '3+'], [4, 'H2O', 'l']], o: { i: 1, el: 'Fe', a: 2, b: 3, p: 1 }, r: { i: 0, el: 'Mn', a: 7, b: 2, p: 0, q: -1 }, s: { i: 2, el: 'H', on: 1, fake: 0, p: 2 } },
    { L: [[1, 'Cr2O7', 'aq', '', '2−'], [6, 'Fe', 'aq', '', '2+'], [14, 'H', 'aq', '', '+']], R: [[2, 'Cr', 'aq', '', '3+'], [6, 'Fe', 'aq', '', '3+'], [7, 'H2O', 'l']], o: { i: 1, el: 'Fe', a: 2, b: 3, p: 1 }, r: { i: 0, el: 'Cr', a: 6, b: 3, p: 0, q: -2 }, s: { i: 2, el: 'H', on: 1, fake: 0, p: 2 } },
    { L: [[2, 'MnO4', 'aq', '', '−'], [5, 'H2C2O4', 'aq'], [6, 'H', 'aq', '', '+']], R: [[2, 'Mn', 'aq', '', '2+'], [10, 'CO2', 'g'], [8, 'H2O', 'l']], o: { i: 1, el: 'C', a: 3, b: 4, p: 1 }, r: { i: 0, el: 'Mn', a: 7, b: 2, p: 0, q: -1 }, s: { i: 2, el: 'H', on: 1, fake: 0, p: 2 } },
    { L: [[1, 'Fe2O3', 's'], [3, 'CO', 'g']], R: [[2, 'Fe', 's'], [3, 'CO2', 'g']], o: { i: 1, el: 'C', a: 2, b: 4, p: 1 }, r: { i: 0, el: 'Fe', a: 3, b: 0, p: 0 } },
    { L: [[2, 'Fe', 'aq', '', '3+'], [1, 'Sn', 'aq', '', '2+']], R: [[2, 'Fe', 'aq', '', '2+'], [1, 'Sn', 'aq', '', '4+']], o: { i: 1, el: 'Sn', a: 2, b: 4, p: 1 }, r: { i: 0, el: 'Fe', a: 3, b: 2, p: 0 } },
    { L: [[1, 'CH4', 'g'], [2, 'O2', 'g']], R: [[1, 'CO2', 'g'], [2, 'H2O', 'g']], o: { i: 0, el: 'C', a: -4, b: 4, p: 0 }, r: { i: 1, el: 'O', a: 0, b: -2, p: [0, 1] } },
    { L: [[2, 'H2', 'g'], [1, 'O2', 'g']], R: [[2, 'H2O', 'l']], o: { i: 0, el: 'H', a: 0, b: 1, p: 0 }, r: { i: 1, el: 'O', a: 0, b: -2, p: 0 } },
    { L: [[2, 'Na', 's'], [1, 'Cl2', 'g']], R: [[2, 'NaCl', 's']], o: { i: 0, el: 'Na', a: 0, b: 1, p: 0 }, r: { i: 1, el: 'Cl', a: 0, b: -1, p: 0 } },
    { L: [[4, 'Fe', 's'], [3, 'O2', 'g']], R: [[2, 'Fe2O3', 's']], o: { i: 0, el: 'Fe', a: 0, b: 3, p: 0 }, r: { i: 1, el: 'O', a: 0, b: -2, p: 0 } },
    { L: [[1, 'H2O2', 'aq'], [2, 'I', 'aq', '', '−'], [2, 'H', 'aq', '', '+']], R: [[1, 'I2', 'aq'], [2, 'H2O', 'l']], o: { i: 1, el: 'I', a: -1, b: 0, p: 0 }, r: { i: 0, el: 'O', a: -1, b: -2, p: 1 }, s: { i: 2, el: 'H', on: 1, fake: 0, p: 1 } },
    { L: [[1, 'Cu', 's'], [4, 'H', 'aq', '', '+'], [2, 'NO3', 'aq', '', '−']], R: [[1, 'Cu', 'aq', '', '2+'], [2, 'NO2', 'g'], [2, 'H2O', 'l']], o: { i: 0, el: 'Cu', a: 0, b: 2, p: 0 }, r: { i: 2, el: 'N', a: 5, b: 4, p: 1, q: -1 }, s: { i: 1, el: 'H', on: 1, fake: 0, p: 2 } },
    { L: [[3, 'Cu', 's'], [8, 'H', 'aq', '', '+'], [2, 'NO3', 'aq', '', '−']], R: [[3, 'Cu', 'aq', '', '2+'], [2, 'NO', 'g'], [4, 'H2O', 'l']], o: { i: 0, el: 'Cu', a: 0, b: 2, p: 0 }, r: { i: 2, el: 'N', a: 5, b: 2, p: 1, q: -1 }, s: { i: 1, el: 'H', on: 1, fake: 0, p: 2 } },
    { L: [[2, 'Al', 's'], [1, 'Fe2O3', 's']], R: [[1, 'Al2O3', 's'], [2, 'Fe', 'l']], o: { i: 0, el: 'Al', a: 0, b: 3, p: 0 }, r: { i: 1, el: 'Fe', a: 3, b: 0, p: 1 } },
    { L: [[1, 'SO2', 'g'], [2, 'H2S', 'g']], R: [[3, 'S', 's'], [2, 'H2O', 'l']], o: { i: 1, el: 'S', a: -2, b: 0, p: 0 }, r: { i: 0, el: 'S', a: 4, b: 0, p: 0 } },
    { L: [[2, 'Mg', 's'], [1, 'CO2', 'g']], R: [[2, 'MgO', 's'], [1, 'C', 's']], o: { i: 0, el: 'Mg', a: 0, b: 2, p: 0 }, r: { i: 1, el: 'C', a: 4, b: 0, p: 1 } },
    { L: [[1, 'Br2', 'l'], [2, 'I', 'aq', '', '−']], R: [[2, 'Br', 'aq', '', '−'], [1, 'I2', 's']], o: { i: 1, el: 'I', a: -1, b: 0, p: 1 }, r: { i: 0, el: 'Br', a: 0, b: -1, p: 0 } },
    { L: [[1, 'CuO', 's'], [1, 'H2', 'g']], R: [[1, 'Cu', 's'], [1, 'H2O', 'g']], o: { i: 1, el: 'H', a: 0, b: 1, p: 1 }, r: { i: 0, el: 'Cu', a: 2, b: 0, p: 0 } },
    { L: [[2, 'MnO4', 'aq', '', '−'], [5, 'H2O2', 'aq'], [6, 'H', 'aq', '', '+']], R: [[2, 'Mn', 'aq', '', '2+'], [5, 'O2', 'g'], [8, 'H2O', 'l']], o: { i: 1, el: 'O', a: -1, b: 0, p: 1 }, r: { i: 0, el: 'Mn', a: 7, b: 2, p: 0, q: -1 }, s: { i: 2, el: 'H', on: 1, fake: 0, p: 2 } },
    { L: [[1, 'Cl2', 'g'], [2, 'Fe', 'aq', '', '2+']], R: [[2, 'Cl', 'aq', '', '−'], [2, 'Fe', 'aq', '', '3+']], o: { i: 1, el: 'Fe', a: 2, b: 3, p: 1 }, r: { i: 0, el: 'Cl', a: 0, b: -1, p: 0 } },
    { L: [[1, 'Pb', 's'], [1, 'PbO2', 's'], [2, 'H2SO4', 'aq']], R: [[2, 'PbSO4', 's'], [2, 'H2O', 'l']], o: { i: 0, el: 'Pb', a: 0, b: 2, p: 0 }, r: { i: 1, el: 'Pb', a: 4, b: 2, p: 0 }, s: { i: 2, el: 'S', on: 6, fake: 4, p: 0 } },
    { L: [[1, 'N2', 'g'], [3, 'H2', 'g']], R: [[2, 'NH3', 'g']], o: { i: 1, el: 'H', a: 0, b: 1, p: 0 }, r: { i: 0, el: 'N', a: 0, b: -3, p: 0 } },
    { L: [[2, 'Fe', 'aq', '', '3+'], [2, 'I', 'aq', '', '−']], R: [[2, 'Fe', 'aq', '', '2+'], [1, 'I2', 's']], o: { i: 1, el: 'I', a: -1, b: 0, p: 1 }, r: { i: 0, el: 'Fe', a: 3, b: 2, p: 0 } },
    { L: [[5, 'SO2', 'g'], [2, 'MnO4', 'aq', '', '−'], [2, 'H2O', 'l']], R: [[5, 'SO4', 'aq', '', '2−'], [2, 'Mn', 'aq', '', '2+'], [4, 'H', 'aq', '', '+']], o: { i: 0, el: 'S', a: 4, b: 6, p: 0 }, r: { i: 1, el: 'Mn', a: 7, b: 2, p: 1, q: -1 }, s: { i: 2, el: 'H', on: 1, fake: 0, p: 2 } },
    { L: [[2, 'NO', 'g'], [1, 'O2', 'g']], R: [[2, 'NO2', 'g']], o: { i: 0, el: 'N', a: 2, b: 4, p: 0 }, r: { i: 1, el: 'O', a: 0, b: -2, p: 0 } },
    { L: [[1, 'WO3', 's'], [3, 'H2', 'g']], R: [[1, 'W', 's'], [3, 'H2O', 'g']], o: { i: 1, el: 'H', a: 0, b: 1, p: 1 }, r: { i: 0, el: 'W', a: 6, b: 0, p: 0 } },
    { L: [[1, 'Fe', 's'], [2, 'H', 'aq', '', '+']], R: [[1, 'Fe', 'aq', '', '2+'], [1, 'H2', 'g']], o: { i: 0, el: 'Fe', a: 0, b: 2, p: 0 }, r: { i: 1, el: 'H', a: 1, b: 0, p: 1 } },
    { L: [[1, 'S', 's'], [1, 'O2', 'g']], R: [[1, 'SO2', 'g']], o: { i: 0, el: 'S', a: 0, b: 4, p: 0 }, r: { i: 1, el: 'O', a: 0, b: -2, p: 0 } },
    { L: [[2, 'Al', 's'], [3, 'Cl2', 'g']], R: [[2, 'AlCl3', 's']], o: { i: 0, el: 'Al', a: 0, b: 3, p: 0 }, r: { i: 1, el: 'Cl', a: 0, b: -1, p: 0 } },
    { L: [[1, 'Zn', 's'], [2, 'MnO2', 's']], R: [[1, 'ZnO', 's'], [1, 'Mn2O3', 's']], o: { i: 0, el: 'Zn', a: 0, b: 2, p: 0 }, r: { i: 1, el: 'Mn', a: 4, b: 3, p: 1 } }
  ]

  Gen.define({
    id: 'u4-redox-agent', topic: '4.9', also: ['4.7'], skill: 'justify', difficulty: 2, title: 'Species oxidized or reduced and the oxidizing or reducing agent, justified by oxidation numbers',
    make: function (h) {
      var rx = h.pick(RDX), ask = h.pick(['oxidized', 'reduced', 'oxidizing agent', 'reducing agent'])
      function on(v) { return v > 0 ? '+' + v : v < 0 ? '−' + (-v) : '0' }
      function sp(t) { return h.f(t[1], t[4]) }
      function st(t) { return sp(t) + '(' + t[2] + ')' }
      function prod(x) { return [].concat(x.p).map(function (i) { return st(rx.R[i]) }).join(' and ') }
      function reason(el, a, b) { return 'because the oxidation number of ' + el + ' ' + (b > a ? 'increases' : 'decreases') + ' from ' + on(a) + ' to ' + on(b) + '.' }
      var up = ask === 'oxidized' || ask === 'reducing agent' // the target is the species whose oxidation number goes up
      var T = up ? rx.o : rx.r, Uo = up ? rx.r : rx.o, fT = sp(rx.L[T.i]), fU = sp(rx.L[Uo.i]), fO = sp(rx.L[rx.o.i]), fR = sp(rx.L[rx.r.i])
      var what = { oxidized: 'the species that is oxidized', reduced: 'the species that is reduced', 'oxidizing agent': 'the oxidizing agent', 'reducing agent': 'the reducing agent' }[ask]
      var factT = T.el + ' is ' + on(T.a) + ' in ' + st(rx.L[T.i]) + ' and ' + on(T.b) + ' in ' + prod(T), factU = Uo.el + ' is ' + on(Uo.a) + ' in ' + st(rx.L[Uo.i]) + ' and ' + on(Uo.b) + ' in ' + prod(Uo)
      var roleU = { oxidized: 'the species that is reduced', reduced: 'the species that is oxidized', 'oxidizing agent': 'the reducing agent', 'reducing agent': 'the oxidizing agent' }[ask]
      var rule = { oxidized: 'Oxidation is a loss of electrons, which makes an oxidation number increase', reduced: 'Reduction is a gain of electrons, which makes an oxidation number decrease',
        'oxidizing agent': 'The oxidizing agent takes electrons from another species, so it is the species that is reduced (its oxidation number decreases)', 'reducing agent': 'The reducing agent gives electrons to another species, so it is the species that is oxidized (its oxidation number increases)' }[ask]
      // Choices follow the AP 2 × 2 pattern: the right species with the right reason (the key) or a wrong reason, and the other
      // species with its true change or a wrong reason. Naming the key's species in more choices than the other would give it away.
      var uTrue = { text: fU + ', ' + reason(Uo.el, Uo.a, Uo.b), why: 'The change described is real, but it makes ' + fU + ' ' + roleU + '. ' + rule + ', and that describes ' + fT + '.' }
      var tWrong = [{ text: fT + ', ' + reason(T.el, T.b, T.a), why: 'The species is right, but the change is described backward. ' + fT + ' is a reactant: ' + factT + ', so the oxidation number ' + (T.b > T.a ? 'increases' : 'decreases') + ' from ' + on(T.a) + ' to ' + on(T.b) + '.' }]
      var uWrong = [{ text: fU + ', ' + reason(Uo.el, Uo.b, Uo.a), why: 'This reads the equation from right to left. In the reaction as written, ' + factU + ', a change from ' + on(Uo.a) + ' to ' + on(Uo.b) + ', which makes ' + fU + ' ' + roleU + ', not ' + what + '.' }]
      var flip = T.a - (T.b - T.a)
      if (Math.abs(T.b - T.a) <= 3 && Math.abs(flip) <= 7) tWrong.push({ text: fT + ', ' + reason(T.el, T.a, flip), why: 'The species is right, but the change has the wrong sign. ' + (up ? 'Losing electrons makes an oxidation number more positive' : 'Gaining electrons makes an oxidation number more negative') + ': ' + factT + ', not ' + on(flip) + '.' })
      // the charge of an oxoanion taken as the oxidation number of its central atom (a wrong reason for the species that is reduced)
      if (rx.r.q !== undefined) (up ? uWrong : tWrong).push({ text: fR + ', ' + reason(rx.r.el, rx.r.q, rx.r.b), why: 'This uses the charge of the ' + fR + ' ion, ' + on(rx.r.q) + ', as the oxidation number of ' + rx.r.el + '. With each O at −2, ' + rx.r.el + ' is ' + on(rx.r.a) + ' in ' + fR + ', and it decreases to ' + on(rx.r.b) + ' in ' + prod(rx.r) + '.' })
      var third = h.pick(tWrong)
      if (rx.s && !up && h.chance(0.35)) {
        // a spectator such as H+ offered as the species reduced; the key's species then appears in only one choice
        var S = rx.s, fS = sp(rx.L[S.i])
        third = { text: fS + ', ' + reason(S.el, S.on, S.fake), why: 'No oxidation number changes in ' + fS + ': ' + S.el + ' is ' + on(S.on) + ' in ' + st(rx.L[S.i]) + ' and still ' + on(S.on) + ' in ' + st(rx.R[S.p]) + '. A species in which no oxidation number changes is neither oxidized nor reduced.' }
      }
      var wrong = [uTrue, h.pick(uWrong), third]
      var agent = ask.indexOf('agent') > 0
      return {
        stem: '<p>A reaction is represented by the balanced equation shown below.</p><p>' + eqn(h, rx.L, rx.R) + '</p><p>Which of the following identifies ' + what + ' in the reaction and correctly justifies the choice?</p>',
        correct: { text: fT + ', ' + reason(T.el, T.a, T.b), why: factT + ', so ' + fT + ' ' + (up ? 'loses electrons and is oxidized' : 'gains electrons and is reduced') + (agent ? '; the species that is ' + (up ? 'oxidized' : 'reduced') + ' is ' + what + '.' : '.') },
        wrong: wrong,
        solution: '<p>Assign oxidation numbers to the elements that change. ' + (up ? factT + '; ' + factU : factU + '; ' + factT) + '.</p><p>An increase in oxidation number is oxidation (loss of electrons), so ' + fO + ' is oxidized. A decrease is reduction (gain of electrons), so ' + fR + ' is reduced.</p><p>' + (agent ? 'The species that is reduced takes the electrons, so ' + fR + ' is the oxidizing agent; the species that is oxidized supplies them, so ' + fO + ' is the reducing agent.' : 'The answer must name the reactant and describe the change in the direction the reaction is written, from reactant to product.') + '</p>',
        takeaway: agent ? 'The oxidizing agent is the reactant that is reduced (oxidation number decreases); the reducing agent is the reactant that is oxidized (oxidation number increases).' : 'Oxidation is an increase in oxidation number (loss of electrons); reduction is a decrease (gain of electrons), read from reactant to product.'
      }
    }
  })
})(typeof window !== 'undefined' ? window : globalThis)
