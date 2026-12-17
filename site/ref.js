/* Reference data: the periodic table and the equations and constants of the AP Chemistry exam sheet (Units 1–9) a student may use
   during the exam. */
(function (g) {
  'use strict'
  // [symbol, name, atomic mass (as printed on exam-style tables), row, column]; index + 1 = atomic number.
  // Rows 8 and 9 hold the lanthanoids and actinoids.
  var E = [
    ['H', 'Hydrogen', '1.008', 1, 1], ['He', 'Helium', '4.00', 1, 18],
    ['Li', 'Lithium', '6.94', 2, 1], ['Be', 'Beryllium', '9.01', 2, 2], ['B', 'Boron', '10.81', 2, 13], ['C', 'Carbon', '12.01', 2, 14], ['N', 'Nitrogen', '14.01', 2, 15], ['O', 'Oxygen', '16.00', 2, 16], ['F', 'Fluorine', '19.00', 2, 17], ['Ne', 'Neon', '20.18', 2, 18],
    ['Na', 'Sodium', '22.99', 3, 1], ['Mg', 'Magnesium', '24.30', 3, 2], ['Al', 'Aluminum', '26.98', 3, 13], ['Si', 'Silicon', '28.09', 3, 14], ['P', 'Phosphorus', '30.97', 3, 15], ['S', 'Sulfur', '32.06', 3, 16], ['Cl', 'Chlorine', '35.45', 3, 17], ['Ar', 'Argon', '39.95', 3, 18],
    ['K', 'Potassium', '39.10', 4, 1], ['Ca', 'Calcium', '40.08', 4, 2], ['Sc', 'Scandium', '44.96', 4, 3], ['Ti', 'Titanium', '47.87', 4, 4], ['V', 'Vanadium', '50.94', 4, 5], ['Cr', 'Chromium', '52.00', 4, 6], ['Mn', 'Manganese', '54.94', 4, 7], ['Fe', 'Iron', '55.85', 4, 8], ['Co', 'Cobalt', '58.93', 4, 9], ['Ni', 'Nickel', '58.69', 4, 10], ['Cu', 'Copper', '63.55', 4, 11], ['Zn', 'Zinc', '65.38', 4, 12], ['Ga', 'Gallium', '69.72', 4, 13], ['Ge', 'Germanium', '72.63', 4, 14], ['As', 'Arsenic', '74.92', 4, 15], ['Se', 'Selenium', '78.97', 4, 16], ['Br', 'Bromine', '79.90', 4, 17], ['Kr', 'Krypton', '83.80', 4, 18],
    ['Rb', 'Rubidium', '85.47', 5, 1], ['Sr', 'Strontium', '87.62', 5, 2], ['Y', 'Yttrium', '88.91', 5, 3], ['Zr', 'Zirconium', '91.22', 5, 4], ['Nb', 'Niobium', '92.91', 5, 5], ['Mo', 'Molybdenum', '95.95', 5, 6], ['Tc', 'Technetium', '(97)', 5, 7], ['Ru', 'Ruthenium', '101.07', 5, 8], ['Rh', 'Rhodium', '102.91', 5, 9], ['Pd', 'Palladium', '106.42', 5, 10], ['Ag', 'Silver', '107.87', 5, 11], ['Cd', 'Cadmium', '112.41', 5, 12], ['In', 'Indium', '114.82', 5, 13], ['Sn', 'Tin', '118.71', 5, 14], ['Sb', 'Antimony', '121.76', 5, 15], ['Te', 'Tellurium', '127.60', 5, 16], ['I', 'Iodine', '126.90', 5, 17], ['Xe', 'Xenon', '131.29', 5, 18],
    ['Cs', 'Cesium', '132.91', 6, 1], ['Ba', 'Barium', '137.33', 6, 2], ['La', 'Lanthanum', '138.91', 6, 3],
    ['Ce', 'Cerium', '140.12', 8, 4], ['Pr', 'Praseodymium', '140.91', 8, 5], ['Nd', 'Neodymium', '144.24', 8, 6], ['Pm', 'Promethium', '(145)', 8, 7], ['Sm', 'Samarium', '150.36', 8, 8], ['Eu', 'Europium', '151.97', 8, 9], ['Gd', 'Gadolinium', '157.25', 8, 10], ['Tb', 'Terbium', '158.93', 8, 11], ['Dy', 'Dysprosium', '162.50', 8, 12], ['Ho', 'Holmium', '164.93', 8, 13], ['Er', 'Erbium', '167.26', 8, 14], ['Tm', 'Thulium', '168.93', 8, 15], ['Yb', 'Ytterbium', '173.05', 8, 16], ['Lu', 'Lutetium', '174.97', 8, 17],
    ['Hf', 'Hafnium', '178.49', 6, 4], ['Ta', 'Tantalum', '180.95', 6, 5], ['W', 'Tungsten', '183.84', 6, 6], ['Re', 'Rhenium', '186.21', 6, 7], ['Os', 'Osmium', '190.23', 6, 8], ['Ir', 'Iridium', '192.22', 6, 9], ['Pt', 'Platinum', '195.08', 6, 10], ['Au', 'Gold', '196.97', 6, 11], ['Hg', 'Mercury', '200.59', 6, 12], ['Tl', 'Thallium', '204.38', 6, 13], ['Pb', 'Lead', '207.2', 6, 14], ['Bi', 'Bismuth', '208.98', 6, 15], ['Po', 'Polonium', '(209)', 6, 16], ['At', 'Astatine', '(210)', 6, 17], ['Rn', 'Radon', '(222)', 6, 18],
    ['Fr', 'Francium', '(223)', 7, 1], ['Ra', 'Radium', '(226)', 7, 2], ['Ac', 'Actinium', '(227)', 7, 3],
    ['Th', 'Thorium', '232.04', 9, 4], ['Pa', 'Protactinium', '231.04', 9, 5], ['U', 'Uranium', '238.03', 9, 6], ['Np', 'Neptunium', '(237)', 9, 7], ['Pu', 'Plutonium', '(244)', 9, 8], ['Am', 'Americium', '(243)', 9, 9], ['Cm', 'Curium', '(247)', 9, 10], ['Bk', 'Berkelium', '(247)', 9, 11], ['Cf', 'Californium', '(251)', 9, 12], ['Es', 'Einsteinium', '(252)', 9, 13], ['Fm', 'Fermium', '(257)', 9, 14], ['Md', 'Mendelevium', '(258)', 9, 15], ['No', 'Nobelium', '(259)', 9, 16], ['Lr', 'Lawrencium', '(262)', 9, 17],
    ['Rf', 'Rutherfordium', '(267)', 7, 4], ['Db', 'Dubnium', '(270)', 7, 5], ['Sg', 'Seaborgium', '(271)', 7, 6], ['Bh', 'Bohrium', '(270)', 7, 7], ['Hs', 'Hassium', '(277)', 7, 8], ['Mt', 'Meitnerium', '(276)', 7, 9], ['Ds', 'Darmstadtium', '(281)', 7, 10], ['Rg', 'Roentgenium', '(282)', 7, 11], ['Cn', 'Copernicium', '(285)', 7, 12], ['Nh', 'Nihonium', '(285)', 7, 13], ['Fl', 'Flerovium', '(289)', 7, 14], ['Mc', 'Moscovium', '(288)', 7, 15], ['Lv', 'Livermorium', '(293)', 7, 16], ['Ts', 'Tennessine', '(294)', 7, 17], ['Og', 'Oganesson', '(294)', 7, 18]
  ]
  var elements = E.map(function (e, i) { return { z: i + 1, sym: e[0], name: e[1], mass: e[2], row: e[3], col: e[4] } })
  var bySym = {}
  elements.forEach(function (e) { bySym[e.sym] = e })

  // Equations and constants of the AP Chemistry equations and constants sheet (effective 2025), grouped like the real sheet:
  // Atomic structure, Equilibrium, Kinetics, Gases/liquids/solutions, Thermodynamics/Electrochemistry, then units the app adds.
  // Each section: { title, note? (one line under the heading), rows: [[equation or name, what the symbols mean]] }. Text uses
  // the same small markup as the question bank.
  var sheet = [
    { title: 'Atomic structure', rows: [
      ['<i>E</i> = <i>h</i>ν', '<i>E</i> = energy of a photon, ν = frequency'],
      ['<i>c</i> = λν', 'λ = wavelength'],
      ['Planck’s constant', '<i>h</i> = 6.626 × 10<sup>−34</sup> J·s'],
      ['Speed of light', '<i>c</i> = 2.998 × 10<sup>8</sup> m/s'],
      ['Avogadro’s number', '6.022 × 10<sup>23</sup> mol<sup>−1</sup>'],
      ['Electron charge', '<i>e</i> = −1.602 × 10<sup>−19</sup> C']
    ] },
    { title: 'Equilibrium', note: 'For the reaction <i>a</i>A + <i>b</i>B ⇌ <i>c</i>C + <i>d</i>D (pure solids and liquids are left out of every expression):', rows: [
      ['<i>K</i><sub>c</sub> = [C]<sup><i>c</i></sup>[D]<sup><i>d</i></sup> ÷ ([A]<sup><i>a</i></sup>[B]<sup><i>b</i></sup>)', '<i>K</i><sub>c</sub> = equilibrium constant from molar concentrations, [ ] in mol/L'],
      ['<i>K</i><sub>p</sub> = (<i>P</i><sub>C</sub>)<sup><i>c</i></sup>(<i>P</i><sub>D</sub>)<sup><i>d</i></sup> ÷ ((<i>P</i><sub>A</sub>)<sup><i>a</i></sup>(<i>P</i><sub>B</sub>)<sup><i>b</i></sup>)', '<i>K</i><sub>p</sub> = equilibrium constant from gas partial pressures'],
      ['<i>K</i><sub>a</sub> = [H<sup>+</sup>][A<sup>−</sup>] ÷ [HA]', '<i>K</i><sub>a</sub> = weak acid ionization constant'],
      ['<i>K</i><sub>b</sub> = [OH<sup>−</sup>][HB<sup>+</sup>] ÷ [B]', '<i>K</i><sub>b</sub> = weak base ionization constant'],
      ['<i>K</i><sub>w</sub> = [H<sub>3</sub>O<sup>+</sup>][OH<sup>−</sup>] = 1.0 × 10<sup>−14</sup> at 25 °C', '<i>K</i><sub>w</sub> = water ionization constant; [H<sup>+</sup>] and [H<sub>3</sub>O<sup>+</sup>] mean the same thing'],
      ['<i>K</i><sub>w</sub> = <i>K</i><sub>a</sub> × <i>K</i><sub>b</sub>', 'for a conjugate acid–base pair'],
      ['pH = −log[H<sub>3</sub>O<sup>+</sup>]', ''],
      ['pOH = −log[OH<sup>−</sup>]', ''],
      ['14 = pH + pOH', 'at 25 °C'],
      ['p<i>K</i><sub>a</sub> = −log <i>K</i><sub>a</sub>', ''],
      ['p<i>K</i><sub>b</sub> = −log <i>K</i><sub>b</sub>', ''],
      ['p<i>K</i><sub>w</sub> = p<i>K</i><sub>a</sub> + p<i>K</i><sub>b</sub>', '= 14 at 25 °C, for a conjugate pair'],
      ['pH = p<i>K</i><sub>a</sub> + log([A<sup>−</sup>] ÷ [HA])', 'Henderson–Hasselbalch: a buffer of the weak acid HA and its conjugate base A<sup>−</sup>']
    ] },
    { title: 'Kinetics', rows: [
      ['[A]<sub><i>t</i></sub> − [A]<sub>0</sub> = −<i>kt</i>', 'zero order'],
      ['ln[A]<sub><i>t</i></sub> − ln[A]<sub>0</sub> = −<i>kt</i>', 'first order'],
      ['1/[A]<sub><i>t</i></sub> − 1/[A]<sub>0</sub> = <i>kt</i>', 'second order'],
      ['<i>t</i><sub>½</sub> = 0.693 ÷ <i>k</i>', 'half-life of a first-order process']
    ] },
    { title: 'Gases, liquids, and solutions', rows: [
      ['<i>PV</i> = <i>nRT</i>', '<i>P</i> = pressure, <i>V</i> = volume, <i>n</i> = moles, <i>T</i> = temperature in K'],
      ['<i>P</i><sub>A</sub> = <i>P</i><sub>total</sub> × <i>X</i><sub>A</sub>', '<i>X</i><sub>A</sub> = moles A ÷ total moles'],
      ['<i>P</i><sub>total</sub> = <i>P</i><sub>A</sub> + <i>P</i><sub>B</sub> + <i>P</i><sub>C</sub> + …', 'Dalton’s law of partial pressures'],
      ['<i>n</i> = <i>m</i> ÷ <i>M</i>', '<i>m</i> = mass, <i>M</i> = molar mass'],
      ['K = °C + 273', ''],
      ['<i>D</i> = <i>m</i> ÷ <i>V</i>', '<i>D</i> = density'],
      ['KE<sub>molecule</sub> = ½<i>mv</i><sup>2</sup>', '<i>v</i> = speed of the molecule'],
      ['Molarity, <i>M</i>', 'moles of solute per liter of solution'],
      ['<i>A</i> = ε<i>bc</i>', '<i>A</i> = absorbance, ε = molar absorptivity, <i>b</i> = path length, <i>c</i> = concentration'],
      ['Gas constant', '<i>R</i> = 8.314 J/(mol·K) = 0.08206 L·atm/(mol·K) = 62.36 L·torr/(mol·K)'],
      ['Pressure', '1 atm = 760 mm Hg = 760 torr'],
      ['STP', '273.15 K and 1.0 atm; an ideal gas at STP occupies 22.4 L/mol']
    ] },
    { title: 'Thermodynamics/Electrochemistry', rows: [
      ['<i>q</i> = <i>mc</i>Δ<i>T</i>', '<i>q</i> = heat, <i>m</i> = mass, <i>c</i> = specific heat capacity, Δ<i>T</i> = change in temperature'],
      ['Δ<i>S</i>° = Σ<i>S</i>° products − Σ<i>S</i>° reactants', '<i>S</i>° = standard entropy'],
      ['Δ<i>H</i>° = ΣΔ<i>H</i><sub>f</sub>° products − ΣΔ<i>H</i><sub>f</sub>° reactants', '<i>H</i>° = standard enthalpy (from standard enthalpies of formation)'],
      ['Δ<i>G</i>° = ΣΔ<i>G</i><sub>f</sub>° products − ΣΔ<i>G</i><sub>f</sub>° reactants', '<i>G</i>° = standard Gibbs free energy'],
      ['Δ<i>G</i>° = Δ<i>H</i>° − <i>T</i>Δ<i>S</i>° = −<i>RT</i> ln <i>K</i> = −<i>nFE</i>°', '<i>T</i> = temperature in K, <i>K</i> = equilibrium constant, <i>n</i> = moles of electrons transferred, <i>E</i>° = standard cell potential (from standard reduction potentials)'],
      ['<i>I</i> = <i>q</i> ÷ <i>t</i>', '<i>I</i> = current (amperes), <i>q</i> = charge (coulombs), <i>t</i> = time (seconds)'],
      ['<i>E</i><sub>cell</sub> = <i>E</i>°<sub>cell</sub> − (<i>RT</i> ÷ <i>nF</i>) ln <i>Q</i>', '<i>Q</i> = reaction quotient (same form as <i>K</i>, with the concentrations at that moment)'],
      ['Faraday’s constant', '<i>F</i> = 96,485 coulombs per mole of electrons'],
      ['1 volt', '= 1 joule ÷ 1 coulomb (1 V = 1 J/C)'],
      ['1 ampere', '= 1 coulomb ÷ 1 second (1 A = 1 C/s)'],
      ['Δ<i>H</i> ≈ Σ(bonds broken) − Σ(bonds formed)', 'estimate from average bond enthalpies (not printed on the exam sheet)']
    ] },
    { title: 'Metric prefixes and energy units', rows: [
      ['kilo (k)', '10<sup>3</sup>'], ['centi (c)', '10<sup>−2</sup>'], ['milli (m)', '10<sup>−3</sup>'], ['micro (μ)', '10<sup>−6</sup>'], ['nano (n)', '10<sup>−9</sup>'], ['pico (p)', '10<sup>−12</sup>'],
      ['1 kJ = 1000 J', 'specific heat is usually in J/(g·°C) while Δ<i>H</i> is in kJ/mol: convert before adding'],
      ['1 cal = 4.184 J', 'given in the question when it is needed'],
      ['A change of 1 °C = a change of 1 K', 'so J/(g·°C) and J/(g·K) are the same size']
    ] }
  ]
  g.Ref = { elements: elements, bySym: bySym, sheet: sheet }
})(typeof window !== 'undefined' ? window : globalThis)
