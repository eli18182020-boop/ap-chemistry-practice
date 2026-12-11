/* Unit 2 generators: VSEPR shapes, bond angles, hybridization and polarity; formal charge from Lewis diagrams;
   sigma and pi bond counts; Coulomb's-law comparisons of ionic solids. */
(function (g) {
  'use strict'
  var Gen = g.Gen
  var EL = { H: 'hydrogen', Be: 'beryllium', B: 'boron', C: 'carbon', N: 'nitrogen', O: 'oxygen', F: 'fluorine', Si: 'silicon', P: 'phosphorus', S: 'sulfur', Cl: 'chlorine', Br: 'bromine', I: 'iodine', Xe: 'xenon' }
  var VAL = { H: 1, Be: 2, B: 3, C: 4, N: 5, O: 6, F: 7, Si: 4, P: 5, S: 6, Cl: 7, Br: 7, I: 7, Xe: 8 }
  var EN = { H: 2.20, Be: 1.57, B: 2.04, C: 2.55, N: 3.04, O: 3.44, F: 3.98, Si: 1.90, P: 2.19, S: 2.58, Cl: 3.16, Br: 2.96, I: 2.66, Xe: 2.60 }
  var NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six']
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1) }
  function plural(n, word) { return NUM[n] + ' ' + word + (n === 1 ? '' : 's') }
  function list(parts) { return parts.length < 2 ? parts.join('') : parts.length === 2 ? parts.join(' and ') : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] }

  // ---------------------------------------------------------------------------------------------------------------
  // u2-vsepr
  // f formula, c charge, A central atom, out attached atoms, lp lone pairs on A, pi pi bonds at A in the octet Lewis diagram,
  // a: usable for the bond-angle mode (all attached atoms alike or exactly linear, and the real angle is close to the ideal one),
  // p: polarity of the neutral molecule (omitted for ions and for molecules whose polarity argument is subtle).
  var MOLS = [
    { f: 'CO2', A: 'C', out: 'O2', lp: 0, pi: 2, a: 1, p: 'non' },
    { f: 'CS2', A: 'C', out: 'S2', lp: 0, pi: 2, a: 1 },
    { f: 'HCN', A: 'C', out: 'HN', lp: 0, pi: 2, a: 1, p: 'polar' },
    { f: 'BeCl2', A: 'Be', out: 'Cl2', lp: 0, pi: 0, a: 1, p: 'non' },
    { f: 'BF3', A: 'B', out: 'F3', lp: 0, pi: 0, a: 1, p: 'non' },
    { f: 'BCl3', A: 'B', out: 'Cl3', lp: 0, pi: 0, a: 1, p: 'non' },
    { f: 'SO3', A: 'S', out: 'O3', lp: 0, pi: 1, a: 1, p: 'non' },
    { f: 'NO3', c: '−', A: 'N', out: 'O3', lp: 0, pi: 1, a: 1 },
    { f: 'CO3', c: '2−', A: 'C', out: 'O3', lp: 0, pi: 1, a: 1 },
    { f: 'CH2O', A: 'C', out: 'H2O', lp: 0, pi: 1, p: 'polar' },
    { f: 'COCl2', A: 'C', out: 'OCl2', lp: 0, pi: 1, p: 'polar' },
    { f: 'SO2', A: 'S', out: 'O2', lp: 1, pi: 1, a: 1, p: 'polar' },
    { f: 'O3', A: 'O', out: 'O2', lp: 1, pi: 1, a: 1 },
    { f: 'NO2', c: '−', A: 'N', out: 'O2', lp: 1, pi: 1, a: 1 },
    { f: 'CH4', A: 'C', out: 'H4', lp: 0, pi: 0, a: 1 },
    { f: 'CCl4', A: 'C', out: 'Cl4', lp: 0, pi: 0, a: 1, p: 'non' },
    { f: 'CF4', A: 'C', out: 'F4', lp: 0, pi: 0, a: 1, p: 'non' },
    { f: 'SiCl4', A: 'Si', out: 'Cl4', lp: 0, pi: 0, a: 1, p: 'non' },
    { f: 'NH4', c: '+', A: 'N', out: 'H4', lp: 0, pi: 0, a: 1 },
    { f: 'SO4', c: '2−', A: 'S', out: 'O4', lp: 0, pi: 0, a: 1 },
    { f: 'PO4', c: '3−', A: 'P', out: 'O4', lp: 0, pi: 0, a: 1 },
    { f: 'CH3Cl', A: 'C', out: 'H3Cl', lp: 0, pi: 0, p: 'polar' },
    { f: 'CH2Cl2', A: 'C', out: 'H2Cl2', lp: 0, pi: 0, p: 'polar' },
    { f: 'CHCl3', A: 'C', out: 'HCl3', lp: 0, pi: 0, p: 'polar' },
    { f: 'NH3', A: 'N', out: 'H3', lp: 1, pi: 0, a: 1, p: 'polar' },
    { f: 'NF3', A: 'N', out: 'F3', lp: 1, pi: 0, a: 1, p: 'polar' },
    { f: 'PCl3', A: 'P', out: 'Cl3', lp: 1, pi: 0, p: 'polar' },
    { f: 'H3O', c: '+', A: 'O', out: 'H3', lp: 1, pi: 0 },
    { f: 'SO3', c: '2−', A: 'S', out: 'O3', lp: 1, pi: 0 },
    { f: 'ClO3', c: '−', A: 'Cl', out: 'O3', lp: 1, pi: 0 },
    { f: 'H2O', A: 'O', out: 'H2', lp: 2, pi: 0, a: 1, p: 'polar' },
    { f: 'OF2', A: 'O', out: 'F2', lp: 2, pi: 0, a: 1, p: 'polar' },
    { f: 'H2S', A: 'S', out: 'H2', lp: 2, pi: 0, p: 'polar' },
    { f: 'SF2', A: 'S', out: 'F2', lp: 2, pi: 0, p: 'polar' },
    { f: 'PCl5', A: 'P', out: 'Cl5', lp: 0, pi: 0, p: 'non' },
    { f: 'PF5', A: 'P', out: 'F5', lp: 0, pi: 0, p: 'non' },
    { f: 'SF4', A: 'S', out: 'F4', lp: 1, pi: 0, p: 'polar' },
    { f: 'ClF3', A: 'Cl', out: 'F3', lp: 2, pi: 0, p: 'polar' },
    { f: 'XeF2', A: 'Xe', out: 'F2', lp: 3, pi: 0, a: 1, p: 'non' },
    { f: 'I3', c: '−', A: 'I', out: 'I2', lp: 3, pi: 0, a: 1 },
    { f: 'SF6', A: 'S', out: 'F6', lp: 0, pi: 0, a: 1, p: 'non' },
    { f: 'BrF5', A: 'Br', out: 'F5', lp: 1, pi: 0, p: 'polar' },
    { f: 'IF5', A: 'I', out: 'F5', lp: 1, pi: 0, p: 'polar' },
    { f: 'XeF4', A: 'Xe', out: 'F4', lp: 2, pi: 0, a: 1, p: 'non' },
    { f: 'ICl4', c: '−', A: 'I', out: 'Cl4', lp: 2, pi: 0, a: 1 }
  ]
  var SHAPE = {
    '2,0': 'linear', '3,0': 'trigonal planar', '2,1': 'bent', '4,0': 'tetrahedral', '3,1': 'trigonal pyramidal', '2,2': 'bent',
    '5,0': 'trigonal bipyramidal', '4,1': 'seesaw', '3,2': 'T-shaped', '2,3': 'linear', '6,0': 'octahedral', '5,1': 'square pyramidal', '4,2': 'square planar'
  }
  var EDG = { 2: 'linear', 3: 'trigonal planar', 4: 'tetrahedral', 5: 'trigonal bipyramidal', 6: 'octahedral' }
  var HYB = { 2: 'sp', 3: 'sp<sup>2</sup>', 4: 'sp<sup>3</sup>' }
  // Wrong shapes for each (bonded atoms, lone pairs) class: [shape, kind of mistake]
  var WRONG_SHAPE = {
    '2,0': [['bent', 'addlp'], ['trigonal planar', 'atoms3'], ['tetrahedral', 'pi']],
    '3,0': [['trigonal pyramidal', 'addlp'], ['tetrahedral', 'pi'], ['T-shaped', 'addlp2'], ['bent', 'outer']],
    '2,1': [['linear', 'nolp'], ['trigonal planar', 'edg'], ['trigonal pyramidal', 'mix'], ['tetrahedral', 'pi']],
    '4,0': [['square planar', 'flat'], ['trigonal pyramidal', 'addlp3'], ['seesaw', 'addlp'], ['trigonal planar', 'paper3']],
    '3,1': [['trigonal planar', 'nolp'], ['tetrahedral', 'edg'], ['T-shaped', 'lpmore'], ['bent', 'mix']],
    '2,2': [['linear', 'nolp'], ['tetrahedral', 'edg'], ['trigonal pyramidal', 'mix'], ['trigonal planar', 'mix']],
    '5,0': [['square pyramidal', 'addlp'], ['octahedral', 'allatoms'], ['seesaw', 'mix'], ['tetrahedral', 'octet']],
    '4,1': [['tetrahedral', 'nolp'], ['trigonal bipyramidal', 'edg'], ['square planar', 'lpmore'], ['trigonal pyramidal', 'mix']],
    '3,2': [['trigonal planar', 'nolp'], ['trigonal bipyramidal', 'edg'], ['trigonal pyramidal', 'lpless'], ['tetrahedral', 'mix']],
    '2,3': [['bent', 'bentlp'], ['trigonal bipyramidal', 'edg'], ['T-shaped', 'swap'], ['tetrahedral', 'mix']],
    '6,0': [['square pyramidal', 'addlp'], ['square planar', 'mix'], ['trigonal bipyramidal', 'mix'], ['tetrahedral', 'octet']],
    '5,1': [['trigonal bipyramidal', 'nolp'], ['octahedral', 'edg'], ['square planar', 'mix'], ['seesaw', 'mix']],
    '4,2': [['tetrahedral', 'nolp'], ['octahedral', 'edg'], ['seesaw', 'lpless'], ['square pyramidal', 'mix']]
  }
  var NEEDS = {
    'linear': 'two bonded atoms and either no lone pairs or three lone pairs', 'bent': 'two bonded atoms and one or two lone pairs', 'trigonal planar': 'three bonded atoms and no lone pairs',
    'trigonal pyramidal': 'three bonded atoms and one lone pair', 'tetrahedral': 'four bonded atoms and no lone pairs', 'T-shaped': 'three bonded atoms and two lone pairs',
    'seesaw': 'four bonded atoms and one lone pair', 'square planar': 'four bonded atoms and two lone pairs', 'square pyramidal': 'five bonded atoms and one lone pair',
    'trigonal bipyramidal': 'five bonded atoms and no lone pairs', 'octahedral': 'six bonded atoms and no lone pairs'
  }

  function describe(h, m) {
    var o = h.atoms(m.out), syms = Object.keys(o), bd = 0, ve = VAL[m.A], outerE = 0, veParts = [VAL[m.A] + ' (' + m.A + ')']
    syms.forEach(function (s) { bd += o[s]; ve += VAL[s] * o[s]; outerE += (s === 'H' ? 0 : 6) * o[s]; veParts.push((o[s] > 1 ? o[s] + '(' + VAL[s] + ')' : VAL[s]) + ' (' + s + ')') })
    var q = m.c ? (m.c.charAt(m.c.length - 1) === '+' ? 1 : -1) * (parseInt(m.c, 10) || 1) : 0
    if (q) veParts.push((q < 0 ? '+ ' : '− ') + Math.abs(q) + ' (charge)')
    var total = ve - q, left = total - 2 * bd - outerE
    if (left !== 2 * m.lp) throw new Error('u2-vsepr: electron count of ' + m.f + ' does not give ' + m.lp + ' lone pairs')
    var veText = veParts[0]; for (var i = 1; i < veParts.length; i++) veText += (/^[+−] /.test(veParts[i]) ? ' ' : ' + ') + veParts[i]
    var same = syms.length === 1
    var attached = list(syms.map(function (s) { return plural(o[s], (s === m.A ? 'other ' : '') + EL[s] + ' atom') }))
    var d = { F: h.f(m.f, m.c), kind: m.c ? 'ion' : 'molecule', A: m.A, An: EL[m.A], bd: bd, lp: m.lp, n: bd + m.lp, key: bd + ',' + m.lp, attached: attached, same: same, syms: syms, o: o,
      shape: SHAPE[bd + ',' + m.lp], edg: EDG[bd + m.lp] }
    d.domains = plural(bd, 'bonded atom') + ' and ' + (m.lp ? plural(m.lp, 'lone pair') : 'no lone pairs')
    d.count = 'Valence electrons: ' + veText + ' = ' + total + '. The ' + NUM[bd] + ' bonds from ' + m.A + ' use ' + 2 * bd + ' electrons' +
      (outerE ? ', and completing the octets of the attached ' + (same && syms[0] !== 'H' ? syms[0] : 'non-hydrogen') + ' atoms uses ' + outerE : '') + '. That leaves ' + left + ' electron' + (left === 2 ? 's' : 's') + ', so the central ' + m.A + ' atom has ' + (m.lp ? plural(m.lp, 'lone pair') : 'no lone pairs') + '.' +
      (m.pi ? ' The central atom completes its octet by sharing more electrons in a multiple bond, and a double or triple bond counts as one electron domain.' : '')
    d.angle = same ? syms[0] + '–' + m.A + '–' + syms[0] : syms[0] + '–' + m.A + '–' + syms[1]
    return d
  }

  function shapeWhy(kind, shape, d, m) {
    var has = 'The central ' + d.An + ' atom in ' + d.F + ' has ' + d.domains
    switch (kind) {
      case 'nolp': return 'This is the shape that ' + NUM[d.bd] + ' bonded atoms take when the central atom has no lone pairs. It ignores the ' + plural(m.lp, 'lone pair') + ' on ' + d.A + ', which also occupy space and push the bonded atoms into a ' + d.shape + ' arrangement.'
      case 'edg': return 'This is the electron-domain geometry, the arrangement of all ' + NUM[d.n] + ' electron domains. The molecular geometry names only the positions of the atoms, and ' + NUM[d.lp] + ' of the domains ' + (d.lp === 1 ? 'is a lone pair' : 'are lone pairs') + ', not atoms.'
      case 'addlp': return 'A ' + shape + ' shape requires ' + NEEDS[shape] + ' on the central atom. ' + has + (d.syms.length === 1 && d.syms[0] === 'H' ? ', because no valence electrons are left after the ' + NUM[d.bd] + ' bonds to hydrogen are formed.' : ', because all of the electrons left after bonding belong to the outer atoms.')
      case 'addlp2': case 'addlp3': return 'A ' + shape + ' shape requires ' + NEEDS[shape] + ' on the central atom. ' + has + ', so this choice assigns the central atom electrons that it does not have.'
      case 'atoms3': return 'This counts the three atoms of ' + d.F + ' as if they were three electron domains. Geometry depends on the domains around the central atom, and ' + d.A + ' has only two, which lie 180° apart.'
      case 'pi': return m.pi ? 'This counts the bonds of a multiple bond as separate electron domains. A double or triple bond points in one direction and is one domain, so ' + d.A + ' has ' + NUM[d.n] + ' domains, not four.'
        : 'This assumes that ' + d.An + ' completes an octet with four electron domains. In ' + d.F + ' the ' + d.A + ' atom has only ' + NUM[d.bd] + ' bonding pairs and no lone pairs, an incomplete octet.'
      case 'outer': return 'This counts only two of the three bonded atoms, or treats lone pairs on the outer atoms as if they bent the molecule. ' + has + ', and only domains on the central atom set the shape.'
      case 'flat': return 'This copies the flat, cross-shaped way the Lewis diagram is drawn on paper, with 90° angles. Four electron domains spread out in three dimensions to 109.5°; square planar requires ' + NEEDS[shape] + '.'
      case 'paper3': return 'A trigonal planar shape has only three electron domains. ' + has + ', so four domains must be arranged, and they point to the corners of a tetrahedron.'
      case 'lpmore': return 'A ' + shape + ' shape requires ' + NEEDS[shape] + ', which is one lone pair more than the electron count allows. ' + has + '.'
      case 'lpless': return 'A ' + shape + ' shape requires ' + NEEDS[shape] + ', which is one lone pair fewer than the central atom actually has. ' + has + '.'
      case 'allatoms': return 'This counts all six atoms of ' + d.F + ', including the central atom. Only the five atoms bonded to ' + d.A + ' are electron domains, and five domains form a trigonal bipyramid.'
      case 'octet': return 'This limits ' + d.An + ' to the four electron domains of an octet. An atom in period 3 or below can hold more than eight valence electrons, and here ' + d.A + ' has ' + NUM[d.n] + ' bonding domains.'
      case 'bentlp': return 'This assumes that lone pairs on a central atom always bend the molecule, as in H<sub>2</sub>O. Here the three lone pairs take the three equatorial positions of a trigonal bipyramid, which leaves the two atoms 180° apart.'
      case 'swap': return 'This exchanges the two counts. A T-shaped molecule has three bonded atoms and two lone pairs, but the central ' + d.An + ' atom here has two bonded atoms and three lone pairs.'
      default: return 'A ' + shape + ' shape requires ' + NEEDS[shape] + ' on the central atom. ' + has + ', so the domains were miscounted.'
    }
  }

  // Bond-angle data for the classes in which one ideal angle describes the molecule: [text, value]
  var ANGLE = {
    '2,0': ['180°', 180], '3,0': ['120°', 120], '2,1': ['slightly less than 120°', 118], '4,0': ['109.5°', 109.5], '3,1': ['slightly less than 109.5°', 107],
    '2,2': ['slightly less than 109.5°', 105], '2,3': ['180°', 180], '6,0': ['90°', 90], '4,2': ['90°', 90]
  }

  Gen.define({
    id: 'u2-vsepr', topic: '2.7', also: ['2.5'], skill: 'model', difficulty: 2, title: 'VSEPR: molecular geometry, bond angle, hybridization and polarity',
    make: function (h) {
      var mode = h.pick(['shape', 'shape', 'angle', 'hyb', 'polar'])
      var pool = MOLS.filter(function (m) {
        var bd = 0, o = h.atoms(m.out); for (var s in o) bd += o[s]
        return mode === 'shape' ? true : mode === 'angle' ? m.a && ANGLE[bd + ',' + m.lp] : mode === 'hyb' ? bd + m.lp <= 4 : !!m.p
      })
      var m = h.pick(pool), d = describe(h, m)
      var intro = 'In the ' + d.kind + ' ' + d.F + ', the central ' + d.An + ' atom is bonded to ' + d.attached + '.'
      var wrong = []

      if (mode === 'shape') {
        WRONG_SHAPE[d.key].forEach(function (w) { if (w[0] !== d.shape) wrong.push({ text: cap(w[0]), why: shapeWhy(w[1], w[0], d, m) }) })
        return {
          stem: '<p>' + intro + ' Based on the Lewis diagram and VSEPR theory, what is the molecular geometry of ' + d.F + '?</p>',
          correct: { text: cap(d.shape), why: 'The central ' + d.An + ' atom has ' + d.domains + ', which is ' + NUM[d.n] + ' electron domains; the atoms alone outline a ' + d.shape + ' shape.' },
          wrong: wrong,
          solution: '<p>' + d.count + '</p><p>The central atom therefore has ' + d.domains + ': ' + NUM[d.n] + ' electron domains, arranged in a ' + d.edg + ' electron-domain geometry so that they are as far apart as possible.</p><p>The molecular geometry describes only where the atoms are. With ' + d.domains + ', the shape is ' + d.shape + '.</p>',
          takeaway: 'Count bonded atoms and lone pairs on the central atom; the domains set the arrangement, but only the atoms name the molecular geometry.'
        }
      }

      if (mode === 'angle') {
        var A = ANGLE[d.key], adj = d.key === '6,0' || d.key === '4,2', what = adj ? 'the angle between two adjacent ' + d.A + '–' + d.syms[0] + ' bonds' : 'the ' + d.angle + ' bond angle'
        var W = {
          '2,0': [['90°', 90, 'This is the angle between perpendicular bonds, which occurs only when five or six electron domains surround the central atom. ' + cap(d.An) + ' has two domains, and two domains are farthest apart at 180°.'],
            ['104.5°', 104.5, 'This is the bond angle in H<sub>2</sub>O, where two lone pairs on oxygen bend the molecule. The central ' + d.An + ' atom in ' + d.F + ' has no lone pairs, so nothing pushes the bonds away from 180°.'],
            ['109.5°', 109.5, (m.pi ? 'This treats the bonds of the multiple bonds as four separate electron domains. Each double or triple bond is one domain' : 'This assumes four electron domains around ' + d.An + '. It has only two bonding pairs and no lone pairs') + ', so ' + d.A + ' has two domains and the angle is 180°, not the tetrahedral angle.'],
            ['120°', 120, 'This divides 360° among the three atoms of ' + d.F + ' as if there were three electron domains. Only two domains surround the central ' + d.An + ' atom, and they point in opposite directions.']],
          '2,3': [['90°', 90, 'This is the angle between an axial and an equatorial position of a trigonal bipyramid. The three lone pairs occupy the equatorial positions, so both bonded atoms are axial and lie 180° apart.'],
            ['slightly less than 109.5°', 105, 'This treats ' + d.F + ' like H<sub>2</sub>O, with a bent shape based on four electron domains. The central ' + d.An + ' atom has five domains: two bonded atoms and three lone pairs.'],
            ['120°', 120, 'This places the two bonded atoms in equatorial positions of the trigonal bipyramid. The lone pairs take the three equatorial positions, where they are farthest from one another, and the atoms are axial.'],
            ['slightly less than 180°', 175, 'This assumes that the lone pairs push the bonds out of line. The three lone pairs are spaced evenly around the axis, so their repulsions on the two bonds balance and the angle stays 180°.']],
          '3,0': [['90°', 90, 'This comes from drawing the three bonds as a T on paper. Three electron domains with no lone pair on ' + d.An + ' spread evenly in a plane, and 360° ÷ 3 = 120°.'],
            ['109.5°', 109.5, (m.pi ? 'This is the tetrahedral angle, which would apply if the double bond were counted as two electron domains. A double bond is one domain, so there are three domains' : 'This is the tetrahedral angle, which would apply if ' + d.An + ' had four electron domains. It has only three bonding pairs and no lone pair') + ', and the angle is 120°.'],
            ['slightly less than 120°', 118, 'A bond angle is compressed below the ideal value when a lone pair on the central atom repels the bonding pairs. The central ' + d.An + ' atom has no lone pairs and three identical ' + d.A + '–' + d.syms[0] + ' domains, so the angle is exactly 120°.'],
            ['180°', 180, 'This is the angle for two electron domains. The central ' + d.An + ' atom has three domains, which cannot all be opposite one another; they lie 120° apart in a plane.']],
          '2,1': [['90°', 90, 'A 90° angle occurs only with five or six electron domains. The central ' + d.An + ' atom has three domains (two bonded atoms and one lone pair), which start from 120°.'],
            ['slightly less than 109.5°', 107, 'This is the angle in a molecule like H<sub>2</sub>O with four electron domains. Here ' + d.A + ' has only three domains, because the double bond counts as one, so the starting angle is 120°.'],
            ['exactly 120°', 120, 'This is the ideal angle for three electron domains, but it ignores the difference between them. The lone pair on ' + d.A + ' repels more strongly than a bonding pair and squeezes the angle slightly below 120°.'],
            ['180°', 180, 'This ignores the lone pair on the central ' + d.An + ' atom and treats ' + d.F + ' as linear. The lone pair is a third electron domain, which bends the two bonds toward each other.']],
          '4,0': [['90°', 90, 'This is the angle in the flat, cross-shaped Lewis diagram drawn on paper. In three dimensions four electron domains move farther apart, to the corners of a tetrahedron, 109.5°.'],
            ['slightly less than 109.5°', 107, 'An angle below 109.5° results when a lone pair on the central atom compresses the bond angles, as in NH<sub>3</sub>. The central ' + d.An + ' atom in ' + d.F + ' has four identical bonding domains and no lone pair.'],
            ['120°', 120, 'This is the angle for three electron domains in a plane. The central ' + d.An + ' atom has four domains, which cannot fit 120° apart; in three dimensions they are 109.5° apart.'],
            ['180°', 180, 'This pairs up opposite bonds in the flat Lewis diagram. No two of the four domains of a tetrahedron are directly opposite each other; every angle is 109.5°.']],
          '3,1': [['90°', 90, 'A 90° angle occurs only with five or six electron domains. The central ' + d.An + ' atom has four domains (three bonded atoms and one lone pair), which start from the tetrahedral angle.'],
            ['exactly 109.5°', 109.5, 'This is the ideal angle for four electron domains, but it ignores the difference between them. The lone pair on ' + d.A + ' repels more strongly than the bonding pairs and pushes the bonds slightly closer together.'],
            ['slightly greater than 109.5°', 112, 'This has the effect of the lone pair backward. A lone pair is held by one nucleus only, spreads out more, and repels more strongly than a bonding pair, so it closes the bond angles rather than opening them.'],
            ['120°', 120, 'This ignores the lone pair on ' + d.A + ' and treats the three bonds as a trigonal planar set. The lone pair is a fourth domain, so the arrangement is based on a tetrahedron.'],
            ['180°', 180, 'A 180° angle requires two bonded atoms on opposite sides of the central atom. Four electron domains around ' + d.A + ' cannot place any two of the three bonded atoms opposite each other.']],
          '2,2': [['90°', 90, 'A 90° angle occurs only with five or six electron domains. The central ' + d.An + ' atom has four domains (two bonded atoms and two lone pairs), which start from the tetrahedral angle.'],
            ['exactly 109.5°', 109.5, 'This is the ideal angle for four electron domains, but it ignores the difference between them. The two lone pairs on ' + d.A + ' repel more strongly than the bonding pairs and push the two bonds closer together.'],
            ['120°', 120, 'This counts only one lone pair on ' + d.A + ', giving three electron domains. The electron count leaves two lone pairs on the central atom, so there are four domains.'],
            ['180°', 180, 'This ignores the two lone pairs on the central ' + d.An + ' atom and treats ' + d.F + ' as linear. The lone pairs are electron domains too, and they bend the molecule.']],
          '6,0': [['60°', 60, 'This divides 360° by six, as if all six bonds lay in one plane. In three dimensions six domains point to the corners of an octahedron, and neighboring bonds are 90° apart.'],
            ['72°', 72, 'This divides 360° by five. The six ' + d.A + '–' + d.syms[0] + ' bonds point along three perpendicular axes, so neighboring bonds are 90° apart.'],
            ['109.5°', 109.5, 'This is the tetrahedral angle for four electron domains. ' + cap(d.An) + ' is in period 3 and holds six bonding domains in ' + d.F + ', which are farthest apart at 90°.'],
            ['120°', 120, 'This is the angle for three domains in a plane, or the equatorial angle of a trigonal bipyramid. Six domains form an octahedron, in which neighboring bonds are 90° apart.']],
          '4,2': [['60°', 60, 'This divides 360° by six electron domains as if they all lay in one plane. The six domains are octahedral, and the four bonds lie in a square with 90° between neighbors.'],
            ['slightly less than 90°', 88, 'This assumes the lone pairs squeeze the bond angles. The two lone pairs sit on opposite sides of the plane of the atoms, so their repulsions cancel and the angles stay 90°.'],
            ['109.5°', 109.5, 'This ignores the two lone pairs on ' + d.A + ' and treats the four bonds as tetrahedral. With the lone pairs there are six domains, and the four bonded atoms form a square.'],
            ['120°', 120, 'This is the angle for three electron domains in a plane. The central ' + d.An + ' atom has six domains (four bonded atoms and two lone pairs), which are 90° apart.']]
        }[d.key]
        W.forEach(function (w) { wrong.push({ text: w[0], v: w[1], why: w[2] }) })
        var exp = { '2,0': 'Two domains are farthest apart on opposite sides of the central atom, so the angle is 180°.', '2,3': 'Five domains form a trigonal bipyramid. Lone pairs take the roomier equatorial positions, so the three lone pairs are equatorial and the two bonded atoms are axial, 180° apart.',
          '3,0': 'Three identical domains are farthest apart in a plane, 360° ÷ 3 = 120°.', '2,1': 'Three domains start from 120°, and the lone pair, which repels more strongly than a bonding pair, pushes the two bonds slightly closer together.',
          '4,0': 'Four identical domains point to the corners of a tetrahedron, 109.5° apart.', '3,1': 'Four domains start from the tetrahedral angle, 109.5°, and the lone pair, which repels more strongly than a bonding pair, pushes the bonds slightly closer together.',
          '2,2': 'Four domains start from the tetrahedral angle, 109.5°, and the two lone pairs, which repel more strongly than bonding pairs, push the two bonds closer together.',
          '6,0': 'Six identical domains point to the corners of an octahedron, along three perpendicular axes, so neighboring bonds are 90° apart.', '4,2': 'Six domains are octahedral. The two lone pairs sit opposite each other, which leaves the four bonded atoms in a square with 90° between neighbors.' }[d.key]
        return {
          stem: '<p>' + intro + ' Which of the following best describes ' + what + ' in ' + d.F + '?</p>',
          correct: { text: A[0], v: A[1], why: 'The central ' + d.An + ' atom has ' + d.domains + ' (' + NUM[d.n] + ' electron domains, ' + d.edg + ' arrangement), which gives ' + (adj ? 'adjacent bonds an angle of ' : 'an angle of ') + A[0] + '.' },
          wrong: wrong,
          solution: '<p>' + d.count + '</p><p>The central atom has ' + d.domains + ', a total of ' + NUM[d.n] + ' electron domains, so the molecular geometry is ' + d.shape + '.</p><p>' + exp + '</p>',
          takeaway: 'Find the number of electron domains for the ideal angle (180°, 120°, 109.5°, 90°), then remember that lone pairs squeeze bond angles slightly.'
        }
      }

      if (mode === 'hyb') {
        var reason = function (k) { return ', because the central atom has ' + NUM[k] + ' electron domains' }
        var piCount = d.n + m.pi
        ;[2, 3, 4].forEach(function (k) {
          if (k === d.n) return
          var why
          if (m.lp && k === d.bd) why = 'This counts only the ' + NUM[d.bd] + ' bonded atoms and leaves out the ' + plural(m.lp, 'lone pair') + ' on ' + d.A + '. Lone pairs occupy hybrid orbitals too, so ' + d.A + ' has ' + NUM[d.n] + ' electron domains.'
          else if (m.pi && k === piCount) why = 'This counts every bond line of the multiple bond' + (m.pi > 1 ? 's' : '') + ' as a separate domain. The π bonds are made from unhybridized p orbitals; only the ' + NUM[d.n] + ' domains (σ bonds and lone pairs) use hybrid orbitals.'
          else if (!m.lp && k === d.n + 1) why = 'This adds a lone pair that the central atom does not have. After the outer atoms have their octets no electrons remain for ' + d.A + ', so it has only the ' + NUM[d.n] + ' domains of its bonded atoms.'
          else why = 'The count of domains is wrong. The central ' + d.An + ' atom has ' + d.domains + ', which is ' + NUM[d.n] + ' electron domains, not ' + NUM[k] + ', so it needs ' + NUM[d.n] + ' hybrid orbitals.'
          wrong.push({ text: HYB[k] + reason(k), why: why })
        })
        var orb = { 2: 'one s and one p orbital make two sp hybrid orbitals', 3: 'one s and two p orbitals make three sp<sup>2</sup> hybrid orbitals', 4: 'one s and three p orbitals make four sp<sup>3</sup> hybrid orbitals' }
        var mis = d.n === 2 ? [3] : d.n === 3 ? [4, 2] : [3, 2]
        mis.forEach(function (k) {
          wrong.push({ text: HYB[k] + reason(d.n), why: 'The count of ' + NUM[d.n] + ' domains is right, but the label does not match it: ' + orb[k] + '. ' + cap(NUM[d.n]) + ' domains need ' + NUM[d.n] + ' hybrid orbitals, which is ' + HYB[d.n] + '.' })
        })
        return {
          stem: '<p>' + intro + ' What is the hybridization of the central ' + d.An + ' atom in ' + d.F + ', and why?</p>',
          correct: { text: HYB[d.n] + reason(d.n), why: 'The central ' + d.An + ' atom has ' + d.domains + ', and ' + orb[d.n] + ', one for each domain.' },
          wrong: wrong,
          solution: '<p>' + d.count + '</p><p>The central atom has ' + d.domains + ', a total of ' + NUM[d.n] + ' electron domains. Each domain (a σ bond or a lone pair) needs one hybrid orbital.</p><p>' + cap(orb[d.n]) + ', so the ' + d.An + ' atom is ' + HYB[d.n] + ' hybridized' + (m.pi ? '; the π bond' + (m.pi > 1 ? 's use' : ' uses') + ' unhybridized p orbitals' : '') + '.</p>',
          takeaway: 'Hybridization follows the number of electron domains on the atom: two domains sp, three sp<sup>2</sup>, four sp<sup>3</sup>; lone pairs count and π bonds do not.'
        }
      }

      // polarity
      var bonds = d.syms.map(function (s) { return d.A + '–' + s }), bondText = list(bonds), X = d.syms[0]
      var more = EN[X] > EN[d.A] ? EL[X] : d.An, less = EN[X] > EN[d.A] ? d.An : EL[X]
      var neutral = { text: 'Nonpolar, because the molecule has no overall charge and its electrons are shared in covalent bonds', why: 'Having no net charge makes a molecule neutral, not nonpolar. Polarity is about whether the shared electrons are distributed unevenly, so that one side of the molecule is partially negative and the other partially positive.' }
      var sol, correct
      if (m.p === 'non') {
        correct = { text: 'Nonpolar, because the ' + bondText + ' bond dipoles are arranged symmetrically and cancel', why: 'The ' + d.shape + ' arrangement of identical polar ' + bondText + ' bonds makes the bond dipoles add to zero.' }
        wrong.push({ text: 'Polar, because each ' + bondText + ' bond is polar and polar bonds make a polar molecule', why: 'Each bond is polar, but molecular polarity depends on the sum of the bond dipoles as vectors. In the symmetric ' + d.shape + ' shape the equal dipoles point in directions that cancel exactly.' })
        wrong.push({ text: 'Nonpolar, because the ' + bondText + ' bonds are nonpolar bonds with equally shared electrons', why: 'The claim is right but the reason is not: ' + more + ' is more electronegative than ' + less + ', so each ' + bondText + ' bond is polar. The molecule is nonpolar only because the bond dipoles cancel.' })
        wrong.push(neutral)
        var extra = {
          '2,0': ['Polar, because the molecule is bent and the two bond dipoles do not cancel', 'This treats ' + d.F + ' like H<sub>2</sub>O. The central ' + d.An + ' atom has two electron domains and no lone pairs, so the molecule is linear and the two equal dipoles point in opposite directions.'],
          '3,0': ['Polar, because the molecule is trigonal pyramidal and the bond dipoles do not cancel', 'This treats ' + d.F + ' like NH<sub>3</sub>. The central ' + d.An + ' atom has three bonded atoms and no lone pair, so the molecule is trigonal planar and the three equal dipoles cancel.'],
          '5,0': ['Polar, because the axial and equatorial bonds are at different angles and cannot cancel', 'The two axial dipoles point in opposite directions and cancel each other, and the three equatorial dipoles, 120° apart in a plane, also cancel. The total is zero.'],
          '2,3': ['Polar, because lone pairs on the central atom make the electron distribution uneven', 'Lone pairs make a molecule polar only when they are on one side. The three lone pairs on ' + d.A + ' are spaced evenly around the middle of the linear molecule, and the two bond dipoles are opposite.'],
          '4,2': ['Polar, because lone pairs on the central atom make the electron distribution uneven', 'Lone pairs make a molecule polar only when they are on one side. The two lone pairs on ' + d.A + ' are on opposite sides of the square plane, and the four bond dipoles cancel in pairs.']
        }[d.key] || ['Polar, because the outer atoms pull electrons away and leave the central atom partially positive', 'The central atom does carry a partial positive charge, but the partial negative charge is spread symmetrically around it. The ' + d.shape + ' arrangement of equal dipoles has no positive end and negative end.']
        wrong.push({ text: extra[0], why: extra[1] })
        sol = 'All of the ' + bondText + ' bonds are identical, and each is polar because ' + more + ' is more electronegative than ' + less + '. In the symmetric ' + d.shape + ' shape these equal bond dipoles point in directions that cancel, so the molecule has no net dipole: it is nonpolar.'
      } else {
        var sym = d.lp ? SHAPE[d.bd + ',0'] : d.shape
        if (d.same) {
          correct = { text: 'Polar, because the ' + bondText + ' bond dipoles do not cancel in the ' + d.shape + ' shape', why: 'The ' + plural(d.lp, 'lone pair') + ' on ' + d.A + ' make the molecule ' + d.shape + ', so the polar ' + bondText + ' bonds all point toward one side and their dipoles add.' }
          wrong.push({ text: 'Nonpolar, because the ' + bondText + ' bond dipoles cancel in the symmetric ' + sym + ' shape', why: 'This ignores the ' + plural(d.lp, 'lone pair') + ' on the central ' + d.An + ' atom. With ' + d.domains + ' the molecule is ' + d.shape + ', not ' + sym + ', and the bond dipoles do not cancel.' })
          wrong.push({ text: 'Nonpolar, because all of the ' + bondText + ' bonds in the molecule are identical', why: 'Identical bonds have equal dipoles, but equal dipoles cancel only if the shape is symmetric. In the ' + d.shape + ' shape the dipoles are not opposite one another, so they add to a net dipole.' })
          sol = 'Each ' + bondText + ' bond is polar because ' + more + ' is more electronegative than ' + less + '. In the ' + d.shape + ' shape the bond dipoles are not arranged symmetrically around the central atom, so they add to a net dipole: the molecule is polar.'
        } else {
          correct = { text: 'Polar, because the ' + bondText + ' bond dipoles are unequal and do not cancel', why: 'Different atoms are attached to the central ' + d.An + ' atom, so the bond dipoles differ in size and cannot cancel even in the ' + d.shape + ' arrangement.' }
          wrong.push({ text: 'Nonpolar, because the bond dipoles cancel in the symmetric ' + d.shape + ' shape', why: 'A ' + d.shape + ' arrangement cancels the bond dipoles only when all of the attached atoms are the same. The ' + bondText + ' bonds have different dipoles, so a net dipole remains.' })
          wrong.push({ text: 'Nonpolar, because the central ' + d.An + ' atom has no lone pairs of electrons', why: 'A lone pair on the central atom is one cause of polarity but not the only one. Here the attached atoms are different, so the ' + bondText + ' bond dipoles are unequal and do not cancel.' })
          sol = 'The shape is symmetric, but the attached atoms are not all the same: the ' + bondText + ' bonds have dipoles of different sizes because the atoms differ in electronegativity. Unequal dipoles cannot cancel, so the molecule has a net dipole and is polar.'
        }
        wrong.push(neutral)
        wrong.push({ text: 'Polar, because any molecule that contains polar bonds is a polar molecule', why: 'The claim is right but the reasoning fails: CO<sub>2</sub> and CCl<sub>4</sub> contain polar bonds and are nonpolar. ' + d.F + ' is polar because its bond dipoles do not cancel in its ' + (d.same ? d.shape + ' shape' : 'unsymmetrical arrangement of atoms') + '.' })
      }
      return {
        stem: '<p>' + intro + ' Is a molecule of ' + d.F + ' polar or nonpolar, and why?</p>',
        correct: correct, wrong: wrong,
        solution: '<p>' + d.count + '</p><p>With ' + d.domains + ' on the central atom, the molecular geometry is ' + d.shape + '.</p><p>' + sol + '</p>',
        takeaway: 'A molecule is polar only if it has polar bonds whose dipoles do not cancel, so find the shape before judging polarity.'
      }
    }
  })

  // ---------------------------------------------------------------------------------------------------------------
  // u2-formal-charge
  // One entry per Lewis diagram. n name (with article where needed), f formula, c overall charge, alt: true when other valid
  // diagrams can be drawn for the species, atoms: [element, x, y, lone pairs, position word for the alt text], bonds: [i, j, order],
  // ask: atoms that may be asked about, [atom index, phrase used in the stem].
  function lin3(els, lps, orders) {
    var same = els[0] === els[2]
    return { atoms: [[els[0], -1, 0, lps[0], 'left'], [els[1], 0, 0, lps[1], els[0] === els[1] || els[1] === els[2] || same ? 'central' : ''], [els[2], 1, 0, lps[2], 'right']], bonds: [[0, 1, orders[0]], [1, 2, orders[1]]] }
  }
  function bent3(A, lpA, X, lps, orders) {
    var x = lpA === 2 ? 0.81 : 0.87, y = lpA === 2 ? -0.59 : -0.5 // a narrower angle keeps two lone pairs together on the open side
    return { atoms: [[A, 0, 0, lpA, 'central'], [X, -x, y, lps[0], 'left'], [X, x, y, lps[1], 'right']], bonds: [[0, 1, orders[0]], [0, 2, orders[1]]] }
  }
  function trig4(A, X, lps, orders) {
    return { atoms: [[A, 0, 0, 0, 'central'], [X, 0, 1, lps[0], 'top'], [X, -0.87, -0.5, lps[1], 'lower left'], [X, 0.87, -0.5, lps[2], 'lower right']], bonds: [[0, 1, orders[0]], [0, 2, orders[1]], [0, 3, orders[2]]] }
  }
  function cross5(A, X, lps, orders) {
    return { atoms: [[A, 0, 0, 0, 'central'], [X, 0, 1, lps[0], 'top'], [X, 0, -1, lps[1], 'bottom'], [X, -1, 0, lps[2], 'left'], [X, 1, 0, lps[3], 'right']], bonds: [[0, 1, orders[0]], [0, 2, orders[1]], [0, 3, orders[2]], [0, 4, orders[3]]] }
  }
  function pyr4(A, lpA, X, lpX) {
    return { atoms: [[A, 0, 0, lpA, 'central'], [X, -1, 0, lpX, 'left'], [X, 1, 0, lpX, 'right'], [X, 0, -1, lpX, 'bottom']], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]] }
  }
  function di2(els, lps, order) { return { atoms: [[els[0], -0.5, 0, lps[0], ''], [els[1], 0.5, 0, lps[1], '']], bonds: [[0, 1, order]] } }
  function fcEntry(n, f, c, alt, geo, ask) { return { n: n, f: f, c: c, alt: alt, atoms: geo.atoms, bonds: geo.bonds, ask: ask } }
  var FC_LIB = [
    fcEntry('the cyanate ion', 'OCN', '−', true, lin3(['O', 'C', 'N'], [2, 0, 2], [2, 2]), [[0, 'the oxygen atom'], [1, 'the carbon atom'], [2, 'the nitrogen atom']]),
    fcEntry('the cyanate ion', 'OCN', '−', true, lin3(['O', 'C', 'N'], [3, 0, 1], [1, 3]), [[0, 'the oxygen atom'], [1, 'the carbon atom'], [2, 'the nitrogen atom']]),
    fcEntry('the cyanate ion', 'OCN', '−', true, lin3(['O', 'C', 'N'], [1, 0, 3], [3, 1]), [[0, 'the oxygen atom'], [1, 'the carbon atom'], [2, 'the nitrogen atom']]),
    fcEntry('dinitrogen monoxide', 'N2O', '', true, lin3(['N', 'N', 'O'], [1, 0, 3], [3, 1]), [[0, 'the terminal nitrogen atom'], [1, 'the central nitrogen atom'], [2, 'the oxygen atom']]),
    fcEntry('dinitrogen monoxide', 'N2O', '', true, lin3(['N', 'N', 'O'], [2, 0, 2], [2, 2]), [[0, 'the terminal nitrogen atom'], [1, 'the central nitrogen atom'], [2, 'the oxygen atom']]),
    fcEntry('dinitrogen monoxide', 'N2O', '', true, lin3(['N', 'N', 'O'], [3, 0, 1], [1, 3]), [[0, 'the terminal nitrogen atom'], [1, 'the central nitrogen atom'], [2, 'the oxygen atom']]),
    fcEntry('carbon dioxide', 'CO2', '', true, lin3(['O', 'C', 'O'], [2, 0, 2], [2, 2]), [[1, 'the carbon atom'], [0, 'each oxygen atom']]),
    fcEntry('carbon dioxide', 'CO2', '', true, lin3(['O', 'C', 'O'], [1, 0, 3], [3, 1]), [[1, 'the carbon atom'], [0, 'the oxygen atom that forms the triple bond'], [2, 'the oxygen atom that forms the single bond']]),
    fcEntry('the azide ion', 'N3', '−', true, lin3(['N', 'N', 'N'], [2, 0, 2], [2, 2]), [[1, 'the central nitrogen atom'], [0, 'each terminal nitrogen atom']]),
    fcEntry('the azide ion', 'N3', '−', true, lin3(['N', 'N', 'N'], [1, 0, 3], [3, 1]), [[1, 'the central nitrogen atom'], [0, 'the terminal nitrogen atom that forms the triple bond'], [2, 'the terminal nitrogen atom that forms the single bond']]),
    fcEntry('the nitronium ion', 'NO2', '+', false, lin3(['O', 'N', 'O'], [2, 0, 2], [2, 2]), [[1, 'the nitrogen atom'], [0, 'each oxygen atom']]),
    fcEntry('hydrogen cyanide', 'HCN', '', false, lin3(['H', 'C', 'N'], [0, 0, 1], [1, 3]), [[1, 'the carbon atom'], [2, 'the nitrogen atom']]),
    fcEntry('hydrogen isocyanide', 'HNC', '', false, lin3(['H', 'N', 'C'], [0, 0, 1], [1, 3]), [[1, 'the nitrogen atom'], [2, 'the carbon atom']]),
    fcEntry('sulfur dioxide', 'SO2', '', true, bent3('S', 1, 'O', [2, 3], [2, 1]), [[0, 'the sulfur atom'], [1, 'the oxygen atom that is double-bonded to sulfur'], [2, 'the oxygen atom that is single-bonded to sulfur']]),
    fcEntry('sulfur dioxide', 'SO2', '', true, bent3('S', 1, 'O', [2, 2], [2, 2]), [[0, 'the sulfur atom'], [1, 'each oxygen atom']]),
    fcEntry('ozone', 'O3', '', true, bent3('O', 1, 'O', [2, 3], [2, 1]), [[0, 'the central oxygen atom'], [1, 'the terminal oxygen atom that forms the double bond'], [2, 'the terminal oxygen atom that forms the single bond']]),
    fcEntry('the nitrite ion', 'NO2', '−', true, bent3('N', 1, 'O', [2, 3], [2, 1]), [[0, 'the nitrogen atom'], [1, 'the oxygen atom that is double-bonded to nitrogen'], [2, 'the oxygen atom that is single-bonded to nitrogen']]),
    fcEntry('the amide ion', 'NH2', '−', false, bent3('N', 2, 'H', [0, 0], [1, 1]), [[0, 'the nitrogen atom']]),
    fcEntry('the nitrate ion', 'NO3', '−', true, trig4('N', 'O', [2, 3, 3], [2, 1, 1]), [[0, 'the nitrogen atom'], [1, 'the oxygen atom that is double-bonded to nitrogen'], [2, 'each oxygen atom that is single-bonded to nitrogen']]),
    fcEntry('the carbonate ion', 'CO3', '2−', true, trig4('C', 'O', [2, 3, 3], [2, 1, 1]), [[0, 'the carbon atom'], [1, 'the oxygen atom that is double-bonded to carbon'], [2, 'each oxygen atom that is single-bonded to carbon']]),
    fcEntry('sulfur trioxide', 'SO3', '', true, trig4('S', 'O', [2, 3, 3], [2, 1, 1]), [[0, 'the sulfur atom'], [1, 'the oxygen atom that is double-bonded to sulfur'], [2, 'each oxygen atom that is single-bonded to sulfur']]),
    fcEntry('boron trifluoride', 'BF3', '', true, trig4('B', 'F', [2, 3, 3], [2, 1, 1]), [[0, 'the boron atom'], [1, 'the fluorine atom that is double-bonded to boron'], [2, 'each fluorine atom that is single-bonded to boron']]),
    fcEntry('carbon monoxide', 'CO', '', false, di2(['C', 'O'], [1, 1], 3), [[0, 'the carbon atom'], [1, 'the oxygen atom']]),
    fcEntry('the cyanide ion', 'CN', '−', false, di2(['C', 'N'], [1, 1], 3), [[0, 'the carbon atom'], [1, 'the nitrogen atom']]),
    fcEntry('the nitrosonium ion', 'NO', '+', false, di2(['N', 'O'], [1, 1], 3), [[0, 'the nitrogen atom'], [1, 'the oxygen atom']]),
    fcEntry('the hydroxide ion', 'OH', '−', false, di2(['O', 'H'], [3, 0], 1), [[0, 'the oxygen atom']]),
    fcEntry('the ammonium ion', 'NH4', '+', false, cross5('N', 'H', [0, 0, 0, 0], [1, 1, 1, 1]), [[0, 'the nitrogen atom']]),
    fcEntry('the tetrahydroborate ion', 'BH4', '−', false, cross5('B', 'H', [0, 0, 0, 0], [1, 1, 1, 1]), [[0, 'the boron atom']]),
    fcEntry('the hydronium ion', 'H3O', '+', false, pyr4('O', 1, 'H', 0), [[0, 'the oxygen atom']]),
    fcEntry('the chlorate ion', 'ClO3', '−', true, pyr4('Cl', 1, 'O', 3), [[0, 'the chlorine atom'], [1, 'each oxygen atom']]),
    fcEntry('the sulfate ion', 'SO4', '2−', true, cross5('S', 'O', [3, 3, 3, 3], [1, 1, 1, 1]), [[0, 'the sulfur atom'], [1, 'each oxygen atom']]),
    fcEntry('the sulfate ion', 'SO4', '2−', true, cross5('S', 'O', [2, 2, 3, 3], [2, 2, 1, 1]), [[0, 'the sulfur atom'], [1, 'each oxygen atom that is double-bonded to sulfur'], [3, 'each oxygen atom that is single-bonded to sulfur']]),
    fcEntry('the phosphate ion', 'PO4', '3−', true, cross5('P', 'O', [3, 3, 3, 3], [1, 1, 1, 1]), [[0, 'the phosphorus atom'], [1, 'each oxygen atom']])
  ]
  var ORDER_WORD = { 1: 'single', 2: 'double', 3: 'triple' }
  function fcT(n) { return n === 0 ? '0' : (n > 0 ? '+' : '−') + Math.abs(n) }
  function chargeOf(c) { return c ? (c.charAt(c.length - 1) === '+' ? 1 : -1) * (parseInt(c, 10) || 1) : 0 }
  /** Electron bookkeeping for atom i of diagram s. */
  function fcInfo(s, i) {
    var a = s.atoms[i], el = a[0], V = VAL[el], lp = a[3], nb = 2 * lp, B = 0, nN = 0, ox = V - nb, kinds = { 1: 0, 2: 0, 3: 0 }
    s.bonds.forEach(function (b) {
      if (b[0] !== i && b[1] !== i) return
      var other = s.atoms[b[0] === i ? b[1] : b[0]][0]
      B += b[2]; nN++; kinds[b[2]]++
      ox -= b[2] * (EN[el] > EN[other] ? 2 : EN[el] < EN[other] ? 0 : 1)
    })
    var parts = []
    ;[3, 2, 1].forEach(function (k) { if (kinds[k]) parts.push(plural(kinds[k], ORDER_WORD[k] + ' bond')) })
    var fc = V - nb - B
    return { el: el, name: EL[el], V: V, lp: lp, nb: nb, B: B, nN: nN, fc: fc, ox: ox, around: nb + 2 * B, multi: B !== nN,
      bonds: list(parts) + (B !== nN ? ' (' + B + ' bonds in all)' : ''),
      lone: lp ? plural(lp, 'lone pair') + ' (' + nb + ' nonbonding electrons)' : 'no lone pairs',
      calc: V + ' − ' + nb + ' − ' + B + ' = ' + fcT(fc) }
  }
  function fcFigure(s, plainName) {
    var where = function (a) { return (a[4] ? a[4] + ' ' : '') + EL[a[0]] + ' atom' }
    var heavy = s.atoms.filter(function (a) { return a[0] !== 'H' })
    var alt = 'Lewis diagram of ' + plainName + (s.c ? ', enclosed in square brackets with an overall charge of ' + (s.c.length === 1 ? '1' : '') + s.c : '') + ', with no formal charges shown. ' +
      cap(list(heavy.map(function (a) { return 'the ' + where(a) + ' has ' + (a[3] ? plural(a[3], 'lone pair') : 'no lone pairs') }))) + '. ' +
      s.bonds.map(function (b) { return 'A ' + ORDER_WORD[b[2]] + ' bond joins the ' + where(s.atoms[b[0]]) + ' and the ' + where(s.atoms[b[1]]) + '.' }).join(' ')
    var st = { atoms: s.atoms.map(function (a) { var o = { el: a[0], x: a[1], y: a[2] }; if (a[3]) o.lp = a[3]; return o }), bonds: s.bonds.map(function (b) { return b.slice() }) }
    if (s.c) st.bracket = s.c
    return { type: 'lewis', alt: alt, structures: [st] }
  }
  var FC_ATOM = [], FC_PAIR = []
  FC_LIB.forEach(function (s) {
    s.ask.forEach(function (a, k) {
      FC_ATOM.push([s, a])
      s.ask.forEach(function (b, m) { if (m > k && s.atoms[a[0]][0] !== s.atoms[b[0]][0]) FC_PAIR.push([s, a, b]) })
    })
  })

  Gen.define({
    id: 'u2-formal-charge', topic: '2.6', also: ['2.5'], skill: 'calc', difficulty: 2, title: 'Formal charge of an atom in a Lewis diagram',
    make: function (h) {
      var mode = h.chance(0.6) ? 'atom' : 'pair'
      var pickd = mode === 'atom' ? h.pick(FC_ATOM) : h.pick(FC_PAIR), s = pickd[0]
      var q = chargeOf(s.c), info = s.atoms.map(function (a, i) { return fcInfo(s, i) })
      var drawn = 0, supplied = -q, sum = 0
      info.forEach(function (t) { drawn += t.nb + t.B; supplied += t.V; sum += t.fc })
      if (drawn !== supplied || sum !== q) throw new Error('u2-formal-charge: the diagram of ' + s.f + ' does not have the right number of electrons')
      var F = h.f(s.f, s.c)
      var intro = (s.alt ? 'One of the Lewis diagrams that can be drawn for ' : 'The Lewis diagram of ') + s.n + ', ' + F + ', is shown below. Formal charges are not shown.'
      var allFc = info.map(function (t) { return fcT(t.fc) })
      var check = 'As a check, the formal charges of all the atoms (' + list(allFc) + ') add up to ' + fcT(q) + ', ' + (q ? 'the overall charge of the ion.' : 'as they must for a neutral molecule.')
      var rule = '<p>Formal charge = (valence electrons) − (nonbonding electrons) − (number of bonds). Each bond counts once because the atom is assigned one electron from each shared pair, and a double or triple bond counts as two or three bonds.</p>'
      var line = function (t, who) { return cap(t.name) + ' has ' + t.V + ' valence electrons. In the diagram, ' + who + ' has ' + t.lone + ' and forms ' + t.bonds + ', so its formal charge is ' + t.calc + '.' }
      var zeroWhy = function (t) {
        if (!q) return 'This assumes that every atom in a neutral molecule has a formal charge of zero. Only the sum of the formal charges must be zero; the ' + t.name + ' atom is assigned ' + (t.nb + t.B) + ' electrons but has ' + t.V + ' valence electrons, so ' + t.calc + '.'
        if (t.around === 8) return 'This assumes that an atom with a complete octet has no formal charge. The octet counts all 8 electrons around the atom, but formal charge assigns it only ' + t.nb + ' + ' + t.B + ' = ' + (t.nb + t.B) + ' of them, compared with ' + t.V + ' valence electrons: ' + t.calc + '.'
        return null
      }
      var fig = fcFigure(s, s.n), wrong = []

      if (mode === 'atom') {
        var t = info[pickd[1][0]], who = pickd[1][1], fc = t.fc
        var add = function (v, why) { if (why && v !== fc) wrong.push({ text: fcT(v), v: v, why: why }) }
        add(t.V - t.nb - 2 * t.B, 'This subtracts ' + (t.B === 1 ? 'both' : 'all ' + 2 * t.B) + ' bonding electrons: ' + t.V + ' − ' + t.nb + ' − ' + 2 * t.B + ' = ' + fcT(t.V - t.nb - 2 * t.B) + '. The electrons of a bond are shared, so only one electron per bond is assigned to the atom: ' + t.calc + '.')
        if (t.lp) add(t.V - t.lp - t.B, 'This counts each lone pair as one electron: ' + t.V + ' − ' + t.lp + ' − ' + t.B + ' = ' + fcT(t.V - t.lp - t.B) + '. A lone pair is two nonbonding electrons, so ' + plural(t.lp, 'lone pair') + ' remove' + (t.lp === 1 ? 's' : '') + ' ' + t.nb + ' electrons: ' + t.calc + '.')
        if (t.multi) add(t.V - t.nb - t.nN, 'This counts the ' + plural(t.nN, 'bonded atom') + ' instead of the bonds: ' + t.V + ' − ' + t.nb + ' − ' + t.nN + ' = ' + fcT(t.V - t.nb - t.nN) + '. A double bond counts as two bonds and a triple bond as three, so the atom forms ' + t.B + ' bonds: ' + t.calc + '.')
        if (fc) add(-fc, 'This subtracts in the wrong order: the ' + t.nb + ' + ' + t.B + ' = ' + (t.nb + t.B) + ' electrons assigned to the atom minus its ' + t.V + ' valence electrons. Formal charge is valence electrons minus assigned electrons, ' + t.V + ' − ' + (t.nb + t.B) + ' = ' + fcT(fc) + '.')
        if (fc) add(0, zeroWhy(t))
        if (q) add(q, 'This gives the atom the overall charge of the ion, ' + fcT(q) + '. The overall charge is the sum of the formal charges of all the atoms; for the ' + t.name + ' atom alone, ' + t.calc + '.')
        add(t.ox, 'This is the oxidation number of the atom, found by assigning all the electrons of each bond to the more electronegative atom. Formal charge divides every bonding pair equally between the two atoms: ' + t.calc + '.')
        add(t.V - t.nb, t.nb ? 'This subtracts only the nonbonding electrons: ' + t.V + ' − ' + t.nb + ' = ' + fcT(t.V - t.nb) + '. The atom is also assigned one electron from ' + (t.B === 1 ? 'its single bond' : 'each of its ' + t.B + ' bonds') + ', so ' + t.calc + '.'
          : 'This is the number of valence electrons of a ' + t.name + ' atom, with nothing subtracted. One electron from each of its ' + t.B + ' bonds is assigned to the atom, so ' + t.calc + '.')
        if (t.nb) add(t.V - t.B, 'This subtracts only the bonds: ' + t.V + ' − ' + t.B + ' = ' + fcT(t.V - t.B) + '. The ' + t.nb + ' nonbonding electrons of the lone pair' + (t.lp === 1 ? '' : 's') + ' belong entirely to the atom and must be subtracted as well: ' + t.calc + '.')
        return {
          stem: '<p>' + intro + ' What is the formal charge on ' + who + ' in this diagram?</p>',
          figures: [fig],
          correct: { text: fcT(fc), v: fc, why: cap(t.name) + ' has ' + t.V + ' valence electrons, and in this diagram the atom is assigned ' + t.nb + ' nonbonding electrons plus one electron from ' + (t.B === 1 ? 'its single bond' : 'each of its ' + t.B + ' bonds') + ': ' + t.calc + '.' },
          wrong: wrong,
          solution: rule + '<p>' + line(t, who) + '</p><p>' + check + '</p>',
          takeaway: 'Formal charge = valence electrons − nonbonding electrons − number of bonds, and the formal charges in a species add up to its overall charge.'
        }
      }

      var a = info[pickd[1][0]], b = info[pickd[2][0]], whoA = pickd[1][1], whoB = pickd[2][1]
      var pair = function (x, y) { return a.el + ': ' + fcT(x) + '; ' + b.el + ': ' + fcT(y) }
      var right = pair(a.fc, b.fc)
      var addP = function (x, y, why) { if (why && pair(x, y) !== right) wrong.push({ text: pair(x, y), why: why }) }
      var both = a.calc + ' for ' + a.el + ' and ' + b.calc + ' for ' + b.el
      addP(a.V - a.nb - 2 * a.B, b.V - b.nb - 2 * b.B, 'This subtracts all of the bonding electrons around each atom (' + 2 * a.B + ' for ' + a.el + ' and ' + 2 * b.B + ' for ' + b.el + '). The electrons of a bond are shared, so each atom is assigned only one electron per bond: ' + both + '.')
      if (a.lp || b.lp) addP(a.V - a.lp - a.B, b.V - b.lp - b.B, 'This counts each lone pair as one electron. A lone pair is two nonbonding electrons, and both of them are subtracted: ' + both + '.')
      if (a.multi || b.multi) addP(a.V - a.nb - a.nN, b.V - b.nb - b.nN, 'This counts bonded atoms instead of bonds, so each double or triple bond is counted only once. A double bond is two bonds and a triple bond is three: ' + both + '.')
      if (a.fc || b.fc) addP(-a.fc, -b.fc, 'The signs are reversed. Formal charge is valence electrons minus the electrons assigned to the atom, so an atom that is assigned more electrons than its valence count is negative: ' + both + '.')
      addP(a.ox, b.ox, 'These are oxidation numbers, found by assigning all the electrons of each bond to the more electronegative atom. Formal charge divides every bonding pair equally between the two atoms: ' + both + '.')
      if (a.fc !== b.fc) addP(b.fc, a.fc, 'These are the right two values assigned to the wrong atoms. Counting electrons for each atom separately gives ' + both + '.')
      if (a.fc || b.fc) addP(0, 0, !q ? 'This assumes that every atom in a neutral molecule has a formal charge of zero. Only the sum of all the formal charges must be zero; counting electrons gives ' + both + '.'
        : a.around === 8 && b.around === 8 ? 'This assumes that atoms with complete octets have no formal charge. An octet counts all the shared electrons, but formal charge assigns an atom only one electron per bond: ' + both + '.' : null)
      if (q) {
        var aNeg = EN[a.el] > EN[b.el]
        addP(aNeg ? q : 0, aNeg ? 0 : q, 'This places the overall charge of the ion, ' + fcT(q) + ', on the more electronegative atom without counting electrons. Formal charges come from the diagram itself: ' + both + '.')
      }
      return {
        stem: '<p>' + intro + ' What are the formal charges on ' + whoA + ' and on ' + whoB + ' in this diagram?</p>',
        figures: [fig],
        correct: { text: right, why: 'Each atom is assigned its nonbonding electrons plus one electron per bond, and that count is subtracted from its valence electrons: ' + both + '.' },
        wrong: wrong,
        solution: rule + '<p>' + line(a, whoA) + '</p><p>' + line(b, whoB) + '</p><p>' + check + '</p>',
        takeaway: 'Formal charge = valence electrons − nonbonding electrons − number of bonds, and the formal charges in a species add up to its overall charge.'
      }
    }
  })

  // ---------------------------------------------------------------------------------------------------------------
  // u2-sigma-pi
  // n name, f condensed formula, atoms: [element, x, y, lone pairs], bonds: [i, j, order], d: the bonding in words (it follows
  // "In a molecule of <name>, <formula>, "), ask: atoms that may be asked about, [atom index, phrase used in the stem].
  var HH = 0.87
  var SP_LIB = [
    { n: 'ethene', f: 'C2H4', atoms: [['C', -0.5, 0, 0], ['C', 0.5, 0, 0], ['H', -1, HH, 0], ['H', -1, -HH, 0], ['H', 1, HH, 0], ['H', 1, -HH, 0]], bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]],
      d: 'the two carbon atoms are joined by a double bond, and each carbon atom is also bonded to two hydrogen atoms.', ask: [[0, 'each carbon atom']] },
    { n: 'ethyne', f: 'C2H2', atoms: [['H', -1.5, 0, 0], ['C', -0.5, 0, 0], ['C', 0.5, 0, 0], ['H', 1.5, 0, 0]], bonds: [[0, 1, 1], [1, 2, 3], [2, 3, 1]],
      d: 'the two carbon atoms are joined by a triple bond, and each carbon atom is also bonded to one hydrogen atom.', ask: [[1, 'each carbon atom']] },
    { n: 'hydrogen cyanide', f: 'HCN', atoms: [['H', -1, 0, 0], ['C', 0, 0, 0], ['N', 1, 0, 1]], bonds: [[0, 1, 1], [1, 2, 3]],
      d: 'the carbon atom is bonded to the hydrogen atom by a single bond and to the nitrogen atom by a triple bond.', ask: [[1, 'the carbon atom']] },
    { n: 'carbon dioxide', f: 'CO2', atoms: [['O', -1, 0, 2], ['C', 0, 0, 0], ['O', 1, 0, 2]], bonds: [[0, 1, 2], [1, 2, 2]],
      d: 'the carbon atom is joined to each of the two oxygen atoms by a double bond.', ask: [[1, 'the carbon atom']] },
    { n: 'carbon disulfide', f: 'CS2', atoms: [['S', -1, 0, 2], ['C', 0, 0, 0], ['S', 1, 0, 2]], bonds: [[0, 1, 2], [1, 2, 2]],
      d: 'the carbon atom is joined to each of the two sulfur atoms by a double bond.', ask: [[1, 'the carbon atom']] },
    { n: 'formaldehyde', f: 'CH2O', atoms: [['C', 0, 0, 0], ['O', 0, 1, 2], ['H', -HH, -0.5, 0], ['H', HH, -0.5, 0]], bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1]],
      d: 'the carbon atom is joined to the oxygen atom by a double bond and to each of the two hydrogen atoms by a single bond.', ask: [[0, 'the carbon atom']] },
    { n: 'nitrogen', f: 'N2', atoms: [['N', -0.5, 0, 1], ['N', 0.5, 0, 1]], bonds: [[0, 1, 3]],
      d: 'the two nitrogen atoms are joined by a triple bond.', ask: [] },
    { n: 'acetonitrile', f: 'CH3CN', atoms: [['C', -0.5, 0, 0], ['C', 0.5, 0, 0], ['N', 1.5, 0, 1], ['H', -1.5, 0, 0], ['H', -0.5, 1, 0], ['H', -0.5, -1, 0]], bonds: [[0, 1, 1], [1, 2, 3], [0, 3, 1], [0, 4, 1], [0, 5, 1]],
      d: 'the two carbon atoms are joined by a single bond. One carbon atom is also bonded to three hydrogen atoms, and the other carbon atom is joined to the nitrogen atom by a triple bond.', ask: [[1, 'the carbon atom that is bonded to the nitrogen atom']] },
    { n: 'acetaldehyde', f: 'CH3CHO', atoms: [['C', -0.5, 0, 0], ['C', 0.5, 0, 0], ['O', 1, HH, 2], ['H', 1, -HH, 0], ['H', -1.5, 0, 0], ['H', -0.5, 1, 0], ['H', -0.5, -1, 0]], bonds: [[0, 1, 1], [1, 2, 2], [1, 3, 1], [0, 4, 1], [0, 5, 1], [0, 6, 1]],
      d: 'the two carbon atoms are joined by a single bond. One carbon atom is also bonded to three hydrogen atoms; the other carbon atom is bonded to one hydrogen atom and is joined to the oxygen atom by a double bond.', ask: [[1, 'the carbon atom that is bonded to the oxygen atom']] },
    { n: 'acetic acid', f: 'CH3COOH', atoms: [['C', -0.5, 0, 0], ['C', 0.5, 0, 0], ['O', 1, HH, 2], ['O', 1, -HH, 2], ['H', 2, -HH, 0], ['H', -1.5, 0, 0], ['H', -0.5, 1, 0], ['H', -0.5, -1, 0]], bonds: [[0, 1, 1], [1, 2, 2], [1, 3, 1], [3, 4, 1], [0, 5, 1], [0, 6, 1], [0, 7, 1]],
      d: 'the two carbon atoms are joined by a single bond. One carbon atom is also bonded to three hydrogen atoms. The other carbon atom is joined to one oxygen atom by a double bond and to a second oxygen atom by a single bond, and the second oxygen atom is also bonded to a hydrogen atom.', ask: [[1, 'the carbon atom that is bonded to the two oxygen atoms']] },
    { n: 'formic acid', f: 'HCOOH', atoms: [['C', 0, 0, 0], ['H', -1, 0, 0], ['O', 0.5, HH, 2], ['O', 0.5, -HH, 2], ['H', 1.5, -HH, 0]], bonds: [[0, 1, 1], [0, 2, 2], [0, 3, 1], [3, 4, 1]],
      d: 'the carbon atom is bonded to one hydrogen atom, is joined to one oxygen atom by a double bond and is joined to a second oxygen atom by a single bond. The second oxygen atom is also bonded to a hydrogen atom.', ask: [[0, 'the carbon atom']] },
    { n: 'carbonic acid', f: 'H2CO3', atoms: [['C', 0, 0, 0], ['O', 0, 1, 2], ['O', -HH, -0.5, 2], ['O', HH, -0.5, 2], ['H', -1.74, 0, 0], ['H', 1.74, 0, 0]], bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [2, 4, 1], [3, 5, 1]],
      d: 'the carbon atom is joined to one oxygen atom by a double bond and to each of the other two oxygen atoms by a single bond. Each of those two oxygen atoms is also bonded to one hydrogen atom.', ask: [[0, 'the carbon atom']] },
    { n: 'propene', f: 'CH3CHCH2', atoms: [['C', -HH, -0.5, 0], ['C', 0, 0, 0], ['C', HH, -0.5, 0], ['H', 0, 1, 0], ['H', -1.37, 0.37, 0], ['H', -1.74, -1, 0], ['H', -0.37, -1.37, 0], ['H', 1.74, 0, 0], ['H', HH, -1.5, 0]],
      bonds: [[0, 1, 1], [1, 2, 2], [1, 3, 1], [0, 4, 1], [0, 5, 1], [0, 6, 1], [2, 7, 1], [2, 8, 1]],
      d: 'the three carbon atoms form a chain. The first and second carbon atoms are joined by a single bond, and the second and third carbon atoms are joined by a double bond. The first carbon atom is also bonded to three hydrogen atoms, the second to one hydrogen atom and the third to two hydrogen atoms.', ask: [[1, 'the central carbon atom']] },
    { n: 'propyne', f: 'CH3CCH', atoms: [['C', -1, 0, 0], ['C', 0, 0, 0], ['C', 1, 0, 0], ['H', 2, 0, 0], ['H', -2, 0, 0], ['H', -1, 1, 0], ['H', -1, -1, 0]], bonds: [[0, 1, 1], [1, 2, 3], [2, 3, 1], [0, 4, 1], [0, 5, 1], [0, 6, 1]],
      d: 'the three carbon atoms form a chain. The first and second carbon atoms are joined by a single bond, and the second and third carbon atoms are joined by a triple bond. The first carbon atom is also bonded to three hydrogen atoms, and the third carbon atom is bonded to one hydrogen atom.', ask: [[1, 'the central carbon atom']] },
    { n: 'acetone', f: 'CH3COCH3', atoms: [['C', 0, 0, 0], ['O', 0, 1, 2], ['C', -HH, -0.5, 0], ['C', HH, -0.5, 0], ['H', -1.37, 0.37, 0], ['H', -1.74, -1, 0], ['H', -0.37, -1.37, 0], ['H', 1.37, 0.37, 0], ['H', 1.74, -1, 0], ['H', 0.37, -1.37, 0]],
      bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [2, 4, 1], [2, 5, 1], [2, 6, 1], [3, 7, 1], [3, 8, 1], [3, 9, 1]],
      d: 'the central carbon atom is joined to the oxygen atom by a double bond and to each of the other two carbon atoms by a single bond. Each of those two carbon atoms is also bonded to three hydrogen atoms.', ask: [[0, 'the central carbon atom']] },
    { n: 'phosgene', f: 'COCl2', atoms: [['C', 0, 0, 0], ['O', 0, 1, 2], ['Cl', -HH, -0.5, 3], ['Cl', HH, -0.5, 3]], bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1]],
      d: 'the carbon atom is joined to the oxygen atom by a double bond and to each of the two chlorine atoms by a single bond.', ask: [[0, 'the carbon atom']] },
    { n: 'chloroethene', f: 'CH2CHCl', atoms: [['C', -0.5, 0, 0], ['C', 0.5, 0, 0], ['H', -1, HH, 0], ['H', -1, -HH, 0], ['H', 1, HH, 0], ['Cl', 1, -HH, 3]], bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]],
      d: 'the two carbon atoms are joined by a double bond. One carbon atom is also bonded to two hydrogen atoms, and the other carbon atom is bonded to one hydrogen atom and one chlorine atom.', ask: [[1, 'the carbon atom that is bonded to the chlorine atom']] },
    { n: 'tetrafluoroethene', f: 'C2F4', atoms: [['C', -0.5, 0, 0], ['C', 0.5, 0, 0], ['F', -1, HH, 3], ['F', -1, -HH, 3], ['F', 1, HH, 3], ['F', 1, -HH, 3]], bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]],
      d: 'the two carbon atoms are joined by a double bond, and each carbon atom is also bonded to two fluorine atoms.', ask: [[0, 'each carbon atom']] },
    { n: 'formamide', f: 'HCONH2', atoms: [['C', 0, 0, 0], ['O', 0, 1, 2], ['H', -HH, -0.5, 0], ['N', HH, -0.5, 1], ['H', 1.74, 0, 0], ['H', HH, -1.5, 0]], bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [3, 4, 1], [3, 5, 1]],
      d: 'the carbon atom is bonded to one hydrogen atom, is joined to the oxygen atom by a double bond and is joined to the nitrogen atom by a single bond. The nitrogen atom is also bonded to two hydrogen atoms.', ask: [[0, 'the carbon atom']] },
    { n: 'urea', f: 'CO(NH2)2', atoms: [['C', 0, 0, 0], ['O', 0, 1, 2], ['N', -HH, -0.5, 1], ['N', HH, -0.5, 1], ['H', -1.74, 0, 0], ['H', -HH, -1.5, 0], ['H', 1.74, 0, 0], ['H', HH, -1.5, 0]],
      bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [2, 4, 1], [2, 5, 1], [3, 6, 1], [3, 7, 1]],
      d: 'the carbon atom is joined to the oxygen atom by a double bond and to each of the two nitrogen atoms by a single bond. Each nitrogen atom is also bonded to two hydrogen atoms.', ask: [[0, 'the carbon atom']] },
    { n: '1,3-butadiene', f: 'CH2CHCHCH2', atoms: [['C', -1.3, -0.25, 0], ['C', -0.43, 0.25, 0], ['C', 0.43, -0.25, 0], ['C', 1.3, 0.25, 0], ['H', -2.17, 0.25, 0], ['H', -1.3, -1.25, 0], ['H', -0.43, 1.25, 0], ['H', 0.43, -1.25, 0], ['H', 2.17, -0.25, 0], ['H', 1.3, 1.25, 0]],
      bonds: [[0, 1, 2], [1, 2, 1], [2, 3, 2], [0, 4, 1], [0, 5, 1], [1, 6, 1], [2, 7, 1], [3, 8, 1], [3, 9, 1]],
      d: 'the four carbon atoms form a chain. The first and second carbon atoms are joined by a double bond, the second and third by a single bond, and the third and fourth by a double bond. Each of the two end carbon atoms is also bonded to two hydrogen atoms, and each of the two middle carbon atoms is bonded to one hydrogen atom.', ask: [[1, 'each of the two middle carbon atoms']] },
    { n: 'acrylonitrile', f: 'CH2CHCN', atoms: [['C', -HH, -0.5, 0], ['C', 0, 0, 0], ['C', HH, -0.5, 0], ['N', 1.74, -1, 1], ['H', -1.74, 0, 0], ['H', -HH, -1.5, 0], ['H', 0, 1, 0]], bonds: [[0, 1, 2], [1, 2, 1], [2, 3, 3], [0, 4, 1], [0, 5, 1], [1, 6, 1]],
      d: 'the three carbon atoms form a chain. The first and second carbon atoms are joined by a double bond, the second and third carbon atoms are joined by a single bond, and the third carbon atom is joined to the nitrogen atom by a triple bond. The first carbon atom is also bonded to two hydrogen atoms, and the second carbon atom is bonded to one hydrogen atom.', ask: [[2, 'the carbon atom that is bonded to the nitrogen atom'], [1, 'the central carbon atom']] },
    { n: 'cyanogen', f: 'NCCN', atoms: [['N', -1.5, 0, 1], ['C', -0.5, 0, 0], ['C', 0.5, 0, 0], ['N', 1.5, 0, 1]], bonds: [[0, 1, 3], [1, 2, 1], [2, 3, 3]],
      d: 'the two carbon atoms are joined by a single bond, and each carbon atom is joined to a nitrogen atom by a triple bond.', ask: [[1, 'each carbon atom']] },
    { n: 'cyanoacetylene', f: 'HCCCN', atoms: [['H', -2, 0, 0], ['C', -1, 0, 0], ['C', 0, 0, 0], ['C', 1, 0, 0], ['N', 2, 0, 1]], bonds: [[0, 1, 1], [1, 2, 3], [2, 3, 1], [3, 4, 3]],
      d: 'the three carbon atoms form a chain. The first carbon atom is bonded to the hydrogen atom and is joined to the second carbon atom by a triple bond. The second and third carbon atoms are joined by a single bond, and the third carbon atom is joined to the nitrogen atom by a triple bond.', ask: [[2, 'the central carbon atom']] },
    { n: 'diazene', f: 'N2H2', atoms: [['N', -0.5, 0, 1], ['N', 0.5, 0, 1], ['H', -1, -HH, 0], ['H', 1, HH, 0]], bonds: [[0, 1, 2], [0, 2, 1], [1, 3, 1]],
      d: 'the two nitrogen atoms are joined by a double bond, and each nitrogen atom is also bonded to one hydrogen atom.', ask: [[0, 'each nitrogen atom']] },
    { n: 'glycine', f: 'NH2CH2COOH', atoms: [['N', -1, 0, 1], ['C', 0, 0, 0], ['C', 1, 0, 0], ['O', 1.5, HH, 2], ['O', 1.5, -HH, 2], ['H', 2.5, -HH, 0], ['H', -1.5, HH, 0], ['H', -1.5, -HH, 0], ['H', 0, 1, 0], ['H', 0, -1, 0]],
      bonds: [[0, 1, 1], [1, 2, 1], [2, 3, 2], [2, 4, 1], [4, 5, 1], [0, 6, 1], [0, 7, 1], [1, 8, 1], [1, 9, 1]],
      d: 'the nitrogen atom is bonded to two hydrogen atoms and to a carbon atom. That carbon atom is also bonded to two hydrogen atoms and to a second carbon atom. The second carbon atom is joined to one oxygen atom by a double bond and to another oxygen atom by a single bond, and that oxygen atom is also bonded to a hydrogen atom.', ask: [[2, 'the carbon atom that is bonded to the two oxygen atoms']] }
  ]
  var SP_RANK = ['C', 'N', 'O', 'S', 'F', 'Cl', 'H'], SP_LINE = { 1: '–', 2: '=', 3: '≡' }
  /** Counts the bonds of molecule m (only those at atom `at` when it is given). */
  function spTally(m, at) {
    var t = { S: 0, D: 0, T: 0, nH: 0, kinds: {}, order: [] }
    m.bonds.forEach(function (b) {
      if (at !== undefined && b[0] !== at && b[1] !== at) return
      var x = m.atoms[b[0]][0], y = m.atoms[b[1]][0], sw = SP_RANK.indexOf(x) > SP_RANK.indexOf(y), key = (sw ? y : x) + SP_LINE[b[2]] + (sw ? x : y)
      if (b[2] === 1) t.S++; else if (b[2] === 2) t.D++; else t.T++
      if (x === 'H' || y === 'H') t.nH++
      if (!t.kinds[key]) { t.kinds[key] = 0; t.order.push(key) }
      t.kinds[key]++
    })
    t.M = t.D + t.T; t.sig = t.S + t.M; t.pi = t.D + 2 * t.T; t.L = t.sig + t.pi
    var group = function (line) { return list(t.order.filter(function (k) { return k.indexOf(line) > 0 }).map(function (k) { return t.kinds[k] + ' ' + k })) }
    var parts = []
    if (t.S) parts.push('Single bonds: ' + group('–') + ', which ' + (t.S === 1 ? 'is 1 σ bond' : 'are ' + t.S + ' σ bonds') + '.')
    if (t.D) parts.push('Double bonds: ' + group('=') + ', which ' + (t.D === 1 ? 'is 1 σ bond and 1 π bond' : 'are ' + t.D + ' σ bonds and ' + t.D + ' π bonds') + '.')
    if (t.T) parts.push('Triple bonds: ' + group('≡') + ', which ' + (t.T === 1 ? 'is 1 σ bond and 2 π bonds' : 'are ' + t.T + ' σ bonds and ' + 2 * t.T + ' π bonds') + '.')
    t.listing = parts.join(' ')
    var sg = [t.S, t.D, t.T].filter(function (v) { return v }), pg = [t.D, 2 * t.T].filter(function (v) { return v })
    t.totals = 'Total σ bonds: ' + (sg.length > 1 ? sg.join(' + ') + ' = ' : '') + t.sig + '. Total π bonds: ' + (pg.length > 1 ? pg.join(' + ') + ' = ' : '') + t.pi + '.'
    var c = function (k, w) { return k + ' ' + w + ' bond' + (k === 1 ? '' : 's') }
    t.summary = list([t.S ? c(t.S, 'single') : '', t.D ? c(t.D, 'double') : '', t.T ? c(t.T, 'triple') : ''].filter(function (v) { return v }))
    return t
  }
  function spText(s, p) { return s + ' σ bond' + (s === 1 ? '' : 's') + ' and ' + p + ' π bond' + (p === 1 ? '' : 's') }
  function spFigure(m) {
    var byEl = {}, order = []
    m.atoms.forEach(function (a) { if (a[3]) { if (!byEl[a[0]]) { byEl[a[0]] = { n: 0, lp: a[3] }; order.push(a[0]) } byEl[a[0]].n++ } })
    var lone = order.length ? ' ' + cap(list(order.map(function (e) { return (byEl[e].n > 1 ? 'each ' : 'the ') + EL[e] + ' atom has ' + plural(byEl[e].lp, 'lone pair') }))) + '.' : ' No atom has a lone pair.'
    return { type: 'lewis', alt: 'Lewis diagram of ' + m.n + '. In the molecule, ' + m.d + lone,
      structures: [{ atoms: m.atoms.map(function (a) { var o = { el: a[0], x: a[1], y: a[2] }; if (a[3]) o.lp = a[3]; return o }), bonds: m.bonds.map(function (b) { return b.slice() }) }] }
  }
  var SP_ATOMS = []
  SP_LIB.forEach(function (m) { m.ask.forEach(function (a) { SP_ATOMS.push([m, a]) }) })

  Gen.define({
    id: 'u2-sigma-pi', topic: '2.7', also: ['2.5'], skill: 'model', difficulty: 1, title: 'Counting sigma and pi bonds in a molecule or around one atom',
    make: function (h) {
      var mode = h.chance(0.55) ? 'molecule' : 'atom', pickd = mode === 'atom' ? h.pick(SP_ATOMS) : null
      var m = pickd ? pickd[0] : h.pick(SP_LIB), who = pickd ? pickd[1][1] : '', drawn = h.chance(0.5)
      var all = spTally(m), t = pickd ? spTally(m, pickd[1][0]) : all, F = h.f(m.f)
      var scope = pickd ? 'around this atom' : 'in the molecule'
      var v = function (s, p) { return s * 100 + p }, right = v(t.sig, t.pi), wrong = []
      var add = function (s, p, why) { if (v(s, p) !== right && s >= 0 && p >= 0) wrong.push({ text: spText(s, p), v: v(s, p), why: why }) }
      var nPi = t.pi + ' π bond' + (t.pi === 1 ? '' : 's'), nSig = t.sig + ' σ bond' + (t.sig === 1 ? '' : 's'), multi = t.M === 1 ? 'multiple bond' : t.M + ' multiple bonds'

      add(t.L, 0, 'This counts all ' + t.L + ' shared pairs of electrons ' + scope + ' as σ bonds. Only one bond between two atoms can be a σ bond; the second and third bonds of a multiple bond are π bonds, so there are ' + nSig + ' and ' + nPi + '.')
      add(t.S, t.L - t.S, 'This treats every bond of a double or triple bond as a π bond. Each multiple bond contains one σ bond, formed by end-to-end overlap of orbitals, so the ' + multi + ' ' + scope + ' add' + (t.M === 1 ? 's' : '') + ' ' + t.M + ' to the count of σ bonds.')
      if (t.L <= 6) add(t.pi, t.sig, 'This reverses the two labels. The σ bonds are the first bond between each pair of bonded atoms (' + t.sig + ' here), and the π bonds are the additional bonds of the multiple bonds (' + t.pi + ' here).')
      if (t.T) add(t.sig, t.M, 'This counts one π bond for each multiple bond. A triple bond is one σ bond and two π bonds, not one, so the total number of π bonds ' + scope + ' is ' + t.pi + '.')
      add(t.S, t.pi, t.S ? 'This counts only the ' + (t.S === 1 ? 'single bond as a σ bond' : t.S + ' single bonds as σ bonds') + '. Every double or triple bond also contains one σ bond, so the number of σ bonds is ' + t.S + ' + ' + t.M + ' = ' + t.sig + '.'
        : 'This assumes that only single bonds are σ bonds, and there are none ' + scope + '. Every double or triple bond contains one σ bond, so the ' + multi + ' contain' + (t.M === 1 ? 's' : '') + ' ' + nSig + '.')
      if (!pickd && all.nH) add(t.sig - all.nH, t.pi, 'This counts only the bonds between the atoms other than hydrogen and leaves out the ' + (all.nH === 1 ? 'bond to the hydrogen atom, which is' : all.nH + ' bonds to hydrogen atoms, each of which is') + ' a single bond and therefore a σ bond: ' + (t.sig - all.nH) + ' + ' + all.nH + ' = ' + t.sig + '.')
      add(t.L, t.pi, 'This counts every shared pair as a σ bond and then counts the π bonds again. The ' + nPi + (t.pi === 1 ? ' is' : ' are') + ' already among the ' + t.L + ' shared pairs, so only ' + t.L + ' − ' + t.pi + ' = ' + t.sig + ' of them ' + (t.sig === 1 ? 'is a σ bond.' : 'are σ bonds.'))
      add(t.sig, 2 * t.pi, 'This counts each π bond twice. A π bond has electron density on two sides of the bond axis, but the two regions together make one bond that holds one pair of electrons, so there ' + (t.pi === 1 ? 'is ' : 'are ') + nPi + ', not ' + 2 * t.pi + '.')
      if (pickd) add(all.sig, all.pi, 'This is the count for the whole molecule. The question asks only about the bonds formed by ' + who + ', which are ' + t.summary + '.')

      var lead = drawn ? 'The Lewis diagram of ' + m.n + ', ' + F + ', is shown below.' : 'In a molecule of ' + m.n + ', ' + F + ', ' + m.d
      var question = pickd ? ' How many sigma (σ) bonds and how many pi (π) bonds does ' + who + ' form?' : ' How many sigma (σ) bonds and how many pi (π) bonds are in one molecule of ' + m.n + '?'
      var out = {
        stem: '<p>' + lead + question + '</p>',
        correct: { text: spText(t.sig, t.pi), v: right, why: (pickd ? cap(who) + ' forms ' : 'The molecule contains ') + t.summary + '; every bond includes one σ bond, a double bond adds one π bond and a triple bond adds two π bonds.' },
        wrong: wrong,
        solution: '<p>Every bond between two atoms contains exactly one σ bond. A double bond also contains one π bond, and a triple bond also contains two π bonds.</p><p>' +
          (pickd ? 'Count only the bonds formed by ' + who + '. ' : 'Count all the bonds in the molecule' + (all.nH ? ', including the bonds to hydrogen atoms. ' : '. ')) + t.listing + '</p><p>' + t.totals + '</p>',
        takeaway: 'Every bond has exactly one σ bond; a double bond adds one π bond and a triple bond adds two π bonds.'
      }
      if (drawn) out.figures = [spFigure(m)]
      return out
    }
  })

  // ---------------------------------------------------------------------------------------------------------------
  // u2-lattice
  // Ions: charge z, ionic radius r (pm, six-coordinate), element name, electronegativity of the element.
  // Solids: formula, name, cation, anion, lattice energy (kJ/mol), melting point (°C). Only 1:1 solids are used.
  var LION = {
    Li: { z: 1, r: 76, el: 'lithium', en: 0.98 }, Na: { z: 1, r: 102, el: 'sodium', en: 0.93 }, K: { z: 1, r: 138, el: 'potassium', en: 0.82 },
    Mg: { z: 2, r: 72, el: 'magnesium', en: 1.31 }, Ca: { z: 2, r: 100, el: 'calcium', en: 1.00 }, Sr: { z: 2, r: 118, el: 'strontium', en: 0.95 }, Ba: { z: 2, r: 135, el: 'barium', en: 0.89 },
    F: { z: -1, r: 133, el: 'fluorine', en: 3.98 }, Cl: { z: -1, r: 181, el: 'chlorine', en: 3.16 }, Br: { z: -1, r: 196, el: 'bromine', en: 2.96 }, I: { z: -1, r: 220, el: 'iodine', en: 2.66 },
    O: { z: -2, r: 140, el: 'oxygen', en: 3.44 }
  }
  var LSALT = [
    ['LiF', 'lithium fluoride', 'Li', 'F', 1036, 848], ['LiCl', 'lithium chloride', 'Li', 'Cl', 853, 610], ['LiBr', 'lithium bromide', 'Li', 'Br', 807, 552], ['LiI', 'lithium iodide', 'Li', 'I', 757, 469],
    ['NaF', 'sodium fluoride', 'Na', 'F', 923, 993], ['NaCl', 'sodium chloride', 'Na', 'Cl', 787, 801], ['NaBr', 'sodium bromide', 'Na', 'Br', 747, 747], ['NaI', 'sodium iodide', 'Na', 'I', 704, 661],
    ['KF', 'potassium fluoride', 'K', 'F', 821, 858], ['KCl', 'potassium chloride', 'K', 'Cl', 715, 770], ['KBr', 'potassium bromide', 'K', 'Br', 682, 734], ['KI', 'potassium iodide', 'K', 'I', 649, 681],
    ['MgO', 'magnesium oxide', 'Mg', 'O', 3791, 2852], ['CaO', 'calcium oxide', 'Ca', 'O', 3401, 2613], ['SrO', 'strontium oxide', 'Sr', 'O', 3223, 2531], ['BaO', 'barium oxide', 'Ba', 'O', 3054, 1923]
  ].map(function (a) { return { f: a[0], n: a[1], cat: a[2], an: a[3], le: a[4], mp: a[5], d: LION[a[2]].r + LION[a[3]].r, z: LION[a[2]].z } })
  // Pairs with an unambiguous order. "size": same charges and one ion in common, so only the distance differs.
  // "charge": 2+/2− oxide against 1+/1− halide whose ion centers are at least as far apart, so charge and distance never conflict.
  // The measured lattice energies must agree with the prediction; the melting-point mode needs the measured melting points to agree by 25°C or more.
  var LPAIRS = { size: [], charge: [] }
  LSALT.forEach(function (A) {
    LSALT.forEach(function (B) {
      if (A === B) return
      var type = null
      if (A.z === B.z && (A.cat === B.cat) !== (A.an === B.an) && A.d <= B.d - 12) type = 'size'
      else if (A.z === 2 && B.z === 1 && A.d <= B.d) type = 'charge'
      if (type && A.le > B.le) LPAIRS[type].push({ A: A, B: B, mpOK: A.mp >= B.mp + 25 })
    })
  })

  Gen.define({
    id: 'u2-lattice', topic: '2.3', also: ['2.2'], skill: 'justify', difficulty: 2, title: 'Coulomb’s law: comparing lattice energies and melting points of ionic solids',
    make: function (h) {
      var mode = h.pick(['le', 'mp']), type = h.chance(0.5) ? 'size' : 'charge'
      var p = h.pick(LPAIRS[type].filter(function (x) { return mode === 'le' || x.mpOK })), A = p.A, B = p.B
      var ion = function (k) { var z = LION[k].z; return k + '<sup>' + (Math.abs(z) > 1 ? Math.abs(z) : '') + (z > 0 ? '+' : '−') + '</sup>' }
      var zt = function (s) { return s.z + '+ and ' + s.z + '−' }
      var fA = h.f(A.f), fB = h.f(B.f), dA = h.fix(A.d, 0), dB = h.fix(B.d, 0), MA = h.fix(h.mm(A.f), 2), MB = h.fix(h.mm(B.f), 2)
      var first = h.chance(0.5) ? [A, B] : [B, A], keys = []
      ;[first[0].cat, first[1].cat, first[0].an, first[1].an].forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k) })
      var radii = 'The ionic radii are ' + list(keys.map(function (k) { return h.fix(LION[k].r, 0) + ' pm for ' + ion(k) })) + '.'
      var intro = cap(first[0].n) + ', ' + h.f(first[0].f) + ', and ' + first[1].n + ', ' + h.f(first[1].f) + ', are ionic solids. ' + radii
      var stem = mode === 'le'
        ? '<p>' + intro + ' The lattice energy of an ionic solid is the energy required to separate one mole of the solid into gaseous ions. Which of the two solids has the greater lattice energy, and why?</p>'
        : '<p>' + intro + ' Which of the two solids has the higher melting point, and why?</p>'
      var prop = mode === 'le' ? 'lattice energy' : 'melting point'
      var sums = 'The distance between the centers of neighboring ions is about the sum of the ionic radii: ' + h.fix(LION[A.cat].r, 0) + ' + ' + h.fix(LION[A.an].r, 0) + ' = ' + dA + ' pm in ' + fA + ' and ' +
        h.fix(LION[B.cat].r, 0) + ' + ' + h.fix(LION[B.an].r, 0) + ' = ' + dB + ' pm in ' + fB + '.'
      var finish = mode === 'le'
        ? 'more energy is required to separate them: ' + fA + ' has the greater lattice energy (about ' + h.fix(A.le, 0) + ' kJ/mol, compared with about ' + h.fix(B.le, 0) + ' kJ/mol for ' + fB + ').'
        : 'more energy is required before the ions can move past one another: ' + fA + ' has the higher melting point (about ' + h.sig(A.mp, 3) + '°C, compared with about ' + h.sig(B.mp, 3) + '°C for ' + fB + ').'
      var law = '<p>By Coulomb’s law, the attraction between oppositely charged ions is stronger when the charges are larger and when the centers of the ions are closer together.</p>'
      var lattice = 'An ionic solid is not made of molecules held together by covalent bonds; it is a lattice of ' + ion(A.cat) + ' and ' + ion(A.an) + ' ions. '
      var molar = 'Molar mass (' + MB + ' g/mol for ' + fB + ' and ' + MA + ' g/mol for ' + fA + ') does not determine how strongly ions attract. Coulomb’s law depends on the charges and on the distance between ion centers, and '
      var takeaway = 'For ionic solids, larger ion charges and a shorter distance between ion centers mean stronger attractions, a greater lattice energy and a higher melting point.'
      var correct, good = [], bad = [], solution

      if (type === 'size') {
        var cation = A.an === B.an, s = ion(cation ? A.cat : A.an), b = ion(cation ? B.cat : B.an), near = '(' + dA + ' pm in ' + fA + ', ' + dB + ' pm in ' + fB + ')'
        correct = { text: fA + ', because ' + s + ' is smaller than ' + b + ', so the centers of the ions are closer together and the ions attract more strongly',
          why: 'Both solids contain ions with charges of ' + zt(A) + ', so the distance decides: the ion centers are ' + dA + ' pm apart in ' + fA + ' and ' + dB + ' pm apart in ' + fB + ', and closer ions attract more strongly.' }
        good.push({ text: fA + ', because the charges of the ions in ' + fA + ' are greater in magnitude than the charges of the ions in ' + fB,
          why: 'The solid is right, but the reason is false: the ions have charges of ' + zt(A) + ' in both solids. The attraction is stronger in ' + fA + ' because its ion centers are closer together ' + near + '.' })
        good.push({ text: fA + ', because the covalent bonds within a molecule of ' + fA + ' are stronger than the covalent bonds within a molecule of ' + fB,
          why: lattice + 'Its ' + prop + ' depends on the attractions among those ions, which are stronger than in ' + fB + ' because the ion centers are closer together ' + near + '.' })
        bad.push({ text: fB + ', because ' + b + ' is larger and more polarizable than ' + s + ', so the dispersion forces between the ions are stronger',
          why: 'Dispersion forces are used to compare molecular substances. In an ionic solid the attraction between oppositely charged ions is far stronger, and it is weaker in ' + fB + ' because the larger ' + b + ' ion keeps the ion centers farther apart ' + near + '.' })
        bad.push({ text: fB + ', because it has the greater molar mass, so more energy is required to pull its ions apart',
          why: molar + 'the ion centers are closer together in ' + fA + ' ' + near + '.' })
        bad.push({ text: fB + ', because ' + b + ' is larger than ' + s + ', and the attraction between ions increases as the distance between their centers increases',
          why: 'This reverses Coulomb’s law. The force between two ions decreases as the distance between their centers increases, so the larger ' + b + ' ion makes the attraction in ' + fB + ' weaker ' + near + '.' })
        bad.push({ text: 'Neither, because both solids contain ions with charges of ' + zt(A) + ', so the attractions between their ions are equal',
          why: 'Equal charges are only half of Coulomb’s law. The attraction also depends on the distance between the ion centers, which is ' + dA + ' pm in ' + fA + ' but ' + dB + ' pm in ' + fB + ', so the attractions are not equal.' })
        if (cation) bad.push({ text: fB + ', because ' + LION[B.cat].el + ' loses its valence electron' + (B.z > 1 ? 's' : '') + ' more easily than ' + LION[A.cat].el + ' does, so its ions are held in the solid more strongly',
          why: 'How easily a metal atom loses electrons describes forming the ion, not how strongly the ion attracts its neighbors. The larger ' + b + ' ion is farther from the anions ' + near + ', so the attraction in ' + fB + ' is weaker.' })
        solution = law + '<p>Both solids contain ions with charges of ' + zt(A) + ', so the charges do not distinguish them. ' + sums + '</p><p>The ions are closer together in ' + fA + ', so they attract one another more strongly and ' + finish + '</p>'
      } else {
        var close = A.d < B.d - 5, prod = 'the product of the ion charges is (2)(2) = 4 in ' + fA + ' but (1)(1) = 1 in ' + fB
        correct = { text: fA + ', because its ions have charges of 2+ and 2−, which attract each other more strongly than ions with charges of 1+ and 1−',
          why: 'By Coulomb’s law the attraction is proportional to the product of the charges, 4 for ' + fA + ' and 1 for ' + fB + ', and the ion centers in ' + fA + ' (' + dA + ' pm) are ' + (close ? 'also closer together than' : 'about as far apart as') + ' those in ' + fB + ' (' + dB + ' pm).' }
        good.push({ text: fA + ', because the atoms in a molecule of ' + fA + ' are joined by a double covalent bond, but those in ' + fB + ' are joined by a single bond',
          why: lattice + 'The attractions among those ions are stronger than in ' + fB + ' because ' + prod + '.' })
        if (!close) good.push({ text: fA + ', because the centers of its ions are much closer together than the centers of the ions in ' + fB,
          why: 'The solid is right, but the reason is false: the ion centers are ' + dA + ' pm apart in ' + fA + ' and ' + dB + ' pm apart in ' + fB + ', nearly the same. The attraction is stronger in ' + fA + ' because ' + prod + '.' })
        good.push({ text: fA + ', because its ions have noble-gas electron configurations, but the ions in ' + fB + ' do not',
          why: 'The solid is right, but the reason is false: ' + ion(A.cat) + ', ' + ion(A.an) + ', ' + ion(B.cat) + ' and ' + ion(B.an) + ' all have noble-gas electron configurations. The attraction is stronger in ' + fA + ' because ' + prod + '.' })
        if (LION[B.an].en - LION[B.cat].en >= LION[A.an].en - LION[A.cat].en + 0.3) bad.push({ text: fB + ', because the difference in electronegativity between its elements is greater, so its ions attract each other more strongly',
          why: 'A greater electronegativity difference means more ionic character, not a stronger attraction between the ions. The attraction depends on the ion charges and their separation, and ' + prod + '.' })
        if (h.mm(B.f) > 1.15 * h.mm(A.f)) bad.push({ text: fB + ', because it has the greater molar mass, so more energy is required to pull its ions apart',
          why: molar + prod + '.' })
        if (LION[B.cat].r > LION[A.cat].r && LION[B.an].r > LION[A.an].r) bad.push({ text: fB + ', because its ions are larger and more polarizable, so the dispersion forces between the ions are stronger',
          why: 'Dispersion forces are used to compare molecular substances. In an ionic solid the attraction between oppositely charged ions dominates, and it is much stronger in ' + fA + ', whose ions have twice the charge and are closer together (' + dA + ' pm, compared with ' + dB + ' pm).' })
        bad.push({ text: fB + ', because less energy is needed to form ions with charges of 1+ and 1− than to form ions with charges of 2+ and 2−',
          why: 'Forming ions with charges of 2+ and 2− does take more energy, but the ' + prop + ' depends on the attractions among the ions that are already present in the solid. Those attractions are stronger in ' + fA + ', because ' + prod + '.' })
        bad.push({ text: fB + ', because ions with charges of 1+ and 1− repel neighboring ions of like charge less than ions with charges of 2+ and 2− do',
          why: 'Like-charged ions do repel more strongly when the charges are larger, but the nearest neighbors of every ion have the opposite charge, and those attractions grow by the same factor. The net attraction is stronger in ' + fA + '.' })
        bad.push({ text: 'Neither, because both solids contain one cation for every anion, so the attractions between their ions are equal',
          why: 'A 1:1 ratio of ions says nothing about how strongly the ions attract. Coulomb’s law depends on the charges and the distance, and ' + prod + '.' })
        solution = law + '<p>' + cap(prod) + '. ' + sums + ' ' + (close ? 'The ions in ' + fA + ' are also closer together, so both factors favor ' + fA + '.' : 'The ions are about the same distance apart in the two solids, so the larger charges decide.') + '</p><p>The ions in ' + fA + ' attract one another much more strongly, so ' + finish + '</p>'
      }
      // One choice with the right solid and a wrong reason is always shown, so that the reasoning has to be judged.
      var keep = h.pick(good)
      return {
        stem: stem,
        correct: correct,
        wrong: [{ text: keep.text, why: keep.why, must: true }].concat(bad),
        solution: solution,
        takeaway: takeaway
      }
    }
  })
})(typeof window !== 'undefined' ? window : globalThis)
