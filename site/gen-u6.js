/* Unit 6 generators: specific heat with unit conversions (kg ↔ g, J ↔ kJ, cal ↔ J, per gram ↔ per mole) and thermal equilibrium. */
(function (g) {
  'use strict'
  var Gen = g.Gen
  var SUBST = [
    { name: 'aluminum', c: 0.897, f: 'Al' }, { name: 'iron', c: 0.449, f: 'Fe' }, { name: 'copper', c: 0.385, f: 'Cu' },
    { name: 'silver', c: 0.235, f: 'Ag' }, { name: 'lead', c: 0.128, f: 'Pb' }, { name: 'nickel', c: 0.444, f: 'Ni' },
    { name: 'zinc', c: 0.388, f: 'Zn' }, { name: 'granite', c: 0.790 }, { name: 'glass', c: 0.840 },
    { name: 'liquid water', c: 4.18, f: 'H2O' }, { name: 'ethanol', c: 2.44, f: 'C2H6O' }
  ]
  var METALS = SUBST.filter(function (s) { return s.f && s.f.length <= 2 })
  // Substances with a formula, for the per-gram ↔ per-mole generator only (not dropped into water, not used as "unknown metal").
  var MOLAR = SUBST.filter(function (s) { return s.f }).concat([
    { name: 'gold', c: 0.129, f: 'Au' }, { name: 'tin', c: 0.228, f: 'Sn' }, { name: 'platinum', c: 0.133, f: 'Pt' },
    { name: 'titanium', c: 0.523, f: 'Ti' }, { name: 'graphite', c: 0.709, f: 'C' }
  ])
  var CU = 'J/(g·°C)'

  /** Keeps the wrong choices that are clearly different from the correct value (more than tol, relative) and from each
      other (more than gap, relative), so that no wrong choice can pass for a rounded version of the right one. */
  function distinct(list, cv, tol, gap) {
    var kept = []
    list.forEach(function (w) {
      if (Math.abs(w.v - cv) <= tol * Math.abs(cv)) return
      if (kept.some(function (k) { return Math.abs(w.v - k.v) <= gap * Math.max(Math.abs(w.v), Math.abs(k.v)) })) return
      kept.push(w)
    })
    return kept
  }

  Gen.define({
    id: 'u6-heat-kj', topic: '6.4', skill: 'calc', difficulty: 2, conv: true, title: 'Heat absorbed, with kg → g and J → kJ conversions',
    make: function (h) {
      // Ethanol boils at 78°C, so its temperature range is kept below that.
      var s = h.pick(SUBST), mkg = h.step(0.15, 2.5, 0.05), t1 = h.step(15, 30, 0.5), dT = h.step(12, s.name === 'ethanol' ? 40 : 60, 0.5), t2 = h.clean(t1 + dT)
      var mg = h.clean(mkg * 1000), qJ = h.clean(mg * s.c * dT), qkJ = qJ / 1000
      var c = h.sig(s.c, 3), M = h.sig(mkg, 3), T1 = h.fix(t1, 1), T2 = h.fix(t2, 1), DT = h.fix(dT, 1), MG = h.sig(mg, 3), M100 = h.sig(mkg * 100, 3)
      var wrong = [
        { text: h.sig(qkJ / 1000, 3) + ' kJ', v: qkJ / 1000, why: 'This comes from using the mass as ' + M + ' g. The specific heat is per gram, so ' + M + ' kg must be written as ' + MG + ' g before multiplying, which makes the answer 1000 times larger.' },
        { text: h.sig(qJ, 3) + ' kJ', v: qJ, why: 'This is the number of joules, not kilojoules. The product <i>mc</i>Δ<i>T</i> with grams and ' + CU + ' is in joules and still has to be divided by 1000 J/kJ.' },
        { text: h.sig(qkJ / 10, 3) + ' kJ', v: qkJ / 10, why: 'This converts ' + M + ' kg to ' + M100 + ' g, as if a kilogram were 100 g. One kilogram is 1000 g, so the mass is ' + MG + ' g and the heat is 10 times larger.' },
        { text: h.sig(mg * s.c * t2 / 1000, 3) + ' kJ', v: mg * s.c * t2 / 1000, why: 'This uses the final temperature, ' + T2 + '°C, where the temperature change belongs. Only Δ<i>T</i> = ' + DT + '°C goes into <i>q</i> = <i>mc</i>Δ<i>T</i>.' },
        { text: h.sig(mg * s.c * t1 / 1000, 3) + ' kJ', v: mg * s.c * t1 / 1000, why: 'This uses the initial temperature, ' + T1 + '°C, where the temperature change belongs. Only Δ<i>T</i> = ' + DT + '°C goes into <i>q</i> = <i>mc</i>Δ<i>T</i>.' },
        { text: h.sig(s.c * dT, 3) + ' kJ', v: s.c * dT, why: 'This is <i>c</i>Δ<i>T</i> = ' + c + ' × ' + DT + ', the heat absorbed by each gram in joules (the same number as kilojoules per kilogram). It was never multiplied by the mass of the sample, ' + M + ' kg.' },
        { text: h.sig(mg * s.c * (t1 + t2) / 1000, 3) + ' kJ', v: mg * s.c * (t1 + t2) / 1000, why: 'This adds the two temperatures instead of subtracting them. The temperature change is the final temperature minus the initial temperature, ' + DT + '°C.' },
        { text: h.sig(mg * dT / 1000, 3) + ' kJ', v: mg * dT / 1000, why: 'This leaves out the specific heat capacity. Mass times temperature change is not an energy; it must be multiplied by ' + c + ' ' + CU + '.' },
        { text: h.sig(mg * s.c * (dT + 273) / 1000, 3) + ' kJ', v: mg * s.c * (dT + 273) / 1000, why: 'This adds 273 to the temperature change. A change of ' + DT + '°C is also a change of ' + DT + ' K, because the two scales have degrees of the same size; 273 is added only to convert a temperature, not a difference.' }
      ]
      return {
        stem: '<p>A ' + M + ' kg sample of ' + s.name + ' is heated from ' + T1 + '°C to ' + T2 + '°C. The specific heat capacity of ' + s.name + ' is ' + c + ' ' + CU + '. How much heat is absorbed by the sample?</p>',
        correct: { text: h.sig(qkJ, 3) + ' kJ', v: qkJ, why: 'The mass is converted to ' + MG + ' g so that it matches the per-gram specific heat, the temperature change of ' + DT + '°C is used, and the ' + h.sig(qJ, 3) + ' J that results is divided by 1000 to give kilojoules.' },
        wrong: distinct(wrong, qkJ, 0.1, 0.02),
        solution: '<p>The specific heat is given per gram, so first convert the mass: ' + M + ' kg × 1000 g/kg = ' + MG + ' g. The temperature change is Δ<i>T</i> = ' + T2 + '°C − ' + T1 + '°C = ' + DT + '°C.</p><p><i>q</i> = <i>mc</i>Δ<i>T</i> = (' + MG + ' g)(' + c + ' ' + CU + ')(' + DT + '°C) = ' + h.sig(qJ, 3) + ' J. Then convert to kilojoules: ' + h.sig(qJ, 3) + ' J ÷ 1000 J/kJ = ' + h.sig(qkJ, 3) + ' kJ.</p>',
        takeaway: 'Make the mass unit match the specific heat unit before multiplying, then convert joules to kilojoules at the end.'
      }
    }
  })

  Gen.define({
    id: 'u6-c-from-heat', topic: '6.4', skill: 'calc', difficulty: 2, conv: true, title: 'Specific heat from heat in kJ and mass in kg',
    make: function (h) {
      var s = h.pick(METALS), mkg = h.step(0.1, 0.95, 0.05), t1 = h.step(18, 26, 0.5), dT = h.step(8, 40, 0.5), t2 = h.clean(t1 + dT)
      var mg = h.clean(mkg * 1000), qkJ = h.roundSig(mg * s.c * dT / 1000, 3), qJ = h.clean(qkJ * 1000), c = qJ / (mg * dT)
      var M = h.fix(mkg, 3), T1 = h.fix(t1, 1), T2 = h.fix(t2, 1), DT = h.fix(dT, 1), MG = h.sig(mg, 3), Q = h.sig(qkJ, 3), QJ = h.sig(qJ, 3), M100 = h.sig(mkg * 100, 3)
      var wrong = [
        { text: h.sig(c / 1000, 3) + ' ' + CU, v: c / 1000, why: 'This leaves the heat as ' + Q + ' (kilojoules) while the answer is labeled in joules. The heat must be converted to ' + QJ + ' J, which makes the result 1000 times larger.' },
        { text: h.sig(c * 1000, 3) + ' ' + CU, v: c * 1000, why: 'This divides by the mass in kilograms, ' + M + ', so it is really a value per kilogram. The unit asked for is per gram, so the mass must be ' + MG + ' g.' },
        { text: h.sig(qJ / (mg * t2), 3) + ' ' + CU, v: qJ / (mg * t2), why: 'This divides by the final temperature, ' + T2 + '°C, rather than by the temperature change. The heat absorbed depends only on Δ<i>T</i> = ' + DT + '°C.' },
        { text: h.sig(c * 10, 3) + ' ' + CU, v: c * 10, why: 'This converts ' + M + ' kg to ' + M100 + ' g, as if a kilogram were 100 g. One kilogram is 1000 g, so the mass is ' + MG + ' g and the specific heat is 10 times smaller.' },
        { text: h.sig(qJ / (mg * t1), 3) + ' ' + CU, v: qJ / (mg * t1), why: 'This divides by the initial temperature, ' + T1 + '°C, rather than by the temperature change. The heat absorbed depends only on Δ<i>T</i> = ' + DT + '°C.' },
        { text: h.sig(qJ / mg, 3) + ' ' + CU, v: qJ / mg, why: 'This divides the heat by the mass only, which gives joules per gram. A specific heat is also per degree, so the result must be divided by Δ<i>T</i> = ' + DT + '°C.' },
        { text: h.sig(qJ / (mg * (t1 + t2)), 3) + ' ' + CU, v: qJ / (mg * (t1 + t2)), why: 'This divides by the sum of the two temperatures. The temperature change is the difference between them, ' + DT + '°C.' },
        { text: h.sig(qJ * dT / mg, 3) + ' ' + CU, v: qJ * dT / mg, why: 'This multiplies by the temperature change instead of dividing by it. Solving <i>q</i> = <i>mc</i>Δ<i>T</i> for <i>c</i> puts Δ<i>T</i> = ' + DT + '°C in the denominator, next to the mass.' }
      ]
      return {
        stem: '<p>A ' + M + ' kg block of an unknown metal absorbs ' + Q + ' kJ of heat, and its temperature rises from ' + T1 + '°C to ' + T2 + '°C. What is the specific heat capacity of the metal?</p>',
        correct: { text: h.sig(c, 3) + ' ' + CU, v: c, why: 'The heat is written as ' + QJ + ' J and the mass as ' + MG + ' g, and then <i>c</i> = <i>q</i> ÷ (<i>m</i>Δ<i>T</i>) with Δ<i>T</i> = ' + DT + '°C gives a value in ' + CU + '.' },
        wrong: distinct(wrong, c, 0.1, 0.02),
        solution: '<p>Rearrange <i>q</i> = <i>mc</i>Δ<i>T</i> to <i>c</i> = <i>q</i> ÷ (<i>m</i>Δ<i>T</i>). The answer choices are in ' + CU + ', so convert first: ' + Q + ' kJ = ' + QJ + ' J and ' + M + ' kg = ' + MG + ' g. The temperature change is ' + T2 + '°C − ' + T1 + '°C = ' + DT + '°C.</p><p><i>c</i> = ' + QJ + ' J ÷ (' + MG + ' g × ' + DT + '°C) = ' + h.sig(c, 3) + ' ' + CU + '.</p>',
        takeaway: 'Convert kJ to J and kg to g before solving for a specific heat in J/(g·°C); skipping one conversion shifts the answer by a factor of 1000.'
      }
    }
  })

  Gen.define({
    id: 'u6-molar-heat', topic: '6.4', skill: 'calc', difficulty: 2, conv: true, title: 'Specific heat ↔ molar heat capacity',
    make: function (h) {
      // The molar mass is used exactly as printed (four significant figures), so the student's arithmetic matches the key.
      var s = h.pick(MOLAR), M = h.roundSig(h.mm(s.f), 4), MS = h.sig(M, 4), c = h.sig(s.c, 3), mode = h.pick(['molar', 'specific', 'heat', 'heat'])
      var cm = s.c * M, nameF = s.name + ' (' + (s.f === 'C2H6O' ? 'C<sub>2</sub>H<sub>5</sub>OH' : h.f(s.f)) + ')'
      var particle = s.f.length <= 2 ? 'atom' : 'molecule', NAS = '6.022 × 10<sup>23</sup>'
      if (mode === 'molar') return {
        stem: '<p>The specific heat capacity of ' + nameF + ' is ' + c + ' ' + CU + ', and its molar mass is ' + MS + ' g/mol. What is the molar heat capacity of ' + s.name + '?</p>',
        correct: { text: h.sig(cm, 3) + ' J/(mol·°C)', v: cm, why: 'Multiplying the heat needed per gram by the number of grams in one mole, ' + c + ' ' + CU + ' × ' + MS + ' g/mol, cancels grams and leaves joules per mole per degree.' },
        wrong: distinct([
          { text: h.sig(s.c / M, 3) + ' J/(mol·°C)', v: s.c / M, why: 'This divides the specific heat by the molar mass. Dividing leaves grams squared in the denominator instead of canceling grams; one mole is ' + MS + ' g, so the per-gram value must be multiplied by ' + MS + '.' },
          { text: h.sig(cm / 1000, 3) + ' J/(mol·°C)', v: cm / 1000, why: 'This value was also divided by 1000, which would express it in kJ/(mol·°C). The choices are in J/(mol·°C), so no energy conversion is needed.' },
          { text: h.sig(M / s.c, 3) + ' J/(mol·°C)', v: M / s.c, why: 'This divides the molar mass by the specific heat, which inverts the energy unit. The joules must stay in the numerator: multiply ' + c + ' ' + CU + ' by ' + MS + ' g/mol.' },
          { text: h.sig(cm * 1000, 3) + ' J/(mol·°C)', v: cm * 1000, why: 'This value was also multiplied by 1000. The specific heat is already in joules, so no energy conversion is needed; only the gram-to-mole conversion applies.' },
          { text: h.sig(s.c * 6.022e23, 3) + ' J/(mol·°C)', v: s.c * 6.022e23, why: 'This multiplies by Avogadro’s number, ' + NAS + '. That number counts the particles in a mole; changing “per gram” to “per mole” needs the number of grams in a mole, ' + MS + ' g/mol.' }
        ], cm, 0.1, 0.02),
        solution: '<p>Specific heat is the heat needed per gram per degree; molar heat capacity is the heat needed per mole per degree. One mole of ' + s.name + ' has a mass of ' + MS + ' g, so multiply by the molar mass to change “per gram” into “per mole”:</p><p>' + c + ' ' + CU + ' × ' + MS + ' g/mol = ' + h.sig(cm, 3) + ' J/(mol·°C). The gram units cancel.</p>',
        takeaway: 'Molar heat capacity = specific heat × molar mass; check that the gram units cancel.'
      }
      if (mode === 'specific') {
        var CM = h.sig(cm, 3), cmR = h.roundSig(cm, 3), cs = cmR / M
        return {
          stem: '<p>The molar heat capacity of ' + nameF + ' is ' + CM + ' J/(mol·°C), and its molar mass is ' + MS + ' g/mol. What is the specific heat capacity of ' + s.name + '?</p>',
          correct: { text: h.sig(cs, 3) + ' ' + CU, v: cs, why: 'Dividing the heat needed per mole by the number of grams in one mole, ' + CM + ' J/(mol·°C) ÷ ' + MS + ' g/mol, cancels moles and leaves joules per gram per degree.' },
          wrong: distinct([
            { text: h.sig(cmR * M, 3) + ' ' + CU, v: cmR * M, why: 'This multiplies by the molar mass. A gram is a much smaller amount than a mole of this substance, so the per-gram value must be smaller than the per-mole value: divide by ' + MS + ' g/mol.' },
            { text: h.sig(M / cmR, 3) + ' ' + CU, v: M / cmR, why: 'This divides the molar mass by the molar heat capacity, which puts the joules in the denominator. The correct setup is ' + CM + ' J/(mol·°C) ÷ ' + MS + ' g/mol.' },
            { text: h.sig(cs / 1000, 3) + ' ' + CU, v: cs / 1000, why: 'This value was also divided by 1000, as if converting joules to kilojoules. The choices are in J/(g·°C), so only the mole-to-gram conversion is needed.' },
            { text: h.sig(cs * 1000, 3) + ' ' + CU, v: cs * 1000, why: 'This value was also multiplied by 1000. The molar heat capacity is already in joules, so only the mole-to-gram conversion is needed.' },
            { text: h.sig(cmR / 6.022e23, 3) + ' ' + CU, v: cmR / 6.022e23, why: 'This divides by Avogadro’s number, ' + NAS + ', which gives the heat capacity of a single ' + particle + ', not of one gram. Going from “per mole” to “per gram” needs the number of grams in a mole, ' + MS + ' g/mol.' }
          ], cs, 0.1, 0.02),
          solution: '<p>Molar heat capacity is the heat needed per mole per degree; specific heat is the heat needed per gram per degree. One mole of ' + s.name + ' is ' + MS + ' g, so divide by the molar mass to change “per mole” into “per gram”:</p><p>' + CM + ' J/(mol·°C) ÷ ' + MS + ' g/mol = ' + h.sig(cs, 3) + ' ' + CU + '. The mole units cancel.</p>',
          takeaway: 'Specific heat = molar heat capacity ÷ molar mass; a per-gram value is always smaller than the per-mole value.'
        }
      }
      var n = h.step(0.5, 4, 0.25), t1 = h.step(18, 25, 0.5), dT = h.step(10, 45, 0.5), t2 = h.clean(t1 + dT), grams = n * M, qJ = grams * s.c * dT, qkJ = qJ / 1000
      // The worked solution prints the mass with four significant figures; the answer must not depend on that rounding.
      if (h.sig(h.roundSig(grams, 4) * s.c * dT, 3) !== h.sig(qJ, 3)) return null
      var N = h.sig(n, 3), DT = h.fix(dT, 1), T1 = h.fix(t1, 1), T2 = h.fix(t2, 1), G = h.sig(grams, 4)
      return {
        stem: '<p>How much heat is required to raise the temperature of ' + N + ' mol of ' + nameF + ' from ' + T1 + '°C to ' + T2 + '°C? The specific heat capacity of ' + s.name + ' is ' + c + ' ' + CU + ', and its molar mass is ' + MS + ' g/mol.</p>',
        correct: { text: h.sig(qkJ, 3) + ' kJ', v: qkJ, why: 'The amount is first converted to a mass, ' + N + ' mol × ' + MS + ' g/mol = ' + G + ' g, which matches the per-gram specific heat; the joules from <i>mc</i>Δ<i>T</i> are then divided by 1000.' },
        wrong: distinct([
          { text: h.sig(n * s.c * dT / 1000, 3) + ' kJ', v: n * s.c * dT / 1000, why: 'This puts ' + N + ' mol directly into <i>q</i> = <i>mc</i>Δ<i>T</i> as if it were a mass in grams. The specific heat is per gram, so the amount must first be converted to ' + G + ' g.' },
          { text: h.sig(qJ, 3) + ' kJ', v: qJ, why: 'This is the number of joules. With grams and ' + CU + ' the product is in joules and must be divided by 1000 J/kJ.' },
          { text: h.sig(n / M * s.c * dT / 1000, 3) + ' kJ', v: n / M * s.c * dT / 1000, why: 'This divides the number of moles by the molar mass. Each mole has a mass of ' + MS + ' g, so converting moles to grams requires multiplying by ' + MS + ' g/mol.' },
          { text: h.sig(grams * s.c * t2 / 1000, 3) + ' kJ', v: grams * s.c * t2 / 1000, why: 'This uses the final temperature, ' + T2 + '°C, in place of the temperature change. Only Δ<i>T</i> = ' + DT + '°C belongs in <i>q</i> = <i>mc</i>Δ<i>T</i>.' },
          { text: h.sig(grams * s.c * t1 / 1000, 3) + ' kJ', v: grams * s.c * t1 / 1000, why: 'This uses the initial temperature, ' + T1 + '°C, in place of the temperature change. Only Δ<i>T</i> = ' + DT + '°C belongs in <i>q</i> = <i>mc</i>Δ<i>T</i>.' },
          { text: h.sig(grams * s.c * (t1 + t2) / 1000, 3) + ' kJ', v: grams * s.c * (t1 + t2) / 1000, why: 'This adds the two temperatures instead of subtracting them. The temperature change is the final temperature minus the initial temperature, ' + DT + '°C.' }
        ], qkJ, 0.1, 0.02),
        solution: '<p>The specific heat is per gram, so convert moles to grams: ' + N + ' mol × ' + MS + ' g/mol = ' + G + ' g. The temperature change is ' + T2 + '°C − ' + T1 + '°C = ' + DT + '°C.</p><p><i>q</i> = <i>mc</i>Δ<i>T</i> = (' + G + ' g)(' + c + ' ' + CU + ')(' + DT + '°C) = ' + h.sig(qJ, 3) + ' J = ' + h.sig(qkJ, 3) + ' kJ.</p>',
        takeaway: 'When the amount is in moles and the specific heat is per gram, convert moles to grams with the molar mass first.'
      }
    }
  })

  Gen.define({
    id: 'u6-cal-joule', topic: '6.4', skill: 'calc', difficulty: 2, conv: true, title: 'Calories ↔ joules with specific heat',
    make: function (h) {
      if (h.chance(0.5)) {
        var m = h.step(120, 900, 10), t1 = h.step(15, 25, 0.5), dT = h.step(20, 70, 0.5), t2 = h.clean(t1 + dT), qcal = m * dT, qkJ = qcal * 4.184 / 1000
        // The worked solution prints the calories with three significant figures; the answer must not depend on that rounding.
        if (h.sig(h.roundSig(qcal, 3) * 4.184, 3) !== h.sig(qcal * 4.184, 3)) return null
        var Mg = h.sig(m, 3) + (m % 100 === 0 ? '.' : ''), T1 = h.fix(t1, 1), T2 = h.fix(t2, 1), DT = h.fix(dT, 1)
        return {
          stem: '<p>The specific heat capacity of liquid water is 1.00 cal/(g·°C), and 1 cal = 4.184 J. How much heat is needed to warm ' + Mg + ' g of water from ' + T1 + '°C to ' + T2 + '°C?</p>',
          correct: { text: h.sig(qkJ, 3) + ' kJ', v: qkJ, why: 'The heat is ' + h.sig(qcal, 3) + ' cal from <i>mc</i>Δ<i>T</i>; multiplying by 4.184 J/cal gives ' + h.sig(qcal * 4.184, 3) + ' J, and dividing by 1000 gives kilojoules.' },
          wrong: distinct([
            { text: h.sig(qcal / 4.184 / 1000, 3) + ' kJ', v: qcal / 4.184 / 1000, why: 'This divides the calories by 4.184. A calorie is larger than a joule, so the number of joules must be larger than the number of calories: multiply by 4.184 J/cal.' },
            { text: h.sig(qcal * 4.184, 3) + ' kJ', v: qcal * 4.184, why: 'This is the heat in joules. After multiplying by 4.184 J/cal the result must still be divided by 1000 J/kJ.' },
            { text: h.sig(qcal / 1000, 3) + ' kJ', v: qcal / 1000, why: 'This converts calories to kilocalories and labels the result kilojoules. The factor 4.184 J/cal was never applied, so the energy unit is still based on the calorie.' },
            { text: h.sig(m * t2 * 4.184 / 1000, 3) + ' kJ', v: m * t2 * 4.184 / 1000, why: 'This uses the final temperature, ' + T2 + '°C, in place of the temperature change. Only Δ<i>T</i> = ' + DT + '°C belongs in <i>q</i> = <i>mc</i>Δ<i>T</i>.' },
            { text: h.sig(m * t1 * 4.184 / 1000, 3) + ' kJ', v: m * t1 * 4.184 / 1000, why: 'This uses the initial temperature, ' + T1 + '°C, in place of the temperature change. Only Δ<i>T</i> = ' + DT + '°C belongs in <i>q</i> = <i>mc</i>Δ<i>T</i>.' },
            { text: h.sig(m * (t1 + t2) * 4.184 / 1000, 3) + ' kJ', v: m * (t1 + t2) * 4.184 / 1000, why: 'This adds the two temperatures instead of subtracting them. The temperature change is the final temperature minus the initial temperature, ' + DT + '°C.' },
            { text: h.sig(m * (dT + 273) * 4.184 / 1000, 3) + ' kJ', v: m * (dT + 273) * 4.184 / 1000, why: 'This adds 273 to the temperature change. A change of ' + DT + '°C is also a change of ' + DT + ' K; 273 is added only to convert a temperature, not a temperature difference.' }
          ], qkJ, 0.1, 0.02),
          solution: '<p>Find the heat in calories first, since the specific heat is in cal/(g·°C): Δ<i>T</i> = ' + T2 + '°C − ' + T1 + '°C = ' + DT + '°C, so <i>q</i> = (' + Mg + ' g)(1.00 cal/(g·°C))(' + DT + '°C) = ' + h.sig(qcal, 3) + ' cal.</p><p>Convert the energy unit: ' + h.sig(qcal, 3) + ' cal × 4.184 J/cal = ' + h.sig(qcal * 4.184, 3) + ' J = ' + h.sig(qkJ, 3) + ' kJ.</p>',
          takeaway: 'To go from calories to joules multiply by 4.184; the joule is the smaller unit, so the number gets larger.'
        }
      }
      var s = h.pick(SUBST.filter(function (x) { return x.c < 4 })), toKJ = h.chance(0.5)
      var ccal = h.roundSig(s.c / 4.184, 3), cJ = ccal * 4.184, cSI = cJ * 1000, C = h.sig(ccal, 3), CJ = h.sig(cJ, 3), CSI = h.sig(cSI, 3)
      if (toKJ) return {
        stem: '<p>A reference table lists the specific heat capacity of ' + s.name + ' as ' + C + ' cal/(g·°C). What is this value in kJ/(kg·K)? (1 cal = 4.184 J)</p>',
        correct: { text: CJ + ' kJ/(kg·K)', v: cJ, why: 'Multiplying by 4.184 J/cal changes the energy unit to joules; the factor of 1000 g/kg and the factor of 1000 J/kJ then cancel, and no temperature factor is needed because a change of 1 K is the same size as a change of 1°C.' },
        wrong: distinct([
          { text: CSI + ' kJ/(kg·K)', v: cSI, why: 'This is the value in J/(kg·K). The question asks for kilojoules, so it must still be divided by 1000 J/kJ.' },
          { text: C + ' kJ/(kg·K)', v: ccal, why: 'This keeps the number from the table. The factors of 1000 for grams to kilograms and for joules to kilojoules do cancel, but the calories still have to be converted with 1 cal = 4.184 J.' },
          { text: h.sig(ccal / 4.184, 3) + ' kJ/(kg·K)', v: ccal / 4.184, why: 'This divides by 4.184. A calorie is larger than a joule, so the number of joules must be larger than the number of calories: multiply by 4.184 J/cal.' },
          { text: h.sig(ccal * 1000, 3) + ' kJ/(kg·K)', v: ccal * 1000, why: 'This changes grams to kilograms but never converts the energy unit, so it is a value in cal/(kg·K). The calories must be converted to joules and then to kilojoules.' },
          { text: h.sig(cJ / 1000, 3, 'sci') + ' kJ/(kg·K)', v: cJ / 1000, why: 'This converts joules to kilojoules but leaves the value per gram, so it is in kJ/(g·K). A kilogram is 1000 g, so the value per kilogram is 1000 times larger.' },
          { text: h.sig(cSI * 1000, 3) + ' kJ/(kg·K)', v: cSI * 1000, why: 'This multiplies by 1000 to go from joules to kilojoules. A kilojoule is the larger unit, so the number of kilojoules is the number of joules divided by 1000.' }
        ], cJ, 0.1, 0.02),
        solution: '<p>Energy: ' + C + ' cal/(g·°C) × 4.184 J/cal = ' + CJ + ' J/(g·°C). Mass: the gram is in the denominator, so multiply by 1000 g/kg to get ' + CSI + ' J/(kg·°C). Energy again: divide by 1000 J/kJ to get ' + CJ + ' kJ/(kg·°C).</p><p>Temperature: specific heat involves a temperature <i>change</i>, and a change of 1°C equals a change of 1 K, so kJ/(kg·°C) and kJ/(kg·K) have the same value. The answer is ' + CJ + ' kJ/(kg·K), the same number as in J/(g·°C).</p>',
        takeaway: 'A specific heat has the same number in J/(g·°C) and in kJ/(kg·K): the two factors of 1000 cancel, and Celsius and kelvin degrees are the same size.'
      }
      return {
        stem: '<p>A reference table lists the specific heat capacity of ' + s.name + ' as ' + C + ' cal/(g·°C). What is this value in J/(kg·K)? (1 cal = 4.184 J)</p>',
        correct: { text: CSI + ' J/(kg·K)', v: cSI, why: 'Multiplying by 4.184 J/cal changes the energy unit, multiplying by 1000 g/kg changes “per gram” to “per kilogram”, and no temperature factor is needed because a change of 1 K is the same size as a change of 1°C.' },
        wrong: distinct([
          { text: CJ + ' J/(kg·K)', v: cJ, why: 'This converts calories to joules but leaves the value per gram. A kilogram is 1000 g, so heating a kilogram takes 1000 times as much energy as heating a gram.' },
          { text: h.sig(cSI + 273, 3) + ' J/(kg·K)', v: cSI + 273, why: 'This adds 273 as if a temperature were being converted to kelvin. A specific heat is per degree of temperature change, and a change of 1 K is the same size as a change of 1°C, so 273 does not appear.' },
          { text: h.sig(ccal / 4.184 * 1000, 3) + ' J/(kg·K)', v: ccal / 4.184 * 1000, why: 'This divides by 4.184. A calorie is larger than a joule, so the number of joules must be larger than the number of calories: multiply by 4.184 J/cal.' },
          { text: h.sig(cSI * 1000, 3) + ' J/(kg·K)', v: cSI * 1000, why: 'This uses 4184 J for each calorie, which is the size of a kilocalorie. The table value is in calories, and 1 cal = 4.184 J.' },
          { text: h.sig(ccal * 1000, 3) + ' J/(kg·K)', v: ccal * 1000, why: 'This changes grams to kilograms but never converts calories to joules. The energy unit also has to change, using 1 cal = 4.184 J.' },
          { text: h.sig(cJ / 1000, 3, 'sci') + ' J/(kg·K)', v: cJ / 1000, why: 'This divides by 1000 when changing grams to kilograms. The mass unit is in the denominator, so a value per kilogram is 1000 times larger than a value per gram.' }
        ], cSI, 0.1, 0.02),
        solution: '<p>Two units change. Energy: ' + C + ' cal/(g·°C) × 4.184 J/cal = ' + CJ + ' J/(g·°C). Mass: the gram is in the denominator, so multiply by 1000 g/kg to get ' + CSI + ' J/(kg·°C).</p><p>Temperature: specific heat involves a temperature <i>change</i>, and a change of 1°C equals a change of 1 K, so J/(kg·°C) and J/(kg·K) have the same value. The answer is ' + CSI + ' J/(kg·K).</p>',
        takeaway: 'A unit in the denominator converts the opposite way: per gram to per kilogram multiplies by 1000; Celsius and kelvin degrees are the same size.'
      }
    }
  })

  Gen.define({
    id: 'u6-final-temp', topic: '6.4', also: ['6.3'], skill: 'calc', difficulty: 3, conv: true, title: 'Final temperature when a metal and water reach thermal equilibrium',
    make: function (h) {
      // hot = a hot metal goes into cool water (the water warms a little); otherwise a room-temperature metal goes into hot water.
      var s = h.pick(METALS), hot = h.chance(0.6), mm = h.step(25, 150, 5), wkg = h.step(0.1, 0.3, 0.025), mw = h.clean(wkg * 1000), cw = 4.18
      var tm = hot ? h.step(75, 100, 0.5) : h.step(15, 25, 0.5), tw = hot ? h.step(18, 25, 0.5) : h.step(60, 85, 0.5)
      var Cm = mm * s.c, Cw = mw * cw, tf = (Cm * tm + Cw * tw) / (Cm + Cw), inKg = h.chance(0.6)
      // The worked solution prints the two heat capacities with four significant figures; the answer must not depend on that rounding.
      // (Checked for three-figure rounding as well, in case a student rounds the intermediate values harder.)
      var CmR = h.roundSig(Cm, 4), CwR = h.roundSig(Cw, 4), Cm3 = h.roundSig(Cm, 3), Cw3 = h.roundSig(Cw, 3), CmS = h.sig(Cm, 4), CwS = h.sig(Cw, 4)
      if (h.fix((CmR * tm + CwR * tw) / (CmR + CwR), 1) !== h.fix(tf, 1) || h.fix((Cm3 * tm + Cw3 * tw) / (Cm3 + Cw3), 1) !== h.fix(tf, 1)) return null
      if (Math.abs(tf - tw) < 1) return null // a change the thermometer could barely show makes a poor question
      if (Math.abs(tf * 10 - Math.floor(tf * 10) - 0.5) < 0.05) return null // too close to a rounding boundary of the first decimal place
      var water = inKg ? h.fix(wkg, 3) + ' kg' : h.sig(mw, 3) + (mw % 100 === 0 ? '.' : '') + ' g'
      var c = h.sig(s.c, 3), MM = h.sig(mm, 3) + (mm % 100 === 0 ? '.' : ''), TM = h.fix(tm, 1), TW = h.fix(tw, 1), MW = h.sig(mw, 3), WK = h.fix(wkg, 3)
      function val(x) { return +h.fix(x, 1).replace('−', '-') }
      var tfv = val(tf), wrong = []
      function add(x, why) {
        var v = val(x)
        if (Math.abs(v - tfv) < 0.5 || wrong.some(function (w) { return Math.abs(w.v - v) < 1.5 })) return
        wrong.push({ text: h.fix(x, 1) + '°C', v: v, why: why })
      }
      add((tm + tw) / 2, 'This is the average of the two starting temperatures. The final temperature is halfway only if both objects have the same heat capacity (mass × specific heat); here the water’s is larger (' + CwS + ' J/°C compared with ' + CmS + ' J/°C), so the final temperature is closer to ' + TW + '°C.')
      add(Math.abs(tf - tw), 'This is the size of the water’s temperature change, not its final temperature. The change must be ' + (hot ? 'added to' : 'subtracted from') + ' the starting temperature of ' + TW + '°C.')
      add((mm * tm + mw * tw) / (mm + mw), 'This weights the two temperatures by mass alone. A gram of water has a larger heat capacity than a gram of ' + s.name + ', so the specific heats must be included in the weighting.')
      var signErr = (Cw * tw - Cm * tm) / (Cw - Cm)
      if (signErr > 0 && signErr < 100) add(signErr, 'This comes from a sign error: both temperature changes were written as initial minus final, which makes the water ' + (hot ? 'cool down when a hotter' : 'warm up when a cooler') + ' object is added. The water ' + (hot ? 'gains the heat the ' + s.name + ' loses' : 'loses the heat the ' + s.name + ' gains') + ', so its final temperature must be ' + (hot ? 'above' : 'below') + ' ' + TW + '°C.')
      if (inKg) add((Cm * tm + wkg * cw * tw) / (Cm + wkg * cw), 'This uses the water’s mass as ' + WK + ' g. The specific heats are per gram, so ' + WK + ' kg must be written as ' + MW + ' g; with only ' + WK + ' g of water the mixture would end close to the temperature of the ' + s.name + '.')
      add((Cm * tw + Cw * tm) / (Cm + Cw), 'This pairs each heat capacity with the other object’s starting temperature. The ' + s.name + ' (' + CmS + ' J/°C) starts at ' + TM + '°C and the water (' + CwS + ' J/°C) starts at ' + TW + '°C.')
      var balance = hot
        ? 'Heat lost by the metal equals heat gained by the water: <i>m</i><sub>metal</sub><i>c</i><sub>metal</sub>(<i>T</i><sub>metal</sub> − <i>T</i><sub>f</sub>) = <i>m</i><sub>water</sub><i>c</i><sub>water</sub>(<i>T</i><sub>f</sub> − <i>T</i><sub>water</sub>).'
        : 'Heat gained by the metal equals heat lost by the water: <i>m</i><sub>metal</sub><i>c</i><sub>metal</sub>(<i>T</i><sub>f</sub> − <i>T</i><sub>metal</sub>) = <i>m</i><sub>water</sub><i>c</i><sub>water</sub>(<i>T</i><sub>water</sub> − <i>T</i><sub>f</sub>).'
      var equation = hot
        ? CmS + '(' + TM + ' − <i>T</i><sub>f</sub>) = ' + CwS + '(<i>T</i><sub>f</sub> − ' + TW + ')'
        : CmS + '(<i>T</i><sub>f</sub> − ' + TM + ') = ' + CwS + '(' + TW + ' − <i>T</i><sub>f</sub>)'
      return {
        stem: '<p>' + (/^8/.test(MM) ? 'An ' : 'A ') + MM + ' g piece of ' + s.name + ' at ' + TM + '°C is placed in ' + water + ' of water at ' + TW + '°C in an insulated cup. The specific heat capacities are ' + c + ' ' + CU + ' for ' + s.name + ' and 4.18 ' + CU + ' for water. If no heat is exchanged with the surroundings, what is the final temperature of the water?</p>',
        correct: { text: h.fix(tf, 1) + '°C', v: tfv, why: 'Setting the heat ' + (hot ? 'lost' : 'gained') + ' by the ' + s.name + ' equal to the heat ' + (hot ? 'gained' : 'lost') + ' by the water, with both masses in grams, gives a final temperature between the two starting temperatures and closer to ' + TW + '°C, because the water has the larger heat capacity.' },
        wrong: wrong,
        solution: '<p>' + balance + (inKg ? ' Use the water’s mass in grams: ' + WK + ' kg = ' + MW + ' g.' : '') + '</p><p>Heat capacity of the metal: ' + MM + ' g × ' + c + ' ' + CU + ' = ' + CmS + ' J/°C. Heat capacity of the water: ' + MW + ' g × 4.18 ' + CU + ' = ' + CwS + ' J/°C.</p><p>' + equation + ', so <i>T</i><sub>f</sub> = (' + CmS + ' × ' + TM + ' + ' + CwS + ' × ' + TW + ') ÷ (' + CmS + ' + ' + CwS + ') = ' + h.fix(tf, 1) + '°C.</p>',
        takeaway: 'At thermal equilibrium heat lost equals heat gained; the object with the larger mass × specific heat changes temperature the least.'
      }
    }
  })
})(typeof window !== 'undefined' ? window : globalThis)
