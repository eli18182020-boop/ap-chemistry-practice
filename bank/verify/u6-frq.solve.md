# Unit 6 FRQ — blind answers (written from bank/blind prompts only, before opening any rubric)

Numbers computed with python3.

## u6-frq1 (long, 10 pts) — ΔH°f of MgO from calorimetry and Hess's law

**(a)** n(Mg) = 0.243 g / 24.30 g/mol = 0.0100 mol. n(HCl) = 0.1000 L × 1.00 mol/L = 0.100 mol.
Reaction 1 needs 2 mol HCl per mol Mg, so 0.0100 mol Mg needs 0.0200 mol HCl; 0.100 mol is available.
HCl is in excess, so **Mg is the limiting reactant**.

**(b)** m(solution) = 100.0 mL × 1.00 g/mL = 100.0 g; ΔT = 33.0 − 22.0 = 11.0 °C.
q = mcΔT = (100.0 g)(4.18 J/(g·°C))(11.0 °C) = 4598 J = **4.60 kJ** absorbed by the solution.

**(c)** q_rxn = −q_soln = −4.60 kJ. mol_rxn = mol Mg reacted = 0.0100 mol.
ΔH = −4.60 kJ / 0.0100 mol = **−460. kJ/mol_rxn** (−459.8 unrounded).

**(d)** Exothermic. The temperature of the solution (the surroundings) rose from 22.0 °C to 33.0 °C, so energy
was transferred from the reacting system (Mg and HCl) to the surroundings (the water of the solution).

**(e)** Less than. Part of the energy released by the reaction warms the cups, so the solution warms less (smaller ΔT)
than it would if it had received all the energy. The calculation counts only q of the solution, which is smaller
than the heat actually released, so the calculated |ΔH| is smaller than the actual |ΔH|.

**(f)** Reaction 1 as written: Mg(s) + 2 HCl(aq) → MgCl2(aq) + H2(g), ΔH = −460 kJ
Reaction 2 reversed: MgCl2(aq) + H2O(l) → MgO(s) + 2 HCl(aq), ΔH = +146 kJ
Reaction 3 as written: H2(g) + ½ O2(g) → H2O(l), ΔH = −285.8 kJ
Sum (HCl, MgCl2, H2, H2O cancel): Mg(s) + ½ O2(g) → MgO(s)
ΔH° = −460 + 146 + (−285.8) = **−600. kJ/mol_rxn** (−599.8; −599.6 with unrounded part (c)).
(Check of the given value for reaction 2: 0.806 g / 40.30 g/mol = 0.0200 mol; q = 100.0 × 4.18 × 7.0 = 2926 J; ΔH = −146 kJ/mol. OK.)

**(g)** 0.486 g Mg = 0.0200 mol, which needs 0.0400 mol HCl; 0.100 mol is present, so Mg is still limiting and
twice as many moles react. Twice as much heat is released (≈ 9.20 kJ) into the same 100.0 g of solution, so
**ΔT doubles to about 22.0 °C** (maximum ≈ 44.0 °C). The calculated **ΔH is unchanged, about −460 kJ/mol_rxn**,
because both q and the moles of reaction double; ΔH is energy per mole of reaction and does not depend on the amount.

**(h)** Enthalpy on the vertical axis, reaction progress on the horizontal axis. Horizontal line labeled
"Mg(s) + ½ O2(g)" (reactants) drawn HIGHER, on the left; horizontal line labeled "MgO(s)" (product) drawn LOWER, on the right.
A vertical arrow from the reactant level DOWN to the product level, labeled ΔH (= −600 kJ/mol_rxn, negative).
(A hump between the two levels for activation energy is allowed but not asked for.)

## u6-frq2 (short, 4 pts) — methanol combustion

**(a)** ΔH° = ΣΔH°f(products) − ΣΔH°f(reactants)
= [2(−393.5) + 4(−241.8)] − [2(−238.7) + 3(0)] = (−787.0 − 967.2) − (−477.4) = **−1276.8 kJ/mol_rxn**.

**(b)** Bonds broken: 2 CH3OH → 6 C–H, 2 C–O, 2 O–H; 3 O2 → 3 O=O.
6(413) + 2(358) + 2(463) + 3(495) = 2478 + 716 + 926 + 1485 = 5605 kJ.
Bonds formed: 2 CO2 → 4 C=O; 4 H2O → 8 O–H. 4(799) + 8(463) = 3196 + 3704 = 6900 kJ.
ΔH ≈ 5605 − 6900 = **−1295 kJ/mol_rxn**.

**(c)** Two valid reasons (either should earn the point):
(1) Tabulated bond enthalpies are averages over many different molecules, so they are not exactly the energies of the
bonds in CH3OH, O2, CO2 and H2O; the result is only an estimate, whereas ΔH°f values are measured for these specific substances.
(2) The estimate in (b) is for gaseous methanol, while (a) is for liquid methanol; bond enthalpies apply to gas-phase
species and take no account of the energy needed to overcome the intermolecular attractions (hydrogen bonding) in the liquid,
so the gas-phase reaction is more exothermic than the liquid-phase reaction.

**(d)** 1276.8 kJ is released per 2 mol CH3OH.
n = 250. kJ × (2 mol CH3OH / 1276.8 kJ) = 0.3916 mol; M(CH3OH) = 12.01 + 4(1.008) + 16.00 = 32.04 g/mol.
m = 0.3916 mol × 32.04 g/mol = **12.5 g** (12.55 unrounded).

## u6-frq3 (short, 4 pts) — ice in warm water

**(a)** n = 24.0 g / 18.02 g/mol = 1.332 mol; q = (1.332 mol)(6.01 kJ/mol) = **8.00 kJ**.

**(b)** Heat lost by warm water = heat to melt ice + heat to warm the meltwater from 0.0 °C to Tf.
(180. g)(4.18)(25.0 − Tf) = 8004 J + (24.0 g)(4.18)(Tf − 0.0)
18810 − 752.4 Tf = 8004 + 100.3 Tf → Tf = 10806/852.7 = **12.7 °C**.

**(c)** Molecules of the warmer liquid water have greater average kinetic energy; they collide with the slower
molecules at the surface of the ice and transfer energy to them in those collisions. While the ice melts, the absorbed energy
is used to overcome the attractions (hydrogen bonds) that hold the water molecules in fixed positions in the solid — it raises
their potential energy, not their average kinetic energy — so the temperature, which measures average kinetic energy, does not change.

**(d)** Higher. Liquid water at 0.0 °C does not have to melt, so the warm water does not have to supply the 8.00 kJ
of fusion energy; it only supplies the energy to warm 24.0 g of water from 0.0 °C. Less energy leaves the warm water,
so it cools less: Tf = (180. × 25.0)/(204) = 22.1 °C, higher than 12.7 °C.
