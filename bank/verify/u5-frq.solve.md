# Unit 5 FRQ — blind answers (written from the prompt-only copies, before opening any rubric)

Numbers computed with python3.

## u5-frq1 (long, 10 pts) — H2O2 + 2 I− + 2 H+ → I2 + 2 H2O

**(a)** O in H2O2: −1 (H is +1, 2(+1) + 2x = 0). O in H2O: −2. Oxygen is reduced (−1 → −2), so the species oxidized is
I− (iodine goes from −1 in I− to 0 in I2).

**(b)** First order in I−. Trials 1 and 3: [H2O2] and [H+] are constant, [I−] triples (0.100 → 0.300 M) and the rate
triples (3.45/1.15 = 3.00). 3^n = 3, n = 1.

**(c)** Zeroth order in H+. Trials 1 and 4: [H2O2] and [I−] are constant, [H+] doubles (0.0100 → 0.0200 M) and the rate
is unchanged (1.15/1.15 = 1.00). 2^n = 1, n = 0.

**(d)(i)** rate = k[H2O2][I−]   (equivalently k[H2O2]^1[I−]^1[H+]^0)

**(d)(ii)** k = rate/([H2O2][I−]) = (1.15 × 10^−4 M/s)/((0.100 M)(0.100 M)) = 1.15 × 10^−2 M^−1 s^−1 (L mol^−1 s^−1).
Same value from every trial (checked all four).

**(e)** 2 mol I− consumed per 1 mol I2 formed: rate of disappearance of I− = 2 × 3.45 × 10^−4 M/s = 6.90 × 10^−4 M/s.

**(f)(i)** IO−, HOI and OH− (each is produced in one step and consumed in a later step; none is in the overall equation).
Check: the four steps sum to H2O2 + 2 I− + 2 H+ → I2 + 2 H2O.

**(f)(ii)** Step 1 is rate-determining. The rate law of elementary step 1 is rate = k[H2O2][I−], which is the experimental
rate law. H+ is a reactant only in steps 2 and 4, which come after the slow step, so changing [H+] does not change the rate:
zeroth order in H+, as found in (c).

**(g)** Drawing: a second curve for 45°C that starts at the origin, has its maximum lower than and to the right of the 25°C
maximum, is broader, and lies above the 25°C curve in the high-energy tail, so the area to the right of Ea is larger (total
area the same). Explanation: at 45°C a larger fraction of the particles (the larger area to the right of Ea) has kinetic
energy ≥ Ea, so a larger fraction of the collisions between H2O2 and I− has enough energy to react; there are more
successful collisions per unit time, so the rate is greater. (The small increase in collision frequency alone could not
account for a factor of 4.) Side check: a factor of 4 over 25→45°C corresponds to Ea ≈ 55 kJ/mol, which is reasonable.

**(h)** The first part is correct: the catalyst provides a different pathway (mechanism) with a lower activation energy, so
a larger fraction of collisions has enough energy and the rate is greater. The second part is incorrect: the catalyst is not
consumed and does not change the stoichiometry or the amounts of reactants, so the amount of I2 formed (set by the
limiting reactant) is the same; it is just reached sooner.

## u5-frq2 (short, 4 pts) — 2 C4H6 → C8H12

Check of the plotted data: 1/[C4H6] = 100, 160, 219.8, 280.1, 340.1 M^−1; ln[C4H6] = −4.605, −5.075, −5.393, −5.635, −5.829.

**(a)** Second order: the graph of 1/[C4H6] versus time is a straight line, whereas the graph of ln[C4H6] versus time is
curved (it would be linear for first order).

**(b)** k = slope of 1/[C4H6] vs t = (340 − 100) M^−1 / (4000 − 0) s = 0.060 M^−1 s^−1 (6.0 × 10^−2 L mol^−1 s^−1).

**(c)** 1/[C4H6] = 1/[C4H6]0 + kt = 100 + (0.060)(6000) = 460 M^−1; [C4H6] = 1/460 = 0.00217 M ≈ 0.0022 M.

**(d)** Reaction orders can only be found from experiment. The coefficients of an overall balanced equation give the mole
ratios, not how the reaction occurs; the reaction may take place in several elementary steps and the rate law is set by
the mechanism (the slow step). Coefficients equal orders only for an elementary step, and the overall equation is not
known to be one. The agreement here is not something the equation guarantees.

## u5-frq3 (short, 4 pts) — 2 NO + 2 H2 → N2 + 2 H2O

Mechanism check: steps 1 + 2 + 3 sum to 2 NO + 2 H2 → N2 + 2 H2O; intermediates N2O2 and N2O.

**(a)** rate = k2[N2O2][H2]

**(b)** Step 1 is a fast equilibrium: k1[NO]^2 = k−1[N2O2], so [N2O2] = (k1/k−1)[NO]^2 (= K[NO]^2).
Substituting: rate = k2(k1/k−1)[NO]^2[H2] = k[NO]^2[H2].

**(c)** Ea(step 1) = 780 − 700 = 80 kJ/mol; Ea(step 2) = 890 − 690 = 200 kJ/mol; Ea(step 3) = 460 − 360 = 100 kJ/mol.
Consistent: step 2 has the largest activation energy, so it has the smallest rate constant / is the slowest step.

**(d)** Different: the activation energy (peak heights) is lower — a different pathway, possibly with a different number of
peaks. Same: the energies of the reactants and products, so ΔE (40 − 700 = −660 kJ/mol) is unchanged. The platinum
surface provides a different mechanism (reactant molecules adsorb on the surface, which weakens their bonds / holds them
in a favorable orientation) with a lower activation energy, so at the same temperature a larger fraction of the
molecules/collisions has enough energy to react.
