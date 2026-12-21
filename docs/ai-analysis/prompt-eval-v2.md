# Prompt and model eval v2

October 3, 2026. Compares the pre-overhaul guidance (old prompt on gpt-5.4, as in production before this change) against the new context builder (history, tried settings, brewer preferences, similar-bean references) on gpt-5.4, gpt-6.1-sol and gpt-6-astra. Each arm ran twice. Detailed tables are in the linked reports.

## Decisions

| Setting | Choice | Why |
|---|---|---|
| `MODEL` (guidance, bag scan) | `gpt-6.1-sol` | Highest improvement score (97.3, run spread 0.3), the only arms besides Astra that follow hold-once, a fifth of Astra's cost. Astra (96.5) overlaps within the spread, so [blind-review.md](blind-review.md) is open for a final call. Sol also beat gpt-5.4 on new-coffee bag scans (section 4) at ~1s more latency. |
| `LOOKUP_MODEL` | `gpt-5.4`, reasoning `none` | Same answers as Sol (section 5) in about half the time. The form runs up to three lookups at once and waits on the slowest: ~7–9s on gpt-5.4 vs 13–18s on Sol, which only supports `low` and up. |
| Retry | same model | Guidance: on timeout (60s background, 25s on-demand) or error, one retry at `low` with a 30s timeout. Bag scans, lookups and the legacy path: one retry after a network error, 429 or 5xx. Never a second model. |
| History length | 15 rows | 7 vs 15 rows on gpt-5.4 scored 86.6 vs 85.2, inside the noise. 15 is kept per the plan, since the tried-settings list and profile already use the full history. |

Sol latency on real prompts: 10–17s at `low` (on-demand) and 12–27s at `medium` (background), both inside their timeouts.

## 1. Improvement guidance ([prompt-eval-models.md](prompt-eval-models.md))

40 real brews cut from history (20 tuning coffees the rules were derived from, 20 hold-out). Score is the mean pass rate over checks with n ≥ 3.

| Arm | Score | Run spread | Hold once (n=6) | Never hold twice (n=7) | Breaks repeat loop | Avg latency | Cost per 40 |
|---|---|---|---|---|---|---|---|
| old prompt, gpt-5.4 | 79.9 | 4.4 | 0% | 100% | 50–61% | 5s | $0.25 |
| new prompt, gpt-5.4 | 85.2 | 0.9 | 0% | 100% | 82–89% | 44s | $1.59 |
| new prompt, gpt-5.4, 7 rows | 86.6 | 0.2 | 0% | 100% | 86–87% | 43s | $1.55 |
| new prompt, gpt-6.1-sol | **97.3** | 0.3 | 83% | 100% | 100% | 16s | $0.48 |
| new prompt, gpt-6-astra | 96.5 | 1.9 | 83% | 86–100% | 100% | 12s | $2.35 |

- The new prompt fixes the stale-diagnosis and repeat-loop failures on every model. It avoids consistently-Bad settings in 94–100% of cases, against 81–94% for the old prompt.
- Hold-once is model-dependent. gpt-5.4 always nudges a setting after a single Bad cup, even with the rule in the prompt; Sol and Astra repeat the known-good settings.
- Every `basis` date the new prompt cited was in the prompt (pre-filter), so the production filter rarely has anything to drop.
- The first scorer run counted temperature moves, sub-tolerance yield nudges and puck-prep advice as holds. That made "never hold twice" look broken for the new prompt. The scorer was fixed and the saved outputs re-scored (`--rescore`); the numbers above are the corrected ones.

## 2. Replay to best brew ([replay-to-best.md](replay-to-best.md))

The repeatable efficiency test: start each coffee from its real first brew, apply each arm's first suggestion, take the outcome from the nearest real brew at those settings, and count attempts until it reaches settings that produced a brew as good as the best. 7 coffees qualify (best brew not the first, at least 3 brews on one setup).

| Arm | Reached best (2 runs) | Went off-map | Open loop: moved closer to best |
|---|---|---|---|
| old prompt, gpt-5.4 | 0/14 | 13/14 | 25% |
| new prompt, gpt-5.4 | 3/14 | 8/14 | 27% |
| new prompt, gpt-6.1-sol | 2/14 | 12/14 | 18% |
| new prompt, gpt-6-astra | 2/14 | 12/14 | 18% |

