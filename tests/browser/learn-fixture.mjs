// A small Learn-tab fixture for the browser suites, so their checks never depend on how many lessons the writers have finished.
// install(ctx, { fixtures: [topicA, topicB], soon: topicC }) serves data/lessons.json and data/lessons-u<unit>.json through
// Playwright routes: the real files with two complete fixture lessons (every part of docs/LESSON_GUIDE.md, "equations" included)
// put in for topicA and topicB (adjacent topics), and topicC removed so that it shows "Lesson coming soon".
export function fixtureLesson(topic, opts = {}) {
  const n = opts.label || topic
  return {
    topic, unit: +topic.split('.')[0], minutes: 12,
    hook: `Fixture lesson ${n}: why does a balloon shrink in the freezer?`,
    goals: ['Explain why gas volume follows temperature', 'Calculate moles from P, V and T', 'Identify when the ideal gas law applies'],
    builds: opts.builds || [],
    sections: [
      { heading: 'Particles in motion', body: '<p>Gas particles move fast and hit the walls. <b>Pressure is the push of those collisions.</b></p><p>Hotter particles hit harder and more often.</p>',
        figures: [{ type: 'table', alt: 'Pressure and temperature', caption: 'Doubling T doubles P', headers: ['T (K)', 'P (atm)'], rows: [['300', '1.00'], ['600', '2.00']] }],
        callout: { kind: 'key', text: 'Pressure comes from collisions with the walls.' }, covers: [] },
      { heading: 'Counting particles', body: '<p>More particles in the same box means more collisions, so more pressure.</p>', callout: { kind: 'tip', text: 'Always use kelvin.' }, covers: [] },
      { heading: 'Watch the units of P<sub>gas</sub>', body: '<p>R must match the units of P and V.</p>', callout: { kind: 'warning', text: 'Celsius gives nonsense answers.' }, covers: [] },
      { heading: 'How the exam asks', body: '<p>Expect a calculation and a particle-level explanation.</p>', callout: { kind: 'exam', text: 'Justify with collisions.' }, covers: [] }
    ],
    equations: [
      { name: 'Ideal gas law', eq: 'PV = nRT', meaning: 'P pressure (atm), V volume (L), n moles (mol), R = 0.08206 L·atm/(mol·K), and T temperature (K)',
        why: '<p>Pressure grows with the number of particles (more hits), with temperature (harder, more frequent hits) and shrinks with volume (hits spread over more wall). Put the three proportions together: P ∝ nT/V. A single constant turns the proportion into an equation, so PV = nRT. Every symbol is something the particle picture already told us matters, which is why the equation works for any gas that behaves ideally, whatever its identity.</p>',
        figures: [{ type: 'xy', alt: 'Pressure rises in a straight line with temperature', xLabel: 'T (K)', yLabel: 'P (atm)', x: { min: 0, max: 600 }, y: { min: 0, max: 2.5 }, series: [{ pts: [[0, 0], [300, 1], [600, 2]], mode: 'line+points' }] }],
        when: 'Use it for gases at moderate pressure and temperature; it fails when particles are crowded or attract strongly (high P, low T).',
        forms: ['n = PV/(RT)', 'T = PV/(nR)', 'V = nRT/P'],
        setups: [
          { situation: '<p>How many moles of gas fill 2.50 L at 0.950 atm and 298 K?</p>', setup: 'n = (0.950 atm)(2.50 L) / [(0.08206 L·atm/(mol·K))(298 K)]', result: 'n = 0.0971 mol' },
          { situation: '<p>What volume does 0.500 mol occupy at 1.00 atm and 25 °C?</p>', setup: '<p>T = 25 + 273 = 298 K</p><p>V = (0.500 mol)(0.08206)(298 K) / (1.00 atm)</p>', result: 'V = 12.2 L' }
        ] },
      { name: 'Combined gas law', eq: 'P<sub>1</sub>V<sub>1</sub>/T<sub>1</sub> = P<sub>2</sub>V<sub>2</sub>/T<sub>2</sub>', meaning: 'the same sample before (1) and after (2) a change',
        why: '<p>For a fixed amount of gas, nR does not change, so PV/T = nR is the same number before and after any change. Setting the two equal gives the combined law; any variable that stays the same cancels from both sides.</p>',
        when: 'Use it when the amount of gas is fixed and conditions change.', setups: [
          { situation: '<p>A 1.0 L balloon at 300 K is cooled to 250 K at constant pressure. New volume?</p>', setup: 'V<sub>2</sub> = (1.0 L)(250 K)/(300 K)', result: 'V<sub>2</sub> = 0.83 L' },
          { situation: '<p>Pressure doubles and kelvin temperature doubles. What happens to V?</p>', setup: 'V<sub>2</sub> = V<sub>1</sub>(P<sub>1</sub>/P<sub>2</sub>)(T<sub>2</sub>/T<sub>1</sub>) = V<sub>1</sub>(1/2)(2)', result: 'V stays the same' }
        ] }
    ],
    terms: [{ term: 'pressure', def: 'Force per unit area from particle collisions.' }, { term: 'absolute zero', def: '0 K, where particle motion is least.' }, { term: 'ideal gas', def: 'A gas whose particles have no volume and no attractions.' }],
    examples: [
      { title: 'Moles in a tank', problem: '<p>A 10.0 L tank holds gas at 2.00 atm and 300. K. How many moles?</p>', steps: ['<p>Write the law solved for n: n = PV/(RT).</p>', '<p>Substitute: n = (2.00)(10.0)/[(0.08206)(300.)].</p>', '<p>Calculate: n = 0.812 mol.</p>'], answer: '0.812 mol' },
      { title: 'Explaining a pressure rise', problem: '<p>Explain why heating a sealed can raises the pressure.</p>', steps: ['<p>Claim: pressure increases.</p>', '<p>Reasoning: faster particles collide with the walls more often and with more force.</p>'], answer: 'More frequent, harder collisions raise the pressure.' }
    ],
    mistakes: [{ wrong: 'Using °C in PV = nRT.', right: 'Convert to kelvin first.' }, { wrong: 'Mixing kPa with R in atm.', right: 'Match R to the pressure unit.' }, { wrong: 'Thinking heavier gases push harder at the same T.', right: 'At the same T every gas has the same average kinetic energy.' }],
    details: ['STP is not used on the AP exam.', 'R = 0.08206 L·atm/(mol·K).', 'Kelvin = °C + 273.15.', 'Ideal behaviour is best at low P, high T.'],
    exam: '<p>Free response asks for a calculation and a particle explanation.</p>',
    checks: [
      { q: '<p>The kelvin temperature of a gas doubles at constant volume. The pressure</p>', choices: ['halves', 'doubles', 'stays the same'], answer: 1,
        rationales: ['Halving would need a lower temperature.', 'Correct. P is proportional to T at constant n and V.', 'Temperature changes the collisions, so P changes.'] },
      { q: '<p>Which unit must T have in PV = nRT?</p>', choices: ['°C', 'K', '°F'], answer: 1,
        rationales: ['Celsius can be zero or negative, which breaks the proportion.', 'Correct. Only kelvin is proportional to kinetic energy.', 'Fahrenheit is not an absolute scale.'] }
    ],
    summary: ['Pressure comes from collisions.', 'PV = nRT links the four variables.', 'Always use kelvin.']
  }
}

