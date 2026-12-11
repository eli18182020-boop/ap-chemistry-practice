/* Unit 1 generators: mole/particle conversions, mass spectra and average atomic mass, empirical and molecular formulas,
   composition of mixtures, electron configurations of atoms and ions, and photoelectron spectra. */
(function (g) {
  'use strict'
  var Gen = g.Gen, Ref = g.Ref
  var AVO = '6.022 × 10<sup>23</sup>'

  // ---------- shared helpers ----------
  function el(sym) { return Ref.bySym[sym] }
  function lname(sym) { return el(sym).name.toLowerCase() }
  function r2(x) { return Math.round(x * 100 + 1e-7) / 100 }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1) }
  function join(a) { return a.length < 2 ? a.join('') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ', and ' + a[a.length - 1] }
  function total(o) { var t = 0; for (var k in o) t += o[k]; return t }
  /** Keeps the wrong choices whose values are clearly separated from the correct value and from one another (in list order). */
  function apart(cv, pool, tol, absolute) {
    var kept = []
    function close(a, b) { return Math.abs(a - b) <= (absolute ? tol : tol * Math.max(Math.abs(a), Math.abs(b))) }
    pool.forEach(function (w) {
      if (!w || typeof w.v !== 'number' || !isFinite(w.v)) return
      if (close(w.v, cv) || kept.some(function (k) { return close(k.v, w.v) })) return
      kept.push(w)
    })
    return kept
  }
  /** True when two values print the same with n significant figures. Used to reject random data for which the worked solution
      (which shows rounded intermediate values) or an unrounded molar mass would lead a student to a different last digit. */
  function agree(h, a, b, n) { return h.sig(a, n || 3) === h.sig(b, n || 3) }
  /** "a" or "an" before a number as it is read aloud: an 8.00 g sample, an 11.5 g sample, an 80.0 g sample. */
  function art(numText) { return /^(8|11(\.|$)|18(\.|$))/.test(numText) ? 'an' : 'a' }
  /** "12.01 + 2(16.00)" for CO2, with the atomic masses as printed on the periodic table. */
  function mmWork(h, f) { var a = h.atoms(f), parts = []; for (var s in a) parts.push(a[s] > 1 ? a[s] + '(' + el(s).mass + ')' : el(s).mass); return parts.join(' + ') }
  /** Sum of one atomic mass per element: the "molar mass" a student gets by ignoring the subscripts. */
  function mmOnce(h, f) { var a = h.atoms(f), t = 0; for (var s in a) t += h.mass(s); return r2(t) }

  // =====================================================================================================================
  // 1.1  mass ↔ moles ↔ particles
  // =====================================================================================================================
  var MOLS = [
    { f: 'H2O', name: 'water' }, { f: 'CO2', name: 'carbon dioxide' }, { f: 'NH3', name: 'ammonia' }, { f: 'CH4', name: 'methane' },
    { f: 'C3H8', name: 'propane' }, { f: 'C4H10', name: 'butane' }, { f: 'C8H18', name: 'octane' }, { f: 'CH3OH', name: 'methanol' },
    { f: 'C2H5OH', name: 'ethanol' }, { f: 'C6H12O6', name: 'glucose' }, { f: 'C12H22O11', name: 'sucrose' }, { f: 'SO2', name: 'sulfur dioxide' },
    { f: 'SO3', name: 'sulfur trioxide' }, { f: 'N2O', name: 'dinitrogen monoxide' }, { f: 'N2O4', name: 'dinitrogen tetroxide' },
    { f: 'H2O2', name: 'hydrogen peroxide' }, { f: 'CCl4', name: 'carbon tetrachloride' }, { f: 'PCl3', name: 'phosphorus trichloride' },
    { f: 'SF6', name: 'sulfur hexafluoride' }, { f: 'C9H8O4', name: 'aspirin' }, { f: 'C8H10N4O2', name: 'caffeine' }, { f: 'C2H2', name: 'acetylene' },
    { f: 'C6H6', name: 'benzene' }, { f: 'H2SO4', name: 'sulfuric acid' }
  ]
  var IONICS = [
    { f: 'Ca(NO3)2', name: 'calcium nitrate' }, { f: 'Al2(SO4)3', name: 'aluminum sulfate' }, { f: '(NH4)2SO4', name: 'ammonium sulfate' },
    { f: 'Na2CO3', name: 'sodium carbonate' }, { f: 'Mg(OH)2', name: 'magnesium hydroxide' }, { f: 'K2SO4', name: 'potassium sulfate' },
    { f: 'Na3PO4', name: 'sodium phosphate' }, { f: 'Ca3(PO4)2', name: 'calcium phosphate' }, { f: 'NH4NO3', name: 'ammonium nitrate' }
  ]

  Gen.define({
    id: 'u1-mole-count', topic: '1.1', skill: 'calc', difficulty: 2, title: 'Mass ↔ moles ↔ number of molecules or atoms',
    make: function (h) {
      var mode = h.pick(['molecules', 'mass', 'atoms'])
      var ionic = mode === 'atoms' && h.chance(0.4), s = h.pick(ionic ? IONICS : MOLS)
      var F = h.f(s.f), at = h.atoms(s.f), t = total(at), Mx = h.mm(s.f), M = r2(Mx), MS = h.fix(M, 2), work = mmWork(h, s.f), M1 = mmOnce(h, s.f)
      var unit = ionic ? 'formula units' : 'molecules', one = ionic ? 'formula unit' : 'molecule'

      if (mode === 'molecules') {
        var m = h.step(2, 95, 0.5), Mg = h.sig(m, 3), n = m / M, N = n * h.NA, nS = h.sig(n, 4)
        var u = ' molecules'
        // the answer must not depend on rounding the moles to four figures or on carrying extra digits in the molar mass
        if (!agree(h, N, h.roundSig(n, 4) * h.NA) || !agree(h, N, m / Mx * h.NA)) return null
        return {
          stem: '<p>How many molecules are in ' + Mg + ' g of ' + s.name + ', ' + F + '?</p>',
          correct: { text: h.sig(N, 3) + u, v: N, why: 'The mass is divided by the molar mass, ' + Mg + ' g ÷ ' + MS + ' g/mol = ' + nS + ' mol, and the moles are multiplied by ' + AVO + ' molecules/mol.' },
          wrong: apart(N, [
            { text: h.sig(m * h.NA, 3) + u, v: m * h.NA, why: 'This multiplies the mass in grams by Avogadro’s number, as if ' + Mg + ' g were ' + Mg + ' mol. The mass must first be divided by the molar mass, ' + MS + ' g/mol.' },
            { text: h.sig(N / t, 3) + u, v: N / t, why: 'This divides the number of molecules by ' + t + ', the number of atoms in one ' + F + ' molecule. Avogadro’s number already counts whole molecules per mole, so no further division is needed.' },
            { text: h.sig(N * t, 3) + u, v: N * t, why: 'This is the total number of atoms in the sample, because each ' + F + ' molecule contains ' + t + ' atoms. The question asks for the number of molecules.' },
            { text: h.sig(n / h.NA, 3) + u, v: n / h.NA, why: 'This divides the ' + nS + ' mol by Avogadro’s number. One mole contains ' + AVO + ' molecules, so the number of moles must be multiplied by that number.' },
            { text: h.sig(M / m * h.NA, 3) + u, v: M / m * h.NA, why: 'This divides the molar mass by the mass (' + MS + ' ÷ ' + Mg + '), which inverts the mole calculation. Moles are mass ÷ molar mass: ' + Mg + ' ÷ ' + MS + ' = ' + nS + ' mol.' },
            { text: h.sig(m / M1 * h.NA, 3) + u, v: m / M1 * h.NA, why: 'This uses a molar mass of ' + h.fix(M1, 2) + ' g/mol, which counts each element only once. The subscripts must be included: ' + work + ' = ' + MS + ' g/mol.' },
            { text: h.sig(m * M * h.NA, 3) + u, v: m * M * h.NA, why: 'This multiplies the mass by the molar mass before using Avogadro’s number. Moles are mass ÷ molar mass: ' + Mg + ' g ÷ ' + MS + ' g/mol = ' + nS + ' mol.' }
          ], 0.04),
          solution: '<p>The molar mass links grams to moles, and Avogadro’s number links moles to molecules. Molar mass of ' + F + ': ' + work + ' = ' + MS + ' g/mol.</p><p>Convert mass to moles: ' + Mg + ' g ÷ ' + MS + ' g/mol = ' + nS + ' mol.</p><p>Convert moles to molecules: ' + nS + ' mol × (' + AVO + ' molecules/mol) = ' + h.sig(N, 3) + ' molecules.</p>',
          takeaway: 'Go from grams to particles in two steps: divide by the molar mass to get moles, then multiply by Avogadro’s number.'
        }
      }

      if (mode === 'mass') {
        var n0 = h.step(0.02, 2.6, 0.01), Nm = h.roundSig(n0 * h.NA, 3), nm = Nm / h.NA, mass = nm * M, NS = h.sig(Nm, 3, 'sci'), nmS = h.sig(nm, 4)
        if (!agree(h, mass, h.roundSig(nm, 4) * M) || !agree(h, mass, nm * Mx)) return null
        return {
          stem: '<p>What is the mass of ' + NS + ' molecules of ' + s.name + ', ' + F + '?</p>',
          correct: { text: h.sig(mass, 3) + ' g', v: mass, why: 'The molecules are converted to moles, ' + '(' + NS + ') ÷ (' + AVO + ') = ' + nmS + ' mol, and the moles are multiplied by the molar mass, ' + MS + ' g/mol.' },
          wrong: apart(mass, [
            { text: h.sig(nm / M, 3) + ' g', v: nm / M, why: 'This divides the ' + nmS + ' mol by the molar mass. Each mole has a mass of ' + MS + ' g, so moles are multiplied by the molar mass to get grams.' },
            { text: h.sig(nm * M * t, 3) + ' g', v: nm * M * t, why: 'This multiplies by ' + t + ', the number of atoms in a molecule. The molar mass ' + MS + ' g/mol already includes every atom in ' + F + ', so no extra factor is needed.' },
            { text: h.sig(nm, 3) + ' g', v: nm, why: 'This is the number of moles, ' + '(' + NS + ') ÷ (' + AVO + ') = ' + nmS + ' mol, not a mass. It still has to be multiplied by the molar mass, ' + MS + ' g/mol.' },
            { text: h.sig(M / nm, 3) + ' g', v: M / nm, why: 'This inverts the first step, dividing Avogadro’s number by the number of molecules, and then multiplies that result by the molar mass, ' + MS + ' g/mol. The number of moles is ' + '(' + NS + ') ÷ (' + AVO + ') = ' + nmS + ' mol.' },
            { text: h.sig(nm * M1, 3) + ' g', v: nm * M1, why: 'This uses a molar mass of ' + h.fix(M1, 2) + ' g/mol, which counts each element only once. The subscripts must be included: ' + work + ' = ' + MS + ' g/mol.' },
            { text: h.sig(Nm * M, 3) + ' g', v: Nm * M, why: 'This multiplies the number of molecules by the molar mass. The molar mass is the mass of ' + AVO + ' molecules, so the number of molecules must first be divided by Avogadro’s number.' },
            { text: h.sig(M, 3) + ' g', v: M, why: 'This is the mass of one mole, ' + AVO + ' molecules. The sample contains ' + NS + ' molecules, which is ' + nmS + ' mol, not 1 mol.' }
          ], 0.04),
          solution: '<p>Avogadro’s number links molecules to moles, and the molar mass links moles to grams.</p><p>Convert molecules to moles: ' + '(' + NS + ' molecules) ÷ (' + AVO + ' molecules/mol) = ' + nmS + ' mol.</p><p>Molar mass of ' + F + ': ' + work + ' = ' + MS + ' g/mol.</p><p>Convert moles to mass: ' + nmS + ' mol × ' + MS + ' g/mol = ' + h.sig(mass, 3) + ' g.</p>',
          takeaway: 'Go from particles to grams in two steps: divide by Avogadro’s number to get moles, then multiply by the molar mass.'
        }
      }

      // atoms of one element in a given mass of a compound
      var opts = Object.keys(at).filter(function (x) { return at[x] >= 2 && (!ionic || 'HNOPS'.indexOf(x) >= 0) })
      if (!opts.length) return null
      var x = h.pick(opts), k = at[x], X = lname(x), ma = h.step(2, 95, 0.5), Ma = h.sig(ma, 3), na = ma / M, naS = h.sig(na, 4), Na = na * k * h.NA, A = h.mass(x)
      var ua = ' atoms'
      // moles of atoms as a student gets them from the rounded moles of compound shown in the solution
      var nk = h.roundSig(h.roundSig(na, 4) * k, 4), nkS = h.sig(nk, 4)
      if (!agree(h, Na, nk * h.NA) || !agree(h, Na, ma / Mx * k * h.NA)) return null
      return {
        stem: '<p>How many ' + X + ' atoms are in ' + Ma + ' g of ' + s.name + ', ' + F + '?</p>',
        correct: { text: h.sig(Na, 3) + ua, v: Na, why: 'The sample is ' + Ma + ' g ÷ ' + MS + ' g/mol = ' + naS + ' mol of ' + F + ', each ' + one + ' contains ' + k + ' ' + X + ' atoms, and each mole contains ' + AVO + ' ' + unit + '.' },
        wrong: apart(Na, [
          { text: h.sig(na * h.NA, 3) + ua, v: na * h.NA, why: 'This is the number of ' + unit + ' of ' + F + ' in the sample. Each ' + one + ' contains ' + k + ' ' + X + ' atoms, so the number must be multiplied by ' + k + '.' },
          { text: h.sig(na * t * h.NA, 3) + ua, v: na * t * h.NA, why: 'This counts all ' + t + ' atoms in each ' + one + ' of ' + F + '. Only ' + k + ' of those atoms are ' + X + ' atoms.' },
          { text: h.sig(na / k * h.NA, 3) + ua, v: na / k * h.NA, why: 'This divides the number of ' + unit + ' by ' + k + '. Each ' + one + ' contains ' + k + ' ' + X + ' atoms, so there are more ' + X + ' atoms than ' + unit + ': multiply by ' + k + '.' },
          { text: h.sig(ma / A * h.NA, 3) + ua, v: ma / A * h.NA, why: 'This divides the whole sample mass by the atomic mass of ' + X + ', ' + el(x).mass + ' g/mol, as if the sample were pure ' + X + '. The ' + Ma + ' g is ' + F + ', so divide by ' + MS + ' g/mol.' },
          { text: h.sig(na * k / h.NA, 3) + ua, v: na * k / h.NA, why: 'This divides the moles of ' + X + ' atoms by Avogadro’s number. One mole contains ' + AVO + ' atoms, so the number of moles must be multiplied by that number.' },
          { text: h.sig(ma * k * h.NA, 3) + ua, v: ma * k * h.NA, why: 'This treats ' + Ma + ' g as ' + Ma + ' mol. The mass must first be divided by the molar mass of ' + F + ', ' + MS + ' g/mol, to find the number of moles.' }
        ], 0.04),
        solution: '<p>Molar mass of ' + F + ': ' + work + ' = ' + MS + ' g/mol, so the sample is ' + Ma + ' g ÷ ' + MS + ' g/mol = ' + naS + ' mol of ' + F + '.</p><p>Each ' + one + ' of ' + F + ' contains ' + k + ' ' + X + ' atoms: ' + naS + ' mol × ' + k + ' = ' + nkS + ' mol of ' + X + ' atoms.</p><p>' + nkS + ' mol × (' + AVO + ' atoms/mol) = ' + h.sig(Na, 3) + ' ' + X + ' atoms.</p>',
        takeaway: 'To count atoms of one element in a compound, find moles of the compound, multiply by that element’s subscript, then by Avogadro’s number.'
      }
    }
  })

  // =====================================================================================================================
  // 1.2  mass spectra and average atomic mass
  // =====================================================================================================================
  // [mass number, natural abundance (%), isotopic mass (amu) for the two-isotope elements]
  var ISO = [
    { s: 'Li', a: [[6, 7.6, 6.02], [7, 92.4, 7.02]] }, { s: 'B', a: [[10, 19.9, 10.01], [11, 80.1, 11.01]] },
    { s: 'Ne', a: [[20, 90.5], [21, 0.3], [22, 9.2]] }, { s: 'Mg', a: [[24, 79.0], [25, 10.0], [26, 11.0]] }, { s: 'Si', a: [[28, 92.2], [29, 4.7], [30, 3.1]] },
    { s: 'Cl', a: [[35, 75.8, 34.97], [37, 24.2, 36.97]] }, { s: 'K', a: [[39, 93.3, 38.96], [41, 6.7, 40.96]], trace: true },
    { s: 'Cu', a: [[63, 69.2, 62.93], [65, 30.8, 64.93]] }, { s: 'Ga', a: [[69, 60.1, 68.93], [71, 39.9, 70.92]] },
    { s: 'Br', a: [[79, 50.7, 78.92], [81, 49.3, 80.92]] }, { s: 'Rb', a: [[85, 72.2, 84.91], [87, 27.8, 86.91]] },
    { s: 'Ag', a: [[107, 51.8, 106.91], [109, 48.2, 108.90]] }
  ]
  var ISO2 = ISO.filter(function (e) { return e.a.length === 2 })
  function specFig(h, peaks, showPct) {
    return { type: 'massspec', alt: 'Mass spectrum with ' + peaks.length + ' peaks' + (showPct ? '' : ' and no percentage labels') + ': ' + join(peaks.map(function (p) { return p.mz + ' amu at ' + (showPct ? h.fix(p.pct, 1) : 'about ' + h.fix(p.pct, 0)) + ' percent relative abundance' })),
      peaks: peaks, showPct: showPct, yLabel: 'Relative abundance (%)' }
  }
  function wAvg(peaks) { return peaks.reduce(function (t, p) { return t + p.mz * p.pct / 100 }, 0) }
  function avgExpr(h, peaks, d) { return peaks.map(function (p) { return '(' + h.fix(p.pct / 100, d) + ')(' + p.mz + ' amu)' }).join(' + ') }

  Gen.define({
    id: 'u1-avg-mass', topic: '1.2', skill: 'data', difficulty: 2, title: 'Mass spectra: average atomic mass, identity of the element, isotopic abundance',
    make: function (h) {
      var mode = h.pick(['avg', 'avg', 'identify', 'identify', 'abund', 'abund', 'abund'])

      if (mode === 'abund') {
        // percent abundance from the average atomic mass and the two isotopic masses (no spectrum: the bars would give the answer away)
        var e = h.pick(ISO2), nm = lname(e.s), lo = e.a[0], hi = e.a[1], enriched = h.chance(0.55), askHi = h.chance(0.5)
        var avg, stem
        var isoList = nm + '-' + lo[0] + ' (' + h.fix(lo[2], 2) + ' amu) and ' + nm + '-' + hi[0] + ' (' + h.fix(hi[2], 2) + ' amu)'
        if (enriched) {
          var pHi = h.step(8, 92, 0.5)
          if (Math.abs(pHi - hi[1]) < 6 || Math.abs(pHi - 50) < 4) return null
          avg = r2(lo[2] + (hi[2] - lo[2]) * pHi / 100)
          stem = '<p>A sample of ' + nm + ' that has been enriched in ' + nm + '-' + (pHi > hi[1] ? hi[0] : lo[0]) + ' contains only the isotopes ' + isoList + '. The average atomic mass of the ' + nm + ' atoms in the sample is ' + h.fix(avg, 2) + ' amu. What percent of the ' + nm + ' atoms in the sample are ' + nm + '-' + (askHi ? hi[0] : lo[0]) + '?</p>'
        } else {
          avg = parseFloat(el(e.s).mass)
          stem = '<p>Naturally occurring ' + nm + ' consists ' + (e.trace ? 'almost entirely ' : '') + 'of two isotopes, ' + isoList + '. The average atomic mass of ' + nm + ' is ' + h.fix(avg, 2) + ' amu. What is the percent abundance of ' + nm + '-' + (askHi ? hi[0] : lo[0]) + '?</p>'
        }
        var gap = hi[2] - lo[2], xHi = (avg - lo[2]) / gap * 100, x = askHi ? xHi : 100 - xHi, me = askHi ? hi : lo, other = askHi ? lo : hi
        var dist = Math.abs(avg - other[2]), AV = h.fix(avg, 2), GAP = h.fix(gap, 2), DIST = h.fix(dist, 2), tiny = dist / me[2] * 100
        var mid = (lo[2] + hi[2]) / 2
        var pool = [
          { text: h.fix(100 - x, 1) + '%', v: 100 - x, why: 'This is the abundance of ' + nm + '-' + other[0] + '. The average, ' + AV + ' amu, lies closer to the mass of the more abundant isotope, so check which isotope each percentage belongs to.' },
          { text: h.fix(tiny, 1) + '%', v: tiny, why: 'This divides the ' + DIST + ' amu between the average and ' + nm + '-' + other[0] + ' by the isotope’s mass, ' + h.fix(me[2], 2) + ' amu. It must be divided by the ' + GAP + ' amu separation between the two isotopes.' },
          { text: h.fix(100 - tiny, 1) + '%', v: 100 - tiny, why: 'This comes from dividing a mass difference by an isotope’s mass (about ' + h.fix(tiny, 1) + '%) and subtracting from 100%. The difference must be divided by the ' + GAP + ' amu separation between the isotopes.' },
          { text: h.fix(dist * 100, 1) + '%', v: dist * 100 < 97 ? dist * 100 : NaN, why: 'This treats the ' + DIST + ' amu between the average and ' + nm + '-' + other[0] + ' as the fraction itself. That distance must be divided by the ' + GAP + ' amu separation between the two isotopes.' },
          { text: '50.0%', v: Math.abs(x - 50) < 4 ? NaN : 50, why: 'Equal abundances would put the average at the midpoint of the two isotopic masses, ' + h.fix(mid, 2) + ' amu. The average is ' + AV + ' amu, so the isotopes are not equally abundant.' }
        ]
        return {
          skill: 'calc', stem: stem,
          correct: { text: h.fix(x, 1) + '%', v: x, why: 'Writing ' + AV + ' = ' + h.fix(lo[2], 2) + '(1 − <i>x</i>) + ' + h.fix(hi[2], 2) + '<i>x</i> gives <i>x</i> = ' + h.fix(avg - lo[2], 2) + ' ÷ ' + GAP + ' = ' + h.fix(xHi / 100, 3) + ' for ' + nm + '-' + hi[0] + (askHi ? '.' : ', and the rest of the atoms are ' + nm + '-' + lo[0] + '.') },
          wrong: apart(x, pool, 1.5, true),
          solution: '<p>Let <i>x</i> be the fraction of atoms that are ' + nm + '-' + hi[0] + '; then 1 − <i>x</i> is the fraction that are ' + nm + '-' + lo[0] + '. The average atomic mass is the abundance-weighted average:</p><p>' + AV + ' = ' + h.fix(lo[2], 2) + '(1 − <i>x</i>) + ' + h.fix(hi[2], 2) + '<i>x</i>, so <i>x</i> = (' + AV + ' − ' + h.fix(lo[2], 2) + ') ÷ (' + h.fix(hi[2], 2) + ' − ' + h.fix(lo[2], 2) + ') = ' + h.fix(avg - lo[2], 2) + ' ÷ ' + GAP + ' = ' + h.fix(xHi / 100, 3) + '.</p><p>The sample is ' + h.fix(xHi, 1) + '% ' + nm + '-' + hi[0] + ' and ' + h.fix(100 - xHi, 1) + '% ' + nm + '-' + lo[0] + '.</p>',
          takeaway: 'The average atomic mass divides the gap between two isotopic masses in proportion to their abundances, and it lies closer to the more abundant isotope.'
        }
      }

      if (mode === 'avg') {
        var natural = h.chance(0.4), ea = h.pick(natural ? ISO : ISO2), na = lname(ea.s), peaks, stemA, askA
        if (natural) {
          peaks = ea.a.map(function (p) { return { mz: p[0], pct: p[1] } })
          stemA = '<p>The mass spectrum of a naturally occurring sample of an element is shown below.</p>'
          askA = '<p>Based on the spectrum, what is the average atomic mass of the element?</p>'
        } else {
          var ph = h.step(10, 90, 2.5)
          if (Math.abs(ph - ea.a[1][1]) < 8 || Math.abs(ph - 50) < 6) return null
          peaks = [{ mz: ea.a[0][0], pct: h.clean(100 - ph) }, { mz: ea.a[1][0], pct: ph }]
          stemA = '<p>A sample of ' + na + ' is enriched in ' + na + '-' + (ph > ea.a[1][1] ? ea.a[1][0] : ea.a[0][0]) + ' so that it can be used as an isotopic tracer. The mass spectrum of the enriched sample is shown below.</p>'
          askA = '<p>What is the average atomic mass of the ' + na + ' atoms in this sample?</p>'
        }
        var av = wAvg(peaks), n = peaks.length, sorted = peaks.slice().sort(function (a, b) { return b.pct - a.pct }), tall = sorted[0]
        var mean = peaks.reduce(function (t, p) { return t + p.mz }, 0) / n
        var rev = peaks.slice().reverse(), swapped = peaks.reduce(function (t, p, i) { return t + p.mz * rev[i].pct / 100 }, 0)
        var heavy = peaks[n - 1], light = peaks[0], extreme = tall === heavy ? light : heavy
        var A2 = function (v) { return h.fix(v, 2) + ' amu' }
        var poolA = [
          { text: A2(tall.mz), v: tall.mz, why: 'This is the mass of the most abundant isotope alone. The other ' + (n > 2 ? 'isotopes make up ' : 'isotope makes up ') + h.fix(100 - tall.pct, 1) + '% of the atoms, so the average is shifted away from ' + tall.mz + ' amu.' },
          { text: A2(mean), v: mean, why: 'This is the simple mean of the isotope masses, (' + peaks.map(function (p) { return p.mz }).join(' + ') + ') ÷ ' + n + '. The isotopes are not equally abundant, so each mass must be weighted by its abundance.' },
          { text: A2(swapped), v: swapped, why: 'This pairs the abundances with the wrong masses, for example ' + h.fix(rev[0].pct, 1) + '% with ' + light.mz + ' amu. The spectrum shows that the peak at ' + light.mz + ' amu is ' + h.fix(light.pct, 1) + '%.' },
          { text: A2(av / n), v: av / n, why: 'This divides the weighted sum, ' + h.fix(av, 2) + ' amu, by the number of isotopes. The fractional abundances already add up to 1, so no further division is needed.' },
          { text: A2(extreme.mz), v: extreme.mz, why: 'This is the mass of the ' + (extreme === heavy ? 'heaviest' : 'lightest') + ' isotope alone. Only ' + h.fix(extreme.pct, 1) + '% of the atoms have this mass, so the average lies ' + (extreme === heavy ? 'below' : 'above') + ' it.' }
        ]
        if (n === 3) { var small = sorted[2], part = av - small.mz * small.pct / 100; poolA.push({ text: A2(part), v: part, why: 'This leaves the peak at ' + small.mz + ' amu out of the sum. Every isotope contributes its mass times its fractional abundance, and the three fractions must add up to 1.' }) }
        if (!natural) { var pt = parseFloat(el(ea.s).mass); poolA.push({ text: A2(pt), v: pt, why: 'This is the periodic-table value, which applies to naturally occurring ' + na + ' (' + h.fix(ea.a[1][1], 1) + '% ' + na + '-' + ea.a[1][0] + '). The enriched sample is ' + h.fix(peaks[1].pct, 1) + '% ' + na + '-' + peaks[1].mz + ', so its average is different.' }) }
        return {
          stem: stemA, figures: [specFig(h, peaks, true)], ask: askA,
          correct: { text: A2(av), v: av, why: 'Each isotope’s mass is weighted by its fractional abundance: ' + avgExpr(h, peaks, 3) + ' = ' + h.fix(av, 2) + ' amu.' },
          // choices closer together than 0.10 amu would turn the question into a test of rounding
          wrong: apart(av, poolA, 0.1, true),
          solution: '<p>Each peak is one isotope: the horizontal axis gives its mass and the height of the bar gives the percent of the atoms that have that mass. The average atomic mass is the abundance-weighted average of the isotope masses, with each percent written as a decimal fraction.</p><p>Average atomic mass = ' + avgExpr(h, peaks, 3) + ' = ' + h.fix(av, 2) + ' amu</p><p>As a check, the result lies between ' + light.mz + ' amu and ' + heavy.mz + ' amu and is closest to ' + tall.mz + ' amu, the mass of the most abundant isotope.</p>',
          takeaway: 'Average atomic mass = Σ(fractional abundance × isotope mass); it always lies between the lightest and heaviest isotopes, nearest the most abundant one.'
        }
      }

      // identify the element from its natural spectrum
      var ei = h.pick(ISO), E = el(ei.s), pk = ei.a.map(function (p) { return { mz: p[0], pct: p[1] } }), avI = wAvg(pk)
      var minPct = Math.min.apply(null, pk.map(function (p) { return p.pct })), show = minPct < 2 ? true : h.chance(0.5)
      var lightI = pk[0].mz, heavyI = pk[pk.length - 1].mz, tallI = pk.slice().sort(function (a, b) { return b.pct - a.pct })[0]
      var meanI = pk.reduce(function (t, p) { return t + p.mz }, 0) / pk.length
      var AVI = h.fix(avI, show ? 2 : 1), expr = show ? avgExpr(h, pk, 3) + ' = ' : avgExpr(h, pk, 2) + ' ≈ '
      var seen = {}, poolI = []
      seen[E.sym] = 1
      function addEl(z, kind) {
        var c = Ref.elements[z - 1]
        if (!c || z > 83 || seen[c.sym] || c.mass.charAt(0) === '(') return
        var cm = parseFloat(c.mass), why
        if (Math.abs(cm - avI) < 4 * Math.abs(parseFloat(E.mass) - avI) + 0.3) return
        // a neighbor is a plausible choice only if its atomic mass is near the peaks
        if (kind === 'n' && Math.max(lightI - cm, cm - heavyI) > Math.max(2.1, Math.min(4.5, 0.12 * avI))) return
        seen[c.sym] = 1
        if (kind === 'z') why = c.name + ' has atomic number ' + z + '. The horizontal axis shows the mass of each isotope in amu, not the number of protons, and the atomic mass of ' + c.name.toLowerCase() + ' is ' + c.mass + ' amu.'
        // the peaks are drawn at whole mass numbers, and real isotopic masses differ from them by up to about 0.1 amu, so an
        // atomic mass only a few hundredths outside the range is not argued as "outside the range"
        else if (cm < lightI - 0.3) why ='The atomic mass of ' + c.name.toLowerCase() + ', ' + c.mass + ' amu, is less than the mass of the lightest isotope in the spectrum. A weighted average cannot be smaller than the lightest isotope, ' + lightI + ' amu, so the element cannot be ' + c.name.toLowerCase() + '.'
        else if (cm > heavyI + 0.3) why ='The atomic mass of ' + c.name.toLowerCase() + ', ' + c.mass + ' amu, is greater than the mass of the heaviest isotope in the spectrum. A weighted average cannot be larger than the heaviest isotope, ' + heavyI + ' amu, so the element cannot be ' + c.name.toLowerCase() + '.'
        else if (Math.abs(cm - meanI) > Math.min(Math.abs(cm - lightI), Math.abs(cm - heavyI))) {
          var near = Math.abs(cm - lightI) < Math.abs(cm - heavyI) ? pk[0] : pk[pk.length - 1], rest = 100 - near.pct
          why = c.name + ' (' + c.mass + ' amu) would fit only if nearly all of the atoms had a mass of about ' + near.mz + ' amu. The spectrum shows that ' + (show ? h.fix(rest, 1) : 'about ' + h.fix(rest, 0)) + '% of the atoms have other masses, so the weighted average is ' + AVI + ' amu.'
        }
        else why = c.name + ' (' + c.mass + ' amu) would fit only if the peaks were about equally tall, because the simple midpoint of the peaks is ' + h.fix(meanI, 1) + ' amu. The peaks are not equally tall: ' + (show ? h.fix(tallI.pct, 1) : 'about ' + h.fix(tallI.pct, 0)) + '% of the atoms are at ' + tallI.mz + ' amu, so the weighted average is ' + AVI + ' amu.'
        poolI.push({ text: c.name, why: why })
      }
      addEl(E.z - 1, 'n'); addEl(E.z + 1, 'n'); addEl(tallI.mz, 'z')
      pk.forEach(function (p) { if (p !== tallI && p.mz <= 56 && p.pct >= 5) addEl(p.mz, 'z') })
      if (poolI.length < 5) { addEl(E.z + 2, 'n'); addEl(E.z - 2, 'n') }
      return {
        stem: '<p>A sample of a pure element is analyzed in a mass spectrometer. The mass spectrum of the element is shown below.</p>',
        figures: [specFig(h, pk, show)],
        ask: '<p>Based on the spectrum, which of the following is the most likely identity of the element?</p>',
        correct: { text: E.name, why: 'The abundance-weighted average of the isotope masses, ' + expr + AVI + ' amu, is closest to the atomic mass of ' + E.name.toLowerCase() + ', ' + E.mass + ' amu.' },
        wrong: poolI,
        solution: '<p>The horizontal axis gives the mass of each isotope and the height of each bar gives its relative abundance' + (show ? '' : ', read from the gridlines') + '. An element is identified by its average atomic mass, the abundance-weighted average of the isotope masses.</p><p>Average atomic mass ' + (show ? '= ' : '≈ ') + expr + AVI + ' amu</p><p>The average must lie between ' + lightI + ' amu and ' + heavyI + ' amu, closest to the tallest peak at ' + tallI.mz + ' amu. The element whose atomic mass on the periodic table is closest to this value is ' + E.name.toLowerCase() + ' (' + E.mass + ' amu). A small difference is expected because the exact masses of the isotopes are not whole numbers' + (show ? '' : ' and the bar heights are read only approximately') + '.</p>',
        takeaway: 'Identify an element from its mass spectrum by its weighted-average atomic mass; the mass axis is not the atomic number.'
      }
    }
  })

  // =====================================================================================================================
  // 1.3  empirical and molecular formulas
  // =====================================================================================================================
  var DIATOMIC = { H: 1, N: 1, O: 1, F: 1, Cl: 1, Br: 1, I: 1 }
  // Empirical formulas of real compounds, written as [element, subscript, …] in the usual order.
  var EMP = [
    ['Fe', 2, 'O', 3], ['Fe', 3, 'O', 4], ['Al', 2, 'O', 3], ['Cr', 2, 'O', 3], ['P', 2, 'O', 5], ['N', 2, 'O', 5], ['N', 2, 'O', 3], ['N', 2, 'O', 1], ['N', 1, 'O', 2],
    ['V', 2, 'O', 5], ['Mn', 1, 'O', 2], ['Cu', 2, 'O', 1], ['S', 1, 'O', 3], ['Cl', 2, 'O', 7], ['Pb', 3, 'O', 4], ['Mg', 3, 'N', 2], ['Al', 4, 'C', 3], ['B', 2, 'O', 3],
    ['Fe', 1, 'Cl', 3], ['Ca', 1, 'Cl', 2], ['C', 1, 'H', 3], ['C', 2, 'H', 5], ['C', 3, 'H', 8], ['C', 1, 'H', 4], ['C', 1, 'H', 2, 'O', 1], ['C', 2, 'H', 6, 'O', 1], ['C', 3, 'H', 8, 'O', 1],
    ['C', 3, 'H', 6, 'O', 1], ['C', 2, 'H', 4, 'O', 1], ['C', 3, 'H', 4, 'O', 3], ['C', 4, 'H', 5, 'N', 2, 'O', 1], ['C', 5, 'H', 7, 'N', 1], ['K', 1, 'Cl', 1, 'O', 3], ['Ca', 1, 'C', 1, 'O', 3],
    ['Na', 2, 'C', 1, 'O', 3], ['K', 1, 'Mn', 1, 'O', 4], ['K', 2, 'Cr', 2, 'O', 7], ['Na', 2, 'S', 2, 'O', 3], ['Na', 2, 'S', 1, 'O', 4], ['H', 2, 'S', 1, 'O', 4], ['Na', 3, 'P', 1, 'O', 4], ['K', 1, 'N', 1, 'O', 3]
  ]
  // Molecular compounds: [empirical formula, multiplier] (acetic acid, glucose, benzene, butane, caffeine, …).
  var MOLF = [
    [['C', 1, 'H', 2, 'O', 1], 2], [['C', 1, 'H', 2, 'O', 1], 3], [['C', 1, 'H', 2, 'O', 1], 5], [['C', 1, 'H', 2, 'O', 1], 6], [['C', 1, 'H', 2], 2], [['C', 1, 'H', 2], 3], [['C', 1, 'H', 2], 4],
    [['C', 1, 'H', 2], 6], [['C', 1, 'H', 1], 2], [['C', 1, 'H', 1], 6], [['C', 1, 'H', 1], 8], [['C', 1, 'H', 3], 2], [['C', 2, 'H', 5], 2], [['C', 3, 'H', 7], 2], [['C', 2, 'H', 3], 2], [['C', 5, 'H', 4], 2],
    [['N', 1, 'O', 2], 2], [['H', 1, 'O', 1], 2], [['N', 1, 'H', 2], 2], [['P', 2, 'O', 5], 2], [['B', 1, 'H', 3], 2], [['C', 3, 'H', 4, 'O', 3], 2], [['C', 4, 'H', 5, 'N', 2, 'O', 1], 2],
    [['C', 5, 'H', 7, 'N', 1], 2], [['C', 2, 'H', 4, 'O', 1], 2], [['C', 2, 'H', 4, 'O', 1], 3], [['C', 1, 'H', 2, 'Cl', 1], 2], [['C', 3, 'H', 5, 'O', 2], 2], [['C', 2, 'H', 3, 'O', 2], 2],
    [['C', 1, 'H', 1, 'O', 2], 2], [['C', 3, 'H', 3, 'O', 1], 2]
  ]
  function parts(a) { var els = [], n = []; for (var i = 0; i < a.length; i += 2) { els.push(a[i]); n.push(a[i + 1]) } return { els: els, n: n } }
  function fstr(els, n) { return els.map(function (e, i) { return e + (n[i] > 1 ? n[i] : '') }).join('') }
  /** Smallest whole-number ratio for a list of amounts, or null if none is found with a multiplier up to maxK. */
  function toInts(vals, tol, maxK) {
    var mn = Math.min.apply(null, vals), r = vals.map(function (v) { return v / mn }), k
    for (k = 1; k <= maxK; k++) if (r.every(function (x) { return Math.abs(x * k - Math.round(x * k)) <= tol })) return r.map(function (x) { return Math.round(x * k) })
    return null
  }
  /** What a student writes down from a (wrong) set of amounts: a near-whole ratio if there is one (clean), otherwise every
      value of the ratio rounded to the nearest whole number. */
  function wrongInts(vals) {
    var mn = Math.min.apply(null, vals), t = toInts(vals, 0.12, 4)
    return { n: t || vals.map(function (v) { return Math.max(1, Math.round(v / mn)) }), clean: !!t }
  }
  function same(a, b) { return a.join() === b.join() }
  function ratioText(h, els, vals) { var mn = Math.min.apply(null, vals); return els.map(function (e, i) { return h.fix(vals[i] / mn, 2) + ' ' + e }).join(' : ') }

  Gen.define({
    id: 'u1-empirical', topic: '1.3', also: ['1.1'], skill: 'calc', difficulty: 2, title: 'Empirical formula from composition; molecular formula from molar mass',
    make: function (h) {
      var mode = h.pick(['emp', 'emp', 'emp', 'mol', 'mol'])
      var pick = mode === 'emp' ? null : h.pick(MOLF)
      var c = parts(mode === 'emp' ? h.pick(EMP) : pick[0]), els = c.els, n = c.n, EF = fstr(els, n), EFm = h.f(EF)
      var A = els.map(function (e) { return h.mass(e) }), Mef = r2(n.reduce(function (t, k, i) { return t + k * A[i] }, 0))
      var names = els.map(lname)
      // composition data, either as mass percent (two decimals, adding to 100.00) or as masses in a sample
      var asPct = mode === 'mol' ? true : h.chance(0.5), q = [], T = asPct ? 100 : h.step(2, 9.5, 0.125), d = asPct ? 2 : 3, sum = 0, i
      for (i = 0; i < els.length - 1; i++) { q.push(+(n[i] * A[i] / Mef * T).toFixed(d)); sum += q[i] }
      q.push(+(T - sum).toFixed(d))
      var unit = asPct ? '%' : ' g', Q = q.map(function (v) { return h.fix(v, d) })
      var mol = q.map(function (v, k) { return v / A[k] }), ints = toInts(mol, 0.06, 8)
      if (!ints || !same(ints, n)) return null
      // the ratio printed in the solution must be what a student gets from the four-figure mole values printed beside it
      var mol4 = mol.map(function (v) { return h.roundSig(v, 4) }), mn4 = Math.min.apply(null, mol4)
      var mn = Math.min.apply(null, mol), ratio = mol.map(function (v) { return v / mn }), mult = Math.round(n[ratio.indexOf(Math.min.apply(null, ratio))])
      if (mol.some(function (v, k) { return h.fix(v / mn, 2) !== h.fix(mol4[k] / mn4, 2) })) return null
      var fractional = ratio.some(function (x) { return Math.abs(x - Math.round(x)) > 0.1 })
      var dataList = join(els.map(function (e, k) { return asPct ? Q[k] + '% ' + names[k] : Q[k] + ' g of ' + names[k] }))
      var molLine = els.map(function (e, k) { return e + ': ' + Q[k] + ' g ÷ ' + el(e).mass + ' g/mol = ' + h.sig(mol[k], 4) + ' mol' }).join('; ')
      var ratioLine = ratioText(h, els, mol)
      var deriv = '<p>' + (asPct ? 'Assume a 100.0 g sample, so that each percentage is a mass in grams. ' : '') + 'Convert each mass to moles. ' + molLine + '.</p><p>Divide by the smallest number of moles, ' + h.sig(mn, 4) + ' mol: ' + ratioLine + '.' +
        (fractional ? ' The ratio is not made of whole numbers, so multiply every value by ' + mult + ' to get ' + n.map(function (k, j) { return k + ' ' + els[j] }).join(' : ') + '.' : ' Within rounding, this is the whole-number ratio ' + n.join(' : ') + '.') + ' The empirical formula is ' + EFm + '.</p>'

      if (mode === 'emp') {
        // "clean" distractors follow from one mistake alone; "rough" ones also need a careless rounding and are used only to fill the list
        var pool = [], rough = [], seen = {}
        seen[EF] = 1
        var add = function (sub, why, max, isRough) {
          if (!sub || sub.some(function (k) { return k > (max || 12) })) return
          var f = fstr(els, sub)
          if (seen[f]) return
          if (isRough) { rough.push({ f: f, text: h.f(f), why: why }); return }   // a rough choice never blocks a clean one
          seen[f] = 1; pool.push({ text: h.f(f), why: why })
        }
        var method = function (vals, lead, tail) {
          var w = wrongInts(vals)
          add(w.n, lead + ' That gives the ratio ' + ratioText(h, els, vals) + ', ' + (w.clean ? 'which is close to ' : 'which is then rounded to ') + w.n.join(' : ') + '. ' + tail, 12, !w.clean)
        }
        var what = asPct ? 'mass percents' : 'masses'
        // 1 masses used as moles
        method(q, 'This treats the ' + what + ' as if they were numbers of moles and divides them by the smallest.', 'Each mass must first be divided by the molar mass of its element.')
        // 2 divided by atomic number
        method(q.map(function (v, k) { return v / el(els[k]).z }), 'This divides each mass by the atomic number (' + els.map(function (e) { return el(e).z + ' for ' + e }).join(', ') + ') instead of by the molar mass (' + els.map(function (e) { return el(e).mass }).join(', ') + ' g/mol).', 'Moles are mass ÷ molar mass.')
        // 3 fractional ratio rounded instead of multiplied
        if (fractional) {
          var frac = ratio.filter(function (x) { return Math.abs(x - Math.round(x)) > 0.1 })[0], FR = h.fix(frac, 2)
          add(ratio.map(function (x) { return Math.abs(x - Math.round(x)) > 0.1 ? Math.floor(x) : Math.round(x) }), 'The mole ratio is ' + ratioLine + '. This rounds ' + FR + ' down to ' + Math.floor(frac) + ' instead of multiplying every value by ' + mult + ' to reach whole numbers.')
          add(ratio.map(function (x) { return Math.abs(x - Math.round(x)) > 0.1 ? Math.ceil(x) : Math.round(x) }), 'The mole ratio is ' + ratioLine + '. This rounds ' + FR + ' up to ' + Math.ceil(frac) + ' instead of multiplying every value by ' + mult + ' to reach whole numbers.')
        }
        // 4 molar mass of the diatomic molecule used for H, N, O, halogens
        var di = els.filter(function (e) { return DIATOMIC[e] })
        if (di.length) method(q.map(function (v, k) { return v / (A[k] * (DIATOMIC[els[k]] ? 2 : 1)) }), 'This divides the mass of ' + join(di.map(lname)) + ' by the molar mass of the diatomic molecule (' + di.map(function (e) { return h.fix(2 * h.mass(e), 2) + ' g/mol for ' + h.f(e + '2') }).join(', ') + ').', 'A formula counts individual atoms, so the atomic molar mass is needed.')
        // 5 subscripts attached to the wrong elements
        var a = -1, b = -1
        for (i = 0; i < n.length && a < 0; i++) for (var j = i + 1; j < n.length; j++) if (n[i] !== n[j]) { a = i; b = j; break }
        if (a >= 0) { var sw = n.slice(); sw[a] = n[b]; sw[b] = n[a]; add(sw, 'This attaches the numbers to the wrong elements. The mole ratio of ' + els[a] + ' to ' + els[b] + ' is ' + n[a] + ' : ' + n[b] + ', not ' + n[b] + ' : ' + n[a] + ', because there are ' + h.sig(mol[a], 3) + ' mol of ' + els[a] + ' and ' + h.sig(mol[b], 3) + ' mol of ' + els[b] + '.') }
        // 6 right ratio, not the lowest whole numbers
        var dbl = n.map(function (k) { return 2 * k })
        add(dbl, 'This has the correct ratio of atoms, but an empirical formula uses the lowest whole numbers. Dividing every subscript in ' + h.f(fstr(els, dbl)) + ' by 2 gives ' + EFm + '.', 24)
        return {
          stem: asPct ? '<p>A compound is found to contain ' + dataList + ' by mass. What is the empirical formula of the compound?</p>'
            : '<p>Analysis of a sample of a compound shows that it contains ' + dataList + '. What is the empirical formula of the compound?</p>',
          correct: { text: EFm, why: 'Dividing each mass by the molar mass of its element gives the mole ratio ' + ratioLine + (fractional ? ', which becomes ' + n.join(' : ') + ' when every value is multiplied by ' + mult + '.' : ', which is the whole-number ratio ' + n.join(' : ') + '.') },
          wrong: pool.concat(rough.filter(function (w) { if (seen[w.f]) return false; seen[w.f] = 1; return true }).slice(0, Math.max(0, 3 - pool.length))), solution: deriv,
          takeaway: 'Convert masses to moles before comparing elements, divide by the smallest, and multiply to clear fractions such as 1.5, 1.33 or 2.5.'
        }
      }

      // molecular formula
      var m = pick[1], MF = fstr(els, n.map(function (k) { return k * m })), MFm = h.f(MF), Mr = h.roundSig(h.mm(MF), 4), MS = h.sig(Mr, 4), MefS = h.fix(Mef, 2)
      var given = h.chance(0.6), factor = Mr / Mef, FS = h.fix(factor, 2)
      if (Math.abs(factor - m) > 0.03) return null
      var mp = [], sn = {}
      sn[MF] = 1
      var addM = function (sub, why) { if (sub.some(function (k) { return k > 40 })) return; var f = fstr(els, sub); if (sn[f]) return; sn[f] = 1; mp.push({ text: h.f(f), why: why }) }
      addM(n, 'This is the empirical formula, which has a mass of only ' + MefS + ' g/mol. The molar mass, ' + MS + ' g/mol, is ' + m + ' times as large, so every subscript must be multiplied by ' + m + '.')
      addM(n.map(function (k, j) { return j === 0 ? k * m : k }), 'This multiplies only the first subscript by ' + m + '. A molecule contains ' + m + ' whole ' + EFm + ' units, so every subscript in the empirical formula is multiplied by ' + m + '.')
      // the two "wrong formula mass" mistakes are offered only when they lead to a nearly whole factor
      var zsum = n.reduce(function (t, k, j) { return t + k * el(els[j]).z }, 0), mz = Math.round(Mr / zsum)
      if (Math.abs(Mr / zsum - mz) <= 0.2) addM(n.map(function (k) { return k * mz }), 'This uses atomic numbers to find the mass of the empirical formula (' + zsum + ') and gets ' + MS + ' ÷ ' + zsum + ' ≈ ' + mz + '. The empirical-formula mass comes from atomic masses: ' + MefS + ' g/mol.')
      var once = r2(A.reduce(function (t, v) { return t + v }, 0)), mo = Math.round(Mr / once)
      if (Math.abs(Mr / once - mo) <= 0.2) addM(n.map(function (k) { return k * mo }), 'This adds one atom of each element (' + h.fix(once, 2) + ' g/mol) for the empirical-formula mass and gets a factor of ' + MS + ' ÷ ' + h.fix(once, 2) + ' ≈ ' + mo + '. With the subscripts included, ' + EFm + ' has a mass of ' + MefS + ' g/mol and the factor is ' + m + '.')
      addM(n.map(function (k) { return k + m }), 'This adds ' + m + ' to each subscript. The molecule contains ' + m + ' whole ' + EFm + ' units, so each subscript is multiplied by ' + m + ', not increased by ' + m + '.')
      var scale = '<p>Mass of the empirical formula ' + EFm + ': ' + mmWork(h, EF) + ' = ' + MefS + ' g/mol.</p><p>Molar mass ÷ empirical-formula mass = ' + MS + ' g/mol ÷ ' + MefS + ' g/mol = ' + FS + ' ≈ ' + m + ', so the molecule contains ' + m + ' empirical-formula units. Multiply every subscript by ' + m + ': the molecular formula is ' + MFm + '.</p>'
      return {
        difficulty: given ? 2 : 3,
        stem: given ? '<p>A compound has the empirical formula ' + EFm + ' and a molar mass of ' + MS + ' g/mol. What is the molecular formula of the compound?</p>'
          : '<p>A compound contains ' + dataList + ' by mass. The molar mass of the compound is ' + MS + ' g/mol. What is the molecular formula of the compound?</p>',
        correct: { text: MFm, why: 'The empirical formula ' + EFm + ' has a mass of ' + MefS + ' g/mol, and ' + MS + ' ÷ ' + MefS + ' = ' + FS + ', so every subscript is multiplied by ' + m + '.' },
        wrong: mp,
        solution: given ? '<p>A molecular formula is a whole-number multiple of the empirical formula. The multiple is found by comparing the molar mass with the mass of one empirical-formula unit.</p>' + scale
          : '<p>Assume 100.0 g. ' + molLine + '. Dividing by the smallest gives ' + ratioLine + (fractional ? ', and multiplying by ' + mult + ' gives whole numbers' : '') + ', so the empirical formula is ' + EFm + '.</p>' + scale,
        takeaway: 'Molecular formula = (empirical formula) × n, where n = molar mass ÷ empirical-formula mass.'
      }
    }
  })

  // =====================================================================================================================
  // 1.4  composition of mixtures
  // =====================================================================================================================
  var MIX = [
    { f: 'NaCl', name: 'sodium chloride', el: 'Cl', what: 'a mixture of sodium chloride, {F}, and sand' },
    { f: 'CaCO3', name: 'calcium carbonate', el: 'Ca', what: 'an antacid tablet that contains calcium carbonate, {F}, and an inactive binder' },
    { f: 'Fe2O3', name: 'iron(III) oxide', el: 'Fe', what: 'an iron ore that contains iron(III) oxide, {F}, and silicate rock' },
    { f: 'KCl', name: 'potassium chloride', el: 'K', what: 'a salt substitute that contains potassium chloride, {F}, and sodium chloride' },
    { f: 'KNO3', name: 'potassium nitrate', el: 'N', what: 'a fertilizer that contains potassium nitrate, {F}, and an inert filler' },
    { f: 'Al2O3', name: 'aluminum oxide', el: 'Al', what: 'an aluminum ore that contains aluminum oxide, {F}, and silicate rock' },
    { f: 'CuSO4', name: 'copper(II) sulfate', el: 'Cu', what: 'a mixture of copper(II) sulfate, {F}, and sodium sulfate' },
    { f: 'PbS', name: 'lead(II) sulfide', el: 'Pb', what: 'a lead ore that contains lead(II) sulfide, {F}, and quartz' },
    { f: 'ZnS', name: 'zinc sulfide', el: 'Zn', what: 'a zinc ore that contains zinc sulfide, {F}, and quartz' },
    { f: 'CaF2', name: 'calcium fluoride', el: 'F', what: 'a mineral sample that contains calcium fluoride, {F}, and quartz' },
    { f: 'TiO2', name: 'titanium(IV) oxide', el: 'Ti', what: 'a white pigment that contains titanium(IV) oxide, {F}, and a chalk filler' },
    { f: 'SnO2', name: 'tin(IV) oxide', el: 'Sn', what: 'a tin ore that contains tin(IV) oxide, {F}, and quartz' },
    { f: '(NH4)2SO4', name: 'ammonium sulfate', el: 'N', what: 'a lawn fertilizer that contains ammonium sulfate, {F}, and an inert filler' },
    { f: 'Cu2S', name: 'copper(I) sulfide', el: 'Cu', what: 'a copper ore that contains copper(I) sulfide, {F}, and silicate rock' },
    { f: 'MnO2', name: 'manganese(IV) oxide', el: 'Mn', what: 'a manganese ore that contains manganese(IV) oxide, {F}, and silicate rock' },
    { f: 'NaHCO3', name: 'sodium hydrogen carbonate', el: 'C', what: 'a mixture of sodium hydrogen carbonate, {F}, and sodium chloride' },
    { f: 'MgO', name: 'magnesium oxide', el: 'Mg', what: 'a mixture of magnesium oxide, {F}, and sand' },
    { f: 'KBr', name: 'potassium bromide', el: 'Br', what: 'a mixture of potassium bromide, {F}, and potassium nitrate' },
    { f: 'Cr2O3', name: 'chromium(III) oxide', el: 'Cr', what: 'a green pigment that contains chromium(III) oxide, {F}, and a chalk filler' },
    { f: 'BaSO4', name: 'barium sulfate', el: 'Ba', what: 'a mixture of barium sulfate, {F}, and sodium sulfate' }
  ]

  Gen.define({
    id: 'u1-mixture', topic: '1.4', also: ['1.3'], skill: 'calc', difficulty: 3, title: 'Composition of a mixture from elemental analysis; mass of an element in an impure sample',
    make: function (h) {
      var s = h.pick(MIX), F = h.f(s.f), at = h.atoms(s.f), k = at[s.el], t = total(at), A = h.mass(s.el), M = r2(h.mm(s.f)), MS = h.fix(M, 2), X = lname(s.el), AS = el(s.el).mass
      // f4: the mass fraction as printed in the solution; fx: the same fraction from the molar mass with all of its digits
      var f = k * A / M, f4 = h.roundSig(f, 4), fx = k * A / h.mm(s.f), fS = h.sig(f, 4), what = s.what.replace('{F}', F), kA = (k > 1 ? k + '(' + AS + ')' : AS)
      var fracLine = 'Mass fraction of ' + X + ' in ' + F + ': ' + kA + ' ÷ ' + MS + ' = ' + fS
      // the other element with the largest share of the compound's mass (for the "wrong element" mistake)
      var oth = Object.keys(at).filter(function (e) { return e !== s.el }).sort(function (a, b) { return at[b] * h.mass(b) - at[a] * h.mass(a) })[0], fo = at[oth] * h.mass(oth) / M
      var mode = h.pick(['pct', 'mass', 'element'])

      if (mode === 'element') {
        var m = h.step(5, 80, 0.5), P = h.step(35, 96, 0.5), mS = h.sig(m, 3), PS = h.sig(P, 3), mc = m * P / 100, me = mc * f
        var g3 = function (v) { return h.sig(v, 3) + ' g' }
        // the answer must not change when a student uses the rounded values printed in the solution
        if (!agree(h, me, h.roundSig(mc, 4) * f4) || !agree(h, me, mc * fx)) return null
        return {
          difficulty: 2,
          stem: '<p>' + cap(what) + ' is ' + PS + '% ' + F + ' by mass. The ' + s.name + ' is the only substance in the mixture that contains ' + X + '. What mass of ' + X + ' is contained in ' + art(mS) + ' ' + mS + ' g sample of the mixture?</p>',
          correct: { text: g3(me), v: me, why: 'The sample contains ' + mS + ' g × ' + h.fix(P / 100, 3) + ' = ' + h.sig(mc, 4) + ' g of ' + F + ', and ' + X + ' makes up ' + kA + ' ÷ ' + MS + ' = ' + fS + ' of the mass of ' + F + '.' },
          wrong: apart(me, [
            { text: g3(mc), v: mc, why: 'This is the mass of ' + F + ' in the sample, ' + mS + ' g × ' + h.fix(P / 100, 3) + '. Only a fraction ' + fS + ' of that mass is ' + X + '; the rest is the other elements in the compound.' },
            { text: g3(m * f), v: m * f, why: 'This treats the whole ' + mS + ' g sample as ' + F + '. Only ' + PS + '% of the sample is ' + F + ', so the mass must also be multiplied by ' + h.fix(P / 100, 3) + '.' },
            k > 1 ? { text: g3(mc * A / M), v: mc * A / M, why: 'This uses one ' + X + ' atom per formula unit, ' + AS + ' ÷ ' + MS + '. The formula ' + F + ' contains ' + k + ' ' + X + ' atoms, so the mass fraction is ' + kA + ' ÷ ' + MS + ' = ' + fS + '.' } : null,
            { text: g3(m * (1 - P / 100) * f), v: m * (1 - P / 100) * f, why: 'This uses ' + h.sig(100 - P, 3) + '%, the part of the sample that is not ' + F + '. The ' + X + ' is found only in the ' + PS + '% of the sample that is ' + F + '.' },
            { text: g3(mc * k / t), v: mc * k / t, why: 'This uses the fraction of the atoms in ' + F + ' that are ' + X + ' atoms, ' + k + ' out of ' + t + '. A mass calculation needs the fraction by mass, ' + kA + ' ÷ ' + MS + ' = ' + fS + '.' },
            { text: g3(mc * (1 - f)), v: mc * (1 - f), why: 'This is the mass of the other elements in the ' + F + '. The mass fraction of ' + X + ' is ' + fS + ', not ' + h.sig(1 - f, 4) + '.' },
            { text: g3(m * f / (P / 100)), v: m * f / (P / 100) < m ? m * f / (P / 100) : NaN, why: 'This divides by ' + h.fix(P / 100, 3) + ' instead of multiplying. Only ' + PS + '% of the sample is ' + F + ', so the mass of ' + F + ' is smaller than the mass of the sample.' }
          ], 0.04),
          solution: '<p>Mass of ' + F + ' in the sample: ' + mS + ' g × ' + h.fix(P / 100, 3) + ' = ' + h.sig(mc, 4) + ' g.</p><p>' + fracLine + ', using the molar mass ' + mmWork(h, s.f) + ' = ' + MS + ' g/mol.</p><p>Mass of ' + X + ': ' + h.sig(mc, 4) + ' g × ' + fS + ' = ' + h.sig(me, 3) + ' g. The rest of the sample contains no ' + X + '.</p>',
          takeaway: 'For an impure sample, apply two fractions in turn: the fraction of the sample that is the compound, then the mass fraction of the element in the compound.'
        }
      }

      // percent of the compound in the mixture from the amount of one element
      var P0 = h.step(20, 75, 0.5), byMass = mode === 'mass', xp, stem, lead, ms, mel
      if (byMass) {
        ms = h.step(1.5, 12, 0.25); mel = h.roundSig(ms * P0 / 100 * f, 3); xp = mel / ms * 100
        stem = '<p>' + cap(art(h.fix(ms, 2))) + ' ' + h.fix(ms, 2) + ' g sample of ' + what + ' is found to contain ' + h.sig(mel, 3) + ' g of ' + X + '. The ' + s.name + ' is the only substance in the sample that contains ' + X + '. What is the mass percent of ' + F + ' in the sample?</p>'
        lead = '<p>Mass percent of ' + X + ' in the sample: ' + h.sig(mel, 3) + ' g ÷ ' + h.fix(ms, 2) + ' g × 100 = ' + h.sig(xp, 4) + '%.</p>'
      } else {
        xp = h.roundSig(P0 * f, 3)
        stem = '<p>' + cap(what) + ' is analyzed and found to be ' + h.sig(xp, 3) + '% ' + X + ' by mass. The ' + s.name + ' is the only substance in the mixture that contains ' + X + '. What is the mass percent of ' + F + ' in the mixture?</p>'
        lead = ''
      }
      var Pc = xp / f, XS = h.sig(xp, byMass ? 4 : 3)
      if (!agree(h, Pc, (byMass ? h.roundSig(xp, 4) : xp) / f4) || !agree(h, Pc, xp / fx)) return null
      var pc = function (v) { return h.sig(v, 3) + '%' }, lim = function (v) { return v < 99 ? v : NaN }
      var pool = [
        { text: pc(xp * f), v: xp * f, why: 'This multiplies ' + XS + '% by the mass fraction of ' + X + ' in ' + F + ', ' + fS + '. The compound weighs more than the ' + X + ' it contains, so the percentage must be divided by ' + fS + '.' },
        { text: pc(100 - Pc), v: 100 - Pc, why: 'This is the percentage of the sample that is not ' + F + ', 100% − ' + h.sig(Pc, 3) + '%. The question asks for the percentage of ' + F + ' itself.' },
        { text: pc(xp / (k / t)), v: lim(xp / (k / t)), why: 'This uses the fraction of the atoms in ' + F + ' that are ' + X + ' atoms, ' + k + ' out of ' + t + '. A mass percent needs the fraction by mass, ' + kA + ' ÷ ' + MS + ' = ' + fS + '.' },
        { text: pc(Pc - xp), v: Pc - xp, why: 'This is only the mass of the other elements that are combined with the ' + X + '. The mass of ' + F + ' includes the ' + X + ' as well: ' + h.sig(Pc - xp, 3) + '% + ' + XS + '%.' },
        k > 1 ? { text: pc(xp * M / A), v: lim(xp * M / A), why: 'This uses one ' + X + ' atom per formula unit, ' + AS + ' ÷ ' + MS + '. The formula ' + F + ' contains ' + k + ' ' + X + ' atoms, so the mass fraction is ' + kA + ' ÷ ' + MS + ' = ' + fS + '.' } : null,
        { text: pc(xp / fo), v: lim(xp / fo), why: 'This divides by the mass fraction of ' + lname(oth) + ' in ' + F + ', ' + h.sig(fo, 4) + '. The element that was measured is ' + X + ', whose mass fraction in ' + F + ' is ' + fS + '.' }
      ]
      if (byMass) {
        pool.unshift({ text: pc(xp), v: xp, why: 'This is the mass percent of ' + X + ' in the sample, ' + h.sig(mel, 3) + ' g ÷ ' + h.fix(ms, 2) + ' g. The ' + F + ' has a greater mass than the ' + X + ' it contains, because ' + X + ' is only ' + fS + ' of the mass of ' + F + '.' })
      }
      return {
        stem: stem,
        correct: { text: pc(Pc), v: Pc, why: X.charAt(0).toUpperCase() + X.slice(1) + ' makes up ' + kA + ' ÷ ' + MS + ' = ' + fS + ' of the mass of ' + F + ', so a sample that is ' + XS + '% ' + X + ' must be ' + XS + '% ÷ ' + fS + ' = ' + h.sig(Pc, 3) + '% ' + F + '.' },
        wrong: apart(Pc, pool, 0.04),
        solution: lead + '<p>' + fracLine + ', using the molar mass ' + mmWork(h, s.f) + ' = ' + MS + ' g/mol.</p><p>All of the ' + X + ' comes from the ' + F + ', so 100 g of the mixture contains ' + XS + ' g of ' + X + ', which requires ' + XS + ' g ÷ ' + fS + ' = ' + h.sig(Pc, 3) + ' g of ' + F + '.</p><p>The mixture is ' + h.sig(Pc, 3) + '% ' + F + ' by mass.</p>',
        takeaway: 'When only one component contains an element, percent of the component = percent of the element ÷ mass fraction of the element in that component.'
      }
    }
  })
  // =====================================================================================================================
  // 1.5  electron configurations of atoms and ions
  // =====================================================================================================================
  var FILL = ['1s', '2s', '2p', '3s', '3p', '4s', '3d', '4p'], CAPS = { s: 2, p: 6, d: 10 }
  var LOSE = ['4p', '4s', '3d', '3p', '3s', '2p', '2s', '1s']   // electrons leave the subshell of highest n first
  function aufbau(ne) { var o = {}; FILL.forEach(function (s) { var c = Math.min(ne, CAPS[s.charAt(1)]); o[s] = c; ne -= c }); return o }
  function lose(o, q, order) { var c = {}, k; for (k in o) c[k] = o[k]; (order || LOSE).forEach(function (s) { var x = Math.min(q, c[s]); c[s] -= x; q -= x }); return c }
  function sup(s, k) { return s + '<sup>' + k + '</sup>' }
  function cfg(o) { return FILL.filter(function (s) { return o[s] > 0 }).map(function (s) { return sup(s, o[s]) }).join('') }
  /** Noble-gas shorthand, used in explanations: [Ar]3d<sup>6</sup>. A bare noble-gas configuration is written from the previous core. */
  function brief(o) {
    var cores = [['[Ar]', 5], ['[Ne]', 3], ['[He]', 1]], i, j
    for (i = 0; i < cores.length; i++) {
      var full = true, rest = ''
      for (j = 0; j < FILL.length; j++) { if (j < cores[i][1]) { if (o[FILL[j]] !== CAPS[FILL[j].charAt(1)]) full = false } else if (o[FILL[j]] > 0) rest += sup(FILL[j], o[FILL[j]]) }
      if (full && rest) return cores[i][0] + rest
    }
    return cfg(o)
  }
  function unpaired(o) { var u = 0; FILL.forEach(function (s) { var c = o[s], m = CAPS[s.charAt(1)]; u += c <= m / 2 ? c : m - c }); return u }
  function ionLabel(sym, q) { return q === 0 ? sym : sym + '<sup>' + (Math.abs(q) > 1 ? Math.abs(q) : '') + (q > 0 ? '+' : '−') + '</sup>' }
  function species(sym, q) { var z = el(sym).z, o = q > 0 ? lose(aufbau(z), q) : aufbau(z - q); return { sym: sym, z: z, q: q, e: z - q, o: o, cfg: cfg(o), label: ionLabel(sym, q) } }
  function electrons(k) { return k + (k === 1 ? ' electron' : ' electrons') }
  var NOAUFBAU = { Cr: 1, Cu: 1 }   // ground-state exceptions: the neutral atoms are never used
  /** Actual ground state of a neutral atom (Cr 4s1 3d5, Cu 4s1 3d10): used to build distractors for Cr and Cu ions, so that no
      explanation implies that neutral Cr is 4s2 3d4 or that Cu+ is 4s1 3d9. */
  function groundNeutral(sym) { var o = aufbau(el(sym).z); if (sym === 'Cr') { o['4s'] = 1; o['3d'] = 5 } if (sym === 'Cu') { o['4s'] = 1; o['3d'] = 10 } return o }
  var ATOMS = Ref.elements.slice(0, 36).filter(function (e) { return !NOAUFBAU[e.sym] }).map(function (e) { return species(e.sym, 0) })
  var IONS = [['Li', 1], ['Be', 2], ['N', -3], ['O', -2], ['F', -1], ['Na', 1], ['Mg', 2], ['Al', 3], ['P', -3], ['S', -2], ['Cl', -1], ['K', 1], ['Ca', 2], ['Sc', 3], ['Ti', 2], ['Ti', 4],
    ['V', 2], ['V', 3], ['Cr', 2], ['Cr', 3], ['Mn', 2], ['Fe', 2], ['Fe', 3], ['Co', 2], ['Co', 3], ['Ni', 2], ['Cu', 2], ['Zn', 2], ['Ga', 3], ['Se', -2], ['Br', -1]].map(function (p) { return species(p[0], p[1]) })
  var ALLSP = ATOMS.concat(IONS)
  function isTM(z) { return z >= 21 && z <= 30 }
  function atomOf(sym) { return ATOMS.filter(function (a) { return a.sym === sym })[0] }

  Gen.define({
    id: 'u1-config', topic: '1.5', skill: 'concept', difficulty: 2, title: 'Ground-state electron configurations of atoms and ions',
    make: function (h) {
      var mode = h.pick(['ion', 'ion', 'which', 'which', 'which', 'unpaired', 'unpaired', 'valence'])

      if (mode === 'ion') {
        // configuration of a given ion
        var T = h.pick(IONS), q = T.q, a = Math.abs(q), nm = lname(T.sym), neutral = groundNeutral(T.sym), tm = isTM(T.z), pool = [], seen = {}
        seen[T.cfg] = 1
        var add = function (c, why) { if (seen[c]) return; seen[c] = 1; pool.push({ text: c, why: why }) }
        var has = 'This configuration has '
        if (q > 0) {
          if (tm) {
            add(cfg(lose(neutral, q, ['3d', '4s', '3p'])), 'This removes the electrons from the 3d subshell and keeps the 4s electrons. When a transition-metal atom forms a cation, the 4s electrons, which are in the highest occupied shell, are removed first.')
            if (!NOAUFBAU[T.sym] && neutral['3d'] >= q - 1 && q >= 2) { var sp = lose(neutral, 1, ['4s']); sp = lose(sp, q - 1, ['3d']); add(cfg(sp), 'This removes only one of the two 4s electrons and takes the other ' + electrons(q - 1).replace(/^1 /, '') + ' from 3d. The 4s subshell is emptied completely before any 3d electron is removed.') }
          } else if (T.z > 4) {
            var inner = T.z > 18 ? '3p' : '2p', outer = T.z > 30 ? '4s and 4p' : T.z > 18 ? '4s' : T.z > 12 ? '3s and 3p' : T.z > 10 ? '3s' : '2s'
            add(cfg(lose(neutral, q, [inner])), 'This removes the ' + electrons(q) + ' from the inner ' + inner + ' subshell and leaves the outer electrons in place. A cation forms by losing its valence electrons, here the ' + outer + ' electrons.')
          }
          add(cfg(neutral), has + electrons(T.z) + ', the number in a neutral ' + nm + ' atom. The ' + T.label + ' ion has lost ' + electrons(a) + ', so it has only ' + T.e + '.')
          add(cfg(aufbau(T.z + q)), has + electrons(T.z + q) + ', ' + a + ' more than a neutral ' + nm + ' atom. A positive charge means that electrons have been removed, leaving ' + T.e + '.')
          if (q >= 2) add(cfg(lose(neutral, q - 1)), has + electrons(T.e + 1) + ', which is correct for a charge of ' + (q - 1) + '+. A charge of ' + q + '+ means that ' + electrons(q) + ' have been removed from the ' + T.z + ' of the neutral atom.')
          if (T.e > 1) add(cfg(lose(neutral, q + 1)), has + electrons(T.e - 1) + ', which is correct for a charge of ' + (q + 1) + '+. A charge of ' + q + '+ means that only ' + electrons(q) + ' have been removed from the ' + T.z + ' of the neutral atom.')
        } else {
          var nextS = T.z > 30 ? '5s' : T.z > 12 ? '4s' : '3s', valP = T.z > 30 ? '4p' : T.z > 12 ? '3p' : '2p'
          add(cfg(neutral) + (T.z > 30 ? sup('5s', a) : a <= 2 ? sup(nextS, a) : sup(nextS, 2) + sup(nextS.charAt(0) + 'p', a - 2)), 'This puts the added electrons in a new shell while the ' + valP + ' subshell still has room. In the ground state the extra electrons complete the ' + valP + ' subshell first.')
          add(cfg(neutral), has + electrons(T.z) + ', the number in a neutral ' + nm + ' atom. The ' + T.label + ' ion has gained ' + electrons(a) + ', so it has ' + T.e + '.')
          add(cfg(aufbau(T.z - a)), has + electrons(T.z - a) + ', ' + a + ' fewer than a neutral ' + nm + ' atom. A negative charge means that electrons have been added, giving ' + T.e + '.')
          if (a >= 2) add(cfg(aufbau(T.e - 1)), has + electrons(T.e - 1) + ', which is correct for a charge of ' + (a - 1) + '−. A charge of ' + a + '− means that ' + electrons(a) + ' have been added to the ' + T.z + ' of the neutral atom.')
          if (T.z <= 30) add(cfg(aufbau(T.e + 1)), has + electrons(T.e + 1) + ', which is correct for a charge of ' + (a + 1) + '−. A charge of ' + a + '− means that only ' + electrons(a) + ' have been added to the ' + T.z + ' of the neutral atom.')
        }
        // configurations all start with "1s", so they have no natural order: give them a random one
        var ranks = h.shuffle([1, 2, 3, 4, 5, 6, 7, 8].slice(0, pool.length + 1))
        pool.forEach(function (w, i) { w.v = ranks[i + 1] })
        var neutralText = NOAUFBAU[T.sym] ? 'A neutral ' + nm + ' atom has ' + T.z + ' electrons, with its outermost electrons in the 4s subshell.' : 'A neutral ' + nm + ' atom (Z = ' + T.z + ') has the configuration ' + cfg(neutral) + '.'
        return {
          stem: '<p>Which of the following is the ground-state electron configuration of the ' + T.label + ' ion?</p>',
          correct: { text: T.cfg, v: ranks[0], why: q > 0 ? 'The ion has ' + T.z + ' − ' + q + ' = ' + T.e + ' electrons, and the ' + electrons(q) + ' removed come from the occupied subshell of highest <i>n</i>' + (tm ? ', so 4s is emptied before 3d.' : '.') : 'The ion has ' + T.z + ' + ' + a + ' = ' + T.e + ' electrons, and the ' + electrons(a) + ' gained go into the partly filled ' + (T.z > 30 ? '4p' : T.z > 12 ? '3p' : '2p') + ' subshell.' },
          wrong: pool,
          solution: '<p>' + neutralText + '</p>' + (q > 0
            ? '<p>A charge of ' + q + '+ means that ' + electrons(q) + ' have been removed, leaving ' + T.e + '. Electrons are removed from the occupied subshell with the highest principal quantum number first' + (tm ? ': for a transition metal that is 4s, even though 4s filled before 3d. After the 4s subshell is empty, any further electrons come from 3d' : '') + '.</p>'
            : '<p>A charge of ' + a + '− means that ' + electrons(a) + ' have been added, giving ' + T.e + '. The added electrons go into the lowest-energy subshell that still has room, which is the partly filled p subshell of the valence shell.</p>') +
            '<p>The configuration of ' + T.label + ' is ' + T.cfg + '.</p>',
          takeaway: tm ? 'Transition-metal atoms lose their 4s electrons before their 3d electrons when they form cations.' : 'Write the neutral atom first, then remove electrons from the highest shell for a cation or add them to the valence shell for an anion.'
        }
      }

      if (mode === 'which') {
        // which species has the configuration shown
        var W = h.pick(ALLSP.filter(function (s) { return s.e >= 3 })), cands = [], used = {}, wn = lname(W.sym)
        used[W.label] = 1
        var push = function (s, why) { if (!s || s.cfg === W.cfg || used[s.label]) return; used[s.label] = 1; cands.push({ text: s.label, why: why }) }
        var count = function (s) { return s.e === W.e ? 'also has ' + electrons(s.e) : 'has ' + electrons(s.e) + ', ' + Math.abs(s.e - W.e) + (s.e > W.e ? ' more' : ' fewer') + ' than the ' + W.e + ' in the configuration shown' }
        // same number of electrons but a different arrangement (transition metals)
        ALLSP.forEach(function (s) {
          if (s.e !== W.e || s.cfg === W.cfg) return
          push(s, s.q > 0 ? s.label + ' also has ' + electrons(s.e) + ', but ' + (isTM(s.z) ? 'a transition-metal cation has lost its 4s electrons' : 'this cation has lost its 4s and 4p electrons') + ', so its configuration is ' + brief(s.o) + '. Counting electrons alone does not identify the species.'
            : 'A neutral ' + s.sym + ' atom also has ' + electrons(s.e) + ', but in a neutral atom the 4s subshell is filled before 3d, so its configuration is ' + brief(s.o) + '. Counting electrons alone does not identify the species.')
        })
        if (W.q !== 0) {
          var par = atomOf(W.sym)
          if (par) push(par, 'A neutral ' + wn + ' atom ' + count(par) + '. Its configuration is ' + brief(par.o) + '; the configuration shown is what remains after ' + wn + ' has ' + (W.q > 0 ? 'lost ' : 'gained ') + electrons(Math.abs(W.q)) + '.')
        }
        IONS.forEach(function (s) {
          if (s.sym === W.sym && s.q !== W.q) push(s, s.label + ' is ' + wn + ' that has ' + (s.q > 0 ? 'lost ' : 'gained ') + electrons(Math.abs(s.q)) + ', so it ' + count(s) + '. Its configuration is ' + brief(s.o) + '.')
        })
        // same group (and charge), neighboring period
        var col = el(W.sym).col, row = el(W.sym).row
        ALLSP.forEach(function (s) {
          if (s.q === W.q && s.sym !== W.sym && el(s.sym).col === col && Math.abs(el(s.sym).row - row) === 1 && s.z > 2) push(s, s.label + ' is in the same group, so its outer-shell pattern is the same, but it ' + count(s) + '. Its configuration is ' + brief(s.o) + '.')
        })
        // one electron more or fewer, same kind of species
        ALLSP.forEach(function (s) {
          if (s.q === W.q && Math.abs(s.e - W.e) === 1 && (W.q === 0 || isTM(s.z))) push(s, s.label + ' ' + count(s) + '. Its configuration is ' + brief(s.o) + '.')
        })
        if (cands.length < 3) return null
        var noS = W.q > 0 && isTM(W.z) && W.o['3d'] > 0
        return {
          stem: '<p>Which of the following species has the ground-state electron configuration ' + W.cfg + '?</p>',
          correct: { text: W.label, why: W.q === 0 ? 'The superscripts add up to ' + W.e + ' electrons, the number in a neutral ' + wn + ' atom (Z = ' + W.z + '), and the subshells are filled in order of increasing energy.'
            : W.q > 0 ? 'A ' + wn + ' atom (Z = ' + W.z + ') that has lost ' + electrons(W.q) + ' has ' + W.e + ' electrons, and ' + (isTM(W.z) ? 'a transition-metal atom loses its 4s electrons before any 3d electrons.' : 'the electrons lost are those in the highest occupied shell.')
              : 'A ' + wn + ' atom (Z = ' + W.z + ') that has gained ' + electrons(-W.q) + ' has ' + W.e + ' electrons, which fill its valence p subshell.' },
          wrong: cands,
          solution: '<p>Add the superscripts: the configuration shown contains ' + W.e + ' electrons. A species matches only if it has ' + W.e + ' electrons <i>and</i> those electrons are arranged this way.</p><p>' +
            (noS ? 'The configuration has 3d electrons but no 4s electrons. A neutral atom fills 4s before 3d, so this must be a transition-metal cation, which loses its 4s electrons first. ' : '') +
            (W.q === 0 ? 'A neutral atom with ' + W.e + ' electrons has atomic number ' + W.z + ', which is ' + wn + ', and filling the subshells in order of increasing energy gives exactly this configuration.'
              : cap(wn) + ' has atomic number ' + W.z + ', so ' + W.label + ' has ' + W.z + (W.q > 0 ? ' − ' + W.q : ' + ' + (-W.q)) + ' = ' + W.e + ' electrons. ' + (W.q > 0 ? (isTM(W.z) ? 'Removing ' + electrons(W.q) + ' from the neutral atom, 4s before 3d,' : 'Removing the ' + electrons(W.q) + ' of highest <i>n</i> from the neutral atom') : 'Adding ' + electrons(-W.q) + ' to the valence shell of the neutral atom') + ' gives ' + brief(W.o) + ', the configuration shown.') + '</p>',
          takeaway: 'To match a species to a configuration, count the electrons and check the arrangement; cations of transition metals have no 4s electrons.'
        }
      }

      if (mode === 'unpaired') {
        var okU = ALLSP.filter(function (s) { return unpaired(s.o) > 0 && s.z >= 5 && (s.q === 0 ? el(s.sym).col >= 3 && el(s.sym).col <= 17 : isTM(s.z)) })
        var U = h.pick(okU), u = unpaired(U.o), un = lname(U.sym), sub = FILL.filter(function (s) { return U.o[s] > 0 && U.o[s] < CAPS[s.charAt(1)] })[0], c = U.o[sub], full = CAPS[sub.charAt(1)], orb = full / 2
        var who = U.q === 0 ? 'a ground-state atom of ' + un + ' (' + U.sym + ')' : 'a ground-state ' + U.label + ' ion'
        var wr = [], have = {}
        have[u] = 1
        var addU = function (v, why) { if (v < 0 || have[v]) return; have[v] = 1; wr.push({ text: String(v), v: v, why: why }) }
        addU(c % 2, 'This pairs the ' + sub + ' electrons two to an orbital as far as possible. By Hund’s rule, the ' + orb + ' orbitals of the ' + sub + ' subshell each receive one electron before any orbital receives a second.')
        if (U.q > 0) {
          var dfirst = lose(groundNeutral(U.sym), U.q, ['3d', '4s'])
          addU(unpaired(dfirst), 'This removes the electrons from 3d and keeps the 4s ' + (dfirst['4s'] === 2 ? 'pair' : 'electron') + ', which would leave ' + brief(dfirst) + '. A transition-metal cation loses its 4s electrons first, so ' + U.label + ' is ' + brief(U.o) + '.')
          if (!NOAUFBAU[U.sym]) addU(unpaired(aufbau(U.z)), 'This is the number of unpaired electrons in a neutral ' + un + ' atom, ' + brief(aufbau(U.z)) + '. The ion has lost ' + electrons(U.q) + ' and is ' + brief(U.o) + '.')
          addU(U.q, 'This is the charge of the ion, which counts the electrons that were removed. The unpaired electrons are found from the ' + brief(U.o) + ' configuration that remains.')
        }
        addU(c, 'This counts all ' + c + ' electrons in the ' + sub + ' subshell. With ' + c + ' electrons in ' + orb + ' orbitals, ' + (c - u) + ' of them are paired and only ' + u + (u === 1 ? ' occupies' : ' occupy') + ' an orbital alone.')
        addU(full - c, 'This counts the ' + (full - c) + ' vacancies in the ' + sub + ' subshell. ' + (c === 1 ? 'The 1 electron present is alone in its orbital, so it is unpaired.' : 'The ' + c + ' electrons present occupy separate orbitals with parallel spins, so all ' + c + ' are unpaired.'))
        if (U.q === 0) addU(c + 2, 'This includes the two ' + (isTM(U.z) ? '4s' : sub.charAt(0) + 's') + ' electrons. Those two electrons share one orbital with opposite spins, so they are paired; only ' + sub + ' electrons are unpaired.')
        addU(orb, 'This is the number of orbitals in the ' + sub + ' subshell. With ' + electrons(c) + ' in those ' + orb + ' orbitals, only ' + u + ' of the orbitals ' + (u === 1 ? 'holds' : 'hold') + ' a single electron.')
        addU(full, 'This is the number of electrons that the ' + sub + ' subshell can hold. It contains ' + electrons(c) + ', of which ' + u + (u === 1 ? ' is' : ' are') + ' unpaired.')
        wr = wr.slice(0, 6)
        var boxes = []
        for (var bi = 0; bi < orb; bi++) boxes.push(bi < c - orb ? 'ud' : bi < c ? 'u' : '')
        return {
          stem: '<p>How many unpaired electrons are in ' + who + '?</p>',
          correct: { text: String(u), v: u, why: 'The configuration is ' + brief(U.o) + '. ' + (c === 1 ? 'The single electron in the ' + sub + ' subshell has no partner, so it is unpaired.' : 'By Hund’s rule the ' + c + ' electrons in the ' + sub + ' subshell spread over its ' + orb + ' orbitals before pairing, which leaves ' + u + ' unpaired.') },
          wrong: wr,
          solution: '<p>' + (U.q === 0 ? cap(un) + ' has ' + U.z + ' electrons, and its ground-state configuration is ' + U.cfg + ' (' + brief(U.o) + ').'
            : 'A neutral ' + un + ' atom has ' + U.z + ' electrons. Removing ' + electrons(U.q) + ', 4s before 3d, gives ' + U.label + ' the configuration ' + brief(U.o) + '.') + ' Every filled subshell contains only paired electrons, so only the ' + sub + ' subshell matters.</p><p>The ' + sub + ' subshell has ' + orb + ' orbitals. By Hund’s rule each orbital receives one electron before any orbital receives a second. Placing ' + electrons(c) + ' gives ' +
            (c > orb ? (c - orb) + ' filled ' + (c - orb === 1 ? 'orbital' : 'orbitals') + ' and ' + u + ' half-filled ' + (u === 1 ? 'orbital' : 'orbitals') : c + ' half-filled ' + (c === 1 ? 'orbital' : 'orbitals') + (orb - c ? ' and ' + (orb - c) + ' empty' : '')) + ', so there ' + (u === 1 ? 'is 1 unpaired electron' : 'are ' + u + ' unpaired electrons') + '.</p>',
          takeaway: 'Only a partly filled subshell has unpaired electrons: fill its orbitals singly first (Hund’s rule), then pair.'
        }
      }

      // valence electrons of a main-group atom
      var V = h.pick(ATOMS.filter(function (s) { return s.z >= 5 && (el(s.sym).col <= 2 || el(s.sym).col >= 13) && !(s.z < 11 && el(s.sym).col <= 2) }))
      var E = el(V.sym), n = E.row, s2 = V.o[n + 's'], p = V.o[n + 'p'] || 0, val = s2 + p, vn = lname(V.sym), vw = [], got = {}
      got[val] = 1
      var addV = function (v, why) { if (v <= 0 || got[v]) return; got[v] = 1; vw.push({ text: String(v), v: v, why: why }) }
      if (p) addV(p, 'This counts only the ' + electrons(p) + ' in the ' + n + 'p subshell. The two ' + n + 's electrons are in the same shell, <i>n</i> = ' + n + ', and are valence electrons as well.')
      if (E.col >= 13) addV(E.col, 'This is the group number, ' + E.col + '. For groups 13–18 the number of valence electrons is the group number minus 10' + (n === 4 ? '; the ten 3d electrons belong to the inner <i>n</i> = 3 shell.' : '.'))
      addV(n, 'This is the period number, which tells how many shells are occupied (the highest <i>n</i> is ' + n + '). It is not the number of electrons in that outer shell.')
      addV(V.z - val, 'This is the number of core electrons, ' + V.z + ' − ' + val + '. The valence electrons are the ' + val + ' in the outermost shell, <i>n</i> = ' + n + '.')
      addV(V.z, 'This counts every electron in the atom. Only the electrons in the outermost occupied shell, <i>n</i> = ' + n + ', are valence electrons; the other ' + (V.z - val) + ' are core electrons.')
      if (p) addV(s2, 'This counts only the two ' + n + 's electrons. The ' + electrons(p) + ' in the ' + n + 'p subshell ' + (p === 1 ? 'is' : 'are') + ' in the same shell and ' + (p === 1 ? 'is' : 'are') + ' also valence electrons.')
      if (p && unpaired(V.o)) addV(unpaired(V.o), 'This counts only the unpaired electrons. Paired electrons in the outermost shell are valence electrons too, so all ' + val + ' electrons with <i>n</i> = ' + n + ' are counted.')
      return {
        difficulty: 1,
        stem: '<p>How many valence electrons does a ground-state atom of ' + vn + ' (' + V.sym + ') have?</p>',
        correct: { text: String(val), v: val, why: 'The configuration is ' + brief(V.o) + ', and the outermost occupied shell, <i>n</i> = ' + n + ', holds ' + (p ? s2 + ' + ' + p + ' = ' + val : val) + ' ' + (val === 1 ? 'electron' : 'electrons') + '.' },
        wrong: vw.slice(0, 6),
        solution: '<p>' + cap(vn) + ' has atomic number ' + V.z + ', so a neutral atom has ' + V.z + ' electrons. Its ground-state configuration is ' + V.cfg + ' (' + brief(V.o) + ').</p><p>For a main-group element the valence electrons are the electrons in the outermost occupied shell, here <i>n</i> = ' + n + ': ' + (p ? sup(n + 's', s2) + sup(n + 'p', p) + ', which is ' + s2 + ' + ' + p + ' = ' + val + ' electrons' : sup(n + 's', s2) + ', which is ' + electrons(val)) + '. The other ' + (V.z - val) + ' electrons are core electrons' + (n === 4 && p ? ', including the ten 3d electrons' : '') + '.</p>',
        takeaway: 'For a main-group atom, the valence electrons are the s and p electrons of the highest occupied shell; inner shells and filled d subshells are core.'
      }
    }
  })

  // =====================================================================================================================
  // 1.6  photoelectron spectroscopy
  // =====================================================================================================================
  // Binding energies in MJ/mol (1s, 2s, 2p, 3s, 3p, 4s), from the table in docs/AUTHOR_GUIDE.md.
  var PES = { Li: [6.26, 0.52], Be: [11.5, 0.90], B: [19.3, 1.36, 0.80], C: [28.6, 1.72, 1.09], N: [39.6, 2.45, 1.40], O: [52.6, 3.12, 1.31], F: [67.2, 3.88, 1.68], Ne: [84.0, 4.68, 2.08],
    Na: [104, 6.84, 3.67, 0.50], Mg: [126, 9.07, 5.31, 0.74], Al: [151, 12.1, 7.79, 1.09, 0.58], Si: [178, 15.1, 10.3, 1.46, 0.79], P: [208, 18.7, 13.5, 1.95, 1.01], S: [239, 22.7, 16.5, 2.05, 1.00],
    Cl: [273, 26.8, 20.2, 2.44, 1.25], Ar: [309, 31.5, 24.1, 2.82, 1.52], K: [347, 37.1, 29.1, 3.93, 2.38, 0.42], Ca: [390, 42.7, 34.0, 4.65, 2.90, 0.59] }
  var PSUB = ['1s', '2s', '2p', '3s', '3p', '4s'], PSYM = Object.keys(PES)
  function beText(h, be) { return be < 1 ? h.fix(be, 2) : h.sig(be, 3) }
  function pesData(h, sym, labels, showBE) {
    var z = el(sym).z, o = aufbau(z), be = PES[sym], peaks = be.map(function (b, i) { return { be: b, n: o[PSUB[i]] } })
    var words = ['', 'one', 'two', 'three', 'four', 'five', 'six'][peaks.length]
    var alt = 'Photoelectron spectrum with ' + words + ' peaks, listed from left (highest binding energy) to right: ' + join(peaks.map(function (p, i) { return (labels ? 'peak ' + labels[i] + (showBE ? ' at ' : '') : '') + (showBE ? beText(h, p.be) + ' MJ/mol' : '') + ' (relative height ' + p.n + ')' }))
    var fig = { type: 'pes', alt: alt, peaks: peaks, showBE: showBE }
    if (labels) fig.peakLabels = labels
    return { z: z, o: o, peaks: peaks, fig: fig, heights: peaks.map(function (p) { return p.n }), subs: PSUB.slice(0, peaks.length) }
  }

  Gen.define({
    id: 'u1-pes', topic: '1.6', also: ['1.5'], skill: 'data', difficulty: 2, title: 'Reading a photoelectron spectrum: element, valence electrons, peak assignment',
    make: function (h) {
      var mode = h.pick(['identify', 'valence', 'peak', 'subshell', 'subshell'])

      if (mode === 'identify' || mode === 'valence') {
        var sym = h.pick(mode === 'identify' ? PSYM : PSYM.slice(2)), d = pesData(h, sym, null, true), E = el(sym), np = d.peaks.length, hs = d.heights
        var sumText = hs.join(' + ') + ' = ' + d.z, conf = d.subs.map(function (s, i) { return sup(s, hs[i]) }).join('')
        var read = '<p>Each peak is one subshell, and its height is proportional to the number of electrons in that subshell. From left to right (highest binding energy first) the peaks are ' + join(d.subs.map(function (s, i) { return s + ' (height ' + hs[i] + ')' })) + ', so the configuration is ' + conf + '.</p>'
        var n = E.row, last = hs[np - 1], lastSub = d.subs[np - 1], isP = lastSub.charAt(1) === 'p', val = isP ? last + hs[np - 2] : last

        if (mode === 'identify') {
          var pool = [], seen = {}
          seen[sym] = 1
          var add = function (z, why) { var c = Ref.elements[z - 1]; if (!c || z < 1 || seen[c.sym]) return; seen[c.sym] = 1; pool.push({ text: c.name, why: c.name + ' ' + why }) }
          add(np, 'has ' + electrons(np) + ', which is the number of peaks. Each peak is a subshell that can hold several electrons, so the heights must be added: ' + sumText + '.')
          add(d.z - 2, 'has ' + electrons(d.z - 2) + ', the total without the far-left peak. That peak is the 1s subshell, and its 2 electrons are part of the atom: ' + sumText + '.')
          if (hs.some(function (x) { return x !== 2 })) add(2 * np, 'has ' + electrons(2 * np) + ', which assumes that each of the ' + np + ' peaks represents 2 electrons. The relative heights are ' + hs.join(', ') + ', so the total is ' + d.z + '.')
          var mates = Ref.elements.filter(function (c) { return c.col === E.col && Math.abs(c.row - E.row) === 1 && c.z > 2 && c.z <= 38 })
          // number of occupied subshells (= number of PES peaks) of the other group member
          mates.forEach(function (c) { var k = c.z > 36 ? 'more' : FILL.filter(function (s) { return aufbau(c.z)[s] > 0 }).length; add(c.z, 'is in the same group and has the same number of valence electrons, but it has ' + electrons(c.z) + ' and its spectrum would show ' + k + ' peaks. The heights here add up to ' + sumText + '.') })
          if (val > 2 || d.z > 4) add(val, 'has ' + electrons(val) + ', which is only the number of valence electrons shown by the ' + (isP ? 'two rightmost peaks' : 'rightmost peak') + '. All of the peaks must be counted: ' + sumText + '.')
          add(d.z + 1, 'has ' + electrons(d.z + 1) + ', one more than the spectrum shows. The heights add up to ' + sumText + ', and the rightmost peak has a relative height of ' + last + '.')
          add(d.z - 1, 'has ' + electrons(d.z - 1) + ', one fewer than the spectrum shows. The heights add up to ' + sumText + ', and the rightmost peak has a relative height of ' + last + '.')
          return {
            stem: '<p>The complete photoelectron spectrum of a neutral atom of an element is shown below.</p>', figures: [d.fig],
            ask: '<p>Which of the following is the element?</p>',
            correct: { text: E.name, why: 'The relative heights of the peaks give the number of electrons in each subshell, ' + sumText + ', and a neutral atom with ' + d.z + ' electrons has atomic number ' + d.z + '.' },
            wrong: pool.slice(0, 6),
            solution: read + '<p>Total number of electrons: ' + sumText + '. A neutral atom with ' + d.z + ' electrons has ' + d.z + ' protons, so the element is ' + E.name.toLowerCase() + ' (Z = ' + d.z + ').</p>',
            takeaway: 'Add the relative peak heights of a photoelectron spectrum to get the number of electrons, which equals the atomic number.'
          }
        }

        var vw = [], got = {}
        got[val] = 1
        var addV = function (v, why) { if (v <= 0 || got[v]) return; got[v] = 1; vw.push({ text: String(v), v: v, why: why }) }
        var shell = 'the outermost shell, <i>n</i> = ' + n
        if (isP) addV(last, 'This counts only the ' + electrons(last) + ' in the rightmost peak, the ' + lastSub + ' subshell. The neighboring ' + n + 's peak (height 2) belongs to the same shell, so its electrons are valence electrons too.')
        else if (np > 2) addV(last + hs[np - 2], 'This adds the ' + d.subs[np - 2] + ' peak (height ' + hs[np - 2] + ') to the ' + lastSub + ' peak. The ' + d.subs[np - 2] + ' electrons have a much higher binding energy because they are in an inner shell, so they are core electrons.')
        addV(np, 'This is the number of peaks, which equals the number of occupied subshells. The number of electrons comes from the peak heights, and the valence electrons are those in ' + shell + '.')
        addV(d.z, 'This is the total number of electrons, ' + sumText + '. Only the electrons in ' + shell + ', which have the lowest binding energies, are valence electrons.')
        addV(d.z - val, 'This is the number of core electrons, the ones in the peaks at high binding energy. The valence electrons are the ' + val + ' in ' + shell + '.')
        if (isP) addV(2, 'This counts only the ' + n + 's electrons. The rightmost peak, ' + lastSub + ' with a height of ' + last + ', belongs to the same shell and must be included.')
        addV(Math.max.apply(null, hs) === val ? 0 : Math.max.apply(null, hs), 'This is the height of the tallest peak, a filled p subshell in an inner shell. Valence electrons are identified by their low binding energy, not by the height of the peak.')
        return {
          stem: '<p>The complete photoelectron spectrum of a neutral atom of an element is shown below.</p>', figures: [d.fig],
          ask: '<p>Based on the spectrum, how many valence electrons does an atom of the element have?</p>',
          correct: { text: String(val), v: val, why: 'The valence electrons are in ' + shell + ', which appears as the ' + (isP ? 'two peaks at the lowest binding energies, ' + n + 's and ' + n + 'p, with heights 2 + ' + last + ' = ' + val + '.' : 'peak at the lowest binding energy, ' + lastSub + ', with a height of ' + last + '.') },
          wrong: vw.slice(0, 6),
          solution: read + '<p>The valence electrons are the electrons in ' + shell + '. They are the farthest from the nucleus and the most shielded, so they have the lowest binding energies and appear at the right of the spectrum: ' + (isP ? sup(n + 's', 2) + sup(n + 'p', last) + ', a total of 2 + ' + last + ' = ' + val + ' valence electrons.' : sup(lastSub, last) + ', which is ' + electrons(val).replace('electron', 'valence electron') + '.') + ' The remaining ' + (d.z - val) + ' electrons are core electrons.</p>',
          takeaway: 'In a photoelectron spectrum the valence electrons are the peaks of the highest occupied shell, found at the lowest binding energies.'
        }
      }

      if (mode === 'peak') {
        // which labeled peak is a named subshell
        var sp = h.pick(PSYM.slice(8)), k = PES[sp].length, labels = ['U', 'V', 'W', 'X', 'Y', 'Z'].slice(6 - k), showBE = h.chance(0.5), dp = pesData(h, sp, labels, showBE), name = lname(sp)
        var ti = h.int(0, k - 1), target = dp.subs[ti], wrong = []
        var order = '1s is at the far left, followed by ' + dp.subs.slice(1).join(', ')
        dp.subs.forEach(function (s, i) {
          if (i === ti) return
          var w = 'Peak ' + labels[i] + ' is the ' + s + ' subshell'
          if (i === k - 1 - ti) w += '; it is found by counting the subshells from the right. Binding energy increases toward the left, so the electrons closest to the nucleus come first: ' + order + '.'
          else if (s.charAt(0) === target.charAt(0)) w += ', which is in the same shell as ' + target + ' but ' + (i < ti ? 'is held more tightly and lies to its left' : 'is held less tightly and lies to its right') + '. Its relative height is ' + dp.heights[i] + ', the number of electrons in ' + s + '.'
          else if (s.charAt(1) === target.charAt(1)) w += ', the same type of subshell but in the <i>n</i> = ' + s.charAt(0) + ' shell. Its electrons are ' + (i < ti ? 'closer to the nucleus, so the peak lies farther to the left' : 'farther from the nucleus, so the peak lies farther to the right') + ' than ' + target + '.'
          else w += '. Going from left to right, the peaks follow the order of decreasing binding energy: ' + order + ', so ' + target + ' is peak ' + labels[ti] + '.'
          wrong.push({ text: 'Peak ' + labels[i], v: i, why: w })
        })
        return {
          stem: '<p>The photoelectron spectrum of ' + name + ' is shown below. The peaks are labeled ' + labels[0] + ' through Z.</p>', figures: [dp.fig],
          ask: '<p>Which peak corresponds to the electrons in the ' + target + ' subshell of ' + name + '?</p>',
          correct: { text: 'Peak ' + labels[ti], v: ti, why: 'From highest to lowest binding energy the subshells are ' + dp.subs.join(', ') + ', so ' + target + ' is peak number ' + (ti + 1) + ' from the left, and its relative height of ' + dp.heights[ti] + ' matches ' + sup(target, dp.heights[ti]) + '.' },
          wrong: wrong,
          solution: '<p>' + cap(name) + ' (Z = ' + dp.z + ') has the configuration ' + dp.subs.map(function (s, i) { return sup(s, dp.heights[i]) }).join('') + ', so its spectrum has ' + k + ' peaks, one for each occupied subshell.</p><p>The binding energy is largest for the electrons closest to the nucleus, and the axis is drawn with the highest binding energy at the left. From left to right the peaks are therefore ' + dp.subs.map(function (s, i) { return labels[i] + ' = ' + s }).join(', ') + '.</p><p>The ' + target + ' subshell is peak ' + labels[ti] + '. Its relative height, ' + dp.heights[ti] + ', equals the number of electrons in ' + target + '.</p>',
          takeaway: 'Assign PES peaks from left to right as 1s, 2s, 2p, 3s, 3p, …, and confirm each assignment with the peak height.'
        }
      }

      // which subshell produces the peak at a given binding energy
      var ss = h.pick(PSYM.slice(2)), ds = pesData(h, ss, null, true), kk = ds.peaks.length, nameS = lname(ss), pi = h.int(0, kk - 1), tsub = ds.subs[pi], BE = beText(h, ds.peaks[pi].be), ws = []
      ds.subs.forEach(function (s, i) {
        if (i === pi) return
        var be = beText(h, ds.peaks[i].be), w = 'The ' + s + ' electrons produce the peak at ' + be + ' MJ/mol'
        if (i === kk - 1 - pi) w += '; this choice comes from counting the peaks from the right. The highest binding energy, at the left, belongs to 1s, so the peak at ' + BE + ' MJ/mol is number ' + (pi + 1) + ' in the order ' + ds.subs.join(', ') + '.'
        else if (s.charAt(0) === tsub.charAt(0)) w += '. Both subshells are in the <i>n</i> = ' + s.charAt(0) + ' shell, but ' + (i < pi ? s + ' electrons are held more tightly than ' + tsub + ' electrons' : s + ' electrons are held less tightly than ' + tsub + ' electrons') + ', and the peak heights (' + ds.heights[i] + ' and ' + ds.heights[pi] + ') tell them apart.'
        else w += ', which is ' + (i < pi ? 'higher' : 'lower') + ' because those electrons are ' + (i < pi ? 'closer to' : 'farther from') + ' the nucleus. In order of decreasing binding energy the peaks are ' + ds.subs.join(', ') + '.'
        ws.push({ text: s, v: i, why: w })
      })
      var extra = PSUB[kk]
      if (extra) ws.push({ text: extra, v: kk, why: 'A neutral ' + nameS + ' atom has only ' + ds.z + ' electrons, which occupy ' + ds.subs.join(', ') + '. The ' + extra + ' subshell is empty in the ground state, so no peak corresponds to it.' })
      return {
        stem: '<p>The photoelectron spectrum of ' + nameS + ' is shown below. Which subshell contains the electrons that produce the peak at ' + BE + ' MJ/mol?</p>', figures: [ds.fig],
        correct: { text: tsub, v: pi, why: 'In order of decreasing binding energy the subshells of ' + nameS + ' are ' + ds.subs.join(', ') + ', and the peak at ' + BE + ' MJ/mol is number ' + (pi + 1) + ' from the left, with a relative height of ' + ds.heights[pi] + '.' },
        wrong: ws,
        solution: '<p>' + cap(nameS) + ' (Z = ' + ds.z + ') has the configuration ' + ds.subs.map(function (s, i) { return sup(s, ds.heights[i]) }).join('') + ', so its spectrum has ' + kk + ' peaks, one for each occupied subshell.</p><p>Electrons closer to the nucleus are held more strongly and have larger binding energies. Listing the peaks from the highest binding energy to the lowest: ' + ds.subs.map(function (s, i) { return beText(h, ds.peaks[i].be) + ' MJ/mol = ' + s }).join(', ') + '.</p><p>The peak at ' + BE + ' MJ/mol is the ' + tsub + ' subshell; its relative height, ' + ds.heights[pi] + ', equals the number of ' + tsub + ' electrons.</p>',
        takeaway: 'Binding energy decreases in the order 1s, 2s, 2p, 3s, 3p, 4s, and each peak height gives the number of electrons in that subshell.'
      }
    }
  })
})(typeof window !== 'undefined' ? window : globalThis)