- **What it shows:** the new prompt reached a best-quality brew in replay where the old one never did. Sol, Astra and gpt-5.4 all reach Arboretum in 4 attempts vs 3 actual, and gpt-5.4 reached Mazateca Mujeres in 3 vs 5 actual in one of its two runs (the only replay faster than your real path).
- **What it can't show yet:** most runs go off-map. The guidance proposes settings nobody brewed, so the outcome is unknown and the run stops. The old prompt usually goes off-map on its first suggestion. With 7 coffees, the differences between new-prompt models are inside the noise.
- **Why moving closer is low for everyone:** your path to the best brew often involved something the model can't change. Banko Taratu's first Excellent came after switching to frozen beans; both prompts reasonably suggested going coarser after "Burnt, Bitter".
- **Use it going forward** as a regression check when prompts or models change: `node scripts/test-replay-to-best.mjs --arms old:gpt-5.4,new:gpt-6.1-sol --runs 2`. It gets more informative as history grows: more coffees qualify, and more settings have known outcomes.

## 3. First brew ([first-brew-eval.md](first-brew-eval.md))

15 coffees, own brews hidden, references limited to coffees brewed before the coffee's first brew. Lower distance to the actual best brew is better. This is a directional check.

| Arm | Median grind error (grinder tolerances) | Median ratio error | Composite (run 1 / run 2) | Closer than old |
|---|---|---|---|---|
| old prompt, gpt-5.4 | 5.6 / 4.6 | 0.34 | 10.8 / 9.5 | – |
| new prompt, gpt-5.4 | 4.1 / 4.6 | 0.27 | 7.8 / 7.8 | 9/15, 8/15 |
| new prompt, gpt-6.1-sol | 4.5 / 4.5 | 0.55–0.70 | 9.4 / 9.0 | 8/15, 7/15 |
| new prompt, gpt-6-astra | 4.5 / 4.5 | 0.27–0.65 | 8.0 / 8.0 | 11/15, 9/15 |

- References help on every model. The biggest wins are espresso coffees with prior Niche Zero shots: Peru Cajamara went from a 14–16 grind to 19, against an actual best of 19.
- Sol is the weakest of the three new arms here, mostly on ratio: it lengthens the ratio toward the brewer's typical range more than the best brews did. It's still closer than the old prompt. If first brews matter more than dial-in, a separate first-brew model (gpt-5.4 or Astra) is a one-line change.

## 4. Bag scans ([bag-extraction-eval.md](bag-extraction-eval.md))

29 saved coffees with photos, re-signed and replayed with the new extraction prompt (known roasters and coffees, region and roast rules, strict schema).

| Model | Pass | Roaster | Name | Exact saved spelling | False merges | Cost |
|---|---|---|---|---|---|---|
| gpt-5.4 | coffee in known list | 29/29 | 29/29 | 29/29 | – | $0.20 |
| gpt-5.4 | coffee removed | 28/29 | 22/29 | – | 0 | $0.20 |
| gpt-6-luna | coffee in known list | 29/29 | 28/29 | 28/29 | – | $0.05 |
| gpt-6-luna | coffee removed | 22/29 | 20/29 | – | 0 | $0.05 |
| gpt-6.1-sol | coffee in known list | 29/29 | 29/29 | 29/29 | – | $1.04 |
| gpt-6.1-sol | coffee removed | 28/29 | 26/29 | – | 0 | $1.04 |

gpt-5.4 and Sol were re-run together (gpt-5.4 scored 23/29 on names that run); the Luna rows are from the first run. The linked report holds the latest run only.

- No model merged a new coffee into a different known one.
- Sol is the best at new coffees (26/29 names vs 23/29). Its misses are a dropped "(Washed)"-style suffix and an extra "Blend"/"Signature", not wrong coffees. It costs about 3.6¢ per scan vs 0.7¢, with similar latency (~4.5s).
- Roast level scores are low for every model (4–5 of 23) because most saved roast levels came from the web lookup, not the bag; the prompt now returns empty rather than guessing.

## 5. Coffee lookup (web search)

8 saved coffees, region and tasting-notes lookups with the production prompts. Overlap is the share of words matching what you saved.

| Model | Effort | Median latency | Worst | Searches | Region overlap | Notes overlap | Notes UNKNOWN |
|---|---|---|---|---|---|---|---|
| gpt-5.4 | `none` | 4.6–5.9s | 8.9s | 1.5–1.8 | 0.88 | 0.70 | 1/8 |
| gpt-6.1-sol | `low` | 7.2–8.3s | 17.8s | 2.6 | 0.88 | 0.72 | 2/8 |

Same answers on region (both got the decaf blend wrong in the same way); Sol is about 3s slower per lookup, so lookups stay on gpt-5.4.

## 6. Hold or move (`scripts/test-hold-or-move.mjs`)

