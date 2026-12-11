# Unit 3 FRQ — blind answers (written before opening any rubric)

Numbers computed with python3 (R = 0.08206 L·atm/(mol·K), 62.36 L·torr/(mol·K); both 273 and 273.15 tried).

## u3-frq1 (long, 10 pts) — acetone and 1-propanol

(a) Acetone: London dispersion forces and dipole–dipole forces (polar C=O; no H on N/O/F, so no hydrogen bonding
among acetone molecules). 1-Propanol: London dispersion forces, dipole–dipole forces and hydrogen bonding (it has an O–H group).

(b) Both liquids have London dispersion forces of similar strength (similar number of electrons / molar mass) and
dipole–dipole forces. 1-Propanol molecules additionally hydrogen-bond to each other (H on O attracted to a lone pair on O of a
neighboring molecule); acetone cannot. The total intermolecular attractions in 1-propanol are therefore stronger, so fewer
molecules have enough energy to escape the liquid at 25 °C (lower vapor pressure) and more energy / a higher temperature is
needed to separate the molecules (higher boiling point).

(c) Disagree. Boiling separates whole molecules from one another: the intermolecular attractions (hydrogen bonds between
the H of one molecule's O–H and the O of a neighboring molecule, plus dipole–dipole and LDFs) are overcome. The O–H bond
inside each molecule is a covalent bond, not a hydrogen bond, and it does not break — the gas is still made of intact
CH3CH2CH2OH molecules.

(d) n = 0.250 g / 58.08 g/mol = 4.304 × 10^-3 mol. T = 298 K, V = 0.500 L.
P = nRT/V = (4.304 × 10^-3)(62.36)(298)/0.500 = 160. torr (0.2105 atm × 760 = 160.0 torr; with 298.15 K: 160.1 torr;
with n rounded to 0.00430: 159.8 torr). Answer: 160. torr (1.60 × 10^2 torr). Below the 231 torr vapor pressure, consistent
with all the acetone vaporizing.

(e)(i) X_acetone = P_acetone / P_total = 160. torr / 760. torr = 0.211 (0.2105).

(e)(ii) P_N2 = 760. − 160. = 600. torr = 0.789 atm; n = PV/RT = (0.7895)(0.500)/((0.08206)(298)) = 0.0161 mol N2.
(Alternative: n_total = (1.000)(0.500)/((0.08206)(298)) = 0.02045 mol; minus 0.00430 = 0.0161 mol. Or n_acetone(1−X)/X.)
273 vs 273.15 and rounding: 0.01613–0.01615 → 0.0161 mol.

(f) Rigid sealed flask, n and V constant: P2 = P1 T2/T1 = (760. torr)(348 K/298 K) = 887.5 torr = 1.17 atm
(1.1678 with 273; 1.1677 with 273.15). Answer: 1.17 atm.

(g) Curve for N2: same general shape, but its maximum is at a HIGHER speed (to the right of acetone's maximum) and it is
lower and broader (same area). Justification: both gases are at the same temperature (25 °C), so their molecules have the same
average kinetic energy. KE = ½mv²; an N2 molecule (28.02 g/mol) has less mass than an acetone molecule (58.08 g/mol), so N2
molecules must have a greater average speed — the peak is shifted to higher speed.

(h) Real acetone molecules attract one another (dipole–dipole and London dispersion forces). These attractions pull
molecules toward each other / away from the walls, so molecules strike the walls less often and with less force than the
ideal-gas model (which assumes no attractions) predicts; the measured pressure (157 torr) is lower than the ideal value (160 torr).
(Plausibility: second virial coefficient of acetone at 298 K ≈ −2.0 L/mol → Z ≈ 0.983 → ≈157 torr. Reasonable.)

(i) Hydrogen bonding between acetone and water: an H atom of a water molecule (bonded to O in H2O, partially positive) is
attracted to a lone pair on the O atom of acetone's C=O group. Acetone has no H bonded to N/O/F, so it cannot donate a
hydrogen bond, but its O can accept one from water. These acetone–water attractions are comparable in strength to the
water–water and acetone–acetone attractions that are disrupted, so the liquids mix.

## u3-frq2 (short, 4 pts) — KMnO4 spectrophotometry

(a) M1V1 = M2V2: V1 = (2.00 × 10^-4 M)(100.0 mL)/(1.00 × 10^-3 M) = 20.0 mL of stock. Pour some stock into a clean dry beaker,
use the 20.00 mL volumetric pipet to transfer 20.00 mL of stock into the 100.0 mL volumetric flask, add distilled water
to the calibration mark (bottom of the meniscus on the mark, last drops from the wash bottle), stopper and invert several
times to mix.

(b) Slope of the line = εb = 0.240/(1.00 × 10^-4 M) = 2.40 × 10^3 M^-1. c = A/slope = 0.420/2400 M^-1 = 1.75 × 10^-4 M
(or read from the graph: A = 0.420 ↔ 1.75 × 10^-4 M).

(c) E = hc/λ = (6.626 × 10^-34 J·s)(2.998 × 10^8 m/s)/(525 × 10^-9 m) = 3.78 × 10^-19 J (ν = 5.71 × 10^14 s^-1).
Visible light causes an electronic transition: an electron in the MnO4− ion is promoted to a higher energy level.

(d) Less than. The water droplets dilute the sample in the cuvette, so the concentration of MnO4− in the light path is lower
than in the original sample. By A = εbc (ε and b unchanged), the measured absorbance is lower, and the concentration read from
the calibration line (c = A/εb) is lower than the actual concentration of the sample.

## u3-frq3 (short, 4 pts) — SiO2, NaCl, I2

(a) SiO2 is a covalent network solid: Si and O atoms joined by strong covalent bonds throughout the whole crystal; melting
requires breaking (many) covalent Si–O bonds. I2 is a molecular solid: discrete nonpolar I2 molecules held together only by
London dispersion forces; melting overcomes only these weak intermolecular forces (the I–I covalent bonds stay intact). Covalent
bonds are far stronger than LDFs, so SiO2 needs much more energy → much higher melting point.

(b) Add distilled water to the mixture in a beaker and stir until all the NaCl has dissolved (SiO2 does not dissolve). Filter the
mixture through filter paper in a funnel into the second beaker. Residue on the paper = SiO2; filtrate = aqueous NaCl
solution. Rinse the residue with a little distilled water (collect rinsings with filtrate) and let it dry (air or warm gently).
Heat the filtrate on the hot plate to evaporate all the water, leaving dry NaCl(s).

(c) Around Na+: three bent H2O molecules each with the O atom (partial negative) pointing toward Na+ and H atoms pointing away.
Around Cl−: three bent H2O molecules each with an H atom (partial positive) pointing toward Cl− (O away). Interaction:
ion–dipole attractions.

(d) Hexane is nonpolar: hexane–hexane attractions are London dispersion forces. I2 is nonpolar: I2–hexane attractions are also
London dispersion forces, and they are comparable in strength to the hexane–hexane (and I2–I2) LDFs they replace, so I2 mixes
readily. Water molecules attract each other by hydrogen bonds (plus dipole–dipole, LDF). I2–water attractions are only LDFs /
dipole–induced dipole, much weaker than the water–water hydrogen bonds that must be disrupted to make room for I2, so
dissolving is unfavorable and very little I2 dissolves in water.
