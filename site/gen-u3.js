/* Unit 3 generators: ideal gas law, molar mass of a gas, partial pressures, solution composition, photons, Beer–Lambert law and proportional gas reasoning. */
(function (g) {
  'use strict'
  var Gen = g.Gen

  // ---- shared helpers ----
  /** Three significant figures for given data; a whole number that ends in zero gets a decimal point ("250." mL). */
  function d3(h, x) { var s = h.sig(x, 3); return /^\d\d0$/.test(s) ? s + '.' : s }
  /** A molar mass as a student adds it up from the periodic table (2.016, 4.00, 28.02, 131.29, 16.042): printed unrounded,
   *  so that the arithmetic in the explanations matches what the student gets. */
  function mmS(h, M) {
    if (M < 10) return h.fix(M, 3).replace(/0$/, '')
    var d = (String(h.clean(M)).split('.')[1] || '').length
    return h.fix(M, Math.max(2, d))
  }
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
  /** The same idea for values that may be negative (Celsius temperatures): at least `gap` units from the key and from each other. */
  function apartAbs(cv, pool, gap, floor) {
    var out = []
    pool.forEach(function (w) {
      if (!w || typeof w.v !== 'number' || !isFinite(w.v) || w.v <= floor) return
      if (Math.abs(w.v - cv) < gap) return
      if (out.some(function (k) { return Math.abs(w.v - k.v) < gap })) return
      out.push(w)
    })
    return out
  }
  /** An intermediate shown with n significant figures, or more when the next printed step would not reproduce the key:
   *  ok(xr) receives x rounded to k figures and says whether the solution's next step, done with that value, gives the
   *  same three-figure result as the key. */
  function carry(h, x, n, ok) {
    for (var k = n; k < n + 3; k++) if (ok(h.roundSig(x, k))) return sigL(h, x, k)
    return h.sig(x, n)
  }
  /** h.sig, switching to scientific notation when a small value would need seven or more decimal places. */
  function sigL(h, x, k) { var s = h.sig(x, k); return /\.\d{7,}/.test(s) ? h.sig(x, k, 'sci') : s }
  /** Strings for a "moles × molar mass = mass" line whose product reproduces the key `target` (a three-figure string):
   *  more digits for the moles first, then the unrounded periodic-table molar mass if its four-figure value is the cause. */
  function prodS(h, n, M, target) {
    var list = [mmS(h, M), String(h.clean(M))], i, k
    for (i = 0; i < list.length; i++) for (k = 4; k <= 6; k++) if (h.sig(h.roundSig(n, k) * Number(list[i]), 3) === target) return { sn: sigL(h, n, k), sM: list[i] }
    return { sn: h.sig(n, 4), sM: list[0] }
  }
  function torrP(h, raw) {
    var u = h.pick(['torr', 'torr', 'mm Hg']), s = raw >= 1000 ? String(raw) : d3(h, raw)
    return { torr: true, raw: raw, sRaw: s, atm: raw / 760, unit: u, txt: s + ' ' + u, sAtm: h.sig(raw / 760, 4), conv: s + ' ' + u + ' × (1 atm/760 ' + u + ') = ' + h.sig(raw / 760, 4) + ' atm' }
  }
  function atmP(h, a) { return { torr: false, raw: a, atm: a, unit: 'atm', txt: h.sig(a, 3) + ' atm', sAtm: h.sig(a, 3), conv: '' } }
  /** A pressure given either in torr / mm Hg (three-digit whole number) or in atm (multiple of 0.05). */
  function pressure(h, lo, hi, pTorr) {
    if (h.chance(pTorr === undefined ? 0.55 : pTorr)) {
      return torrP(h, h.int(Math.max(300, Math.round(lo * 760)), Math.round(hi * 760)))
    }
    return atmP(h, h.step(lo, hi, 0.05))
  }
  /** 'A ' or 'An ' for a number that follows ("An 8.50 L flask", "An 11.5 L flask", "A 110 mL flask"). */
  function art(s) { return /^(8|11(\D|$)|18(\D|$))/.test(s) ? 'An ' : 'A ' }
  var RU = '0.08206 L·atm/(mol·K)'
  /** "250." at the end of a sentence would read "250..": keep a single period. */
  function tidy(s) { return typeof s === 'string' ? s.replace(/(\d)\.\.(?!\.)/g, '$1.') : s }
  /** Gen.define with that clean-up applied to every text field of the question. */
  function define(spec) {
    var make = spec.make
    spec.make = function (h) {
      var q = make(h)
      if (!q) return q
      ;['stem', 'ask', 'solution', 'takeaway'].forEach(function (k) { if (q[k]) q[k] = tidy(q[k]) })
      q.correct.why = tidy(q.correct.why)
      q.wrong.forEach(function (w) { w.why = tidy(w.why) })
      return q
    }
    Gen.define(spec)
  }

  // ---- 3.4 gases ----
  var GASES = [
    { n: 'helium', f: 'He' }, { n: 'neon', f: 'Ne' }, { n: 'argon', f: 'Ar' }, { n: 'krypton', f: 'Kr' }, { n: 'xenon', f: 'Xe' },
    { n: 'nitrogen', f: 'N2', atom: 'N' }, { n: 'oxygen', f: 'O2', atom: 'O' }, { n: 'hydrogen', f: 'H2', atom: 'H' },
    { n: 'carbon dioxide', f: 'CO2' }, { n: 'carbon monoxide', f: 'CO' }, { n: 'methane', f: 'CH4' }, { n: 'ethane', f: 'C2H6' },
    { n: 'propane', f: 'C3H8' }, { n: 'ammonia', f: 'NH3' }, { n: 'sulfur dioxide', f: 'SO2' }, { n: 'dinitrogen monoxide', f: 'N2O' }
  ]
  // Gases that condense at modest pressures: [normal boiling (or sublimation) point in K, enthalpy of vaporization in kJ/mol,
  // critical temperature in K]. A named gas must stay well below its vapor pressure, or the sample would partly liquefy and the
  // ideal gas law would not describe it.
  var COND = { SO2: [263.1, 24.9, 430.6], NH3: [239.8, 23.3, 405.5], C3H8: [231.1, 19.0, 369.8], C4H10: [272.7, 22.4, 425.1], Cl2: [239.1, 20.4, 417.0],
    C2H6: [184.6, 14.7, 305.3], CO2: [194.7, 25.2, 304.2], N2O: [184.7, 16.5, 309.6], Xe: [165.1, 12.6, 289.7], SF6: [209.3, 23.0, 318.7], Kr: [119.8, 9.1, 209.4] }
  /** True when a pressure P (atm) at T (K) is at most half of the substance's estimated vapor pressure (Clausius–Clapeyron), or T is above its critical temperature. */
  function gasOK(f, P, T) {
    var c = COND[f]
    if (!c || T >= c[2]) return true
    return P <= 0.5 * Math.exp(c[1] * 1000 / 8.314 * (1 / c[0] - 1 / T))
  }

  define({
    id: 'u3-ideal-gas', topic: '3.4', also: ['1.1'], skill: 'calc', difficulty: 2, conv: true, title: 'Ideal gas law solved for P, V, n, mass or temperature (mL, °C and torr conversions)',
    make: function (h) {
      var mode = h.pick(['P', 'V', 'n', 'mass', 'T']), gas = h.pick(GASES), M = h.mm(gas.f), sM = mmS(h, M), fG = h.f(gas.f), R = h.R
      var t = h.int(12, 98), T = t + 273, kel = t + '°C + 273 = ' + T + ' K', gname = gas.n + ' gas, ' + fG + ','
      var useMass, n0, m, n, sm, sn, VmL, V, sV, P, pr, wrong, x, U, inML, vTxt, vConv, molLine
      var r8 = 8.314 / R
      function atomErr(factor, unit, verb) {
        if (!gas.atom) return null
        var Ma = h.mass(gas.atom)
        return { why: 'This uses ' + mmS(h, Ma) + ' g/mol, the molar mass of a single ' + gas.atom + ' atom. ' + gas.n.charAt(0).toUpperCase() + gas.n.slice(1) + ' gas consists of ' + fG + ' molecules with a molar mass of ' + sM + ' g/mol, so the result is ' + verb + '.' }
      }

      if (mode === 'P') {
        useMass = h.chance(0.85); n0 = h.step(0.01, 0.25, 0.005); m = h.roundSig(n0 * M, 3); n = useMass ? m / M : n0
        VmL = h.step(200, 950, 25); V = VmL / 1000; P = n * R * T / V
        if (P < 0.4 || P > 20 || !gasOK(gas.f, P, T)) return null
        sm = d3(h, m); sn = useMass ? h.sig(n, 4) : h.sig(n, 3); sV = h.sig(V, 3); U = ' atm'
        wrong = [
          { text: h.sig(n * R * t / V, 3) + U, v: n * R * t / V, why: 'This uses the Celsius temperature, ' + t + ', in <i>PV</i> = <i>nRT</i>. The gas law needs the absolute temperature: ' + kel + '.' },
          { text: h.sig(P / 1000, 3) + U, v: P / 1000, why: 'This divides by ' + d3(h, VmL) + ', the volume in milliliters. With <i>R</i> = ' + RU + ' the volume must be in liters, ' + sV + ' L, which makes the pressure 1000 times larger.' },
          { text: h.sig(n * 22.4 / V, 3) + U, v: n * 22.4 / V, why: 'This finds the volume the gas would have at STP, (' + sn + ' mol)(22.4 L/mol), and compresses it into ' + sV + ' L without correcting for temperature. The gas is at ' + T + ' K, not 273 K.' },
          h.chance(0.5) ? { text: h.sig(P * r8, 3) + U, v: P * r8, why: 'This uses <i>R</i> = 8.314 J/(mol·K), which gives a pressure in kilopascals. For liters and atmospheres the matching value is <i>R</i> = ' + RU + '.' }
            : { text: h.sig(P * 760, 3) + U, v: P * 760, why: 'This is the pressure in torr, found with <i>R</i> = 62.36 L·torr/(mol·K), but it is labeled in atmospheres. Dividing by 760 torr/atm (or using <i>R</i> = 0.08206) gives ' + h.sig(P, 3) + ' atm.' }
        ]
        if (useMass) {
          wrong.push({ text: h.sig(m * R * T / V, 3) + U, v: m * R * T / V, why: 'This puts the mass, ' + sm + ' g, into the equation as if it were moles. The mass must first be divided by the molar mass: ' + sm + ' g ÷ ' + sM + ' g/mol = ' + sn + ' mol.' })
          wrong.push({ text: h.sig(M / m * R * T / V, 3) + U, v: M / m * R * T / V, why: 'This divides the molar mass by the mass, ' + sM + ' ÷ ' + sm + ', which is upside down. Moles = mass ÷ molar mass = ' + sm + ' g ÷ ' + sM + ' g/mol = ' + sn + ' mol.' })
          x = atomErr(2, U, 'twice the actual pressure')
          if (x) wrong.push({ text: h.sig(2 * P, 3) + U, v: 2 * P, why: x.why })
        }
        molLine = useMass ? 'Moles of gas: ' + sm + ' g ÷ ' + sM + ' g/mol = ' + sn + ' mol. ' : ''
        return {
          stem: '<p>' + (useMass ? art(sm) + sm + ' g sample of ' + gname + ' is sealed in a rigid ' + d3(h, VmL) + ' mL container at ' + t + '°C.' : 'A rigid ' + d3(h, VmL) + ' mL container holds ' + sn + ' mol of ' + gname + ' at ' + t + '°C.') + ' What is the pressure of the gas in the container?</p>',
          correct: { text: h.sig(P, 3) + U, v: P, why: 'With <i>n</i> = ' + sn + ' mol, <i>T</i> = ' + T + ' K and <i>V</i> = ' + sV + ' L, <i>P</i> = <i>nRT</i>/<i>V</i> gives this pressure in atmospheres.' },
          wrong: apart(P, wrong, 0.06),
          solution: '<p>The ideal gas law, <i>PV</i> = <i>nRT</i>, gives the pressure once the amount is in moles, the volume in liters and the temperature in kelvins.</p><p>' + molLine + 'Convert the other quantities to the units of <i>R</i>: ' + d3(h, VmL) + ' mL = ' + sV + ' L and ' + kel + '.</p><p><i>P</i> = <i>nRT</i>/<i>V</i> = (' + sn + ' mol)(' + RU + ')(' + T + ' K) ÷ ' + sV + ' L = ' + h.sig(P, 3) + ' atm.</p>',
          takeaway: 'Before using PV = nRT, put the amount in moles, the volume in liters and the temperature in kelvins.'
        }
      }

      if (mode === 'V') {
        useMass = h.chance(0.6); n0 = h.step(0.05, 1.5, 0.05); m = h.roundSig(n0 * M, 3); n = useMass ? m / M : n0
        pr = h.chance(0.5) ? pressure(h, 0.5, 1.3, 1) : (h.chance(0.5) ? pressure(h, 0.4, 0.85, 0) : pressure(h, 1.5, 3, 0))
        P = pr.atm; V = n * R * T / P
        if (V < 0.8 || V > 60 || !gasOK(gas.f, P, T)) return null
        sm = d3(h, m); sn = useMass ? h.sig(n, 4) : h.sig(n, 3); U = ' L'
        wrong = [
          { text: h.sig(n * R * t / P, 3) + U, v: n * R * t / P, why: 'This uses the Celsius temperature, ' + t + ', in <i>PV</i> = <i>nRT</i>. The gas law needs the absolute temperature: ' + kel + '.' },
          { text: h.sig(n * 22.4, 3) + U, v: n * 22.4, why: 'This multiplies ' + sn + ' mol by 22.4 L/mol, the molar volume at STP only. The gas is at ' + T + ' K and ' + pr.txt + ', so <i>V</i> = <i>nRT</i>/<i>P</i> must be used.' }
        ]
        var oneR = h.chance(0.5)
        if (oneR) wrong.push({ text: h.sig(V * r8, 3) + U, v: V * r8, why: 'This uses <i>R</i> = 8.314 J/(mol·K) with the pressure in atmospheres. For a volume in liters and a pressure in atm the matching value is <i>R</i> = ' + RU + '.' })
        if (pr.torr) {
          wrong.push({ text: h.sig(n * R * T / pr.raw, 3) + U, v: n * R * T / pr.raw, why: 'This divides by ' + pr.sRaw + ', the pressure in ' + pr.unit + ', while using <i>R</i> = ' + RU + '. Convert first: ' + pr.conv + ' (or use <i>R</i> = 62.36 L·torr/(mol·K)).' })
          if (!oneR) wrong.push({ text: h.sig(V * 760, 3) + U, v: V * 760, why: 'This converts the pressure to ' + pr.sAtm + ' atm and then also uses <i>R</i> = 62.36 L·torr/(mol·K), which expects torr. Use 62.36 with torr or 0.08206 with atm, never a mixture.' })
        } else {
          if (!oneR) wrong.push({ text: h.sig(V * 760, 3) + U, v: V * 760, why: 'This uses <i>R</i> = 62.36 L·torr/(mol·K) although the pressure is given in atmospheres. With the pressure in atm the matching value is <i>R</i> = ' + RU + '.' })
          wrong.push({ text: h.sig(n * R * T * P, 3) + U, v: n * R * T * P, why: 'This multiplies by the pressure, ' + pr.sAtm + ' atm, where it should divide. Solving <i>PV</i> = <i>nRT</i> for the volume gives <i>V</i> = <i>nRT</i>/<i>P</i>.' })
        }
        if (useMass) {
          wrong.push({ text: h.sig(m * R * T / P, 3) + U, v: m * R * T / P, why: 'This puts the mass, ' + sm + ' g, into the equation as if it were moles. The mass must first be divided by the molar mass: ' + sm + ' g ÷ ' + sM + ' g/mol = ' + sn + ' mol.' })
          x = atomErr(2, U, 'twice the actual volume')
          if (x) wrong.push({ text: h.sig(2 * V, 3) + U, v: 2 * V, why: x.why })
        }
        molLine = useMass ? 'Moles of gas: ' + sm + ' g ÷ ' + sM + ' g/mol = ' + sn + ' mol. ' : ''
        return {
          stem: '<p>' + (useMass ? 'What volume is occupied by ' + sm + ' g of ' + gname : 'What volume is occupied by ' + sn + ' mol of ' + gname) + ' at ' + t + '°C and a pressure of ' + pr.txt + '?</p>',
          correct: { text: h.sig(V, 3) + U, v: V, why: 'With <i>n</i> = ' + sn + ' mol, <i>T</i> = ' + T + ' K and <i>P</i> = ' + pr.sAtm + ' atm, <i>V</i> = <i>nRT</i>/<i>P</i> gives this volume in liters.' },
          wrong: apart(V, wrong, 0.06),
          solution: '<p>The ideal gas law, <i>PV</i> = <i>nRT</i>, gives the volume once the amount is in moles, the pressure in atmospheres and the temperature in kelvins.</p><p>' + molLine + 'Convert the conditions to the units of <i>R</i>: ' + kel + (pr.torr ? ' and ' + pr.conv : '') + '.</p><p><i>V</i> = <i>nRT</i>/<i>P</i> = (' + sn + ' mol)(' + RU + ')(' + T + ' K) ÷ ' + pr.sAtm + ' atm = ' + h.sig(V, 3) + ' L.</p>',
          takeaway: 'Use 22.4 L/mol only at STP; at any other conditions find the volume from V = nRT/P with kelvins and matching pressure units.'
        }
      }

      if (mode === 'n' || mode === 'mass') {
        inML = h.chance(0.6)
        if (inML) { VmL = h.step(100, 950, 25); V = VmL / 1000; vTxt = d3(h, VmL) + ' mL'; vConv = d3(h, VmL) + ' mL = ' + h.sig(V, 3) + ' L' } else { V = h.step(1, 20, 0.5); vTxt = h.sig(V, 3) + ' L'; vConv = '' }
        pr = pressure(h, 0.5, 2.5); P = pr.atm; sV = h.sig(V, 3)
        if ((!pr.torr && Math.abs(P - 1) < 0.08) || !gasOK(gas.f, P, T)) return null
        n = P * V / (R * T); sn = h.sig(n, mode === 'mass' ? 4 : 3)
        var conv = [vConv, kel, pr.conv].filter(function (s) { return s }).join('; '), setup = '(' + pr.sAtm + ' atm)(' + sV + ' L) ÷ [(' + RU + ')(' + T + ' K)]'
        var k = mode === 'mass' ? M : 1
        U = mode === 'mass' ? ' g' : ' mol'
        wrong = [
          { text: h.sig(k * P * V / (R * t), 3) + U, v: k * P * V / (R * t), why: 'This divides by the Celsius temperature, ' + t + ', in <i>n</i> = <i>PV</i>/(<i>RT</i>). The gas law needs the absolute temperature: ' + kel + '.' },
          { rk: 1, text: h.sig(k * n / r8, 3) + U, v: k * n / r8, why: 'This uses <i>R</i> = 8.314 J/(mol·K) with the pressure in atmospheres and the volume in liters. The value whose units cancel is <i>R</i> = ' + RU + '.' },
          { text: h.sig(k * V / 22.4, 3) + U, v: k * V / 22.4, why: 'This divides the volume, ' + sV + ' L, by 22.4 L/mol, the molar volume at STP only. The gas is at ' + T + ' K and ' + pr.txt + ', so <i>n</i> = <i>PV</i>/(<i>RT</i>) must be used.' }
        ]
        if (inML) wrong.push({ text: h.sig(k * n * 1000, 3) + U, v: k * n * 1000, why: 'This uses ' + d3(h, VmL) + ', the volume in milliliters. With <i>R</i> = ' + RU + ' the volume must be in liters, ' + sV + ' L, which makes the answer 1000 times smaller.' })
        if (pr.torr) {
          wrong.push({ text: h.sig(k * n * 760, 3) + U, v: k * n * 760, why: 'This uses ' + pr.sRaw + ', the pressure in ' + pr.unit + ', with <i>R</i> = ' + RU + '. Convert first: ' + pr.conv + ' (or use <i>R</i> = 62.36 L·torr/(mol·K)).' })
          wrong.push({ rk: 2, text: h.sig(k * n / 760, 3) + U, v: k * n / 760, why: 'This converts the pressure to ' + pr.sAtm + ' atm and then also uses <i>R</i> = 62.36 L·torr/(mol·K), which expects torr. Use 62.36 with torr or 0.08206 with atm, never a mixture.' })
        } else wrong.push({ rk: 2, text: h.sig(k * n / 760, 3) + U, v: k * n / 760, why: 'This uses <i>R</i> = 62.36 L·torr/(mol·K) although the pressure is given in atmospheres. With the pressure in atm the matching value is <i>R</i> = ' + RU + '.' })
        if (mode === 'n') {
          wrong.push({ text: h.sig(1 / n, 3) + U, v: 1 / n, why: 'This is <i>RT</i>/(<i>PV</i>), the equation solved upside down. Dividing <i>PV</i> = <i>nRT</i> by <i>RT</i> gives <i>n</i> = <i>PV</i>/(<i>RT</i>).' })
          return {
            stem: '<p>' + art(vTxt) + vTxt + ' flask contains ' + gname + ' at a pressure of ' + pr.txt + ' and a temperature of ' + t + '°C. How many moles of ' + fG + ' are in the flask?</p>',
            correct: { text: sn + U, v: n, why: 'With <i>P</i> = ' + pr.sAtm + ' atm, <i>V</i> = ' + sV + ' L and <i>T</i> = ' + T + ' K, <i>n</i> = <i>PV</i>/(<i>RT</i>) gives this number of moles.' },
            wrong: apart(n, wrong, 0.06),
            solution: '<p>Convert the data to the units of <i>R</i>: ' + conv + '.</p><p><i>n</i> = <i>PV</i>/(<i>RT</i>) = ' + setup + ' = ' + sn + ' mol.</p><p>The identity of the gas does not matter here: equal volumes of ideal gases at the same temperature and pressure contain equal numbers of moles.</p>',
            takeaway: 'Solve PV = nRT for n only after the pressure, volume and temperature are in atm, L and K (or use the R that matches the pressure unit).'
          }
        }
        var mass = n * M, drop = h.chance(0.5) ? 1 : 2
        var ps = prodS(h, n, M, h.sig(mass, 3)); sn = ps.sn; sM = ps.sM
        wrong = wrong.filter(function (w) { return w.rk !== drop })
        wrong.push({ text: h.sig(n, 3) + U, v: n, why: 'This is the number of moles of ' + fG + ', not its mass. The moles must still be multiplied by the molar mass, ' + sM + ' g/mol.' })
        wrong.push({ text: h.sig(n / M, 3) + U, v: n / M, why: 'This divides the ' + sn + ' mol of gas by the molar mass. Converting moles to grams requires multiplying: ' + sn + ' mol × ' + sM + ' g/mol.' })
        x = atomErr(0.5, U, 'half the actual mass')
        if (x) wrong.push({ text: h.sig(mass / 2, 3) + U, v: mass / 2, why: x.why })
        return {
          stem: '<p>' + art(vTxt) + vTxt + ' flask is filled with ' + gname + ' at a pressure of ' + pr.txt + ' and a temperature of ' + t + '°C. What mass of ' + fG + ' is in the flask?</p>',
          correct: { text: h.sig(mass, 3) + U, v: mass, why: 'The flask holds <i>n</i> = <i>PV</i>/(<i>RT</i>) = ' + sn + ' mol with <i>P</i> = ' + pr.sAtm + ' atm, <i>V</i> = ' + sV + ' L and <i>T</i> = ' + T + ' K, and ' + sn + ' mol × ' + sM + ' g/mol gives this mass.' },
          wrong: apart(mass, wrong, 0.06),
          solution: '<p>Convert the data to the units of <i>R</i>: ' + conv + '.</p><p><i>n</i> = <i>PV</i>/(<i>RT</i>) = ' + setup + ' = ' + sn + ' mol.</p><p>Mass = ' + sn + ' mol × ' + sM + ' g/mol = ' + h.sig(mass, 3) + ' g.</p>',
          takeaway: 'To get a mass of gas, find moles from PV = nRT in consistent units, then multiply by the molar mass of the gas molecule.'
        }
      }

      // mode T: temperature in °C from P, V and the mass of gas
      var t0 = h.step(-40, 280, 5), T0 = t0 + 273
      n0 = h.step(0.02, 0.6, 0.01); m = h.roundSig(n0 * M, 3); n = m / M; sm = d3(h, m); sn = h.sig(n, 4)
      inML = h.chance(0.4)
      if (inML) { VmL = h.step(250, 950, 50); V = VmL / 1000; vTxt = d3(h, VmL) + ' mL'; vConv = d3(h, VmL) + ' mL = ' + h.sig(V, 3) + ' L' } else { V = h.step(1, 12, 0.5); vTxt = h.sig(V, 3) + ' L'; vConv = '' }
      var P0 = n * R * T0 / V
      if (P0 < 0.5 || P0 > 12) return null
      pr = P0 < 1.3 && h.chance(0.6) ? torrP(h, Math.round(P0 * 760)) : atmP(h, h.roundSig(P0, 3))
      P = pr.atm; sV = h.sig(V, 3)
      var TK = P * V / (n * R), tC = TK - 273
      if (!gasOK(gas.f, P, TK)) return null
      function deg(v) { return Math.abs(v) < 9999.5 ? h.fix(v, 0) + '°C' : h.sig(v, 3) + '°C' }
      function num(v) { return Math.abs(v) < 9999.5 ? Number(h.fix(v, 0).replace('−', '-')) : v }
      var sTK = h.fix(TK, 0)
      wrong = [
        { text: deg(TK), v: num(TK), why: 'This is the absolute temperature from <i>T</i> = <i>PV</i>/(<i>nR</i>), ' + sTK + ' K, labeled as degrees Celsius. The Celsius temperature is ' + sTK + ' − 273 = ' + h.fix(tC, 0) + '°C.' },
        { text: deg(TK + 273), v: num(TK + 273), why: 'This adds 273 to the ' + sTK + ' K found from <i>T</i> = <i>PV</i>/(<i>nR</i>). Going from kelvins to degrees Celsius requires subtracting 273.' },
        { text: deg(TK / M - 273), v: num(TK / M - 273), why: 'This uses the mass, ' + sm + ', as the number of moles, which gives only ' + h.sig(TK / M, 3) + ' K. The mass must first be divided by the molar mass: ' + sm + ' g ÷ ' + sM + ' g/mol = ' + sn + ' mol.' },
        { text: deg(TK / r8 - 273), v: num(TK / r8 - 273), why: 'This uses <i>R</i> = 8.314 J/(mol·K) with atmospheres and liters, which gives only ' + h.sig(TK / r8, 3) + ' K. The value whose units cancel is <i>R</i> = ' + RU + '.' }
      ]
      if (gas.atom) wrong.push({ text: deg(TK / 2 - 273), v: num(TK / 2 - 273), why: 'This uses ' + mmS(h, h.mass(gas.atom)) + ' g/mol, the molar mass of a single ' + gas.atom + ' atom, which doubles the moles and halves the kelvin temperature. The gas is ' + fG + ', ' + sM + ' g/mol, so <i>n</i> = ' + sn + ' mol.' })
      if (inML) wrong.push({ text: deg(TK * 1000 - 273), v: num(TK * 1000 - 273), why: 'This uses ' + d3(h, VmL) + ', the volume in milliliters. With <i>R</i> = ' + RU + ' the volume must be in liters, ' + sV + ' L; otherwise the temperature comes out 1000 times too large.' })
      if (pr.torr) wrong.push({ text: deg(TK * 760 - 273), v: num(TK * 760 - 273), why: 'This uses ' + pr.sRaw + ', the pressure in ' + pr.unit + ', with <i>R</i> = ' + RU + '. Convert first: ' + pr.conv + ' (or use <i>R</i> = 62.36 L·torr/(mol·K)).' })
      return {
        stem: '<p>' + art(sm) + sm + ' g sample of ' + gname + ' in ' + art(vTxt).toLowerCase() + vTxt + ' container exerts a pressure of ' + pr.txt + '. What is the temperature of the gas?</p>',
        correct: { text: deg(tC), v: num(tC), why: 'With <i>n</i> = ' + sn + ' mol, <i>T</i> = <i>PV</i>/(<i>nR</i>) = ' + sTK + ' K, and subtracting 273 converts this absolute temperature to degrees Celsius.' },
        wrong: apartAbs(num(tC), wrong, 12, -273),
        solution: '<p>Moles of gas: ' + sm + ' g ÷ ' + sM + ' g/mol = ' + sn + ' mol.' + (vConv || pr.conv ? ' Convert: ' + [vConv, pr.conv].filter(function (s) { return s }).join('; ') + '.' : '') + '</p><p><i>T</i> = <i>PV</i>/(<i>nR</i>) = (' + pr.sAtm + ' atm)(' + sV + ' L) ÷ [(' + sn + ' mol)(' + RU + ')] = ' + sTK + ' K.</p><p>The gas law gives kelvins, so convert: ' + sTK + ' K − 273 = ' + h.fix(tC, 0) + '°C.</p>',
        takeaway: 'PV = nRT always returns the temperature in kelvins; subtract 273 when the question asks for degrees Celsius.'
      }
    }
  })

  // Gases for "which gas is it?" questions; a question only uses four whose molar masses differ by at least 12%.
  var IDGAS = [
    { n: 'Hydrogen', f: 'H2' }, { n: 'Helium', f: 'He' }, { n: 'Methane', f: 'CH4' }, { n: 'Neon', f: 'Ne' }, { n: 'Nitrogen', f: 'N2' }, { n: 'Oxygen', f: 'O2' },
    { n: 'Argon', f: 'Ar' }, { n: 'Carbon dioxide', f: 'CO2' }, { n: 'Butane', f: 'C4H10' }, { n: 'Sulfur dioxide', f: 'SO2' }, { n: 'Chlorine', f: 'Cl2' },
    { n: 'Krypton', f: 'Kr' }, { n: 'Xenon', f: 'Xe' }, { n: 'Sulfur hexafluoride', f: 'SF6' }
  ]
  // The "unknown" gases behind the numeric questions (only their molar masses are used).
  var UNKNOWN = ['He', 'Ne', 'Ar', 'Kr', 'Xe', 'N2', 'O2', 'F2', 'Cl2', 'CO2', 'CH4', 'C2H6', 'C3H8', 'C4H10', 'NH3', 'SO2', 'N2O', 'NO2', 'SF6', 'HCl', 'H2S', 'C2H2']

  define({
    id: 'u3-gas-molar-mass', topic: '3.4', also: ['1.1'], skill: 'calc', difficulty: 3, conv: true, title: 'Molar mass or identity of an unknown gas from mass, volume, T and P, or from its density',
    make: function (h) {
      var mode = h.pick(['mass', 'mass', 'density', 'density', 'identity']), R = h.R, r8 = 8.314 / R, U = ' g/mol'
      var t, T, kel, pr, P, m, sm, V, sV, n, sn, Mc, wrong, conv

      if (mode === 'identity') {
        var far = function (a, b) { return Math.abs(a - b) / Math.max(a, b) >= 0.12 }
        var near = function (x, target, tol) { return Math.abs(x - target) / target <= tol }
        var list = h.shuffle(IDGAS).map(function (q) { return { n: q.n, f: q.f, M: h.mm(q.f) } })
        var A = null, B = null, D = null, H = null, i, j, q, p0
        // A = the gas; B = the gas a Celsius temperature points to; D = the gas the STP molar volume points to; H = the gas "mass × moles" points to.
        for (i = 0; i < list.length && !B; i++) for (j = 0; j < list.length && !B; j++) {
          if (i === j || list[j].M >= list[i].M) continue
          var r = list[j].M / list[i].M, tt = Math.round(273 * r / (1 - r))
          if (tt < 15 || tt > 250 || !near(list[i].M * tt / (tt + 273), list[j].M, 0.006)) continue
          A = list[i]; B = list[j]; t = tt
        }
        if (!B) return null
        T = t + 273; kel = t + '°C + 273 = ' + T + ' K'
        for (i = 0; i < list.length && !D; i++) {
          q = list[i]; p0 = q.M * T / (273 * A.M)
          if (q === A || q === B || !far(q.M, A.M) || !far(q.M, B.M) || p0 < 0.35 || p0 > 3.5) continue
          D = q
        }
        if (!D) return null
        p0 = D.M * T / (273 * A.M)
        pr = p0 >= 0.5 && p0 <= 1.3 && h.chance(0.6) ? torrP(h, Math.round(p0 * 760)) : atmP(h, h.roundSig(p0, 3))
        P = pr.atm
        if (!gasOK(A.f, P, T)) return null
        for (i = 0; i < list.length && !H; i++) {
          q = list[i]
          if (q === A || q === B || q === D || !far(q.M, A.M) || !far(q.M, B.M) || !far(q.M, D.M)) continue
          H = q
        }
        if (!H) return null
        m = h.roundSig(Math.sqrt(A.M * H.M), 3); V = h.roundSig(m * R * T / (P * A.M), 3)
        if (V < 0.5 || V > 250) return null
        n = P * V / (R * T); Mc = m / n
        var eB = Mc * t / T, eD = m * 22.4 / V, eH = m * n
        if (!near(Mc, A.M, 0.006) || !near(eB, B.M, 0.01) || !near(eD, D.M, 0.01) || !near(eH, H.M, 0.01)) return null
        sm = d3(h, m); sV = d3(h, V); sn = carry(h, n, 4, function (xr) { return h.sig(m / xr, 3) === h.sig(Mc, 3) })
        var label = function (x) { return x.n + ', ' + h.f(x.f) }
        return {
          stem: '<p>' + art(sm) + sm + ' g sample of a pure gas occupies ' + sV + ' L at ' + t + '°C and ' + pr.txt + '. Which of the following is the gas?</p>',
          correct: { text: label(A), why: 'The sample is ' + sn + ' mol, from <i>n</i> = <i>PV</i>/(<i>RT</i>) with <i>T</i> = ' + T + ' K and <i>P</i> = ' + pr.sAtm + ' atm, so its molar mass is ' + sm + ' g ÷ ' + sn + ' mol = ' + h.sig(Mc, 3) + ' g/mol, which matches ' + h.f(A.f) + ' (' + mmS(h, A.M) + ' g/mol).' },
          wrong: [
            { text: label(B), why: 'A molar mass near ' + mmS(h, B.M) + ' g/mol comes from using the Celsius temperature, ' + t + ', in <i>PV</i> = <i>nRT</i>, which gives ' + h.sig(eB, 3) + ' g/mol. The gas law needs the absolute temperature: ' + kel + '.' },
            { text: label(D), why: 'A molar mass near ' + mmS(h, D.M) + ' g/mol comes from finding moles as ' + sV + ' L ÷ 22.4 L/mol, which gives ' + h.sig(eD, 3) + ' g/mol. That molar volume applies only at STP, not at ' + T + ' K and ' + pr.txt + '.' },
            { text: label(H), why: 'A value near ' + mmS(h, H.M) + ' comes from multiplying the mass, ' + sm + ' g, by the ' + sn + ' mol of gas (' + h.sig(eH, 3) + '). Molar mass is grams per mole, so the mass must be divided by the moles.' }
          ],
          solution: '<p>Convert the conditions to the units of <i>R</i>: ' + kel + (pr.torr ? '; ' + pr.conv : '') + '.</p><p>Moles of gas: <i>n</i> = <i>PV</i>/(<i>RT</i>) = (' + pr.sAtm + ' atm)(' + sV + ' L) ÷ [(' + RU + ')(' + T + ' K)] = ' + sn + ' mol.</p><p>Molar mass = ' + sm + ' g ÷ ' + sn + ' mol = ' + h.sig(Mc, 3) + ' g/mol. Of the gases listed, only ' + h.f(A.f) + ' (' + mmS(h, A.M) + ' g/mol) has this molar mass.</p>',
          takeaway: 'Identify an unknown gas by computing its molar mass, grams divided by moles from PV = nRT, and comparing it with the candidates.'
        }
      }

      var MA = h.mm(h.pick(UNKNOWN))
      t = h.int(15, 98); T = t + 273; kel = t + '°C + 273 = ' + T + ' K'
      pr = h.chance(0.35) ? pressure(h, 0.4, 0.85, 0.5) : pressure(h, 1.25, 2.5, 0.5)
      P = pr.atm
      // Unit slips give values that are off by factors of 100 to 1000; at most one of them is offered on each side of the key.
      function few(list) {
        var lo = h.shuffle(list.filter(function (w) { return w.big && w.v < Mc })), hi = h.shuffle(list.filter(function (w) { return w.big && w.v > Mc }))
        return list.filter(function (w) { return !w.big || w === lo[0] || w === hi[0] })
      }

      if (mode === 'mass') {
        var inML = h.chance(0.65), VmL = 0, vTxt, vConv = ''
        if (inML) { VmL = h.step(125, 950, 25); V = VmL / 1000; vTxt = d3(h, VmL) + ' mL'; vConv = d3(h, VmL) + ' mL = ' + h.sig(V, 3) + ' L' } else { V = h.step(1, 10, 0.25); vTxt = h.sig(V, 3) + ' L' }
        m = h.roundSig(MA * P * V / (R * T), 3); n = P * V / (R * T); Mc = m / n
        sm = d3(h, m); sV = h.sig(V, 3); sn = carry(h, n, 4, function (xr) { return h.sig(m / xr, 3) === h.sig(Mc, 3) })
        conv = [vConv, kel, pr.conv].filter(function (s) { return s }).join('; ')
        wrong = [
          { text: h.sig(Mc * t / T, 3) + U, v: Mc * t / T, why: 'This uses the Celsius temperature, ' + t + ', when finding the moles of gas, which makes the moles too large. The gas law needs the absolute temperature: ' + kel + '.' },
          { text: h.sig(m * 22.4 / V, 3) + U, v: m * 22.4 / V, why: 'This finds the moles as ' + sV + ' L ÷ 22.4 L/mol. That molar volume applies only at STP; at ' + T + ' K and ' + pr.txt + ' the sample is ' + sn + ' mol, from <i>n</i> = <i>PV</i>/(<i>RT</i>).' },
          { big: 1, text: h.sig(Mc * r8, 3) + U, v: Mc * r8, why: 'This uses <i>R</i> = 8.314 J/(mol·K) with the pressure in atmospheres and the volume in liters, which makes the moles about 100 times too small. The matching value is <i>R</i> = ' + RU + '.' },
          { big: 1, text: h.sig(n / m, 3) + U, v: n / m, why: 'This divides the moles, ' + sn + ' mol, by the mass, ' + sm + ' g, which gives moles per gram. Molar mass is grams per mole: ' + sm + ' g ÷ ' + sn + ' mol.' },
          { big: 1, text: h.sig(m * n, 3) + U, v: m * n, why: 'This multiplies the mass, ' + sm + ' g, by the ' + sn + ' mol of gas. Molar mass is grams per mole, so the mass must be divided by the moles.' },
          { text: h.sig(Mc * P, 3) + U, v: Mc * P, why: 'This finds the moles as <i>V</i>/(<i>RT</i>), leaving out the pressure, which is correct only at exactly 1 atm. Here <i>P</i> = ' + pr.sAtm + ' atm, so <i>n</i> = <i>PV</i>/(<i>RT</i>) = ' + sn + ' mol.' }
        ]
        if (inML) wrong.push({ big: 1, text: h.sig(Mc / 1000, 3) + U, v: Mc / 1000, why: 'This uses ' + d3(h, VmL) + ', the volume in milliliters, in <i>n</i> = <i>PV</i>/(<i>RT</i>), which makes the moles 1000 times too large. With <i>R</i> = ' + RU + ' the volume must be ' + sV + ' L.' })
        if (pr.torr) {
          wrong.push({ big: 1, text: h.sig(Mc / 760, 3) + U, v: Mc / 760, why: 'This uses ' + pr.sRaw + ', the pressure in ' + pr.unit + ', with <i>R</i> = ' + RU + ', which makes the moles 760 times too large. Convert first: ' + pr.conv + '.' })
          wrong.push({ big: 1, text: h.sig(Mc * 760, 3) + U, v: Mc * 760, why: 'This converts the pressure to ' + pr.sAtm + ' atm and then also uses <i>R</i> = 62.36 L·torr/(mol·K), which expects torr. Use 62.36 with torr or 0.08206 with atm, never a mixture.' })
        } else wrong.push({ big: 1, text: h.sig(Mc * 760, 3) + U, v: Mc * 760, why: 'This uses <i>R</i> = 62.36 L·torr/(mol·K) although the pressure is given in atmospheres, which makes the moles 760 times too small. With atm the matching value is <i>R</i> = ' + RU + '.' })
        return {
          stem: '<p>' + (h.chance(0.5) ? art(sm) + sm + ' g sample of an unknown gas occupies ' + vTxt + ' at ' + t + '°C and ' + pr.txt + '.' : 'An evacuated ' + vTxt + ' flask is filled with an unknown gas at ' + t + '°C and ' + pr.txt + '. The gas in the flask has a mass of ' + sm + ' g.') + ' What is the molar mass of the gas?</p>',
          correct: { text: h.sig(Mc, 3) + U, v: Mc, why: 'The sample is <i>n</i> = <i>PV</i>/(<i>RT</i>) = ' + sn + ' mol with <i>P</i> = ' + pr.sAtm + ' atm, <i>V</i> = ' + sV + ' L and <i>T</i> = ' + T + ' K, and ' + sm + ' g ÷ ' + sn + ' mol gives this molar mass.' },
          wrong: apart(Mc, few(wrong), 0.06),
          solution: '<p>Molar mass is grams per mole, so find the moles of gas from its pressure, volume and temperature. Convert: ' + conv + '.</p><p><i>n</i> = <i>PV</i>/(<i>RT</i>) = (' + pr.sAtm + ' atm)(' + sV + ' L) ÷ [(' + RU + ')(' + T + ' K)] = ' + sn + ' mol.</p><p>Molar mass = ' + sm + ' g ÷ ' + sn + ' mol = ' + h.sig(Mc, 3) + ' g/mol.</p>',
          takeaway: 'Molar mass of a gas = mass ÷ moles, with the moles from n = PV/(RT) in liters, kelvins and matching pressure units.'
        }
      }

      // density
      var d = h.roundSig(MA * P / (R * T), 3), sd = h.sig(d, 3)
      Mc = d * R * T / P
      var sMV = carry(h, R * T / P, 4, function (xr) { return h.sig(d * xr, 3) === h.sig(Mc, 3) })
      wrong = [
        { text: h.sig(d * R * t / P, 3) + U, v: d * R * t / P, why: 'This uses the Celsius temperature, ' + t + ', in <i>M</i> = <i>dRT</i>/<i>P</i>. The gas law needs the absolute temperature: ' + kel + '.' },
        { text: h.sig(d * 22.4, 3) + U, v: d * 22.4, why: 'This multiplies the density by 22.4 L/mol, the molar volume at STP only. At ' + T + ' K and ' + pr.txt + ' one mole of gas occupies <i>RT</i>/<i>P</i> = ' + sMV + ' L.' },
        { big: 1, text: h.sig(Mc * r8, 3) + U, v: Mc * r8, why: 'This uses <i>R</i> = 8.314 J/(mol·K) with the pressure in atmospheres and the density in grams per liter. The value whose units cancel is <i>R</i> = ' + RU + '.' },
        { big: 1, text: h.sig(d * P / (R * T), 3) + U, v: d * P / (R * T), why: 'This multiplies the density by <i>P</i>/(<i>RT</i>), the moles per liter, which is upside down. Grams per liter must be divided by moles per liter: <i>M</i> = <i>dRT</i>/<i>P</i>.' },
        { text: h.sig(d * R * T, 3) + U, v: d * R * T, why: 'This multiplies the density by <i>RT</i> but never divides by the pressure, which is correct only at exactly 1 atm. Here <i>P</i> = ' + pr.sAtm + ' atm, so <i>M</i> = <i>dRT</i>/<i>P</i>.' },
        { text: h.sig(d * R * T * P, 3) + U, v: d * R * T * P, why: 'This multiplies by the pressure, ' + pr.sAtm + ' atm, where it should divide. One mole of gas occupies <i>RT</i>/<i>P</i> liters, so <i>M</i> = <i>dRT</i>/<i>P</i>.' }
      ]
      if (pr.torr) {
        wrong.push({ big: 1, text: h.sig(d * R * T / pr.raw, 3) + U, v: d * R * T / pr.raw, why: 'This divides by ' + pr.sRaw + ', the pressure in ' + pr.unit + ', while using <i>R</i> = ' + RU + '. Convert first: ' + pr.conv + '.' })
        wrong.push({ big: 1, text: h.sig(Mc * 760, 3) + U, v: Mc * 760, why: 'This converts the pressure to ' + pr.sAtm + ' atm and then also uses <i>R</i> = 62.36 L·torr/(mol·K), which expects torr. Use 62.36 with torr or 0.08206 with atm, never a mixture.' })
      } else wrong.push({ big: 1, text: h.sig(Mc * 760, 3) + U, v: Mc * 760, why: 'This uses <i>R</i> = 62.36 L·torr/(mol·K) although the pressure is given in atmospheres. With the pressure in atm the matching value is <i>R</i> = ' + RU + '.' })
      return {
        stem: '<p>' + (h.chance(0.5) ? 'At ' + t + '°C and ' + pr.txt + ', an unknown gas has a density of ' + sd + ' g/L.' : 'The density of an unknown gas is measured as ' + sd + ' g/L at ' + t + '°C and ' + pr.txt + '.') + ' What is the molar mass of the gas?</p>',
        correct: { text: h.sig(Mc, 3) + U, v: Mc, why: 'One mole of gas occupies <i>RT</i>/<i>P</i> = ' + sMV + ' L at ' + T + ' K and ' + pr.sAtm + ' atm, and that volume of gas has a mass of ' + sd + ' g/L × ' + sMV + ' L.' },
        wrong: apart(Mc, few(wrong), 0.06),
        solution: '<p>Convert the conditions to the units of <i>R</i>: ' + kel + (pr.torr ? '; ' + pr.conv : '') + '.</p><p>From <i>PV</i> = <i>nRT</i>, one mole of gas occupies <i>V</i>/<i>n</i> = <i>RT</i>/<i>P</i> = (' + RU + ')(' + T + ' K) ÷ ' + pr.sAtm + ' atm = ' + sMV + ' L/mol.</p><p>Molar mass = density × molar volume = ' + sd + ' g/L × ' + sMV + ' L/mol = ' + h.sig(Mc, 3) + ' g/mol. This is the relation <i>M</i> = <i>dRT</i>/<i>P</i>.</p>',
        takeaway: 'For a gas, molar mass = dRT/P: multiply the density by the volume of one mole at the stated temperature (in K) and pressure.'
      }
    }
  })

  // Unreactive gases for mixtures, and the vapor pressure of water (torr) at whole Celsius temperatures.
  var MIX = [{ n: 'helium', f: 'He' }, { n: 'neon', f: 'Ne' }, { n: 'argon', f: 'Ar' }, { n: 'krypton', f: 'Kr' }, { n: 'xenon', f: 'Xe' }, { n: 'nitrogen', f: 'N2' }, { n: 'oxygen', f: 'O2' }, { n: 'carbon dioxide', f: 'CO2' }]
  var VPW = { 22: 19.8, 23: 21.1, 24: 22.4, 25: 23.8, 26: 25.2, 27: 26.7, 28: 28.3, 29: 30.0, 30: 31.8, 32: 35.7, 35: 42.2 }
  var OVERWATER = [
    { f: 'H2', n: 'hydrogen', how: 'Zinc metal reacts with hydrochloric acid, and the hydrogen gas produced' },
    { f: 'H2', n: 'hydrogen', how: 'Magnesium metal reacts with dilute sulfuric acid, and the hydrogen gas produced' },
    { f: 'O2', n: 'oxygen', how: 'Hydrogen peroxide decomposes in the presence of a catalyst, and the oxygen gas produced' },
    { f: 'O2', n: 'oxygen', how: 'Solid potassium chlorate is heated until it decomposes, and the oxygen gas produced' },
    { f: 'N2', n: 'nitrogen', how: 'A sample of nitrogen gas from a cylinder' }
  ]

  define({
    id: 'u3-partial-pressure', topic: '3.4', also: ['1.1'], skill: 'calc', difficulty: 2, title: 'Dalton’s law: partial pressure from moles or masses, mole fraction, gas collected over water',
    make: function (h) {
      var mode = h.pick(['moles', 'masses', 'masses', 'xfrac', 'water']), wrong, i
      function total() { // total pressure in atm or torr, three significant figures
        if (h.chance(0.6)) { var a = h.step(1.2, 6, 0.2); return { v: a, s: h.sig(a, 3), u: ' atm' } }
        var b = h.step(500, 1500, 10); return { v: b, s: d3(h, b), u: ' torr' }
      }
      function listOf(items) { return items.length === 2 ? items.join(' and ') : items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1] }

      if (mode === 'moles') {
        var k = h.chance(0.6) ? 3 : 2, gs = h.sample(MIX, k), ns = gs.map(function () { return h.step(0.1, 0.9, 0.05) }), nt = h.clean(ns.reduce(function (a, b) { return a + b }, 0))
        var Pt = total(), ai = h.int(0, k - 1), A = gs[ai], fA = h.f(A.f), nA = ns[ai], XA = nA / nt, PA = XA * Pt.v, u = Pt.u, sXA = carry(h, nA / nt, 4, function (xr) { return h.sig(xr * Pt.v, 3) === h.sig(nA / nt * Pt.v, 3) }), sNt = h.sig(nt, 3), sNA = h.sig(nA, 3), others = h.clean(nt - nA)
        wrong = []
        gs.forEach(function (g2, j) {
          if (j === ai) return
          wrong.push({ text: h.sig(ns[j] / nt * Pt.v, 3) + u, v: ns[j] / nt * Pt.v, why: 'This is the partial pressure of ' + h.f(g2.f) + ': its mole fraction, ' + h.sig(ns[j], 3) + ' mol ÷ ' + sNt + ' mol = ' + h.sig(ns[j] / nt, 3) + ', was used where the mole fraction of ' + fA + ' belongs.' })
        })
        wrong.push({ text: h.sig(Pt.v / k, 3) + u, v: Pt.v / k, why: 'This divides the total pressure equally among the ' + (k === 2 ? 'two' : 'three') + ' gases. Each gas contributes in proportion to its number of moles, and ' + fA + ' is ' + sNA + ' of the ' + sNt + ' mol present.' })
        wrong.push({ text: h.sig(nA * Pt.v, 3) + u, v: nA * Pt.v, why: 'This multiplies the total pressure by ' + sNA + ', the moles of ' + fA + ', instead of by its mole fraction. The moles must first be divided by the total, ' + sNt + ' mol.' })
        if (nA / others < 0.95) wrong.push({ text: h.sig(nA / others * Pt.v, 3) + u, v: nA / others * Pt.v, why: 'This divides the moles of ' + fA + ' by the ' + h.sig(others, 3) + ' mol of the other gas' + (k === 2 ? '' : 'es') + ' instead of by the total moles, ' + sNt + ' mol. A mole fraction is a part divided by the whole.' })
        if (k === 3) wrong.push({ text: h.sig(Pt.v - PA, 3) + u, v: Pt.v - PA, why: 'This is the combined pressure of the other two gases, found from their mole fraction, ' + h.sig(others, 3) + ' mol ÷ ' + sNt + ' mol. The question asks about ' + fA + ' alone.' })
        wrong.push({ text: h.sig(Pt.v / XA, 3) + u, v: Pt.v / XA, why: 'This divides the total pressure by the mole fraction of ' + fA + ', which gives a value larger than the total pressure. A partial pressure is the total pressure multiplied by the mole fraction.' })
        return {
          stem: '<p>A rigid container holds a mixture of ' + listOf(gs.map(function (g2, j) { return h.sig(ns[j], 3) + ' mol of ' + h.f(g2.f) + '(g)' })) + '. The total pressure of the mixture is ' + Pt.s + u + '. What is the partial pressure of ' + fA + ' in the container?</p>',
          correct: { text: h.sig(PA, 3) + u, v: PA, why: 'The mole fraction of ' + fA + ' is ' + sNA + ' mol ÷ ' + sNt + ' mol = ' + sXA + ', and multiplying the total pressure by this fraction gives its partial pressure.' },
          wrong: apart(PA, wrong, 0.04),
          solution: '<p>Each gas in a mixture contributes to the total pressure in proportion to its share of the moles: <i>P</i><sub>A</sub> = <i>X</i><sub>A</sub> × <i>P</i><sub>total</sub>.</p><p>Total moles = ' + ns.map(function (x) { return h.sig(x, 3) }).join(' + ') + ' = ' + sNt + ' mol, so the mole fraction of ' + fA + ' is ' + sNA + ' ÷ ' + sNt + ' = ' + sXA + '.</p><p>Partial pressure of ' + fA + ' = ' + sXA + ' × ' + Pt.s + u + ' = ' + h.sig(PA, 3) + u + '.</p>',
          takeaway: 'Partial pressure = mole fraction × total pressure, where the mole fraction is the moles of that gas divided by the total moles of gas.'
        }
      }

      if (mode === 'masses') {
        var pair = h.sample(MIX, 2), MA = h.mm(pair[0].f), MB = h.mm(pair[1].f)
        if (Math.abs(MA - MB) / Math.max(MA, MB) < 0.25) return null
        var mA = h.roundSig(h.step(0.1, 1, 0.05) * MA, 3), mB = h.roundSig(h.step(0.1, 1, 0.05) * MB, 3), a = mA / MA, b = mB / MB, X = a / (a + b), wf = mA / (mA + mB)
        var fa = h.f(pair[0].f), fb = h.f(pair[1].f), sa = h.sig(a, 4), sb = h.sig(b, 4), sMa = mmS(h, MA), sMb = mmS(h, MB), sma = d3(h, mA), smb = d3(h, mB)
        var askP = h.chance(0.55), T2 = askP ? total() : { v: 1, s: '', u: '' }, c = T2.v, un = T2.u, inv = mA * MA / (mA * MA + mB * MB)
        if (Math.abs(X - 0.5) < 0.04 || Math.abs(X - wf) < 0.05) return null
        var tail = askP ? ' The mole fraction must then be multiplied by the total pressure.' : ''
        // printed moles, total moles, mole fraction and total mass, with enough digits that each printed step reproduces the next value
        var X3s = h.sig(X, 3), kk
        var okAB = function (ra, rb, rab) { return h.sig(ra / rab, 3) === X3s && h.sig(rb / rab, 3) === h.sig(1 - X, 3) && (!askP || h.sig(h.roundSig(ra / rab, 4) * c, 3) === h.sig(X * c, 3)) }
        for (kk = 4; kk < 7; kk++) if (okAB(h.roundSig(a, kk), h.roundSig(b, kk), h.roundSig(a, kk) + h.roundSig(b, kk))) break
        if (kk === 7) kk = 4
        sa = h.sig(a, kk); sb = h.sig(b, kk)
        var dec = function (t) { return (t.split('.')[1] || '').length }, sab = h.fix(h.roundSig(a, kk) + h.roundSig(b, kk), Math.max(dec(sa), dec(sb)))
        var Xp = h.roundSig(a, kk) / Number(sab), sX = askP ? carry(h, Xp, 4, function (xr) { return h.sig(xr * c, 3) === h.sig(X * c, 3) }) : X3s
        var smt = carry(h, mA + mB, 4, function (xr) { return h.sig(mA / xr, 3) === h.sig(wf, 3) && h.sig(mB / xr, 3) === h.sig(1 - wf, 3) })
        wrong = [
          { must: true, text: h.sig(wf * c, 3) + un, v: wf * c, why: 'This uses the mass fraction of ' + fa + ', ' + sma + ' g ÷ ' + smt + ' g = ' + h.sig(wf, 3) + ', in place of its mole fraction. Pressure depends on the number of gas particles, so each mass must first be converted to moles.' },
          { text: h.sig((1 - X) * c, 3) + un, v: (1 - X) * c, why: 'This is the ' + (askP ? 'partial pressure' : 'mole fraction') + ' of ' + fb + ', from ' + sb + ' mol ÷ ' + sab + ' mol = ' + h.sig(1 - X, 3) + '. The question asks about ' + fa + ', which is ' + sa + ' mol of the mixture.' },
          { text: h.sig((1 - wf) * c, 3) + un, v: (1 - wf) * c, why: 'This uses the mass fraction of ' + fb + ', ' + smb + ' g ÷ ' + smt + ' g = ' + h.sig(1 - wf, 3) + '. The question asks about ' + fa + ', and a mole fraction must be found from moles, not from grams.' },
          { text: h.sig(0.5 * c, 3) + un, v: 0.5 * c, why: 'This assumes that the two gases contribute equally. The mixture contains ' + sa + ' mol of ' + fa + ' and ' + sb + ' mol of ' + fb + ', so their shares of the ' + (askP ? 'pressure' : 'moles') + ' are not equal.' },
          { text: h.sig(inv * c, 3) + un, v: inv * c, why: 'This multiplies each mass by its molar mass instead of dividing. Moles = mass ÷ molar mass, which gives ' + sa + ' mol of ' + fa + ' and ' + sb + ' mol of ' + fb + '.' }
        ]
        if (a / b < 0.95) wrong.push({ text: h.sig(a / b * c, 3) + un, v: a / b * c, why: 'This divides the moles of ' + fa + ' by the moles of ' + fb + ', ' + sa + ' ÷ ' + sb + ', instead of by the total moles, ' + sab + ' mol. A mole fraction is a part divided by the whole.' })
        return {
          stem: '<p>A gas mixture contains ' + sma + ' g of ' + pair[0].n + ', ' + fa + ', and ' + smb + ' g of ' + pair[1].n + ', ' + fb + '.' + (askP ? ' The total pressure of the mixture is ' + T2.s + un + '. What is the partial pressure of ' + fa + '?' : ' What is the mole fraction of ' + fa + ' in the mixture?') + '</p>',
          correct: { text: h.sig(X * c, 3) + un, v: X * c, why: 'The mixture contains ' + sa + ' mol of ' + fa + ' and ' + sb + ' mol of ' + fb + ', so the mole fraction of ' + fa + ' is ' + sa + ' ÷ ' + sab + ' = ' + sX + (askP ? ', and ' + sX + ' × ' + T2.s + un + ' gives its partial pressure.' : '.') },
          wrong: apart(X * c, wrong, 0.04),
          solution: '<p>Pressure depends on the number of gas particles, so convert each mass to moles. ' + fa + ': ' + sma + ' g ÷ ' + sMa + ' g/mol = ' + sa + ' mol. ' + fb + ': ' + smb + ' g ÷ ' + sMb + ' g/mol = ' + sb + ' mol.</p><p>Mole fraction of ' + fa + ' = ' + sa + ' mol ÷ (' + sa + ' + ' + sb + ') mol = ' + sX + '.</p>' + (askP ? '<p>Partial pressure of ' + fa + ' = ' + sX + ' × ' + T2.s + un + ' = ' + h.sig(X * c, 3) + un + '.</p>' : '<p>The mass fraction, ' + h.sig(wf, 3) + ', is different because the two gases have different molar masses.</p>'),
          takeaway: 'Mole fractions and partial pressures come from moles, never from masses: convert every mass to moles before taking a ratio.'
        }
      }

      if (mode === 'xfrac') {
        var g3 = h.sample(MIX, 3), x1 = h.step(0.1, 0.6, 0.05), x2 = h.step(0.1, 0.6, 0.05), x3 = h.clean(1 - x1 - x2)
        if (x3 < 0.095 || x1 === x2 || x1 === x3 || x2 === x3) return null
        // the partial pressures are printed with three significant figures, so everything is computed from the printed values
        var Tt = total(), uu = Tt.u, P1 = h.clean(h.roundSig(x1 * Tt.v, 3)), P2 = h.clean(h.roundSig(x2 * Tt.v, 3)), P3 = h.clean(Tt.v - P1 - P2), X3 = P3 / Tt.v
        x1 = P1 / Tt.v; x2 = P2 / Tt.v
        var f1 = h.f(g3[0].f), f2 = h.f(g3[1].f), f3 = h.f(g3[2].f), s1 = h.sig(P1, 3), s2 = h.sig(P2, 3), s3 = Math.abs(h.roundSig(P3, 3) - P3) < 1e-9 ? h.sig(P3, 3) : h.sig(P3, 4)
        wrong = [
          { text: h.sig(x1, 3), v: x1, why: 'This is the mole fraction of ' + f1 + ', ' + s1 + uu + ' ÷ ' + Tt.s + uu + '. The question asks about ' + f3 + ', whose partial pressure is what remains of the total, ' + s3 + uu + '.' },
          { text: h.sig(x2, 3), v: x2, why: 'This is the mole fraction of ' + f2 + ', ' + s2 + uu + ' ÷ ' + Tt.s + uu + '. The question asks about ' + f3 + ', whose partial pressure is what remains of the total, ' + s3 + uu + '.' },
          { text: h.sig(1 - X3, 3), v: 1 - X3, why: 'This is the combined mole fraction of ' + f1 + ' and ' + f2 + ', (' + s1 + ' + ' + s2 + ')' + uu + ' ÷ ' + Tt.s + uu + '. The mole fraction of ' + f3 + ' is the rest: 1 − ' + h.sig(1 - X3, 3) + '.' },
          { text: h.sig(1 / 3, 3), v: 1 / 3, why: 'This assumes that the three gases are present in equal amounts. The partial pressures are not equal, so the mole fractions are not equal either.' }
        ]
        if (P3 / (P1 + P2) < 0.95) wrong.push({ text: h.sig(P3 / (P1 + P2), 3), v: P3 / (P1 + P2), why: 'This divides the partial pressure of ' + f3 + ', ' + s3 + uu + ', by the pressure of the other two gases instead of by the total pressure, ' + Tt.s + uu + '.' })
        if (P3 < 0.95) wrong.push({ text: h.sig(P3, 3), v: P3, why: 'This is the partial pressure of ' + f3 + ' in atmospheres, ' + Tt.s + ' − ' + s1 + ' − ' + s2 + ' = ' + s3 + ' atm. A mole fraction has no unit: the partial pressure must be divided by the total pressure.' })
        return {
          stem: '<p>A mixture of ' + f1 + '(g), ' + f2 + '(g) and ' + f3 + '(g) has a total pressure of ' + Tt.s + uu + '. The partial pressure of ' + f1 + ' is ' + s1 + uu + ', and the partial pressure of ' + f2 + ' is ' + s2 + uu + '. What is the mole fraction of ' + f3 + ' in the mixture?</p>',
          correct: { text: h.sig(X3, 3), v: X3, why: 'The partial pressure of ' + f3 + ' is ' + Tt.s + ' − ' + s1 + ' − ' + s2 + ' = ' + s3 + uu + ', and dividing by the total pressure gives its mole fraction.' },
          wrong: apart(X3, wrong, 0.04),
          solution: '<p>The partial pressures add up to the total pressure, so <i>P</i>(' + f3 + ') = ' + Tt.s + ' − ' + s1 + ' − ' + s2 + ' = ' + s3 + uu + '.</p><p>Because <i>P</i><sub>A</sub> = <i>X</i><sub>A</sub> × <i>P</i><sub>total</sub>, the mole fraction is the partial pressure divided by the total pressure: <i>X</i>(' + f3 + ') = ' + s3 + uu + ' ÷ ' + Tt.s + uu + ' = ' + h.sig(X3, 3) + '.</p>',
          takeaway: 'Partial pressures add to the total pressure, and a gas’s mole fraction equals its partial pressure divided by the total pressure.'
        }
      }

      // gas collected over water: moles of dry gas
      var sc = h.pick(OVERWATER), fg = h.f(sc.f), tw = Number(h.pick(Object.keys(VPW))), Tw = tw + 273, pw = VPW[tw], Ptot = h.int(735, 775), VmL = h.step(40, 500, 5), VL = VmL / 1000
      var Pd = h.clean(Ptot - pw), R = h.R, nd = Pd / 760 * VL / (R * Tw), U = ' mol', sPd = h.fix(Pd, 1), sPa = h.sig(Pd / 760, 4), sVL = h.sig(VL, 3), spw = h.fix(pw, 1)
      wrong = [
        { must: true, text: h.sig(Ptot / 760 * VL / (R * Tw), 3) + U, v: Ptot / 760 * VL / (R * Tw), why: 'This uses the total pressure, ' + Ptot + ' torr, as the pressure of the ' + fg + '. The collected gas is a mixture of ' + fg + ' and water vapor, so ' + spw + ' torr must be subtracted first.' },
        { text: h.sig((Ptot + pw) / 760 * VL / (R * Tw), 3) + U, v: (Ptot + pw) / 760 * VL / (R * Tw), why: 'This adds the vapor pressure of water to the total pressure, ' + Ptot + ' + ' + spw + ' torr. The total already includes the water vapor, so its pressure must be subtracted to leave the pressure of the ' + fg + '.' },
        { text: h.sig(pw / 760 * VL / (R * Tw), 3) + U, v: pw / 760 * VL / (R * Tw), why: 'This uses only the vapor pressure of water, ' + spw + ' torr, so it is the number of moles of water vapor in the sample. The ' + fg + ' has a partial pressure of ' + sPd + ' torr.' },
        { text: h.sig(Pd / 760 * VL / (R * tw), 3) + U, v: Pd / 760 * VL / (R * tw), why: 'This divides by the Celsius temperature, ' + tw + ', in <i>n</i> = <i>PV</i>/(<i>RT</i>). The gas law needs the absolute temperature: ' + tw + '°C + 273 = ' + Tw + ' K.' },
        { text: h.sig(nd * R / 8.314, 3) + U, v: nd * R / 8.314, why: 'This uses <i>R</i> = 8.314 J/(mol·K) with the pressure in atmospheres and the volume in liters. The value whose units cancel is <i>R</i> = ' + RU + '.' },
        { text: h.sig(nd / 760, 3) + U, v: nd / 760, why: 'This converts the pressure to ' + sPa + ' atm and then also uses <i>R</i> = 62.36 L·torr/(mol·K), which expects torr. Use 62.36 with torr or 0.08206 with atm, never a mixture.' }
      ]
      return {
        stem: '<p>' + sc.how + ' is collected over water at ' + tw + '°C. The collected gas has a volume of ' + d3(h, VmL) + ' mL at a total pressure of ' + Ptot + ' torr. The vapor pressure of water at ' + tw + '°C is ' + spw + ' torr. How many moles of ' + fg + ' were collected?</p>',
        correct: { text: h.sig(nd, 3) + U, v: nd, why: 'The partial pressure of the ' + fg + ' is ' + Ptot + ' − ' + spw + ' = ' + sPd + ' torr (' + sPa + ' atm), and <i>n</i> = <i>PV</i>/(<i>RT</i>) with <i>V</i> = ' + sVL + ' L and <i>T</i> = ' + Tw + ' K gives this amount.' },
        wrong: apart(nd, wrong, 0.02),
        solution: '<p>A gas collected over water is mixed with water vapor, so by Dalton’s law <i>P</i>(' + fg + ') = <i>P</i><sub>total</sub> − <i>P</i>(H<sub>2</sub>O) = ' + Ptot + ' torr − ' + spw + ' torr = ' + sPd + ' torr.</p><p>Convert: ' + sPd + ' torr × (1 atm/760 torr) = ' + sPa + ' atm; ' + d3(h, VmL) + ' mL = ' + sVL + ' L; ' + tw + '°C + 273 = ' + Tw + ' K.</p><p><i>n</i> = <i>PV</i>/(<i>RT</i>) = (' + sPa + ' atm)(' + sVL + ' L) ÷ [(' + RU + ')(' + Tw + ' K)] = ' + h.sig(nd, 3) + ' mol of ' + fg + '.</p>',
        takeaway: 'For a gas collected over water, subtract the vapor pressure of water from the total pressure before using PV = nRT.'
      }
    }
  })

  // ---- 3.7 solutions ----
  // max = highest molarity used for that solute (kept below its solubility in water at room temperature).
  var SOLUTES = [
    { f: 'NaCl', n: 'sodium chloride', max: 2 }, { f: 'KCl', n: 'potassium chloride', max: 2 }, { f: 'KNO3', n: 'potassium nitrate', max: 2 }, { f: 'NaOH', n: 'sodium hydroxide', max: 2 },
    { f: 'KOH', n: 'potassium hydroxide', max: 2 }, { f: 'NH4Cl', n: 'ammonium chloride', max: 2 }, { f: 'NH4NO3', n: 'ammonium nitrate', max: 2 }, { f: 'KBr', n: 'potassium bromide', max: 2 },
    { f: 'KI', n: 'potassium iodide', max: 2 }, { f: 'Na2SO4', n: 'sodium sulfate', max: 1 }, { f: 'K2SO4', n: 'potassium sulfate', max: 0.5 }, { f: 'CaCl2', n: 'calcium chloride', max: 2 },
    { f: 'MgCl2', n: 'magnesium chloride', max: 2 }, { f: 'Na2CO3', n: 'sodium carbonate', max: 1 }, { f: 'K2CO3', n: 'potassium carbonate', max: 2 }, { f: 'CuSO4', n: 'copper(II) sulfate', max: 1 },
    { f: 'AgNO3', n: 'silver nitrate', max: 1 }, { f: 'MgSO4', n: 'magnesium sulfate', max: 1.5 }, { f: 'Ca(NO3)2', n: 'calcium nitrate', max: 2 }, { f: 'KMnO4', n: 'potassium permanganate', max: 0.3 },
    { f: 'C6H12O6', n: 'glucose', max: 1.5 }, { f: 'C12H22O11', n: 'sucrose', max: 1 }
  ]
  // ions: [formula, charge, number per formula unit]
  var SALTS = [
    { f: 'K2SO4', n: 'potassium sulfate', max: 0.5, ions: [['K', '+', 2], ['SO4', '2−', 1]] }, { f: 'Na2SO4', n: 'sodium sulfate', max: 1, ions: [['Na', '+', 2], ['SO4', '2−', 1]] },
    { f: 'Na2CO3', n: 'sodium carbonate', max: 1, ions: [['Na', '+', 2], ['CO3', '2−', 1]] }, { f: 'K2CO3', n: 'potassium carbonate', max: 1.5, ions: [['K', '+', 2], ['CO3', '2−', 1]] },
    { f: 'CaCl2', n: 'calcium chloride', max: 1.5, ions: [['Ca', '2+', 1], ['Cl', '−', 2]] }, { f: 'MgCl2', n: 'magnesium chloride', max: 1.5, ions: [['Mg', '2+', 1], ['Cl', '−', 2]] },
    { f: 'BaCl2', n: 'barium chloride', max: 1, ions: [['Ba', '2+', 1], ['Cl', '−', 2]] }, { f: 'Mg(NO3)2', n: 'magnesium nitrate', max: 1.5, ions: [['Mg', '2+', 1], ['NO3', '−', 2]] },
    { f: 'Ca(NO3)2', n: 'calcium nitrate', max: 1.5, ions: [['Ca', '2+', 1], ['NO3', '−', 2]] }, { f: 'Al(NO3)3', n: 'aluminum nitrate', max: 1, ions: [['Al', '3+', 1], ['NO3', '−', 3]] },
    { f: 'Fe(NO3)3', n: 'iron(III) nitrate', max: 1, ions: [['Fe', '3+', 1], ['NO3', '−', 3]] }, { f: 'AlCl3', n: 'aluminum chloride', max: 1, ions: [['Al', '3+', 1], ['Cl', '−', 3]] },
    { f: 'FeCl3', n: 'iron(III) chloride', max: 1, ions: [['Fe', '3+', 1], ['Cl', '−', 3]] }, { f: 'K3PO4', n: 'potassium phosphate', max: 1, ions: [['K', '+', 3], ['PO4', '3−', 1]] },
    { f: 'Na3PO4', n: 'sodium phosphate', max: 0.5, ions: [['Na', '+', 3], ['PO4', '3−', 1]] }, { f: '(NH4)2SO4', n: 'ammonium sulfate', max: 1.5, ions: [['NH4', '+', 2], ['SO4', '2−', 1]] },
    { f: 'Al2(SO4)3', n: 'aluminum sulfate', max: 0.5, ions: [['Al', '3+', 2], ['SO4', '2−', 3]] }
  ]
  var STOCKS = [{ f: 'HCl', max: 6 }, { f: 'HNO3', max: 6 }, { f: 'NaOH', max: 6 }, { f: 'KOH', max: 6 }, { f: 'NaCl', max: 3 }, { f: 'KNO3', max: 2 }, { f: 'NH4Cl', max: 3 }, { f: 'KCl', max: 3 }, { f: 'CaCl2', max: 3 }, { f: 'CuSO4', max: 1 }, { f: 'Na2SO4', max: 1 }]
  var FLASKS = [50, 100, 125, 150, 200, 250, 300, 400, 500, 750]
  var WORDS = { 2: 'two', 3: 'three', 4: 'four', 5: 'five' }

  define({
    id: 'u3-molarity', topic: '3.7', also: ['1.1'], skill: 'calc', difficulty: 2, conv: true, title: 'Molarity from mass and mL, mass of solute needed, dilution, ion concentrations',
    make: function (h) {
      var mode = h.pick(['M', 'mass', 'dil1', 'dil2', 'dil3', 'ion', 'ion', 'ionmass']), U = ' M', wrong
      var s, MM, sMM, fS, VmL, V, sVm, sV, C0, m, n, C, sm, sn, st, C1, C2, V1, V2, sC1, sC2, sV1, sV2, DF
      var M1V1 = '<i>M</i><sub>1</sub><i>V</i><sub>1</sub> = <i>M</i><sub>2</sub><i>V</i><sub>2</sub>'

      if (mode === 'M' || mode === 'mass') {
        s = h.pick(SOLUTES); MM = h.mm(s.f); sMM = mmS(h, MM); fS = h.f(s.f); VmL = h.pick(FLASKS); V = VmL / 1000; sVm = d3(h, VmL); sV = h.sig(V, 3); C0 = h.step(0.05, s.max, 0.05)
        if (mode === 'M') {
          m = h.roundSig(C0 * V * MM, 3); n = m / MM; C = n / V; sm = d3(h, m); sn = carry(h, n, 4, function (xr) { return h.sig(xr / V, 3) === h.sig(C, 3) })
          wrong = [
            { text: h.sig(C / 1000, 3) + U, v: C / 1000, why: 'This divides the moles by ' + sVm + ', the volume in milliliters. Molarity is moles per liter, so the volume must be ' + sV + ' L, which makes the result 1000 times larger.' },
            { text: h.sig(m / V, 3) + U, v: m / V, why: 'This divides the mass, ' + sm + ' g, by the volume, which gives grams per liter. Molarity is moles per liter, so the mass must first be divided by ' + sMM + ' g/mol.' },
            { text: h.sig(n, 3) + U, v: n, why: 'This is the number of moles of ' + fS + ', ' + sm + ' g ÷ ' + sMM + ' g/mol, not a concentration. The moles must still be divided by the volume, ' + sV + ' L.' },
            { text: h.sig(n * V, 3) + U, v: n * V, why: 'This multiplies the ' + sn + ' mol of ' + fS + ' by the volume, ' + sV + ' L. Concentration is an amount per volume, so the moles must be divided by the liters of solution.' },
            { text: h.sig(V / n, 3) + U, v: V / n, why: 'This divides the volume by the moles, which gives liters per mole. Molarity is the reverse: ' + sn + ' mol ÷ ' + sV + ' L.' },
            { text: h.sig(MM / m / V, 3) + U, v: MM / m / V, why: 'This divides the molar mass by the mass, ' + sMM + ' ÷ ' + sm + ', which is upside down. Moles = mass ÷ molar mass = ' + sm + ' g ÷ ' + sMM + ' g/mol = ' + sn + ' mol.' }
          ]
          return {
            stem: '<p>A student dissolves ' + sm + ' g of ' + s.n + ', ' + fS + ', in enough water to make ' + sVm + ' mL of solution. What is the molarity of the solution?</p>',
            correct: { text: h.sig(C, 3) + U, v: C, why: 'The sample is ' + sm + ' g ÷ ' + sMM + ' g/mol = ' + sn + ' mol of ' + fS + ', and dividing by the volume in liters, ' + sV + ' L, gives the molarity.' },
            wrong: apart(C, wrong, 0.04),
            solution: '<p>Molarity is moles of solute per liter of solution. Moles of ' + fS + ': ' + sm + ' g ÷ ' + sMM + ' g/mol = ' + sn + ' mol.</p><p>Volume of solution: ' + sVm + ' mL × (1 L/1000 mL) = ' + sV + ' L.</p><p>Molarity = ' + sn + ' mol ÷ ' + sV + ' L = ' + h.sig(C, 3) + ' M.</p>',
            takeaway: 'Molarity = moles of solute ÷ liters of solution: convert grams to moles and milliliters to liters before dividing.'
          }
        }
        n = C0 * V; m = n * MM; var psm = prodS(h, n, MM, h.sig(m, 3)); sn = psm.sn; sMM = psm.sM; var sC = h.sig(C0, 3)
        wrong = [
          { text: h.sig(m * 1000, 3) + ' g', v: m * 1000, why: 'This uses ' + sVm + ' as the volume in liters. Molarity is moles per liter, so ' + sVm + ' mL must be written as ' + sV + ' L, which makes the mass 1000 times smaller.' },
          { text: h.sig(n, 3) + ' g', v: n, why: 'This is the number of moles of ' + fS + ' needed, ' + sC + ' mol/L × ' + sV + ' L. The moles must still be multiplied by the molar mass, ' + sMM + ' g/mol.' },
          { text: h.sig(C0 * MM, 3) + ' g', v: C0 * MM, why: 'This is the mass needed for exactly 1 L of solution, ' + sC + ' mol × ' + sMM + ' g/mol. Only ' + sV + ' L is being prepared, so the volume must be included.' },
          { text: h.sig(n / MM, 3) + ' g', v: n / MM, why: 'This divides the ' + sn + ' mol of ' + fS + ' by the molar mass. Converting moles to grams requires multiplying: ' + sn + ' mol × ' + sMM + ' g/mol.' },
          { text: h.sig(C0 / V * MM, 3) + ' g', v: C0 / V * MM, why: 'This divides the molarity by the volume, ' + sC + ' ÷ ' + sV + '. Moles of solute = molarity × liters of solution, so the two must be multiplied.' }
        ]
        st = h.chance(0.5) ? 'What mass of ' + s.n + ', ' + fS + ', is needed to prepare ' + sVm + ' mL of a ' + sC + ' M solution?' : 'A student must prepare ' + sVm + ' mL of ' + sC + ' M ' + fS + '(aq) in a volumetric flask. What mass of solid ' + s.n + ' should be weighed out?'
        return {
          stem: '<p>' + st + '</p>',
          correct: { text: h.sig(m, 3) + ' g', v: m, why: 'The solution must contain ' + sC + ' mol/L × ' + sV + ' L = ' + sn + ' mol of ' + fS + ', and ' + sn + ' mol × ' + sMM + ' g/mol gives this mass.' },
          wrong: apart(m, wrong, 0.04),
          solution: '<p>Moles of solute = molarity × liters of solution. The volume is ' + sVm + ' mL = ' + sV + ' L, so moles of ' + fS + ' = ' + sC + ' mol/L × ' + sV + ' L = ' + sn + ' mol.</p><p>Mass = ' + sn + ' mol × ' + sMM + ' g/mol = ' + h.sig(m, 3) + ' g. In the lab this mass is dissolved in a volumetric flask and water is added up to the ' + sVm + ' mL mark.</p>',
          takeaway: 'Mass of solute = molarity × volume in liters × molar mass; the volume in mL must be converted to liters first.'
        }
      }

      if (mode === 'dil1' || mode === 'dil2' || mode === 'dil3') {
        s = h.pick(STOCKS); fS = h.f(s.f) + '(aq)'
        if (mode === 'dil1') {
          C1 = h.pick([0.5, 1, 1.5, 2, 3, 6].filter(function (c) { return c <= s.max })); DF = h.pick([4, 5, 8, 10, 12, 20, 25, 40]); C2 = h.roundSig(C1 / DF, 3); V2 = h.pick([100, 200, 250, 500, 750]); V1 = C2 * V2 / C1
          if (Math.abs(C2 - C1 / DF) > 1e-9) return null
          sC1 = h.sig(C1, 3); sC2 = h.sig(C2, 3); sV2 = d3(h, V2); sV1 = h.sig(V1, 3)
          wrong = [
            { text: h.sig(C1 * V2 / C2, 3) + ' mL', v: C1 * V2 / C2, why: 'This multiplies the final volume by ' + sC1 + '/' + sC2 + ', the ratio upside down. A concentrated stock is being diluted, so less than ' + sV2 + ' mL of it is needed: <i>V</i><sub>1</sub> = <i>M</i><sub>2</sub><i>V</i><sub>2</sub>/<i>M</i><sub>1</sub>.' },
            { text: h.sig(V2 - V1, 3) + ' mL', v: V2 - V1, why: 'This is the volume of water in the final solution, ' + sV2 + ' mL − ' + sV1 + ' mL. The question asks for the volume of the ' + sC1 + ' M stock solution.' },
            { text: h.sig(V1 / 1000, 3) + ' mL', v: V1 / 1000, why: 'This is the volume in liters, labeled as milliliters. With the final volume written as ' + h.sig(V2 / 1000, 3) + ' L the equation gives ' + h.sig(V1 / 1000, 3) + ' L, which is ' + sV1 + ' mL.' },
            { text: h.sig(V2 * C2 / C1 * C2 / C1, 3) + ' mL', v: V2 * C2 / C1 * C2 / C1, why: 'This multiplies the final volume by the ratio ' + sC2 + '/' + sC1 + ' twice. The ratio of the concentrations is applied only once: <i>V</i><sub>1</sub> = <i>V</i><sub>2</sub> × <i>M</i><sub>2</sub>/<i>M</i><sub>1</sub>.' }
          ]
          if (C1 !== 1) wrong.push({ text: h.sig(V2 * C2, 3) + ' mL', v: V2 * C2, why: 'This multiplies ' + sV2 + ' mL by ' + sC2 + ' M but never divides by the stock concentration, ' + sC1 + ' M. The product is the millimoles of solute needed, not a volume.' })
          return {
            stem: '<p>What volume of ' + sC1 + ' M ' + fS + ' is needed to prepare ' + sV2 + ' mL of ' + sC2 + ' M ' + fS + '?</p>',
            correct: { text: sV1 + ' mL', v: V1, why: 'The moles of solute do not change on dilution, so <i>V</i><sub>1</sub> = <i>M</i><sub>2</sub><i>V</i><sub>2</sub>/<i>M</i><sub>1</sub> = (' + sC2 + ' M)(' + sV2 + ' mL) ÷ ' + sC1 + ' M.' },
            wrong: apart(V1, wrong, 0.04),
            solution: '<p>Adding water does not change the moles of solute, so ' + M1V1 + ', where 1 is the stock solution and 2 is the diluted solution.</p><p><i>V</i><sub>1</sub> = <i>M</i><sub>2</sub><i>V</i><sub>2</sub>/<i>M</i><sub>1</sub> = (' + sC2 + ' M)(' + sV2 + ' mL) ÷ ' + sC1 + ' M = ' + sV1 + ' mL.</p><p>This volume of stock is measured into a ' + sV2 + ' mL volumetric flask and water is added up to the mark.</p>',
            takeaway: 'In a dilution the moles of solute stay constant, so M1V1 = M2V2; the stock volume is always smaller than the final volume.'
          }
        }
        C1 = h.step(0.1, Math.min(s.max, 2), 0.05); sC1 = h.sig(C1, 3)
        if (mode === 'dil2') {
          if (h.chance(0.5)) { // water added
            V1 = h.pick([10, 20, 25, 40, 50, 75, 100]); var Vw = h.pick([25, 50, 75, 100, 150, 200, 250, 400])
            if (Vw > 10 * V1 || Vw === V1) return null
            V2 = V1 + Vw; C2 = C1 * V1 / V2; sV1 = d3(h, V1); sV2 = d3(h, V2); var sVw = d3(h, Vw)
            wrong = [
              { must: true, text: h.sig(C1 * V1 / Vw, 3) + U, v: C1 * V1 / Vw, why: 'This uses ' + sVw + ' mL, the volume of water added, as the final volume. The diluted solution also contains the original ' + sV1 + ' mL, so its volume is ' + sV2 + ' mL.' },
              { text: h.sig(C1 * Vw / V2, 3) + U, v: C1 * Vw / V2, why: 'This multiplies the original concentration by ' + sVw + '/' + sV2 + ', the fraction of the final volume that is added water. The solute came from the original ' + sV1 + ' mL, so the factor is ' + sV1 + '/' + sV2 + '.' },
              { text: h.sig(C1 * V2 / V1, 3) + U, v: C1 * V2 / V1, why: 'This multiplies by ' + sV2 + '/' + sV1 + ', the ratio upside down, which gives a concentration higher than the original ' + sC1 + ' M. Adding water can only lower the concentration.' },
              { text: h.sig(C1 * V1 / V2 * V1 / V2, 3) + U, v: C1 * V1 / V2 * V1 / V2, why: 'This multiplies the original concentration by the ratio ' + sV1 + '/' + sV2 + ' twice. The volume ratio is applied only once: <i>M</i><sub>2</sub> = <i>M</i><sub>1</sub><i>V</i><sub>1</sub>/<i>V</i><sub>2</sub>.' },
              { text: h.sig(C2 / 1000, 3) + U, v: C2 / 1000, why: 'This writes one volume in liters (' + h.sig(V1 / 1000, 3) + ' L) and the other in milliliters (' + sV2 + ' mL). The two volumes in ' + M1V1 + ' must be in the same unit so that the units cancel.' }
            ]
            return {
              stem: '<p>A student adds ' + sVw + ' mL of water to ' + sV1 + ' mL of ' + sC1 + ' M ' + fS + '. Assuming that the volumes are additive, what is the concentration of the diluted solution?</p>',
              correct: { text: h.sig(C2, 3) + U, v: C2, why: 'The final volume is ' + sV1 + ' mL + ' + sVw + ' mL = ' + sV2 + ' mL, and <i>M</i><sub>2</sub> = <i>M</i><sub>1</sub><i>V</i><sub>1</sub>/<i>V</i><sub>2</sub> = (' + sC1 + ' M)(' + sV1 + ' mL) ÷ ' + sV2 + ' mL.' },
              wrong: apart(C2, wrong, 0.04),
              solution: '<p>Adding water does not change the moles of solute, so ' + M1V1 + '. <i>V</i><sub>2</sub> is the total volume after dilution, not the volume of water added: ' + sV1 + ' mL + ' + sVw + ' mL = ' + sV2 + ' mL.</p><p><i>M</i><sub>2</sub> = <i>M</i><sub>1</sub><i>V</i><sub>1</sub>/<i>V</i><sub>2</sub> = (' + sC1 + ' M)(' + sV1 + ' mL) ÷ ' + sV2 + ' mL = ' + h.sig(C2, 3) + ' M.</p>',
              takeaway: 'In M1V1 = M2V2 the final volume is the total volume of the diluted solution: the original volume plus the water added.'
            }
          }
          V2 = h.pick([100, 250, 500]); V1 = h.pick([10, 20, 25, 50].filter(function (v) { return v / V2 >= 0.08 && v / V2 <= 0.3 })); C2 = C1 * V1 / V2; sV1 = d3(h, V1); sV2 = d3(h, V2)
          wrong = [
            { must: true, text: h.sig(C1 * V1 / (V2 + V1), 3) + U, v: C1 * V1 / (V2 + V1), why: 'This adds the ' + sV1 + ' mL of stock to the final volume, as if ' + sV2 + ' mL of water had been added. “Diluted to ' + sV2 + ' mL” means that the total volume is ' + sV2 + ' mL.' },
            { text: h.sig(C1 * V1 / (V2 - V1), 3) + U, v: C1 * V1 / (V2 - V1), why: 'This divides by ' + d3(h, V2 - V1) + ' mL, the volume of water added, instead of by the total volume of the diluted solution, ' + sV2 + ' mL.' },
            { text: h.sig(C1 * (V2 - V1) / V2, 3) + U, v: C1 * (V2 - V1) / V2, why: 'This multiplies the original concentration by ' + d3(h, V2 - V1) + '/' + sV2 + ', the fraction of the final volume that is added water. The solute came from the ' + sV1 + ' mL of stock, so the factor is ' + sV1 + '/' + sV2 + '.' },
            { text: h.sig(C1 * V2 / V1, 3) + U, v: C1 * V2 / V1, why: 'This multiplies by ' + sV2 + '/' + sV1 + ', the ratio upside down, which gives a concentration higher than the original ' + sC1 + ' M. Adding water can only lower the concentration.' },
            { text: h.sig(C1 * V1 / V2 * V1 / V2, 3) + U, v: C1 * V1 / V2 * V1 / V2, why: 'This multiplies the original concentration by the ratio ' + sV1 + '/' + sV2 + ' twice. The volume ratio is applied only once: <i>M</i><sub>2</sub> = <i>M</i><sub>1</sub><i>V</i><sub>1</sub>/<i>V</i><sub>2</sub>.' },
            { text: h.sig(C2 / 1000, 3) + U, v: C2 / 1000, why: 'This writes one volume in liters (' + h.sig(V1 / 1000, 3) + ' L) and the other in milliliters (' + sV2 + ' mL). The two volumes in ' + M1V1 + ' must be in the same unit so that the units cancel.' }
          ]
          return {
            stem: '<p>A ' + sV1 + ' mL sample of ' + sC1 + ' M ' + fS + ' is transferred to a ' + sV2 + ' mL volumetric flask, and water is added up to the mark. What is the concentration of the diluted solution?</p>',
            correct: { text: h.sig(C2, 3) + U, v: C2, why: 'The total volume of the diluted solution is ' + sV2 + ' mL, so <i>M</i><sub>2</sub> = <i>M</i><sub>1</sub><i>V</i><sub>1</sub>/<i>V</i><sub>2</sub> = (' + sC1 + ' M)(' + sV1 + ' mL) ÷ ' + sV2 + ' mL.' },
            wrong: apart(C2, wrong, 0.04),
            solution: '<p>Adding water does not change the moles of solute, so ' + M1V1 + '. Filling the flask to the mark makes the total volume of the diluted solution <i>V</i><sub>2</sub> = ' + sV2 + ' mL.</p><p><i>M</i><sub>2</sub> = <i>M</i><sub>1</sub><i>V</i><sub>1</sub>/<i>V</i><sub>2</sub> = (' + sC1 + ' M)(' + sV1 + ' mL) ÷ ' + sV2 + ' mL = ' + h.sig(C2, 3) + ' M.</p>',
            takeaway: 'A solution “diluted to” a volume has that total volume; divide M1V1 by it, not by the amount of water added.'
          }
        }
        // dil3: volume of water to add
        DF = h.pick([2.5, 3, 4, 5, 6, 8, 10]); C2 = h.roundSig(C1 / DF, 3); V1 = h.pick([10, 20, 25, 40, 50, 75, 100]); V2 = C1 * V1 / C2
        if (Math.abs(C2 - C1 / DF) > 1e-9) return null
        var W = V2 - V1; sC2 = h.sig(C2, 3); sV1 = d3(h, V1); sV2 = h.sig(V2, 3)
        wrong = [
          { must: true, text: h.sig(V2, 3) + ' mL', v: V2, why: 'This is the total volume of the diluted solution, <i>V</i><sub>2</sub> = <i>M</i><sub>1</sub><i>V</i><sub>1</sub>/<i>M</i><sub>2</sub>. The original ' + sV1 + ' mL is part of that total, so it must be subtracted to find the water added.' },
          { text: h.sig(V2 + V1, 3) + ' mL', v: V2 + V1, why: 'This adds the original ' + sV1 + ' mL to the final volume, ' + sV2 + ' mL. The water added is the difference between the final volume and the original volume.' },
          { text: h.sig(V1 * C2 / C1, 3) + ' mL', v: V1 * C2 / C1, why: 'This multiplies ' + sV1 + ' mL by ' + sC2 + '/' + sC1 + ', the ratio upside down, which gives a volume smaller than the original. Diluting requires a larger final volume: <i>V</i><sub>2</sub> = <i>M</i><sub>1</sub><i>V</i><sub>1</sub>/<i>M</i><sub>2</sub>.' },
          { text: h.sig(C1 / C2, 3) + ' mL', v: C1 / C2, why: 'This is the ratio of the two concentrations, ' + sC1 + ' ÷ ' + sC2 + ', which has no unit. It shows how many times larger the final volume must be, not how much water to add.' },
          { text: h.sig(V1 * C1 / C2 * C1 / C2, 3) + ' mL', v: V1 * C1 / C2 * C1 / C2, why: 'This multiplies the original volume by the ratio ' + sC1 + '/' + sC2 + ' twice. The ratio is applied once to get the final volume, ' + sV2 + ' mL, and then the original volume is subtracted.' },
          { text: h.sig(V1 - V1 * C2 / C1, 3) + ' mL', v: V1 - V1 * C2 / C1, why: 'This finds a “final volume” of ' + h.sig(V1 * C2 / C1, 3) + ' mL by using the ratio ' + sC2 + '/' + sC1 + ' upside down and then takes the difference from ' + sV1 + ' mL. The final volume must be larger than the original.' }
        ]
        return {
          stem: '<p>What volume of water must be added to ' + sV1 + ' mL of ' + sC1 + ' M ' + fS + ' to reduce its concentration to ' + sC2 + ' M? Assume that the volumes are additive.</p>',
          correct: { text: h.sig(W, 3) + ' mL', v: W, why: 'The diluted solution must have a total volume of <i>M</i><sub>1</sub><i>V</i><sub>1</sub>/<i>M</i><sub>2</sub> = ' + sV2 + ' mL, and ' + sV1 + ' mL is already present, so the water added is the difference.' },
          wrong: apart(W, wrong, 0.04),
          solution: '<p>Adding water does not change the moles of solute, so ' + M1V1 + '. Solve for the total volume of the diluted solution:</p><p><i>V</i><sub>2</sub> = <i>M</i><sub>1</sub><i>V</i><sub>1</sub>/<i>M</i><sub>2</sub> = (' + sC1 + ' M)(' + sV1 + ' mL) ÷ ' + sC2 + ' M = ' + sV2 + ' mL.</p><p>The solution already has a volume of ' + sV1 + ' mL, so the water to add is ' + sV2 + ' mL − ' + sV1 + ' mL = ' + h.sig(W, 3) + ' mL.</p>',
          takeaway: 'M1V1 = M2V2 gives the final total volume; the water to add is that volume minus the volume you started with.'
        }
      }

      // ion concentrations
      s = h.pick(SALTS); MM = h.mm(s.f); sMM = mmS(h, MM); fS = h.f(s.f)
      var big = s.ions[0][2] > s.ions[1][2] ? 0 : 1, ti = s.ions[0][2] > 1 && s.ions[1][2] > 1 ? h.int(0, 1) : big, ion = s.ions[ti], oth = s.ions[1 - ti], k = ion[2], ko = oth[2]
      var fI = h.f(ion[0], ion[1]), fO = h.f(oth[0], oth[1]), per = 'Each formula unit of ' + fS + ' releases ' + WORDS[k] + ' ' + fI + ' ions'
      var diss = fS + '(s) → ' + (s.ions[0][2] > 1 ? s.ions[0][2] : '') + h.f(s.ions[0][0], s.ions[0][1]) + '(aq) + ' + (s.ions[1][2] > 1 ? s.ions[1][2] : '') + h.f(s.ions[1][0], s.ions[1][1]) + '(aq)'
      if (mode === 'ion' && h.chance(0.55)) {
        VmL = h.pick(FLASKS); V = VmL / 1000; sVm = d3(h, VmL); sV = h.sig(V, 3); C0 = h.step(0.05, s.max, 0.05)
        m = h.roundSig(C0 * V * MM, 3); n = m / MM; C = n / V; sm = d3(h, m); var ans = k * C
        var sCs = carry(h, C, 4, function (xr) { return h.sig(k * xr, 3) === h.sig(ans, 3) }); sn = carry(h, n, 4, function (xr) { return h.sig(xr / V, 4) === sCs || h.sig(xr / V, 5) === sCs })
        wrong = [
          { must: true, text: h.sig(C, 3) + U, v: C, why: 'This is the concentration of dissolved ' + fS + ', ' + sn + ' mol ÷ ' + sV + ' L. ' + per + ', so the concentration of ' + fI + ' is ' + k + ' times as large.' },
          { text: h.sig(C / k, 3) + U, v: C / k, why: 'This divides the concentration of ' + fS + ', ' + sCs + ' M, by ' + k + '. ' + per + ', so the concentration must be multiplied by ' + k + ', not divided.' },
          { text: h.sig(C * (k + ko), 3) + U, v: C * (k + ko), why: 'This is the total concentration of all ions, because each formula unit releases ' + (k + ko) + ' ions in all. Only ' + WORDS[k] + ' of them are ' + fI + ', so the factor is ' + k + '.' },
          { text: h.sig(ans / 1000, 3) + U, v: ans / 1000, why: 'This divides by ' + sVm + ', the volume in milliliters. Molarity is moles per liter, so the volume must be ' + sV + ' L, which makes the result 1000 times larger.' },
          { text: h.sig(k * n, 3) + U, v: k * n, why: 'This is the number of moles of ' + fI + ' in the solution, ' + k + ' × ' + sn + ' mol, not a concentration. The moles must still be divided by the volume, ' + sV + ' L.' },
          { text: h.sig(k * m / V, 3) + U, v: k * m / V, why: 'This divides the mass in grams by the volume and never converts to moles. The mass must first be divided by the molar mass: ' + sm + ' g ÷ ' + sMM + ' g/mol = ' + sn + ' mol.' }
        ]
        if (ko > 1) wrong.push({ text: h.sig(C * ko, 3) + U, v: C * ko, why: 'This is the concentration of ' + fO + ', because each formula unit releases ' + WORDS[ko] + ' ' + fO + ' ions. The question asks about ' + fI + ', for which the factor is ' + k + '.' })
        return {
          stem: '<p>' + art(sm) + sm + ' g sample of ' + s.n + ', ' + fS + ', is dissolved in enough water to make ' + sVm + ' mL of solution. What is the concentration of ' + fI + ' ions in the solution?</p>',
          correct: { text: h.sig(ans, 3) + U, v: ans, why: 'The solution is ' + sn + ' mol ÷ ' + sV + ' L = ' + sCs + ' M in ' + fS + ', and each formula unit releases ' + WORDS[k] + ' ' + fI + ' ions, so the concentration of ' + fI + ' is ' + k + ' × ' + sCs + ' M.' },
          wrong: apart(ans, wrong, 0.04),
          solution: '<p>Moles of ' + fS + ': ' + sm + ' g ÷ ' + sMM + ' g/mol = ' + sn + ' mol. Concentration of ' + fS + ': ' + sn + ' mol ÷ ' + sV + ' L = ' + sCs + ' M.</p><p>The salt dissociates completely: ' + diss + '. ' + per + ', so [' + fI + '] = ' + k + ' × ' + sCs + ' M = ' + h.sig(ans, 3) + ' M.</p>',
          takeaway: 'For a soluble salt, multiply the molarity of the compound by the subscript of the ion in the formula to get that ion’s concentration.'
        }
      }
      if (mode === 'ion') {
        C1 = h.step(0.1, s.max, 0.05); V1 = h.pick([10, 20, 25, 50]); V2 = h.pick([100, 200, 250, 500]); C2 = C1 * V1 / V2
        var a2 = k * C2; sC1 = h.sig(C1, 3); sV1 = d3(h, V1); sV2 = d3(h, V2); sC2 = carry(h, C2, 4, function (xr) { return h.sig(k * xr, 3) === h.sig(a2, 3) })
        wrong = [
          { must: true, text: h.sig(C2, 3) + U, v: C2, why: 'This is the concentration of ' + fS + ' after dilution, (' + sC1 + ' M)(' + sV1 + ' mL) ÷ ' + sV2 + ' mL. ' + per + ', so the concentration of ' + fI + ' is ' + k + ' times as large.' },
          { text: h.sig(k * C1, 3) + U, v: k * C1, why: 'This is the concentration of ' + fI + ' in the original solution, ' + k + ' × ' + sC1 + ' M. The solution was then diluted from ' + sV1 + ' mL to ' + sV2 + ' mL, which lowers every concentration.' },
          { text: h.sig(k * C1 * V2 / V1, 3) + U, v: k * C1 * V2 / V1, why: 'This multiplies by ' + sV2 + '/' + sV1 + ', the volume ratio upside down, which gives a concentration higher than in the original solution. Dilution lowers the concentration by the factor ' + sV1 + '/' + sV2 + '.' },
          { text: h.sig((k + ko) * C2, 3) + U, v: (k + ko) * C2, why: 'This is the total concentration of all ions after dilution, because each formula unit releases ' + (k + ko) + ' ions in all. Only ' + WORDS[k] + ' of them are ' + fI + ', so the factor is ' + k + '.' },
          { text: h.sig(C2 / k, 3) + U, v: C2 / k, why: 'This divides the diluted concentration of ' + fS + ', ' + sC2 + ' M, by ' + k + '. ' + per + ', so the concentration must be multiplied by ' + k + ', not divided.' },
          { text: h.sig(k * C2 * V1 / V2, 3) + U, v: k * C2 * V1 / V2, why: 'This applies the dilution ratio ' + sV1 + '/' + sV2 + ' twice. The ratio is used once to find the diluted concentration of ' + fS + ', ' + sC2 + ' M, which is then multiplied by ' + k + '.' }
        ]
        return {
          stem: '<p>A ' + sV1 + ' mL sample of ' + sC1 + ' M ' + fS + '(aq) is diluted with water to a final volume of ' + sV2 + ' mL. What is the concentration of ' + fI + ' ions in the diluted solution?</p>',
          correct: { text: h.sig(a2, 3) + U, v: a2, why: 'Dilution lowers the concentration of ' + fS + ' to (' + sC1 + ' M)(' + sV1 + ' mL) ÷ ' + sV2 + ' mL = ' + sC2 + ' M, and each formula unit releases ' + WORDS[k] + ' ' + fI + ' ions, so the ion concentration is ' + k + ' × ' + sC2 + ' M.' },
          wrong: apart(a2, wrong, 0.04),
          solution: '<p>Dilution: ' + M1V1 + ', so the concentration of ' + fS + ' becomes (' + sC1 + ' M)(' + sV1 + ' mL) ÷ ' + sV2 + ' mL = ' + sC2 + ' M.</p><p>The salt is completely dissociated: ' + diss + '. ' + per + ', so [' + fI + '] = ' + k + ' × ' + sC2 + ' M = ' + h.sig(a2, 3) + ' M.</p>',
          takeaway: 'Handle a diluted salt in two steps: M1V1 = M2V2 for the compound, then multiply by the ion’s subscript.'
        }
      }
      // ionmass: mass of salt for a required ion concentration
      VmL = h.pick(FLASKS); V = VmL / 1000; sVm = d3(h, VmL); sV = h.sig(V, 3); C0 = h.step(0.05, s.max, 0.05)
      var x = h.clean(k * C0), sx = h.sig(x, 3); n = C0 * V; m = n * MM; var psi = prodS(h, n, MM, h.sig(m, 3)); sn = psi.sn; sMM = psi.sM; var sC0 = h.sig(C0, 3)
      wrong = [
        { must: true, text: h.sig(x * V * MM, 3) + ' g', v: x * V * MM, why: 'This treats ' + sx + ' M as the concentration of ' + fS + '. ' + per + ', so the salt concentration needed is only ' + sx + ' M ÷ ' + k + ' = ' + sC0 + ' M.' },
        { text: h.sig(k * x * V * MM, 3) + ' g', v: k * x * V * MM, why: 'This multiplies the ion concentration by ' + k + '. ' + per + ', so the salt concentration is smaller than the ion concentration: ' + sx + ' M ÷ ' + k + ' = ' + sC0 + ' M.' },
        { text: h.sig(n, 3) + ' g', v: n, why: 'This is the number of moles of ' + fS + ' needed, ' + sC0 + ' mol/L × ' + sV + ' L. The moles must still be multiplied by the molar mass, ' + sMM + ' g/mol.' },
        { text: h.sig(C0 * MM, 3) + ' g', v: C0 * MM, why: 'This is the mass needed for exactly 1 L of solution, ' + sC0 + ' mol × ' + sMM + ' g/mol. Only ' + sV + ' L is being prepared, so the volume must be included.' },
        { text: h.sig(n / MM, 3) + ' g', v: n / MM, why: 'This divides the ' + sn + ' mol of ' + fS + ' by the molar mass. Converting moles to grams requires multiplying: ' + sn + ' mol × ' + sMM + ' g/mol.' },
        { text: h.sig(x * V, 3) + ' g', v: x * V, why: 'This is the number of moles of ' + fI + ' in the solution, ' + sx + ' mol/L × ' + sV + ' L. It must be divided by ' + k + ' to give moles of ' + fS + ' and then multiplied by ' + sMM + ' g/mol.' }
      ]
      return {
        stem: '<p>What mass of ' + s.n + ', ' + fS + ', must be dissolved to prepare ' + sVm + ' mL of a solution in which the concentration of ' + fI + ' ions is ' + sx + ' M?</p>',
        correct: { text: h.sig(m, 3) + ' g', v: m, why: 'The salt concentration must be ' + sx + ' M ÷ ' + k + ' = ' + sC0 + ' M, which is ' + sC0 + ' mol/L × ' + sV + ' L = ' + sn + ' mol of ' + fS + ', and ' + sn + ' mol × ' + sMM + ' g/mol gives this mass.' },
        wrong: apart(m, wrong, 0.04),
        solution: '<p>The salt dissociates completely: ' + diss + '. ' + per + ', so the concentration of ' + fS + ' must be ' + sx + ' M ÷ ' + k + ' = ' + sC0 + ' M.</p><p>Moles of ' + fS + ': ' + sC0 + ' mol/L × ' + sV + ' L = ' + sn + ' mol. Mass: ' + sn + ' mol × ' + sMM + ' g/mol = ' + h.sig(m, 3) + ' g.</p>',
        takeaway: 'Divide a required ion concentration by the ion’s subscript to get the concentration of the salt, then use moles = M × L and the molar mass.'
      }
    }
  })

  // ---- 3.12 photons ----
  // Average bond enthalpies in kJ/mol (docs/AUTHOR_GUIDE.md section 10); always stated in the stem.
  var BONDS = [['Cl–Cl', 242], ['Br–Br', 193], ['I–I', 151], ['F–F', 155], ['H–H', 436], ['O=O', 495], ['C–C', 347], ['C–H', 413], ['C–Cl', 339], ['O–H', 463], ['N–H', 391],
    ['H–Cl', 431], ['H–Br', 366], ['H–I', 299], ['C–O', 358], ['C=C', 614], ['C=O', 745]]

  define({
    id: 'u3-photon', topic: '3.12', also: ['3.11'], skill: 'calc', difficulty: 2, conv: true, title: 'Photon energy, frequency and wavelength; energy per mole of photons; wavelength needed to break a bond',
    make: function (h) {
      var mode = h.pick(['E', 'E', 'nu', 'lamnu', 'mol', 'mol', 'lam', 'lam']), hP = h.hP, c = h.c, NA = h.NA, wrong
      var HS = '6.626 × 10<sup>−34</sup> J·s', CS = '2.998 × 10<sup>8</sup> m/s', NS = '6.022 × 10<sup>23</sup>', EHC = '<i>E</i> = <i>hc</i>/λ'
      function S(x, n) { return h.sig(x, n || 3, 'sci') }
      function light(nm) {
        if (nm < 400) return 'ultraviolet light'
        if (nm > 700) return 'infrared radiation'
        return (nm < 450 ? 'violet' : nm < 495 ? 'blue' : nm < 570 ? 'green' : nm < 590 ? 'yellow' : nm < 620 ? 'orange' : 'red') + ' light'
      }
      var lam = h.int(200, 1000), lm = lam * 1e-9, sL = d3(h, lam), sLm = S(lm), E = hP * c / lm, nu = c / lm, kind = light(lam)
      var convL = sL + ' nm × (1 m/10<sup>9</sup> nm) = ' + sLm + ' m'

      if (mode === 'E') {
        wrong = [
          { text: S(E * 1e-9) + ' J', v: E * 1e-9, why: 'This divides by ' + sL + ', the wavelength in nanometers. The speed of light is in meters per second, so the wavelength must be ' + sLm + ' m, which makes the energy 10<sup>9</sup> times larger.' },
          { text: S(hP * lm) + ' J', v: hP * lm, why: 'This multiplies Planck’s constant by the wavelength, as if λ were the frequency. The frequency is ν = <i>c</i>/λ = ' + S(nu) + ' s<sup>−1</sup>, and <i>E</i> = <i>h</i>ν.' },
          { text: S(hP * c * lm) + ' J', v: hP * c * lm, why: 'This multiplies <i>hc</i> by the wavelength instead of dividing. Energy and wavelength are inversely related: ' + EHC + '.' },
          { text: S(hP / lm) + ' J', v: hP / lm, why: 'This divides Planck’s constant by the wavelength but leaves out the speed of light. Combining <i>E</i> = <i>h</i>ν with ν = <i>c</i>/λ gives ' + EHC + '.' },
          { text: S(E * NA) + ' J', v: E * NA, why: 'This is the energy of one mole of photons: the energy of one photon was multiplied by Avogadro’s number, ' + NS + '. The question asks about a single photon.' },
          { text: S(nu) + ' J', v: nu, why: 'This is the frequency of the light in s<sup>−1</sup>, ν = <i>c</i>/λ, not an energy. The frequency must still be multiplied by Planck’s constant, ' + HS + '.' },
          { text: S(nu / hP) + ' J', v: nu / hP, why: 'This divides the frequency, ' + S(nu) + ' s<sup>−1</sup>, by Planck’s constant. The energy of a photon is the product of the two: <i>E</i> = <i>h</i>ν.' }
        ]
        return {
          stem: '<p>' + (h.chance(0.5) ? 'What is the energy of one photon of ' + kind + ' with a wavelength of ' + sL + ' nm?' : 'A lamp emits ' + kind + ' with a wavelength of ' + sL + ' nm. What is the energy of one photon of this ' + kind.split(' ')[1] + '?') + '</p>',
          correct: { text: S(E) + ' J', v: E, why: 'With the wavelength written as ' + sLm + ' m, ' + EHC + ' = (' + HS + ')(' + CS + ') ÷ (' + sLm + ' m) gives the energy of one photon.' },
          wrong: apart(E, wrong, 0.04),
          solution: '<p>Combine <i>E</i> = <i>h</i>ν and <i>c</i> = λν to get ' + EHC + '. The wavelength must be in meters to match the speed of light: ' + convL + '.</p><p><i>E</i> = (' + HS + ')(' + CS + ') ÷ (' + sLm + ' m) = ' + S(E) + ' J for one photon.</p>',
          takeaway: 'Convert nanometers to meters (1 nm = 10⁻⁹ m) before using E = hc/λ; a single visible photon has an energy near 10⁻¹⁹ J.'.replace('10⁻⁹', '10<sup>−9</sup>').replace('10⁻¹⁹', '10<sup>−19</sup>')
        }
      }

      if (mode === 'nu') {
        var Hz = ' s<sup>−1</sup>'
        wrong = [
          { text: S(c / lam) + Hz, v: c / lam, why: 'This divides by ' + sL + ', the wavelength in nanometers. The speed of light is in meters per second, so the wavelength must be ' + sLm + ' m, which makes the frequency 10<sup>9</sup> times larger.' },
          { text: S(lm / c) + Hz, v: lm / c, why: 'This divides the wavelength by the speed of light, which gives the reciprocal of the frequency. Solving <i>c</i> = λν for the frequency gives ν = <i>c</i>/λ.' },
          { text: S(c * lm) + Hz, v: c * lm, why: 'This multiplies the speed of light by the wavelength in meters. Because <i>c</i> = λν, the frequency is the speed of light divided by the wavelength.' },
          { text: S(E) + Hz, v: E, why: 'This is the energy of one photon in joules, <i>hc</i>/λ, not the frequency. The frequency is ν = <i>c</i>/λ; Planck’s constant is not needed.' },
          { text: S(c * lam) + Hz, v: c * lam, why: 'This multiplies the speed of light by ' + sL + ', the wavelength in nanometers. The wavelength must be in meters, and the speed of light must be divided by it.' },
          { text: S(nu * 1e9) + Hz, v: nu * 1e9, why: 'This applies the factor of 10<sup>9</sup> twice: once to write the wavelength as ' + sLm + ' m and again on the result. After the wavelength is in meters, <i>c</i>/λ is already in s<sup>−1</sup>.' },
          { text: S(nu / hP) + Hz, v: nu / hP, why: 'This divides <i>c</i>/λ by Planck’s constant. Planck’s constant relates frequency to energy (<i>E</i> = <i>h</i>ν); it is not needed to find a frequency from a wavelength.' }
        ]
        return {
          stem: '<p>' + (h.chance(0.5) ? 'What is the frequency of ' + kind + ' that has a wavelength of ' + sL + ' nm?' : 'A spectrometer detects ' + kind + ' with a wavelength of ' + sL + ' nm. What is the frequency of this ' + kind.split(' ')[1] + '?') + '</p>',
          correct: { text: S(nu) + Hz, v: nu, why: 'With the wavelength written as ' + sLm + ' m, ν = <i>c</i>/λ = (' + CS + ') ÷ (' + sLm + ' m) gives the frequency.' },
          wrong: apart(nu, wrong, 0.04),
          solution: '<p>Wavelength and frequency are related by <i>c</i> = λν, so ν = <i>c</i>/λ. The wavelength must be in meters to match the speed of light: ' + convL + '.</p><p>ν = (' + CS + ') ÷ (' + sLm + ' m) = ' + S(nu) + ' s<sup>−1</sup>. The meters cancel and leave “per second”.</p>',
          takeaway: 'Frequency = c/λ with the wavelength in meters; a shorter wavelength means a higher frequency.'
        }
      }

      if (mode === 'lamnu') {
        var f0 = h.roundSig(nu, 3), sF = S(f0), l2 = c / f0, nm2 = l2 * 1e9
        wrong = [
          { text: S(l2) + ' nm', v: l2, why: 'This is the wavelength in meters, <i>c</i>/ν, labeled as nanometers. Multiplying by 10<sup>9</sup> nm/m converts it to ' + h.sig(nm2, 3) + ' nm.' },
          { text: S(f0 / c) + ' nm', v: f0 / c, why: 'This divides the frequency by the speed of light, which gives the reciprocal of the wavelength in meters. Solving <i>c</i> = λν for the wavelength gives λ = <i>c</i>/ν.' },
          { text: S(c * f0) + ' nm', v: c * f0, why: 'This multiplies the speed of light by the frequency. Because <i>c</i> = λν, the wavelength is the speed of light divided by the frequency.' },
          { text: S(l2 * 1e-9) + ' nm', v: l2 * 1e-9, why: 'This converts meters to nanometers by dividing by 10<sup>9</sup>. A nanometer is smaller than a meter, so the number of nanometers is larger: multiply ' + S(l2) + ' m by 10<sup>9</sup> nm/m.' },
          { text: S(hP * f0) + ' nm', v: hP * f0, why: 'This is the energy of one photon in joules, <i>h</i>ν, not a wavelength. The wavelength comes from λ = <i>c</i>/ν; Planck’s constant is not needed.' }
        ]
        return {
          stem: '<p>Electromagnetic radiation has a frequency of ' + sF + ' s<sup>−1</sup>. What is the wavelength of this radiation in nanometers?</p>',
          correct: { text: h.sig(nm2, 3) + ' nm', v: nm2, why: 'λ = <i>c</i>/ν = (' + CS + ') ÷ (' + sF + ' s<sup>−1</sup>) = ' + S(l2) + ' m, and multiplying by 10<sup>9</sup> nm/m gives the wavelength in nanometers.' },
          wrong: apart(nm2, wrong, 0.04),
          solution: '<p>Wavelength and frequency are related by <i>c</i> = λν, so λ = <i>c</i>/ν = (' + CS + ') ÷ (' + sF + ' s<sup>−1</sup>) = ' + S(l2) + ' m.</p><p>Convert to nanometers: ' + S(l2) + ' m × (10<sup>9</sup> nm/1 m) = ' + h.sig(nm2, 3) + ' nm, which is ' + light(nm2) + '.</p>',
          takeaway: 'Wavelength = c/ν gives meters; multiply by 10⁹ to express it in nanometers.'.replace('10⁹', '10<sup>9</sup>')
        }
      }

      if (mode === 'mol') {
        var Emol = E * NA / 1000, KJ = ' kJ/mol'
        wrong = [
          { text: h.sig(E * NA, 3) + KJ, v: E * NA, why: 'This is the energy in joules per mole, labeled as kilojoules per mole. Dividing by 1000 J/kJ gives ' + h.sig(Emol, 3) + ' kJ/mol.' },
          { text: S(E / 1000) + KJ, v: E / 1000, why: 'This is the energy of a single photon, <i>hc</i>/λ, expressed in kilojoules. A mole of photons has ' + NS + ' times as much energy.' },
          { text: S(Emol * 1e-9) + KJ, v: Emol * 1e-9, why: 'This divides by ' + sL + ', the wavelength in nanometers. The speed of light is in meters per second, so the wavelength must be ' + sLm + ' m, which makes the energy 10<sup>9</sup> times larger.' },
          { text: h.sig(E * NA * 1000, 3) + KJ, v: E * NA * 1000, why: 'This multiplies the joules per mole by 1000 when converting to kilojoules. A kilojoule is the larger unit, so the number must get smaller: divide by 1000 J/kJ.' },
          { text: S(E / NA / 1000) + KJ, v: E / NA / 1000, why: 'This divides the energy of one photon by Avogadro’s number. A mole of photons is ' + NS + ' photons, so the energy of one photon must be multiplied by that number.' }
        ]
        return {
          stem: '<p>' + (h.chance(0.5) ? 'What is the energy of one mole of photons of ' + kind + ' with a wavelength of ' + sL + ' nm?' : 'A sample absorbs ' + kind + ' with a wavelength of ' + sL + ' nm. How much energy is absorbed per mole of photons?') + '</p>',
          correct: { text: h.sig(Emol, 3) + KJ, v: Emol, why: 'One photon has ' + EHC + ' = ' + S(E, 4) + ' J with λ = ' + sLm + ' m; multiplying by ' + NS + ' photons per mole and dividing by 1000 J/kJ gives the energy per mole.' },
          wrong: apart(Emol, wrong, 0.04),
          solution: '<p>Energy of one photon: ' + convL + ', so ' + EHC + ' = (' + HS + ')(' + CS + ') ÷ (' + sLm + ' m) = ' + S(E, 4) + ' J.</p><p>Energy of one mole of photons: ' + S(E, 4) + ' J × ' + NS + ' mol<sup>−1</sup> = ' + S(E * NA, 4) + ' J/mol.</p><p>Convert to kilojoules: ' + S(E * NA, 4) + ' J/mol ÷ 1000 J/kJ = ' + h.sig(Emol, 3) + ' kJ/mol.</p>',
          takeaway: 'Energy per mole of photons = (hc/λ) × Avogadro’s number, then divide by 1000 to go from joules to kilojoules.'
        }
      }

      // lam: longest wavelength that supplies a given energy per mole
      var named = h.chance(0.55), bond = h.pick(BONDS), Eb = named ? bond[1] : h.int(150, 620), Eph = Eb * 1000 / NA, lb = hP * c / Eph, nmb = lb * 1e9, NM = ' nm', sEb = d3(h, Eb)
      wrong = [
        { text: S(hP * c / (Eb * 1000) * 1e9) + NM, v: hP * c / (Eb * 1000) * 1e9, why: 'This puts the energy of a whole mole, ' + S(Eb * 1000) + ' J, into λ = <i>hc</i>/<i>E</i>. One photon supplies the energy for one ' + (named ? 'bond' : 'molecule') + ', so the energy must first be divided by ' + NS + '.' },
        { text: h.sig(nmb * 1000, 3) + NM, v: nmb * 1000, why: 'This uses ' + sEb + ' as if it were joules per mole. The energy must be converted first: ' + sEb + ' kJ/mol × 1000 J/kJ = ' + S(Eb * 1000) + ' J/mol.' },
        { text: S(lb) + NM, v: lb, why: 'This is the wavelength in meters, labeled as nanometers. Multiplying by 10<sup>9</sup> nm/m converts ' + S(lb) + ' m to ' + h.sig(nmb, 3) + ' nm.' },
        { text: h.sig(nmb * 1e6, 3) + NM, v: nmb * 1e6, why: 'This divides ' + sEb + ' kJ/mol by 1000 when converting to joules. A joule is the smaller unit, so the number must get larger: ' + sEb + ' kJ/mol × 1000 J/kJ.' },
        { text: S(Eph / (hP * c)) + NM, v: Eph / (hP * c), why: 'This divides the energy per photon by <i>hc</i>, which gives the reciprocal of the wavelength in meters. Solving ' + EHC + ' for the wavelength gives λ = <i>hc</i>/<i>E</i>.' }
      ]
      return {
        stem: '<p>' + (named ? 'The bond energy of the ' + bond[0] + ' bond is ' + sEb + ' kJ/mol. What is the longest wavelength of light whose photons have enough energy to break ' + (/^[HONFI]/.test(bond[0]) ? 'an ' : 'a ') + bond[0] + ' bond?' : 'The first step of a photochemical reaction requires ' + sEb + ' kJ per mole of molecules. If each molecule absorbs one photon, what is the longest wavelength of light that can supply this energy?') + '</p>',
        correct: { text: h.sig(nmb, 3) + NM, v: nmb, why: 'Each photon must supply ' + S(Eb * 1000) + ' J/mol ÷ (' + NS + ' mol<sup>−1</sup>) = ' + S(Eph, 4) + ' J, and λ = <i>hc</i>/<i>E</i> = ' + S(lb) + ' m, which is this wavelength in nanometers.' },
        wrong: apart(nmb, wrong, 0.04),
        solution: '<p>Find the energy needed per photon: ' + sEb + ' kJ/mol × 1000 J/kJ = ' + S(Eb * 1000) + ' J/mol, and ' + S(Eb * 1000) + ' J/mol ÷ (' + NS + ' mol<sup>−1</sup>) = ' + S(Eph, 4) + ' J.</p><p>λ = <i>hc</i>/<i>E</i> = (' + HS + ')(' + CS + ') ÷ (' + S(Eph, 4) + ' J) = ' + S(lb) + ' m = ' + h.sig(nmb, 3) + ' nm.</p><p>Photons with a longer wavelength have less energy than this, so ' + h.sig(nmb, 3) + ' nm (' + light(nmb) + ') is the longest wavelength that works.</p>',
        takeaway: 'To link a molar energy to light, convert kJ/mol to J per photon with Avogadro’s number, then use λ = hc/E.'
      }
    }
  })
  // ---- 3.13 Beer–Lambert law ----
  // Colored species with a wavelength at which each absorbs strongly and a typical molar absorptivity there (M^-1 cm^-1).
  var DYES = [
    { intro: 'potassium permanganate, KMnO<sub>4</sub>', lab: 'KMnO<sub>4</sub>', plain: 'KMnO4', nm: 525, eps: 2400, look: 'purple', max: 0.05 },
    { intro: 'copper(II) sulfate, CuSO<sub>4</sub>', lab: 'CuSO<sub>4</sub>', plain: 'CuSO4', nm: 635, eps: 2.8, look: 'blue', max: 1.0 },
    { intro: 'cobalt(II) nitrate, Co(NO<sub>3</sub>)<sub>2</sub>', lab: 'Co(NO<sub>3</sub>)<sub>2</sub>', plain: 'Co(NO3)2', nm: 510, eps: 4.9, look: 'pink', max: 2.0 },
    { intro: 'nickel(II) sulfate, NiSO<sub>4</sub>', lab: 'NiSO<sub>4</sub>', plain: 'NiSO4', nm: 395, eps: 5.1, look: 'green', max: 1.5 },
    { intro: 'the food dye Blue 1', lab: 'Blue 1', plain: 'Blue 1', nm: 630, eps: 130000, look: 'blue' },
    { intro: 'the food dye Red 40', lab: 'Red 40', plain: 'Red 40', nm: 504, eps: 25000, look: 'red' },
    { intro: 'the food dye Yellow 5', lab: 'Yellow 5', plain: 'Yellow 5', nm: 427, eps: 27000, look: 'yellow' },
    { intro: 'the dye crystal violet', lab: 'crystal violet', plain: 'crystal violet', nm: 590, eps: 87000, look: 'violet' },
    { intro: 'the complex ion FeSCN<sup>2+</sup>', lab: 'FeSCN<sup>2+</sup>', plain: 'FeSCN2+', nm: 447, eps: 4700, look: 'orange-red' }
  ]
  var NICE = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8]
  // [volume of sample, final volume] in mL for a dilution before the absorbance is measured
  var DILS = [[5, 25], [10, 50], [10, 100], [25, 100], [20, 50], [10, 25], [5, 50], [25, 50], [20, 100], [15, 60], [25, 250]]
  // [volume of solution, volume of water added] in mL
  var MIXES = [[25, 25], [10, 30], [20, 30], [25, 75], [10, 40], [30, 20], [15, 45], [40, 10], [20, 60], [10, 10], [15, 10], [20, 80], [30, 10]]
  function plainTxt(s) { return String(s).replace(/ × 10<sup>(.*?)<\/sup>/g, ' times 10 to the $1').replace(/<[^>]+>/g, '') }

  define({
    id: 'u3-beer', topic: '3.13', skill: 'data', difficulty: 2, title: 'Beer–Lambert law: concentration from a standard or a calibration table (with dilution), effect of path length and dilution, molar absorptivity',
    make: function (h) {
      var mode = h.pick(['std', 'std', 'table', 'table', 'table', 'effect', 'effect', 'eps', 'ceps']), sp = h.pick(DYES)
      var k = sp.eps * h.step(0.94, 1.06, 0.01), X = sp.lab, U = ' M', UE = ' M<sup>−1</sup>·cm<sup>−1</sup>', LAW = '<i>A</i> = ε<i>bc</i>'
      var cmax = sp.max || 1   // keeps every concentration below the solubility of the salt
      var strong = sp.eps > 100, aLook = (/^o/.test(sp.look) ? 'An ' : 'A ') + sp.look
      /** A concentration or molar absorptivity with three significant figures; scientific notation for very small or large values. */
      function bn(x, nd) {
        var s = x < 0.001 || x >= 1000 ? h.sig(x, nd || 3, 'sci') : h.sig(x, nd || 3, 'plain')
        return /^\d\d0$/.test(s) ? s + '.' : s
      }
      /** The concentration of the diluted solution as printed in the solution: one or two more figures when (printed value) × (dilution factor) would not reproduce the key. */
      function bnD(cdv, DF, keyv) {
        for (var nd = 3; nd < 6; nd++) if (h.sig(h.roundSig(cdv, nd) * DF, 3) === h.sig(keyv, 3)) return bn(cdv, nd)
        return bn(cdv)
      }
      function ab(x) { return h.fix(x, 3) }
      function vol(x) { return d3(h, x) }
      function r3(x) { return Math.round(x * 1000) / 1000 }
      function nice(x) {
        var e = Math.floor(Math.log10(x)), m = x / Math.pow(10, e), best = NICE[0]
        NICE.forEach(function (v) { if (Math.abs(v - m) < Math.abs(best - m)) best = v })
        return h.roundSig(best * Math.pow(10, e), 3)
      }
      /** A dilution carried out before the measurement: wording, factor and the mistakes that belong to it. */
      function dilution() {
        var d = h.pick(DILS), Vs = d[0], Vt = d[1], Vw = Vt - Vs, DF = Vt / Vs, water = h.chance(0.5), sDF = h.clean(DF)
        return {
          DF: DF, sDF: sDF, water: water, Vs: Vs, Vt: Vt, Vw: Vw,
          how: water ? vol(Vs) + ' mL of the sample is mixed with ' + vol(Vw) + ' mL of distilled water' : 'a ' + vol(Vs) + ' mL portion of the sample is diluted with distilled water to a total volume of ' + vol(Vt) + ' mL',
          line: (water ? 'The total volume after mixing is ' + vol(Vs) + ' mL + ' + vol(Vw) + ' mL = ' + vol(Vt) + ' mL, so the' : 'The') + ' sample was diluted by a factor of ' + vol(Vt) + ' mL ÷ ' + vol(Vs) + ' mL = ' + sDF,
          wrongs: function (cd) {
            var w = [
              { must: true, text: bn(cd) + U, v: cd, why: 'This is the concentration of the diluted solution that was placed in the cuvette. The original sample is ' + sDF + ' times as concentrated, because ' + vol(Vs) + ' mL of it was diluted to ' + vol(Vt) + ' mL.' },
              { text: bn(cd / DF) + U, v: cd / DF, why: 'This divides the concentration of the diluted solution, ' + bn(cd) + ' M, by the dilution factor of ' + sDF + '. Dilution lowers the concentration, so the original sample is more concentrated than the diluted solution, not less.' },
              { text: bn(cd * DF * DF) + U, v: cd * DF * DF, why: 'This applies the dilution factor of ' + sDF + ' twice. The diluted solution is ' + bn(cd) + ' M, and a single multiplication by ' + vol(Vt) + ' mL ÷ ' + vol(Vs) + ' mL gives the concentration of the original sample.' }
            ]
            if (water) w.push({ text: bn(cd * Vw / Vs) + U, v: cd * Vw / Vs, why: 'This uses ' + vol(Vw) + ' mL ÷ ' + vol(Vs) + ' mL = ' + h.clean(h.roundSig(Vw / Vs, 3)) + ' as the dilution factor. The final volume is ' + vol(Vs) + ' mL + ' + vol(Vw) + ' mL = ' + vol(Vt) + ' mL, so the factor is ' + vol(Vt) + ' ÷ ' + vol(Vs) + ' = ' + sDF + '.' })
            return w
          }
        }
      }
      var As, Au, cs, cu, cd, dil, wrong, r, key, pool

      if (mode === 'std') {
        cs = h.roundSig(h.step(0.30, 0.90, 0.01) / k, 2); As = r3(k * cs)
        r = h.pick([0.3, 0.35, 0.4, 0.45, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 1.15, 1.2, 1.25, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8]); Au = r3(As * r)
        if (As < 0.2 || As > 1.0 || Au < 0.08 || Au > 1.3) return null
        dil = h.chance(0.4) ? dilution() : null
        cd = cs * Au / As; key = dil ? cd * dil.DF : cd
        if (dil && key < 1.1 * cs) return null   // the stem calls the original sample more concentrated than the standard
        if (key > cmax) return null
        var bigger = Au > As
        if (dil) {
          wrong = dil.wrongs(cd).concat([
            { text: bn(cs * As / Au * dil.DF) + U, v: cs * As / Au * dil.DF, why: 'This multiplies the standard’s concentration by ' + ab(As) + '/' + ab(Au) + ', the absorbance ratio upside down, before applying the dilution factor. The diluted solution has the ' + (bigger ? 'larger' : 'smaller') + ' absorbance, so it is ' + (bigger ? 'more' : 'less') + ' concentrated than the standard: use ' + ab(Au) + '/' + ab(As) + '.' }
          ])
        } else {
          wrong = [
            { text: bn(cs * As / Au) + U, v: cs * As / Au, why: 'This multiplies the standard’s concentration by ' + ab(As) + '/' + ab(Au) + ', the absorbance ratio upside down. The second solution has the ' + (bigger ? 'larger' : 'smaller') + ' absorbance, so it must be ' + (bigger ? 'more' : 'less') + ' concentrated than the standard: use ' + ab(Au) + '/' + ab(As) + '.' },
            { text: bn(cs * Math.abs(As - Au) / As) + U, v: cs * Math.abs(As - Au) / As, why: 'This uses the difference between the two absorbances, ' + ab(Math.abs(As - Au)) + ', in place of the absorbance of the second solution. The result is how far the two concentrations are apart, not the concentration of the second solution.' },
            { text: bn(cs * Au) + U, v: cs * Au, why: 'This multiplies the standard’s concentration by ' + ab(Au) + ', the absorbance of the second solution, without dividing by the standard’s absorbance, ' + ab(As) + '. Concentration scales with the ratio of the two absorbances.' },
            { text: bn(cs / As) + U, v: cs / As, why: 'This is ' + bn(cs) + ' M ÷ ' + ab(As) + ', the concentration that would give an absorbance of 1.000. It still has to be multiplied by ' + ab(Au) + ', the absorbance of the second solution.' },
            { text: bn(cs * (As + Au) / As) + U, v: cs * (As + Au) / As, why: 'This uses the sum of the two absorbances, ' + ab(As + Au) + ', in the ratio, which gives the two concentrations added together. Only the absorbance of the second solution, ' + ab(Au) + ', belongs in the numerator.' }
          ]
        }
        pool = apart(key, wrong, 0.05)
        if (pool.length < 3) return null
        return {
          stem: '<p>A standard solution that is ' + bn(cs) + ' M in ' + (sp.intro.indexOf(',') > 0 ? sp.intro + ',' : sp.intro) + ' has an absorbance of ' + ab(As) + ' at ' + sp.nm + ' nm. ' +
            (dil ? 'To analyze a more concentrated ' + X + ' solution, ' + dil.how + '. The diluted solution has an absorbance of ' + ab(Au) + ' at ' + sp.nm + ' nm in the same cuvette. What is the concentration of ' + X + ' in the original sample?'
              : 'A second solution of ' + X + ' has an absorbance of ' + ab(Au) + ' when measured at the same wavelength in the same cuvette. What is the concentration of ' + X + ' in the second solution?') + '</p>',
          correct: { text: bn(key) + U, v: key, why: 'Absorbance is directly proportional to concentration, so the ' + (dil ? 'diluted' : 'second') + ' solution is (' + bn(cs) + ' M)(' + ab(Au) + '/' + ab(As) + ')' + (dil ? ' = ' + bnD(cd, dil.DF, key) + ' M, and the original sample is ' + dil.sDF + ' times as concentrated.' : ', which is this value.') },
          wrong: pool,
          solution: '<p>With the same species, wavelength and cuvette, ε and <i>b</i> in ' + LAW + ' are constant, so absorbance is directly proportional to concentration: <i>c</i><sub>2</sub>/<i>c</i><sub>1</sub> = <i>A</i><sub>2</sub>/<i>A</i><sub>1</sub>.</p>' +
            '<p><i>c</i> = (' + bn(cs) + ' M)(' + ab(Au) + ' ÷ ' + ab(As) + ') = ' + (dil ? bnD(cd, dil.DF, key) : bn(cd)) + ' M' + (dil ? ' for the diluted solution.</p><p>' + dil.line + '. Original concentration = (' + bnD(cd, dil.DF, key) + ' M)(' + dil.sDF + ') = ' + bn(key) + ' M.</p>' : '.</p>'),
          takeaway: dil ? 'The absorbance gives the concentration of the solution in the cuvette; multiply by the dilution factor to get back to the original sample.'
            : 'At a fixed wavelength and path length, absorbance is directly proportional to concentration, so concentrations are in the same ratio as absorbances.'
        }
      }

      if (mode === 'table') {
        var c1 = nice(h.step(0.090, 0.270, 0.002) / k), a1 = r3(k * c1), n = a1 <= 0.2 && h.chance(0.5) ? 5 : 4, i, rows = [], cc = [], aa = []
        if (a1 < 0.07 || a1 > 0.3) return null
        for (i = 1; i <= n; i++) { cc.push(c1 * i); aa.push(r3(a1 * i)); rows.push([String(i), bn(c1 * i), ab(r3(a1 * i))]) }
        var lo = h.int(1, n - 1), hi = lo + 1
        r = lo + h.pick([0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85]); Au = r3(a1 * r)
        dil = h.chance(0.5) ? dilution() : null
        cd = c1 * Au / a1; key = dil ? cd * dil.DF : cd
        if (dil && key < 1.1 * c1 * n) return null   // "too concentrated to measure directly": beyond the most concentrated standard
        if (key > cmax) return null
        var cLo = cc[lo - 1], cHi = cc[hi - 1], aLo = aa[lo - 1], aHi = aa[hi - 1], nWord = n === 4 ? 'four' : 'five'
        var table = { type: 'table',
          alt: 'Table of concentration and absorbance for ' + nWord + ' standard solutions of ' + sp.plain + '. ' + rows.map(function (x) { return 'Solution ' + x[0] + ': ' + plainTxt(x[1]) + ' M, absorbance ' + x[2] + '.' }).join(' '),
          headers: ['Standard solution', '[' + X + '] (M)', 'Absorbance at ' + sp.nm + ' nm'], rows: rows }
        if (dil) {
          wrong = dil.wrongs(cd).concat([
            { text: bn(cLo * dil.DF) + U, v: cLo * dil.DF, why: 'This multiplies the concentration of standard solution ' + lo + ' by the dilution factor. The diluted solution absorbs more (' + ab(Au) + ') than solution ' + lo + ' (' + ab(aLo) + '), so it is more concentrated than ' + bn(cLo) + ' M.' },
            { text: bn(cHi * dil.DF) + U, v: cHi * dil.DF, why: 'This multiplies the concentration of standard solution ' + hi + ' by the dilution factor. The diluted solution absorbs less (' + ab(Au) + ') than solution ' + hi + ' (' + ab(aHi) + '), so it is less concentrated than ' + bn(cHi) + ' M.' }
          ])
        } else {
          wrong = [
            { text: bn(cLo) + U, v: cLo, why: 'This is the concentration of standard solution ' + lo + ', whose absorbance is ' + ab(aLo) + '. The unknown absorbs more, ' + ab(Au) + ', so its concentration is larger in the same proportion.' },
            { text: bn(cHi) + U, v: cHi, why: 'This is the concentration of standard solution ' + hi + ', whose absorbance is ' + ab(aHi) + '. The unknown absorbs less, ' + ab(Au) + ', so its concentration is smaller in the same proportion.' },
            { text: bn((cLo + cHi) / 2) + U, v: (cLo + cHi) / 2, why: 'This is the average of the concentrations of standard solutions ' + lo + ' and ' + hi + '. The unknown’s absorbance, ' + ab(Au) + ', is not halfway between ' + ab(aLo) + ' and ' + ab(aHi) + ', so its concentration is not halfway either.' },
            { text: bn(cLo * aLo / Au) + U, v: cLo * aLo / Au, why: 'This multiplies the concentration of standard solution ' + lo + ' by ' + ab(aLo) + '/' + ab(Au) + ', the absorbance ratio upside down. A larger absorbance means a larger concentration, so the ratio must be ' + ab(Au) + '/' + ab(aLo) + '.' },
            { text: bn(cHi * aHi / Au) + U, v: cHi * aHi / Au, why: 'This multiplies the concentration of standard solution ' + hi + ' by ' + ab(aHi) + '/' + ab(Au) + ', the absorbance ratio upside down. A smaller absorbance means a smaller concentration, so the ratio must be ' + ab(Au) + '/' + ab(aHi) + '.' },
            { text: bn(c1 / a1) + U, v: c1 / a1, why: 'This is ' + bn(c1) + ' M ÷ ' + ab(a1) + ', the concentration that would give an absorbance of 1.000. It still has to be multiplied by the unknown’s absorbance, ' + ab(Au) + '.' }
          ]
        }
        pool = apart(key, wrong, 0.04)
        if (pool.length < 3) return null
        return {
          stem: '<p>' + h.pick([
            'A student prepares ' + nWord + ' standard solutions of ' + sp.intro + ' and measures the absorbance of each at ' + sp.nm + ' nm in the same cuvette. The results are shown in the table below.',
            'To build a calibration for ' + sp.intro + ', a student measures the absorbance of ' + nWord + ' solutions of known concentration at ' + sp.nm + ' nm, using the same cuvette each time. The data are shown in the table below.',
            'The table below shows the absorbance at ' + sp.nm + ' nm of ' + nWord + ' standard solutions of ' + sp.intro + '. All measurements were made in the same cuvette.'
          ]) + '</p>',
          figures: [table],
          ask: dil ? '<p>' + aLook + ' sample that contains ' + X + ' is too concentrated to measure directly, so ' + dil.how + '. The diluted solution has an absorbance of ' + ab(Au) + ' under the same conditions. What is the concentration of ' + X + ' in the original sample?</p>'
            : '<p>' + aLook + ' solution that contains an unknown concentration of ' + X + ' has an absorbance of ' + ab(Au) + ' under the same conditions. What is the concentration of ' + X + ' in this solution?</p>',
          correct: { text: bn(key) + U, v: key, why: 'The table shows that absorbance is directly proportional to concentration, so ' + (dil ? 'the diluted solution is (' + bn(cLo) + ' M)(' + ab(Au) + '/' + ab(aLo) + ') = ' + bnD(cd, dil.DF, key) + ' M, and the original sample is ' + dil.sDF + ' times as concentrated.' : 'the concentration is (' + bn(cLo) + ' M)(' + ab(Au) + '/' + ab(aLo) + '), which is this value.') },
          wrong: pool,
          solution: '<p>In the table, the absorbance rises by ' + ab(a1) + ' for every ' + bn(c1) + ' M, and the ratio <i>A</i>/<i>c</i> is the same for every standard. Absorbance is therefore directly proportional to concentration (' + LAW + ').</p>' +
            '<p>Compare the ' + (dil ? 'diluted solution' : 'unknown') + ' with any standard, for example solution ' + lo + ': <i>c</i> = (' + bn(cLo) + ' M)(' + ab(Au) + ' ÷ ' + ab(aLo) + ') = ' + (dil ? bnD(cd, dil.DF, key) : bn(cd)) + ' M' + (dil ? '.</p><p>' + dil.line + '. Original concentration = (' + bnD(cd, dil.DF, key) + ' M)(' + dil.sDF + ') = ' + bn(key) + ' M.</p>' : ', which lies between the concentrations of solutions ' + lo + ' and ' + hi + ', as it should.</p>'),
          takeaway: dil ? 'A calibration gives the concentration of the solution actually measured; multiply by the dilution factor to find the concentration of the original sample.'
            : 'When a calibration line passes through the origin, an unknown concentration is found from the ratio of its absorbance to that of any standard.'
        }
      }

      if (mode === 'effect') {
        var A1 = h.step(0.20, 0.90, 0.01), both = h.chance(0.65), fb = both ? h.pick([2, 2, 0.5]) : 1, mx = h.pick(MIXES), Vs = mx[0], Vw = mx[1], Vt = Vs + Vw, fc = Vs / Vt
        var b2 = fb === 2 ? '2.00' : '0.500', A2 = A1 * fb * fc, sFc = vol(Vs) + ' mL ÷ ' + vol(Vt) + ' mL', nFc = h.sig(fc, 3), longer = fb === 2
        if (A2 < 0.03 || A2 > 1.6) return null
        wrong = [
          Vs === Vw ? null : { text: ab(A1 * fb * Vs / Vw), v: A1 * fb * Vs / Vw, why: 'This multiplies by ' + vol(Vs) + '/' + vol(Vw) + ', the volume of solution divided by the volume of water added. The concentration falls by the factor ' + vol(Vs) + '/' + vol(Vt) + ', the original volume divided by the total volume.' },
          { text: ab(A1 * fb / fc), v: A1 * fb / fc, why: 'This multiplies by ' + vol(Vt) + '/' + vol(Vs) + ', as if adding water raised the concentration. Dilution lowers the concentration to ' + vol(Vs) + '/' + vol(Vt) + ' of its original value, and the absorbance falls with it.' }
        ]
        wrong.push({ text: ab(A1 * fb * fc * fc), v: A1 * fb * fc * fc, why: 'This applies the dilution factor, ' + sFc + ' = ' + nFc + ', twice. Mixing with water lowers the concentration to ' + nFc + ' of its original value only once, and the absorbance falls by that same single factor.' })
        if (both) {
          wrong.push({ text: ab(A1 * fb * Vw / Vt), v: A1 * fb * Vw / Vt, why: 'This uses ' + vol(Vw) + '/' + vol(Vt) + ', the fraction of the mixture that is added water, as the dilution factor. The absorbing species comes from the original solution, so the concentration falls to ' + vol(Vs) + '/' + vol(Vt) + ' of its original value.' })
          wrong.push({ text: ab(A1 * fc), v: A1 * fc, why: 'This accounts for the dilution only. The light also passes through ' + (longer ? 'twice' : 'half') + ' as much solution in the ' + b2 + ' cm cuvette, which ' + (longer ? 'doubles' : 'halves') + ' the absorbance.' })
          wrong.push({ text: ab(A1 * fb), v: A1 * fb, why: 'This accounts for the change in path length only. Mixing ' + vol(Vs) + ' mL of solution with ' + vol(Vw) + ' mL of water also lowers the concentration to ' + vol(Vs) + '/' + vol(Vt) + ' of its original value.' })
          wrong.push({ text: ab(A1 * fc / fb), v: A1 * fc / fb, why: 'This ' + (longer ? 'halves' : 'doubles') + ' the absorbance for the ' + b2 + ' cm cuvette. Absorbance is directly proportional to path length, so a path that is ' + (longer ? 'twice' : 'half') + ' as long ' + (longer ? 'doubles' : 'halves') + ' the absorbance.' })
          wrong.push({ text: ab(A1), v: A1, why: 'This assumes that the two changes cancel exactly. The path length changes by a factor of ' + h.clean(fb) + ' and the concentration by a factor of ' + nFc + ', and the product of these factors is not 1.' })
        } else {
          wrong.push({ text: ab(A1), v: A1, why: 'This leaves the absorbance unchanged. Adding water lowers the concentration of the absorbing species, so less light is absorbed along the same path.' })
          wrong.push({ text: ab(A1 * Vw / Vt), v: A1 * Vw / Vt, why: 'This multiplies by ' + vol(Vw) + '/' + vol(Vt) + ', the fraction of the mixture that is added water. The fraction that is original solution is ' + vol(Vs) + '/' + vol(Vt) + '.' })
          wrong.push({ text: ab(A1 - A1 * fc), v: A1 - A1 * fc, why: 'This subtracts the new absorbance from the original one. The question asks for the absorbance of the mixture itself, which is ' + vol(Vs) + '/' + vol(Vt) + ' of the original value.' })
        }
        pool = apart(A2, wrong.filter(function (w) { return w && w.v <= 3 }), 0.06)
        if (pool.length < 3) return null
        return {
          stem: '<p>' + aLook + ' solution of ' + sp.intro + (sp.intro.indexOf(',') > 0 ? ',' : '') + ' has an absorbance of ' + ab(A1) + ' at ' + sp.nm + ' nm in a cuvette with a path length of 1.00 cm. A student mixes ' + vol(Vs) + ' mL of this solution with ' + vol(Vw) + ' mL of distilled water and measures the absorbance of the mixture at the same wavelength in a cuvette with a path length of ' + (both ? b2 : '1.00') + ' cm. Assuming that the Beer–Lambert law is obeyed, what absorbance is expected for the mixture?</p>',
          correct: { text: ab(A2), v: A2, why: 'The concentration falls to ' + sFc + ' = ' + nFc + ' of its original value' + (both ? ' and the path length changes by a factor of ' + h.clean(fb) + ', so the absorbance is ' + ab(A1) + ' × ' + nFc + ' × ' + h.clean(fb) + '.' : ' while ε and the path length stay the same, so the absorbance is ' + ab(A1) + ' × ' + nFc + '.') },
          wrong: pool,
          solution: '<p>In ' + LAW + ', the molar absorptivity ε is fixed by the species and the wavelength, so the absorbance changes in proportion to the path length <i>b</i> and the concentration <i>c</i>.</p>' +
            '<p>Concentration: the total volume is ' + vol(Vs) + ' mL + ' + vol(Vw) + ' mL = ' + vol(Vt) + ' mL, so <i>c</i> is multiplied by ' + sFc + ' = ' + nFc + '. ' +
            (both ? 'Path length: ' + b2 + ' cm ÷ 1.00 cm = ' + h.clean(fb) + '.</p><p><i>A</i> = ' + ab(A1) + ' × ' + nFc + ' × ' + h.clean(fb) + ' = ' + ab(A2) + '.</p>' : 'The path length is unchanged.</p><p><i>A</i> = ' + ab(A1) + ' × ' + nFc + ' = ' + ab(A2) + '.</p>'),
          takeaway: 'Absorbance is directly proportional to both path length and concentration, so multiply the original absorbance by the factor for each change.'
        }
      }

      // molar absorptivity from A, b and c, or concentration from A, b and a given molar absorptivity
      // Path lengths: with b > 1 cm the natural slips in ε = A/(bc) (leaving out b, multiplying by b) give larger values and the
      // others smaller ones; with b < 1 cm the same holds for c = A/(εb) the other way round. Each mode uses the path lengths
      // that put mistakes on both sides of the key.
      var b = mode === 'eps' ? h.pick([2, 2, 5]) : 0.5, sb = b === 0.5 ? '0.500' : h.fix(b, 2), A, c, e, sA, sc, se
      if (mode === 'eps') {
        c = h.roundSig(h.step(0.20, 1.10, 0.01) / (k * b), 2); A = r3(k * b * c); e = A / (b * c)
        if (A < 0.15 || A > 1.3) return null
        sA = ab(A); sc = bn(c)
        var en = function (x) { return bn(x) }
        wrong = [
          { text: en(A / c) + UE, v: A / c, why: 'This divides the absorbance by the concentration only, as if the path length were 1.00 cm. The light passes through ' + sb + ' cm of solution, so ε = <i>A</i>/(<i>bc</i>).' },
          { text: en(A * b / c) + UE, v: A * b / c, why: 'This multiplies by the path length, ' + sb + ' cm, instead of dividing by it. Solving ' + LAW + ' for ε puts both <i>b</i> and <i>c</i> in the denominator.' },
          { text: en(b * c / A) + UE, v: b * c / A, why: 'This is <i>bc</i>/<i>A</i>, the reciprocal of the molar absorptivity. Solving ' + LAW + ' for ε gives ε = <i>A</i>/(<i>bc</i>).' },
          { text: en(A * b * c) + UE, v: A * b * c, why: 'This multiplies the absorbance by the path length and the concentration. The absorbance already equals ε<i>bc</i>, so it must be divided by <i>b</i> and by <i>c</i> to isolate ε.' },
          { text: en(A / b) + UE, v: A / b, why: 'This divides the absorbance by the path length but leaves out the concentration, ' + sc + ' M. The molar absorptivity is the absorbance per centimeter and per mole per liter.' }
        ]
        // for a strongly absorbing dye the reciprocal and the product are many powers of ten away from any real molar absorptivity: keep one of them
        if (strong) wrong = wrong.slice(0, 2).concat(h.pick(wrong.slice(2, 4)), wrong[4])
        if (c > cmax) return null
        pool = apart(e, wrong, 0.05)
        if (pool.length < 3) return null
        return {
          stem: '<p>' + art(sc) + sc + ' M solution of ' + sp.intro + (sp.intro.indexOf(',') > 0 ? ',' : '') + ' has an absorbance of ' + sA + ' at ' + sp.nm + ' nm when measured in a cuvette with a path length of ' + sb + ' cm. What is the molar absorptivity of ' + X + ' at this wavelength?</p>',
          correct: { text: en(e) + UE, v: e, why: 'Solving ' + LAW + ' for the molar absorptivity gives ε = <i>A</i>/(<i>bc</i>) = ' + sA + ' ÷ [(' + sb + ' cm)(' + sc + ' M)].' },
          wrong: pool,
          solution: '<p>The Beer–Lambert law is ' + LAW + ', where <i>b</i> is the path length and <i>c</i> the molar concentration. Solve for ε:</p>' +
            '<p>ε = <i>A</i>/(<i>bc</i>) = ' + sA + ' ÷ [(' + sb + ' cm)(' + sc + ' M)] = ' + en(e) + ' M<sup>−1</sup>·cm<sup>−1</sup>.</p><p>Absorbance has no unit, so ε has the units that cancel centimeters and molarity.</p>',
          takeaway: 'Molar absorptivity is ε = A/(bc); divide the absorbance by both the path length and the molar concentration.'
        }
      }
      e = h.roundSig(k, 2); A = h.step(0.15, 1.20, 0.005); c = A / (e * b); sA = ab(A); se = bn(e)
      wrong = [
        { text: bn(A / e) + U, v: A / e, why: 'This divides the absorbance by the molar absorptivity only, as if the path length were 1.00 cm. The light passes through ' + sb + ' cm of solution, so <i>c</i> = <i>A</i>/(ε<i>b</i>).' },
        { text: bn(A * b / e) + U, v: A * b / e, why: 'This multiplies by the path length, ' + sb + ' cm, instead of dividing by it. Solving ' + LAW + ' for <i>c</i> puts both ε and <i>b</i> in the denominator.' },
        { text: bn(e * b / A) + U, v: e * b / A, why: 'This is ε<i>b</i>/<i>A</i>, the reciprocal of the concentration. Solving ' + LAW + ' for <i>c</i> gives <i>c</i> = <i>A</i>/(ε<i>b</i>).' },
        { text: bn(A * e * b) + U, v: A * e * b, why: 'This multiplies the absorbance by the molar absorptivity and the path length. The absorbance already equals ε<i>bc</i>, so it must be divided by ε and by <i>b</i> to isolate <i>c</i>.' },
        { text: bn(A / b) + U, v: A / b, why: 'This divides the absorbance by the path length but leaves out the molar absorptivity, ' + se + ' M<sup>−1</sup>·cm<sup>−1</sup>. Absorbance per centimeter is not a concentration.' }
      ]
      if (strong) wrong = wrong.slice(0, 2).concat(h.pick(wrong.slice(2, 4)), wrong[4])
      if (c > cmax) return null
      pool = apart(c, wrong, 0.05)
      if (pool.length < 3) return null
      return {
        stem: '<p>At ' + sp.nm + ' nm, the molar absorptivity of ' + sp.intro + (sp.intro.indexOf(',') > 0 ? ',' : '') + ' is ' + se + ' M<sup>−1</sup>·cm<sup>−1</sup>. ' + aLook + ' solution of ' + X + ' has an absorbance of ' + sA + ' at this wavelength when measured in a cuvette with a path length of ' + sb + ' cm. What is the concentration of ' + X + ' in the solution?</p>',
        correct: { text: bn(c) + U, v: c, why: 'Solving ' + LAW + ' for the concentration gives <i>c</i> = <i>A</i>/(ε<i>b</i>) = ' + sA + ' ÷ [(' + se + ' M<sup>−1</sup>·cm<sup>−1</sup>)(' + sb + ' cm)].' },
        wrong: pool,
        solution: '<p>The Beer–Lambert law is ' + LAW + ', where ε is the molar absorptivity, <i>b</i> the path length and <i>c</i> the molar concentration. Solve for <i>c</i>:</p>' +
          '<p><i>c</i> = <i>A</i>/(ε<i>b</i>) = ' + sA + ' ÷ [(' + se + ' M<sup>−1</sup>·cm<sup>−1</sup>)(' + sb + ' cm)] = ' + bn(c) + ' M.</p><p>The centimeters cancel, and dividing by M<sup>−1</sup> leaves a concentration in mol/L.</p>',
        takeaway: 'To find a concentration from an absorbance, divide by both the molar absorptivity and the path length: c = A/(εb).'
      }
    }
  })
  // ---- 3.4 proportional reasoning for a fixed amount of gas ----
  // Celsius pairs for which both the kelvin ratio and the (wrong) Celsius ratio are simple fractions.
  var CPAIRS = [[273, 546], [91, 273], [39, 195], [21, 168], [91, 455], [273, 819], [39, 351], [91, 819], [39, 117], [91, 182]]
  var KPAIRS = [[300, 600], [200, 600], [250, 500], [300, 450], [200, 800], [300, 900], [400, 600], [200, 300], [150, 600], [250, 750], [400, 800], [200, 500]]
  var CHANGES = [
    { p: 2, q: 1, d: 'doubled' }, { p: 3, q: 1, d: 'tripled' }, { p: 4, q: 1, d: 'increased to four times its original value' },
    { p: 1, q: 2, d: 'reduced to one-half of its original value' }, { p: 1, q: 3, d: 'reduced to one-third of its original value' }, { p: 1, q: 4, d: 'reduced to one-fourth of its original value' },
    { p: 3, q: 2, d: 'increased to 1.5 times its original value' }, { p: 2, q: 3, d: 'reduced to two-thirds of its original value' }
  ]
  var SAMPLES = ['helium gas', 'neon gas', 'argon gas', 'nitrogen gas', 'an ideal gas']
  function gcd(a, b) { return b ? gcd(b, a % b) : a }
  /** A factor kept as a reduced fraction p/q. */
  function fr(p, q) { var g = gcd(p, q); return { p: p / g, q: q / g, v: p / q } }
  function mul(a, b) { return fr(a.p * b.p, a.q * b.q) }
  function inv(a) { return fr(a.q, a.p) }
  function fs(a) { return a.q === 1 ? String(a.p) : a.p + '/' + a.q }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1) }

  define({
    id: 'u3-gas-change', topic: '3.4', skill: 'concept', difficulty: 1, title: 'Fixed amount of gas with two variables changed: proportional reasoning for P, V or T (kelvin ratios, not Celsius)',
    make: function (h) {
      var mode = h.pick(['P', 'P', 'V', 'V', 'T']), gas = h.pick(SAMPLES), pool
      var PVT = '<i>PV</i>/<i>T</i>'

      if (mode === 'T') {
        var tc = h.pick([27, 77, 127, 177, 227, 327]), TK = tc + 273, a = h.pick(CHANGES), b = h.pick(CHANGES), fP = fr(a.p, a.q), fV = fr(b.p, b.q), fPV = mul(fP, fV)
        var TK2 = TK * fPV.v, tc2
        if (fPV.v === 1 || Math.abs(TK2 - Math.round(TK2)) > 1e-9 || TK2 < 120 || TK2 > 1500) return null
        TK2 = Math.round(TK2); tc2 = TK2 - 273
        var dC = function (x) { x = Math.round(x); return (x < 0 ? '−' : '') + Math.abs(x) + '°C' }
        var kOf = function (x) { return h.clean(h.roundSig(x, 4)) + ' K' }
        var W = function (K, why, must) { return { text: dC(K - 273), v: Math.round(K - 273), why: why, must: must } }
        pool = [
          { must: true, text: dC(tc * fPV.v), v: Math.round(tc * fPV.v), why: 'This multiplies the Celsius temperature, ' + tc + '°C, by ' + fs(fPV) + '. Proportional reasoning with gases requires the kelvin temperature: ' + TK + ' K × ' + fs(fPV) + ' = ' + TK2 + ' K.' },
          { text: dC(TK2), v: TK2, why: 'This is the final temperature in kelvins, ' + TK2 + ' K, labeled as degrees Celsius. Subtracting 273 gives ' + dC(tc2) + '.' },
          W(TK * fP.v, 'This accounts only for the pressure change: ' + TK + ' K × ' + fs(fP) + ' = ' + kOf(TK * fP.v) + '. The volume also changes by a factor of ' + fs(fV) + ', and the kelvin temperature is proportional to the product <i>PV</i>.'),
          W(TK * fV.v, 'This accounts only for the volume change: ' + TK + ' K × ' + fs(fV) + ' = ' + kOf(TK * fV.v) + '. The pressure also changes by a factor of ' + fs(fP) + ', and the kelvin temperature is proportional to the product <i>PV</i>.'),
          W(TK * fP.v / fV.v, 'This divides by the volume factor, ' + fs(fV) + ', instead of multiplying by it. The kelvin temperature is directly proportional to both pressure and volume: ' + TK + ' K × ' + fs(fP) + ' × ' + fs(fV) + ' = ' + TK2 + ' K.'),
          W(TK * fV.v / fP.v, 'This divides by the pressure factor, ' + fs(fP) + ', instead of multiplying by it. The kelvin temperature is directly proportional to both pressure and volume: ' + TK + ' K × ' + fs(fP) + ' × ' + fs(fV) + ' = ' + TK2 + ' K.'),
          W(TK / fPV.v, 'This divides the kelvin temperature by ' + fs(fPV) + ' instead of multiplying, which gives ' + kOf(TK / fPV.v) + '. The temperature is directly, not inversely, proportional to the product <i>PV</i>.')
        ]
        pool = apartAbs(tc2, pool, 8, -273)
        if (pool.length < 3) return null
        return {
          stem: '<p>A sample of ' + gas + ' in a cylinder with a movable piston is at ' + tc + '°C. The conditions are then changed so that the pressure of the gas is ' + a.d + ' and its volume is ' + b.d + '. No gas enters or leaves the cylinder. What is the final temperature of the gas?</p>',
          correct: { text: dC(tc2), v: tc2, why: 'The kelvin temperature is proportional to <i>PV</i>, so ' + TK + ' K × ' + fs(fP) + ' × ' + fs(fV) + ' = ' + TK2 + ' K, which is ' + TK2 + ' − 273 = ' + dC(tc2) + '.' },
          wrong: pool,
          solution: '<p>For a fixed amount of gas, ' + PVT + ' is constant, so the kelvin temperature is directly proportional to the product <i>PV</i>.</p>' +
            '<p>Initial temperature: ' + tc + '°C + 273 = ' + TK + ' K. The pressure changes by a factor of ' + fs(fP) + ' and the volume by a factor of ' + fs(fV) + ', so <i>T</i><sub>2</sub> = ' + TK + ' K × ' + fs(fP) + ' × ' + fs(fV) + ' = ' + TK2 + ' K.</p>' +
            '<p>In degrees Celsius: ' + TK2 + ' − 273 = ' + dC(tc2) + '.</p>',
          takeaway: 'Convert to kelvins before using any gas-law proportion, then convert back to degrees Celsius if the question asks for it.'
        }
      }

      var askP = mode === 'P', celsius = h.chance(0.6), pair = h.pick(celsius ? CPAIRS : KPAIRS), up = h.chance(0.6), numeric = h.chance(0.5)
      var t1 = up ? pair[0] : pair[1], t2 = up ? pair[1] : pair[0], T1 = celsius ? t1 + 273 : t1, T2 = celsius ? t2 + 273 : t2
      var s1 = celsius ? t1 + '°C' : t1 + ' K', s2 = celsius ? t2 + '°C' : t2 + ' K'
      var fT = fr(T2, T1), fTc = fr(t2, t1), ch = h.pick(CHANGES), fY = fr(ch.p, ch.q), fYi = inv(fY), f = mul(fT, fYi)
      var xs = askP ? 'P' : 'V', xn = askP ? 'pressure' : 'volume', yn = askP ? 'volume' : 'pressure', xu = askP ? ' atm' : ' L', yu = askP ? ' L' : ' atm'
      var PS = [0.6, 0.9, 1.2, 1.5, 1.8, 2.4, 3], VS = [1.2, 2.4, 3.6, 6, 12]
      var X1 = h.pick(askP ? PS : VS), Y1 = h.pick(askP ? VS : PS), Y2 = Y1 * fY.v, sX1 = h.sig(X1, 3), sY1 = h.sig(Y1, 3), sY2 = h.sig(Y2, 3)
      var sym1 = '<i>' + xs + '</i><sub>1</sub>', sym2 = '<i>' + xs + '</i><sub>2</sub>'
      function rel(x) { return sym2 + ' = ' + (x.q === 1 ? (x.p === 1 ? '' : x.p) + sym1 : x.p === 1 ? sym1 + '/' + x.q : '(' + x.p + '/' + x.q + ')' + sym1) }
      /** Three significant figures, or four when the value is exact with four (1.875 atm). */
      function nv(x) { var a = h.sig(x, 3), b = h.sig(x, 4); return Math.abs(Number(a) - x) > 1e-9 && Math.abs(Number(b) - x) < 1e-9 ? b : a }
      function C(x, why, must) { return { text: numeric ? nv(X1 * x.v) + xu : rel(x), v: numeric ? X1 * x.v : x.v, why: why, must: must } }
      var kRatio = T2 + ' K/' + T1 + ' K = ' + fs(fT)
      pool = [
        celsius ? C(mul(fTc, fYi), 'This uses the ratio of the Celsius temperatures, ' + t2 + '/' + t1 + ' = ' + fs(fTc) + ', as the temperature factor. Gas-law ratios require kelvin temperatures: ' + kRatio + '.', true) : null,
        C(mul(fT, fY), 'This treats the ' + xn + ' as directly proportional to the ' + yn + ' and multiplies by ' + fs(fY) + '. ' + cap(xn) + ' and ' + yn + ' are inversely proportional, so the change in ' + yn + ' multiplies the ' + xn + ' by ' + fs(fYi) + '.'),
        C(mul(inv(fT), fYi), 'This treats the ' + xn + ' as inversely proportional to temperature and multiplies by ' + T1 + '/' + T2 + ' = ' + fs(inv(fT)) + '. The ' + xn + ' is directly proportional to the kelvin temperature, so the factor is ' + kRatio + '.'),
        C(mul(inv(fT), fY), 'This inverts both relationships. The ' + xn + ' is directly proportional to the kelvin temperature (factor ' + fs(fT) + ') and inversely proportional to the ' + yn + ' (factor ' + fs(fYi) + '), so the overall factor is ' + fs(f) + '.'),
        C(fT, 'This accounts only for the temperature change, a factor of ' + fs(fT) + '. The change in ' + yn + ' also changes the ' + xn + ', by a factor of ' + fs(fYi) + '.'),
        C(fYi, 'This accounts only for the change in ' + yn + ', a factor of ' + fs(fYi) + '. The temperature change from ' + T1 + ' K to ' + T2 + ' K also changes the ' + xn + ', by a factor of ' + fs(fT) + '.')
      ]
      pool = apart(numeric ? X1 * f.v : f.v, pool, 0.02)
      if (pool.length < 3) return null
      var stem
      if (numeric) {
        stem = askP ? 'A sample of ' + gas + ' in a cylinder with a movable piston occupies ' + sY1 + ' L at ' + sX1 + ' atm and ' + s1 + '. The volume is then changed to ' + sY2 + ' L and the temperature to ' + s2 + '. No gas enters or leaves the cylinder. What is the pressure of the gas under the new conditions?'
          : 'A sample of ' + gas + ' in a cylinder with a movable piston occupies ' + sX1 + ' L at ' + sY1 + ' atm and ' + s1 + '. No gas enters or leaves the cylinder. What volume does the gas occupy after the pressure is changed to ' + sY2 + ' atm and the temperature to ' + s2 + '?'
      } else {
        stem = 'A sample of ' + gas + ' in a cylinder with a movable piston has an initial ' + xn + ' of ' + sym1 + '. The ' + (askP ? 'volume of the gas' : 'pressure of the gas') + ' is ' + ch.d + ' while the gas is ' + (up ? 'heated' : 'cooled') + ' from ' + s1 + ' to ' + s2 + '. No gas enters or leaves the cylinder. Which of the following gives the final ' + xn + ' of the gas, ' + sym2 + ', in terms of ' + sym1 + '?'
      }
      var ans = numeric ? nv(X1 * f.v) + xu : rel(f)
      return {
        stem: '<p>' + stem + '</p>',
        correct: { text: ans, v: numeric ? X1 * f.v : f.v, why: 'The ' + xn + ' is directly proportional to the kelvin temperature (factor ' + kRatio + ') and inversely proportional to the ' + yn + ' (factor ' + fs(fYi) + '), so it is multiplied by ' + fs(fT) + ' × ' + fs(fYi) + ' = ' + fs(f) + '.' },
        wrong: pool,
        solution: '<p>For a fixed amount of gas, ' + PVT + ' is constant, so ' + (askP ? '<i>P</i><sub>2</sub> = <i>P</i><sub>1</sub> × (<i>T</i><sub>2</sub>/<i>T</i><sub>1</sub>) × (<i>V</i><sub>1</sub>/<i>V</i><sub>2</sub>)' : '<i>V</i><sub>2</sub> = <i>V</i><sub>1</sub> × (<i>T</i><sub>2</sub>/<i>T</i><sub>1</sub>) × (<i>P</i><sub>1</sub>/<i>P</i><sub>2</sub>)') + ', with the temperatures in kelvins.</p>' +
          '<p>' + (celsius ? 'Convert the temperatures: ' + t1 + '°C + 273 = ' + T1 + ' K and ' + t2 + '°C + 273 = ' + T2 + ' K. ' : '') + 'Temperature factor: ' + T2 + ' K ÷ ' + T1 + ' K = ' + fs(fT) + '. ' +
          cap(yn) + ' factor: ' + (numeric ? sY1 + yu + ' ÷ ' + sY2 + yu + ' = ' + fs(fYi) : 'the ' + yn + ' is multiplied by ' + fs(fY) + ', so the ' + xn + ' is multiplied by ' + fs(fYi)) + '.</p>' +
          '<p>' + (numeric ? sym2 + ' = ' + sX1 + xu + ' × ' + fs(fT) + ' × ' + fs(fYi) + ' = ' + ans : 'Overall factor: ' + fs(fT) + ' × ' + fs(fYi) + ' = ' + fs(f) + ', so ' + ans) + '.</p>',
        takeaway: 'For a fixed amount of gas, multiply by the ratio of kelvin temperatures and by the inverted ratio of the other variable; never use a ratio of Celsius temperatures.'
      }
    }
  })
})(typeof window !== 'undefined' ? window : globalThis)