After deploy, 14 of 21 regenerated suggestions said to hold or repeat. Some were wrong: eight Decent cups in a row at grind 20 after an Excellent one at 19.5, and still "repeat 20". The cause was three scattered rules (the anti-repeat rule's "hold and re-taste" option and its hold-once exception, "mixed outcomes → repeat the settings", and the exceptional-brew rule). They are now one rule 3, "Hold or move":

- hold only on an Excellent cup, or once after a single Bad cup at settings that were Decent before (unless it names a new defect);
- otherwise move toward the best-rated earlier brew, starting with the parameter that differs most;
- an unrated cup is never answered with "rate it"; it counts below any Decent cup and gets the move the rated history points to.

The eval replays all 166 household brews with later brews hidden (Sol, `medium`) and applies the first suggestion:

| | Before | After (2 runs) |
|---|---|---|
| Holds | 76/166 | 20–21/166 |
| Held although an earlier, better-rated brew used different settings | 34/57 | 1/57 |
| Moved toward that better brew / away | 26% / 9% | 75–77% / 12% |
| Excellent cups held | 17/18 | 17–18/18 |
| Unrated cups answered only with "rate / re-taste" | 16/27 | 0/27 |
| Rated cups toward the next better brew found later: closer / farther | 25% / 37% | 27–31% / 48–50% |
| Grind/temperature/ratio moves that contradict the tasting notes, unexplained | 1 | 3–4 |

- More moves means more moves away from the later best brew. Reading those cases, most are standard fixes (bitter → coarser, watery → finer, burnt → cooler water); the later best often came from an unrelated recipe change (e.g. Ethiopia Wuri's Excellent cup changed dose, ratio and grind at once). The closed-loop replay (section 2) is unchanged: 1/7 reached on both runs, open loop 23–27% closer.
- Improvement eval (section 1) on the new rules: 96.0 vs 97.3. The hold-once scorer now also passes a return to the earlier Decent cup's exact settings, which is what the new prompt does in 4 of 6 cases (e.g. Frame back to 30.5g after a Bad 34.2g shot).

## 7. First-brew grinder history and plain wording

A first brew of a Medium-Dark blend on the Niche Zero came back at grind 25.5 on all 3 runs, and every explanation named another coffee ("coarser than Santo Blend's 24.4"). Your range on that grinder is 18–26, and recent coffees sat around 18–23. Three causes:

- Each reference showed one brew, that coffee's highest rated. For Santo Blend that was a bitter 44s shot at 24.4.
- Unrated coffees never appeared, and coffees more than one roast level away were filtered out, so the newest brews on the grinder were invisible.
- The guideline said to name the reference in each explanation.

Changes:

- **One grinder section** replaces the similar-bean references: the last 6 coffees brewed on this grinder with this method, newest first, rated or not. Each line has roast, origin, bag notes, the middle grind setting and time of its Decent-or-better brews (all brews if none), the brew count, and the last date. No coffee names. Grind numbers only come from this grinder. A first try with "last 5 shots plus 3 similar beans" anchored on whichever coffee was brewed last (Peru: five shots of one Medium-Dark coffee at 24.4, copied as 24.5 against a best of 19), so the shot list was dropped.
- **Brewer preferences match the brewer only**, not brewer plus grinder: dose, ratio, time, temperature and complaints don't depend on the grinder, so a new grinder keeps them. First brews on pour over also get the pours of the latest Decent-or-better brew.
- **Guidelines are principles:** read the grind from the pattern across the grinder's coffees (closest roast, time against target, recent first), take the rest from the preferences, and explain values without pointing to one past coffee.
- **No "Based on" line** in either output: without coffee names it said the same thing every time, and the explanations already say what the advice draws on.
- **Writing style** (both prompts) replaces "calm, craft-focused barista tone": plain everyday words, short sentences, no jargon beyond the brewer's own words, no filler, no dashes. Schema descriptions lost their sample phrases.

Results (Sol, `low`, 2 runs each):

| | Before | After |
|---|---|---|
| Medium-Dark blend on the Niche (3 runs) | 25.5 | 21 |
| First-brew eval: median grind error (tolerances) | 4.9 / 5.1 | 5.1 / 5.1 |
| First-brew eval: median ratio error | 0.76 | 0.27 |
| First brews that name another coffee | 11/15 | 0/15 |
| Em dashes in first-brew output (15 coffees) | 20–21 | 0 |
| Improvement eval score (section 1) | 96.0 | 95.4 |
| Hold-or-move replay: holds / bad holds / toward earlier better brew | 21 / 1 / 43–44 of 57 | 21 / 1 / 44 of 57 |

- Grind accuracy is unchanged overall: Peru (24.5 → 22, best 19) and Frame (18.6 → 22.5, best 24) improved, a few pour overs moved a click either way. The Ode Gen 2 has only three clicks per number, so one click is several tolerances there.
- Ratio improved because ratio now comes only from the brewer's typical Decent-or-better range instead of one reference brew.
- Improvement decisions didn't move; the 0.6-point score change is one case each on two wording checks.

## Caveats

- The scorers are wording heuristics tuned on gpt-5.4 output, and several checks have n of 6–16.
- Many saved coffee names came from accepted gpt-5.4 scans, which favors gpt-5.4 in the bag eval.
- The replay only knows outcomes where you brewed; off-map is "unknown", not "wrong".

## Re-running

```bash
node scripts/test-brew-prompt.mjs --arms old:gpt-5.4,new:gpt-6.1-sol,new:gpt-6-astra --runs 2
node scripts/test-brew-prompt.mjs --rescore docs/ai-analysis/prompt-eval-models.json   # after changing a scorer
node scripts/test-replay-to-best.mjs --arms old:gpt-5.4,new:gpt-6.1-sol --runs 2
node scripts/test-hold-or-move.mjs --label after
node scripts/test-first-brew.mjs --arms old:gpt-5.4,new:gpt-6.1-sol   # --out tmp/x.md to keep the saved report
node scripts/test-bag-extraction.mjs --models gpt-5.4,gpt-6.1-sol
```

## 8. One change per brew, and moving off grind

After the October switch to gpt-6.1-sol, every guidance had one suggestion (the eval showed it too: 80/80), and with the decision order putting grind first, that one suggestion kept being grind. Kindred went 22 → 21.75 → 21.6 → 21.75 → 21.5 → 21.25 with Decent cups throughout, and The OG bounced inside half a point. Nothing in the prompt said when grind was done.

Changes:
- **One suggestion on purpose.** The schema and rules now ask for exactly one change. Going back to a proven recipe counts as one change.
- **GRIND CHECK**, built on the server for the baseline's setup: the recent grind path with ratings and times, grinds already tried just above and below the baseline with its dose, ratio and temperature, and the baseline time against the brewer's usual range for good brews. It says grind "looks settled" when grind changed direction twice, the last 4 brews stayed within 2 ledger tolerances without the rating improving, both sides were tried and weren't better, or an Excellent brew used about this grind.
- **Rule A** picks the parameter most likely holding back quality, and leaves grind alone when grind isn't the likely limiter (time in range, notes about strength or balance), the next grind was already tried with these settings, or grind looks settled.
- **No circling:** the same parameter suggested in two of the last three brews without improvement means change a different one.
- History rows show the previous suggestion with its step size ("Grind finer from 21.75 to 21.5"), not just "Grind finer".

`scripts/test-grind-move-on.mjs`, 171 brews from 2026 (89 settled, 42 flow off, 40 open), medium effort:

| Arm | Grind when settled ↓ | Grind when flow off | Repeats prior parameter ↓ | Median s | $/call |
|---|---|---|---|---|---|
| Stored production guidance | 55% | 75% | 45% | | |
| head prompt, gpt-6.1-sol | 49% | 60% | 32% | 14.5 | 0.011 |
| new prompt, gpt-6.1-sol | 4% | 57% | 20% | 12.6 | 0.012 |
| new prompt, gpt-6.2-sol | 9% | 43% | 21% | 5.3 | 0.010 |
| new prompt, gpt-6.2-astra | 3% | 62% | 28% | 4.1 | 0.035 |
| new prompt, gpt-6.3-astra | 7% | 64% | 22% | 4.5 | 0.033 |

- The prompt change does the work on every model. Freed from grind, the Sols lean on temperature and the Astras on final weight.
- gpt-6.2-sol is 2.4× faster than 6.1 Sol at the same price, but moves grind least when flow is actually off (fast San Jerónimo shots got yield or temperature changes).
- The Astras move grind most when it should move (San Jerónimo at 24s: "finer from 18.5 to 18"), and are fastest, at about 3× the cost per call.
- Remaining misses: gpt-6.1-sol and 6.3-astra sometimes tweak an Excellent baseline instead of holding (Suica 3.0).

### 8b. Principles over examples, tuned on gpt-6.2-sol

Hitting a grind-count target isn't the goal: "flow off" compared time against all good brews, so 44 g San Jerónimo shots looked fast next to 30 g ones. GRIND CHECK now compares time with good brews at a similar ratio (or says there are too few), and states facts only; the rules decide what to do.

Rule A was rewritten as principles, with no taste-to-setting pairings or named grinders:
- change the parameter whose effect best explains the recorded outcome; the usual order only breaks ties
- grind mainly sets flow: change it when time or flow is off for the recipe and that direction hasn't already failed with these settings; otherwise change what grind doesn't control
- the change is a setting the brewer controls (time is a result)
- check the history at the proposed value: don't move to where the problem already showed up
- steps big enough to taste, never smaller than steps that already did nothing

Scored by a blind judge (`--judge`: gpt-6.3-astra, high effort, rubric in its own words, candidates shuffled and unlabeled), 171 cases:

| Arm | Judge good | Judge poor ↓ | Score /2 | Median s |
|---|---|---|---|---|
| Production prompt, gpt-6.1-sol | 44% | 37% | 1.07 | 14.6 |
| v1 (section 8), gpt-6.2-sol | 68% | 5% | 1.63 | 5.2 |
| v2 principles, gpt-6.2-sol | 71–75% | 4–6% | 1.65–1.72 | 5.8 |
| v3 principles + setting/history/step, gpt-6.2-sol | 80% | 2% | 1.77 | 6.1 |
| v3, gpt-6.1-sol | 72% | 6% | 1.66 | 13.9 |

Run-to-run noise on the same arm is about ±0.07. On v3, gpt-6.2-sol beats 6.1 Sol at the same price and 2.3× the speed. The four remaining poor ratings are judgment calls (step size on temperature, a ratio the judge tied to older sour cups).

### 8c. Fast and slow shots, and fewer steps to the best brew (gpt-6.2-sol)

Why 6.2-sol skipped grind on clearly fast or slow shots:
- An overshoot read as a dead end: Kindred at 21.6 ran 37s, 21.75 had run 26s and thin, so "coarser was tried and worse" ended grind, when the target sat between them.
- The diagnosis came from the tasting notes alone; time never entered it.
- "Slower than usual" had no size, so 1s and 25s looked the same.

Fixes, data first and principles second, no examples:
- GRIND CHECK says how far outside the usual range the time is, and when a tried setting ran on the other side of the range, says the usual time lies between the two settings.
- Rule D: time is part of the outcome; when it is clearly off, flow is the first cause to weigh.
- Rule A: a setting that overshot doesn't rule a direction out; the target lies between, so take a smaller step.
- Usual step sizes: the median of the brewer's own grind and temperature changes on this setup (yield left out: measured yields vary shot to shot). Gives the model a scale on early brews, where it was taking full-point grind jumps (Kindred 22 → 21 against a quarter-point fix).

A stronger "grind is the most direct control of flow" sentence was tried and dropped: it moved grind on fast or slow shots from 51% to 54% but scored lower with the judge.

| Version (gpt-6.2-sol) | Judge score /2 | Poor | Grind on fast/slow shots | Replay open loop: closer / lands (of 24, two runs) |
|---|---|---|---|---|
| v3 (deployed Dec 20) | 1.82 | 2% | 43% | 6, 6 / 5, 5 |
| v4 overshoot + time in diagnosis | 1.80–1.86 | 1–2% | 51–54% | 6, 6 / 5, 6 |
| v6 + usual step sizes | 1.86 | 0% | 54% | 9, 9 / 7, 7 |

Most fast or slow shots that still get a non-grind change are 1–3s outside the range, Excellent cups being repeated, or pour overs where earlier grind changes didn't move the time; the judge rates those choices good. Closed-loop "reached best" stays 3–4 of 9 for every version since most misses are proposals off your brewed map (Colombia reaches an Excellent cup at approximate settings, which isn't counted). Pre-tonight production reached 1 of 9.

Prompt size: rules +1.3k characters over the October prompt; median prompt about 3,230 tokens vs 2,690.

### 8d. Rules cleanup

The two rule lists ("Important considerations" 1–9 and "Additional rules" A–E, which pointed at each other) are now one list, "How to decide", in the order the model works: the brew to improve, what went wrong, hold or move, which parameter, which value, weighing evidence, writing the suggestion. Duplicates were merged (step size was in three places, "keep what works" in two, "don't infer causes" in two), plurals left over from 1–3 suggestions were fixed, the last hard-coded grind number was removed, the brewer-preferences label now says what each line covers, and a one-value band prints as one value. Rules are 31% shorter (4.8k vs 6.9k characters). No rule changed in substance.

Check, 30 most recent brews, gpt-6.2-sol, read by hand: 24 same choice, 1 better (an Excellent baseline now repeats instead of nudging yield), 5 different but equally supported, 0 worse.
