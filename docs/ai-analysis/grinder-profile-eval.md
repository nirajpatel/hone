# Grinder profile eval

Generated 2026-12-21 05:08 UTC · 10 grinders × 2 runs · `gpt-6.2-sol` · profile v2 · answer key `scripts/fixtures/grinder-profiles.json` (hand-verified against the sources listed there).

- Runs fully correct: 18/20
- Direction correct: 20/20
- Grinders correct on every run: 8/10; same direction across runs: 10/10
- Median latency 7s, 1.6 searches per run

| Grinder | Run | Result | Prompt line |
|---|---|---|---|
| Niche Zero | 1 | ✓ | Niche Zero: higher numbers are coarser. The stepless dial is marked 0–50, with no clicks, so fractional settings such as 15.5 are valid. Coarser settings beyond 50 are unmarked. |
| Niche Zero | 2 | ✓ | Niche Zero: higher numbers are coarser. The collar has a printed 0–50 scale and is stepless, so fractional settings such as 15.5 are valid. |
| Fellow Ode Brew Grinder Gen 2 | 1 | ✓ | Fellow Ode Brew Grinder Gen 2: higher numbers are coarser. The stepped dial is numbered 1–11 (1 is finest, 11 is coarsest), with two intermediate click positions between adjacent numbers, for 31 settings total. Write the intermediate positions as .1 and .2: for example, 6.2 is the second click between 6 and 7. |
| Fellow Ode Brew Grinder Gen 2 | 2 | ✓ | Fellow Ode Brew Grinder Gen 2: higher numbers are coarser. The dial is numbered 1–11, with 1 finest and two intermediate clicks between adjacent numbers (31 positions total). For example, 5⅓ means one click coarser than 5. |
| Kinu M47 Phoenix Manual | 1 | ✓ | Kinu M47 Phoenix Manual: higher numbers are coarser. The stepless dial is numbered 0–9, with four minor marks between adjacent numbers (50 divisions per revolution). Record full revolutions from burr zero, then the dial number and minor-mark count: for example, 1.5.0 means one full revolution plus the 5 mark (1½ revolutions total). |
| Kinu M47 Phoenix Manual | 2 | ✓ | Kinu M47 Phoenix Manual: higher numbers are coarser. The stepless dial is numbered 0–9, with four minor marks between adjacent numbers (50 divisions per revolution); settings can fall between marks. Record full revolutions from burr zero, then the dial number and subdivision, e.g. 2.5.0 means two full revolutions plus the 5 mark. |
| Baratza Encore | 1 | ✓ | Baratza Encore: higher numbers are coarser. The hopper scale runs from 0 to 40, with numbers printed every 5 units and one click per unit. Write the setting as a whole number, e.g. 16. |
| Baratza Encore | 2 | ✓ | Baratza Encore: higher numbers are coarser. The numbered scale runs from 1 (finest) to 40 (coarsest), with one click per whole-number step and no fractional settings. Write a single integer, e.g. 20. |
| Baratza Vario+ | 1 | ✓ | Baratza Vario+: higher numbers are coarser. Write the macro number (1–10) followed by the micro letter (A–V, with A finest), e.g. 2Q. Both scales are stepped, with one click between adjacent marks; 12 micro clicks equal one macro click. |
| Baratza Vario+ | 2 | missing micro A–V; has A–W (original Vario) | Baratza Vario+: higher numbers are coarser. Both levers are stepped: the macro scale is numbered 1–10 and the micro scale is lettered A–W, with A finest and one click between adjacent marks on each scale. Write the macro number followed by the micro letter, e.g. 6M. |
| Breville Barista Express | 1 | missing dial 1–16 | Breville Barista Express: higher numbers are coarser. Write a whole-number setting on the external grind-size dial, e.g. 5; the standard BES870 has 16 discrete settings from 1 (finest) to 16 (coarsest), with no fractional settings. Some older manuals list 18 positions, so use the scale printed on the machine. |
| Breville Barista Express | 2 | ✓ | Breville Barista Express: higher numbers are coarser. The BES870’s external grind-size dial has 16 numbered steps (1–16), with one click per step and no fractional settings. Write the setting as a whole number, for example 5. |
| Zerno Z1 | 1 | ✓ | Zerno Z1: higher numbers are coarser. The dial is marked in microns (µm) of burr gap, with stepless adjustment between marks and a total range of 0–1,400 µm across multiple revolutions. Record the cumulative gap from burr zero, including any full revolutions, e.g. 625 µm. |
| Zerno Z1 | 2 | ✓ | Zerno Z1: higher numbers are coarser. The dial is marked in microns (µm) of burr gap from burr-touch zero and is stepless between marks, with no clicks. Record the total gap across revolutions, not just the number visible on the dial, e.g. 625 µm. |
| Breville Barista Touch | 1 | ✓ | Breville Barista Touch: higher numbers are coarser. The Barista Touch (BES880) displays 30 discrete grind settings on its touchscreen, numbered 1–30 with no fractional settings. Write the setting as a whole number, e.g. 14. |
| Breville Barista Touch | 2 | ✓ | Breville Barista Touch: higher numbers are coarser. The Barista Touch (BES880) displays grind size on the touchscreen as a whole number from 1 to 30, with one step per number and no settings in between. Write the displayed number alone, e.g. 15. |
| Turin DF64v | 1 | ✓ | Turin DF64v: higher numbers are coarser. The grind collar has a printed 0–90 scale and is stepless, with no clicks between marks. Write the setting as a number, including fractions when needed, e.g. 15.5. |
| Turin DF64v | 2 | ✓ | Turin DF64v: higher numbers are coarser. The grind collar has a printed 0–90 scale and is stepless, with no clicks between marks. Write the collar reading as a number, using a decimal for an in-between position, e.g. 15.5. |
| Lagom Mini 2 | 1 | ✓ | Lagom Mini 2: higher numbers are coarser. The stepless collar has unnumbered dots, no clicks, and allows settings between dots. Record full revolutions plus any additional dot marks from burr zero, e.g. 1 revolution + 8 dots. |
| Lagom Mini 2 | 2 | ✓ | Lagom Mini 2: higher numbers are coarser. The collar has unnumbered dot marks and is stepless, so you can set it between dots. Record full revolutions plus any additional dots from burr-touch zero, e.g. 1 revolution + 8 dots. |