/** Serves the fixture through routes on a browser context (call before the page loads). */
export async function install(ctx, { fixtures, soon }) {
  const drop = new Set([...fixtures, soon].filter(Boolean))
  const lessons = fixtures.map((t, i) => fixtureLesson(t, { builds: i ? [fixtures[i - 1]] : [] }))
  const outline = l => ({ topic: l.topic, unit: l.unit, minutes: l.minutes, hook: l.hook, goals: l.goals, sections: l.sections.map(s => s.heading), checks: l.checks.length, words: 120 })
  await ctx.route(/\/data\/lessons\.json(\?.*)?$/, async route => {
    let idx = { units: [], lessons: [] }
    try { const r = await route.fetch(); if (r.ok()) idx = await r.json() } catch (e) {}
    idx.lessons = idx.lessons.filter(l => !drop.has(l.topic)).concat(lessons.map(outline))
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(idx) })
  })
  await ctx.route(/\/data\/lessons-u(\d+)\.json(\?.*)?$/, async route => {
    const unit = +/lessons-u(\d+)\.json/.exec(route.request().url())[1]
    let list = []
    try { const r = await route.fetch(); if (r.ok()) list = await r.json() } catch (e) {}
    list = list.filter(l => !drop.has(l.topic)).concat(lessons.filter(l => l.unit === unit))
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(list) })
  })
}
