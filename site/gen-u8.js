/* Unit 8 generators (acids and bases): pH of strong and weak acids and bases, Ka ↔ Kb, mixing strong acids and bases,
   titration volumes and the half-equivalence point, Henderson–Hasselbalch buffers, and predominant forms and indicators. */
(function (g) {
  'use strict'
  var Gen = g.Gen

  // ---- shared helpers ----
  /** Markup for a formula typed plainly: "NO2^−" → NO<sub>2</sub><sup>−</sup> (charges after ^). */
  function E(s) { return String(s).replace(/\^(\d*[+−])/g, '<sup>$1</sup>').replace(/([A-Za-z\)])(\d+)/g, '$1<sub>$2</sub>') }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1) }
  function lg(x) { return Math.log(x) / Math.LN10 }
  /** Keeps the wrong choices whose values differ by more than tol (relative) from the key and from each other. */
  function apart(cv, pool, tol) {
    var out = []
    pool.forEach(function (w) {
      if (!w || typeof w.v !== 'number' || !isFinite(w.v) || w.v <= 0) return
      function near(x) { return Math.abs(w.v - x) <= tol * Math.max(Math.abs(x), Math.abs(w.v)) }
      if (near(cv) || out.some(function (k) { return near(k.v) })) return
      out.push(w)
    })
    return out
  }
  /** The same with an absolute tolerance (for pH values shown with two decimal places). */
  function apartAbs(cv, pool, tol) {
    var out = []
    pool.forEach(function (w) {
      if (!w || typeof w.v !== 'number' || !isFinite(w.v)) return
      if (Math.abs(w.v - cv) < tol - 1e-9 || out.some(function (k) { return Math.abs(k.v - w.v) < tol - 1e-9 })) return
      out.push(w)
    })
    return out
  }
  /** The value of x as it is printed with two decimal places (so choices sort exactly as they read). */
  function p2(h, x) { return +h.fix(x, 2).replace('−', '-') }
  /** A volume in mL as printed: 250 → "250. mL", 25 → "25.0 mL", 1000 → "1.00 L". */
  function vol(h, mL) {
    if (mL >= 1000) return h.sig(mL / 1000, 3) + ' L'
    var s = h.sig(mL, 3)
    return s + (/^\d{3}$/.test(s) && /0$/.test(s) ? '.' : '') + ' mL'
  }
  function K2(h, x) { return h.sig(x, 2, 'sci') }
  /** "a" or "an" before a printed number: an 8.00…, an 11.2…, an 18.0…, an 80.0…; a 1.50…, a 110… */
  function aN(s, capital) { var an = /^(8|11(?![\d])|18(?![\d]))/.test(String(s)); return (capital ? (an ? 'An' : 'A') : (an ? 'an' : 'a')) + ' ' + s }
  var H3O = 'H<sub>3</sub>O<sup>+</sup>', OH = 'OH<sup>−</sup>', KA = '<i>K</i><sub>a</sub>', KB = '<i>K</i><sub>b</sub>', KW = '<i>K</i><sub>w</sub>'
  var PKA = 'p<i>K</i><sub>a</sub>', PKB = 'p<i>K</i><sub>b</sub>'

  // ---- curated substances ----
  var SA = [
    { f: 'HCl', name: 'hydrochloric acid', st: '(g)' }, { f: 'HBr', name: 'hydrobromic acid', st: '(g)' }, { f: 'HI', name: 'hydroiodic acid', st: '(g)' },
    { f: 'HNO3', name: 'nitric acid', st: '(l)' }, { f: 'HClO4', name: 'perchloric acid', st: '(l)' }
  ]
  // max: a concentration that stays well below the solubility of the hydroxide at 25°C
  var SB = [
    { f: 'NaOH', n: 1, max: 1 }, { f: 'KOH', n: 1, max: 1 }, { f: 'LiOH', n: 1, max: 1 },
    { f: 'Ba(OH)2', n: 2, max: 0.1 }, { f: 'Sr(OH)2', n: 2, max: 0.05 }, { f: 'Ca(OH)2', n: 2, max: 0.01 }
  ]
  // Weak acids (Ka at 25°C) with their conjugate bases.
  var WA = [
    { f: 'HF', name: 'hydrofluoric acid', Ka: 6.8e-4, b: 'F^−' }, { f: 'HNO2', name: 'nitrous acid', Ka: 4.5e-4, b: 'NO2^−' },
    { f: 'HCOOH', name: 'formic acid', Ka: 1.8e-4, b: 'HCOO^−' }, { f: 'C6H5COOH', name: 'benzoic acid', Ka: 6.3e-5, b: 'C6H5COO^−' },
    { f: 'CH3COOH', name: 'acetic acid', Ka: 1.8e-5, b: 'CH3COO^−' }, { f: 'C2H5COOH', name: 'propanoic acid', Ka: 1.3e-5, b: 'C2H5COO^−' },
    { f: 'HOCl', name: 'hypochlorous acid', Ka: 3.0e-8, b: 'OCl^−' }, { f: 'HOBr', name: 'hypobromous acid', Ka: 2.5e-9, b: 'OBr^−' },
    { f: 'HCN', name: 'hydrocyanic acid', Ka: 6.2e-10, b: 'CN^−' }
  ]
  // Weak bases (Kb at 25°C) with their conjugate acids.
  var WB = [
    { f: 'NH3', name: 'ammonia', Kb: 1.8e-5, a: 'NH4^+' }, { f: 'CH3NH2', name: 'methylamine', Kb: 4.4e-4, a: 'CH3NH3^+' },
    { f: 'C2H5NH2', name: 'ethylamine', Kb: 5.6e-4, a: 'C2H5NH3^+' }, { f: '(CH3)2NH', name: 'dimethylamine', Kb: 5.4e-4, a: '(CH3)2NH2^+' },
    { f: 'N2H4', name: 'hydrazine', Kb: 1.3e-6, a: 'N2H5^+' }, { f: 'C5H5N', name: 'pyridine', Kb: 1.7e-9, a: 'C5H5NH^+' },
    { f: 'C6H5NH2', name: 'aniline', Kb: 4.3e-10, a: 'C6H5NH3^+' }
  ]

  // ---- 8.2 strong acids and bases ----
  Gen.define({
    id: 'u8-strong-ph', topic: '8.2', also: ['8.1'], skill: 'calc', difficulty: 1, title: 'pH and pOH of strong acid and strong base solutions: molarity, mass dissolved, dilution',
    make: function (h) {
      var base = h.chance(0.55), sp, n = 1
      if (base) { var want = h.chance(0.5) ? 2 : 1; sp = h.pick(SB.filter(function (s) { return s.n === want })); n = sp.n } else sp = h.pick(SA)
      var mode = h.pick(['molar', 'molar', 'mass', 'dilute']), ask = h.chance(0.3) ? 'pOH' : 'pH', other = ask === 'pH' ? 'pOH' : 'pH'
      var F = E(sp.f), top = base ? sp.max : 1, C, t
      function pickC(lo) {
        for (var k = 0; k < 30; k++) { var c = h.roundSig(h.step(1.0, 9.9, 0.1) * Math.pow(10, h.int(lo, -1)), 3); if (c <= top) return c }
        return null
      }
      var stem, pre = '', V, mass, M, mol, C1, V1, V2
      var where = ' at 25°C'
      if (mode === 'molar') {
        C = pickC(base ? -3 : -4); if (!C) return null
        stem = '<p>What is the ' + ask + ' of ' + aN(h.sig(C, 3)) + ' M ' + F + '(aq) solution' + where + '?</p>'
      } else if (mode === 'mass') {
        V = h.pick([100, 250, 500, 1000]); M = h.mm(sp.f)
        var Ct = pickC(-3); if (!Ct) return null
        mass = h.roundSig(Ct * V / 1000 * M, 3); if (mass < 0.0100) return null
        mol = mass / M; C = mol / (V / 1000); if (C > top) return null
        stem = '<p>' + aN(h.sig(mass, 3), true) + ' g sample of ' + F + (base ? '(s)' : sp.st) + ' is dissolved in enough water to make ' + vol(h, V) + ' of solution' + where + '. What is the ' + ask + ' of the solution?</p>'
        pre = '<p>Moles of ' + F + ' = ' + h.sig(mass, 3) + ' g ÷ ' + h.sig(M, 4) + ' g/mol = ' + h.sig(mol, 3) + ' mol. Concentration = ' + h.sig(mol, 3) + ' mol ÷ ' + h.sig(V / 1000, 3) + ' L = ' + h.sig(C, 3) + ' M.</p>'
      } else {
        var stocks = base && n === 2 ? [0.0100, 0.0200, 0.0250, 0.0500, 0.100] : [0.0500, 0.100, 0.200, 0.250, 0.500, 1.00]
        C1 = h.pick(stocks.filter(function (x) { return x <= top })); V1 = h.pick([2.00, 5.00, 10.0, 20.0, 25.0, 50.0]); V2 = h.pick([100, 250, 500, 1000])
        if (V2 / V1 < 5) return null
        C = C1 * V1 / V2; if (n * C < 1e-4) return null
        stem = '<p>A student dilutes ' + vol(h, V1) + ' of ' + h.sig(C1, 3) + ' M ' + F + '(aq) with water to a total volume of ' + vol(h, V2) + where + '. What is the ' + ask + ' of the diluted solution?</p>'
        pre = '<p>Dilution: <i>M</i><sub>1</sub><i>V</i><sub>1</sub> = <i>M</i><sub>2</sub><i>V</i><sub>2</sub>, so <i>M</i><sub>2</sub> = ' + h.sig(C1, 3) + ' M × (' + vol(h, V1) + ' ÷ ' + vol(h, V2) + ') = ' + h.sig(C, 3) + ' M.</p>'
      }
      var conc = n * C
      function pfun(c) { return base ? 14 + lg(c) : -lg(c) }           // pH from [H3O+] (acid) or from [OH−] (base)
      function ans(c) { var p = pfun(c); return ask === 'pH' ? p : 14 - p }
      var pH = pfun(conc), pOH = 14 - pH, cv = ask === 'pH' ? pH : pOH
      // The solution prints the concentration with three significant figures; the answer must not depend on that rounding.
      if (h.fix(ans(h.roundSig(conc, 3)), 2) !== h.fix(cv, 2)) return null
      var PH = h.fix(pH, 2), POH = h.fix(pOH, 2), CV = h.fix(cv, 2), CS = h.sig(conc, 3), C3 = h.sig(C, 3)
      var ion = base ? '[' + OH + ']' : '[' + H3O + ']'
      var pool = []
      function add(v, why) { if (v > -1 && v < 18) pool.push({ text: h.fix(v, 2), v: p2(h, v), why: why }) }
      // reporting the other p-value
      if (!base && ask === 'pH') add(pOH, 'This is the pOH, 14.00 − ' + PH + '. For an acid, −log[' + H3O + '] = −log(' + CS + ') is already the pH; subtracting it from 14.00 turns it into the pOH.')
      if (!base && ask === 'pOH') add(pH, 'This is the pH, −log(' + CS + '). The question asks for the pOH, which is found from pH + pOH = 14.00: 14.00 − ' + PH + '.')
      if (base && ask === 'pH') add(pOH, 'This is the pOH, −log[' + OH + '] = −log(' + CS + '). A solution of a base has a pH above 7, so the pOH must still be subtracted from 14.00.')
      if (base && ask === 'pOH') add(pH, 'This is the pH, 14.00 − ' + POH + '. The pOH comes directly from the hydroxide concentration: −log(' + CS + ').')
      // adding 14 instead of subtracting
      if (!base && ask === 'pOH') add(14 + pH, 'This adds the pH to 14.00 instead of subtracting it. Because pH + pOH = 14.00, the pOH is 14.00 − ' + PH + '; no pOH can be larger than 14 here.')
      if (base && ask === 'pH') add(14 + pOH, 'This adds the pOH to 14.00 instead of subtracting it. Because pH + pOH = 14.00, the pH is 14.00 − ' + POH + '; a value above 14 is impossible for this solution.')
      // dropping the minus sign of −log (only where the p-value comes straight from the ion concentration)
      if (base === (ask === 'pOH') && cv > 0.3) pool.push({ text: h.fix(-cv, 2), v: p2(h, -cv), why: 'This drops the minus sign and reports log(' + CS + ') = ' + h.fix(-cv, 2) + '. The ' + ask + ' is defined as −log' + ion + ', so it is −log(' + CS + ') = ' + CV + ', a positive number for any concentration below 1 M.' })
      // natural logarithm
      var pLn = base ? 14 + Math.log(conc) : -Math.log(conc)
      add(ask === 'pH' ? pLn : 14 - pLn, 'This uses the natural logarithm, −ln(' + CS + ') = ' + h.fix(-Math.log(conc), 2) + ', in place of the base-10 logarithm. pH and pOH are defined with log, so the p-value is −log(' + CS + ') = ' + h.fix(-lg(conc), 2) + '.')
      // the factor of 2
      if (base && n === 2) add(ans(C), 'This forgets that each formula unit of ' + F + ' releases two ' + OH + ' ions and uses [' + OH + '] = ' + C3 + ' M. The hydroxide concentration is 2 × ' + C3 + ' M = ' + CS + ' M.')
      else if (base) add(ans(2 * C), 'This doubles the hydroxide concentration as if ' + F + ' were a group 2 hydroxide. Each formula unit of ' + F + ' releases one ' + OH + ', so [' + OH + '] = ' + C3 + ' M.')
      else add(ans(2 * C), 'This doubles [' + H3O + '] as if ' + F + ' released two protons. ' + F + ' is monoprotic, so each molecule donates one H<sup>+</sup> and [' + H3O + '] = ' + C3 + ' M.')
      if (mode === 'dilute') {
        var inv = C1 * V2 / V1
        if (n * inv <= 15) add(ans(n * inv), 'This inverts the dilution factor, using ' + h.sig(C1, 3) + ' M × (' + vol(h, V2) + ' ÷ ' + vol(h, V1) + ') = ' + h.sig(inv, 3) + ' M. Adding water lowers the concentration, so the factor must be ' + vol(h, V1) + ' ÷ ' + vol(h, V2) + '.')
        add(ans(n * C1), 'This is the ' + ask + ' of the stock solution before it is diluted. Diluting from ' + vol(h, V1) + ' to ' + vol(h, V2) + ' lowers the concentration to ' + C3 + ' M, which changes the ' + ask + '.')
      }
      if (mode === 'mass') {
        add(ans(n * mol / V), 'This divides the moles by the volume in milliliters, ' + h.sig(V, 3) + ', instead of in liters, ' + h.sig(V / 1000, 3) + ' L, which makes the concentration 1000 times too small.')
        add(ans(n * mass / (V / 1000)), 'This treats the mass, ' + h.sig(mass, 3) + ' g, as if it were the number of moles. The mass must first be divided by the molar mass, ' + h.sig(M, 4) + ' g/mol, to give moles.')
      }
      var body = base
        ? '<p>' + F + ' is a strong base, so it dissociates completely in water (no equilibrium calculation is needed)' + (n === 2 ? ', and each formula unit releases two ' + OH + ' ions: [' + OH + '] = 2 × ' + C3 + ' M = ' + CS + ' M.' : ', releasing one ' + OH + ' per formula unit: [' + OH + '] = ' + CS + ' M.') + '</p><p>pOH = −log(' + CS + ') = ' + POH + '. At 25°C, pH + pOH = 14.00' + (ask === 'pH' ? ', so pH = 14.00 − ' + POH + ' = ' + PH + '.' : ', so the pH would be ' + PH + '; the pOH asked for is ' + POH + '.') + '</p>'
        : '<p>' + F + ' is one of the strong acids, so it ionizes completely in water (no equilibrium calculation is needed), donating one proton per molecule: [' + H3O + '] = ' + CS + ' M.</p><p>pH = −log(' + CS + ') = ' + PH + '. At 25°C, pH + pOH = 14.00' + (ask === 'pOH' ? ', so pOH = 14.00 − ' + PH + ' = ' + POH + '.' : ', so the pOH would be ' + POH + '; the pH asked for is ' + PH + '.') + '</p>'
      return {
        stem: stem,
        correct: { text: CV, v: p2(h, cv), why: (n === 2 ? 'Each ' + F + ' gives two ' + OH + ', so ' : '') + ion + ' = ' + CS + ' M' + (base ? ', pOH = ' + POH : ', pH = ' + PH) + (base === (ask === 'pH') ? ', and 14.00 minus that gives the ' + ask + '.' : ', which is the ' + ask + ' asked for.') },
        wrong: apartAbs(p2(h, cv), pool, 0.1),
        solution: pre + body,
        takeaway: 'Strong acids give [H3O+] equal to their concentration and strong bases give [OH−] equal to the concentration times the OH− per formula unit; then use pH + pOH = 14.00.'.replace('H3O+', 'H<sub>3</sub>O<sup>+</sup>').replace('OH−] equal', 'OH<sup>−</sup>] equal').replace('the OH− per', 'the OH<sup>−</sup> per')
      }
    }
  })

  // ---- 8.3 weak acids and bases ----
  Gen.define({
    id: 'u8-weak-ph', topic: '8.3', skill: 'calc', difficulty: 3, title: 'Weak acid or base: pH from Ka or Kb, percent ionization, and Ka or Kb from a measured pH',
    make: function (h) {
      var base = h.chance(0.4), sp = h.pick(base ? WB : WA), K = base ? sp.Kb : sp.Ka, mode = h.pick(['ph', 'ph', 'pct', 'k'])
      // The small-x approximation is used only where it holds (at most 5% ionized).
      var C = h.pick([0.0500, 0.0750, 0.100, 0.120, 0.150, 0.200, 0.250, 0.300, 0.400, 0.500].filter(function (c) { return c >= 400 * K }))
      if (!C) return null
      var F = E(sp.f), conj = E(base ? sp.a : sp.b), Ks = K2(h, K), Kn = base ? KB : KA, CS = h.sig(C, 3)
      var x = Math.sqrt(K * C), XS = h.sig(x, 3), ionX = base ? '[' + OH + ']' : '[' + H3O + ']'
      if (x < 1e-6) return null
      var eq = base ? F + '(aq) + H<sub>2</sub>O(l) ⇌ ' + conj + '(aq) + ' + OH + '(aq)' : F + '(aq) + H<sub>2</sub>O(l) ⇌ ' + H3O + '(aq) + ' + conj + '(aq)'
      var kExpr = base ? Kn + ' = [' + conj + '][' + OH + ']/[' + F + ']' : Kn + ' = [' + H3O + '][' + conj + ']/[' + F + ']'
      var ice = '<p>' + eq + '. With <i>x</i> = ' + ionX + ' = [' + conj + '] at equilibrium and [' + F + '] ≈ ' + CS + ' M (only a small fraction ionizes), ' + kExpr + ' becomes ' + Ks + ' = <i>x</i><sup>2</sup>/' + CS + '.</p>'
      var given = Kn + ' = ' + Ks
      var pool = []

      if (mode === 'ph') {
        var pOHc, pHc, cv
        if (base) { pOHc = -lg(x); pHc = 14 - pOHc } else { pHc = -lg(x); pOHc = 14 - pHc }
        cv = pHc
        var PH = h.fix(pHc, 2), POH = h.fix(pOHc, 2)
        function addp(v, why) { pool.push({ text: h.fix(v, 2), v: p2(h, v), why: why }) }
        if (!base) {
          addp(-lg(C), 'This treats ' + F + ' as a strong acid, taking [' + H3O + '] = ' + CS + ' M. A weak acid ionizes only slightly, so [' + H3O + '] = √(' + KA + ' × ' + CS + ') = ' + XS + ' M.')
          addp(-lg(K * C), 'This sets [' + H3O + '] = ' + KA + ' × ' + CS + ' = ' + h.sig(K * C, 2) + ' M, forgetting the square root. The ICE table gives <i>x</i><sup>2</sup> = ' + KA + ' × ' + CS + ', so <i>x</i> = ' + XS + ' M.')
          addp(-lg(K), 'This takes [' + H3O + '] = ' + KA + ', so that pH = ' + PKA + '. That is true only when [' + F + '] = [' + conj + '], as in a half-neutralized buffer, not in a solution of the acid alone.')
          addp(-lg(Math.sqrt(K / C)), 'This solves ' + KA + ' = <i>x</i><sup>2</sup>/' + CS + ' as <i>x</i><sup>2</sup> = ' + KA + ' ÷ ' + CS + ', dividing by the concentration instead of multiplying, which gives <i>x</i> = ' + h.sig(Math.sqrt(K / C), 3) + ' M.')
          addp(pOHc, 'This is the pOH, 14.00 − ' + PH + '. The <i>x</i> found from ' + KA + ' is [' + H3O + '], so −log <i>x</i> = ' + PH + ' is already the pH.')
        } else {
          addp(pOHc, 'This is the pOH, −log(' + XS + '). The <i>x</i> found from ' + KB + ' is [' + OH + '], so the pH is 14.00 − ' + POH + ' = ' + PH + '.')
          addp(14 + lg(C), 'This treats ' + F + ' as a strong base, taking [' + OH + '] = ' + CS + ' M. A weak base reacts with water only slightly, so [' + OH + '] = √(' + KB + ' × ' + CS + ') = ' + XS + ' M.')
          addp(14 + lg(K * C), 'This sets [' + OH + '] = ' + KB + ' × ' + CS + ' = ' + h.sig(K * C, 2) + ' M, forgetting the square root. The ICE table gives <i>x</i><sup>2</sup> = ' + KB + ' × ' + CS + ', so <i>x</i> = ' + XS + ' M.')
          addp(14 + lg(Math.sqrt(K / C)), 'This solves ' + KB + ' = <i>x</i><sup>2</sup>/' + CS + ' as <i>x</i><sup>2</sup> = ' + KB + ' ÷ ' + CS + ', dividing by the concentration instead of multiplying, which gives [' + OH + '] = ' + h.sig(Math.sqrt(K / C), 3) + ' M.')
          var ka = 1e-14 / K
          addp(-lg(Math.sqrt(ka * C)), 'This uses ' + KA + ' = ' + KW + '/' + KB + ' = ' + K2(h, ka) + ' of the conjugate acid as if the solution contained an acid, giving [' + H3O + '] = √(' + K2(h, ka) + ' × ' + CS + '). ' + F + ' is a base: use ' + KB + ' to find [' + OH + '].')
        }
        return {
          stem: '<p>' + cap(sp.name) + ', ' + F + ', is a weak ' + (base ? 'base' : 'acid') + ' with ' + given + ' at 25°C. What is the pH of a ' + CS + ' M solution of ' + F + '?</p>',
          correct: { text: PH, v: p2(h, cv), why: (base ? '[' + OH + '] = √(' + KB + ' × ' + CS + ') = ' + XS + ' M, so pOH = ' + POH + ' and pH = 14.00 − ' + POH + '.' : '[' + H3O + '] = √(' + KA + ' × ' + CS + ') = ' + XS + ' M, and −log of that is the pH.') },
          wrong: apartAbs(p2(h, cv), pool, 0.1),
          solution: ice + '<p><i>x</i> = √(' + Ks + ' × ' + CS + ') = ' + XS + ' M, which is ' + h.sig(100 * x / C, 2) + '% of ' + CS + ' M, so the approximation is justified.</p><p>' + (base ? 'pOH = −log(' + XS + ') = ' + POH + '; pH = 14.00 − ' + POH + ' = ' + PH + '.' : 'pH = −log(' + XS + ') = ' + PH + '.') + '</p>',
          takeaway: 'For a weak acid or base, x = √(K × C) gives [H3O+] or [OH−]; remember the square root, and convert pOH to pH for a base.'.replace('H3O+', 'H<sub>3</sub>O<sup>+</sup>').replace('OH−', 'OH<sup>−</sup>')
        }
      }

      if (mode === 'pct') {
        var pct = 100 * x / C, kc = 1e-14 / K
        function pv(v) { return h.sig(v, 3) + '%' }
        function addq(v, why) { pool.push({ text: pv(v), v: v, why: why }) }
        var who = base ? 'the base' : 'the acid'
        addq(100 * C / x, 'This divides the initial concentration by the equilibrium concentration, ' + CS + ' ÷ ' + XS + ', which turns the ratio upside down. Percent ionization is the part that ionized over the whole: ' + XS + ' ÷ ' + CS + ' × 100%.')
        addq(x / C, 'This is the fraction ionized, ' + XS + ' ÷ ' + CS + ', written as if it were already a percentage. A fraction must be multiplied by 100 to become a percent.')
        addq(100 * K, 'This takes <i>x</i> = ' + Kn + ' × ' + CS + ' = ' + h.sig(K * C, 2) + ' M, forgetting the square root in <i>x</i><sup>2</sup> = ' + Kn + ' × ' + CS + '; dividing by ' + CS + ' M then leaves 100 × ' + Kn + '.')
        addq(100, 'This assumes that ' + who + ' ionizes completely, as a strong ' + (base ? 'base' : 'acid') + ' would. A weak ' + (base ? 'base' : 'acid') + ' with ' + given + ' reacts with water only slightly.')
        addq(100 * Math.sqrt(K / C) / C, 'This solves ' + Kn + ' = <i>x</i><sup>2</sup>/' + CS + ' as <i>x</i><sup>2</sup> = ' + Kn + ' ÷ ' + CS + ', giving <i>x</i> = ' + h.sig(Math.sqrt(K / C), 3) + ' M. Rearranging correctly gives <i>x</i><sup>2</sup> = ' + Kn + ' × ' + CS + '.')
        if (base) addq(100 * Math.sqrt(kc * C) / C, 'This uses ' + KA + ' = ' + K2(h, kc) + ' of the conjugate acid instead of ' + KB + ' = ' + Ks + '. The base ' + F + ' reacts with water according to its own ' + KB + ', which is the constant to use.')
        return {
          stem: '<p>' + cap(sp.name) + ', ' + F + ', is a weak ' + (base ? 'base' : 'acid') + ' with ' + given + ' at 25°C. What is the percent ionization of ' + F + ' in a ' + CS + ' M solution?</p>',
          correct: { text: pv(pct), v: pct, why: ionX + ' = √(' + Kn + ' × ' + CS + ') = ' + XS + ' M, and ' + XS + ' ÷ ' + CS + ' × 100% gives the percent ionization.' },
          wrong: apart(pct, pool, 0.05),
          solution: ice + '<p><i>x</i> = √(' + Ks + ' × ' + CS + ') = ' + XS + ' M.</p><p>Percent ionization = (' + ionX + ' at equilibrium ÷ initial [' + F + ']) × 100% = (' + XS + ' ÷ ' + CS + ') × 100% = ' + pv(pct) + '. A value below 5% confirms the approximation.</p>',
          takeaway: 'Percent ionization = (amount ionized ÷ initial concentration) × 100%; for a weak acid or base it is small and grows on dilution.'
        }
      }

      // mode 'k': Ka (or Kb) from a measured pH
      var trueP = base ? 14 + lg(x) : -lg(x), pHg = p2(h, trueP), PHg = h.fix(pHg, 2)
      var pOHg = 14 - pHg, xm = base ? Math.pow(10, -pOHg) : Math.pow(10, -pHg), XM = h.sig(xm, 3), Kc = xm * xm / C
      // Using C − x instead of C, or x rounded to three figures, must not change the two-figure answer.
      if (K2(h, xm * xm / (C - xm)) !== K2(h, Kc) || K2(h, h.roundSig(xm, 3) * h.roundSig(xm, 3) / C) !== K2(h, Kc)) return null
      function addk(v, why) { pool.push({ text: K2(h, v), v: v, why: why }) }
      var first = base ? 'pOH = 14.00 − ' + PHg + ' = ' + h.fix(pOHg, 2) + ', so [' + OH + '] = 10<sup>−' + h.fix(pOHg, 2) + '</sup> = ' + XM + ' M' : '[' + H3O + '] = 10<sup>−' + PHg + '</sup> = ' + XM + ' M'
      addk(xm / C, 'This divides <i>x</i> by the concentration without squaring it, ' + XM + ' ÷ ' + CS + '. Both [' + (base ? conj + '] and [' + OH : H3O + '] and [' + conj) + '] equal <i>x</i>, so the numerator is <i>x</i><sup>2</sup>.')
      addk(xm, 'This reports ' + ionX + ' = ' + XM + ' M itself as ' + Kn + '. The equilibrium constant is <i>x</i><sup>2</sup> divided by the concentration of un-ionized ' + F + ', ' + CS + ' M.')
      addk(xm * xm, 'This squares <i>x</i> but never divides by the concentration of ' + F + ', ' + CS + ' M. ' + Kn + ' = <i>x</i><sup>2</sup>/[' + F + '], and [' + F + '] stays close to ' + CS + ' M.')
      if (!base) {
        var xo = Math.pow(10, -(14 - pHg))
        addk(xo * xo / C, 'This uses [' + OH + '] = 10<sup>−' + h.fix(14 - pHg, 2) + '</sup> from the pOH as <i>x</i>. In an acid solution the ion formed with ' + conj + ' is ' + H3O + ', so <i>x</i> = 10<sup>−' + PHg + '</sup>.')
      } else {
        var xh = Math.pow(10, -pHg)
        addk(xh * xh / C, 'This uses 10<sup>−' + PHg + '</sup> = [' + H3O + '] as <i>x</i>. A weak base produces ' + OH + ', so <i>x</i> = [' + OH + '] = 10<sup>−pOH</sup> with pOH = 14.00 − ' + PHg + '.')
        addk(1e-14 / Kc, 'This is ' + KA + ' of the conjugate acid, ' + KW + ' ÷ ' + K2(h, Kc) + '. The question asks for ' + KB + ' of the base ' + F + ', which is <i>x</i><sup>2</sup>/' + CS + ' directly.')
      }
      return {
        stem: '<p>The pH of a ' + CS + ' M solution of ' + sp.name + ', ' + F + ', is measured to be ' + PHg + ' at 25°C. Based on this measurement, what is the value of ' + Kn + ' for ' + F + '?</p>',
        correct: { text: K2(h, Kc), v: Kc, why: first + ', and ' + Kn + ' = <i>x</i><sup>2</sup>/' + CS + ' because the concentration of ' + F + ' barely changes.' },
        wrong: apart(Kc, pool, 0.08),
        solution: '<p>' + eq + '.</p><p>' + first + '. This is <i>x</i>, and [' + conj + '] = <i>x</i> as well; it is only ' + h.sig(100 * xm / C, 2) + '% of ' + CS + ' M, so [' + F + '] ≈ ' + CS + ' M.</p><p>' + Kn + ' = <i>x</i><sup>2</sup>/[' + F + '] = (' + XM + ')<sup>2</sup> ÷ ' + CS + ' = ' + K2(h, Kc) + '.</p>',
        takeaway: base ? 'For a weak base, convert pH to pOH to get [OH−] = x, then Kb = x² ÷ C.'.replace('OH−', 'OH<sup>−</sup>').replace('Kb', KB).replace('x²', 'x<sup>2</sup>') : 'For a weak acid, x = [H3O+] = 10<sup>−pH</sup>, and Ka = x² ÷ C when the acid is only slightly ionized.'.replace('H3O+', 'H<sub>3</sub>O<sup>+</sup>').replace('Ka', KA).replace('x²', 'x<sup>2</sup>')
      }
    }
  })

  // ---- 8.3 Ka × Kb = Kw ----
  var KW14 = '1.0 × 10<sup>−14</sup>'
  // More conjugate pairs for this generator only (ions as acids, and acids not used for pH calculations elsewhere).
  var KAX = WA.concat([
    { f: 'HSO4^−', name: 'the hydrogen sulfate ion', Ka: 1.2e-2, b: 'SO4^2−' }, { f: 'HClO2', name: 'chlorous acid', Ka: 1.1e-2, b: 'ClO2^−' },
    { f: 'HC3H5O3', name: 'lactic acid', Ka: 1.4e-4, b: 'C3H5O3^−' }, { f: 'HN3', name: 'hydrazoic acid', Ka: 1.9e-5, b: 'N3^−' },
    { f: 'H2PO4^−', name: 'the dihydrogen phosphate ion', Ka: 6.2e-8, b: 'HPO4^2−' }, { f: 'NH4^+', name: 'the ammonium ion', Ka: 5.6e-10, b: 'NH3' },
    { f: 'C6H5OH', name: 'phenol', Ka: 1.3e-10, b: 'C6H5O^−' }, { f: 'HCO3^−', name: 'the hydrogen carbonate ion', Ka: 4.8e-11, b: 'CO3^2−' }
  ])
  Gen.define({
    id: 'u8-ka-kb', topic: '8.3', also: ['8.1'], skill: 'calc', difficulty: 1, title: 'Ka × Kb = Kw for a conjugate pair: Kb from Ka, Ka from Kb, pKb from pKa, and the stronger conjugate base',
    make: function (h) {
      var mode = h.pick(['kb', 'kb', 'ka', 'pk', 'pk', 'stronger']), pool = []
      if (mode === 'kb' || mode === 'ka') {
        var fromAcid = mode === 'kb', sp = h.pick(fromAcid ? KAX : WB), K = fromAcid ? sp.Ka : sp.Kb
        var F = E(sp.f), C = E(fromAcid ? sp.b : sp.a), Kg = fromAcid ? KA : KB, Kf = fromAcid ? KB : KA, KS = K2(h, K), ans = 1e-14 / K, AS = K2(h, ans)
        var add = function (v, why) { pool.push({ text: K2(h, v), v: v, why: why }) }
        add(1 / K, 'This takes ' + Kf + ' = 1/' + Kg + ' = 1 ÷ (' + KS + '). The two constants of a conjugate pair multiply to ' + KW + ', not to 1, so ' + Kf + ' = (' + KW14 + ') ÷ (' + KS + ').')
        add(K * 1e-14, 'This multiplies ' + Kg + ' by ' + KW + ' instead of dividing ' + KW + ' by ' + Kg + '. From ' + KA + ' × ' + KB + ' = ' + KW + ', ' + Kf + ' = (' + KW14 + ') ÷ (' + KS + ').')
        add(K, 'This assumes that ' + C + ' has the same constant as ' + F + '. The constants of a conjugate pair are linked by ' + KA + ' × ' + KB + ' = ' + KW + ': the larger one is, the smaller the other.')
        add(K / 1e-14, 'This divides ' + Kg + ' by ' + KW + ', which inverts the correct ratio. Solving ' + KA + ' × ' + KB + ' = ' + KW + ' for ' + Kf + ' puts ' + KW + ' in the numerator: (' + KW14 + ') ÷ (' + KS + ').')
        add(1e-7 / K, 'This uses 1.0 × 10<sup>−7</sup>, the [' + H3O + '] of pure water, in place of ' + KW + ' = ' + KW14 + '. The relation is ' + Kf + ' = ' + KW + ' ÷ ' + Kg + '.')
        return {
          stem: '<p>At 25°C, the value of ' + Kg + ' for ' + sp.name + ', ' + F + ', is ' + KS + '. What is the value of ' + Kf + ' for ' + (fromAcid ? 'its conjugate base, ' : 'its conjugate acid, ') + C + '?</p>',
          correct: { text: AS, v: ans, why: F + ' and ' + C + ' are a conjugate pair, so ' + KA + ' × ' + KB + ' = ' + KW + ' and ' + Kf + ' = (' + KW14 + ') ÷ (' + KS + ').' },
          wrong: apart(ans, pool, 0.05),
          solution: '<p>' + F + ' and ' + C + ' differ by one H<sup>+</sup>, so they are a conjugate acid–base pair. For any conjugate pair at 25°C, ' + KA + ' × ' + KB + ' = ' + KW + ' = ' + KW14 + '.</p><p>' + Kf + ' = ' + KW + ' ÷ ' + Kg + ' = (' + KW14 + ') ÷ (' + KS + ') = ' + AS + '.</p><p>The product is fixed, so the ' + (fromAcid ? 'stronger the acid, the weaker its conjugate base' : 'stronger the base, the weaker its conjugate acid') + '.</p>',
          takeaway: 'For a conjugate pair, Ka × Kb = Kw = 1.0 × 10<sup>−14</sup> at 25°C, so divide Kw by the constant you know.'.replace('Ka × Kb = Kw', KA + ' × ' + KB + ' = ' + KW).replace('divide Kw', 'divide ' + KW)
        }
      }
      if (mode === 'pk') {
        var fromA = h.chance(0.6), s2 = h.pick(fromA ? KAX : WB), p0 = p2(h, -lg(fromA ? s2.Ka : s2.Kb)), P0 = h.fix(p0, 2)
        var F2 = E(s2.f), C2 = E(fromA ? s2.b : s2.a), pg = fromA ? PKA : PKB, pf = fromA ? PKB : PKA, pans = 14 - p0, PA = h.fix(pans, 2)
        var addp = function (v, why) { pool.push({ text: h.fix(v, 2), v: p2(h, v), why: why }) }
        addp(p0, 'This assumes that ' + C2 + ' has the same p<i>K</i> as ' + F2 + '. For a conjugate pair ' + PKA + ' + ' + PKB + ' = 14.00, so the two are equal only when both are 7.00.')
        addp(14 + p0, 'This adds ' + P0 + ' to 14.00. Taking −log of ' + KA + ' × ' + KB + ' = ' + KW + ' gives ' + PKA + ' + ' + PKB + ' = 14.00, so ' + pf + ' = 14.00 − ' + P0 + '.')
        addp(14 / p0, 'This divides 14.00 by ' + P0 + '. The p<i>K</i> values of a conjugate pair add up to 14.00, so ' + pf + ' is found by subtraction: 14.00 − ' + P0 + '.')
        addp(-p0, 'This comes from taking the second constant as the reciprocal of the first (1/<i>K</i>), which simply changes the sign of the p<i>K</i>. The constants multiply to ' + KW + ', so ' + pf + ' = 14.00 − ' + P0 + '.')
        if (7 - p0 > 0.2) addp(7 - p0, 'This subtracts ' + P0 + ' from 7.00, the pH of neutral water, instead of from p' + KW + ' = 14.00. ' + PKA + ' + ' + PKB + ' equals 14.00 at 25°C.')
        return {
          stem: '<p>At 25°C, the ' + pg + ' of ' + s2.name + ', ' + F2 + ', is ' + P0 + '. What is the ' + pf + ' of ' + (fromA ? 'its conjugate base, ' : 'its conjugate acid, ') + C2 + '?</p>',
          correct: { text: PA, v: p2(h, pans), why: 'For a conjugate pair ' + PKA + ' + ' + PKB + ' = 14.00 at 25°C, so ' + pf + ' = 14.00 − ' + P0 + '.' },
          wrong: apartAbs(p2(h, pans), pool, 0.1),
          solution: '<p>' + F2 + ' and ' + C2 + ' are a conjugate acid–base pair, so ' + KA + ' × ' + KB + ' = ' + KW + '. Taking −log of both sides gives ' + PKA + ' + ' + PKB + ' = p' + KW + ' = 14.00 at 25°C.</p><p>' + pf + ' = 14.00 − ' + P0 + ' = ' + PA + '. A ' + (pans > p0 ? 'larger' : 'smaller') + ' p<i>K</i> means a ' + (pans > p0 ? 'smaller' : 'larger') + ' <i>K</i>, so ' + C2 + ' is ' + (pans > p0 ? 'weaker' : 'stronger') + ' as a' + (fromA ? ' base' : 'n acid') + ' than ' + F2 + ' is as a' + (fromA ? 'n acid' : ' base') + '.</p>',
          takeaway: 'For a conjugate pair at 25°C, pKa + pKb = 14.00: subtract the known p-value from 14.00.'.replace('pKa', PKA).replace('pKb', PKB)
        }
      }
      // mode 'stronger': which of two conjugate bases is stronger
      var two = h.sample(KAX, 2)
      if (Math.abs(lg(two[0].Ka / two[1].Ka)) < 1) return null
      var st = two[0].Ka > two[1].Ka ? two[0] : two[1], wk = st === two[0] ? two[1] : two[0]
      var kbW = 1e-14 / wk.Ka, kbS = 1e-14 / st.Ka
      function ch(s, v) { return E(s.b) + ', with ' + KB + ' = ' + K2(h, v) }
      var wrong = [
        { text: ch(st, kbS), why: 'This picks the conjugate base of the stronger acid, ' + E(st.f) + '. An acid that gives up H<sup>+</sup> easily has a conjugate base that holds H<sup>+</sup> weakly: ' + KB + ' of ' + E(st.b) + ' is ' + K2(h, kbS) + ', smaller than ' + K2(h, kbW) + '.' },
        { text: ch(st, st.Ka), why: 'This gives each conjugate base the same constant as its acid, which makes the base of the stronger acid look stronger. In fact ' + KB + ' = ' + KW + '/' + KA + ', so ' + E(st.b) + ' has ' + KB + ' = ' + K2(h, kbS) + '.' },
        { text: ch(wk, 1 / wk.Ka), why: 'This uses ' + KB + ' = 1/' + KA + ' = 1 ÷ (' + K2(h, wk.Ka) + '). The base is chosen correctly, but the constants of a conjugate pair multiply to ' + KW + ', so ' + KB + ' = ' + K2(h, kbW) + '.' },
        { text: ch(st, st.Ka * 1e-14), why: 'This multiplies each ' + KA + ' by ' + KW + ' instead of dividing ' + KW + ' by it, which makes the base of the stronger acid look stronger. The correct constants are ' + K2(h, kbS) + ' for ' + E(st.b) + ' and ' + K2(h, kbW) + ' for ' + E(wk.b) + '.' }
      ]
      var order = h.chance(0.5) ? [two[0], two[1]] : [two[1], two[0]]
      return {
        stem: '<p>At 25°C, ' + KA + ' = ' + K2(h, order[0].Ka) + ' for ' + order[0].name + ', ' + E(order[0].f) + ', and ' + KA + ' = ' + K2(h, order[1].Ka) + ' for ' + order[1].name + ', ' + E(order[1].f) + '. Which of the following identifies the stronger base of the two conjugate bases, ' + E(order[0].b) + ' and ' + E(order[1].b) + ', and gives its ' + KB + '?</p>',
        correct: { text: ch(wk, kbW), why: E(wk.f) + ' is the weaker acid (smaller ' + KA + '), so its conjugate base is the stronger base, with ' + KB + ' = ' + KW + ' ÷ (' + K2(h, wk.Ka) + ').' },
        wrong: wrong,
        solution: '<p>For each conjugate pair ' + KA + ' × ' + KB + ' = ' + KW + ', so ' + KB + ' = ' + KW + ' ÷ ' + KA + '.</p><p>' + E(wk.b) + ': ' + KB + ' = (' + KW14 + ') ÷ (' + K2(h, wk.Ka) + ') = ' + K2(h, kbW) + '. ' + E(st.b) + ': ' + KB + ' = (' + KW14 + ') ÷ (' + K2(h, st.Ka) + ') = ' + K2(h, kbS) + '.</p><p>The weaker acid, ' + E(wk.f) + ', has the stronger conjugate base, ' + E(wk.b) + '.</p>',
        takeaway: 'The weaker the acid (smaller Ka), the stronger its conjugate base (larger Kb), because Ka × Kb = Kw.'.replace('smaller Ka', 'smaller ' + KA).replace('larger Kb', 'larger ' + KB).replace('Ka × Kb = Kw', KA + ' × ' + KB + ' = ' + KW)
      }
    }
  })

  // ---- 8.4 mixing a strong acid with a strong base ----
  var MIXA = [{ f: 'HCl', n: 1 }, { f: 'HNO3', n: 1 }, { f: 'HBr', n: 1 }, { f: 'HClO4', n: 1 }, { f: 'H2SO4', n: 2 }]
  var MIXB = [{ f: 'NaOH', n: 1, max: 0.25 }, { f: 'KOH', n: 1, max: 0.25 }, { f: 'LiOH', n: 1, max: 0.25 }, { f: 'Ba(OH)2', n: 2, max: 0.1 }, { f: 'Sr(OH)2', n: 2, max: 0.05 }]
  Gen.define({
    id: 'u8-mix-ph', topic: '8.4', also: ['8.2'], skill: 'calc', difficulty: 3, title: 'pH after mixing a strong acid and a strong base (one in excess)',
    make: function (h) {
      // H2SO4 is used only with a group 1 hydroxide in excess: both protons are then neutralized, no insoluble sulfate forms,
      // and no HSO4− is left whose partial ionization would complicate the pH.
      var two = h.int(0, 2), A = two === 1 ? MIXA[4] : h.pick(MIXA.slice(0, 4)), B = two === 2 ? h.pick(MIXB.slice(3)) : h.pick(MIXB.slice(0, 3))
      var Ca, Cb, Va, Vb, molH, molOH, net, Vt, ok = false
      for (var t = 0; t < 60 && !ok; t++) {
        Ca = h.pick([0.0500, 0.0750, 0.100, 0.120, 0.150, 0.200, 0.250]); Cb = h.pick([0.0250, 0.0400, 0.0500, 0.0750, 0.100, 0.150, 0.200, 0.250].filter(function (c) { return c <= B.max }))
        Va = h.pick([10.0, 15.0, 20.0, 25.0, 30.0, 40.0, 50.0]); Vb = h.pick([10.0, 15.0, 20.0, 25.0, 30.0, 40.0, 50.0])
        molH = A.n * Ca * Va / 1000; molOH = B.n * Cb * Vb / 1000; net = molH - molOH; Vt = (Va + Vb) / 1000
        if (A.n === 2 && net >= 0) continue
        if (Math.abs(net) < 0.15 * Math.min(molH, molOH) || Math.abs(net) / Vt < 1e-3) continue
        ok = true
      }
      if (!ok) return null
      function pHof(nm, VL) { if (Math.abs(nm) < 1e-15) return 7; return nm > 0 ? -lg(nm / VL) : 14 + lg(-nm / VL) }
      var pH = pHof(net, Vt), acidX = net > 0
      if (h.fix(pHof(h.roundSig(molH, 3) - h.roundSig(molOH, 3), Vt), 2) !== h.fix(pH, 2) || h.fix(pHof(h.roundSig(net, 3), h.roundSig(Vt, 3)), 2) !== h.fix(pH, 2)) return null
      var FA = E(A.f), FB = E(B.f), ex = Math.abs(net), EX = h.sig(ex, 3), VT = vol(h, Va + Vb), VTL = h.sig(Vt, 3), cx = ex / Vt, CX = h.sig(cx, 3)
      var ion = acidX ? H3O : OH, ionB = '[' + ion + ']', PH = h.fix(pH, 2), POH = h.fix(14 - pH, 2)
      var MH = h.sig(molH, 3), MOH = h.sig(molOH, 3), Vx = acidX ? Va : Vb
      var pool = []
      function add(v, why) { pool.push({ text: h.fix(v, 2), v: p2(h, v), why: why }) }
      var netM = A.n * Ca - B.n * Cb
      if (Math.abs(netM) > 1e-9) add(pHof(netM, 1), 'This subtracts the molarities, ' + h.sig(A.n * Ca, 3) + ' M − ' + h.sig(B.n * Cb, 3) + ' M, and takes the log of the difference. Molarities cannot be subtracted when different volumes are mixed: compare moles, ' + MH + ' mol H<sup>+</sup> and ' + MOH + ' mol ' + OH + ', then divide the excess by the total volume.')
      add(pHof(net, 1), 'This uses the excess amount, ' + EX + ' mol of ' + ion + ', as if it were a molarity. The excess must be divided by the total volume of the mixture, ' + VTL + ' L.')
      add(pHof(net, Vx / 1000), 'This divides the excess ' + ion + ' by the volume of the ' + (acidX ? 'acid' : 'base') + ' solution alone, ' + vol(h, Vx) + '. After mixing, the ions are spread through the total volume, ' + vol(h, Va) + ' + ' + vol(h, Vb) + ' = ' + VT + '.')
      add(14 - pH, acidX ? 'This is the pOH, 14.00 − ' + PH + '. The excess ion is ' + H3O + ', so −log(' + CX + ') is already the pH.' : 'This is the pOH, −log(' + CX + '). The excess ion is ' + OH + ', so the pH is 14.00 − ' + POH + '.')
      if (A.n === 2) add(pHof(Ca * Va / 1000 - molOH, Vt), 'This counts one H<sup>+</sup> per ' + FA + ' instead of two. Both protons of ' + FA + ' are neutralized by ' + OH + ', so the acid supplies 2 × ' + h.sig(Ca * Va / 1000, 3) + ' = ' + MH + ' mol H<sup>+</sup>.')
      if (B.n === 2) add(pHof(molH - Cb * Vb / 1000, Vt), 'This counts one ' + OH + ' per ' + FB + ' instead of two. Each formula unit of ' + FB + ' releases two ' + OH + ' ions, so the base supplies 2 × ' + h.sig(Cb * Vb / 1000, 3) + ' = ' + MOH + ' mol ' + OH + '.')
      add(7, 'This assumes that mixing an acid with a base always gives a neutral solution. That is true only when the moles of H<sup>+</sup> and ' + OH + ' are equal; here ' + EX + ' mol of ' + ion + ' is left over.')
      add(acidX ? -lg(A.n * Ca) : 14 + lg(B.n * Cb), 'This is the pH of the original ' + (acidX ? FA : FB) + ' solution. It ignores both the neutralization by the ' + (acidX ? 'base' : 'acid') + ' and the dilution that happens when the two solutions are combined.')
      var stem = '<p>A ' + vol(h, Va) + ' sample of ' + h.sig(Ca, 3) + ' M ' + FA + '(aq) is mixed with ' + vol(h, Vb) + ' of ' + h.sig(Cb, 3) + ' M ' + FB + '(aq) at 25°C.' + (A.n === 2 ? ' Both protons of ' + FA + ' react with ' + OH + '.' : '') + ' Assuming that the volumes are additive, what is the pH of the resulting solution?</p>'
      return {
        stem: stem.replace('<p>A 8', '<p>An 8'),
        correct: { text: PH, v: p2(h, pH), why: 'The ' + (acidX ? 'acid' : 'base') + ' is in excess by ' + EX + ' mol, which in ' + VTL + ' L gives ' + ionB + ' = ' + CX + ' M' + (acidX ? ' and this pH.' : ', pOH = ' + POH + ', and pH = 14.00 − ' + POH + '.') },
        wrong: apartAbs(p2(h, pH), pool, 0.1),
        solution: '<p>Moles of H<sup>+</sup> = ' + (A.n === 2 ? '2 × ' : '') + h.sig(Ca, 3) + ' M × ' + h.sig(Va / 1000, 3) + ' L = ' + MH + ' mol. Moles of ' + OH + ' = ' + (B.n === 2 ? '2 × ' : '') + h.sig(Cb, 3) + ' M × ' + h.sig(Vb / 1000, 3) + ' L = ' + MOH + ' mol.</p><p>H<sup>+</sup>(aq) + ' + OH + '(aq) → H<sub>2</sub>O(l) goes to completion, leaving ' + EX + ' mol of ' + ion + ' in ' + VT + ' = ' + VTL + ' L, so ' + ionB + ' = ' + EX + ' ÷ ' + VTL + ' = ' + CX + ' M.</p><p>' + (acidX ? 'pH = −log(' + CX + ') = ' + PH + '.' : 'pOH = −log(' + CX + ') = ' + POH + '; pH = 14.00 − ' + POH + ' = ' + PH + '.') + '</p>',
        takeaway: 'Compare moles, not molarities: let H+ and OH− cancel, then divide the excess by the total volume before taking the log.'.replace('H+', 'H<sup>+</sup>').replace('OH−', OH)
      }
    }
  })

  // ---- 8.5 titrations ----
  var T_MONO = [
    { f: 'HCl', name: 'hydrochloric acid', strong: true }, { f: 'HNO3', name: 'nitric acid', strong: true },
    { f: 'CH3COOH', name: 'acetic acid' }, { f: 'HCOOH', name: 'formic acid' }, { f: 'C6H5COOH', name: 'benzoic acid' },
    { f: 'HF', name: 'hydrofluoric acid' }, { f: 'HNO2', name: 'nitrous acid' }, { f: 'C2H5COOH', name: 'propanoic acid' }, { f: 'HOCl', name: 'hypochlorous acid' }
  ]
  var T_DI = [
    { f: 'H2C2O4', name: 'oxalic acid' }, { f: 'H2C3H2O4', name: 'malonic acid' }, { f: 'H2C4H4O4', name: 'succinic acid' },
    { f: 'H2C4H2O4', name: 'maleic acid' }, { f: 'H2C4H4O6', name: 'tartaric acid' }
  ]
  var T_BASE = [{ f: 'NH3', name: 'ammonia' }, { f: 'CH3NH2', name: 'methylamine' }, { f: 'C2H5NH2', name: 'ethylamine' }]
  var ORDN = ['', 'first', 'second']

  Gen.define({
    id: 'u8-titration', topic: '8.5', skill: 'calc', difficulty: 2, title: 'Titrations: equivalence volume, analyte concentration, pKa at half-equivalence, half-equivalence volume (mono- and diprotic)',
    make: function (h) {
      var mode = h.pick(['veq', 'veq', 'conc', 'conc', 'pka', 'pka', 'half', 'half'])
      var CA = [0.0500, 0.0800, 0.100, 0.120, 0.150, 0.200], VA = [10.0, 15.0, 20.0, 25.0, 30.0, 40.0, 50.0], CB = [0.0500, 0.0750, 0.100, 0.125, 0.150, 0.200, 0.250]
      var pool = []
      function mL(x) { return h.sig(x, 3) + ' mL' }

      if (mode === 'veq' || mode === 'conc') {
        var kind = h.pick(['mono', 'mono', 'mono', 'di', 'di', 'base']), sp = h.pick(kind === 'mono' ? T_MONO : kind === 'di' ? T_DI : T_BASE)
        var k = kind === 'di' ? h.int(1, 2) : 1, ti = kind === 'base' ? h.pick([{ f: 'HCl' }, { f: 'HNO3' }]) : h.pick([{ f: 'NaOH' }, { f: 'KOH' }])
        var Ca, Va, Cb, V, ok = false
        for (var t = 0; t < 60 && !ok; t++) {
          Ca = h.pick(CA); Va = h.pick(VA); Cb = h.pick(CB)
          var nP = kind === 'di' ? 2 : 1
          if (nP * Ca * Va / Cb > 50 || Ca * Va / Cb < 5 || Math.abs(Ca / Cb - 1) < 0.15) continue
          ok = true
        }
        if (!ok) return null
        var F = E(sp.f), T = E(ti.f), what = kind === 'base' ? 'base' : 'acid'
        var desc = kind === 'di' ? sp.name + ', ' + F + ', a diprotic acid' : sp.name + ', ' + F
        var point = kind === 'di' ? 'the ' + ORDN[k] + ' equivalence point' : 'the equivalence point'
        var rxn = kind === 'base' ? 'each mole of ' + F + ' reacts with one mole of H<sub>3</sub>O<sup>+</sup>' : kind === 'di' ? (k === 2 ? 'both protons have reacted (each mole of ' + F + ' uses two moles of ' + OH + ')' : 'one proton has reacted (each mole of ' + F + ' uses one mole of ' + OH + ')') : 'each mole of ' + F + ' reacts with one mole of ' + OH
        var titr = kind === 'base' ? 'H<sub>3</sub>O<sup>+</sup>' : OH

        if (mode === 'veq') {
          V = k * Ca * Va / Cb
          var nA = Ca * Va / 1000, NA = h.sig(nA, 3)
          pool.push({ text: mL(k * Va * Cb / Ca), v: k * Va * Cb / Ca, why: 'This inverts the concentration ratio, ' + mL(Va) + ' × (' + h.sig(Cb, 3) + ' ÷ ' + h.sig(Ca, 3) + ')' + (k === 2 ? ' × 2' : '') + '. The ' + (Cb > Ca ? 'more' : 'less') + ' concentrated titrant needs a ' + (Cb > Ca ? 'smaller' : 'larger') + ' volume than the sample, so multiply by ' + h.sig(Ca, 3) + ' ÷ ' + h.sig(Cb, 3) + '.' })
          if (kind === 'di' && k === 2) pool.push({ text: mL(Ca * Va / Cb), v: Ca * Va / Cb, why: 'This counts only one proton per ' + F + '. That volume reaches the first equivalence point; the second needs twice as much ' + T + ', because each ' + F + ' gives up two protons.' })
          if (kind === 'di' && k === 1) pool.push({ text: mL(2 * Ca * Va / Cb), v: 2 * Ca * Va / Cb, why: 'This counts both protons of ' + F + ', which gives the volume at the second equivalence point. At the first equivalence point only one proton per ' + F + ' has reacted.' })
          pool.push({ text: mL(V / 2), v: V / 2, why: 'This is the half-equivalence volume, where only half of the ' + what + ' has been neutralized. At ' + point + ' the moles of ' + titr + ' added equal ' + (k === 2 ? 'twice ' : '') + 'the moles of ' + F + ', ' + NA + ' mol.' })
          pool.push({ text: mL(V + Va), v: V + Va, why: 'This adds the ' + mL(Va) + ' sample to the titrant volume, giving the total volume of the mixture at ' + point + '. The question asks only for the volume of ' + T + '(aq) added from the buret.' })
          pool.push({ text: mL(Va), v: Va, why: 'This assumes equal volumes react. Equal volumes would contain equal moles only if the concentrations were equal' + (kind === 'di' ? ' and the acid were monoprotic' : '') + '; here ' + h.sig(Ca, 3) + ' M ' + F + ' is titrated with ' + h.sig(Cb, 3) + ' M ' + T + '.' })
          return {
            stem: '<p>A ' + mL(Va) + ' sample of ' + h.sig(Ca, 3) + ' M ' + desc + ', is titrated with ' + h.sig(Cb, 3) + ' M ' + T + '(aq). What volume of ' + T + '(aq) must be added to reach ' + point + '?</p>',
            correct: { text: mL(V), v: V, why: 'The sample contains ' + NA + ' mol of ' + F + '; at ' + point + ' ' + (k === 2 ? 'twice that amount, ' + h.sig(2 * nA, 3) + ' mol, ' : 'the same amount ') + 'of ' + titr + ' has been added, which is this volume of ' + h.sig(Cb, 3) + ' M ' + T + '.' },
            wrong: apart(V, pool.filter(function (w) { return w.v <= 100 }), 0.03),
            solution: '<p>Moles of ' + F + ' = ' + h.sig(Ca, 3) + ' M × ' + h.sig(Va / 1000, 3) + ' L = ' + NA + ' mol.</p><p>At ' + point + ', ' + rxn + ', so moles of ' + titr + ' needed = ' + (k === 2 ? '2 × ' + NA + ' = ' + h.sig(2 * nA, 3) : NA) + ' mol.</p><p>Volume of ' + T + ' = ' + h.sig(k * nA, 3) + ' mol ÷ ' + h.sig(Cb, 3) + ' M = ' + h.sig(V / 1000, 3) + ' L = ' + mL(V) + '.</p>',
            takeaway: 'At an equivalence point, moles of titrant = moles of analyte × the number of protons (or H+ accepted) that have reacted; then V = moles ÷ titrant molarity.'.replace('H+', 'H<sup>+</sup>')
          }
        }
        // mode 'conc': analyte concentration from the equivalence volume
        V = h.roundSig(k * Ca * Va / Cb, 3); var Cc = Cb * V / (k * Va), nT = Cb * V / 1000, NT = h.sig(nT, 3)
        // The solution prints rounded moles; halving or dividing them must give the printed values.
        if (h.sig(h.roundSig(nT, 3) / k, 3) !== h.sig(nT / k, 3) || h.sig(h.roundSig(nT / k, 3) / (Va / 1000), 3) !== h.sig(Cc, 3)) return null
        pool.push({ text: h.sig(Cb * Va / (k * V), 3) + ' M', v: Cb * Va / (k * V), why: 'This inverts the volume ratio, ' + h.sig(Cb, 3) + ' M × (' + mL(Va) + ' ÷ ' + mL(V) + ')' + (k === 2 ? ' ÷ 2' : '') + '. The moles of ' + titr + ' come from the titrant volume, ' + mL(V) + '; dividing by the sample volume, ' + mL(Va) + ', gives the concentration.' })
        if (kind === 'di' && k === 2) pool.push({ text: h.sig(Cb * V / Va, 3) + ' M', v: Cb * V / Va, why: 'This forgets that ' + F + ' gives up two protons by the second equivalence point. The ' + NT + ' mol of ' + OH + ' neutralized ' + h.sig(nT / 2, 3) + ' mol of ' + F + ', not ' + NT + ' mol.' })
        if (kind === 'di' && k === 1) pool.push({ text: h.sig(Cb * V / (2 * Va), 3) + ' M', v: Cb * V / (2 * Va), why: 'This divides by 2 for the two protons of ' + F + '. At the first equivalence point only one proton per ' + F + ' has reacted, so moles of ' + F + ' = moles of ' + OH + ' = ' + NT + ' mol.' })
        pool.push({ text: h.sig(Cb * V / (k * (Va + V)), 3) + ' M', v: Cb * V / (k * (Va + V)), why: 'This divides the moles of ' + F + ' by the total volume at ' + point + ', ' + mL(Va + V) + '. The question asks for the concentration of the original sample, whose volume was ' + mL(Va) + '.' })
        pool.push({ text: h.sig(nT / k, 3) + ' M', v: nT / k, why: 'This is the number of moles of ' + F + ' in the sample, ' + h.sig(nT / k, 3) + ' mol, not its concentration. The moles must still be divided by the sample volume, ' + h.sig(Va / 1000, 3) + ' L.' })
        if (kind !== 'di') pool.push({ text: h.sig(Cb, 3) + ' M', v: Cb, why: 'This assumes the ' + what + ' and the titrant have equal concentrations at the equivalence point. What is equal there is the number of moles, and the two volumes, ' + mL(Va) + ' and ' + mL(V) + ', are different.' })
        return {
          stem: '<p>A ' + mL(Va) + ' sample of ' + desc + ', of unknown concentration is titrated with ' + h.sig(Cb, 3) + ' M ' + T + '(aq). ' + cap(point) + ' is reached after ' + mL(V) + ' of ' + T + '(aq) has been added. What was the concentration of ' + F + ' in the sample?</p>',
          correct: { text: h.sig(Cc, 3) + ' M', v: Cc, why: 'The titrant supplied ' + NT + ' mol of ' + titr + ', which reacted with ' + (k === 2 ? 'half as many, ' + h.sig(nT / 2, 3) + ' mol, ' : 'the same number of moles ') + 'of ' + F + ' in ' + h.sig(Va / 1000, 3) + ' L of sample.' },
          wrong: apart(Cc, pool, 0.03),
          solution: '<p>Moles of ' + titr + ' added = ' + h.sig(Cb, 3) + ' M × ' + h.sig(V / 1000, 3) + ' L = ' + NT + ' mol.</p><p>At ' + point + ', ' + rxn + ', so moles of ' + F + ' = ' + (k === 2 ? NT + ' ÷ 2 = ' + h.sig(nT / 2, 3) : NT) + ' mol.</p><p>[' + F + '] = ' + h.sig(nT / k, 3) + ' mol ÷ ' + h.sig(Va / 1000, 3) + ' L = ' + h.sig(Cc, 3) + ' M.</p>',
          takeaway: 'Use the titrant volume and molarity to get moles, convert with the reaction ratio, and divide by the original sample volume.'
        }
      }

      if (mode === 'pka') {
        // An unknown weak acid HA titrated with NaOH: read the pKa at the half-equivalence point.
        var pKa = h.step(3.50, 8.50, 0.01), Ka = Math.pow(10, -pKa), Veq = h.pick([16.0, 20.0, 24.0, 25.0, 30.0, 32.0, 40.0]), Vs = h.pick([20.0, 25.0, 40.0, 50.0]), Cn = h.pick([0.0800, 0.100, 0.120, 0.150])
        var Cx = Cn * Veq / Vs
        if (Cx < 0.04 || Cx > 0.25) return null
        var x0 = (-Ka + Math.sqrt(Ka * Ka + 4 * Ka * Cx)) / 2, P0 = p2(h, -lg(x0))
        var cA = Cx * Vs / (Vs + Veq), Kb = 1e-14 / Ka, oh = (-Kb + Math.sqrt(Kb * Kb + 4 * Kb * cA)) / 2, Peq = p2(h, 14 + lg(oh))
        var Px = p2(h, 14 + lg(Cn * 5 / (Vs + Veq + 5))), P = p2(h, pKa)
        if (Peq - P < 1.5 || P - P0 < 1) return null
        var rows = [[0, P0], [Veq / 2, P], [Veq, Peq], [Veq + 5, Px]]
        var table = { type: 'table', alt: 'Titration data for the weak acid HA with ' + h.sig(Cn, 3) + ' M NaOH, four readings: ' + rows.map(function (r) { return (r[0] ? h.sig(r[0], 3) : '0.00') + ' mL of NaOH added, pH ' + h.fix(r[1], 2) }).join('; ') + '.',
          headers: ['Volume of NaOH added (mL)', 'pH'], rows: rows.map(function (r) { return [r[0] ? h.sig(r[0], 3) : '0.00', h.fix(r[1], 2)] }) }
        var askK = h.chance(0.6), Ps = h.fix(P, 2), half = h.sig(Veq / 2, 3)
        var Cxs = h.sig(Cx, 3)
        var whyEq = 'the pH at the equivalence point, ' + h.fix(Peq, 2) + '. There all the HA has become A<sup>−</sup>, and the pH is above 7 because A<sup>−</sup> is a weak base; [HA] = [A<sup>−</sup>] only halfway there, at ' + half + ' mL.'
        var whyInit = 'the initial pH, ' + h.fix(P0, 2) + ', measured before any NaOH was added. Then the solution is almost all HA; [HA] = [A<sup>−</sup>] only after half of the acid has been neutralized, at ' + half + ' mL.'
        var whyB = '14.00 − ' + Ps + ' = ' + h.fix(14 - P, 2) + ', which is the p<i>K</i><sub>b</sub> of A<sup>−</sup>. At the half-equivalence point the pH itself equals the p<i>K</i><sub>a</sub> of HA, so no subtraction is needed.'
        var whyIce = 'Ka = [H3O+]²/[HA] with the original concentration, ' + Cxs + ' M. That formula holds only for a solution of the acid alone, where [A−] = [H3O+]; at the half-equivalence point [A−] = [HA], so Ka = [H3O+].'
        whyIce = whyIce.replace(/Ka =/g, KA + ' =').replace(/\[H3O\+\]/g, '[' + H3O + ']').replace('²', '<sup>2</sup>').replace('[A−]', '[A<sup>−</sup>]').replace('[A−]', '[A<sup>−</sup>]')
        var stemK = '<p>A ' + mL(Vs) + ' sample of a solution of an unknown weak monoprotic acid, HA, is titrated with ' + h.sig(Cn, 3) + ' M NaOH(aq) at 25°C. The equivalence point is reached when ' + mL(Veq) + ' of NaOH(aq) has been added. Selected data from the titration are shown in the table below.</p>'
        if (askK) {
          var Kc = Math.pow(10, -P)
          var addk = function (v, why) { pool.push({ text: K2(h, v), v: v, why: why }) }
          addk(Math.pow(10, -Peq), 'This takes the ' + PKA + ' to be ' + whyEq)
          addk(Math.pow(10, -(14 - P)), 'This uses ' + whyB)
          addk(Math.pow(10, -P0), 'This takes the ' + PKA + ' to be ' + whyInit)
          addk(Math.pow(10, -2 * P) / Cx, 'This applies ' + whyIce)
          return {
            stem: stemK, figures: [table], ask: '<p>Based on the data, what is the value of ' + KA + ' for HA?</p>',
            correct: { text: K2(h, Kc), v: Kc, why: 'At ' + half + ' mL, half of the HA has been converted to A<sup>−</sup>, so [HA] = [A<sup>−</sup>], pH = ' + PKA + ' = ' + Ps + ', and ' + KA + ' = 10<sup>−' + Ps + '</sup>.' },
            wrong: apart(Kc, pool, 0.08),
            solution: '<p>The half-equivalence point is at ' + mL(Veq) + ' ÷ 2 = ' + half + ' mL. There half of the HA has reacted (HA + ' + OH + ' → A<sup>−</sup> + H<sub>2</sub>O), so [HA] = [A<sup>−</sup>].</p><p>Then ' + KA + ' = [' + H3O + '][A<sup>−</sup>]/[HA] = [' + H3O + '], so pH = ' + PKA + ' = ' + Ps + ' (from the table).</p><p>' + KA + ' = 10<sup>−' + Ps + '</sup> = ' + K2(h, Kc) + '.</p>',
            takeaway: 'At the half-equivalence point [HA] = [A−], so pH = pKa there; the equivalence-point pH and the initial pH are not the pKa.'.replace('[A−]', '[A<sup>−</sup>]').replace('pKa', PKA).replace('the pKa', 'the ' + PKA)
          }
        }
        var addq = function (v, why) { pool.push({ text: h.fix(v, 2), v: p2(h, v), why: why }) }
        addq(Peq, 'This is ' + whyEq)
        addq(14 - P, 'This is ' + whyB)
        addq(P0, 'This is ' + whyInit)
        addq(2 * P + lg(Cx), 'This comes from applying ' + whyIce)
        return {
          stem: stemK, figures: [table], ask: '<p>Based on the data, what is the ' + PKA + ' of HA?</p>',
          correct: { text: Ps, v: P, why: 'At ' + half + ' mL, half of the HA has been converted to A<sup>−</sup>, so [HA] = [A<sup>−</sup>] and the pH there equals the ' + PKA + '.' },
          wrong: apartAbs(P, pool, 0.1),
          solution: '<p>The half-equivalence point is at ' + mL(Veq) + ' ÷ 2 = ' + half + ' mL. There half of the HA has reacted (HA + ' + OH + ' → A<sup>−</sup> + H<sub>2</sub>O), so [HA] = [A<sup>−</sup>].</p><p>By the Henderson–Hasselbalch equation, pH = ' + PKA + ' + log([A<sup>−</sup>]/[HA]) = ' + PKA + ' + log 1 = ' + PKA + '. From the table, the pH at ' + half + ' mL is ' + Ps + ', so ' + PKA + ' = ' + Ps + '.</p>',
          takeaway: 'At the half-equivalence point [HA] = [A−], so pH = pKa there; the equivalence-point pH and the initial pH are not the pKa.'.replace('[A−]', '[A<sup>−</sup>]').replace('pKa', PKA).replace('the pKa', 'the ' + PKA)
        }
      }

      // mode 'half': volume of titrant at which pH = pKa (or pKa1 / pKa2 of a diprotic acid)
      var di = h.chance(0.45), s3 = h.pick(di ? T_DI : T_MONO.filter(function (a) { return !a.strong })), which = di ? h.int(1, 2) : 1
      var C1, V1, C2, ok2 = false
      for (var t2 = 0; t2 < 60 && !ok2; t2++) {
        C1 = h.pick(CA); V1 = h.pick(VA); C2 = h.pick(CB)
        if ((di ? 2 : 1) * C1 * V1 / C2 > 50 || C1 * V1 / C2 < 8 || Math.abs(C1 / C2 - 1) < 0.15) continue
        ok2 = true
      }
      if (!ok2) return null
      var F3 = E(s3.f), V1e = C1 * V1 / C2, NA3 = h.sig(C1 * V1 / 1000, 3), tgt, target
      var dsc = di ? s3.name + ', ' + F3 + ', a diprotic acid' : s3.name + ', ' + F3
      if (!di) { tgt = PKA; target = V1e / 2 } else if (which === 1) { tgt = PKA + '<sub>1</sub>'; target = V1e / 2 } else { tgt = PKA + '<sub>2</sub>'; target = 1.5 * V1e }
      tgt = tgt.replace('<sub>a</sub><sub>1</sub>', '<sub>a1</sub>').replace('<sub>a</sub><sub>2</sub>', '<sub>a2</sub>')
      var E1 = mL(V1e), E2 = mL(2 * V1e)
      var inv = (di && which === 2 ? 1.5 : 0.5) * V1 * C2 / C1
      pool.push({ text: mL(inv), v: inv, why: 'This inverts the concentration ratio when finding the equivalence volume, using ' + mL(V1) + ' × (' + h.sig(C2, 3) + ' ÷ ' + h.sig(C1, 3) + '). The volume of NaOH that contains ' + NA3 + ' mol is ' + NA3 + ' mol ÷ ' + h.sig(C2, 3) + ' M = ' + E1 + '.' })
      if (!di) {
        pool.push({ text: E1, v: V1e, why: 'This is the full volume needed to reach the equivalence point, where all of the ' + F3 + ' has been converted to its conjugate base. The pH equals the ' + PKA + ' when only half of it has reacted.' })
        pool.push({ text: mL(V1e / 2 + V1), v: V1e / 2 + V1, why: 'This adds the ' + mL(V1) + ' sample to the half-equivalence volume, giving the total volume of the mixture. The question asks for the volume of NaOH(aq) added.' })
        pool.push({ text: mL(V1 / 2), v: V1 / 2, why: 'This takes half of the sample volume, as if the NaOH had the same concentration as the acid. Half of ' + NA3 + ' mol of ' + F3 + ' requires ' + h.sig(C1 * V1 / 2000, 3) + ' mol ÷ ' + h.sig(C2, 3) + ' M = ' + mL(V1e / 2) + ' of NaOH.' })
      } else if (which === 1) {
        pool.push({ text: E1, v: V1e, why: 'This is the first equivalence point (also half of the ' + E2 + ' needed for the second). At that point all of the ' + F3 + ' has lost one proton; pH = ' + tgt + ' when only half of it has.' })
        pool.push({ text: E2, v: 2 * V1e, why: 'This is the second equivalence point, where both protons of ' + F3 + ' have reacted. The pH equals ' + tgt + ' halfway to the first equivalence point.' })
        pool.push({ text: mL(1.5 * V1e), v: 1.5 * V1e, why: 'This is halfway between the first and second equivalence points, where [H' + F3.replace(/^H(<sub>2<\/sub>)?/, '') + '<sup>−</sup>] = [' + F3.replace(/^H(<sub>2<\/sub>)?/, '') + '<sup>2−</sup>] and pH = ' + PKA.replace('<sub>a</sub>', '<sub>a2</sub>') + '. ' + tgt + ' is reached halfway to the first equivalence point.' })
        pool.push({ text: mL(V1 / 2), v: V1 / 2, why: 'This takes half of the sample volume, as if the NaOH had the same concentration as the acid. Half of ' + NA3 + ' mol requires ' + h.sig(C1 * V1 / 2000, 3) + ' mol ÷ ' + h.sig(C2, 3) + ' M = ' + mL(V1e / 2) + ' of NaOH.' })
      } else {
        pool.push({ text: mL(V1e / 2), v: V1e / 2, why: 'This is halfway to the first equivalence point, where pH = ' + PKA.replace('<sub>a</sub>', '<sub>a1</sub>') + '. ' + tgt + ' is reached halfway between the first equivalence point (' + E1 + ') and the second (' + E2 + ').' })
        pool.push({ text: E1, v: V1e, why: 'This is half of the second equivalence volume, ' + E2 + ', which is the first equivalence point. ' + tgt + ' applies halfway through the second proton’s neutralization, between ' + E1 + ' and ' + E2 + '.' })
        pool.push({ text: E2, v: 2 * V1e, why: 'This is the second equivalence point, where both protons have been removed. ' + tgt + ' is reached when only half of the second protons have reacted, between ' + E1 + ' and ' + E2 + '.' })
      }
      var HA2 = F3.replace(/^H<sub>2<\/sub>/, 'H'), A2 = F3.replace(/^H<sub>2<\/sub>/, '')
      var expl = !di ? 'At the half-equivalence point half of the ' + F3 + ' has been converted to its conjugate base, so [HA] = [A<sup>−</sup>] and pH = ' + PKA + '. That point needs ' + E1 + ' ÷ 2 = ' + mL(target) + '.'
        : which === 1 ? 'Halfway to the first equivalence point, [' + F3 + '] = [' + HA2 + '<sup>−</sup>], so pH = ' + tgt + '. That point needs ' + E1 + ' ÷ 2 = ' + mL(target) + '.'
          : 'The second proton reacts between the first equivalence point (' + E1 + ') and the second (' + E2 + '). Halfway between them, [' + HA2 + '<sup>−</sup>] = [' + A2 + '<sup>2−</sup>], so pH = ' + tgt + ': ' + E1 + ' + ' + E1 + ' ÷ 2 = ' + mL(target) + '.'
      return {
        stem: '<p>A ' + mL(V1) + ' sample of ' + h.sig(C1, 3) + ' M ' + dsc + ', is titrated with ' + h.sig(C2, 3) + ' M NaOH(aq). What volume of NaOH(aq) has been added when the pH of the solution equals the ' + tgt + ' of ' + F3 + '?</p>',
        correct: { text: mL(target), v: target, why: (di ? 'The first equivalence point is at ' + E1 + ' and the second at ' + E2 + '; ' : 'The equivalence point is at ' + E1 + '; ') + 'pH = ' + tgt + ' ' + (di && which === 2 ? 'halfway between them, where [' + HA2 + '<sup>−</sup>] = [' + A2 + '<sup>2−</sup>].' : 'halfway to the ' + (di ? 'first ' : '') + 'equivalence point, where the acid and its conjugate base are equal.') },
        wrong: apart(target, pool.filter(function (w) { return w.v <= 100 }), 0.03),
        solution: '<p>Moles of ' + F3 + ' = ' + h.sig(C1, 3) + ' M × ' + h.sig(V1 / 1000, 3) + ' L = ' + NA3 + ' mol, so ' + (di ? 'each equivalence point needs ' : 'the equivalence point needs ') + NA3 + ' mol ÷ ' + h.sig(C2, 3) + ' M = ' + E1 + ' of NaOH' + (di ? ' (first at ' + E1 + ', second at ' + E2 + ').' : '.') + '</p><p>' + expl + '</p>',
        takeaway: di ? 'For a diprotic acid, pH = pKa1 halfway to the first equivalence point and pH = pKa2 halfway between the first and second.'.replace('pKa1', PKA.replace('<sub>a</sub>', '<sub>a1</sub>')).replace('pKa2', PKA.replace('<sub>a</sub>', '<sub>a2</sub>')) : 'pH = pKa when half of the weak acid has been neutralized, at half the equivalence volume.'.replace('pKa', PKA)
      }
    }
  })

  // ---- 8.9 Henderson–Hasselbalch ----
  // acid member (as = the compound dissolved, when it is a salt), base member (bs = the compound dissolved), constant given.
  var BUF = [
    { a: 'CH3COOH', an: 'acetic acid', b: 'CH3COO^−', bs: 'NaCH3COO', bn: 'sodium acetate', Ka: 1.8e-5, mol: true },
    { a: 'HCOOH', an: 'formic acid', b: 'HCOO^−', bs: 'NaHCOO', bn: 'sodium formate', Ka: 1.8e-4, mol: true },
    { a: 'HF', an: 'hydrofluoric acid', b: 'F^−', bs: 'NaF', bn: 'sodium fluoride', Ka: 6.8e-4, mol: true },
    { a: 'HNO2', an: 'nitrous acid', b: 'NO2^−', bs: 'NaNO2', bn: 'sodium nitrite', Ka: 4.5e-4, mol: true },
    { a: 'C6H5COOH', an: 'benzoic acid', b: 'C6H5COO^−', bs: 'NaC6H5COO', bn: 'sodium benzoate', Ka: 6.3e-5, mol: true },
    { a: 'HOCl', an: 'hypochlorous acid', b: 'OCl^−', bs: 'NaOCl', bn: 'sodium hypochlorite', Ka: 3.0e-8, mol: true },
    { a: 'HCN', an: 'hydrocyanic acid', b: 'CN^−', bs: 'NaCN', bn: 'sodium cyanide', Ka: 6.2e-10, mol: true },
    { a: 'H2PO4^−', as: 'NaH2PO4', an: 'sodium dihydrogen phosphate', b: 'HPO4^2−', bs: 'Na2HPO4', bn: 'sodium hydrogen phosphate', Ka: 6.2e-8 },
    { a: 'HCO3^−', as: 'NaHCO3', an: 'sodium hydrogen carbonate', b: 'CO3^2−', bs: 'Na2CO3', bn: 'sodium carbonate', Ka: 4.8e-11 },
    { a: 'NH4^+', as: 'NH4Cl', an: 'ammonium chloride', b: 'NH3', bs: 'NH3', bn: 'ammonia', Kb: 1.8e-5 },
    { a: 'CH3NH3^+', as: 'CH3NH3Cl', an: 'methylammonium chloride', b: 'CH3NH2', bs: 'CH3NH2', bn: 'methylamine', Kb: 4.4e-4 }
  ]
  Gen.define({
    id: 'u8-buffer-hh', topic: '8.9', also: ['8.8'], skill: 'calc', difficulty: 2, title: 'Buffer pH with Henderson–Hasselbalch: from amounts, the amount of conjugate base for a target pH, and partial neutralization',
    make: function (h) {
      var mode = h.pick(['ph', 'ph', 'design', 'react', 'react'])
      var bp = h.pick(mode === 'react' ? BUF.filter(function (x) { return x.mol }) : BUF)
      var HA = E(bp.a), A = E(bp.b), SA = E(bp.as || bp.a), SB = E(bp.bs), nameA = bp.as ? bp.an : bp.an, nameB = bp.bn
      var give = bp.Kb ? 'Kb' : h.chance(0.5) ? 'Ka' : 'pKa', pKa, kTxt, kSol
      if (give === 'Kb') {
        var pKb = -lg(bp.Kb); pKa = 14 - pKb
        kTxt = KB + ' for ' + SB + ' is ' + K2(h, bp.Kb)
        kSol = PKB + ' = −log(' + K2(h, bp.Kb) + ') = ' + h.fix(pKb, 2) + ', so the ' + PKA + ' of ' + HA + ' is 14.00 − ' + h.fix(pKb, 2) + ' = ' + h.fix(pKa, 2) + '. '
      } else if (give === 'Ka') {
        pKa = -lg(bp.Ka); kTxt = KA + ' for ' + HA + ' is ' + K2(h, bp.Ka); kSol = PKA + ' = −log(' + K2(h, bp.Ka) + ') = ' + h.fix(pKa, 2) + '. '
      } else {
        pKa = p2(h, -lg(bp.Ka)); kTxt = 'the ' + PKA + ' of ' + HA + ' is ' + h.fix(pKa, 2); kSol = ''
      }
      var PK = h.fix(pKa, 2), pool = []
      // A buffer pH outside 0–14 (e.g. from a natural-log pKa of a very weak acid) is not a believable choice.
      function addp(v, why) { if (v > 0 && v < 14) pool.push({ text: h.fix(v, 2), v: p2(h, v), why: why }) }
      function lr(r) { return (r >= 1 ? '+ ' : '− ') + h.fix(Math.abs(lg(r)), 2) }
      // ratio r = [A−]/[HA]; the key must not depend on rounding pKa or log r to two decimals.
      /** Henderson–Hasselbalch is valid when [H3O+] and [OH−] are small next to both buffer concentrations (at most 5%). */
      function hhOK(cHA, cA) { var ph = pKa + lg(cA / cHA); return Math.max(Math.pow(10, -ph), Math.pow(10, ph - 14)) <= 0.05 * Math.min(cHA, cA) }
      function stable(r) { return h.fix(pKa + lg(r), 2) === h.fix(p2(h, pKa) + p2(h, lg(r)), 2) }

      if (mode === 'ph' || mode === 'react') {
        var na, nb, r, stem, prep, vt, sub = mode === 'ph' ? (h.chance(0.5) ? 'mol' : 'mix') : 'react', Ca, Va, Cb, Vb, ok = false
        for (var t = 0; t < 60 && !ok; t++) {
          if (sub === 'mol') { na = h.step(0.050, 0.500, 0.010); nb = h.step(0.050, 0.500, 0.010) }
          else {
            Ca = h.pick([0.100, 0.150, 0.200, 0.250, 0.300, 0.400, 0.500]); Va = h.pick([20.0, 25.0, 40.0, 50.0, 75.0, 100.0])
            Cb = h.pick([0.100, 0.150, 0.200, 0.250, 0.300, 0.400, 0.500]); Vb = h.pick([10.0, 15.0, 20.0, 25.0, 40.0, 50.0, 75.0, 100.0])
            na = Ca * Va / 1000; nb = Cb * Vb / 1000
            if (sub === 'react') { if (nb >= na) continue; nb = Cb * Vb / 1000; na = Ca * Va / 1000 - nb }
          }
          r = nb / na
          if (r < 0.2 || r > 5 || Math.abs(lg(r)) < 0.15 || !stable(r)) continue
          if (sub === 'mol') { vt = h.pick([0.500, 1.00, 2.00]); if (Math.max(na, nb) / vt > 0.8) continue }   // stays well within the salts' solubility
          if (!hhOK(na / (sub === 'mol' ? vt : (Va + Vb) / 1000), nb / (sub === 'mol' ? vt : (Va + Vb) / 1000))) continue
          if (sub === 'mix' && Math.abs(lg(Cb / Ca) - lg(r)) < 0.1) continue
          ok = true
        }
        if (!ok) return null
        var pH = pKa + lg(r), PH = h.fix(pH, 2), NA = h.sig(na, 3), NB = h.sig(nb, 3)
        var R = h.sig(r, 3)
        addp(pKa - lg(r), 'This inverts the ratio, using log([' + HA + ']/[' + A + ']) = log(' + NA + '/' + NB + '). In the Henderson–Hasselbalch equation the conjugate base goes on top: pH = ' + PKA + ' + log([' + A + ']/[' + HA + ']).')
        addp(pKa, 'This takes the pH to be equal to the ' + PKA + ', which is true only when the acid and base members are present in equal amounts. Here [' + A + ']/[' + HA + '] = ' + R + ', so the log term is ' + lr(r) + '.')
        addp(pKa + Math.log(r), 'This uses the natural logarithm of the ratio, ln(' + R + ') = ' + h.fix(Math.log(r), 2) + '. The Henderson–Hasselbalch equation uses the base-10 logarithm: log(' + R + ') = ' + h.fix(lg(r), 2) + '.')
        if (give === 'Ka' && bp.Ka + lg(r) > 0.3) addp(bp.Ka + lg(r), 'This adds the log term to ' + KA + ' itself, ' + K2(h, bp.Ka) + ', instead of to ' + PKA + ' = −log ' + KA + ' = ' + PK + '. The equation is pH = ' + PKA + ' + log([' + A + ']/[' + HA + ']).')
        if (give === 'Ka') addp(-Math.log(bp.Ka) + lg(r), 'This finds the ' + PKA + ' with the natural logarithm, −ln(' + K2(h, bp.Ka) + ') = ' + h.fix(-Math.log(bp.Ka), 2) + '. The ' + PKA + ' is defined with the base-10 logarithm: −log(' + K2(h, bp.Ka) + ') = ' + PK + '.')
        if (give === 'Kb') {
          addp(14 - pKa + lg(r), 'This uses ' + PKB + ' = ' + h.fix(14 - pKa, 2) + ' of ' + SB + ' in place of the ' + PKA + ' of ' + HA + '. The Henderson–Hasselbalch equation written for pH needs ' + PKA + ' = 14.00 − ' + h.fix(14 - pKa, 2) + ' = ' + PK + '.')
          addp(14 - pH, 'This is the pOH, ' + PKB + ' + log([' + HA + ']/[' + A + ']) = ' + h.fix(14 - pH, 2) + '. It must still be subtracted from 14.00 to give the pH.')
        }
        var amounts
        if (sub === 'mol') {
          stem = '<p>A buffer solution is prepared by dissolving ' + NA + ' mol of ' + SA + ' and ' + NB + ' mol of ' + SB + ' in enough water to make ' + h.sig(vt, 3) + ' L of solution at 25°C. At this temperature, ' + kTxt + '. What is the pH of the buffer?</p>'
          amounts = 'Both species are in the same ' + h.sig(vt, 3) + ' L, so the ratio of concentrations equals the ratio of moles: [' + A + ']/[' + HA + '] = ' + NB + '/' + NA + ' = ' + R + '.'
        } else if (sub === 'mix') {
          addp(pKa + lg(Cb / Ca), 'This uses the ratio of the two molarities, ' + h.sig(Cb, 3) + '/' + h.sig(Ca, 3) + ', and ignores the volumes mixed. The two solutions have different volumes, so compare moles: ' + NB + ' mol of ' + A + ' and ' + NA + ' mol of ' + HA + '.')
          stem = '<p>A buffer is made by mixing ' + vol(h, Va) + ' of ' + h.sig(Ca, 3) + ' M ' + SA + '(aq) with ' + vol(h, Vb) + ' of ' + h.sig(Cb, 3) + ' M ' + SB + '(aq) at 25°C. At this temperature, ' + kTxt + '. What is the pH of the buffer?</p>'
          amounts = 'Moles of ' + HA + ' = ' + h.sig(Ca, 3) + ' M × ' + h.sig(Va / 1000, 3) + ' L = ' + NA + ' mol; moles of ' + A + ' = ' + h.sig(Cb, 3) + ' M × ' + h.sig(Vb / 1000, 3) + ' L = ' + NB + ' mol. Both are in the same final volume, so [' + A + ']/[' + HA + '] = ' + NB + '/' + NA + ' = ' + R + '.'
        } else {
          var n0 = Ca * Va / 1000, N0 = h.sig(n0, 3), Vt = (Va + Vb) / 1000
          addp(pKa + lg(nb / n0), 'This uses the initial amounts, ' + NB + ' mol ' + OH + ' and ' + N0 + ' mol ' + HA + ', without letting them react first. The ' + OH + ' converts ' + NB + ' mol of ' + HA + ' into ' + A + ', leaving ' + NA + ' mol of ' + HA + '.')
          addp(-lg(na / Vt), 'This treats the leftover ' + NA + ' mol of ' + HA + ' as a strong acid, [' + H3O + '] = ' + NA + ' mol ÷ ' + h.sig(Vt, 3) + ' L. ' + HA + ' is weak, and with its conjugate base present the mixture is a buffer.')
          stem = '<p>A ' + vol(h, Va) + ' sample of ' + h.sig(Ca, 3) + ' M ' + HA + '(aq) is mixed with ' + vol(h, Vb) + ' of ' + h.sig(Cb, 3) + ' M NaOH(aq) at 25°C. At this temperature, ' + kTxt + '. What is the pH of the resulting solution?</p>'
          amounts = 'Moles of ' + HA + ' = ' + h.sig(Ca, 3) + ' M × ' + h.sig(Va / 1000, 3) + ' L = ' + N0 + ' mol; moles of ' + OH + ' = ' + h.sig(Cb, 3) + ' M × ' + h.sig(Vb / 1000, 3) + ' L = ' + NB + ' mol. ' + HA + ' + ' + OH + ' → ' + A + ' + H<sub>2</sub>O goes to completion: ' + NB + ' mol of ' + A + ' forms and ' + N0 + ' − ' + NB + ' = ' + NA + ' mol of ' + HA + ' remains, so [' + A + ']/[' + HA + '] = ' + R + '.'
          stem = stem.replace('<p>A 8', '<p>An 8')
        }
        return {
          stem: stem,
          correct: { text: PH, v: p2(h, pH), why: (sub === 'react' ? 'After the ' + OH + ' reacts, ' + NB + ' mol of ' + A + ' and ' + NA + ' mol of ' + HA + ' are present, and ' : 'With [' + A + ']/[' + HA + '] = ' + R + ', ') + 'pH = ' + PK + ' + log(' + R + ').' },
          wrong: apartAbs(p2(h, pH), pool, 0.1),
          solution: '<p>' + kSol + amounts + '</p><p>Both members of the conjugate pair are present in substantial amounts, so the solution is a buffer and the Henderson–Hasselbalch equation applies: pH = ' + PKA + ' + log([' + A + ']/[' + HA + ']) = ' + PK + ' + log(' + R + ') = ' + PK + ' ' + lr(r) + ' = ' + PH + '.</p>',
          takeaway: (sub === 'react' ? 'Let the strong base react with the weak acid first; then pH = pKa + log(mol A− / mol HA).' : 'pH = pKa + log([A−]/[HA]); the base member goes on top, and a mole ratio works because both share one volume.').replace('pKa', PKA).replace('A−', 'A<sup>−</sup>').replace('A−', 'A<sup>−</sup>')
        }
      }

      // mode 'design': moles of the base member to add for a target pH
      var Vd, Cd, nHA, d, P, dd, nB, NH, Ps, okD = false
      for (var td = 0; td < 40 && !okD; td++) {
        Vd = h.pick([0.250, 0.500, 1.00, 2.00]); Cd = h.pick([0.100, 0.150, 0.200, 0.250, 0.300, 0.500]); nHA = Vd * Cd
        d = (h.chance(0.5) ? 1 : -1) * h.step(0.15, 0.80, 0.01); P = p2(h, p2(h, pKa) + d); dd = P - pKa
        if (Math.abs(dd) < 0.12 || P < 1 || P > 13 || !hhOK(Cd, Cd * Math.pow(10, dd))) continue
        nB = nHA * Math.pow(10, dd)
        if (nB / Vd > 0.8) continue   // a salt concentration that can really be dissolved (NaF, Na2HPO4 are about 1 M at most)
        if (h.sig(nHA * Math.pow(10, p2(h, dd)), 3) !== h.sig(nB, 3)) continue
        okD = true
      }
      if (!okD) return null
      NH = h.sig(nHA, 3); Ps = h.fix(P, 2)
      var ratio = Math.pow(10, dd), RS = h.sig(ratio, 3)
      function addm(v, why) { pool.push({ text: h.sig(v, 3) + ' mol', v: v, why: why }) }
      addm(nHA / ratio, 'This inverts the ratio, taking [' + HA + ']/[' + A + '] = 10<sup>' + h.fix(dd, 2) + '</sup>. Henderson–Hasselbalch gives log([' + A + ']/[' + HA + ']) = pH − ' + PKA + ' = ' + h.fix(dd, 2) + ', so the base member is ' + RS + ' times the acid.')
      addm(nHA, 'This adds as much ' + SB + ' as there is ' + HA + ', which makes pH = ' + PKA + ' = ' + PK + '. The target pH, ' + Ps + ', is ' + (dd > 0 ? 'above' : 'below') + ' the ' + PKA + ', so the amounts cannot be equal.')
      addm(nHA * Math.exp(dd), 'This undoes the logarithm with e<sup>' + h.fix(dd, 2) + '</sup> instead of 10<sup>' + h.fix(dd, 2) + '</sup>. The Henderson–Hasselbalch equation uses the base-10 logarithm, so the ratio is 10<sup>' + h.fix(dd, 2) + '</sup> = ' + RS + '.')
      addm(ratio, 'This is the ratio [' + A + ']/[' + HA + '] = ' + RS + ' itself, reported as a number of moles. The ratio must be multiplied by the moles of ' + HA + ' present, ' + NH + ' mol.')
      if (Vd !== 1) addm(Cd * ratio, 'This multiplies the ratio by the molarity of ' + HA + ', ' + h.sig(Cd, 3) + ' M, instead of by its moles. The solution has a volume of ' + h.sig(Vd, 3) + ' L, so it contains ' + NH + ' mol of ' + HA + '.')
      if (give === 'Kb') addm(nHA * Math.pow(10, P - (14 - pKa)), 'This uses the ' + PKB + ' of ' + SB + ', ' + h.fix(14 - pKa, 2) + ', in place of the ' + PKA + ' of ' + HA + ', ' + PK + '. The Henderson–Hasselbalch equation for pH requires ' + PKA + ' = 14.00 − ' + PKB + '.')
      return {
        stem: '<p>A chemist wants to prepare a buffer with a pH of ' + Ps + ' by adding ' + SB + ' to ' + h.sig(Vd, 3) + ' L of ' + h.sig(Cd, 3) + ' M ' + SA + '(aq) at 25°C. At this temperature, ' + kTxt + '. Assuming that the volume does not change, how many moles of ' + SB + ' must be added?</p>',
        correct: { text: h.sig(nB, 3) + ' mol', v: nB, why: 'log([' + A + ']/[' + HA + ']) = ' + Ps + ' − ' + PK + ' = ' + h.fix(dd, 2) + ', so the ratio is ' + RS + ', and ' + RS + ' × ' + NH + ' mol of ' + HA + ' gives this amount.' },
        wrong: apart(nB, pool, 0.04),
        solution: '<p>' + kSol + 'Henderson–Hasselbalch: ' + Ps + ' = ' + PK + ' + log([' + A + ']/[' + HA + ']), so log([' + A + ']/[' + HA + ']) = ' + h.fix(dd, 2) + ' and [' + A + ']/[' + HA + '] = 10<sup>' + h.fix(dd, 2) + '</sup> = ' + RS + '.</p><p>The solution contains ' + h.sig(Vd, 3) + ' L × ' + h.sig(Cd, 3) + ' M = ' + NH + ' mol of ' + HA + '. Both members share one volume, so moles of ' + A + ' needed = ' + RS + ' × ' + NH + ' mol = ' + h.sig(nB, 3) + ' mol.</p>',
        takeaway: 'To design a buffer, find [A−]/[HA] = 10 to the (pH − pKa), then multiply by the moles of HA present.'.replace('[A−]', '[A<sup>−</sup>]').replace('pKa', PKA)
      }
    }
  })

  // ---- 8.7 pH and pKa: predominant form, ratio, indicator choice ----
  // Conjugate pairs with pKa (2 decimals, from the Ka values above); mol: a neutral molecular acid.
  var PF = WA.map(function (a) { return { ha: a.f, a: a.b, name: a.name, pKa: Math.round(-lg(a.Ka) * 100) / 100, mol: true } }).concat([
    { ha: 'NH4^+', a: 'NH3', name: 'the ammonium ion', pKa: 9.25 }, { ha: 'CH3NH3^+', a: 'CH3NH2', name: 'the methylammonium ion', pKa: 10.64 },
    { ha: 'H2PO4^−', a: 'HPO4^2−', name: 'the dihydrogen phosphate ion', pKa: 7.21 }, { ha: 'HCO3^−', a: 'CO3^2−', name: 'the hydrogen carbonate ion', pKa: 10.32 },
    { ha: 'H2CO3', a: 'HCO3^−', name: 'carbonic acid', pKa: 6.37, mol: true }
  ])
  // Indicators: pKa, color-change range, color of HIn and of In−.
  var IND = [
    { n: 'methyl orange', pKa: 3.7, lo: 3.1, hi: 4.4, c1: 'red', c2: 'yellow' }, { n: 'bromophenol blue', pKa: 4.0, lo: 3.0, hi: 4.6, c1: 'yellow', c2: 'blue' },
    { n: 'bromocresol green', pKa: 4.7, lo: 3.8, hi: 5.4, c1: 'yellow', c2: 'blue' }, { n: 'methyl red', pKa: 5.1, lo: 4.4, hi: 6.2, c1: 'red', c2: 'yellow' },
    { n: 'bromothymol blue', pKa: 7.1, lo: 6.0, hi: 7.6, c1: 'yellow', c2: 'blue' }, { n: 'phenol red', pKa: 7.9, lo: 6.8, hi: 8.4, c1: 'yellow', c2: 'red' },
    { n: 'thymol blue', pKa: 8.9, lo: 8.0, hi: 9.6, c1: 'yellow', c2: 'blue' }, { n: 'phenolphthalein', pKa: 9.4, lo: 8.2, hi: 10.0, c1: 'colorless', c2: 'pink' },
    { n: 'thymolphthalein', pKa: 9.9, lo: 9.4, hi: 10.6, c1: 'colorless', c2: 'blue' }, { n: 'alizarin yellow R', pKa: 11.0, lo: 10.1, hi: 12.0, c1: 'yellow', c2: 'red' }
  ]
  // Titrations for the indicator question: weak acids with NaOH, weak bases with HCl (chosen so the equivalence point,
  // the half-equivalence point and the initial pH fall in different parts of the pH scale).
  var TIT = [
    { f: 'CH3COOH', name: 'acetic acid', K: 1.8e-5 }, { f: 'C6H5COOH', name: 'benzoic acid', K: 6.3e-5 }, { f: 'C2H5COOH', name: 'propanoic acid', K: 1.3e-5 },
    { f: 'HOCl', name: 'hypochlorous acid', K: 3.0e-8 }, { f: 'NH3', name: 'ammonia', K: 1.8e-5, base: true, ca: 'NH4^+' },
    { f: 'C5H5N', name: 'pyridine', K: 1.7e-9, base: true, ca: 'C5H5NH^+' }, { f: 'N2H4', name: 'hydrazine', K: 1.3e-6, base: true, ca: 'N2H5^+' }
  ]

  Gen.define({
    id: 'u8-predominant', topic: '8.7', also: ['8.5'], skill: 'concept', difficulty: 2, title: 'pH versus pKa: predominant form, the ratio [A−]/[HA], and choosing an indicator',
    make: function (h) {
      var mode = h.pick(['form', 'form', 'ratio', 'ind', 'ind'])
      var wrong = []
      if (mode === 'form' || mode === 'ratio') {
        var isInd = mode === 'form' && h.chance(0.3), sp, pK, dec
        if (isInd) { var ind = h.pick(IND.filter(function (x) { return x.pKa > 4 && x.pKa < 10.5 })); sp = { ha: 'HIn', a: 'In^−', name: ind.n, ind: ind }; pK = ind.pKa; dec = 1 }
        else { sp = h.pick(PF); pK = sp.pKa; dec = 2 }
        var pH
        if (mode === 'form' && Math.abs(pK - 7) >= 0.9 && h.chance(0.6)) {
          var lo = Math.min(7, pK) + 0.3, hi = Math.max(7, pK) - 0.3
          pH = h.step(Math.round(lo * 20) / 20, Math.round(hi * 20) / 20, 0.05)
        } else pH = h.clean(pK + (h.chance(0.5) ? 1 : -1) * h.step(0.3, mode === 'ratio' ? 1.5 : 2.5, 0.05))
        var D = h.clean(pH - pK)
        if (Math.abs(D) < 0.3 || Math.abs(pH - 7) < 0.25 || pH < 1 || pH > 13) return null
        var HA = E(sp.ha), A = E(sp.a), PKs = h.fix(pK, dec), PHs = h.fix(pH, 2), up = D > 0
        if (isInd) { HA = 'HIn (' + sp.ind.c1 + ')'; A = 'In<sup>−</sup> (' + sp.ind.c2 + ')' }
        var HAp = E(sp.ha), Ap = E(sp.a), R = Math.pow(10, D)
        var form = up ? A : HA, other = up ? HA : A
        if (mode === 'form') {
          var cmp = up ? 'higher' : 'lower'
          var correct = { text: form + ', because the pH is ' + cmp + ' than the ' + PKA, why: 'When pH ' + (up ? '&gt;' : '&lt;') + ' ' + PKA + ', [' + H3O + '] is ' + (up ? 'smaller' : 'larger') + ' than ' + KA + ', so [' + Ap + ']/[' + HAp + '] = 10<sup>' + h.fix(D, 2) + '</sup> is ' + (up ? 'greater' : 'less') + ' than 1.' }
          wrong.push({ text: other + ', because the pH is ' + cmp + ' than the ' + PKA, why: 'This reverses the rule. A pH ' + cmp + ' than the ' + PKA + ' means [' + H3O + '] is ' + (up ? 'smaller' : 'larger') + ' than ' + KA + ', which ' + (up ? 'pulls H<sup>+</sup> off ' + HAp + ', so the base form' : 'pushes H<sup>+</sup> onto ' + Ap + ', so the acid form') + ' predominates.' })
          wrong.push({ text: other + ', because [' + H3O + '] is ' + (up ? 'larger' : 'smaller') + ' than ' + KA, why: 'This reverses the link between pH and concentration. pH = ' + PHs + ' means [' + H3O + '] = 10<sup>−' + PHs + '</sup>, which is ' + (up ? 'smaller' : 'larger') + ' than ' + KA + ' = 10<sup>−' + PKs + '</sup>; ' + (up ? 'a higher pH means a lower' : 'a lower pH means a higher') + ' [' + H3O + '].' })
          if ((pH > 7) !== up) wrong.push({ text: (pH > 7 ? A : HA) + ', because the solution is ' + (pH > 7 ? 'basic' : 'acidic'), why: 'This compares the pH with 7 instead of with the ' + PKA + '. Which form predominates depends on [' + H3O + '] relative to ' + KA + ': at pH ' + PHs + ' and ' + PKA + ' ' + PKs + ', [' + Ap + ']/[' + HAp + '] = 10<sup>' + h.fix(D, 2) + '</sup>.' })
          if (Math.abs(D) < 1) wrong.push({ text: 'Equal amounts of ' + HAp + ' and ' + Ap + ', because the pH is within 1 unit of the ' + PKA, why: 'The two forms are equal only when pH = ' + PKA + ' exactly. At pH ' + PHs + ', [' + Ap + ']/[' + HAp + '] = 10<sup>' + h.fix(D, 2) + '</sup> = ' + h.sig(R, 2) + ', so one form clearly predominates.' })
          if (up && sp.mol && !isInd) wrong.push({ text: HA + ', because a weak acid is only slightly ionized in water', why: 'That is true of a solution of the acid alone, whose pH the acid itself sets. Here the pH has been adjusted to ' + PHs + ', above the ' + PKA + ', so most of the acid has lost its proton.' })
          var stemF = isInd
            ? '<p>' + cap(sp.name) + ' is an acid–base indicator, HIn, with ' + PKA + ' = ' + PKs + '. HIn is ' + sp.ind.c1 + ' and In<sup>−</sup> is ' + sp.ind.c2 + '. A few drops of the indicator are added to a solution whose pH is ' + PHs + ' at 25°C. Which form of the indicator predominates, and why?</p>'
            : '<p>The ' + PKA + ' of ' + sp.name + ', ' + HAp + ', is ' + PKs + ' at 25°C. A solution containing ' + HAp + ' and ' + Ap + ' is adjusted to a pH of ' + PHs + '. Which species is present at the higher concentration, and why?</p>'
          return {
            stem: stemF, correct: correct, wrong: wrong,
            solution: '<p>Compare the pH with the ' + PKA + ' using pH = ' + PKA + ' + log([' + Ap + ']/[' + HAp + ']): log([' + Ap + ']/[' + HAp + ']) = ' + PHs + ' − ' + PKs + ' = ' + h.fix(D, 2) + ', so [' + Ap + ']/[' + HAp + '] = ' + h.sig(R, 2) + '.</p><p>The ratio is ' + (up ? 'greater' : 'less') + ' than 1, so ' + (up ? Ap : HAp) + ' predominates' + (isInd ? ' and the indicator appears ' + (up ? sp.ind.c2 : sp.ind.c1) : '') + '. In general, pH &lt; ' + PKA + ' favors the acid form, pH &gt; ' + PKA + ' favors the base form, and they are equal at pH = ' + PKA + '. Whether the solution is acidic or basic (pH versus 7) does not decide this.</p>',
            takeaway: 'Compare pH with pKa, not with 7: below the pKa the acid form predominates, above it the base form does.'.replace(/pKa/g, PKA)
          }
        }
        // mode 'ratio'
        var lab = '[' + Ap + ']/[' + HAp + ']'
        function fOf(v) { return v > 1 ? Ap : HAp }
        function ch(v, f) { return lab + ' = ' + h.sig(v, 2) + '; ' + f + ' predominates' }
        var cands = [
          { v: 1 / R, why: 'This reverses the sign of the exponent, 10<sup>' + PKs + ' − ' + PHs + '</sup>, which is [' + HAp + ']/[' + Ap + ']. From pH = ' + PKA + ' + log(' + lab + '), log(' + lab + ') = pH − ' + PKA + ' = ' + h.fix(D, 2) + '.' },
          { v: Math.exp(D), why: 'This undoes the logarithm with e<sup>' + h.fix(D, 2) + '</sup>. The Henderson–Hasselbalch equation uses the base-10 logarithm, so ' + lab + ' = 10<sup>' + h.fix(D, 2) + '</sup> = ' + h.sig(R, 2) + '.' },
          { v: Math.pow(10, 14 - pH - pK), why: 'This uses the pOH, 14.00 − ' + PHs + ' = ' + h.fix(14 - pH, 2) + ', in place of the pH. The ratio depends on pH − ' + PKA + ' = ' + h.fix(D, 2) + ', so ' + lab + ' = 10<sup>' + h.fix(D, 2) + '</sup>.' }
        ]
        if (D > 0) cands.push({ v: D, why: 'This takes the difference pH − ' + PKA + ' = ' + h.fix(D, 2) + ' as the ratio without undoing the logarithm. The difference equals log(' + lab + '), so the ratio is 10<sup>' + h.fix(D, 2) + '</sup> = ' + h.sig(R, 2) + '.' })
        var kept = apart(R, cands, 0.12)
        kept.forEach(function (c) { wrong.push({ text: ch(c.v, fOf(c.v)), why: c.why }) })
        wrong.push({ text: ch(R, fOf(1 / R)), why: 'The ratio is right but the predominance rule is reversed: ' + lab + ' = ' + h.sig(R, 2) + ' is ' + (R > 1 ? 'greater' : 'less') + ' than 1, so there is ' + (R > 1 ? 'more' : 'less') + ' ' + Ap + ' than ' + HAp + ', as expected when the pH is ' + (up ? 'above' : 'below') + ' the ' + PKA + '.' })
        return {
          stem: '<p>The ' + PKA + ' of ' + sp.name + ', ' + HAp + ', is ' + PKs + ' at 25°C. In a solution whose pH is ' + PHs + ', which of the following gives the ratio ' + lab + ' and the species that predominates?</p>',
          correct: { text: ch(R, fOf(R)), why: 'log(' + lab + ') = pH − ' + PKA + ' = ' + PHs + ' − ' + PKs + ' = ' + h.fix(D, 2) + ', so the ratio is 10<sup>' + h.fix(D, 2) + '</sup>, and ' + (R > 1 ? 'a ratio above 1 means the base form' : 'a ratio below 1 means the acid form') + ' predominates.' },
          wrong: wrong,
          solution: '<p>Rearrange pH = ' + PKA + ' + log(' + lab + '): log(' + lab + ') = pH − ' + PKA + ' = ' + PHs + ' − ' + PKs + ' = ' + h.fix(D, 2) + '.</p><p>' + lab + ' = 10<sup>' + h.fix(D, 2) + '</sup> = ' + h.sig(R, 2) + '. Because the ratio is ' + (R > 1 ? 'greater' : 'less') + ' than 1, there is ' + (R > 1 ? 'more' : 'less') + ' ' + Ap + ' than ' + HAp + ', so ' + fOf(R) + ' predominates, as expected for a pH ' + (up ? 'above' : 'below') + ' the ' + PKA + '.</p>',
          takeaway: '[A−]/[HA] = 10 to the (pH − pKa): each pH unit above the pKa multiplies the base-to-acid ratio by 10.'.replace('[A−]', '[A<sup>−</sup>]').replace(/pKa/g, PKA)
        }
      }

      // mode 'ind': choose the indicator for a titration whose equivalence-point pH is given
      var ti = h.pick(TIT), Ca = h.pick([0.0500, 0.100, 0.150, 0.200]), Cb = h.pick([0.0500, 0.100, 0.150, 0.200]), Va = h.pick([20.0, 25.0, 30.0, 40.0, 50.0])
      var Veq = Ca * Va / Cb
      if (Veq < 10 || Veq > 50) return null
      var Kw = 1e-14, Kc = ti.base ? Kw / ti.K : ti.K, pKc = -lg(Kc)      // Ka of the acid titrated, or of the conjugate acid of the base
      var cE = Ca * Va / (Va + Veq), x0, pH0, pHe
      if (!ti.base) {
        x0 = (-ti.K + Math.sqrt(ti.K * ti.K + 4 * ti.K * Ca)) / 2; pH0 = -lg(x0)
        var kb = Kw / ti.K, oh = (-kb + Math.sqrt(kb * kb + 4 * kb * cE)) / 2; pHe = 14 + lg(oh)
      } else {
        x0 = (-ti.K + Math.sqrt(ti.K * ti.K + 4 * ti.K * Ca)) / 2; pH0 = 14 + lg(x0)
        var hh = (-Kc + Math.sqrt(Kc * Kc + 4 * Kc * cE)) / 2; pHe = -lg(hh)
      }
      pH0 = p2(h, pH0); pHe = p2(h, pHe); var pHh = p2(h, pKc)
      function nearest(p) { return IND.slice().sort(function (a, b) { return Math.abs(a.pKa - p) - Math.abs(b.pKa - p) })[0] }
      var best = nearest(pHe)
      if (!(best.lo <= pHe && pHe <= best.hi) || Math.abs(best.pKa - pHe) > 1) return null
      function far(i) { return i !== best && !(i.lo <= pHe && pHe <= i.hi) && Math.abs(i.pKa - pHe) >= 1.5 }
      var iH = nearest(pHh), i0 = nearest(pH0), i7 = nearest(7)
      var picks = [iH, i0, i7]
      if (!picks.every(far) || iH === i0 || iH === i7 || i0 === i7) return null
      var F = E(ti.f), T = ti.base ? 'HCl' : 'NaOH', PHE = h.fix(pHe, 2)
      wrong = [
        { text: cap(iH.n), why: 'Its ' + PKA + ' (' + h.fix(iH.pKa, 1) + ') is close to the pH at the half-equivalence point, ' + h.fix(pHh, 2) + ' (the ' + PKA + ' of ' + (ti.base ? E(ti.ca) : F) + '). That is the flat buffer region, so this indicator would change color long before the equivalence point.' },
        { text: cap(i0.n), why: 'Its ' + PKA + ' (' + h.fix(i0.pKa, 1) + ') is close to the initial pH of the ' + F + ' solution, ' + h.fix(pH0, 2) + '. An indicator must change color where the pH jumps at the equivalence point, pH ' + PHE + ', not at the start.' },
        { text: cap(i7.n), why: 'Its ' + PKA + ' (' + h.fix(i7.pKa, 1) + ') is close to 7, which assumes the equivalence point is neutral. For a weak ' + (ti.base ? 'base titrated with a strong acid the conjugate acid makes the solution acidic' : 'acid titrated with a strong base the conjugate base makes the solution basic') + ', pH ' + PHE + '.' }
      ]
      var four = [best, iH, i0, i7].sort(function (a, b) { return a.pKa - b.pKa })
      var table = { type: 'table', alt: 'Four acid–base indicators with their pKa values and color-change ranges: ' + four.map(function (i) { return i.n + ', pKa ' + h.fix(i.pKa, 1) + ', pH ' + h.fix(i.lo, 1) + ' to ' + h.fix(i.hi, 1) + ', ' + i.c1 + ' to ' + i.c2 }).join('; ') + '.',
        headers: ['Indicator', PKA, 'pH range of color change', 'Color change'],
        rows: four.map(function (i) { return [cap(i.n), h.fix(i.pKa, 1), h.fix(i.lo, 1) + '–' + h.fix(i.hi, 1), i.c1 + ' → ' + i.c2] }) }
      var Kname = ti.base ? KB : KA
      return {
        stem: '<p>A ' + h.sig(Va, 3) + ' mL sample of ' + h.sig(Ca, 3) + ' M ' + ti.name + ', ' + F + ' (' + Kname + ' = ' + K2(h, ti.K) + '), is titrated with ' + h.sig(Cb, 3) + ' M ' + T + '(aq) at 25°C. The initial pH is ' + h.fix(pH0, 2) + ', and the pH at the equivalence point is ' + PHE + '. Information about four indicators is given in the table below.</p>',
        figures: [table],
        ask: '<p>Which indicator is the best choice for signaling the equivalence point of this titration?</p>',
        correct: { text: cap(best.n), why: 'Its ' + PKA + ', ' + h.fix(best.pKa, 1) + ', is closest to the equivalence-point pH, ' + PHE + ', so its color change (pH ' + h.fix(best.lo, 1) + '–' + h.fix(best.hi, 1) + ') falls on the steep part of the titration curve.' },
        wrong: wrong,
        solution: '<p>An indicator changes color over roughly ' + PKA + ' ± 1, so choose the one whose ' + PKA + ' is closest to the pH at the equivalence point, where the pH changes sharply.</p><p>At the equivalence point the solution contains ' + (ti.base ? E(ti.ca) + ', a weak acid, so the pH is below 7' : 'the conjugate base of ' + F + ', a weak base, so the pH is above 7') + ': pH ' + PHE + '. ' + cap(best.n) + ' (' + PKA + ' ' + h.fix(best.pKa, 1) + ', range ' + h.fix(best.lo, 1) + '–' + h.fix(best.hi, 1) + ') matches it. The initial pH (' + h.fix(pH0, 2) + ') and the half-equivalence pH (' + h.fix(pHh, 2) + ') lie in parts of the curve where an indicator change would come too early.</p>',
        takeaway: 'Pick the indicator whose pKa is closest to the equivalence-point pH, which is above 7 for a weak acid and below 7 for a weak base.'.replace('pKa', PKA)
      }
    }
  })
})(typeof window !== 'undefined' ? window : globalThis)
