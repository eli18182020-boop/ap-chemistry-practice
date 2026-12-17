# Blind solve — u9-frq-long (prompts only; written before opening rubrics)

Numbers computed with python3.

## u9-frq1 — Methanol combustion and direct-methanol fuel cell

(a) Negative. Reactants: 2 mol liquid + 3 mol gas; products: 2 mol gas + 4 mol liquid. Moles of gas decrease from 3 to 2, so the products are less dispersed (fewer gas particles, fewer possible arrangements) and ΔS° < 0.

(b) ΔS° = [2(213.8) + 4(70.0)] − [2(126.8) + 3(205.2)] = 707.6 − 869.2 = −161.6 J/(mol_rxn·K).

(c) ΔH° = [2(−393.5) + 4(−285.8)] − [2(−238.7) + 3(0)] = −1930.2 − (−477.4) = −1452.8 kJ/mol_rxn.
ΔG° = ΔH° − TΔS° = −1452.8 kJ/mol − (298 K)(−0.1616 kJ/(mol·K)) = −1452.8 + 48.2 = −1404.6 ≈ −1405 kJ/mol_rxn.

(d) Disagree. ΔH° < 0 (favors) but ΔS° < 0 (disfavors): −TΔS° is positive and grows with T. At high enough T (T > ΔH°/ΔS° = 1452.8/0.1616 ≈ 8.99 × 10³ K), TΔS° term outweighs ΔH° and ΔG° > 0. So it is favored only below about 9000 K, not at every temperature.

(e) The reaction is thermodynamically favored but under kinetic control: the activation energy is large, so at 298 K almost no collisions have energy ≥ Ea and the rate is negligible. The spark supplies energy so that some molecules overcome Ea; the exothermic reaction then releases enough energy to keep the rest of the molecules above Ea, so it burns rapidly.

(f) Electrode A half-reaction × 2: 12 e⁻ released; electrode B × 3: 12 e⁻ consumed. n = 12 mol e⁻.
E° = −ΔG°/(nF) = −(−1404.6 × 10³ J/mol)/(12 × 96,485 C/mol) = 1.21 V.

(g) Electrode A is the anode: CH3OH is oxidized there (it loses electrons; C goes from −2 to +4; e⁻ are products of the A half-reaction). Electrons flow through the external circuit from A to B. H⁺ ions are produced at A and consumed at B, so they move through the membrane from A's compartment toward B's.

(h) Q = (P_CO2)² / (P_O2)³ = (2.0)² / (1.0)³ = 4.0 (liquids omitted). Q > 1, so E < E° (E = E° − (RT/nF) ln Q, ln Q > 0). Less than E°.

## u9-frq2 — Copper–silver cell

(a) Cu(s) + 2 Ag⁺(aq) → Cu²⁺(aq) + 2 Ag(s)

(b) E°cell = E°(cathode) − E°(anode) = 0.80 − 0.34 = +0.46 V.

(c) n = 2. ΔG° = −nFE° = −(2)(96,485 C/mol)(0.46 V) = −88,766 J/mol = −88.8 kJ/mol_rxn (≈ −89 kJ).

(d) K = e^(−ΔG°/RT) = e^(88,766 / (8.314 × 298)) = e^35.8 ≈ 3.6 × 10¹⁵. K ≫ 1, so at equilibrium products (Cu²⁺ and Ag) greatly predominate over reactants.

(e) Cu is the anode. NO3⁻ moves toward the copper half-cell: Cu is oxidized to Cu²⁺, adding positive charge to that solution, while Ag⁺ is removed from the silver solution, leaving excess negative charge there; anions move toward the Cu compartment (and K⁺ toward Ag) to keep both solutions neutral.

(f) Q = [Cu²⁺]/[Ag⁺]² = 0.010/(1.0)² = 0.010 < 1, so E > E° = 0.46 V. Greater than 0.46 V.

(g) mol Cu = 0.500 g / 63.55 g/mol = 7.868 × 10⁻³ mol; mol e⁻ = 2 × that = 1.574 × 10⁻² mol;
q = 1.574 × 10⁻² × 96,485 = 1518 C; t = q/I = 1518 C / 0.750 C/s = 2.02 × 10³ s.

(h) The silver electrode is the anode (oxidation): Ag(s) → Ag⁺(aq) + e⁻.

(i) The recharging reaction is the reverse of the cell reaction: Cu²⁺ + 2 Ag → Cu + 2 Ag⁺, E° = −0.46 V and ΔG° = +88.8 kJ/mol > 0, so it is not thermodynamically favored. The power supply must provide at least enough energy per coulomb (≥ 0.46 V, in practice more) so that the external work outweighs ΔG° = +nF(0.46 V); a 0.30 V supply provides only 2F(0.30) ≈ 58 kJ per mol_rxn, less than the 88.8 kJ needed, so the overall process would still be unfavored and no Cu would be deposited.
